'use strict';
/** Instalador independente, copiado para a pasta de dados antes de fechar o painel. Sem cofre ou tokens. */
const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process'),
  { DatabaseSync } = require('node:sqlite');
const tools = require('./atualizador-pacote.cjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function alive(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}
function atomic(file, bytes) {
  const temp = file + '.upd-' + process.pid;
  if (fs.existsSync(temp)) throw Error('Arquivo temporário de atualização já existe.');
  try {
    fs.writeFileSync(temp, bytes, { flag: 'wx', mode: 0o600 });
    fs.renameSync(temp, file);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}
function readJob(file) {
  const job = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (
    job.panelPort !== undefined &&
    (!Number.isInteger(job.panelPort) || job.panelPort < 1024 || job.panelPort > 65535)
  )
    throw Error('Porta de atualização inválida.');
  if (
    job.schema !== 1 ||
    !/^[a-f0-9]{24}$/.test(job.id ?? '') ||
    !/^[a-f0-9]{48}$/.test(job.nonce ?? '') ||
    path.resolve(file) !== path.resolve(job.dataDir, 'atualizacoes', job.id, 'job.json')
  )
    throw Error('Registro de atualização inválido.');
  job.root = fs.realpathSync(job.root);
  job.dataDir = fs.realpathSync(job.dataDir);
  const folder = path.resolve(job.dataDir, 'atualizacoes', job.id);
  if (fs.realpathSync(folder) !== folder || fs.lstatSync(folder).isSymbolicLink())
    throw Error('Pasta de atualização inválida.');
  return job;
}
function digestFile(file) {
  const hash = require('node:crypto').createHash('sha256'),
    fd = fs.openSync(file, 'r'),
    buffer = Buffer.alloc(1024 * 1024);
  try {
    let n;
    while ((n = fs.readSync(fd, buffer, 0, buffer.length, null)))
      hash.update(buffer.subarray(0, n));
    return hash.digest('hex');
  } finally {
    fs.closeSync(fd);
  }
}
function active(root) {
  return path.join(root, '.taverneiro-atualizando.json');
}
function assertStopped(job) {
  for (const name of ['bot.pid', 'painel.pid', 'background.pid']) {
    const p = path.resolve(job.dataDir, name);
    if (fs.existsSync(p) && alive(Number(fs.readFileSync(p, 'utf8'))))
      throw Error('Há um processo do bot ou painel em execução. Pare-o antes de recuperar.');
  }
}
function status(file, state, message, extra = {}) {
  const job = readJob(file);
  Object.assign(job, { estado: state, mensagem: message, atualizado: Date.now() }, extra);
  atomic(file, JSON.stringify(job, null, 2));
  return job;
}
function marker(job) {
  if (fs.existsSync(active(job.root))) {
    const old = JSON.parse(fs.readFileSync(active(job.root), 'utf8'));
    if (old.id !== job.id) throw Error('Outra atualização já está em andamento.');
  } else atomic(active(job.root), JSON.stringify({ id: job.id, nonce: job.nonce }));
}
function unmark(job) {
  if (fs.existsSync(active(job.root))) {
    const old = JSON.parse(fs.readFileSync(active(job.root), 'utf8'));
    if (old.id !== job.id) throw Error('Marcador de atualização pertence a outro processo.');
    fs.unlinkSync(active(job.root));
  }
}
function snapshot(job, names) {
  const folder = path.resolve(job.dataDir, 'atualizacoes', job.id, 'antes');
  fs.mkdirSync(folder, { recursive: true });
  const rows = [];
  for (const name of names) {
    const file = tools.safePath(job.root, name);
    if (fs.existsSync(file)) {
      if (!fs.lstatSync(file).isFile()) throw Error('Destino de atualização não é um arquivo.');
      const bytes = fs.readFileSync(file),
        dest = path.join(folder, ...name.split('/'));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, bytes, { flag: 'wx', mode: 0o600 });
      rows.push({ nome: name, existe: true, sha256: tools.sha(bytes) });
    } else rows.push({ nome: name, existe: false });
  }
  const data = Buffer.from(JSON.stringify(rows));
  fs.writeFileSync(path.join(folder, 'backup.json'), data, { flag: 'wx', mode: 0o600 });
  return tools.sha(data);
}
function restoreCode(job) {
  if (!job.backupHash) return;
  const folder = path.resolve(job.dataDir, 'atualizacoes', job.id, 'antes'),
    data = fs.readFileSync(path.join(folder, 'backup.json'));
  if (tools.sha(data) !== job.backupHash)
    throw Error('A cópia dos arquivos anteriores não passou na verificação.');
  for (const row of JSON.parse(data)) {
    const dest = tools.safePath(job.root, row.nome);
    if (row.existe) {
      const source = path.resolve(folder, ...row.nome.split('/'));
      if (!source.startsWith(folder + path.sep) || fs.lstatSync(source).isSymbolicLink())
        throw Error('Cópia de recuperação inválida.');
      const bytes = fs.readFileSync(source);
      if (tools.sha(bytes) !== row.sha256) throw Error('Arquivo de recuperação alterado.');
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      atomic(dest, bytes);
    } else if (fs.existsSync(dest)) {
      if (!fs.lstatSync(dest).isFile()) throw Error('Destino de recuperação inválido.');
      fs.unlinkSync(dest);
    }
  }
}
function restoreData(job) {
  if (job.databaseBackend === 'mysql')
    throw Error('A recuperação MySQL exige o supervisor Discloud compatível. Não substituir o SQLite antigo.');
  if (
    !job.databaseBackup ||
    path.dirname(job.databaseBackup) !== path.resolve(job.dataDir, 'atualizacoes', job.id) ||
    fs.lstatSync(job.databaseBackup).isSymbolicLink() ||
    digestFile(job.databaseBackup) !== job.databaseSha256
  )
    throw Error('Backup anterior do banco não passou na verificação.');
  const verification = new DatabaseSync(job.databaseBackup, { readOnly: true });
  try {
    if (Object.values(verification.prepare('PRAGMA integrity_check').get())[0] !== 'ok')
      throw Error('Backup do banco inválido.');
  } finally {
    verification.close();
  }
  const failed = path.resolve(
    job.dataDir,
    'atualizacoes',
    job.id,
    'dados-antes-recuperacao-' + Date.now(),
  );
  fs.mkdirSync(failed);
  for (const suffix of ['', '-wal', '-shm']) {
    const current = path.resolve(job.dataDir, 'taverna.sqlite' + suffix);
    if (path.dirname(current) !== job.dataDir)
      throw Error('Destino inválido para recuperação do banco.');
    if (fs.existsSync(current)) {
      if (fs.lstatSync(current).isSymbolicLink()) throw Error('Banco não pode ser um link.');
      fs.copyFileSync(current, path.join(failed, 'taverna.sqlite' + suffix));
    }
  }
  const destination = path.resolve(job.dataDir, 'taverna.sqlite'),
    temporary = destination + '.upd-' + process.pid;
  fs.copyFileSync(job.databaseBackup, temporary, fs.constants.COPYFILE_EXCL);
  fs.renameSync(temporary, destination);
  for (const suffix of ['-wal', '-shm']) {
    const file = path.resolve(job.dataDir, 'taverna.sqlite' + suffix);
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
}
function npmInstall(root) {
  const result =
    process.platform === 'win32'
      ? cp.spawnSync('cmd.exe', ['/d', '/s', '/c', 'npm ci --omit=dev --no-audit --no-fund'], {
          cwd: root,
          windowsHide: true,
          stdio: 'ignore',
          timeout: 300000,
        })
      : cp.spawnSync('npm', ['ci', '--omit=dev', '--no-audit', '--no-fund'], {
          cwd: root,
          stdio: 'ignore',
          timeout: 300000,
        });
  if (result.status !== 0)
    throw Error(
      'Não foi possível instalar as dependências. Confira a conexão e execute o atalho de recuperação.',
    );
}
function syntaxCheck(root, names) {
  for (const name of names.filter((n) => /\.(?:js|cjs)$/.test(n))) {
    const result = cp.spawnSync(process.execPath, ['--check', tools.safePath(root, name)], {
      cwd: root,
      windowsHide: true,
      stdio: 'ignore',
      timeout: 15000,
    });
    if (result.status !== 0)
      throw Error('Os arquivos da atualização não passaram na validação de sintaxe.');
  }
}
function cleanEnvironment(dataDir) {
  const env = {};
  for (const key of [
    'PATH',
    'Path',
    'SystemRoot',
    'WINDIR',
    'COMSPEC',
    'ComSpec',
    'PATHEXT',
    'TEMP',
    'TMP',
    'USERPROFILE',
    'APPDATA',
    'LOCALAPPDATA',
    'HOME',
    'HTTPS_PROXY',
    'HTTP_PROXY',
    'NO_PROXY',
  ])
    if (process.env[key]) env[key] = process.env[key];
  env.DATA_DIR = dataDir;
  return env;
}
async function startPanel(job) {
  const child = cp.spawn(
    process.execPath,
    ['scripts/painel.js', '--retomar-atualizacao', job.id, job.nonce],
    {
      cwd: job.root,
      env: cleanEnvironment(job.dataDir),
      windowsHide: true,
      detached: true,
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    },
  );
  child.on('error', () => {});
  return child;
}
async function stopPanel(child, job) {
  if (!child) return;
  if (child.connected)
    child.send({ type: 'parar-painel-atualizacao', id: job.id, nonce: job.nonce });
  const until = Date.now() + 20000;
  while (alive(child.pid) && Date.now() < until) await sleep(100);
  if (alive(child.pid)) {
    child.kill();
    await sleep(500);
  }
  assertStopped(job);
}
async function healthy(job, expected) {
  const until = Date.now() + (job.wasOnline ? 90000 : 30000);
  while (Date.now() < until) {
    try {
      const response = await fetch(
          'http://127.0.0.1:' + (job.panelPort ?? 8765) + '/api/saude-painel',
          { signal: AbortSignal.timeout(1500) },
        ),
        body = await response.json();
      if (body.versao === expected) {
        if (!job.wasRunning) return true;
        const file = path.resolve(job.dataDir, 'taverna.sqlite'),
          db = new DatabaseSync(file, { readOnly: true });
        let h;
        try {
          h = JSON.parse(
            db.prepare("SELECT value FROM stores WHERE name='saude_painel'").get()?.value ?? '{}',
          );
        } finally {
          db.close();
        }
        if (
          h.atualizado > job.inicioInstalacao &&
          h.versao === expected &&
          (!job.wasOnline || h.online)
        )
          return true;
      }
    } catch {}
    await sleep(1000);
  }
  return false;
}
async function runJob(file, options = {}) {
  let job = readJob(file),
    child = null,
    changed = false,
    canRestart = false;
  const installDeps = options.installDeps ?? npmInstall,
    start = options.startPanel ?? startPanel,
    stop = options.stopPanel ?? stopPanel,
    check = options.healthy ?? healthy,
    syntax = options.syntax ?? syntaxCheck;
  const waitParent =
    options.waitParent ??
    (async () => {
      const end = Date.now() + 45000;
      while (alive(job.parentPid) && Date.now() < end) await sleep(100);
      if (alive(job.parentPid))
        throw Error('O painel anterior não encerrou. Nenhum arquivo foi substituído.');
    });
  try {
    if (!options.recover) {
      await waitParent();
      assertStopped(job);
      canRestart = true;
      const packagePath = path.resolve(job.dataDir, 'atualizacoes', job.id, 'pacote.zip'),
        bytes = fs.readFileSync(packagePath);
      if (tools.sha(bytes) !== job.digest)
        throw Error('Pacote de atualização alterado após a preparação.');
      const parsed = tools.validatePackage(bytes, job.toVersion, job.fromVersion),
        names = [...parsed.files.keys()];
      for (const [name, hash] of Object.entries(job.expectedFiles)) {
        const target = tools.safePath(job.root, name),
          current = fs.existsSync(target) ? digestFile(target) : null;
        if (current !== hash)
          throw Error('Arquivos da instalação mudaram após a revisão. Prepare novamente.');
      }
      if (digestFile(job.databaseBackup) !== job.databaseSha256)
        throw Error('Backup prévio do banco foi alterado.');
      job = status(file, 'copiando', 'Criando cópia dos arquivos da versão anterior.');
      if (!Array.isArray(job.changedNames) || job.changedNames.some((n) => !parsed.files.has(n)))
        throw Error('Plano de arquivos inválido.');
      const backupHash = snapshot(job, names);
      job = status(file, 'instalando', 'Instalando os arquivos validados.', {
        backupHash,
        inicioInstalacao: Date.now(),
      });
      marker(job);
      changed = true;
      for (const [name, content] of parsed.files) {
        if (!job.changedNames.includes(name)) continue;
        assertStopped(job);
        const target = tools.safePath(job.root, name);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        atomic(target, content);
      }
      syntax(job.root, names);
      if (job.dependenciesChanged) {
        status(file, 'dependencias', 'Instalando as dependências da nova versão.');
        await installDeps(job.root);
      }
      job = status(file, 'validando', 'Reabrindo o painel e conferindo a nova versão.');
      unmark(job);
      child = await start(job);
      if (!(await check(job, job.toVersion)))
        throw Error('A nova versão não confirmou funcionamento no prazo esperado.');
      job = status(
        file,
        'concluida',
        'Atualização concluída. ' +
          (job.wasRunning
            ? 'O bot foi retomado conforme o estado anterior.'
            : 'O bot permaneceu parado.'),
        { concluido: Date.now() },
      );
      if (!options.keepChildConnected) {
        if (child?.connected) child.disconnect();
        child?.unref?.();
      }
      return job;
    }
    await waitParent();
    assertStopped(job);
    canRestart = true;
    changed = !!job.backupHash;
    throw Error('Recuperação solicitada pelo responsável.');
  } catch (error) {
    if (!changed && !canRestart)
      return status(
        file,
        'falhou',
        'O painel anterior não encerrou ou outro processo permanece ativo. Nenhum arquivo foi substituído.',
      );
    try {
      if (child) await stop(child, job);
      if (changed) {
        marker(job);
        status(file, 'recuperando', 'Restaurando a versão anterior e o backup do banco.');
        restoreCode(job);
        await (options.restoreData ?? restoreData)(job);
        if (job.dependenciesChanged) await installDeps(job.root);
        unmark(job);
      }
      job = readJob(file);
      job = status(file, 'retomando_anterior', 'Reabrindo a versão anterior.');
      const previous = { ...job, toVersion: job.fromVersion };
      child = await start(previous);
      if (!(await check(previous, job.fromVersion)))
        throw Error('A versão anterior ainda não confirmou funcionamento.');
      job = status(
        file,
        changed ? 'recuperada' : 'falhou',
        changed
          ? 'A atualização falhou e a versão anterior foi restaurada. Confira os dados e tente novamente após corrigir a causa.'
          : 'A atualização foi cancelada antes de substituir arquivos. Prepare novamente.',
        { concluido: Date.now() },
      );
      if (!options.keepChildConnected) {
        if (child?.connected) child.disconnect();
        child?.unref?.();
      }
      return job;
    } catch {
      if (child) await stop(child, job).catch(() => {});
      return status(
        file,
        'precisa_recuperacao',
        'Não foi possível concluir a recuperação automática. Pare bot/painel e execute atalhos/manutencao/Recuperar atualizacao.cmd. As cópias anteriores foram preservadas.',
        { concluido: Date.now() },
      );
    }
  }
}
module.exports = {
  runJob,
  readJob,
  status,
  alive,
  assertStopped,
  active,
  restoreCode,
  restoreData,
};
if (require.main === module) {
  const file = process.argv[2];
  try {
    status(file, 'aguardando_painel', 'Aguardando o painel encerrar para instalar.', {
      helperPid: process.pid,
    });
    if (process.send) process.send({ type: 'atualizador-pronto' });
    if (process.connected) process.disconnect();
    runJob(file, { recover: process.argv[3] === '--recuperar' })
      .then((job) => process.exit(['concluida', 'recuperada'].includes(job.estado) ? 0 : 1))
      .catch(() => process.exit(1));
  } catch {
    process.exit(1);
  }
}
