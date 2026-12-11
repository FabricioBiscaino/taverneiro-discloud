import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, existsSync, rmSync, lstatSync, realpathSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { TavernaDatabase } from '../../src/database.js';
import { UpdateManager, DISCLOUD_UPDATE_REPO } from '../../src/update-manager.js';
import tools from '../atualizador-pacote.cjs';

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
  const dir = mkdtempSync(join(root, 'install-confirm-test-'));
  directories.add(dir);
  const database = new TavernaDatabase(join(dir, 'test.sqlite'));
  t.after(() => database.close());
  const now = 1800000000000;
  let running = true, stops = 0;
  const runtime = { root: dir, dataDir: dir, hosting: 'discloud', database, vault: { has: () => false } };
  const controller = { status: () => ({ executando: running, online: running }), async stop() { stops++; running = false; } };
  const manager = new UpdateManager({ runtime, controller, version: '3.5.8', canHandoff: true, clock: () => now });
  const original = Buffer.from('{"name":"synthetic","version":"3.5.8"}');
  writeFileSync(join(dir, 'package.json'), original);
  mkdirSync(join(dir, 'scripts'));
  for (const name of ['atualizador-pacote.cjs', 'atualizador-worker.cjs'])
    copyFileSync(resolve('scripts', name), join(dir, 'scripts', name));
  const id = 'a'.repeat(24), folder = join(manager.directory(), id);
  mkdirSync(folder);
  const job = { id, root: realpathSync(dir), dataDir: realpathSync(dir), estado: 'preparada', repo: DISCLOUD_UPDATE_REPO,
    fromVersion: '3.5.8', toVersion: '3.5.9', criado: now, nonce: 'synthetic-nonce', planHash: 'b'.repeat(64),
    plan: { personalizados: [] }, expectedFiles: { 'package.json': tools.sha(original) } };
  const file = join(folder, 'job.json');
  const save = value => writeFileSync(file, JSON.stringify(value));
  save(job);
  const store = manager.store(); store.data.ultimoJob = id; store.save();
  return { manager, database, dir, file, job, original, save, stops: () => stops,
    data: { id, planoHash: job.planHash, confirmado: true } };
}

test('instalação exige confirmação booleana explícita e o hash do plano revisado', async t => {
  const f = fixture(t);
  for (const confirmado of [undefined, false, 'true', 1])
    await assert.rejects(f.manager.install({ ...f.data, confirmado }, 'synthetic-admin'), /confirme a instalação pelo botão/);
  await assert.rejects(f.manager.install({ ...f.data, planoHash: 'outro' }, 'synthetic-admin'), /prepare o pacote novamente/);
  assert.equal(f.stops(), 0);
  assert.equal(existsSync(join(f.dir, 'backups')), false);
});

test('confirmar pelo botão mantém bloqueios de revisão vencida, arquivos alterados e personalizações', async t => {
  const f = fixture(t);
  for (const patch of [{ criado: f.job.criado - 1800001 }, { estado: 'concluida' }, { fromVersion: '3.5.7' }]) {
    f.save({ ...f.job, ...patch });
    await assert.rejects(f.manager.install(f.data, 'synthetic-admin'), /prepare o pacote novamente/);
  }
  f.save({ ...f.job, plan: { personalizados: ['package.json'] } });
  await assert.rejects(f.manager.install(f.data, 'synthetic-admin'), /Confirme explicitamente a substituição/);
  f.save(f.job);
  writeFileSync(join(f.dir, 'package.json'), 'alterado depois da revisão');
  await assert.rejects(f.manager.install(f.data, 'synthetic-admin'), /arquivos mudaram depois da revisão/);
  assert.equal(f.stops(), 0);
});

test('confirmação entrega a atualização somente após criar backup e registrar autorização', async t => {
  const f = fixture(t);
  const result = await f.manager.install(f.data, 'synthetic-admin');
  const saved = JSON.parse(readFileSync(f.file, 'utf8'));
  assert.equal(saved.estado, 'entregando');
  assert.equal(saved.admin, 'synthetic-admin');
  assert.equal(existsSync(saved.databaseBackup), true);
  assert.match(saved.databaseSha256, /^[a-f0-9]{64}$/);
  assert.equal(result.job.id, f.job.id);
  assert.equal(f.stops(), 1);
  assert.equal(f.manager.installing, true);
  assert.deepEqual(readFileSync(join(f.dir, 'package.json')), f.original);
  assert.equal(existsSync(join(dirname(f.file), 'atualizador-worker.cjs')), true);
  const history = f.database.store('painel_historico', {}).data;
  assert.match(JSON.stringify(history), /Instalação de atualização autorizada/);
});

test('MySQL bloqueia instalação e recuperação de trabalhos SQLite antes de parar o bot', async t => {
  const f = fixture(t);
  f.database.kind = 'mysql';
  await assert.rejects(f.manager.install(f.data, 'synthetic-admin'), /não é compatível com o banco MySQL/);
  await assert.rejects(f.manager.recover({ id: f.job.id, confirmacao: 'RECUPERAR' }, 'synthetic-admin'), /Não recuperar uma versão SQLite/);
  assert.equal(f.stops(), 0);
  assert.equal(existsSync(join(f.dir, 'backups')), false);
});

test('recuperação exige confirmação booleana, mantém backup e auditoria e recusa confirmação digitada',async t=>{
  const f=fixture(t);f.manager.version='3.5.9';
  f.save({...f.job,estado:'concluida',backupHash:'c'.repeat(64)});
  for(const confirmado of [undefined,false,'true',1])
    await assert.rejects(f.manager.recover({id:f.job.id,confirmado,confirmacao:'RECUPERAR'},'synthetic-admin'),/confirme pelo botão/);
  assert.equal(f.stops(),0);
  const result=await f.manager.recover({id:f.job.id,confirmado:true},'synthetic-admin');
  assert.equal(f.stops(),1);assert.equal(result.job.recover,true);
  assert.equal(JSON.parse(readFileSync(f.file)).estado,'entregando');
  assert.ok(existsSync(join(f.dir,'backups')));
  assert.match(JSON.stringify(f.database.store('painel_historico',{}).data),/Recuperação da versão anterior autorizada/);
});
