/** Compatibilidade com o backup de auditoria dos atualizadores 3.5.1–3.5.3. */
import { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual as equal } from 'node:util';
import { resolve, dirname } from 'node:path';
import { lstatSync } from 'node:fs';

const PENDING = 'atualizacao_auditoria_pendente';
const parse = row => row ? JSON.parse(row.value) : null;
export function stageLegacyAudit(runtime, job) {
  if (job.estado !== 'validando' || !['3.5.1','3.5.2','3.5.3'].includes(job.fromVersion)) return false;
  const folder = resolve(runtime.dataDir, 'atualizacoes', job.id);
  if (dirname(job.databaseBackup) !== folder || lstatSync(job.databaseBackup).isSymbolicLink())
    throw Error('Backup de auditoria inválido.');
  const snapshot = new DatabaseSync(job.databaseBackup, { readOnly: true });
  let before;
  try { before = parse(snapshot.prepare("SELECT value FROM stores WHERE name='painel_historico'").get()); }
  finally { snapshot.close(); }
  const store = runtime.database.store('painel_historico', { sequencia: 0, eventos: [] });
  const current = store.data;
  if (equal(before, current)) return false;
  const event = current.eventos?.[0];
  const changes = [{ campo:'versao', nome:'versao', antes:job.fromVersion, depois:job.toVersion }];
  if (!before || !Number.isSafeInteger(before.sequencia) || !Array.isArray(before.eventos) ||
      event?.id !== before.sequencia + 1 || event.acao !== 'Instalação de atualização autorizada' ||
      event.admin !== job.admin || !equal(event.mudancas, changes) ||
      !Number.isSafeInteger(event.quando) || event.quando < job.criado ||
      !equal(current, { ...before, sequencia:before.sequencia+1, eventos:[event,...before.eventos].slice(0,200) }))
    throw Error('A auditoria mudou além da autorização desta atualização.');
  runtime.database.db.exec('BEGIN IMMEDIATE');
  try {
    const pending = runtime.database.store(PENDING, {});
    pending.data = { id:job.id, before, authorized:current }; pending.save();
    store.data = before; store.save();
    runtime.database.db.exec('COMMIT');
  } catch (error) { runtime.database.db.exec('ROLLBACK'); throw error; }
  return true;
}
export function finishLegacyAudit(runtime) {
  const row = runtime.database.db.prepare('SELECT value FROM stores WHERE name=?').get(PENDING);
  if (!row) return false;
  const pending = parse(row);
  const store = runtime.database.store('painel_historico', { sequencia:0, eventos:[] });
  if (!equal(store.data, pending.before)) throw Error('A auditoria mudou durante a validação.');
  runtime.database.db.exec('BEGIN IMMEDIATE');
  try {
    store.data = pending.authorized; store.save();
    runtime.database.db.prepare('DELETE FROM stores WHERE name=?').run(PENDING);
    runtime.database.db.exec('COMMIT');
  } catch (error) { runtime.database.db.exec('ROLLBACK'); throw error; }
  return true;
}
