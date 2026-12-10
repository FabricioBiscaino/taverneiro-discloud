/** Sessão privada do YouTube: somente o cofre persiste credenciais. */
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, realpathSync, lstatSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { UserError } from './utils.js';

export const YOUTUBE_COOKIE_SECRET = 'youtube_cookies';
export const YOUTUBE_COOKIE_LIMIT = 64 * 1024;
const AUTH_NAMES = /^(?:LOGIN_INFO|SID|HSID|SSID|APISID|SAPISID|__Secure-(?:1P|3P)(?:SID|APISID))$/;
export function validateYoutubeCookies(input, now = Date.now()) {
  const fail = () => { throw new UserError('Confira o arquivo de cookies do YouTube no formato Netscape. Exporte somente youtube.com de uma conta dedicada e não compartilhe o conteúdo.'); };
  if (typeof input !== 'string' || Buffer.byteLength(input) > YOUTUBE_COOKIE_LIMIT || input.includes('\0')) fail();
  const lines = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  if (!/^# (?:Netscape )?HTTP Cookie File/.test(lines[0] ?? '')) fail();
  const clean = ['# Netscape HTTP Cookie File'];
  let authenticated = false;
  for (const line of lines.slice(1)) {
    if (!line.trim() || (line.startsWith('#') && !line.startsWith('#HttpOnly_'))) continue;
    const fields = line.split('\t');
    if (fields.length !== 7) fail();
    const [rawDomain, subdomains, path, secure, expiry, name, value] = fields;
    const domain = rawDomain.replace(/^#HttpOnly_/, '').replace(/^\./, '').toLowerCase();
    if (!(domain === 'youtube.com' || domain.endsWith('.youtube.com')) ||
        !['TRUE','FALSE'].includes(subdomains) || !['TRUE','FALSE'].includes(secure) ||
        !path.startsWith('/') || !/^\d{1,12}$/.test(expiry) || !/^[A-Za-z0-9_-]{1,100}$/.test(name) ||
        !value || /[\x00-\x1f\x7f]/.test(line.replaceAll('\t', ''))) fail();
    if (AUTH_NAMES.test(name) && (expiry === '0' || Number(expiry) * 1000 > now)) authenticated = true;
    clean.push(line);
    if (clean.length > 201) fail();
  }
  if (!authenticated) throw new UserError('A sessão do YouTube está ausente ou expirada. Exporte novamente os cookies de youtube.com após entrar na conta dedicada.');
  return clean.join('\n') + '\n';
}
export function youtubeEnvironment(env = process.env) {
  const allowed = new Set(['PATH','Path','HOME','USERPROFILE','SystemRoot','WINDIR','TMP','TEMP','TMPDIR','LANG','SSL_CERT_FILE','SSL_CERT_DIR']);
  return { ...Object.fromEntries(Object.entries(env).filter(([key]) => allowed.has(key))), PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' };
}
export class YoutubeAccess {
  constructor({ vault, dataDir } = {}) { this.vault = vault; this.dataDir = dataDir; }
  configured() { return !!this.vault?.has(YOUTUBE_COOKIE_SECRET); }
  prepare() {
    if (!this.configured()) return { args: [], env: youtubeEnvironment(), dispose() {} };
    if (!this.dataDir) throw new UserError('Confira a pasta privada da sessão do YouTube.');
    let cookies;
    try { cookies = validateYoutubeCookies(this.vault.get(YOUTUBE_COOKIE_SECRET)); }
    catch (error) { error.code = 'MUSIC_auth'; throw error; }
    const parent = resolve(this.dataDir, 'youtube-sessoes');
    mkdirSync(parent, { recursive: true, mode: 0o700 });
    if (lstatSync(parent).isSymbolicLink() || realpathSync(parent) !== parent)
      throw new UserError('Confira a pasta privada da sessão do YouTube: links não são permitidos.');
    const directory = mkdtempSync(join(parent, 'reproducao-'));
    const file = join(directory, 'cookies.txt');
    let disposed = false;
    const dispose = () => {
      if (disposed) return;
      // O destino foi criado por esta operação e deve permanecer no diretório privado esperado.
      if (resolve(directory, '..') !== parent || lstatSync(directory).isSymbolicLink())
        throw new Error('Destino inválido para limpeza da sessão do YouTube.');
      rmSync(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
      disposed = true;
    };
    try { writeFileSync(file, cookies, { flag: 'wx', mode: 0o600 }); }
    catch { dispose(); throw new UserError('Não foi possível preparar a sessão privada do YouTube.'); }
    return { args: ['--cookies', file, '--match-filters', 'availability=public', '--match-filters', 'availability=unlisted'], env: youtubeEnvironment(), dispose };
  }
}
