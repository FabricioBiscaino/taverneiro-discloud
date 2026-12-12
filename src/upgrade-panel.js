/** Catálogo adicional do painel. Nenhum campo permite alterar credenciais ou permissões administrativas. */
import { UPGRADE_DEFAULTS, QUIZ_CATEGORIES } from './upgrade-settings.js';
const f = (group, path, label, type, fallback, extra = {}) => ({
  group,
  path: 'melhorias.' + path,
  label,
  type,
  fallback,
  ...extra,
});
const n = (group, path, label, value, min, max) =>
  f(group, path, label, 'integer', value, { min, max });
const ch = (group, path, label, channelTypes = [0, 5], visibility = 'public') =>
  f(group, path, label, 'channel', '', {
    channelTypes,
    visibility,
    ...(channelTypes.includes(4) ? { capability: 'sourceView' } : {}),
  });
export const UPGRADE_FIELDS = [
  f(
    '✨ XP e Ranking',
    'xp.metas',
    'Mostrar metas e progresso até o próximo título',
    'boolean',
    true,
  ),
  f('🎶 Música', 'musica.votacaoPular', 'Exigir votação dos ouvintes para pular', 'boolean', true),
  n('🎶 Música', 'musica.percentual', 'Porcentagem de ouvintes para aprovar', 50, 1, 100),
  n('🎶 Música', 'musica.minimo', 'Mínimo de votos (limitado aos ouvintes presentes)', 2, 1, 20),
  n('🎶 Música', 'musica.expiraSegundos', 'Prazo da votação em segundos', 60, 10, 600),
  f(
    '🧩 Desafio do Bardo',
    'quiz.explicacoes',
    'Mostrar explicação ao encerrar a pergunta',
    'boolean',
    true,
  ),
  f(
    '🧩 Desafio do Bardo',
    'quiz.estatisticas',
    'Registrar estatísticas pessoais do quiz',
    'boolean',
    true,
  ),
  f(
    '🛎️ Chamar a Guarda',
    'atendimento.formularios',
    'Abrir atendimento com categoria e formulário privado',
    'boolean',
    true,
  ),
  f(
    '🛎️ Chamar a Guarda',
    'atendimento.categorias',
    'Categorias e perguntas dos atendimentos',
    'rows',
    UPGRADE_DEFAULTS.atendimento.categorias,
  ),
  f('⚔️ Formar Grupo', 'grupos.salas', 'Criar sala reservada aos confirmados', 'boolean', true),
  n('⚔️ Formar Grupo', 'grupos.salaAntecedenciaMinutos', 'Criar a sala de voz antes do início (minutos; zero = no início)', 30, 0, 1440),
  f('⚔️ Formar Grupo', 'grupos.salaEsperaAutomatica', 'Criar sala temporária para a fila de cada grupo', 'boolean', true),
  f('⚔️ Formar Grupo', 'grupos.confirmarParticipacao', 'Confirmar participação por mensagem privada antes do início', 'boolean', true),
  ch('⚔️ Formar Grupo', 'grupos.categoriaId', 'Categoria das salas de grupo', [4], 'any'),
  ch(
    '⚔️ Formar Grupo',
    'grupos.canalEquipeId',
    'Notificações privadas para a equipe',
    [0],
    'private',
  ),
  f('⚔️ Formar Grupo', 'grupos.canaisDivulgacao', 'Canais para divulgar e mencionar os grupos', 'channels', [], {
    channelTypes: [0], visibility: 'public', capability: 'publish',
  }),
  n('⚔️ Formar Grupo', 'grupos.divulgarAntecedenciaMinutos', 'Iniciar os avisos antes da partida (minutos)', 120, 5, 1440),
  n('⚔️ Formar Grupo', 'grupos.divulgarAntesIntervaloMinutos', 'Intervalo dos avisos antes da partida (minutos)', 60, 5, 1440),
  n('⚔️ Formar Grupo', 'grupos.divulgarDuranteIntervaloMinutos', 'Intervalo dos avisos durante a partida (minutos)', 30, 5, 1440),
  n('⚔️ Formar Grupo', 'grupos.divulgarAteMinutos', 'Encerrar os avisos após o início (minutos; zero = sem avisos durante)', 60, 0, 1440),
  n(
    '⚔️ Formar Grupo',
    'grupos.antesSegundos',
    'Prazo de reserva antes da partida (segundos)',
    3600,
    60,
    86400,
  ),
  n(
    '⚔️ Formar Grupo',
    'grupos.reconfirmarSegundos',
    'Reconfirmar após reagendamento (segundos)',
    3600,
    60,
    86400,
  ),
  f('⚔️ Formar Grupo', 'grupos.mencao', 'Menção ao divulgar vaga', 'enum', 'nenhuma', {
    choices: ['nenhuma', 'cargo', 'here', 'everyone'],
    choiceLabels: {
      nenhuma: 'Sem menção',
      cargo: 'Cargo escolhido',
      here: '@here',
      everyone: '@everyone',
    },
  }),
  f('⚔️ Formar Grupo', 'grupos.cargoVagas', 'Cargo comum para avisos de vagas', 'role', ''),
  n('🤝 Mentores', 'mentor.primeiroLembrete', 'Primeiro lembrete da sessão (minutos)', 60, 1, 1440),
  n('🤝 Mentores', 'mentor.segundoLembrete', 'Segundo lembrete da sessão (minutos)', 15, 1, 1440),
  f(
    '🧩 Desafio do Bardo',
    'quiz.categorias',
    'Categorias das perguntas; vazio = todas',
    'options',
    [],
    { choices: Object.keys(QUIZ_CATEGORIES), choiceLabels: QUIZ_CATEGORIES },
  ),
  n(
    '🏆 Campeonatos',
    'campeonatos.prazoHoras',
    'Prazo inicial de cada confronto (horas)',
    24,
    1,
    720,
  ),
  n(
    '🏆 Campeonatos',
    'campeonatos.lembreteMinutos',
    'Lembrete antes do prazo (minutos)',
    60,
    5,
    1440,
  ),
  n(
    '📅 Agenda da Taverna',
    'agenda.antecedenciaDias',
    'Publicar próxima edição com antecedência (dias)',
    7,
    1,
    30,
  ),
  n('✨ XP e Ranking', 'xp.bonusEvento', 'Bônus padrão de presença confirmada', 100, 1, 10000),
  n('✨ XP e Ranking', 'xp.maximoEvento', 'Máximo de XP por pessoa e evento', 300, 1, 10000),
  n('✨ XP e Ranking', 'xp.limiteDiario', 'Máximo diário de bônus por pessoa', 500, 1, 50000),
  f(
    '📜 Livro de Conquistas',
    'conquistas.modelos',
    'Conquistas personalizadas',
    'rows',
    UPGRADE_DEFAULTS.conquistas.modelos,
  ),
  f(
    '🍻 Mesas temporárias',
    'mesas.modelos',
    'Modelos de mesas por comando',
    'rows',
    UPGRADE_DEFAULTS.mesas.modelos,
  ),
  f(
    '🛎️ Chamar a Guarda',
    'atendimento.avaliacoes',
    'Oferecer avaliação privada ao encerrar',
    'boolean',
    true,
  ),
  n(
    '🏷️ Promoções Steam e Epic',
    'promocoes.intervaloAvisosMinutos',
    'Intervalo mínimo entre menções por categoria (minutos)',
    30,
    5,
    1440,
  ),
  ...Object.entries({
    steam_gratis: 'Steam: resgates gratuitos',
    steam_descontos: 'Steam: descontos',
    epic_gratis: 'Epic: resgates gratuitos',
    epic_descontos: 'Epic: descontos',
  }).map(([key, label]) =>
    f('🏷️ Promoções Steam e Epic', 'promocoes.' + key, 'Cargo voluntário — ' + label, 'role', ''),
  ),
  ...Object.entries({
    exclusoes: 'Exclusão de mensagens',
    edicoes: 'Edição de mensagens',
    anexos: 'Cópias de fotos e vídeos',
    cargos: 'Alterações de cargos',
    moderacao: 'Ações de moderação',
    servidor: 'Configurações e membros',
    integracoes: 'Bots, integrações e webhooks',
  }).map(([key, label]) => ({
    group: '🧾 Auditoria',
    path: 'auditoria.tipos.' + key,
    label: 'Registrar ' + label,
    type: 'boolean',
    fallback: true,
  })),
];
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export function rowsControl(def, value) {
  const achievement = def.path.includes('conquistas');
  const ticket = def.path.includes('atendimento');
  const fields = achievement
    ? ['id', 'nome', 'descricao', 'emoji', 'criterio']
    : ticket
      ? ['id', 'nome', 'perguntas']
      : ['id', 'nome', 'vagas'];
  const labels = {
    id: 'Identificador (letras minúsculas e sublinhado)',
    nome: 'Nome',
    descricao: 'Descrição',
    emoji: 'Símbolo',
    criterio: 'Critério',
    vagas: 'Vagas (0 sem limite)',
    perguntas: 'Perguntas: uma por linha (até 3)',
  };
  const template = (row) =>
    `<div class="custom-row">${fields
      .map(
        (key) =>
          `<label>${labels[key]}${
            key === 'perguntas'
              ? `<textarea data-row-field="perguntas" maxlength="140">${esc(row.perguntas ?? '')}</textarea>`
              : key === 'criterio'
                ? `<select data-row-field="criterio">${Object.entries({
                    manual: 'Manual — equipe confirma',
                    grupo: 'Confirmou vaga em grupo',
                    presenca: 'Confirmou presença na agenda',
                    quiz: 'Acertou quiz',
                    campeonato: 'Venceu campeonato',
                    mentor: 'Mentoria concluída',
                    destaque: 'Venceu destaque',
                    evento: 'Presença real confirmada pela equipe',
                  })
                    .map(
                      ([v, l]) =>
                        `<option value="${v}" ${row[key] === v ? 'selected' : ''}>${l}</option>`,
                    )
                    .join('')}</select>`
                : `<input data-row-field="${key}" type="${key === 'vagas' ? 'number' : 'text'}" value="${esc(row[key] ?? (key === 'vagas' ? 4 : ''))}" ${key === 'vagas' ? 'min="0" max="99"' : `maxlength="${key === 'descricao' ? 300 : key === 'emoji' ? 40 : key === 'id' ? 29 : 70}"`}>`
          }</label>`,
      )
      .join('')}<button type="button" data-remove-row class="secondary">Remover</button></div>`;
  return `<div class="field rows-control" data-row-limit="${ticket ? 10 : 30}"><h3>${esc(def.label)}</h3><p>${achievement ? 'Conquistas são honorárias. O critério automático exige um fato registrado pelo bot.' : ticket ? 'Até 10 categorias, com 1 a 3 perguntas de até 45 caracteres cada. Respostas são enviadas somente no atendimento privado.' : 'Use {membro} no nome para incluir o nome do criador. Selecione o identificador com /mesa criar modelo.'}</p><input type="hidden" data-key="${def.path}" data-type="rows" value="${esc(JSON.stringify(value ?? []))}"><div data-rows>${(value ?? []).map(template).join('')}</div><template>${template({ criterio: 'manual' })}</template><button type="button" data-add-row class="secondary">Adicionar ${achievement ? 'conquista' : ticket ? 'categoria' : 'modelo'}</button></div>`;
}
export const rowsScript = `document.querySelectorAll('.rows-control').forEach(box=>{const sync=()=>{box.querySelector('[data-key]').value=JSON.stringify([...box.querySelector('[data-rows]').children].map(row=>Object.fromEntries([...row.querySelectorAll('[data-row-field]')].map(el=>[el.dataset.rowField,el.type==='number'?Number(el.value):el.value]))));};box.addEventListener('input',sync);box.addEventListener('change',sync);box.addEventListener('click',e=>{if(e.target.matches('[data-remove-row]'))e.target.closest('.custom-row').remove();if(e.target.matches('[data-add-row]')&&box.querySelector('[data-rows]').children.length<Number(box.dataset.rowLimit||30))box.querySelector('[data-rows]').append(box.querySelector('template').content.cloneNode(true));sync();});});`;
