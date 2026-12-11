/**
 * Localização dos dados, abertura do cofre e migração legada.
 * Credenciais entram pelo configurador/painel; applicationId inicial não substitui o ID já salvo no banco.
 * Consulte MANUTENCAO.md para localizar configurações e pontos de segurança.
 */
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { parse } from 'dotenv';
import { TavernaDatabase } from './database.js';
import { SecretVault, PENDING_WINDOWS_INTEGRATIONS } from './vault.js';
import { MysqlDatabase } from './mysql-database.js';
import { mysqlConfig } from './mysql-connection.js';
import { selectedBackend, assertTarget } from './mysql-migration.js';

// runtime.json localiza a pasta de dados. Não armazene token ou Client Secret nele.
export function runtimeDirectory(root = process.cwd()) {
  let settings = {};
  if (existsSync(resolve(root, 'runtime.json')))
    settings = JSON.parse(
      readFileSync(resolve(root, 'runtime.json'), 'utf8').replace(/^\uFEFF/, ''),
    );
  else if (existsSync(resolve(root, '.env')))
    settings.dataDir = parse(readFileSync(resolve(root, '.env'))).DATA_DIR;
  return resolve(root, process.env.DATA_DIR || settings.dataDir || './data');
}
export function openRuntime(
  root = process.cwd(),
  { migrateToken = false, vaultOptions, dataDir: suppliedDataDir, databaseConfig } = {},
) {
  const dataDir = suppliedDataDir ? resolve(root, suppliedDataDir) : runtimeDirectory(root);
  let database;
  if (selectedBackend(dataDir) === 'mysql') {
    const config = databaseConfig ?? mysqlConfig();
    assertTarget(dataDir, config);
    database = new MysqlDatabase(config, dataDir);
  } else database = new TavernaDatabase(resolve(dataDir, 'taverna.sqlite'));
  const missingLegacy = ['config', 'estado', 'xp', 'atividades'].some(
    (name) =>
      existsSync(resolve(dataDir, name + '.json')) &&
      !database.db.prepare('SELECT 1 FROM stores WHERE name=?').get(name),
  );
  if (missingLegacy && existsSync(resolve(dataDir, 'bot.pid'))) {
    const pid = Number(readFileSync(resolve(dataDir, 'bot.pid'), 'utf8'));
    let alive = false;
    if (Number.isSafeInteger(pid) && pid > 0) {
      try {
        process.kill(pid, 0);
        alive = true;
      } catch (error) {
        alive = error.code === 'EPERM';
      }
    }
    if (alive) {
      database.close();
      throw new Error('Pare a versão anterior do bot antes de migrar os dados para SQLite.');
    }
  }
  database.migrateJson(dataDir);
  // applicationId é somente o padrão da primeira instalação. Um banco existente mantém seu ID.
  // Trocar de aplicativo exige migração explícita; não apague data para forçar essa troca.
  const vault = new SecretVault(database, {
      ...(process.env.TAVERNA_HOSTING === 'discloud'
        ? { pendingWindowsSecrets: PENDING_WINDOWS_INTEGRATIONS }
        : {}),
      ...vaultOptions,
    }),
    settings = database.store('runtime', {
      membersIntent: true,
      applicationId: '1572012073309962380',
    });
  const envPath = resolve(root, '.env');
  // Compatibilidade com instalações antigas. O .env não é a configuração principal atual.
  if (migrateToken && existsSync(envPath)) {
    const content = readFileSync(envPath, 'utf8'),
      previous = parse(content);
    if (previous.DISCORD_TOKEN) {
      if (!vault.has('bot_token')) vault.set('bot_token', previous.DISCORD_TOKEN.trim());
      if (!vault.get('bot_token')) throw new Error('A migração do cofre não foi verificada.');
      if (previous.GUILD_MEMBERS_INTENT != null) {
        settings.data.membersIntent = previous.GUILD_MEMBERS_INTENT === 'true';
        settings.save();
      }
      // Remove a credencial da configuração legada somente depois de verificar o cofre e salvar as opções.
      writeFileSync(
        envPath,
        content
          .split(/\r?\n/)
          .filter((line) => !/^\s*(?:export\s+)?DISCORD_TOKEN\s*=/.test(line))
          .join('\n'),
        { mode: 0o600 },
      );
    }
  }
  const local = relative(resolve(root), dataDir);
  if (!existsSync(resolve(root, 'runtime.json'))) {
    const runtimePath = resolve(root, 'runtime.json');
    writeFileSync(
      runtimePath + '.tmp',
      JSON.stringify(
        {
          dataDir:
            !local.startsWith('..') && !isAbsolute(local)
              ? './' + local.replaceAll('\\', '/')
              : dataDir,
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
    renameSync(runtimePath + '.tmp', runtimePath);
  }
  return { root: resolve(root), dataDir, database, vault, settings };
}
