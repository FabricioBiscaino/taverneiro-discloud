import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { YoutubeAccess, validateYoutubeCookies, YOUTUBE_COOKIE_SECRET } from './youtube-access.js';
import { ytCommand, ytArgs, classifyInput } from './music.js';
import { audioFailure, audioFailureMessage, audioProcessFailure } from './music-errors.js';
import { UserError } from './utils.js';
import { appendPanelHistory } from './panel-history.js';

const execute = promisify(execFile);
export function youtubeSnapshot(runtime) {
  return { configurada: runtime.vault.has(YOUTUBE_COOKIE_SECRET) };
}
export function saveYoutubeSession(runtime, input, admin) {
  const cookies = validateYoutubeCookies(input);
  runtime.database.db.exec('BEGIN IMMEDIATE');
  try {
    runtime.vault.set(YOUTUBE_COOKIE_SECRET, cookies);
    appendPanelHistory(runtime.database, admin, 'Sessão privada do YouTube atualizada');
    runtime.database.db.exec('COMMIT');
  } catch (error) {
    runtime.database.db.exec('ROLLBACK');
    throw error;
  }
  return { mensagem: 'Sessão salva com criptografia. Teste o acesso abaixo e use /musica continuar para retomar uma fila interrompida.', ...youtubeSnapshot(runtime) };
}
export function removeYoutubeSession(runtime, confirmation, admin) {
  if (confirmation !== 'REMOVER') throw new UserError('Digite REMOVER para apagar a sessão salva do YouTube.');
  runtime.database.db.exec('BEGIN IMMEDIATE');
  try {
    runtime.database.db.prepare('DELETE FROM secrets WHERE name=?').run(YOUTUBE_COOKIE_SECRET);
    appendPanelHistory(runtime.database, admin, 'Sessão privada do YouTube removida');
    runtime.database.db.exec('COMMIT');
  } catch (error) { runtime.database.db.exec('ROLLBACK'); throw error; }
  return { mensagem: 'Sessão removida do cofre. A conta do YouTube deve ser gerenciada no Google.', configurada: false };
}
export async function probeYoutube(runtime, input, run = execute) {
  const code = String(input.codigo ?? ''), position = Number(input.posicao ?? 1);
  if (!/^[1-9]\d{0,8}$/.test(code) || !Number.isInteger(position) || position < 1 || position > 50)
    throw new UserError('Informe o código da playlist e uma posição de 1 a 50.');
  const row = runtime.database.db.prepare("SELECT value FROM stores WHERE name='atividades'").get();
  const data = row ? JSON.parse(row.value) : {};
  const list = Object.values(data.playlists ?? {}).find(p => String(p.codigo ?? p.id) === code);
  const track = list?.faixas?.[position - 1];
  if (!track || track.source !== 'youtube' || list.exclusaoPendente)
    throw new UserError('Escolha uma faixa do YouTube em uma playlist ativa.');
  const source = classifyInput(track.url);
  if (source.type !== 'youtube' || source.input.startsWith('ytsearch'))
    throw new UserError('A faixa salva precisa ter um link válido do YouTube.');
  const access = new YoutubeAccess({ vault: runtime.vault, dataDir: runtime.dataDir }).prepare();
  const cmd = ytCommand();
  try {
    const { stdout } = await run(cmd.command, [...cmd.args, ...ytArgs, ...access.args,
      '--quiet', '--test', '--no-progress', '--socket-timeout', '10', '--retries', '0',
      '--extractor-retries', '0', '-f', 'bestaudio/best', '-o', '-', '--', source.input],
      { timeout: 45000, maxBuffer: 2 * 1024 * 1024, windowsHide: true, encoding: 'buffer', env: access.env });
    if (!stdout?.length) return { ok: false, codigo: 'source', mensagem: audioFailure('source').message };
    return { ok: true, codigo: 'ok', mensagem: 'Trecho de áudio recebido pela hospedagem. O teste não publica nem reproduz no Discord.' };
  } catch (error) {
    const category = audioProcessFailure(error) ?? audioFailureMessage(String(error.stderr ?? ''), 'youtube') ?? 'source';
    return { ok: false, codigo: category, mensagem: audioFailure(category).message };
  } finally { access.dispose(); }
}
