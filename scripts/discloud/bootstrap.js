import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  realpathSync,
  chmodSync,
  copyFileSync,
  statSync,
} from 'node:fs';
import { resolve, relative, isAbsolute, dirname } from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { openRuntime } from '../../src/runtime.js';
import { PENDING_WINDOWS_INTEGRATIONS } from '../../src/vault.js';
import { selectedBackend, migrateMysql } from '../../src/mysql-migration.js';
import { mysqlConfig, MysqlConnection } from '../../src/mysql-connection.js';

export const SECRET_ENV = Object.freeze({
  bot_token: 'DISCORD_TOKEN',
  oauth_client_secret: 'DISCORD_CLIENT_SECRET',
  github_token: 'TAVERNA_GITHUB_TOKEN',
  youtube_api_key: 'YOUTUBE_API_KEY',
  twitch_client_id: 'TWITCH_CLIENT_ID',
  twitch_client_secret: 'TWITCH_CLIENT_SECRET',
  kick_client_id: 'KICK_CLIENT_ID',
  kick_client_secret: 'KICK_CLIENT_SECRET',
});
const optionalSecrets = PENDING_WINDOWS_INTEGRATIONS;
export function inside(root, path) {
  const target = resolve(root, path),
    rel = relative(resolve(root), target);
  if (rel === '..' || rel.startsWith('../') || rel.startsWith('..\\') || isAbsolute(rel))
    throw Error('Caminho fora da instalação.');
  return target;
}
export function inspectDatabase(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    if (Object.values(db.prepare('PRAGMA quick_check').get())[0] !== 'ok')
      throw Error('Backup SQLite inválido.');
    const stores = db.prepare('SELECT name,value FROM stores ORDER BY name').all();
    return {
      guildId: JSON.parse(stores.find((s) => s.name === 'config')?.value ?? '{}').guildId,
      applicationId: JSON.parse(stores.find((s) => s.name === 'runtime')?.value ?? '{}')
        .applicationId,
      encrypted: db.prepare('SELECT name,provider FROM secrets').all(),
      stores: stores.map((s) => ({
        name: s.name,
        sha256: createHash('sha256').update(s.value).digest('hex'),
      })),
    };
  } finally {
    db.close();
  }
}
export function importOnce(home, source) {
  const target = resolve(home, 'taverna.sqlite'),
    receipt = resolve(home, 'migracao-concluida.json');
  if (existsSync(receipt)) {
    if (!existsSync(target))
      throw Error('O banco da migração está ausente; não criar outro banco.');
    return;
  }
  if (existsSync(target))
    throw Error('Já existe um banco no volume. A importação não irá substituí-lo.');
  // O arquivo recebido precisa ser um backup consistente, independente de WAL externo.
  if (
    ['-wal', '-journal'].some((ext) => existsSync(source + ext) && statSync(source + ext).size > 0)
  )
    throw Error('Use um backup SQLite consistente, sem WAL pendente.');
  const report = inspectDatabase(source);
  copyFileSync(source, target, 1);
  chmodSync(target, 0o600);
  const copied = inspectDatabase(target);
  if (JSON.stringify(copied.stores) !== JSON.stringify(report.stores))
    throw Error('A cópia do backup não corresponde à origem.');
  writeFileSync(
    receipt,
    JSON.stringify({
      at: new Date().toISOString(),
      stores: report.stores,
      guildId: report.guildId,
      applicationId: report.applicationId,
    }),
    { flag: 'wx', mode: 0o600 },
  );
}
export function ensureKey(home, env, inspection) {
  const file = resolve(home, 'chave-cofre.key');
  let key =
    env.TAVERNA_MASTER_KEY?.trim() || (existsSync(file) ? readFileSync(file, 'utf8').trim() : '');
  if (!key) {
    if (inspection?.encrypted.some((s) => s.provider === 'aes-256-gcm-external-key'))
      throw Error('Preserve a chave do cofre Linux existente; outra chave não será criada.');
    key = randomBytes(32).toString('hex');
    writeFileSync(file, key, { flag: 'wx', mode: 0o600 });
  }
  if (!/^[a-f0-9]{64}$/i.test(key))
    throw Error('TAVERNA_MASTER_KEY deve conter 64 caracteres hexadecimais.');
  return key;
}
export function prepareRuntime({
  root = process.cwd(),
  env = process.env,
  volumeRoot = '/home/discloud',
  checkMount = true,
} = {}) {
  const home = inside(volumeRoot, env.DATA_DIR || '/home/discloud/taverneiro');
  mkdirSync(home, { recursive: true, mode: 0o700 });
  if (realpathSync(home) !== home) throw Error('A pasta de dados não pode ser um link.');
  if (
    checkMount &&
    !readFileSync('/proc/self/mountinfo', 'utf8')
      .split('\n')
      .some((l) => {
        const p = l.split(' ');
        return p[4] === '/home/discloud' && p[5].split(',').includes('rw');
      })
  )
    throw Error('Volume persistente /home/discloud não encontrado.');
  const dbFile = resolve(home, 'taverna.sqlite');
  const mysqlMode = selectedBackend(home, env) === 'mysql';
  const importFile = env.TAVERNA_IMPORT_FILE;
  if (!mysqlMode && !existsSync(dbFile)) {
    if (importFile) importOnce(home, inside(root, importFile));
    else if (env.TAVERNA_REQUIRE_IMPORT !== '0')
      throw Error(
        'Aguardando o backup da instalação atual. Configure TAVERNA_IMPORT_FILE depois de enviar o arquivo.',
      );
  }
  const previous = mysqlMode ? inspectMysql(env) : existsSync(dbFile) ? inspectDatabase(dbFile) : null;
  const defaultsPath = existsSync(resolve(home, 'config.json'))
    ? resolve(home, 'config.json')
    : resolve(root, 'config.example.json');
  const defaults = JSON.parse(readFileSync(defaultsPath, 'utf8').replace(/^\uFEFF/, ''));
  defaults.guildId = env.DISCORD_GUILD_ID || previous?.guildId || defaults.guildId;
  if (!/^\d{17,20}$/.test(defaults.guildId || ''))
    throw Error('Configure DISCORD_GUILD_ID com o servidor atual.');
  if (previous?.guildId && previous.guildId !== defaults.guildId)
    throw Error('O banco pertence a outro servidor Discord.');
  const applicationId = env.DISCORD_APPLICATION_ID || previous?.applicationId;
  if (applicationId && !/^\d{17,20}$/.test(applicationId))
    throw Error('DISCORD_APPLICATION_ID inválido.');
  if (previous?.applicationId && applicationId !== previous.applicationId)
    throw Error('O backup pertence a outro aplicativo Discord.');
  for (const row of previous?.encrypted ?? []) {
    if (row.provider === 'windows-dpapi-current-user' && !optionalSecrets.includes(row.name) && !env[SECRET_ENV[row.name]]?.trim())
      throw Error(
        `Recadastre a credencial ${SECRET_ENV[row.name] || row.name} nos campos privados da Discloud para migrar o cofre Windows.`,
      );
  }
  const key = ensureKey(home, env, previous);
  Object.assign(process.env, {
    DATA_DIR: home,
    TAVERNA_MASTER_KEY: key,
    TAVERNA_HOSTING: 'discloud',
  });
  writeFileSync(resolve(root, 'config.json'), JSON.stringify(defaults, null, 2), { mode: 0o600 });
  const runtime = openRuntime(root, {
    dataDir: home,
    ...(mysqlMode ? { databaseConfig: mysqlConfig(env) } : {}),
    vaultOptions: { platform: 'linux', key, pendingWindowsSecrets: optionalSecrets },
  });
  runtime.hosting = 'discloud';
  if (applicationId) {
    runtime.settings.data.applicationId = applicationId;
    runtime.settings.save();
  }
  for (const [name, variable] of Object.entries(SECRET_ENV)) {
    if (env[variable]?.trim()) {
      const current = runtime.database.db
        .prepare('SELECT provider FROM secrets WHERE name=?')
        .get(name);
      const marker = 'discloud-env-credential:' + name,
        hash = createHash('sha256').update(env[variable].trim()).digest('hex');
      const previousHash = runtime.database.db
        .prepare('SELECT value FROM metadata WHERE name=?')
        .get(marker)?.value;
      if (!current || current.provider === 'windows-dpapi-current-user' || previousHash !== hash)
        runtime.vault.set(name, env[variable].trim());
      runtime.database.db
        .prepare(
          'INSERT INTO metadata(name,value) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value',
        )
        .run(marker, hash);
    }
  }
  // Valida as credenciais migradas sem registrá-las nem enviá-las ao navegador.
  for (const row of runtime.database.db.prepare('SELECT name FROM secrets').all())
    if (runtime.vault.has(row.name)) runtime.vault.get(row.name);
  return { runtime, defaults, home };
}

function inspectMysql(env) {
  const db = new MysqlConnection(mysqlConfig(env));
  try {
    const stores = db.prepare('SELECT name,value FROM stores ORDER BY name').all();
    return {
      guildId: JSON.parse(stores.find(s=>s.name==='config')?.value ?? '{}').guildId,
      applicationId: JSON.parse(stores.find(s=>s.name==='runtime')?.value ?? '{}').applicationId,
      encrypted: db.prepare('SELECT name,provider FROM secrets').all(),
    };
  } finally { db.close(); }
}
export async function prepareHostingRuntime(options = {}) {
  const env=options.env ?? process.env, volumeRoot=options.volumeRoot ?? '/home/discloud',
    home=inside(volumeRoot, env.DATA_DIR || '/home/discloud/taverneiro');
  if (selectedBackend(home,env) === 'mysql') {
    if (env.TAVERNA_SUPERVISOR_DATABASES !== 'sqlite,mysql')
      throw Error('Reinicie a aplicação na Discloud após instalar a versão com suporte MySQL, antes de ativar a migração.');
    const migration = await migrateMysql(home,mysqlConfig(env));
    if (!migration.already) console.log('[Taverneiro/Discloud] Migração para MySQL concluída e verificada. SQLite original e backup preservados.');
  }
  return prepareRuntime(options);
}
