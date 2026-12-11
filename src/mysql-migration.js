import { DatabaseSync, backup } from 'node:sqlite';
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  chmodSync,
  mkdirSync,
  lstatSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { MysqlConnection, mysqlTarget } from './mysql-connection.js';
import { assertSnapshot, compareSnapshot } from './mysql-database.js';
import { TABLES, identifier, MIGRATION_KEY } from './mysql-schema.js';
export const backendFile = (dir) => resolve(dir, 'banco-mysql.json');
export function selectedBackend(dataDir, env = process.env) {
  const requested = env.TAVERNA_DATABASE || '',
    marker = backendFile(dataDir);
  if (requested && !['sqlite', 'mysql'].includes(requested))
    throw Error('TAVERNA_DATABASE deve ser sqlite ou mysql.');
  if (existsSync(marker)) {
    if (requested === 'sqlite')
      throw Error('Os dados atuais estão no MySQL. Não reabrir o SQLite antigo.');
    return 'mysql';
  }
  return requested || 'sqlite';
}
export function assertTarget(dataDir, config) {
  if (!existsSync(backendFile(dataDir))) throw Error('Recibo da migração MySQL ausente.');
  const receipt = JSON.parse(readFileSync(backendFile(dataDir), 'utf8'));
  if (receipt.schema !== 1 || receipt.target !== mysqlTarget(config))
    throw Error(
      'A conexão MySQL não corresponde ao destino da migração. Os dados não foram substituídos.',
    );
  return receipt;
}
export async function migrateMysql(
  dataDir,
  config,
  { sqliteFile = resolve(dataDir, 'taverna.sqlite') } = {},
) {
  if (existsSync(backendFile(dataDir))) {
    assertTarget(dataDir, config);
    return { already: true };
  }
  for (const name of ['bot.pid', 'painel.pid', 'background.pid']) {
    const file = resolve(dataDir, name);
    if (!existsSync(file)) continue;
    const pid = Number(readFileSync(file, 'utf8'));
    if (!Number.isSafeInteger(pid) || pid <= 0) throw Error('Registro de processo inválido.');
    let alive = false;
    try {
      process.kill(pid, 0);
      alive = true;
    } catch (e) {
      alive = e.code === 'EPERM';
    }
    if (alive) throw Error('Pare bot e painel antes de migrar para MySQL.');
  }
  if (!existsSync(sqliteFile) || lstatSync(sqliteFile).isSymbolicLink())
    throw Error('Banco SQLite de origem ausente ou inválido. Não criar outro banco.');
  const dir = resolve(dataDir, 'backups');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const copy = resolve(
      dir,
      'antes-mysql-' + Date.now() + '-' + randomBytes(4).toString('hex') + '.sqlite',
    ),
    original = new DatabaseSync(sqliteFile, { readOnly: true });
  try {
    await backup(original, copy);
    chmodSync(copy, 0o600);
  } finally {
    original.close();
  }
  const source = new DatabaseSync(copy, { readOnly: true });
  let connection;
  try {
    const names = assertSnapshot(source),
      target = mysqlTarget(config),
      fingerprint = createHash('sha256').update(readFileSync(copy)).digest('hex');
    connection = new MysqlConnection(config);
    const tables = connection
      .prepare(
        'SELECT table_name AS name FROM information_schema.tables WHERE table_schema=DATABASE()',
      )
      .all();
    if (tables.some((t) => !TABLES[t.name]))
      throw Error('O MySQL contém tabelas de outra aplicação. Nenhum dado foi substituído.');
    const previous = tables.some((t) => t.name === 'metadata')
      ? connection.prepare('SELECT value FROM metadata WHERE name=?').get(MIGRATION_KEY)
      : null;
    if (previous) {
      const receipt = JSON.parse(previous.value);
      // Permite retomar após COMMIT e antes de gravar o recibo local, sem importar de novo.
      if (receipt.sourceHash !== sourceDigest(source) || receipt.target !== target)
        throw Error('O MySQL já tem outra migração. Nenhum dado foi substituído.');
    } else {
      for (const { name } of tables)
        if (connection.prepare('SELECT 1 FROM ' + identifier(name) + ' LIMIT 1').get())
          throw Error('O banco MySQL não está vazio. Nenhum dado foi substituído.');
      connection.close();
      connection = new MysqlConnection(config, { initialize: true });
      connection.exec('BEGIN IMMEDIATE');
      try {
        // Refaz a conferência dentro do bloqueio compartilhado pelos escritores do aplicativo.
        for (const name of Object.keys(TABLES))
          if (connection.prepare('SELECT 1 FROM ' + identifier(name) + ' LIMIT 1').get())
            throw Error('O destino recebeu dados durante a migração. Importação cancelada.');
        for (const name of names) {
          const columns = TABLES[name].columns,
            insert = connection.prepare(
              `INSERT INTO ${identifier(name)} (${columns.map(identifier).join(',')}) VALUES (${columns.map(() => '?').join(',')})`,
            );
          for (const row of source.prepare('SELECT * FROM ' + identifier(name)).iterate())
            insert.run(...columns.map((c) => row[c]));
        }
        compareSnapshot(source, connection);
        const receipt = {
          schema: 1,
          target,
          sourceHash: sourceDigest(source),
          backupHash: fingerprint,
          created: new Date().toISOString(),
        };
        connection
          .prepare('INSERT INTO metadata(name,value) VALUES(?,?)')
          .run(MIGRATION_KEY, JSON.stringify(receipt));
        connection.exec('COMMIT');
      } catch (error) {
        connection.exec('ROLLBACK');
        throw error;
      }
    }
    compareSnapshot(source, connection);
    const receipt = JSON.parse(
      connection.prepare('SELECT value FROM metadata WHERE name=?').get(MIGRATION_KEY).value,
    );
    const file = backendFile(dataDir),
      temp = file + '.tmp-' + randomBytes(6).toString('hex');
    writeFileSync(temp, JSON.stringify(receipt, null, 2), { flag: 'wx', mode: 0o600 });
    renameSync(temp, file);
    return { already: false, backup: copy };
  } finally {
    connection?.close();
    source.close();
  }
}
function sourceDigest(source) {
  const hash = createHash('sha256');
  for (const name of assertSnapshot(source).sort()) {
    hash.update(name);
    const columns = TABLES[name].columns;
    for (const row of source
      .prepare(
        `SELECT * FROM ${identifier(name)} ORDER BY ${TABLES[name].key.map(identifier).join(',')}`,
      )
      .iterate())
      hash.update(
        JSON.stringify(
          columns.map((c) => (Buffer.isBuffer(row[c]) ? row[c].toString('base64') : row[c])),
        ),
      );
  }
  return hash.digest('hex');
}
