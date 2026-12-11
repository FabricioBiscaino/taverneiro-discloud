/** Categorias fixas: nunca exponha stderr, URLs assinadas ou tokens da fonte. */
export const MUSIC_FAILURES = Object.freeze({
  auth: 'O YouTube exige uma sessão autenticada. Configure ou renove o acesso no painel, em Música → Acesso ao YouTube.',
  blocked: 'O YouTube recusou o áudio nesta hospedagem (bloqueio ou limite de acesso).',
  removed: 'A fonte está privada, removida ou indisponível para esta região.',
  source: 'Não foi possível obter o áudio da fonte.',
  decode: 'O FFmpeg não conseguiu decodificar o áudio.',
  unavailable: 'Não foi possível iniciar um componente de áudio. Confira o diagnóstico da hospedagem.',
  timeout: 'A fonte não entregou áudio em até 60 segundos.',
});
export function audioFailureMessage(diagnostic, kind) {
  if (/sign in|confirm you.re not a bot|login.required|cookies.*(?:expired|invalid)|account.*cookies/i.test(diagnostic)) return 'auth';
  if (/\b(?:403|429)\b|sign in|confirm you.re not a bot|po token|rate.limit|too many requests/i.test(diagnostic)) return 'blocked';
  if (/video unavailable|private video|removed|not available in your country|copyright/i.test(diagnostic)) return 'removed';
  if (kind === 'ffmpeg' && /invalid data|error opening|conversion failed|decoder.*not found/i.test(diagnostic)) return 'decode';
  return null;
}
export function audioFailure(category) {
  const selected = Object.hasOwn(MUSIC_FAILURES, category) ? category : 'source';
  return Object.assign(new Error(MUSIC_FAILURES[selected]), { code: 'MUSIC_' + selected });
}
export function audioProcessFailure(error) {
  if (['ENOENT','EACCES','ENOEXEC'].includes(error?.code)) return 'unavailable';
  return error?.killed ? 'timeout' : null;
}
export function musicFailureSummary(error) {
  if (typeof error?.code !== 'string' || !error.code.startsWith('MUSIC_')) return null;
  const category = error.code.slice(6);
  return Object.hasOwn(MUSIC_FAILURES, category) ? MUSIC_FAILURES[category] : null;
}
