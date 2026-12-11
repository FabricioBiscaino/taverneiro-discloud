// Driver assíncrono isolado: preserva a API transacional síncrona do bot legado.
// Nunca imprimir SQL, valores, credenciais ou erros brutos do driver.
import { workerData } from 'node:worker_threads';
import mysql from 'mysql2/promise';
import { TABLES, identifier, translateSql } from './mysql-schema.js';
const { port, signal, config } = workerData;
const state = new Int32Array(signal);
let connection,
  transaction = false,
  writeLock = false,
  unavailable = false;
const lockName = workerData.lockName;
function reply(value) {
  port.postMessage(value);
  Atomics.store(state, 0, 1);
  Atomics.notify(state, 0);
}
async function query(sql, params = []) {
  return (
    await connection.query({
      sql,
      values: params.map((v) => (v instanceof Uint8Array ? Buffer.from(v) : v)),
      timeout: 5000,
    })
  )[0];
}
async function lock() {
  const rows = await query('SELECT GET_LOCK(?,3) AS acquired', [lockName]);
  if (rows[0].acquired !== 1) throw Object.assign(Error(), { code: 'TAVERNA_BUSY' });
  writeLock = true;
}
async function unlock() {
  if (writeLock) {
    await query('SELECT RELEASE_LOCK(?)', [lockName]);
    writeLock = false;
  }
}
async function operation({ method, sql, params = [] }) {
  if (unavailable) throw Object.assign(Error(), { code: 'PROTOCOL_CONNECTION_LOST', fatal: true });
  if (method === 'close') {
    await connection.end();
    return null;
  }
  if (method === 'beginRead') {
    if (transaction) throw Error('Transação já aberta.');
    await query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
    transaction = true;
    return null;
  }
  if (/^BEGIN(?: IMMEDIATE)?$/i.test(sql)) {
    if (transaction) throw Error('Transação já aberta.');
    await lock();
    try {
      await query('START TRANSACTION');
      transaction = true;
    } catch (e) {
      await unlock();
      throw e;
    }
    return null;
  }
  if (/^(COMMIT|ROLLBACK)$/i.test(sql)) {
    try {
      await query(sql);
    } finally {
      transaction = false;
      await unlock();
    }
    return null;
  }
  const translated = translateSql(sql),
    write = !/^(SELECT|SHOW)\b/i.test(translated);
  if (write && !transaction) await lock();
  try {
    const rows = await query(translated, params);
    if (method === 'run') return { changes: rows.affectedRows, lastInsertRowid: rows.insertId };
    return method === 'get' ? rows[0] : rows;
  } finally {
    if (write && !transaction) await unlock();
  }
}
try {
  connection = await mysql.createConnection(config);
  connection.on('error', () => {
    unavailable = true;
  });
  await query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
  await query("SET SESSION sql_mode='STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION'");
  await query('SET SESSION innodb_lock_wait_timeout=3');
  if (workerData.initialize) {
    await lock();
    try {
      for (const [name, table] of Object.entries(TABLES))
        await query(
          `CREATE TABLE IF NOT EXISTS ${identifier(name)} (${table.mysql}) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`,
        );
    } finally {
      await unlock();
    }
  }
  if (workerData.initialize || workerData.verifySchema) await verifySchema();
  reply({ ok: true });
} catch (error) {
  connection?.destroy();
  reply({ ok: false, code: error.code });
}
port.on('message', async (message) => {
  try {
    reply({ ok: true, result: await operation(message) });
  } catch (error) {
    const fatal =
      error.fatal ||
      [
        'PROTOCOL_CONNECTION_LOST',
        'PROTOCOL_SEQUENCE_TIMEOUT',
        'ECONNRESET',
        'ETIMEDOUT',
        'EPIPE',
      ].includes(error.code);
    if (fatal) connection?.destroy();
    reply({ ok: false, code: error.code, fatal: !!fatal });
  }
});

async function verifySchema() {
  const tables = await query(
    'SELECT TABLE_NAME AS name,ENGINE AS engine,TABLE_COLLATION AS collation FROM information_schema.tables WHERE table_schema=DATABASE()',
  );
  const columns = await query(
    'SELECT TABLE_NAME AS tableName,COLUMN_NAME AS name,COLUMN_TYPE AS type,IS_NULLABLE AS nullable FROM information_schema.columns WHERE table_schema=DATABASE() ORDER BY TABLE_NAME,ORDINAL_POSITION',
  );
  const indexes = await query(
    'SELECT TABLE_NAME AS tableName,INDEX_NAME AS indexName,COLUMN_NAME AS name FROM information_schema.statistics WHERE table_schema=DATABASE() AND NON_UNIQUE=0 ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX',
  );
  for (const [name, definition] of Object.entries(TABLES)) {
    const table = tables.find((t) => t.name === name),
      found = columns.filter((c) => c.tableName === name);
    if (
      table?.engine !== 'InnoDB' ||
      table.collation !== 'utf8mb4_bin' ||
      JSON.stringify(found.map((c) => c.name)) !== JSON.stringify(definition.columns)
    )
      throw Error('Esquema incompatível.');
    for (const column of found) {
      const expected = new RegExp('(?:^|,)' + column.name + ' ([A-Z]+(?:\\(\\d+\\))?)')
        .exec(definition.mysql)?.[1]
        ?.toLowerCase();
      if (column.type !== expected || column.nullable !== 'NO')
        throw Error('Tipo de coluna incompatível.');
    }
    const primary = indexes
      .filter((i) => i.tableName === name && i.indexName === 'PRIMARY')
      .map((i) => i.name);
    if (JSON.stringify(primary) !== JSON.stringify(definition.key))
      throw Error('Chave primária incompatível.');
  }
  const publicationUnique = indexes.filter(
    (i) => i.tableName === 'activity_publications' && i.indexName !== 'PRIMARY',
  );
  if (
    JSON.stringify(publicationUnique.map((i) => i.name)) !==
    JSON.stringify(['guild', 'channel', 'message'])
  )
    throw Error('Vínculo único incompatível.');
  const references =
    await query(`SELECT k.COLUMN_NAME AS name,k.REFERENCED_TABLE_NAME AS parent,k.REFERENCED_COLUMN_NAME AS parentColumn,r.DELETE_RULE AS deleteRule
    FROM information_schema.key_column_usage k JOIN information_schema.referential_constraints r
    ON k.CONSTRAINT_SCHEMA=r.CONSTRAINT_SCHEMA AND k.TABLE_NAME=r.TABLE_NAME AND k.CONSTRAINT_NAME=r.CONSTRAINT_NAME
    WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='audit_message_media' ORDER BY k.ORDINAL_POSITION`);
  if (
    JSON.stringify(references.map((r) => [r.name, r.parent, r.parentColumn, r.deleteRule])) !==
    JSON.stringify([
      ['guild', 'audit_message_cache', 'guild', 'CASCADE'],
      ['message', 'audit_message_cache', 'message', 'CASCADE'],
    ])
  )
    throw Error('Relacionamento incompatível.');
}
