import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  copyFileSync,
  existsSync,
  unlinkSync,
  readFileSync,
  writeFileSync,
  rmSync,
  lstatSync,
} from 'node:fs';
import { resolve, join } from 'node:path';
import { request } from 'node:http';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { prepareRuntime, importOnce, inspectDatabase, ensureKey } from './bootstrap.js';
import { preserveStores } from './validation.js';
import { buildPackage } from './package.js';
import { PanelAuth, PanelAuthError, administrator } from '../../src/panel-auth.js';
import { createPanelServer } from '../../src/panel-server.js';
import { UpdateManager, DISCLOUD_UPDATE_REPO } from '../../src/update-manager.js';
import { openRuntime } from '../../src/runtime.js';
import tools from '../atualizador-pacote.cjs';
import worker from '../atualizador-worker.cjs';

mkdirSync('work', { recursive: true });
const testRoot = resolve('work');
const testDirectories = new Set();
after(() => {
  // Somente pastas criadas por esta execução podem ser removidas.
  for (const directory of testDirectories) {
    const target = resolve(directory);
    if (resolve(target, '..') !== testRoot || lstatSync(target).isSymbolicLink())
      throw Error('Destino inválido para limpeza dos testes.');
    rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
  }
});
function directory() {
  const directory = mkdtempSync(resolve(testRoot, 'discloud-test-'));
  testDirectories.add(directory);
  return directory;
}
function setup(extra = {}) {
  const root = directory(),
    home = join(root, 'volume', 'data');
  copyFileSync('config.example.json', join(root, 'config.example.json'));
  const env = {
    DATA_DIR: home,
    TAVERNA_REQUIRE_IMPORT: '0',
    DISCORD_APPLICATION_ID: '111111111111111111',
    DISCORD_GUILD_ID: '222222222222222222',
    DISCORD_TOKEN: 'synthetic-token',
    ...extra,
  };
  const result = prepareRuntime({ root, env, volumeRoot: root, checkMount: false });
  return { root, home, env, ...result };
}

for (const previousRepo of ['', 'FabricioBiscaino/taverneiro', 'FabricioDBA/taverneiro'])
  test('fonte Discloud independente ao migrar ' + (previousRepo || 'configuração vazia'), () => {
    const f = setup();
    const saved = f.runtime.database.store('atualizador', {
      config: { repo: previousRepo, avisos: false, intervaloHoras: 12 },
      ultima: { repo: previousRepo, versao: '9.0.0' },
      verificado: 123,
      erro: 'erro anterior',
      ultimoJob: 'historico-preservado',
      jobs: ['historico-preservado'],
    });
    saved.save();
    const manager = new UpdateManager({ runtime: f.runtime });
    const current = manager.store();
    assert.equal(current.data.config.repo, DISCLOUD_UPDATE_REPO);
    assert.equal(current.data.config.avisos, false);
    assert.equal(current.data.config.intervaloHoras, 12);
    assert.equal(current.data.ultima, null);
    assert.equal(current.data.verificado, 0);
    assert.equal(current.data.erro, '');
    assert.deepEqual(current.data.jobs, ['historico-preservado']);
    assert.equal(current.data.ultimoJob, 'historico-preservado');
    current.data.config.repo = 'MinhaEquipe/fonte-personalizada';
    current.save();
    assert.equal(manager.store().data.config.repo, 'MinhaEquipe/fonte-personalizada');
    f.runtime.database.close();
  });

test('fonte personalizada permanece configurada na primeira migração Discloud', () => {
  const f = setup();
  const saved = f.runtime.database.store('atualizador', {
    config: { repo: 'MinhaEquipe/releases', avisos: true, intervaloHoras: 8 },
    ultima: { repo: 'MinhaEquipe/releases', versao: '9.0.0' },
    verificado: 123,
  });
  saved.save();
  const current = new UpdateManager({ runtime: f.runtime }).store();
  assert.equal(current.data.config.repo, 'MinhaEquipe/releases');
  assert.equal(current.data.ultima.versao, '9.0.0');
  assert.equal(current.data.verificado, 123);
  f.runtime.database.close();
});

test('modo original preserva sua fonte e não recebe a migração Discloud', () => {
  const f = setup();
  delete f.runtime.hosting;
  const current = new UpdateManager({ runtime: f.runtime }).store();
  assert.equal(current.data.config.repo, '');
  assert.equal(current.data.repositorioDiscloudMigrado, undefined);
  f.runtime.database.close();
});
test('primeira implantação exige importação e não cria banco vazio', () => {
  const root = directory(),
    home = join(root, 'data');
  assert.throws(
    () => prepareRuntime({ root, env: { DATA_DIR: home }, volumeRoot: root, checkMount: false }),
    /Aguardando o backup/,
  );
  assert.equal(existsSync(join(home, 'taverna.sqlite')), false);
});
test('cofre Linux preserva a mesma chave e dados após reinício', () => {
  const f = setup();
  const firstKey = readFileSync(join(f.home, 'chave-cofre.key'), 'utf8');
  f.runtime.database.store('xp', { membros: { exemplo: { pontos: 71 } } });
  f.runtime.database.close();
  const reopened = prepareRuntime({
    root: f.root,
    env: f.env,
    volumeRoot: f.root,
    checkMount: false,
  });
  assert.equal(reopened.runtime.vault.get('bot_token'), 'synthetic-token');
  assert.equal(readFileSync(join(f.home, 'chave-cofre.key'), 'utf8'), firstKey);
  assert.equal(reopened.runtime.database.store('xp', {}).data.membros.exemplo.pontos, 71);
  reopened.runtime.database.close();
});
test('perda da chave AES existente bloqueia a inicialização', () => {
  const f = setup();
  f.runtime.database.close();
  unlinkSync(join(f.home, 'chave-cofre.key'));
  assert.throws(
    () => ensureKey(f.home, {}, inspectDatabase(join(f.home, 'taverna.sqlite'))),
    /Preserve a chave/,
  );
});
test('alteração privada no painel persiste; mudança explícita no ambiente atualiza o cofre', () => {
  const f = setup();
  f.runtime.vault.set('bot_token', 'synthetic-panel-change');
  f.runtime.database.close();
  let current = prepareRuntime({ root: f.root, env: f.env, volumeRoot: f.root, checkMount: false });
  assert.equal(current.runtime.vault.get('bot_token'), 'synthetic-panel-change');
  current.runtime.database.close();
  current = prepareRuntime({
    root: f.root,
    env: { ...f.env, DISCORD_TOKEN: 'synthetic-env-change' },
    volumeRoot: f.root,
    checkMount: false,
  });
  assert.equal(current.runtime.vault.get('bot_token'), 'synthetic-env-change');
  current.runtime.database.close();
});
test('migração de cofre Windows exige recadastro privado antes de abrir o painel', () => {
  const f = setup();
  f.runtime.database.db
    .prepare("UPDATE secrets SET provider='windows-dpapi-current-user' WHERE name='bot_token'")
    .run();
  f.runtime.database.close();
  const env = { ...f.env };
  delete env.DISCORD_TOKEN;
  assert.throws(
    () => prepareRuntime({ root: f.root, env, volumeRoot: f.root, checkMount: false }),
    /DISCORD_TOKEN/,
  );
  const result = prepareRuntime({
    root: f.root,
    env: f.env,
    volumeRoot: f.root,
    checkMount: false,
  });
  assert.equal(result.runtime.vault.get('bot_token'), 'synthetic-token');
  result.runtime.database.close();
});
test('um backup de outra comunidade não é reatribuído silenciosamente', () => {
  const f = setup();
  f.runtime.database.store('config', { guildId: f.env.DISCORD_GUILD_ID });
  f.runtime.database.close();
  assert.throws(
    () =>
      prepareRuntime({
        root: f.root,
        env: { ...f.env, DISCORD_GUILD_ID: '333333333333333333' },
        volumeRoot: f.root,
        checkMount: false,
      }),
    /outro servidor/,
  );
});

test('integrações Windows pendentes não bloqueiam Discord e preservam o conteúdo criptografado', () => {
  const f = setup();
  for (const name of ['youtube_api_key', 'github_token', 'kick_client_id', 'kick_client_secret']) {
    f.runtime.database.db.prepare('INSERT INTO secrets(name,provider,ciphertext,updated) VALUES(?,?,?,?)')
      .run(name, 'windows-dpapi-current-user', Buffer.from('synthetic-windows-ciphertext'), 123);
  }
  const original = f.runtime.database.db.prepare('SELECT * FROM secrets WHERE name=?').get('youtube_api_key');
  f.runtime.database.close();
  const current = prepareRuntime({ root: f.root, env: f.env, volumeRoot: f.root, checkMount: false });
  for (const name of ['youtube_api_key', 'github_token', 'kick_client_id', 'kick_client_secret']) {
    assert.equal(current.runtime.vault.has(name), false);
    assert.equal(current.runtime.vault.get(name), '');
  }
  assert.equal(current.runtime.vault.get('bot_token'), 'synthetic-token');
  assert.deepEqual(current.runtime.database.db.prepare('SELECT * FROM secrets WHERE name=?').get('youtube_api_key'), original);
  current.runtime.database.close();
  const configured = prepareRuntime({ root: f.root, env: { ...f.env, YOUTUBE_API_KEY: 'synthetic-new-key' }, volumeRoot: f.root, checkMount: false });
  assert.equal(configured.runtime.vault.has('youtube_api_key'), true);
  assert.equal(configured.runtime.vault.get('youtube_api_key'), 'synthetic-new-key');
  configured.runtime.database.close();
  const childRuntime = openRuntime(f.root, { dataDir: f.home, vaultOptions: { platform: 'linux' } });
  assert.equal(childRuntime.vault.has('kick_client_secret'), false);
  assert.equal(childRuntime.vault.get('youtube_api_key'), 'synthetic-new-key');
  childRuntime.database.close();
});
test('importação preserva stores e não substitui banco já existente', async () => {
  const f = setup();
  f.runtime.database.store('xp', { pontos: 123 });
  const source = await f.runtime.database.backup(join(f.home, 'backups'), { force: true });
  f.runtime.database.close();
  const dest = directory();
  importOnce(dest, source);
  assert.deepEqual(
    inspectDatabase(source).stores,
    inspectDatabase(join(dest, 'taverna.sqlite')).stores,
  );
  assert.doesNotThrow(() => importOnce(dest, source));
  const existing = directory();
  copyFileSync(source, join(existing, 'taverna.sqlite'));
  assert.throws(() => importOnce(existing, source), /não irá substituí/);
});
test('validação antes da ativação detecta perda de XP e permite novos campos', () => {
  const f = setup();
  f.runtime.database.store('xp', { membros: { a: { pontos: 500 } } });
  f.runtime.database.close();
  const before = join(f.home, 'before.sqlite');
  copyFileSync(join(f.home, 'taverna.sqlite'), before);
  const db = new DatabaseSync(join(f.home, 'taverna.sqlite'));
  db.prepare('UPDATE stores SET value=? WHERE name=?').run(
    JSON.stringify({ membros: { a: { pontos: 500 } }, novaOpcao: true }),
    'xp',
  );
  assert.doesNotThrow(() => preserveStores(before, join(f.home, 'taverna.sqlite')));
  db.prepare('UPDATE stores SET value=? WHERE name=?').run(
    JSON.stringify({ membros: { a: { pontos: 0 } } }),
    'xp',
  );
  assert.throws(() => preserveStores(before, join(f.home, 'taverna.sqlite')), /não preservados/);
  db.close();
});
test('permissão Administrador é conferida, sem confiar no nome do cargo', () => {
  const guild = {
    owner_id: 'owner',
    roles: [
      { id: 'gerente', permissions: '32' },
      { id: 'admin', permissions: '8' },
    ],
  };
  assert.equal(administrator(guild, { user: { id: 'user' }, roles: ['gerente'] }, 'user'), false);
  assert.equal(administrator(guild, { user: { id: 'user' }, roles: ['admin'] }, 'user'), true);
  assert.equal(administrator(guild, { user: { id: 'owner' }, roles: [] }, 'owner'), true);
});
test('OAuth público mantém state, PKCE e cookies Secure', async () => {
  const auth = new PanelAuth({
    vault: { has: () => true, get: () => 'synthetic-token' },
    applicationId: '111111111111111111',
    guildId: '222222222222222222',
    origin: 'https://taverneiro.discloud.app',
    fetcher: async () =>
      Response.json({
        access_token: 'synthetic-access',
        token_type: 'Bearer',
        scope: 'identify',
        expires_in: 1200,
      }),
  });
  const flow = auth.begin(),
    url = new URL(flow.url),
    state = url.searchParams.get('state');
  assert.equal(
    url.searchParams.get('redirect_uri'),
    'https://taverneiro.discloud.app/oauth/callback',
  );
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.match(flow.cookie, /; Secure/);
  auth.api = async (path) =>
    path === '/users/@me'
      ? { id: 'user', bot: false }
      : path.includes('/members/')
        ? { user: { id: 'user' }, roles: ['admin'] }
        : { owner_id: 'owner', roles: [{ id: 'admin', permissions: '8' }] };
  const result = await auth.callback(
    new URL('https://taverneiro.discloud.app/oauth/callback?state=' + state + '&code=fake'),
    flow.cookie.split(';')[0],
  );
  assert.ok(result.cookies.every((c) => c.includes('; Secure')));
  await assert.rejects(
    auth.callback(
      new URL('https://taverneiro.discloud.app/oauth/callback?state=' + state + '&code=fake'),
      flow.cookie,
    ),
    /expirou/,
  );
});
async function panelRequest(server, host, path = '/', options = {}) {
  return new Promise((done, reject) => {
    const req = request(
      {
        hostname: '127.0.0.1',
        port: server.address().port,
        path,
        headers: { Host: host, ...options.headers },
        method: options.method || 'GET',
      },
      (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => done({ status: res.statusCode, body }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}
test('painel público rejeita Host alheio e escrita sem origem/CSRF', async () => {
  const updater = { maintenance: () => false, check: async () => {} },
    auth = { require: async () => ({ user: { id: 'admin' }, csrf: 'test-csrf' }) };
  const { server } = createPanelServer({
    runtime: {},
    defaults: {},
    publicOrigin: 'https://taverneiro.discloud.app',
    auth,
    updateService: updater,
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    assert.equal((await panelRequest(server, 'evil.invalid', '/api/saude-painel')).status, 403);
    assert.equal(
      (await panelRequest(server, 'taverneiro.discloud.app', '/api/saude-painel')).status,
      200,
    );
    assert.equal(
      (
        await panelRequest(server, 'taverneiro.discloud.app', '/api/parar', {
          method: 'POST',
          headers: { Origin: 'https://evil.invalid', 'x-taverna-csrf': 'test-csrf' },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await panelRequest(server, 'taverneiro.discloud.app', '/api/parar', {
          method: 'POST',
          headers: { Origin: 'https://taverneiro.discloud.app' },
        })
      ).status,
      403,
    );
  } finally {
    await new Promise((r) => server.close(r));
  }
});
test('modo de validação expõe saúde, mantendo operações em manutenção', async () => {
  const { server } = createPanelServer({
    runtime: {},
    defaults: {},
    auth: {},
    publicOrigin: 'https://taverneiro.discloud.app',
    maintenance: () => true,
    updateService: { maintenance: () => false, check: async () => {} },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    assert.equal((await panelRequest(server, 'taverneiro.discloud.app')).status, 503);
    assert.equal(
      (await panelRequest(server, 'taverneiro.discloud.app', '/api/saude-painel')).status,
      200,
    );
  } finally {
    await new Promise((r) => server.close(r));
  }
});
test('pacote Discloud possui manifesto próprio e exclui dados e credenciais', () => {
  const p = buildPackage();
  const parsed = tools.validatePackage(p.bytes, p.version, p.version);
  assert.equal(parsed.manifest.distribuicao, 'discloud');
  for (const name of parsed.files.keys())
    assert.ok(
      !/(^|\/)(?:data|work|node_modules|config\.json|runtime\.json|\.env)(?:\/|$)/.test(name),
    );
  assert.equal(parsed.files.has('Dockerfile'), true);
  assert.equal(parsed.files.has('scripts/discloud/supervisor.js'), true);
  assert.deepEqual(
    parsed.files.get('assets/discloud/npm-lock.json'),
    parsed.files.get('package-lock.json'),
  );
});

for (const scenario of [
  { name: 'instalação Linux', keep: true, rollback: false },
  { name: 'retorno Linux após falha', keep: true, rollback: true },
  { name: 'comportamento original do auxiliar', keep: false, rollback: false },
])
  test(scenario.name + ' preserva dados e o ciclo de comunicação esperado', async () => {
    const f = setup(),
      p = buildPackage(),
      parsed = tools.validatePackage(p.bytes, p.version, p.version),
      id = 'a'.repeat(24),
      folder = join(f.home, 'atualizacoes', id),
      file = join(folder, 'job.json');
    mkdirSync(folder, { recursive: true });
    f.runtime.database.store('xp', { pontos: 891 });
    const snapshot = await f.runtime.database.backup(join(f.home, 'backups'), { force: true });
    f.runtime.database.close();
    const databaseBackup = join(folder, 'database-before.sqlite');
    copyFileSync(snapshot, databaseBackup);
    for (const [name, bytes] of parsed.files) {
      const target = join(f.root, ...name.split('/'));
      mkdirSync(resolve(target, '..'), { recursive: true });
      writeFileSync(target, bytes);
    }
    writeFileSync(join(folder, 'pacote.zip'), p.bytes);
    writeFileSync(file, JSON.stringify({
      schema: 1,
      id,
      nonce: 'b'.repeat(48),
      root: f.root,
      dataDir: f.home,
      fromVersion: p.version,
      toVersion: p.version,
      digest: tools.sha(p.bytes),
      databaseBackup,
      databaseSha256: tools.sha(readFileSync(databaseBackup)),
      expectedFiles: {},
      changedNames: ['package.json'],
      dependenciesChanged: false,
      estado: 'aguardando_painel',
      parentPid: 0,
    }));
    let disconnected = 0,
      detached = 0,
      checks = 0;
    const result = await worker.runJob(file, {
      keepChildConnected: scenario.keep,
      waitParent: async () => {},
      syntax: () => {},
      startPanel: async () => ({
        connected: true,
        disconnect() {
          disconnected++;
        },
        unref() {
          detached++;
        },
      }),
      stopPanel: async () => {},
      healthy: async () => {
        checks++;
        if (scenario.rollback && checks === 1) {
          const db = new DatabaseSync(join(f.home, 'taverna.sqlite'));
          db.prepare("UPDATE stores SET value=? WHERE name='xp'").run('{"pontos":0}');
          db.close();
          return false;
        }
        preserveStores(databaseBackup, join(f.home, 'taverna.sqlite'));
        return true;
      },
    });
    assert.equal(result.estado, scenario.rollback ? 'recuperada' : 'concluida');
    assert.equal(disconnected, scenario.keep ? 0 : 1);
    assert.equal(detached, scenario.keep ? 0 : 1);
    const db = new DatabaseSync(join(f.home, 'taverna.sqlite'), { readOnly: true });
    assert.deepEqual(
      JSON.parse(db.prepare("SELECT value FROM stores WHERE name='xp'").get().value),
      { pontos: 891 },
    );
    db.close();
  });
