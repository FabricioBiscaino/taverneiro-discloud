// Esquemas controlados pelo aplicativo. Nunca executar DDL vindo de um backup.
export const TABLES = Object.freeze({
  stores: {
    columns: ['name', 'value', 'revision', 'updated'],
    key: ['name'],
    sqlite:
      'name TEXT PRIMARY KEY,value TEXT NOT NULL CHECK(json_valid(value)),revision INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL',
    mysql:
      'name VARCHAR(80) PRIMARY KEY,value LONGTEXT NOT NULL CHECK(JSON_VALID(value)),revision BIGINT NOT NULL DEFAULT 0,updated BIGINT NOT NULL',
  },
  secrets: {
    columns: ['name', 'provider', 'ciphertext', 'updated'],
    key: ['name'],
    sqlite:
      'name TEXT PRIMARY KEY,provider TEXT NOT NULL,ciphertext BLOB NOT NULL,updated INTEGER NOT NULL',
    mysql:
      'name VARCHAR(80) PRIMARY KEY,provider VARCHAR(80) NOT NULL,ciphertext LONGBLOB NOT NULL,updated BIGINT NOT NULL',
  },
  metadata: {
    columns: ['name', 'value'],
    key: ['name'],
    sqlite: 'name TEXT PRIMARY KEY,value TEXT NOT NULL',
    mysql: 'name VARCHAR(80) PRIMARY KEY,value LONGTEXT NOT NULL',
  },
  audit_message_cache: {
    columns: ['guild', 'message', 'channel', 'snapshot', 'expires'],
    key: ['guild', 'message'],
    sqlite:
      'guild TEXT NOT NULL,message TEXT NOT NULL,channel TEXT NOT NULL,snapshot TEXT NOT NULL,expires INTEGER NOT NULL,PRIMARY KEY(guild,message)',
    mysql:
      'guild VARCHAR(32) NOT NULL,message VARCHAR(32) NOT NULL,channel VARCHAR(32) NOT NULL,snapshot LONGTEXT NOT NULL,expires BIGINT NOT NULL,PRIMARY KEY(guild,message),INDEX audit_expiry(expires,message)',
  },
  audit_message_media: {
    columns: ['guild', 'message', 'attachment', 'bytes'],
    key: ['guild', 'message', 'attachment'],
    sqlite:
      'guild TEXT NOT NULL,message TEXT NOT NULL,attachment TEXT NOT NULL,bytes BLOB NOT NULL,PRIMARY KEY(guild,message,attachment),FOREIGN KEY(guild,message) REFERENCES audit_message_cache(guild,message) ON DELETE CASCADE',
    mysql:
      'guild VARCHAR(32) NOT NULL,message VARCHAR(32) NOT NULL,attachment VARCHAR(32) NOT NULL,bytes LONGBLOB NOT NULL,PRIMARY KEY(guild,message,attachment),FOREIGN KEY(guild,message) REFERENCES audit_message_cache(guild,message) ON DELETE CASCADE',
  },
  highlight_media: {
    columns: ['guild', 'clip', 'name', 'mime', 'hash', 'bytes'],
    key: ['guild', 'clip'],
    sqlite:
      'guild TEXT NOT NULL,clip TEXT NOT NULL,name TEXT NOT NULL,mime TEXT NOT NULL,hash TEXT NOT NULL,bytes BLOB NOT NULL,PRIMARY KEY(guild,clip)',
    mysql:
      'guild VARCHAR(32) NOT NULL,clip VARCHAR(80) NOT NULL,name TEXT NOT NULL,mime VARCHAR(255) NOT NULL,hash VARCHAR(64) NOT NULL,bytes LONGBLOB NOT NULL,PRIMARY KEY(guild,clip)',
  },
  activity_publications: {
    columns: ['guild', 'board', 'playlist', 'owner', 'channel', 'message', 'bot'],
    key: ['guild', 'board'],
    sqlite:
      'guild TEXT NOT NULL,board TEXT NOT NULL,playlist TEXT NOT NULL,owner TEXT NOT NULL,channel TEXT NOT NULL,message TEXT NOT NULL,bot TEXT NOT NULL,PRIMARY KEY(guild,board),UNIQUE(guild,channel,message)',
    mysql:
      'guild VARCHAR(32) NOT NULL,board VARCHAR(80) NOT NULL,playlist VARCHAR(80) NOT NULL,owner VARCHAR(32) NOT NULL,channel VARCHAR(32) NOT NULL,message VARCHAR(32) NOT NULL,bot VARCHAR(32) NOT NULL,PRIMARY KEY(guild,board),UNIQUE(guild,channel,message)',
  },
});
export const MIGRATION_KEY = 'taverneiro_mysql_migration_v1';
export const pageSize = (name) =>
  ['highlight_media', 'audit_message_media'].includes(name) ? 1 : 25;
export function identifier(name) {
  if (!/^[a-z_][a-z_0-9]*$/.test(name)) throw Error('Identificador de banco inválido.');
  return '`' + name + '`';
}
export function translateSql(input) {
  let sql = input.trim().replace(/;$/, '');
  if (/^DELETE FROM audit_message_cache WHERE rowid IN /i.test(sql))
    return `DELETE c FROM audit_message_cache c JOIN (SELECT guild,message FROM
      (SELECT guild,message FROM audit_message_cache ORDER BY expires DESC,message DESC
      LIMIT 18446744073709551615 OFFSET ?) kept) old ON old.guild=c.guild AND old.message=c.message`;
  if (/json_each\(/i.test(sql)) {
    const match = /DELETE FROM (highlight_media|activity_publications) WHERE guild=\?/i.exec(sql);
    if (!match) throw Error('Consulta JSON não reconhecida.');
    const table = match[1],
      property = table === 'highlight_media' ? 'clipes' : 'registros',
      field = table === 'highlight_media' ? 'clip' : 'board';
    return `DELETE FROM ${table} WHERE guild=? AND NOT EXISTS (SELECT 1 FROM stores
      WHERE name='atividades' AND JSON_CONTAINS_PATH(value,'one',
      CONCAT('$.${property}.',JSON_QUOTE(${table}.${field}))))`;
  }
  if (/^SELECT 1 FROM sqlite_master WHERE type='table' AND name=\?$/i.test(sql))
    return 'SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=?';
  // A revisão permanece o controle de concorrência, mesmo quando não há transação explícita.
  const conflict = /\s+ON CONFLICT\([a-z_,]+\) DO UPDATE SET (.+)$/is.exec(sql);
  if (conflict) {
    sql =
      sql.slice(0, conflict.index) +
      ' AS incoming ON DUPLICATE KEY UPDATE ' +
      conflict[1].replace(/excluded\./g, 'incoming.');
  } else if (/^INSERT OR IGNORE INTO /i.test(sql)) {
    const table = /^INSERT OR IGNORE INTO ([a-z_]+)/i.exec(sql)?.[1];
    if (!TABLES[table]) throw Error('Tabela de inserção não reconhecida.');
    const key = TABLES[table].key[0];
    sql =
      sql.replace(/^INSERT OR IGNORE INTO /i, 'INSERT INTO ') +
      ` ON DUPLICATE KEY UPDATE ${identifier(key)}=${identifier(key)}`;
  } else if (/^INSERT OR REPLACE INTO audit_message_media/i.test(sql)) {
    sql =
      sql.replace(/^INSERT OR REPLACE INTO /i, 'INSERT INTO ') +
      ' AS incoming ON DUPLICATE KEY UPDATE bytes=incoming.bytes';
  }
  if (/PRAGMA|sqlite_master|ON CONFLICT|INSERT OR|json_each|\browid\b/i.test(sql))
    throw Error('Consulta SQLite ainda não adaptada para MySQL.');
  return sql;
}
