/** Repara apenas o ambiente de áudio; não abre banco, cofre ou conexão Discord. */
import { existsSync, lstatSync, realpathSync, readdirSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execute = promisify(execFile);
export function audioEnvironment(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([key]) =>
    ['PATH','Path','HOME','TMP','TEMP','TMPDIR','LANG','SSL_CERT_FILE','SSL_CERT_DIR'].includes(key)));
}
async function run(command, args, cwd) {
  await execute(command, args, { cwd, env: audioEnvironment(), windowsHide: true,
    timeout: 20000, maxBuffer: 128 * 1024 });
}
export async function ensureAudioRuntime({ root = process.cwd(), execute: perform = run } = {}) {
  root = realpathSync(root);
  const venv = resolve(root, '.venv'), bin = resolve(venv, 'bin'), python = resolve(bin, 'python');
  for (const directory of [venv, bin]) {
    let stat;
    try { stat = lstatSync(directory); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (stat && (!stat.isDirectory() || stat.isSymbolicLink() || realpathSync(directory) !== directory))
      throw Error('A pasta privada das dependências de áudio precisa ser conferida.');
  }
  const probe = () => perform(python, ['-m','yt_dlp','--version'], root);
  if (existsSync(python) && !lstatSync(python).isSymbolicLink()) {
    try { await probe(); return { repaired: false }; } catch {}
  }
  // Preserva links antigos, inclusive quebrados. Novos executáveis serão arquivos reais,
  // pois a cópia/restauração da hospedagem pode omitir links simbólicos do venv.
  if (existsSync(bin)) for (const name of readdirSync(bin)) {
    if (!/^python(?:\d+(?:\.\d+)?)?$/.test(name)) continue;
    const file = resolve(bin, name);
    if (lstatSync(file).isSymbolicLink()) renameSync(file, file + '.antes-' + randomBytes(6).toString('hex'));
  }
  try {
    await perform('python3', ['-m','venv','--copies',venv], root);
    if (!existsSync(python) || lstatSync(python).isSymbolicLink() || !lstatSync(python).isFile())
      throw Error('Interpretador não foi criado como arquivo.');
    try { await probe(); }
    catch {
      await perform(python, ['-m','pip','install','--no-cache-dir','-r','requirements.txt'], root);
      await probe();
    }
    return { repaired: true };
  } catch {
    throw Error('Não foi possível reparar o ambiente de áudio. Confira Python, yt-dlp e a conexão da hospedagem; dados e credenciais foram preservados.');
  }
}
