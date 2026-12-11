import { fork, spawn } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { request } from 'node:http';
import { createRequire } from 'node:module';
import worker from '../atualizador-worker.cjs';
import { inside } from './bootstrap.js';
import { preserveStores } from './validation.js';
import { preserveMysql, restoreMysql } from './mysql-update.js';

const root = realpathSync(process.cwd()),
  home = resolve(process.env.DATA_DIR || '/home/discloud/taverneiro');
let child,
  updating = false,
  ending = false,
  restartTimer;
const require = createRequire(import.meta.url);
function start(job) {
  if (ending) throw Error('Encerramento em andamento.');
  const args = job ? ['--retomar-atualizacao', job.id, job.nonce] : [];
  const env = { ...process.env };
  env.TAVERNA_SUPERVISOR_DATABASES = 'sqlite,mysql';
  delete env.DISCLOUD_API_TOKEN;
  child = fork(resolve(root, 'scripts/discloud/service.js'), args, {
    cwd: root,
    env,
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  });
  const current = child;
  current.on('message', (message) => {
    if (message?.type === 'CLOUD_UPDATE' && current === child && !updating)
      void install(message.prepared, message.prepared?.recover === true).catch(() => {
        console.error(
          '[Taverneiro/Discloud] Atualização interrompida. Preserve os backups e consulte o painel.',
        );
      });
  });
  current.on('exit', () => {
    if (child === current) child = null;
    if (!updating && !ending) {
      restartTimer = setTimeout(() => start(), 5000);
    }
  });
  return current;
}
async function stop(target) {
  if (!target || target.exitCode !== null) return;
  await new Promise((done, reject) => {
    const timer = setTimeout(() => reject(Error('O serviço não concluiu o encerramento.')), 20000);
    target.once('exit', () => {
      clearTimeout(timer);
      done();
    });
    target.send({ type: 'CLOUD_STOP' }, (error) => {
      if (error) {
        clearTimeout(timer);
        reject(error);
      }
    });
  });
}
function health() {
  const host = new URL(process.env.PUBLIC_ORIGIN || 'https://taverneiro.discloud.app').host;
  return new Promise((done, reject) => {
    const req = request(
      { hostname: '127.0.0.1', port: 8080, path: '/api/saude-painel', headers: { Host: host } },
      (res) => {
        let body = '';
        res.on('data', (c) => {
          body += c;
          if (body.length > 4096) req.destroy();
        });
        res.on('end', () => {
          try {
            done(res.statusCode === 200 ? JSON.parse(body) : {});
          } catch {
            reject(Error('Saúde inválida.'));
          }
        });
      },
    );
    req.on('error', reject);
    req.setTimeout(2000, () => req.destroy());
    req.end();
  });
}
async function healthy(job, expected) {
  const until = Date.now() + 45000;
  while (Date.now() < until && !ending) {
    try {
      if ((await health()).versao === expected) {
        if (job.databaseBackend === 'mysql') await preserveMysql(job);
        else preserveStores(job.databaseBackup, resolve(home, 'taverna.sqlite'));
        return true;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}
function execute(args) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) =>
      ['PATH', 'HOME', 'TMP', 'TEMP', 'LANG', 'SSL_CERT_FILE'].includes(key),
    ),
  );
  return new Promise((done, reject) => {
    const processChild = spawn(args[0], args.slice(1), { cwd: root, env, stdio: 'inherit' });
    processChild.once('error', () =>
      reject(Error('Não foi possível preparar dependências Linux.')),
    );
    processChild.once('exit', (code) =>
      code === 0 ? done() : reject(Error('Falha na instalação de dependências.')),
    );
  });
}
async function installDeps() {
  await execute([
    process.execPath,
    '/usr/local/lib/node_modules/npm/bin/npm-cli.js',
    'ci',
    '--omit=dev',
    '--no-audit',
    '--no-fund',
  ]);
  await execute([
    resolve(root, '.venv/bin/python'),
    '-m',
    'pip',
    'install',
    '--no-cache-dir',
    '-r',
    'requirements.txt',
  ]);
}
async function activate(target) {
  if (!target) throw Error('O novo serviço não iniciou.');
  await new Promise((done, reject) => {
    const timer = setTimeout(() => {
      target.off('message', receive);
      reject(Error('Ativação não confirmada.'));
    }, 20000);
    const receive = (m) => {
      if (m?.type === 'CLOUD_ACTIVE') {
        clearTimeout(timer);
        target.off('message', receive);
        done();
      }
    };
    target.on('message', receive);
    target.send({ type: 'CLOUD_ACTIVATE' });
  });
}
async function install(prepared, recover = false) {
  updating = true;
  try {
    const file = inside(home, resolve(prepared.file)),
      job = worker.readJob(file);
    if (
      job.root !== root ||
      job.dataDir !== realpathSync(home) ||
      job.id !== prepared.id ||
      job.nonce !== prepared.nonce ||
      prepared.helper !== resolve(dirname(file), 'atualizador-worker.cjs')
    )
      throw Error('Entrega de atualização inválida.');
    const helper = require(prepared.helper);
    helper.status(file, 'aguardando_painel', 'Supervisor preparando a atualização.', {
      helperPid: process.pid,
    });
    // O PID principal permanece ativo; somente bot e painel são substituídos.
    const result = await helper.runJob(file, {
      recover,
      startPanel: start,
      stopPanel: stop,
      healthy,
      installDeps,
      restoreData: job.databaseBackend === 'mysql' ? restoreMysql : undefined,
      keepChildConnected: true,
    });
    if (['concluida', 'recuperada', 'falhou'].includes(result.estado) && child) {
      // Depois desta liberação nunca restaurar automaticamente um banco que já recebeu gravações.
      try {
        await activate(child);
      } catch {
        console.error(
          '[Taverneiro/Discloud] Versão instalada. Confira a conexão do bot; os dados foram preservados.',
        );
      }
    }
    // O supervisor continua vivo depois do trabalho; não bloqueia uma recuperação posterior.
    helper.status(file, result.estado, result.mensagem, { helperPid: null });
  } finally {
    updating = false;
  }
}
async function shutdown() {
  if (ending) return;
  ending = true;
  clearTimeout(restartTimer);
  try {
    await stop(child);
  } catch {
    process.exitCode = 1;
  }
}
for (const signal of ['SIGTERM', 'SIGINT'])
  process.on(signal, () => {
    void shutdown();
  });
const pointer = resolve(home, 'ultima-atualizacao.json');
if (existsSync(pointer)) {
  const { id } = JSON.parse(readFileSync(pointer, 'utf8'));
  if (!/^[a-f0-9]{24}$/.test(id || '')) throw Error('Referência de atualização inválida.');
  const file = resolve(home, 'atualizacoes', id, 'job.json'),
    job = worker.readJob(file);
  if (!['preparada', 'concluida', 'recuperada', 'falhou'].includes(job.estado)) {
    await install(
      { id, file, nonce: job.nonce, helper: resolve(dirname(file), 'atualizador-worker.cjs') },
      true,
    );
  } else start();
} else start();
