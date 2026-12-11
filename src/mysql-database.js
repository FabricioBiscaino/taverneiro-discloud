import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync, renameSync, chmodSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { setImmediate } from 'node:timers/promises';
import { MysqlConnection } from './mysql-connection.js';
import { TavernaDatabase, SqliteStore } from './database.js';
import { TABLES, identifier, MIGRATION_KEY, pageSize } from './mysql-schema.js';

export function sqliteTables(source) {
  const names = source
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .all()
    .map((r) => r.name);
  if (
    names.some((name) => !TABLES[name]) ||
    ['stores', 'secrets', 'metadata'].some((name) => !names.includes(name))
  )
    throw Error('O backup tem tabelas incompatíveis. A migração não alterou o banco de origem.');
  for (const name of names) {
    const columns = source
      .prepare('PRAGMA table_info(' + name + ')')
      .all()
      .map((c) => c.name);
    if (JSON.stringify(columns) !== JSON.stringify(TABLES[name].columns))
      throw Error('O esquema do backup é incompatível: ' + name);
  }
  return names;
}
export function assertSnapshot(source) {
  if (
    Object.values(source.prepare('PRAGMA integrity_check').get())[0] !== 'ok' ||
    source.prepare('PRAGMA foreign_key_check').all().length
  )
    throw Error('Backup inválido ou com relacionamentos inconsistentes.');
  return sqliteTables(source);
}
export function recordHash(row, columns) {
  return createHash('sha256')
    .update(
      JSON.stringify(
        columns.map((c) => {
          const v = row[c];
          return Buffer.isBuffer(v) || v instanceof Uint8Array
            ? { blob: Buffer.from(v).toString('base64') }
            : v;
        }),
      ),
    )
    .digest('hex');
}
export function compareSnapshot(source, target, { omitMigration = true } = {}) {
  for (const name of assertSnapshot(source)) {
    const { columns, key } = TABLES[name],
      fields = columns.map(identifier).join(','),
      select = `SELECT ${fields} FROM ${identifier(name)} ORDER BY ${key.map(identifier).join(',')}`;
    let offset = 0;
    const iter = source.prepare(select).iterate();
    function nextSource() {
      let entry = iter.next();
      while (
        !entry.done &&
        omitMigration &&
        name === 'metadata' &&
        entry.value.name === MIGRATION_KEY
      )
        entry = iter.next();
      return entry;
    }
    for (;;) {
      const rows = target.prepare(select + ' LIMIT ' + pageSize(name) + ' OFFSET ?').all(offset);
      if (!rows.length) break;
      offset += rows.length;
      for (const row of rows) {
        if (omitMigration && name === 'metadata' && row.name === MIGRATION_KEY) continue;
        const before = nextSource();
        if (before.done || recordHash(before.value, columns) !== recordHash(row, columns))
          throw Error('A verificação dos dados falhou na tabela ' + name + '.');
      }
    }
    if (!nextSource().done) throw Error('Registros ausentes na tabela ' + name + '.');
  }
}
export async function snapshotMysql(connection, file) {
  const dest = new DatabaseSync(file);
  chmodSync(file, 0o600);
  try {
    dest.exec('PRAGMA foreign_keys=ON; BEGIN IMMEDIATE');
    for (const [name, table] of Object.entries(TABLES))
      dest.exec(`CREATE TABLE ${identifier(name)} (${table.sqlite})`);
    connection.beginRead();
    try {
      for (const [name, { columns, key }] of Object.entries(TABLES)) {
        const query = `SELECT ${columns.map(identifier).join(',')} FROM ${identifier(name)} ORDER BY ${key.map(identifier).join(',')} LIMIT ${pageSize(name)} OFFSET ?`,
          insert = dest.prepare(
            `INSERT INTO ${identifier(name)} (${columns.map(identifier).join(',')}) VALUES (${columns.map(() => '?').join(',')})`,
          );
        let offset = 0;
        for (;;) {
          const rows = connection.prepare(query).all(offset);
          if (!rows.length) break;
          for (const row of rows) insert.run(...columns.map((c) => row[c]));
          offset += rows.length;
          await setImmediate();
        }
      }
      dest.exec('COMMIT');
      assertSnapshot(dest);
      connection.exec('COMMIT');
    } catch (error) {
      connection.exec('ROLLBACK');
      throw error;
    }
  } finally {
    dest.close();
  }
}
export class MysqlDatabase {
  constructor(config, dataDir, { initialize = false } = {}) {
    this.kind = 'mysql';
    this.config = config;
    this.dataDir = resolve(dataDir);
    this.db = new MysqlConnection(config, { initialize, verifySchema: true });
    try {
      if (!this.db.prepare('SELECT value FROM metadata WHERE name=?').get(MIGRATION_KEY))
        throw Error('A migração MySQL ainda não foi concluída. O bot não abrirá um banco vazio.');
    } catch (error) {
      this.db.close();
      throw error;
    }
  }
  store(name, defaults) {
    return new SqliteStore(this, name, defaults);
  }
  migrateJson() {
    /* O banco remoto contém a importação validada; não reimportar JSON legado. */
  }
  async backup(directory, { force = false, now = Date.now() } = {}) {
    if (this.backupJob) return this.backupJob;
    this.backupJob = (async () => {
      const dir = resolve(directory);
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const day = new Date(now).toISOString().slice(0, 10),
        target = join(dir, `taverna-${day}${force ? '-' + now : ''}.sqlite`);
      if (existsSync(target)) {
        this.pruneBackups(dir, now, target);
        return target;
      }
      const temp = target + '.tmp';
      if (existsSync(temp))
        throw Error(
          'Existe um backup incompleto. Preserve-o e verifique antes de tentar novamente.',
        );
      const connection = new MysqlConnection(this.config, { verifySchema: true });
      try {
        await snapshotMysql(connection, temp);
        renameSync(temp, target);
      } catch (error) {
        if (existsSync(temp)) unlinkSync(temp);
        throw error;
      } finally {
        connection.close();
      }
      this.pruneBackups(dir, now, target);
      return target;
    })().finally(() => {
      this.backupJob = null;
    });
    return this.backupJob;
  }
  pruneBackups(...args) {
    return TavernaDatabase.prototype.pruneBackups.apply(this, args);
  }
  close() {
    this.db.close();
  }
}
