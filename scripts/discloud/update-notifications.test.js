import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, lstatSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { request } from 'node:http';
import { once } from 'node:events';
import { TavernaDatabase } from '../../src/database.js';
import { UpdateManager, DISCLOUD_UPDATE_REPO } from '../../src/update-manager.js';
import { createPanelServer } from '../../src/panel-server.js';
import { PanelAuthError } from '../../src/panel-auth.js';

const root = resolve('work');
mkdirSync(root, { recursive: true });
const directories = new Set();
after(() => {
  for (const dir of directories) {
    assert.equal(dirname(dir), root);
    assert.equal(lstatSync(dir).isSymbolicLink(), false);
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});
function fixture(t) {
  const dir = mkdtempSync(join(root, 'update-notice-test-'));
  directories.add(dir);
  const database = new TavernaDatabase(join(dir, 'test.sqlite'));
  t.after(() => database.close());
  const runtime = { root: dir, dataDir: dir, hosting: 'discloud', database, vault: { has: () => false } };
  let now = 1800000000000, calls = 0;
  const github = { blockedUntil: 0, async latest(repo) {
    calls++;
    return { id: 1, repo, versao: '3.5.7', disponivel: true, notas: 'Novidades sintéticas' };
  } };
  const manager = new UpdateManager({ runtime, version: '3.5.6', clock: () => now, github });
  const save = (values) => { const store = manager.store(); Object.assign(store.data, values); store.save(); };
  return { runtime, manager, github, save, calls: () => calls, advance: (ms) => { now += ms; }, now: () => now };
}

test('portal detecta nova versão sem botão e compartilha a consulta entre acessos simultâneos', async t => {
  const f = fixture(t);
  const initial = await f.manager.check(false, { portal: true });
  assert.equal(initial.ultima.versao, '3.5.7');
  assert.equal(f.calls(), 1);
  f.advance(5 * 60000 - 1);
  await f.manager.check(false, { portal: true });
  assert.equal(f.calls(), 1);
  f.advance(1);
  await Promise.all(Array.from({ length: 8 }, () => f.manager.check(false, { portal: true })));
  assert.equal(f.calls(), 2);
});

test('consultas sem portal respeitam o intervalo; avisos desativados e manutenção não consultam', async t => {
  const f = fixture(t);
  await f.manager.check(false);
  f.advance(5 * 60000);
  await f.manager.check(false);
  assert.equal(f.calls(), 1);
  await f.manager.check(false, { portal: true });
  assert.equal(f.calls(), 2);
  f.save({ config: { repo: DISCLOUD_UPDATE_REPO, avisos: false, intervaloHoras: 6 } });
  f.advance(6 * 3600000);
  await f.manager.check(false, { portal: true });
  assert.equal(f.calls(), 2);
  await f.manager.check(true);
  assert.equal(f.calls(), 3);
  f.manager.installing = true;
  f.advance(6 * 3600000);
  await f.manager.check(false, { portal: true });
  await f.manager.check(true);
  assert.equal(f.calls(), 3);
});

test('cache de versão já instalada ou anterior não mantém aviso nem permite preparar o pacote', async t => {
  const f = fixture(t);
  for (const versao of ['3.5.6', '3.5.5']) {
    f.save({ ultima: { id: 1, repo: DISCLOUD_UPDATE_REPO, versao, disponivel: true } });
    assert.equal(f.manager.snapshot().ultima.disponivel, false);
    await assert.rejects(f.manager.prepare({ releaseId: 1 }, 'synthetic-admin'), /Verifique a versão disponível/);
  }
  f.save({ ultima: { repo: DISCLOUD_UPDATE_REPO, versao: 'inválida', disponivel: true } });
  assert.equal(f.manager.snapshot().ultima, null);
  assert.equal(f.calls(), 0);
});

test('falha de rede mantém versão conhecida, permite nova tentativa e respeita limite do GitHub', async t => {
  const f = fixture(t);
  await f.manager.check(false);
  f.github.latest = async () => { throw Error('Falha sintética'); };
  f.advance(5 * 60000);
  const failed = await f.manager.check(false, { portal: true });
  assert.equal(failed.ultima.versao, '3.5.7');
  assert.match(failed.erro, /Não consegui verificar/);
  let retried = 0;
  f.github.latest = async repo => { retried++; return { id: 2, repo, versao: '3.5.8' }; };
  f.advance(5 * 60000);
  f.github.blockedUntil = f.now() + 60000;
  await f.manager.check(false, { portal: true });
  assert.equal(retried, 0);
  f.advance(60000);
  const recovered = await f.manager.check(false);
  assert.equal(retried, 1);
  assert.equal(recovered.ultima.versao, '3.5.8');
  assert.equal(recovered.erro, '');
});

function get(server) {
  return new Promise((done, reject) => {
    const req = request({ hostname: '127.0.0.1', port: server.address().port,
      path: '/api/atualizador', headers: { Host: 'taverneiro.discloud.app' } }, res => {
      let text = ''; res.on('data', chunk => { text += chunk; });
      res.on('end', () => done({ status: res.statusCode, data: JSON.parse(text) }));
    });
    req.on('error', reject); req.end();
  });
}
test('abrir o portal aciona consulta automática autenticada sem acesso público ao atualizador', async t => {
  let allowed = true;
  const calls = [];
  const updater = { maintenance: () => false, async check(force, options) { calls.push([force, options]); return { versaoInstalada: '3.5.6' }; } };
  const auth = { async require() {
    if (!allowed) throw new PanelAuthError('Entre novamente');
    return { user: { id: 'synthetic-admin' }, csrf: 'synthetic-csrf' };
  } };
  const { server } = createPanelServer({ runtime: {}, defaults: {}, auth, updateService: updater,
    publicOrigin: 'https://taverneiro.discloud.app' });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(done => server.close(done)));
  assert.equal((await get(server)).status, 200);
  assert.equal(calls.filter(([, options]) => options?.portal).length, 1);
  allowed = false;
  assert.equal((await get(server)).status, 401);
  assert.equal(calls.filter(([, options]) => options?.portal).length, 1);
});
