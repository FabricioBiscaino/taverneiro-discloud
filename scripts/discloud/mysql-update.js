import { DatabaseSync } from 'node:sqlite';
import { existsSync, lstatSync, readFileSync, unlinkSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { MysqlConnection, mysqlConfig } from '../../src/mysql-connection.js';
import { assertTarget, selectedBackend } from '../../src/mysql-migration.js';
import { MysqlDatabase, assertSnapshot, compareSnapshot } from '../../src/mysql-database.js';
import { TABLES, identifier, MIGRATION_KEY } from '../../src/mysql-schema.js';
import { preserveStores } from './validation.js';

function sourceOf(job) {
  if (job.databaseBackend !== 'mysql' || selectedBackend(job.dataDir) !== 'mysql')
    throw Error('A atualização não pertence ao banco MySQL atual.');
  const receipt = assertTarget(job.dataDir, mysqlConfig());
  if (
    job.databaseTarget !== receipt.target ||
    dirname(job.databaseBackup) !== resolve(job.dataDir, 'atualizacoes', job.id) ||
    lstatSync(job.databaseBackup).isSymbolicLink() ||
    createHash('sha256').update(readFileSync(job.databaseBackup)).digest('hex') !==
      job.databaseSha256
  )
    throw Error('Backup ou destino MySQL incompatível com esta atualização.');
  const source = new DatabaseSync(job.databaseBackup, { readOnly: true });
  try {
    assertSnapshot(source);
    const marker = JSON.parse(
      source.prepare('SELECT value FROM metadata WHERE name=?').get(MIGRATION_KEY)?.value ?? '{}',
    );
    if (marker.target !== receipt.target || marker.sourceHash !== receipt.sourceHash)
      throw Error('O backup não pertence à migração MySQL atual.');
    return source;
  } catch (error) {
    source.close();
    throw error;
  }
}
export async function preserveMysql(job) {
  const source = sourceOf(job);
  source.close();
  const database = new MysqlDatabase(mysqlConfig(), job.dataDir),
    directory = resolve(
      job.dataDir,
      'atualizacoes',
      job.id,
      'validacao-' + randomBytes(6).toString('hex'),
    );
  mkdirSync(directory, { mode: 0o700 });
  let file;
  try {
    file = await database.backup(directory, { force: true });
    preserveStores(job.databaseBackup, file);
    const before = new DatabaseSync(job.databaseBackup, { readOnly: true }),
      after = new DatabaseSync(file, { readOnly: true });
    try {
      for (const name of ['secrets']) {
        const columns = TABLES[name].columns,
          rows = before.prepare('SELECT * FROM ' + name + ' ORDER BY name').all(),
          current = after.prepare('SELECT * FROM ' + name + ' ORDER BY name').all();
        if (
          JSON.stringify(rows.map((r) => columns.map((c) => r[c]))) !==
          JSON.stringify(current.map((r) => columns.map((c) => r[c])))
        )
          throw Error('O cofre mudou durante a atualização.');
      }
    } finally {
      before.close();
      after.close();
    }
  } finally {
    database.close();
    if (file && existsSync(file)) unlinkSync(file);
  }
}
export async function restoreMysql(job) {
  const source = sourceOf(job),
    config = mysqlConfig(),
    database = new MysqlDatabase(config, job.dataDir);
  try {
    // Guarda também a situação anterior à recuperação. Nunca apagar a única cópia atual.
    await database.backup(
      resolve(job.dataDir, 'atualizacoes', job.id, 'antes-recuperacao-mysql-' + Date.now()),
      { force: true },
    );
    const db = database.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      const sourceIdentity = (name) =>
          JSON.parse(
            source.prepare('SELECT value FROM stores WHERE name=?').get(name)?.value ?? '{}',
          ),
        currentIdentity = (name) =>
          JSON.parse(db.prepare('SELECT value FROM stores WHERE name=?').get(name)?.value ?? '{}');
      if (
        sourceIdentity('config').guildId !== currentIdentity('config').guildId ||
        sourceIdentity('runtime').applicationId !== currentIdentity('runtime').applicationId
      )
        throw Error('O backup não pertence a esta comunidade/aplicação.');
      const names = Object.keys(TABLES);
      for (const name of [...names].reverse()) db.exec('DELETE FROM ' + identifier(name));
      for (const name of names) {
        const columns = TABLES[name].columns,
          insert = db.prepare(
            `INSERT INTO ${identifier(name)} (${columns.map(identifier).join(',')}) VALUES (${columns.map(() => '?').join(',')})`,
          );
        for (const row of source.prepare('SELECT * FROM ' + identifier(name)).iterate())
          insert.run(...columns.map((c) => row[c]));
      }
      compareSnapshot(source, db, { omitMigration: false });
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  } finally {
    database.close();
    source.close();
  }
}
