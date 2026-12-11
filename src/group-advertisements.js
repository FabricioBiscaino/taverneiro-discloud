/** Agenda relativa ao início do grupo. Não usa o fuso/relógio da hospedagem. */
import { UPGRADE_DEFAULTS } from './upgrade-settings.js';
export function groupAdvertisementSlot(record, config, now) {
  if (!Number.isFinite(record.inicio) || !Number.isFinite(now)) return null;
  const defaults = UPGRADE_DEFAULTS.grupos;
  const keys = ['divulgarAntecedenciaMinutos', 'divulgarAntesIntervaloMinutos',
    'divulgarDuranteIntervaloMinutos', 'divulgarAteMinutos'];
  const [lead, before, during, end] = keys.map(key => config[key] ?? defaults[key]);
  if (![lead, before, during, end].every(Number.isSafeInteger) ||
      lead < 5 || before < 5 || during < 5 || end < 0 ||
      [lead, before, during, end].some(value => value > 1440)) return null;
  let phase, index, at;
  if (now < record.inicio) {
    const first = record.inicio - lead * 60000;
    if (now < first) return null;
    phase = 'antes'; index = Math.floor((now - first) / (before * 60000));
    at = first + index * before * 60000;
  } else {
    if (record.status !== 'em_jogo' || !end || now > record.inicio + end * 60000 + 60000) return null;
    // O ciclo de atividades roda a cada 30 s. A última janela aceita até 60 s de atraso,
    // sem recuperar horários antigos nem disparar todos os avisos perdidos após reinício.
    phase = 'durante';
    index = Math.floor(Math.min(now - record.inicio, end * 60000) / (during * 60000));
    if (index < 1) return null;
    at = record.inicio + index * during * 60000;
    if (now - at >= during * 60000) return null;
  }
  return { key: `${record.geracao ?? 0}:${record.inicio}:${phase}:${at}`, at, phase };
}
