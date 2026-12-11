import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
  realpathSync,
  lstatSync,
  copyFileSync,
} from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import mysql from 'mysql2/promise';
import { TavernaDatabase } from '../../src/database.js';
import { MysqlDatabase, assertSnapshot, compareSnapshot } from '../../src/mysql-database.js';
import { MysqlConnection, mysqlConfig } from '../../src/mysql-connection.js';
import {
  migrateMysql,
  selectedBackend,
  assertTarget,
  backendFile,
} from '../../src/mysql-migration.js';
import { TABLES, translateSql } from '../../src/mysql-schema.js';
import { SecretVault } from '../../src/vault.js';
import { restorePanelBackup, inspectPanelBackup } from '../../src/panel-backups.js';
import { restoreMysql, preserveMysql } from './mysql-update.js';
import worker from '../atualizador-worker.cjs';
import { AuditMessageCache } from '../../src/audit-message-cache.js';
import { prepareHostingRuntime } from './bootstrap.js';
import { probeYoutube } from '../../src/youtube-panel.js';
import { YOUTUBE_COOKIE_SECRET, YoutubeAccess } from '../../src/youtube-access.js';
import { resolveTrack } from '../../src/music.js';
const integrated = process.env.TAVERNA_TEST_MYSQL === '1';
function folder(t) {
  const root = realpathSync(resolve('work'));
  const dir = mkdtempSync(join(root, 'mysql-synthetic-'));
  t.after(() => {
    assert.equal(dirname(realpathSync(dir)), root);
    assert.equal(lstatSync(dir).isSymbolicLink(), false);
    assert.match(dir.split(/[\\/]/).at(-1), /^mysql-synthetic-/);
    rmSync(dir, { recursive: true });
  });
  return dir;
}
test('configuração MySQL valida campos privados, porta e TLS sem expor a senha', () => {
  assert.throws(() => mysqlConfig({}), /Configure MYSQL_HOST/);
  const env = {
    MYSQL_HOST: '127.0.0.1',
    MYSQL_DATABASE: 'teste',
    MYSQL_USER: 'teste',
    MYSQL_PASSWORD: 'synthetic-secret',
  };
  assert.throws(() => mysqlConfig({ ...env, MYSQL_PORT: '99999' }), /MYSQL_PORT/);
  assert.throws(() => mysqlConfig({ ...env, MYSQL_SSL: 'insecure' }), /MYSQL_SSL/);
  assert.deepEqual(mysqlConfig({ ...env, MYSQL_SSL: '1' }).ssl, { rejectUnauthorized: true });
  assert.equal(mysqlConfig(env).multipleStatements, false);
});
test('tradução cobre upsert, inserção idempotente, BLOB, retenção e recusa SQL SQLite desconhecido', () => {
  assert.match(
    translateSql(
      'INSERT INTO metadata(name,value) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value',
    ),
    /incoming ON DUPLICATE KEY UPDATE value=incoming.value/,
  );
  assert.match(
    translateSql('INSERT OR IGNORE INTO stores(name,value,updated) VALUES(?,?,?)'),
    /ON DUPLICATE KEY UPDATE/,
  );
  assert.match(
    translateSql(
      'INSERT OR REPLACE INTO audit_message_media(guild,message,attachment,bytes) VALUES(?,?,?,?)',
    ),
    /bytes=incoming.bytes/,
  );
  assert.match(
    translateSql(
      "DELETE FROM highlight_media WHERE guild=? AND NOT EXISTS (SELECT 1 FROM stores,json_each(stores.value,'$.clipes') c)",
    ),
    /JSON_CONTAINS_PATH/,
  );
  assert.throws(() => translateSql('PRAGMA writable_schema=ON'), /ainda não adaptada/);
});
test('recibo impede retorno silencioso ao SQLite e troca de destino', (t) => {
  const home = folder(t);
  assert.equal(selectedBackend(home, {}), 'sqlite');
  writeFileSync(backendFile(home), JSON.stringify({ schema: 1, target: 'other' }));
  assert.equal(selectedBackend(home, {}), 'mysql');
  assert.throws(() => selectedBackend(home, { TAVERNA_DATABASE: 'sqlite' }), /Não reabrir/);
  assert.throws(
    () => assertTarget(home, { host: '127.0.0.1', port: 33316, database: 'teste', user: 'teste' }),
    /não corresponde/,
  );
  assert.throws(() => worker.restoreData({ databaseBackend: 'mysql' }), /supervisor Discloud/);
});
async function fixture(t, { nonempty = false } = {}) {
  // Teste estritamente local: nunca usa as variáveis MYSQL_* da hospedagem.
  const admin = await mysql.createConnection({
    host: '127.0.0.1',
    port: 33316,
    user: 'root',
    password: '',
  });
  const name = 'taverneiro_test_' + randomBytes(8).toString('hex');
  const password = randomBytes(24).toString('hex');
  assert.match(name, /^taverneiro_test_[a-f0-9]{16}$/);
  await admin.query('CREATE DATABASE `' + name + '` CHARACTER SET utf8mb4 COLLATE utf8mb4_bin');
  await admin.query('CREATE USER ?@? IDENTIFIED BY ?', [name, 'localhost', password]);
  await admin.query('GRANT ALL PRIVILEGES ON `' + name + '`.* TO ?@?', [name, 'localhost']);
  t.after(async () => {
    await admin.query('DROP DATABASE `' + name + '`');
    await admin.query('DROP USER ?@?', [name, 'localhost']);
    await admin.end();
  });
  const config = mysqlConfig({
    MYSQL_HOST: '127.0.0.1',
    MYSQL_PORT: '33316',
    MYSQL_DATABASE: name,
    MYSQL_USER: name,
    MYSQL_PASSWORD: password,
  });
  if (nonempty) await admin.query('CREATE TABLE `' + name + '`.foreign_data (id INT PRIMARY KEY)');
  const home = folder(t),
    path = join(home, 'taverna.sqlite'),
    db = new TavernaDatabase(path);
  const configStore = db.store('config', {
    guildId: '1571936917153382551',
    nome: 'Taverna ☕',
    xp: { multiplicador: 2 },
  });
  db.store('runtime', { applicationId: '1572012073309962380' });
  db.store('atividades', {
    registros: { '80': { tipo: 'playlist', nome: 'Músicas 🎵', faixas: [{ titulo: 'Canção' }] } },
    clipes: { 'clip-1': { nome: 'Foto' } },
  });
  db.store('xp', { usuarios: { '1571936917153382552': { pontos: 420 } } });
  const key = '12'.repeat(32),
    vault = new SecretVault(db, { platform: 'linux', key });
  vault.set('bot_token', 'synthetic-discord-token');
  vault.set('github_token', 'synthetic-github-token');
  for (const [name, table] of Object.entries(TABLES))
    db.db.exec('CREATE TABLE IF NOT EXISTS ' + name + ' (' + table.sqlite + ')');
  db.db
    .prepare('INSERT INTO audit_message_cache VALUES(?,?,?,?,?)')
    .run(
      '1571936917153382551',
      '1571936917153382553',
      '1571936917153382554',
      JSON.stringify({ observed: Date.now(), content: 'Olá!' }),
      Date.now() + 86400000,
    );
  db.db
    .prepare('INSERT INTO audit_message_media VALUES(?,?,?,?)')
    .run(
      '1571936917153382551',
      '1571936917153382553',
      '1571936917153382555',
      Buffer.from([0, 255, 1, 2]),
    );
  db.db
    .prepare('INSERT INTO highlight_media VALUES(?,?,?,?,?,?)')
    .run(
      '1571936917153382551',
      'clip-1',
      'imagem.png',
      'image/png',
      'ab'.repeat(32),
      randomBytes(128 * 1024),
    );
  db.db
    .prepare('INSERT INTO activity_publications VALUES(?,?,?,?,?,?,?)')
    .run(
      '1571936917153382551',
      '80',
      '1',
      '1571936917153382552',
      '1571936917153382554',
      '1571936917153382553',
      '1572012073309962380',
    );
  db.close();
  return { config, home, path, key, admin, name, password };
}
test(
  'MySQL 9: migração preserva Unicode, XP, playlists, mídias e cofre sem alterar SQLite',
  { skip: !integrated },
  async (t) => {
    const f = await fixture(t),
      before = readFileSync(f.path);
    await migrateMysql(f.home, f.config);
    assert.deepEqual(readFileSync(f.path), before);
    assert.equal(selectedBackend(f.home, {}), 'mysql');
    const db = new MysqlDatabase(f.config, f.home);
    t.after(() => db.close());
    const source = new DatabaseSync(f.path, { readOnly: true });
    try {
      compareSnapshot(source, db.db);
    } finally {
      source.close();
    }
    assert.equal(
      new SecretVault(db, { platform: 'linux', key: f.key }).get('bot_token'),
      'synthetic-discord-token',
    );
    assert.equal(db.store('config', {}).data.nome, 'Taverna ☕');
    assert.deepEqual(await migrateMysql(f.home, f.config), { already: true });
  },
);
test('MySQL 9: playlist e sessão YouTube migradas continuam utilizáveis pelo teste de áudio e pela busca de música', {skip:!integrated}, async t=>{
  const f=await fixture(t), source=new TavernaDatabase(f.path),
    cookies='# Netscape HTTP Cookie File\n.youtube.com\tTRUE\t/\tTRUE\t9999999999\t__Secure-3PSID\tsynthetic-youtube-session\n';
  const activities=source.store('atividades',{});
  activities.data.playlists={'80':{id:'80',codigo:'1',criador:'1571936917153382552',titulo:'Playlist migrada',faixas:[{source:'youtube',url:'https://www.youtube.com/watch?v=synthetic00',title:'Faixa migrada',duration:200}]}};
  activities.save();new SecretVault(source,{platform:'linux',key:f.key}).set(YOUTUBE_COOKIE_SECRET,cookies);source.close();
  await migrateMysql(f.home,f.config);
  const database=new MysqlDatabase(f.config,f.home);t.after(()=>database.close());
  const runtime={database,dataDir:f.home,vault:new SecretVault(database,{platform:'linux',key:f.key})};
  const check=(args,options)=>{
    assert.equal(readFileSync(args[args.indexOf('--cookies')+1],'utf8'),cookies);
    assert.equal(options.env.MYSQL_PASSWORD,undefined);assert.equal(options.env.TAVERNA_MASTER_KEY,undefined);
  };
  assert.equal((await probeYoutube(runtime,{codigo:'1',posicao:1},async(command,args,options)=>{check(args,options);return {stdout:Buffer.alloc(10240)};})).ok,true);
  assert.equal((await probeYoutube(runtime,{codigo:'1'},async()=>{throw {code:'ENOENT'};})).codigo,'unavailable');
  const track=await resolveTrack('Faixa migrada',120,new YoutubeAccess({vault:runtime.vault,dataDir:f.home}),async(command,args,options)=>{
    check(args,options);return {stdout:JSON.stringify({id:'synthetic00',title:'Faixa migrada',duration:200,availability:'public'})};
  });
  assert.equal(track.url,activities.data.playlists['80'].faixas[0].url);
  assert.equal(database.store('atividades',{}).data.playlists['80'].faixas.length,1);
  assert.equal(runtime.vault.get(YOUTUBE_COOKIE_SECRET),cookies);
});
test(
  'MySQL 9: revisões concorrentes, transações e chaves estrangeiras protegem os dados',
  { skip: !integrated },
  async (t) => {
    const f = await fixture(t);
    await migrateMysql(f.home, f.config);
    const a = new MysqlDatabase(f.config, f.home),
      b = new MysqlDatabase(f.config, f.home);
    t.after(() => {
      a.close();
      b.close();
    });
    const first = a.store('config', {}),
      stale = b.store('config', {});
    first.data.nome = 'Novo nome';
    first.save();
    stale.data.nome = 'Desatualizado';
    assert.throws(() => stale.save(), /outro processo/);
    a.db.exec('BEGIN IMMEDIATE');
    a.db.prepare('DELETE FROM stores WHERE name=?').run('xp');
    a.db.exec('ROLLBACK');
    assert.equal(a.store('xp', {}).data.usuarios['1571936917153382552'].pontos, 420);
    assert.throws(
      () =>
        a.db
          .prepare('INSERT INTO audit_message_media VALUES(?,?,?,?)')
          .run('missing', 'missing', 'missing', Buffer.from('x')),
      /ER_NO_REFERENCED_ROW/,
    );
    assert.equal(
      a.db.prepare('SELECT COALESCE(SUM(length(bytes)),0) total FROM highlight_media').get().total,
      128 * 1024,
    );
  },
);
test(
  'MySQL 9: destino ocupado ou processo vivo bloqueia importação, sem sobrescrever dados',
  { skip: !integrated },
  async (t) => {
    const f = await fixture(t, { nonempty: true });
    await assert.rejects(migrateMysql(f.home, f.config), /outra aplicação/);
    assert.equal(existsSync(backendFile(f.home)), false);
    const g = await fixture(t);
    writeFileSync(join(g.home, 'bot.pid'), String(process.pid));
    await assert.rejects(migrateMysql(g.home, g.config), /Pare bot e painel/);
  },
);
test(
  'MySQL 9: retenção JSON e limite do cache removem apenas registros elegíveis',
  { skip: !integrated },
  async (t) => {
    const f = await fixture(t);
    await migrateMysql(f.home, f.config);
    const db = new MysqlDatabase(f.config, f.home);
    t.after(() => db.close());
    db.db
      .prepare('INSERT INTO highlight_media VALUES(?,?,?,?,?,?)')
      .run(
        '1571936917153382551',
        'orphan',
        'x.png',
        'image/png',
        'cd'.repeat(32),
        Buffer.from('x'),
      );
    const removed = db.db
      .prepare(
        `DELETE FROM highlight_media WHERE guild=? AND NOT EXISTS
    (SELECT 1 FROM stores,json_each(stores.value,'$.clipes') c WHERE stores.name='atividades' AND c.key=highlight_media.clip)`,
      )
      .run('1571936917153382551');
    assert.equal(removed.changes, 1);
    assert.equal(db.db.prepare('SELECT COUNT(*) total FROM highlight_media').get().total, 1);
    const query =
      'INSERT INTO audit_message_cache(guild,message,channel,snapshot,expires) VALUES' +
      Array.from({ length: 2505 }, () => '(?,?,?,?,?)').join(',');
    db.db
      .prepare(query)
      .run(
        ...Array.from({ length: 2505 }, (_, i) => [
          '1571936917153382551',
          String(1700000000000000000n + BigInt(i)),
          '1571936917153382554',
          JSON.stringify({ observed: Date.now() }),
          Date.now() + 86400000,
        ]).flat(),
      );
    const cache = new AuditMessageCache(
      { options: {} },
      () => ({
        canais: { auditoria: '1571936917153382554' },
        auditoria: { ativo: true, conteudoMensagens: true },
      }),
      () => true,
      { database: db },
    );
    t.after(() => clearInterval(cache.timer));
    assert.equal(db.db.prepare('SELECT COUNT(*) total FROM audit_message_cache').get().total, 2500);
    db.db
      .prepare(
        'INSERT OR REPLACE INTO audit_message_media(guild,message,attachment,bytes) VALUES(?,?,?,?)',
      )
      .run('1571936917153382551', '1700000000000002504', 'a', Buffer.from('old'));
    db.db
      .prepare(
        'INSERT OR REPLACE INTO audit_message_media(guild,message,attachment,bytes) VALUES(?,?,?,?)',
      )
      .run('1571936917153382551', '1700000000000002504', 'a', Buffer.from('new'));
    assert.equal(
      db.db
        .prepare('SELECT bytes FROM audit_message_media WHERE attachment=?')
        .get('a')
        .bytes.toString(),
      'new',
    );
  },
);
test(
  'MySQL 9: backup portável e restauração do painel preservam cofre e identidade',
  { skip: !integrated },
  async (t) => {
    const f = await fixture(t);
    await migrateMysql(f.home, f.config);
    const db = new MysqlDatabase(f.config, f.home);
    t.after(() => db.close());
    const file = await db.backup(join(f.home, 'backups'), { force: true });
    const source = new DatabaseSync(file, { readOnly: true });
    try {
      assertSnapshot(source);
      compareSnapshot(source, db.db, { omitMigration: false });
    } finally {
      source.close();
    }
    const runtime = { dataDir: f.home, database: db, settings: db.store('runtime', {}) },
      guildId = db.store('config', {}).data.guildId;
    const name = file.split(/[\\/]/).at(-1),
      preview = inspectPanelBackup(runtime, name, guildId);
    const changed = db.store('config', {});
    changed.data.nome = 'Depois do backup';
    changed.save();
    const result = await restorePanelBackup(
      runtime,
      { confirmacao: 'RESTAURAR', nome: name, hash: preview.hash },
      guildId,
      'synthetic-admin',
      { stop: async () => {}, status: () => ({ executando: false }) },
    );
    assert.match(result.mensagem, /Backup restaurado/);
    assert.equal(db.store('config', {}).data.nome, 'Taverna ☕');
    assert.equal(
      new SecretVault(db, { platform: 'linux', key: f.key }).get('bot_token'),
      'synthetic-discord-token',
    );
    assert.equal(selectedBackend(f.home, {}), 'mysql');
  },
);
test(
  'MySQL 9: atualizador verifica e recupera o banco remoto, sem substituir SQLite antigo',
  { skip: !integrated },
  async (t) => {
    const f = await fixture(t);
    await migrateMysql(f.home, f.config);
    const db = new MysqlDatabase(f.config, f.home);
    t.after(() => db.close());
    const id = randomBytes(12).toString('hex'),
      directory = join(f.home, 'atualizacoes', id);
    mkdirSync(directory, { recursive: true });
    const backup = await db.backup(directory, { force: true }),
      databaseBackup = join(directory, 'database-before.sqlite');
    copyFileSync(backup, databaseBackup);
    const job = {
      id,
      dataDir: f.home,
      databaseBackend: 'mysql',
      databaseTarget: db.db.target,
      databaseBackup,
      databaseSha256: createHash('sha256').update(readFileSync(databaseBackup)).digest('hex'),
    };
    const env = { ...process.env };
    Object.assign(process.env, {
      MYSQL_HOST: '127.0.0.1',
      MYSQL_PORT: '33316',
      MYSQL_DATABASE: f.name,
      MYSQL_USER: f.name,
      MYSQL_PASSWORD: f.password,
    });
    try {
      await preserveMysql(job);
      const data = db.store('xp', {});
      data.data.usuarios = {};
      data.save();
      await assert.rejects(preserveMysql(job), /não preservados/);
      await restoreMysql(job);
      assert.equal(db.store('xp', {}).data.usuarios['1571936917153382552'].pontos, 420);
      await preserveMysql(job);
    } finally {
      for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key];
      Object.assign(process.env, env);
    }
  },
);
test(
  'MySQL 9: inicialização migra uma vez, preserva chave e recusa supervisor antigo',
  { skip: !integrated },
  async (t) => {
    const f = await fixture(t),
      root = join(f.home, 'app');
    mkdirSync(root);
    writeFileSync(
      join(root, 'config.example.json'),
      JSON.stringify({ guildId: '1571936917153382551' }),
    );
    const env = {
      DATA_DIR: f.home,
      TAVERNA_DATABASE: 'mysql',
      MYSQL_HOST: '127.0.0.1',
      MYSQL_PORT: '33316',
      MYSQL_DATABASE: f.name,
      MYSQL_USER: f.name,
      MYSQL_PASSWORD: f.password,
      TAVERNA_MASTER_KEY: f.key,
    };
    const options = { root, env, volumeRoot: dirname(f.home), checkMount: false };
    await assert.rejects(prepareHostingRuntime(options), /Reinicie a aplicação/);
    env.TAVERNA_SUPERVISOR_DATABASES = 'sqlite,mysql';
    const originalEnv = { ...process.env };
    try {
      const state = await prepareHostingRuntime(options);
      assert.equal(state.runtime.database.kind, 'mysql');
      assert.equal(state.runtime.vault.get('bot_token'), 'synthetic-discord-token');
      state.runtime.database.close();
      const restart = await prepareHostingRuntime(options);
      assert.equal(restart.runtime.vault.get('bot_token'), 'synthetic-discord-token');
      restart.runtime.database.close();
    } finally {
      for (const key of Object.keys(process.env))
        if (!(key in originalEnv)) delete process.env[key];
      Object.assign(process.env, originalEnv);
    }
  },
);
test(
  'MySQL 9: conexão perdida encerra o acesso sem repetir escrita nem usar SQLite',
  { skip: !integrated },
  async (t) => {
    const f = await fixture(t);
    await migrateMysql(f.home, f.config);
    const db = new MysqlDatabase(f.config, f.home);
    t.after(() => db.close());
    const id = db.db.prepare('SELECT CONNECTION_ID() AS id').get().id;
    assert.ok(Number.isSafeInteger(id));
    await f.admin.query('KILL CONNECTION ' + id);
    await new Promise((r) => setTimeout(r, 20));
    assert.throws(() => db.store('config', {}), /MySQL|encerrada/);
    assert.equal(db.db.closed, true);
    assert.equal(selectedBackend(f.home, {}), 'mysql');
  },
);
