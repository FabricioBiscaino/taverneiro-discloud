import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  lstatSync,
  realpathSync,
} from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { request } from 'node:http';
import { once } from 'node:events';
import vm from 'node:vm';
import { TavernaDatabase } from '../../src/database.js';
import { UpdateManager } from '../../src/update-manager.js';
import { createPanelServer } from '../../src/panel-server.js';
import { PanelAuthError } from '../../src/panel-auth.js';
import { progressSnapshot, UPDATE_PROGRESS_SCRIPT } from '../../src/update-progress.js';
import { loginPage } from '../../src/panel-page.js';
function fixture(t) {
  const base = realpathSync(resolve('work')),
    home = mkdtempSync(join(base, 'progress-test-')),
    database = new TavernaDatabase(join(home, 'test.sqlite')),
    runtime = { root: home, dataDir: home, database, vault: { has: () => false } };
  let clock = 1800000000000;
  const manager = new UpdateManager({ runtime, clock: () => clock }),
    id = 'e'.repeat(24),
    folder = join(manager.directory(), id);
  mkdirSync(folder);
  const file = join(folder, 'job.json'),
    job = {
      id,
      root: home,
      dataDir: home,
      estado: 'preparada',
      fromVersion: '3.6.2',
      toVersion: '3.6.3',
      atualizado: clock,
      admin: 'private-admin',
      nonce: 'private-control-nonce',
    };
  writeFileSync(file, JSON.stringify(job));
  t.after(() => {
    database.close();
    assert.equal(dirname(realpathSync(home)), base);
    assert.equal(lstatSync(home).isSymbolicLink(), false);
    rmSync(home, { recursive: true });
  });
  return {
    manager,
    runtime,
    id,
    file,
    job,
    save: (j) => writeFileSync(file, JSON.stringify(j)),
    advance: (ms) => {
      clock += ms;
    },
  };
}
test('acompanhamento é restrito ao trabalho, expira e não revela caminhos, administrador ou nonce de controle', async (t) => {
  const f = fixture(t),
    tracking = await f.manager.track({ id: f.id });
  assert.match(tracking.token, /^[a-f0-9]{64}$/);
  assert.deepEqual(await f.manager.track({ id: f.id }), tracking);
  assert.equal(f.manager.progress(f.id, '0'.repeat(64)), null);
  assert.equal(f.manager.progress('a'.repeat(24), tracking.token), null);
  assert.equal(f.manager.progress('../job', tracking.token), null);
  const state = f.manager.progress(f.id, tracking.token);
  assert.equal(state.percentual, 0);
  assert.equal(state.encerrado, false);
  for (const value of [f.runtime.root, 'private-admin', 'private-control-nonce', tracking.token])
    assert.equal(JSON.stringify(state).includes(value), false);
  f.advance(3600000);
  assert.equal(f.manager.progress(f.id, tracking.token), null);
});
test('etapas finais só indicam 100% em conclusão ou recuperação validada', () => {
  assert.equal(progressSnapshot({ estado: 'validando' }).percentual, 90);
  assert.equal(progressSnapshot({ estado: 'concluida' }).percentual, 100);
  assert.equal(progressSnapshot({ estado: 'recuperada' }).percentual, 100);
  assert.equal(progressSnapshot({ estado: 'falhou' }).percentual, null);
  assert.equal(progressSnapshot({ estado: 'precisa_recuperacao' }).erro, true);
  assert.equal(progressSnapshot({ estado: '__proto__' }), null);
});
test('acompanhamento de recuperação não confunde a conclusão antiga com a operação que vai iniciar', async (t) => {
  const f = fixture(t);
  f.save({ ...f.job, estado: 'concluida' });
  const tracking = await f.manager.track({ id: f.id, operacao: 'recuperar' });
  const pending = f.manager.progress(f.id, tracking.token);
  assert.equal(pending.encerrado, false);
  assert.equal(pending.percentual, 0);
  assert.match(pending.etapa, /Preparando a recuperação/);
  const job = JSON.parse(readFileSync(f.file));
  job.estado = 'backup';
  job.progressAwaitingStart = false;
  f.save(job);
  assert.equal(f.manager.progress(f.id, tracking.token).percentual, 15);
});
function http(
  server,
  path,
  {
    method = 'GET',
    token,
    auth = true,
    csrf = 'synthetic-csrf',
    origin = 'https://taverneiro.discloud.app',
    host = 'taverneiro.discloud.app',
    body,
  } = {},
) {
  return new Promise((done, reject) => {
    const data = body ? JSON.stringify(body) : '';
    const req = request(
      {
        hostname: '127.0.0.1',
        port: server.address().port,
        path,
        method,
        headers: {
          Host: host,
          Origin: origin,
          ...(auth ? { Cookie: 'synthetic-session' } : {}),
          ...(token ? { 'X-Taverna-Progresso': token } : {}),
          'X-Taverna-CSRF': csrf,
          'Content-Type': 'application/json',
        },
      },
      (res) => {
        let text = '';
        res.on('data', (c) => (text += c));
        res.on('end', () => done({ status: res.statusCode, data: JSON.parse(text) }));
      },
    );
    req.on('error', reject);
    req.end(data);
  });
}
test('token exige administração, origem e CSRF; consulta restrita continua durante manutenção sem sessão', async (t) => {
  const f = fixture(t);
  let maintenance = false,
    authCalls = 0;
  const auth = {
    async require(cookie) {
      authCalls++;
      if (!cookie) throw new PanelAuthError('Entre novamente');
      return { user: { id: 'synthetic-admin' }, csrf: 'synthetic-csrf' };
    },
  };
  const { server } = createPanelServer({
    runtime: f.runtime,
    defaults: {},
    auth,
    updateService: f.manager,
    maintenance: () => maintenance,
    publicOrigin: 'https://taverneiro.discloud.app',
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((r) => server.close(r)));
  const options = { method: 'POST', body: { id: f.id } };
  assert.equal(
    (await http(server, '/api/atualizador/acompanhar', { ...options, auth: false })).status,
    401,
  );
  assert.equal(
    (await http(server, '/api/atualizador/acompanhar', { ...options, csrf: 'invalid' })).status,
    403,
  );
  assert.equal(
    (
      await http(server, '/api/atualizador/acompanhar', {
        ...options,
        origin: 'https://evil.invalid',
      })
    ).status,
    403,
  );
  const issued = await http(server, '/api/atualizador/acompanhar', options);
  assert.equal(issued.status, 200);
  const job = JSON.parse(readFileSync(f.file));
  job.estado = 'validando';
  job.progressAwaitingStart = false;
  f.save(job);
  maintenance = true;
  const before = authCalls,
    path = '/api/atualizador/progresso?id=' + f.id;
  assert.equal((await http(server, path, { auth: false })).status, 403);
  const result = await http(server, path, { auth: false, token: issued.data.token });
  assert.equal(result.status, 200);
  assert.equal(result.data.percentual, 90);
  assert.equal(authCalls, before);
  assert.equal(
    (await http(server, path, { auth: false, token: issued.data.token, host: 'evil.invalid' }))
      .status,
    403,
  );
  assert.equal((await http(server, '/api/saude-painel', { auth: false })).data.emManutencao, true);
});
function browser(storage, fetcher) {
  const elements = new Map(),
    queue = [],
    redirects = [];
  for (const id of [
    'update-progress',
    'update-progress-title',
    'update-progress-bar',
    'update-progress-percent',
    'update-progress-stage',
    'update-progress-detail',
    'update-progress-close',
  ])
    elements.set(id, {
      hidden: true,
      value: 0,
      textContent: '',
      classList: { toggle() {} },
      removeAttribute(name) {
        delete this[name];
      },
    });
  const window = { dispatchEvent() {} };
  vm.runInNewContext(UPDATE_PROGRESS_SCRIPT, {
    document: { getElementById: (id) => elements.get(id) },
    window,
    sessionStorage: {
      getItem: (k) => storage.get(k),
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.delete(k),
    },
    location: { assign: (url) => redirects.push(url) },
    fetch: fetcher,
    setTimeout: (fn) => {
      queue.push(fn);
      return fn;
    },
    clearTimeout: (fn) => {
      const i = queue.indexOf(fn);
      if (i >= 0) queue.splice(i, 1);
    },
    AbortSignal,
    Date,
    CustomEvent: class {
      constructor(name, options) {
        this.type = name;
        this.detail = options.detail;
      }
    },
  });
  return { elements, queue, redirects, window };
}
const flush = () => new Promise((r) => setImmediate(r));
test('barra mantém última etapa sem conexão e fecha após concluir e liberar o portal, sem reaparecer ao recarregar', async () => {
  const storage = new Map(),
    id = 'a'.repeat(24),
    token = 'b'.repeat(64);
  let phase = 0;
  const response = (data) => ({ ok: true, status: 200, json: async () => data });
  const fetcher = async (path) => {
    if (path.includes('progresso')) {
      if (phase === 1) throw Error('Network');
      return response({
        etapa: phase >= 2 ? 'Atualização concluída' : 'Criando backup',
        percentual: phase >= 2 ? 100 : 15,
        encerrado: phase >= 2,
        estado: phase >= 2 ? 'concluida' : 'backup',
      });
    }
    return response({ instancia: 'new-instance', emManutencao: phase === 2 });
  };
  const ui = browser(storage, fetcher);
  ui.window.TavernaUpdateProgress.start({ id, token }, 'old-instance');
  await flush();
  assert.equal(ui.elements.get('update-progress-bar').value, 15);
  phase = 1;
  ui.queue.shift()();
  await flush();
  assert.equal(ui.elements.get('update-progress-bar').value, 15);
  assert.match(ui.elements.get('update-progress-detail').textContent, /aguardando reconexão/);
  phase = 2;
  ui.queue.shift()();
  await flush();
  assert.equal(ui.redirects.length, 0);
  assert.equal(ui.elements.get('update-progress').hidden, false);
  assert.match(ui.elements.get('update-progress-detail').textContent, /liberação/);
  phase = 3;
  ui.queue.shift()();
  await flush();
  assert.deepEqual(ui.redirects, ['/#atualizacoes']);
  assert.equal(ui.elements.get('update-progress').hidden, true);
  assert.equal(storage.size, 0);
  const reloaded = browser(storage, fetcher);
  await flush();
  assert.equal(reloaded.elements.get('update-progress').hidden, true);
  assert.deepEqual(reloaded.redirects, []);
});
test('acompanhamento concluído salvo pela interface antiga é fechado ao carregar a nova interface', async () => {
  const storage=new Map([['taverneiro:update-progress',JSON.stringify({id:'a'.repeat(24),token:'b'.repeat(64),instance:'old-instance',operacao:'instalar',started:Date.now(),reloaded:true})]]);
  const ui=browser(storage,async path=>({ok:true,status:200,json:async()=>path.includes('progresso')
    ? {estado:'concluida',etapa:'Atualização concluída',percentual:100,encerrado:true,erro:false}
    : {instancia:'new-instance',emManutencao:false}}));
  await flush();
  assert.equal(ui.elements.get('update-progress').hidden,true);
  assert.equal(storage.size,0);
  assert.deepEqual(ui.redirects,[]);
});
test('recuperação solicitada fecha ao concluir; falhas e retorno automático à versão anterior continuam visíveis', async () => {
  for (const [operacao, estado, erro, hidden] of [
    ['recuperar','recuperada',false,true],
    ['instalar','falhou',true,false],
    ['instalar','precisa_recuperacao',true,false],
    ['instalar','recuperada',false,false],
  ]) {
    const storage=new Map(),ui=browser(storage,async path=>({ok:true,status:200,json:async()=>path.includes('progresso')
      ? {etapa:estado,estado,erro,percentual:erro?null:100,encerrado:true}
      : {instancia:'same-instance',emManutencao:false}}));
    ui.window.TavernaUpdateProgress.start({id:'a'.repeat(24),token:'b'.repeat(64),operacao},'same-instance');
    await flush();
    assert.equal(ui.elements.get('update-progress').hidden,hidden,estado);
    assert.equal(storage.size,hidden?0:1,estado);
    if(!hidden){assert.equal(ui.elements.get('update-progress-close').hidden,false);ui.elements.get('update-progress-close').onclick();assert.equal(storage.size,0);}
  }
});
test('recuperação de versão sem API de progresso volta ao histórico sem anunciar conclusão', async () => {
  let version = '3.6.3';
  const ui = browser(new Map(), async (path) => path.includes('progresso')
    ? { ok: false, status: 401 }
    : { ok: true, json: async () => ({ instancia: 'new-instance', versao: version }) });
  ui.window.TavernaUpdateProgress.start({ id: 'a'.repeat(24), token: 'b'.repeat(64), operacao: 'recuperar', versaoEsperada: '3.6.2' }, 'old-instance');
  await flush();
  assert.equal(ui.redirects.length, 0);
  version = '3.6.2';
  ui.queue.shift()();
  await flush();
  assert.deepEqual(ui.redirects, ['/#atualizacoes']);
  assert.match(ui.elements.get('update-progress-detail').textContent, /Consulte o resultado no histórico/);
  assert.notEqual(ui.elements.get('update-progress-bar').value, 100);
});
test('login remove orientação de hospedagem e mantém acompanhamento com nonce para quem recarrega durante atualização', () => {
  const html = loginPage('', {
    origin: 'https://taverneiro.discloud.app',
    nonce: 'synthetic-nonce',
  });
  assert.doesNotMatch(html, /Configure as credenciais|Cadastre a URL de retorno|Configurar\.cmd/);
  assert.match(html, /<script nonce="synthetic-nonce">/);
  assert.match(html, /id="update-progress-bar"/);
  const script = /<script[^>]*>([\s\S]*?)<\/script>/.exec(html)[1];
  assert.doesNotThrow(() => new Function(script));
});
