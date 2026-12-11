/**
 * Restauração verificada do banco com proteção dos arquivos anteriores.
 * Use o atalho de restauração com bot e painel parados; não remova verificações de integridade.
 * Consulte MANUTENCAO.md para localizar configurações e pontos de segurança.
 */
import { DatabaseSync } from 'node:sqlite';
import { selectedBackend } from './mysql-migration.js';
import { resolve, join, sep } from 'node:path';
import { existsSync, mkdirSync, readFileSync, copyFileSync, renameSync, unlinkSync } from 'node:fs';

export function restoreDatabase(dataDir, source) {
  if (selectedBackend(dataDir) === 'mysql')
    throw Error('O banco principal é MySQL. Use a restauração transacional pelo painel; não substituir o SQLite antigo.');
  const directory = resolve(dataDir),
    original = resolve(directory, 'taverna.sqlite'),
    backup = resolve(source);
  if (backup === original || !existsSync(backup))
    throw new Error('Escolha um arquivo de backup SQLite existente.');
  for (const name of ['bot.pid', 'painel.pid', 'background.pid'])
    if (existsSync(join(directory, name))) {
      const pid = Number(readFileSync(join(directory, name), 'utf8'));
      let alive = false;
      if (Number.isSafeInteger(pid) && pid > 0) {
        try {
          process.kill(pid, 0);
          alive = true;
        } catch (error) {
          alive = error.code === 'EPERM';
        }
      }
      if (alive) throw new Error('Pare o bot e feche o painel antes de restaurar.');
    }
  const check = new DatabaseSync(backup, { readOnly: true });
  try {
    if (Object.values(check.prepare('PRAGMA integrity_check').get())[0] !== 'ok')
      throw new Error('O backup está inválido.');
    for (const name of ['stores', 'secrets', 'metadata'])
      if (!check.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name))
        throw new Error('Esse arquivo não é um backup do Taverneiro.');
    for (const row of check.prepare('SELECT value FROM stores').all()) JSON.parse(row.value);
  } finally {
    check.close();
  }
  const archive = join(directory, 'backups', 'antes-da-restauracao-' + Date.now());
  mkdirSync(archive, { recursive: true });
  const temporary = original + '.restaurar.tmp',
    moves = ['', '-wal', '-shm']
      .map((suffix) => ({ from: original + suffix, to: join(archive, 'taverna.sqlite' + suffix) }))
      .filter((row) => existsSync(row.from));
  // Todos os destinos de movimentação são conferidos antes de alterar o banco atual.
  for (const row of moves)
    if (
      !resolve(row.from).startsWith(directory + sep) ||
      !resolve(row.to).startsWith(directory + sep)
    )
      throw new Error('Destino de restauração fora da pasta de dados.');
  copyFileSync(backup, temporary);
  const completed = [];
  try {
    for (const row of moves) {
      renameSync(row.from, row.to);
      completed.push(row);
    }
    renameSync(temporary, original);
  } catch (error) {
    for (const row of completed.reverse()) if (existsSync(row.to)) renameSync(row.to, row.from);
    throw error;
  }
  return { database: original, previous: archive };
}
