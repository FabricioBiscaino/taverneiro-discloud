/**
 * Expurgo de históricos concluídos após dez dias. Não remove cadastros/progresso/credenciais.
 * Execute entre tarefas: preserva referências em uso, verifica revisões e grava tudo em transação.
 */
export const HISTORY_RETENTION_MS = 10 * 86400000;
const terminal = new Set([
  'concluido',
  'concluida',
  'cancelado',
  'cancelada',
  'encerrado',
  'encerrada',
  'recusado',
  'revogado',
  'removido',
  'expirado',
]);
const time = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : typeof value === 'string' && Number.isFinite(Date.parse(value))
      ? Date.parse(value)
      : 0;
const maxTime = (row, keys) => Math.max(0, ...keys.map((key) => time(row?.[key])));
const own = (obj, key) => Object.hasOwn(obj ?? {}, key);

function historical(row, keys, now) {
  // Registros legados sem data de encerramento recebem dez dias de carência, uma única vez.
  const end = maxTime(row, keys);
  if (!end) row.retencaoEncerradoEm ??= now;
  return (end || row.retencaoEncerradoEm) < now - HISTORY_RETENTION_MS;
}
function cleanMap(map, remove, counts, label) {
  for (const [key, row] of Object.entries(map ?? {}))
    if (remove(row, key)) {
      delete map[key];
      counts[label] = (counts[label] ?? 0) + 1;
    }
}
export function retentionPlan(input, now = Date.now()) {
  const result = structuredClone(input),
    counts = {},
    a = result.atividades ?? {},
    cutoff = now - HISTORY_RETENTION_MS;
  const roomReferences = new Set(
    Object.values(result.mesas?.salas ?? {})
      .map((room) => room.origem?.codigo)
      .filter(Boolean),
  );
  const legacyQuiz = new Set();
  for (const r of Object.values(a.registros ?? {}))
    if (r.tipo === 'quiz' && r.mensagem && !a.quizCartoes?.[r.canal]?.mensagem) {
      const previous = [...legacyQuiz].find((id) => a.registros[id]?.canal === r.canal);
      if (!previous || Number(r.criado) > Number(a.registros[previous].criado)) {
        if (previous) legacyQuiz.delete(previous);
        legacyQuiz.add(r.id);
      }
    }
  cleanMap(
    a.registros,
    (r, id) => {
      if (
        ![
          'grupo',
          'agenda',
          'campeonato',
          'quiz',
          'votacao',
          'aventura',
          'destaques',
          'atendimento',
          'playlist',
        ].includes(r.tipo) ||
        !terminal.has(r.status) ||
        r.sujo ||
        r.exclusaoPendente ||
        roomReferences.has(id) ||
        !!r.sala ||
        legacyQuiz.has(id)
      )
        return false;
      if (r.tipo === 'playlist' && own(a.playlists, r.playlistId)) return false;
      return historical(r, ['encerradoEm', 'encerrado', 'excluidoEm'], now);
    },
    counts,
    'atividades',
  );
  const clipReferences = new Set(
    Object.values(a.registros ?? {})
      .filter((r) => r.tipo === 'destaques')
      .flatMap((r) => r.opcoes?.map((o) => o.id) ?? []),
  );
  cleanMap(
    a.clipes,
    (clip, id) =>
      !clipReferences.has(id) &&
      !['pendente', 'aprovado'].includes(clip.status) &&
      (terminal.has(clip.status) || clip.status === 'em_votacao') &&
      historical(clip, ['revisado', 'concluido', 'encerradoEm'], now),
    counts,
    'destaques',
  );
  cleanMap(
    a.pedidosMentoria,
    (r) => terminal.has(r.status) && historical(r, ['concluido', 'atualizado', 'revisado'], now),
    counts,
    'pedidosMentoria',
  );
  cleanMap(
    a.lembretes,
    (r) =>
      ['enviado', 'falhou', 'cancelado'].includes(r.estado) &&
      historical(r, ['concluido', 'canceladoEm'], now),
    counts,
    'lembretes',
  );
  cleanMap(
    a.alertas,
    (r) => r.ativo === false && historical(r, ['encerradoEm', 'verificado'], now),
    counts,
    'alertas',
  );
  cleanMap(
    a.entregas,
    (r, key) => {
      const [kind, id] = key.split(':');
      const active =
        (kind === 'agenda' && own(a.registros, id) && a.registros[id].status === 'aberto') ||
        (kind === 'preco' && a.alertas?.[id]?.ativo) ||
        (kind === 'lembrete' && a.lembretes?.[id]?.estado === 'pendente') ||
        (['mentoria-pedido', 'mentoria-status'].includes(kind) &&
          ['pendente', 'aceito'].includes(a.pedidosMentoria?.[id]?.status)) ||
        (kind === 'revisao' && ['pendente', 'aprovado'].includes(a.clipes?.[id]?.status));
      if (active) return false;
      if (
        !['enviado', 'falhou'].includes(r.estado) &&
        !(
          ['pendente', 'enviando'].includes(r.estado) &&
          [
            'agenda',
            'preco',
            'lembrete',
            'mentoria-pedido',
            'mentoria-status',
            'revisao',
            'aniversario',
          ].includes(kind)
        )
      )
        return false;
      return historical(r, ['enviado', 'criado'], now);
    },
    counts,
    'entregas',
  );
  for (const month of Object.keys(a.quizPontos ?? {})) {
    const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
    // Preserva o acumulado de toda a temporada atual e temporadas encerradas há menos de dez dias.
    if (match && Date.UTC(+match[1], +match[2], 1, 3) < cutoff) {
      delete a.quizPontos[month];
      counts.temporadas = (counts.temporadas ?? 0) + 1;
    }
  }
  if (Array.isArray(a.ultimasFalhas))
    a.ultimasFalhas = a.ultimasFalhas.filter((r) => !time(r.data) || time(r.data) >= cutoff);
  const u = a.melhorias;
  if (u) {
    cleanMap(u.entregas, (j) => j.expires < cutoff, counts, 'notificacoesParticipacao');
    cleanMap(u.acoes, (key) => !u.entregas?.[key], counts, 'botoesParticipacao');
    cleanMap(u.formularios, (j) => j.expires < cutoff, counts, 'formulariosParticipacao');
    cleanMap(u.avaliacoes, (r) => r.data < cutoff, counts, 'avaliacoes');
    cleanMap(u.series, (r) => !r.ativo && r.encerradoEm < cutoff, counts, 'seriesEncerradas');
  }
  const state = result.estado;
  if (state) {
    if (Array.isArray(state.casos)) {
      state.ultimoCaso = Math.max(
        state.ultimoCaso ?? 0,
        ...state.casos.map((c) => Number(c.numero) || 0),
      );
      const previous = state.casos.length;
      state.casos = state.casos.filter((r) => !time(r.data) || time(r.data) >= cutoff);
      counts.casos = previous - state.casos.length;
    }
    cleanMap(
      state.ofertasEnviadas,
      (date) => time(date) > 0 && time(date) < cutoff,
      counts,
      'ofertas',
    );
  }
  const streamers = result.streamers;
  if (streamers) {
    cleanMap(
      streamers.contas,
      (r) => terminal.has(r.status) && historical(r, ['revisadoEm', 'retiradoEm'], now),
      counts,
      'cadastrosStreamersEncerrados',
    );
    if (Array.isArray(streamers.falhas))
      streamers.falhas = streamers.falhas.filter((r) => !time(r.data) || time(r.data) >= cutoff);
  }
  return { data: result, counts };
}

function syncObject(target, source) {
  for (const key of Object.keys(target)) if (!own(source, key)) delete target[key];
  for (const [key, value] of Object.entries(source)) {
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      target[key] &&
      typeof target[key] === 'object' &&
      !Array.isArray(target[key])
    )
      syncObject(target[key], value);
    else if (JSON.stringify(target[key]) !== JSON.stringify(value))
      target[key] = structuredClone(value);
  }
}
export function runDataRetention(
  database,
  stores,
  { now = Date.now(), guildId, idle = true, incremental = true } = {},
) {
  if (!idle || database.backupJob) return { adiado: true };
  const allowed = new Set(['atividades', 'estado', 'streamers']);
  const live = stores.filter((store) => allowed.has(store.name));
  const referenceStores = stores.filter((store) => store.name === 'mesas');
  const input = Object.fromEntries(
    [...live, ...referenceStores].map((store) => [store.name, store.data]),
  );
  const plan = retentionPlan(input, now),
    changed = live.filter(
      (store) => JSON.stringify(store.data) !== JSON.stringify(plan.data[store.name]),
    );
  const db = database.db,
    has = (name) =>
      !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
  const counters = { ...plan.counts };
  db.exec('BEGIN IMMEDIATE');
  try {
    // Painel e bot podem compartilhar o banco: uma revisão nova aborta a limpeza, sem sobrescrever dados.
    for (const store of [...live, ...referenceStores])
      if (
        db.prepare('SELECT revision FROM stores WHERE name=?').get(store.name)?.revision !==
        store.revision
      )
        throw new Error('A limpeza foi adiada porque os dados mudaram em outro processo.');
    for (const store of changed) {
      const result = db
        .prepare(
          'UPDATE stores SET value=?,revision=revision+1,updated=? WHERE name=? AND revision=?',
        )
        .run(JSON.stringify(plan.data[store.name]), now, store.name, store.revision);
      if (result.changes !== 1) throw new Error('A revisão dos dados mudou durante a limpeza.');
    }
    if (guildId && has('highlight_media') && input.atividades) {
      counters.anexosDestaques = Number(
        db
          .prepare(
            `DELETE FROM highlight_media WHERE guild=? AND NOT EXISTS
        (SELECT 1 FROM stores,json_each(stores.value,'$.clipes') c WHERE stores.name='atividades' AND c.key=highlight_media.clip)`,
          )
          .run(guildId).changes,
      );
    }
    if (has('audit_message_cache'))
      counters.cacheAuditoria = Number(
        db
          .prepare(
            "DELETE FROM audit_message_cache WHERE expires<=? OR json_extract(snapshot,'$.observed')<?",
          )
          .run(now, now - HISTORY_RETENTION_MS).changes,
      );
    if (has('audit_message_media'))
      counters.anexosOrfaosAuditoria = Number(
        db
          .prepare(
            `DELETE FROM audit_message_media WHERE NOT EXISTS (SELECT 1 FROM audit_message_cache c WHERE c.guild=audit_message_media.guild AND c.message=audit_message_media.message)`,
          )
          .run().changes,
      );
    if (guildId && has('activity_publications') && input.atividades)
      counters.vinculosOrfaos = Number(
        db
          .prepare(
            `DELETE FROM activity_publications WHERE guild=? AND NOT EXISTS
      (SELECT 1 FROM stores,json_each(stores.value,'$.registros') r WHERE stores.name='atividades' AND r.key=activity_publications.board)`,
          )
          .run(guildId).changes,
      );
    db.prepare(
      "INSERT INTO metadata(name,value) VALUES('ultima_limpeza',?) ON CONFLICT(name) DO UPDATE SET value=excluded.value",
    ).run(JSON.stringify({ data: now, dias: 10, removidos: counters }));
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  for (const store of changed) {
    syncObject(store.data, plan.data[store.name]);
    store.revision++;
  }
  // Só recupera pequenas parcelas de páginas em execução; conversão/VACUUM completo é antes do login.
  if (incremental && database.kind !== 'mysql' && Object.values(db.prepare('PRAGMA auto_vacuum').get())[0] === 2) {
    try {
      db.exec('PRAGMA incremental_vacuum(256); PRAGMA wal_checkpoint(PASSIVE);');
    } catch {
      /* Ocupado por outro leitor: tentar no próximo ciclo. */
    }
  }
  return { adiado: false, dias: 10, removidos: counters };
}

export function prepareRetentionStorage(database) {
  if (database.kind === 'mysql') return true;
  // Mudança de formato somente antes de iniciar serviços/voz. Falha deixa a limpeza lógica disponível.
  try {
    if (Object.values(database.db.prepare('PRAGMA auto_vacuum').get())[0] !== 2)
      database.db.exec('PRAGMA auto_vacuum=INCREMENTAL; VACUUM;');
    database.db.exec('PRAGMA wal_checkpoint(PASSIVE);');
    return true;
  } catch {
    return false;
  }
}
