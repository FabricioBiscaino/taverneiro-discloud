/** Prepara uma única instalação persistente a partir dos arquivos oficiais já instalados. */
import {
  existsSync,
  readFileSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  realpathSync,
  lstatSync,
} from 'node:fs';
import { resolve, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import tools from '../atualizador-pacote.cjs';

function execute(command, args, cwd) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) =>
      ['PATH', 'Path', 'HOME', 'TEMP', 'TMP', 'SystemRoot', 'LANG', 'SSL_CERT_FILE'].includes(k),
    ),
  );
  return new Promise((done, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: 'ignore', windowsHide: true });
    const timer = setTimeout(() => {
      child.kill();
      reject(Error('Preparação excedeu o prazo.'));
    }, 180000);
    child.once('error', () => {
      clearTimeout(timer);
      reject(Error('Dependência do programa persistente indisponível.'));
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      code === 0
        ? done()
        : reject(Error('Não foi possível preparar as dependências persistentes.'));
    });
  });
}
export async function preparePersistentProgram({ root, dataDir, run = execute }) {
  root = realpathSync(root);
  dataDir = realpathSync(dataDir);
  const target = resolve(dataDir, 'programa');
  if (root === target) return { ready: true, active: true };
  if (existsSync(target)) {
    if (
      lstatSync(target).isSymbolicLink() ||
      realpathSync(target) !== target ||
      !existsSync(resolve(target, 'persistencia-pronta.json'))
    )
      throw Error(
        'A pasta de programa persistente precisa ser conferida; nenhum arquivo foi sobrescrito.',
      );
    return { ready: true, active: false };
  }
  const manifestBytes = readFileSync(resolve(root, tools.MANIFEST)),
    manifest = JSON.parse(manifestBytes),
    pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
  if (
    manifest.distribuicao !== 'discloud' ||
    manifest.versao !== pkg.version ||
    !Array.isArray(manifest.arquivos)
  )
    throw Error('Manifesto da versão instalada inválido.');
  const stage = resolve(dataDir, 'programa-preparacao-' + randomBytes(6).toString('hex'));
  mkdirSync(stage, { mode: 0o700 });
  for (const file of manifest.arquivos) {
    if (!tools.allowed(file.nome)) throw Error('Arquivo não permitido na preparação persistente.');
    const source = tools.safePath(root, file.nome),
      dest = tools.safePath(stage, file.nome);
    if (lstatSync(source).isSymbolicLink()) throw Error('Arquivo de origem não pode ser link.');
    const bytes = readFileSync(source);
    if (bytes.length !== file.bytes || tools.sha(bytes) !== file.sha256)
      throw Error('A versão instalada tem arquivos modificados.');
    mkdirSync(dirname(dest), { recursive: true, mode: 0o700 });
    writeFileSync(dest, bytes, { flag: 'wx', mode: 0o600 });
  }
  writeFileSync(resolve(stage, tools.MANIFEST), manifestBytes, { flag: 'wx', mode: 0o600 });
  await run(
    process.execPath,
    [
      '/usr/local/lib/node_modules/npm/bin/npm-cli.js',
      'ci',
      '--omit=dev',
      '--no-audit',
      '--no-fund',
    ],
    stage,
  );
  // Venvs não são relocáveis: conclui o código no destino antes de criá-lo.
  renameSync(stage, target);
  await run('python3', ['-m', 'venv', '--copies', resolve(target, '.venv')], target);
  await run(
    resolve(target, '.venv/bin/python'),
    ['-m', 'pip', 'install', '--no-cache-dir', '-r', 'requirements.txt'],
    target,
  );
  writeFileSync(
    resolve(target, 'persistencia-pronta.json'),
    JSON.stringify({ schema: 1, version: pkg.version, manifestHash: tools.sha(manifestBytes) }),
    { flag: 'wx', mode: 0o600 },
  );
  return { ready: true, active: false };
}
