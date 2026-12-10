/**
 * Cofre de credenciais criptografadas no SQLite.
 * Segurança: preserve DPAPI do usuário Windows e nunca grave chaves/tokens no código.
 * Consulte MANUTENCAO.md para localizar configurações e pontos de segurança.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { YOUTUBE_COOKIE_SECRET, YOUTUBE_COOKIE_LIMIT } from './youtube-access.js';
export const PENDING_WINDOWS_INTEGRATIONS = [
  'github_token', 'youtube_api_key', 'twitch_client_id', 'twitch_client_secret',
  'kick_client_id', 'kick_client_secret', YOUTUBE_COOKIE_SECRET,
];

// A entrada/saída deste processo é privada: não registre o conteúdo nem a chave protegida.
function windowsCrypt(bytes, mode) {
  try {
    const result = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        fileURLToPath(new URL('../scripts/windows-dpapi.ps1', import.meta.url)),
        '-Modo',
        mode,
      ],
      {
        input: bytes.toString('base64'),
        encoding: 'utf8',
        windowsHide: true,
        timeout: 15000,
        maxBuffer: 1024 * 1024,
      },
    );
    return Buffer.from(result.trim(), 'base64');
  } catch {
    throw new Error(
      'O cofre não pôde ser aberto por este usuário. Execute atalhos/instalacao/Configurar.cmd no computador de hospedagem.',
    );
  }
}
export class SecretVault {
  constructor(
    database,
    {
      platform = process.platform,
      key = process.env.TAVERNA_MASTER_KEY,
      crypt = windowsCrypt,
      pendingWindowsSecrets = [],
    } = {},
  ) {
    this.database = database;
    this.platform = platform;
    this.masterKey = key;
    this.crypt = crypt;
    this.pendingWindowsSecrets = new Set(pendingWindowsSecrets);
  }
  has(name) {
    const row = this.database.db.prepare('SELECT provider FROM secrets WHERE name=?').get(name);
    return !!row && !this.pendingWindows(name, row.provider);
  }
  pendingWindows(name, provider) {
    return this.platform !== 'win32' && provider === 'windows-dpapi-current-user' &&
      this.pendingWindowsSecrets.has(name);
  }
  // As consultas usam parâmetros. O SQLite recebe apenas o texto já criptografado.
  set(name, value) {
    if (typeof value !== 'string' || value.length < 1 ||
        Buffer.byteLength(value) > (name === YOUTUBE_COOKIE_SECRET ? YOUTUBE_COOKIE_LIMIT : 2048))
      throw new Error('Credencial inválida.');
    let provider, bytes;
    if (this.platform === 'win32') {
      provider = 'windows-dpapi-current-user';
      bytes = this.crypt(Buffer.from(value, 'utf8'), 'Proteger');
      if (!this.crypt(bytes, 'Desproteger').equals(Buffer.from(value, 'utf8')))
        throw new Error('A verificação da credencial criptografada falhou.');
    } else {
      if (!/^[a-f0-9]{64}$/i.test(this.masterKey ?? ''))
        throw new Error(
          'Neste sistema, forneça TAVERNA_MASTER_KEY pelo gerenciador de segredos do serviço.',
        );
      provider = 'aes-256-gcm-external-key';
      const iv = randomBytes(12),
        cipher = createCipheriv('aes-256-gcm', Buffer.from(this.masterKey, 'hex'), iv);
      const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
      bytes = Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
    }
    this.database.db
      .prepare(
        'INSERT INTO secrets(name,provider,ciphertext,updated) VALUES(?,?,?,?) ON CONFLICT(name) DO UPDATE SET provider=excluded.provider,ciphertext=excluded.ciphertext,updated=excluded.updated',
      )
      .run(name, provider, bytes, Date.now());
  }
  // Descriptografe somente no momento de usar a credencial; nunca devolva este valor ao painel.
  get(name) {
    const row = this.database.db
      .prepare('SELECT provider,ciphertext FROM secrets WHERE name=?')
      .get(name);
    if (!row) return '';
    if (this.pendingWindows(name, row.provider)) return '';
    const bytes = Buffer.from(row.ciphertext);
    if (row.provider === 'windows-dpapi-current-user') {
      if (this.platform !== 'win32')
        throw new Error(
          'Este cofre pertence ao Windows de origem. Cadastre o token novamente na nova hospedagem.',
        );
      return this.crypt(bytes, 'Desproteger').toString('utf8');
    }
    if (
      row.provider !== 'aes-256-gcm-external-key' ||
      !/^[a-f0-9]{64}$/i.test(this.masterKey ?? '')
    )
      throw new Error('A chave externa do cofre não está disponível.');
    try {
      const decipher = createDecipheriv(
        'aes-256-gcm',
        Buffer.from(this.masterKey, 'hex'),
        bytes.subarray(0, 12),
      );
      decipher.setAuthTag(bytes.subarray(12, 28));
      return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString(
        'utf8',
      );
    } catch {
      throw new Error('Não foi possível descriptografar o cofre com esta chave.');
    }
  }
}
