/**
 * Catálogo dos campos editáveis, padrões e limites do painel.
 * Adicione preferências aqui com tipo e limites; padrões não substituem valores existentes no SQLite.
 * Consulte MANUTENCAO.md para localizar configurações e pontos de segurança.
 */
// Componente independente do armazenamento e do login do painel.
// O servidor deve fornecer autorização Discord, CSRF e persistência autenticada.
import { ADVENTURE_DEFAULTS } from './adventure-core.js';
import { UPGRADE_FIELDS } from './upgrade-panel.js';
import { validateRows } from './upgrade-settings.js';
import { commonStreamerRole } from './streamer-settings.js';
import { QUIZ_DIFFICULTIES } from './quiz-settings.js';
import { commandNames } from './command-files.js';
import { visibilityPath, isCommandEnabled } from './command-visibility.js';
import { PROMOTION_LIMIT } from './promotion-settings.js';

export class PanelSettingsError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (status, message) => {
  throw new PanelSettingsError(status, message);
};
const assert = (value, status, message) => {
  if (!value) fail(status, message);
};
const ADMIN = 8n,
  STAFF = 8n | 32n | 8192n | 1099511627776n;
const snowflake = (value) => typeof value === 'string' && /^\d{17,20}$/.test(value);
function bits(value) {
  try {
    const n = BigInt(value);
    return n >= 0n && n < 2n ** 64n ? n : 0n;
  } catch {
    return 0n;
  }
}
const get = (root, path) => path.split('.').reduce((value, key) => value?.[key], root);
function set(root, path, value) {
  const keys = path.split('.');
  let target = root;
  for (const key of keys.slice(0, -1)) target = target[key] ??= {};
  target[keys.at(-1)] = structuredClone(value);
}
// AJUSTES DO PAINEL: cada field define grupo, chave persistida, rótulo, tipo e padrão.
// Use number/field/channel para manter os limites e a validação em um só catálogo.
// O fallback vale apenas quando a chave ainda não existe; não redefine bancos antigos.
const definitions = [];
function field(group, path, label, type, fallback, extra = {}) {
  if (Array.isArray(fallback)) Object.freeze(fallback);
  if (extra.channelTypes) Object.freeze(extra.channelTypes);
  definitions.push(Object.freeze({ group, path, label, type, fallback, ...extra }));
}
const active = (group, path, fallback = true) =>
  field(
    group,
    path,
    path === 'atividades.ativo'
      ? 'Ativar os módulos de participação'
      : path === 'atividades.quiz.ativo'
        ? 'Publicar perguntas automaticamente'
        : `Ativar ${group}`,
    'boolean',
    fallback,
  );
const number = (group, path, label, fallback, min, max) =>
  field(group, path, label, 'integer', fallback, { min, max });
const channel = (group, path, label = 'Canal de publicação', types = [0], visibility = 'public') =>
  field(group, path, label, 'channel', '', { channelTypes: types, visibility });

export const PANEL_MODULES = Object.freeze(
  [
    { command: 'dados', label: '🎲 Dados do Destino', detail: 'Rolagens na central de comandos.' },
    {
      command: 'campeonato',
      label: '🏆 Campeonatos',
      channel: 'campeonatos',
      detail: 'Inscrições, confrontos e resultados confirmados.',
    },
    {
      command: 'equipes',
      label: '🔀 Sorteador de Equipes',
      detail: 'Sorteio e equilíbrio por habilidade declarada.',
    },
    {
      command: 'quiz',
      label: '🧩 Desafio do Bardo',
      channel: 'quiz',
      detail: 'Perguntas com prazo e pontuação mensal própria.',
    },
    {
      command: 'conquista',
      label: '📜 Livro de Conquistas',
      channel: 'conquistas',
      detail: 'Reconhecimentos honorários da comunidade.',
    },
    {
      command: 'mentor',
      label: '🤝 Mentores',
      channel: 'mentores',
      detail: 'Ofertas voluntárias e pedidos com aceite.',
    },
    {
      command: 'aniversario',
      label: '🎂 Aniversários',
      channel: 'aniversarios',
      detail: 'Homenagens para quem cadastrou dia e mês.',
    },
    {
      command: 'lembrar',
      label: '💬 Recados',
      detail: 'Lembretes pessoais entregues por mensagem direta.',
    },
    {
      command: 'destaque',
      label: '🌟 Destaques da Semana',
      channel: 'destaques',
      detail: 'Envios revisados e votação da comunidade.',
    },
    {
      command: 'grupo',
      label: '⚔️ Formar Grupo',
      channel: 'grupos',
      detail: 'Partidas com vagas e lista de espera.',
    },
    {
      command: 'agenda',
      label: '📅 Agenda da Taverna',
      channel: 'agenda',
      detail: 'Atividades, confirmações e lembretes.',
    },
    {
      command: 'atendimento',
      label: '🛎️ Chamar a Guarda',
      channel: 'atendimento',
      detail: 'Painel público; conversas em canais privados.',
    },
    {
      command: 'perfil',
      label: '🎮 Perfil do Aventureiro',
      detail: 'Jogos, horários e compartilhamento opcional.',
    },
    {
      command: 'alerta',
      label: '🏷️ Alertas de Preço',
      detail: 'Avisos privados ao atingir o preço desejado.',
    },
    {
      command: 'playlist',
      label: '🎶 Playlists',
      channel: 'playlists',
      detail: 'Listas salvas e compartilhamento opcional.',
    },
    {
      command: 'votacao',
      label: '🗳️ Próxima Partida',
      channel: 'votacoes',
      detail: 'Votações com prazo e desempate.',
    },
    {
      command: 'aventura',
      label: '📜 Aventuras Esquecidas',
      channel: 'aventuras',
      detail: 'Indicações, votação e jogatina com jogos que a comunidade já possui.',
    },
    {
      command: 'diagnostico',
      label: '🛠️ Saúde do Taverneiro',
      fixed: true,
      detail: 'Diagnóstico da equipe; permanece disponível quando outras funções estão pausadas.',
    },
  ].map(Object.freeze),
);

active('Geral', 'atividades.ativo');
for (const module of PANEL_MODULES) {
  if (!module.fixed)
    active(module.label, 'atividades.funcoes.' + module.command, module.command !== 'aventura');
  if (module.channel) channel(module.label, 'atividades.canais.' + module.channel);
}
number(
  '📜 Aventuras Esquecidas',
  'atividades.aventura.indicacoesHoras',
  'Prazo de indicações (horas)',
  ADVENTURE_DEFAULTS.indicacoesHoras,
  1,
  336,
);
number(
  '📜 Aventuras Esquecidas',
  'atividades.aventura.votacaoHoras',
  'Prazo de votação (horas)',
  ADVENTURE_DEFAULTS.votacaoHoras,
  1,
  336,
);
number(
  '📜 Aventuras Esquecidas',
  'atividades.aventura.limitePorMembro',
  'Indicações por membro',
  ADVENTURE_DEFAULTS.limitePorMembro,
  1,
  5,
);
field(
  '📜 Aventuras Esquecidas',
  'atividades.aventura.cargosResponsaveis',
  'Cargos responsáveis (com poderes de moderação)',
  'roles',
  [],
);
active('🧩 Desafio do Bardo', 'atividades.quiz.ativo');
field(
  '🧩 Desafio do Bardo',
  'atividades.quiz.dificuldade',
  'Dificuldade das perguntas',
  'enum',
  'medio',
  { choices: Object.keys(QUIZ_DIFFICULTIES), choiceLabels: QUIZ_DIFFICULTIES },
);
field(
  '🧩 Desafio do Bardo',
  'atividades.quiz.rankingAutomatico',
  'Publicar ranking mensal junto ao XP',
  'boolean',
  true,
);
number(
  '🧩 Desafio do Bardo',
  'atividades.quiz.rankingIntervaloMinutos',
  'Atualizar ranking do quiz (minutos)',
  5,
  1,
  60,
);
number(
  '🧩 Desafio do Bardo',
  'atividades.quiz.intervaloMinutos',
  'Intervalo entre perguntas (minutos)',
  360,
  10,
  10080,
);
number(
  '🧩 Desafio do Bardo',
  'atividades.quiz.duracaoSegundos',
  'Tempo para responder (segundos)',
  120,
  30,
  600,
);
field(
  '🌟 Destaques da Semana',
  'atividades.destaquesAutomaticos',
  'Abrir votação semanal automaticamente',
  'boolean',
  true,
);
number(
  '🎂 Aniversários',
  'atividades.aniversarioHora',
  'Horário da homenagem em Brasília',
  10,
  0,
  23,
);
field(
  '🛎️ Chamar a Guarda',
  'atividades.cargosEquipe',
  'Cargos da equipe para novos atendimentos',
  'roles',
  [],
);

active('✨ XP e Ranking', 'xp.ativo');
channel('✨ XP e Ranking', 'canais.ranking', 'Canal do quadro de honra');
number('✨ XP e Ranking', 'xp.mensagemXP', 'XP por mensagem válida', 10, 1, 100);
number(
  '✨ XP e Ranking',
  'xp.intervaloMensagemSegundos',
  'Intervalo entre mensagens pontuadas (segundos)',
  60,
  60,
  3600,
);
number('✨ XP e Ranking', 'xp.limiteDiarioMensagem', 'Limite diário de XP de texto', 300, 1, 10000);
number('✨ XP e Ranking', 'xp.vozXP', 'XP por bloco de voz', 5, 1, 100);
number(
  '✨ XP e Ranking',
  'xp.intervaloVozMinutos',
  'Duração de cada bloco de voz (minutos)',
  5,
  1,
  60,
);
number('✨ XP e Ranking', 'xp.limiteDiarioVoz', 'Limite diário de XP de voz', 300, 1, 10000);
number('✨ XP e Ranking', 'xp.atualizarPainelMinutos', 'Intervalo do ranking (minutos)', 5, 5, 60);
field(
  '✨ XP e Ranking',
  'xp.cargosAutomaticos',
  'Preparar os títulos automaticamente',
  'boolean',
  true,
);
field(
  '✨ XP e Ranking',
  'xp.canaisTexto',
  'Salões de texto e fóruns que geram XP',
  'channels',
  [],
  { channelTypes: [0, 15], visibility: 'public' },
);

active('🏷️ Promoções Steam e Epic', 'promocoes.ativo');
channel('🏷️ Promoções Steam e Epic', 'canais.promocoes', 'Canal das promoções', [0, 5]);
field('🏷️ Promoções Steam e Epic', 'promocoes.steam', 'Consultar Steam', 'boolean', true);
field('🏷️ Promoções Steam e Epic', 'promocoes.epic', 'Consultar Epic Games', 'boolean', true);
number(
  '🏷️ Promoções Steam e Epic',
  'promocoes.intervaloMinutos',
  'Intervalo de consulta (minutos)',
  30,
  5,
  1440,
);
number('🏷️ Promoções Steam e Epic', 'promocoes.descontoMinimo', 'Desconto mínimo (%)', 20, 1, 100);
number(
  '🏷️ Promoções Steam e Epic',
  'promocoes.maximoPorRodada',
  'Avisos por consulta',
  PROMOTION_LIMIT,
  1,
  PROMOTION_LIMIT,
);
field(
  '🏷️ Promoções Steam e Epic',
  'promocoes.gratuitos',
  'Incluir jogos gratuitos das lojas ativadas',
  'boolean',
  true,
);

channel('🎶 Música', 'canais.musica', 'Canal de pedidos e informações');
channel('🎶 Música', 'canais.vozMusica', 'Sala de voz da Mesa do Bardo', [2]);
number('🎶 Música', 'musica.volume', 'Volume inicial (%)', 40, 1, 100);
number('🎶 Música', 'musica.limiteFila', 'Limite da fila de músicas', 50, 1, 50);
number('🎶 Música', 'musica.maximoMinutos', 'Duração máxima de uma faixa (minutos)', 120, 1, 120);
number('🎶 Música', 'musica.sairAposMinutos', 'Sair da voz após inatividade (minutos)', 2, 1, 30);

active('👋 Boas-vindas', 'boasVindas.ativo');
channel('👋 Boas-vindas', 'canais.boasVindas', 'Canal de boas-vindas', [0, 5]);
active('🚪 Despedidas', 'despedidas.ativo');
channel('🚪 Despedidas', 'canais.despedidas', 'Canal de despedidas', [0, 5]);
active('🧾 Auditoria', 'auditoria.ativo');
field('🧾 Auditoria', 'auditoria.modo', 'Canais acompanhados', 'enum', 'todos', {
  choices: ['todos', 'selecionados'],
});
field('🧾 Auditoria', 'auditoria.canais', 'Canais com auditoria', 'channels', [], {
  channelTypes: [0, 5, 15],
  visibility: 'any',
  capability: 'sourceView',
});
field('🧾 Auditoria', 'auditoria.categorias', 'Categorias com auditoria', 'channels', [], {
  channelTypes: [4],
  visibility: 'any',
  capability: 'sourceView',
});
field(
  '🧾 Auditoria',
  'auditoria.eventosServidor',
  'Registrar eventos de membros, cargos e servidor',
  'boolean',
  true,
);
channel('🧾 Auditoria', 'canais.auditoria', 'Canal privado de auditoria', [0], 'private');
field(
  '🧾 Auditoria',
  'auditoria.conteudoMensagens',
  'Registrar conteúdo de mensagens excluídas e editadas',
  'boolean',
  true,
);
field(
  '🧾 Auditoria',
  'auditoria.preservarAnexos',
  'Preservar fotos e vídeos antes da exclusão (até 8 MiB por arquivo)',
  'boolean',
  true,
);
field(
  '🧾 Auditoria',
  'auditoria.solicitarConteudo',
  'Habilitei Message Content Intent no Portal do Discord (reiniciar)',
  'boolean',
  false,
);
number(
  '🧾 Auditoria',
  'auditoria.retencaoHoras',
  'Retenção das cópias temporárias no SQLite (horas)',
  24,
  1,
  168,
);
active('🛡️ Proteção', 'protecao.ativo', false);
number('🛡️ Proteção', 'protecao.limite', 'Mensagens na janela de observação', 8, 5, 30);
number('🛡️ Proteção', 'protecao.janelaSegundos', 'Janela de observação (segundos)', 10, 5, 60);
field(
  '🛡️ Proteção',
  'protecao.silenciar',
  'Aplicar um minuto de tempo de espera',
  'boolean',
  false,
);

active('🍻 Mesas temporárias', 'mesas.ativo', false);
number(
  '🍻 Mesas temporárias',
  'mesas.apagarAposSegundos',
  'Apagar após ficar vazia (segundos)',
  120,
  0,
  86400,
);
number('🍻 Mesas temporárias', 'mesas.limiteSalas', 'Máximo de mesas simultâneas', 10, 1, 50);
number('🍻 Mesas temporárias', 'mesas.limitePorMembro', 'Máximo de mesas por membro', 1, 1, 5);
number('🍻 Mesas temporárias', 'mesas.vagasPadrao', 'Vagas iniciais (0 = sem limite)', 0, 0, 99);
field(
  '🍻 Mesas temporárias',
  'mesas.categoriaId',
  'Categoria das mesas temporárias',
  'channel',
  '',
  { channelTypes: [4], visibility: 'public', capability: 'manageVoice' },
);
field('🍻 Mesas temporárias', 'mesas.entradaId', 'Sala de entrada Criar mesa', 'channel', '', {
  channelTypes: [2],
  visibility: 'public',
  capability: 'moveVoice',
});

active('📡 Streamers', 'streamers.ativo');
channel('📡 Streamers', 'streamers.canalId', 'Canal público das lives');
field(
  '📡 Streamers',
  'streamers.categoriaAprovacoesId',
  'Categoria do canal privado de solicitações',
  'channel',
  '',
  { channelTypes: [4], visibility: 'any', capability: 'manageApprovals' },
);
number(
  '📡 Streamers',
  'streamers.intervaloSegundos',
  'Consultar Twitch, Kick e lives ativas (segundos)',
  120,
  60,
  3600,
);
number(
  '📡 Streamers',
  'streamers.youtubeIntervaloMinutos',
  'Intervalo mínimo de busca por canal no YouTube (minutos)',
  30,
  5,
  1440,
);
number(
  '📡 Streamers',
  'streamers.youtubePesquisasDiarias',
  'Limite diário de buscas por lives no YouTube',
  80,
  1,
  100,
);
number(
  '📡 Streamers',
  'streamers.expirarEstadoMinutos',
  'Retirar estado ao vivo sem confirmação por (minutos)',
  15,
  5,
  120,
);
field(
  '📡 Streamers',
  'streamers.mencionarPrimeiroCard',
  'Mencionar cargo de avisos na primeira publicação do card',
  'boolean',
  false,
);
for (const [key, label] of [
  ['cargoPermanenteId', 'Cargo permanente dos criadores aprovados'],
  ['cargoAoVivoId', 'Cargo temporário enquanto estiver ao vivo'],
  ['cargoAvisosId', 'Cargo voluntário dos avisos de lives'],
])
  field('📡 Streamers', 'streamers.' + key, label, 'role', '');
for (const name of commandNames)
  field('Comandos e funções', visibilityPath(name), `Ativar /${name}`, 'boolean', true);

definitions.push(...UPGRADE_FIELDS.map(Object.freeze));
export const PANEL_FIELDS = Object.freeze(definitions);
const byPath = new Map(PANEL_FIELDS.map((def) => [def.path, def]));

export function panelSettingsSnapshot(config, revision = 0) {
  return {
    revisao: revision,
    campos: PANEL_FIELDS.map((def) => ({ ...def, fallback: structuredClone(def.fallback) })),
    funcoes: PANEL_MODULES.map((module) => ({ ...module })),
    valores: Object.fromEntries(
      PANEL_FIELDS.map((def) => [def.path, structuredClone(get(config, def.path) ?? def.fallback)]),
    ),
  };
}

// Pode ser usado pelo despachante de comandos e pelos agendamentos.
export function activityFunctionEnabled(config, name) {
  if (!isCommandEnabled(config, name)) return false;
  if (['taverna', 'diagnostico'].includes(name)) return true;
  const module = PANEL_MODULES.find((m) => m.command === name);
  return (
    !!module &&
    config.atividades?.ativo !== false &&
    (config.atividades?.funcoes?.[name] ?? name !== 'aventura') !== false
  );
}

// SEGURANÇA: apenas chaves do catálogo podem ser alteradas. Não aceite caminhos livres.
export function validateSettingsPatch(current, values, { channels = [], roles = [] } = {}) {
  assert(
    values && typeof values === 'object' && !Array.isArray(values),
    400,
    'Preenchimento inválido.',
  );
  assert(
    Object.keys(values).length > 0 && Object.keys(values).length <= PANEL_FIELDS.length,
    400,
    'Escolha pelo menos uma configuração.',
  );
  const next = structuredClone(current),
    channelMap = new Map(channels.map((c) => [c.id, c])),
    roleMap = new Map(roles.map((r) => [r.id, r]));
  for (const [path, value] of Object.entries(values)) {
    const def = byPath.get(path);
    assert(def, 400, 'Esta configuração não pode ser alterada por este formulário.');
    if (def.type === 'boolean')
      assert(typeof value === 'boolean', 400, `${def.label}: escolha ativado ou desativado.`);
    else if (def.type === 'integer')
      assert(
        Number.isSafeInteger(value) && value >= def.min && value <= def.max,
        400,
        `${def.label}: use um número de ${def.min} a ${def.max}.`,
      );
    else if (def.type === 'enum')
      assert(def.choices.includes(value), 400, `${def.label}: escolha uma opção válida.`);
    else if (def.type === 'rows') {
      try {
        validateRows(path, value);
      } catch (error) {
        fail(400, error.message);
      }
    } else if (def.type === 'options')
      assert(
        Array.isArray(value) &&
          value.every((v) => def.choices.includes(v)) &&
          new Set(value).size === value.length,
        400,
        'Escolha categorias válidas.',
      );
    else if (def.type === 'channel' || def.type === 'role')
      assert(value === '' || snowflake(value), 400, `${def.label}: escolha um canal válido.`);
    else
      assert(
        Array.isArray(value) &&
          value.length <= (def.type === 'roles' ? 10 : 50) &&
          value.every(snowflake) &&
          new Set(value).size === value.length,
        400,
        `${def.label}: confira a seleção.`,
      );
    set(next, path, def.type === 'rows' ? validateRows(path, value) : value);
  }
  for (const [path, value] of Object.entries(values)) {
    const def = byPath.get(path);
    if (
      ['manageVoice', 'moveVoice'].includes(def.capability) &&
      !(next.mesas?.ativo && isCommandEnabled(next, 'mesa')) &&
      get(current, path) === value
    )
      continue;
    if (def.type === 'channel' || def.type === 'channels') {
      for (const id of def.type === 'channel' ? (value ? [value] : []) : value) {
        const ch = channelMap.get(id);
        assert(
          ch &&
            ch.guildId === current.guildId &&
            ch.adminCanView === true &&
            def.channelTypes.includes(ch.type),
          400,
          `${def.label}: escolha um canal acessível desta comunidade.`,
        );
        assert(
          def.visibility === 'any' || ch.public === (def.visibility === 'public'),
          400,
          `${def.label}: o canal precisa ser ${def.visibility === 'private' ? 'privado' : 'público'}.`,
        );
        const usable =
          def.capability === 'manageApprovals'
            ? ch.botCanManageApprovals === true
            : def.capability === 'sourceView'
              ? ch.botCanView === true
              : def.capability === 'publish'
                ? ch.botCanPublish === true
              : def.capability && !(next.mesas?.ativo && isCommandEnabled(next, 'mesa'))
                ? true
                : def.capability === 'manageVoice'
                  ? ch.botCanManageVoice === true && ch.publicVoice === true
                  : def.capability === 'moveVoice'
                    ? ch.botCanMoveVoice === true && ch.publicVoice === true
                    : def.type === 'channels'
                      ? ch.botCanView === true
                      : ch.type === 2
                        ? ch.botCanUseVoice === true
                        : ch.botCanPublish === true;
        assert(usable, 400, `${def.label}: confira o acesso do Taverneiro no canal.`);
        if (path === 'xp.canaisTexto')
          assert(
            ![next.canais?.comandos, next.canais?.auditoria].includes(id),
            400,
            'Comandos e auditoria não podem gerar XP.',
          );
      }
    } else if (def.type === 'role' && value) {
      const role = roleMap.get(value);
      assert(
        role &&
          role.guildId === current.guildId &&
          commonStreamerRole(role, current.guildId) &&
          role.botCanManage === true,
        400,
        `${def.label}: escolha um cargo comum, acessível ao Taverneiro e abaixo dele.`,
      );
    } else if (def.type === 'roles')
      for (const id of value) {
        const role = roleMap.get(id);
        assert(
          role &&
            role.guildId === current.guildId &&
            id !== current.guildId &&
            role.managed === false &&
            (bits(role.permissions) & STAFF) !== 0n,
          400,
          'Selecione um cargo real da equipe, com permissão de moderação.',
        );
      }
  }
  if (
    Object.keys(values).some(
      (path) => path.startsWith('mesas.') || path === 'comandos.visibilidade.mesa',
    ) &&
    next.mesas?.ativo &&
    isCommandEnabled(next, 'mesa')
  ) {
    assert(
      next.mesas.categoriaId &&
        next.mesas.entradaId &&
        next.mesas.categoriaId !== next.mesas.entradaId,
      400,
      'Escolha a categoria e a sala de entrada das mesas antes de ativar, ou use /mesa preparar.',
    );
    for (const [id, type, capability] of [
      [next.mesas.categoriaId, 4, 'botCanManageVoice'],
      [next.mesas.entradaId, 2, 'botCanMoveVoice'],
    ]) {
      const ch = channelMap.get(id);
      assert(
        ch &&
          ch.guildId === current.guildId &&
          ch.type === type &&
          ch.adminCanView === true &&
          ch.publicVoice === true &&
          ch[capability] === true,
        400,
        'Mesas temporárias: confira os destinos e as permissões do Taverneiro antes de ativar.',
      );
    }
  }
  const selectedRoles = ['cargoPermanenteId', 'cargoAoVivoId', 'cargoAvisosId']
    .map((key) => next.streamers?.[key])
    .filter(Boolean);
  assert(
    new Set(selectedRoles).size === selectedRoles.length,
    400,
    'Escolha cargos diferentes para criadores, ao vivo e avisos.',
  );
  return next;
}

// Contrato de integração com o servidor HTTP autenticado. Não cria uma rota pública.
export function createPanelSettingsController({
  readConfig,
  saveConfig,
  authorize,
  verifyMutation,
  resolveChoices,
  isBotRunning,
}) {
  for (const fn of [
    readConfig,
    saveConfig,
    authorize,
    verifyMutation,
    resolveChoices,
    isBotRunning,
  ])
    assert(
      typeof fn === 'function',
      500,
      'O painel de funções requer autenticação e armazenamento configurados.',
    );
  return async (request) => {
    try {
      const actor = await authorize(request); // O servidor consulta o Discord; nunca vem do corpo enviado pelo navegador.
      assert(
        actor && snowflake(actor.id),
        401,
        'Entre pelo Discord para acessar as configurações.',
      );
      const stored = await readConfig();
      assert(
        actor.guildId === stored.data.guildId && (bits(actor.permissions) & ADMIN) === ADMIN,
        403,
        'Somente administradores desta comunidade podem acessar o painel.',
      );
      if (request.method === 'GET') {
        const choices = await resolveChoices(actor);
        const channels = (choices.channels ?? [])
          .filter((ch) => ch.guildId === stored.data.guildId && ch.adminCanView === true)
          .map((ch) => ({
            id: ch.id,
            name: String(ch.name ?? ''),
            type: ch.type,
            public: ch.public,
            botCanView: ch.botCanView,
            botCanUseVoice: ch.botCanUseVoice,
            botCanPublish: ch.botCanPublish,
            publicVoice: ch.publicVoice,
            botCanManageVoice: ch.botCanManageVoice,
            botCanMoveVoice: ch.botCanMoveVoice,
            botCanManageApprovals: ch.botCanManageApprovals,
          }));
        const roles = (choices.roles ?? [])
          .filter(
            (role) =>
              role.guildId === stored.data.guildId &&
              role.id !== stored.data.guildId &&
              role.managed === false &&
              (bits(role.permissions) & STAFF) !== 0n,
          )
          .map((role) => ({ id: role.id, name: String(role.name ?? '') }));
        return {
          status: 200,
          body: {
            ...panelSettingsSnapshot(stored.data, stored.revision),
            executando: !!(await isBotRunning()),
            canais: channels,
            cargos: roles,
          },
        };
      }
      assert(request.method === 'POST', 405, 'Método não permitido.');
      assert(
        await verifyMutation(request, actor),
        403,
        'A sessão do formulário expirou. Reabra o painel.',
      );
      assert(
        !(await isBotRunning()),
        409,
        'Pare o bot pelo painel antes de salvar as configurações.',
      );
      const payload = request.body;
      assert(
        payload && Object.keys(payload).every((key) => ['revisao', 'valores'].includes(key)),
        400,
        'Preenchimento inválido.',
      );
      assert(
        Number.isSafeInteger(payload.revisao) && payload.revisao === stored.revision,
        409,
        'Outra alteração foi salva. Recarregue antes de continuar.',
      );
      const choices = await resolveChoices(actor),
        next = validateSettingsPatch(stored.data, payload.valores, choices);
      // saveConfig deve comparar a revisão dentro da transação SQLite.
      const revision = await saveConfig(next, stored.revision, actor);
      return {
        status: 200,
        body: {
          revisao: revision,
          mensagem: 'Configurações salvas. Inicie o bot para aplicá-las.',
        },
      };
    } catch (error) {
      if (error instanceof PanelSettingsError)
        return { status: error.status, body: { mensagem: error.message } };
      return {
        status: 500,
        body: {
          mensagem: 'Não foi possível concluir. Confira o diagnóstico do painel e tente novamente.',
        },
      };
    }
  };
}
