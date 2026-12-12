import { panelIcon, navIcon, groupIcon } from './panel-icons.js';
import { UPDATE_PROGRESS_PANE, UPDATE_PROGRESS_SCRIPT } from './update-progress.js';
import { YOUTUBE_CONTROLS, YOUTUBE_SCRIPT } from './youtube-panel-page.js';
import { UPDATE_NAV, UPDATE_PANE, UPDATE_SCRIPT } from './update-panel.js';
import {
  MANAGEMENT_PANES,
  MANAGEMENT_STYLE,
  MANAGEMENT_SCRIPT,
} from './panel-experience.js';
/**
 * HTML do painel e dos formulários de configuração.
 * Rótulos e aparência podem mudar; campos permitidos são definidos em panel-settings.js.
 * Consulte MANUTENCAO.md para localizar configurações e pontos de segurança.
 */
import { rowsControl, rowsScript } from './upgrade-panel.js';
import { streamerPanelControls, streamerPanelScript } from './streamer-panel-page.js';
import { commonStreamerRole } from './streamer-settings.js';
import { PANEL_STYLE, navigationScript } from './panel-ui.js';
import { PORTAL_STYLE } from './panel-design.js';
import { PANEL_FIELDS as SHARED_FIELDS, PANEL_MODULES } from './panel-settings.js';
import { BOT_VERSION } from './discord-http.js';
export const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const PANEL_FIELDS = Object.fromEntries(
  SHARED_FIELDS.filter((field) => ['boolean', 'integer'].includes(field.type)).map((field) => [
    field.path,
    [
      field.path.startsWith('comandos.visibilidade.')
        ? 'Comandos e funções'
        : field.path.startsWith('mesas.')
          ? 'Mesas temporárias'
          : field.path.startsWith('xp.')
            ? 'XP'
            : field.path.startsWith('promocoes.')
              ? 'Steam'
              : field.path.startsWith('musica.')
                ? 'Música'
                : field.path.startsWith('atividades.')
                  ? 'Participação'
                  : 'Comunidade',
      field.label,
      field.type === 'integer' ? 'number' : 'boolean',
      field.min,
      field.max,
    ],
  ]),
);
const defaults = Object.fromEntries(SHARED_FIELDS.map((field) => [field.path, field.fallback]));
const fieldValue = (config, key) => getPath(config, key) ?? defaults[key];
export const getPath = (object, path) =>
  path.split('.').reduce((value, key) => value?.[key], object);
export function setPath(object, path, value) {
  const parts = path.split('.');
  let at = object;
  for (const key of parts.slice(0, -1)) at = at[key] ??= {};
  at[parts.at(-1)] = value;
}
const style = PANEL_STYLE + MANAGEMENT_STYLE + PORTAL_STYLE;
function shell(body, nonce = '', script = '') {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Taverneiro · Painel</title><style>${style}</style></head><body>${body}${UPDATE_PROGRESS_PANE}<script nonce="${nonce}">${UPDATE_PROGRESS_SCRIPT}\n${script}</script></body></html>`;
}
function header(user = '') {
  if (user) return `<header class="portal-header"><div><span class="eyebrow">PAINEL ADMINISTRATIVO</span><span id="portal-location" class="portal-location">Visão geral</span><h1>Taverneiro</h1><p>Controle, participação e conexões da sua comunidade.</p></div><div class="account-menu"><span class="account-avatar" aria-hidden="true">${escapeHtml([...user][0]?.toUpperCase() ?? 'A')}</span><div class="account-name">${escapeHtml(user)}<span class="account-role">Administrador verificado</span></div><button type="button" class="secondary" id="logout">Sair</button></div></header>`;
  return `<header><img src="/logo.png" alt="Taverneiro"><div><div class="brand">TAVERNA DO NORTE</div><h1>O Balcão do Taverneiro</h1><span class="muted">Administração da sua comunidade.</span><div><small class="version">Taverneiro · Versão ${escapeHtml(BOT_VERSION)}</small></div></div></header>`;
}
export function loginPage(message = '', { nonce = '' } = {}) {
  return shell(
    `<main class="login">${header()}<section class="card"><h2>Entre com o Discord</h2><p>O painel é exclusivo para membros da Taverna do Norte que tenham a permissão <strong>Administrador</strong>.</p>${message ? `<p class="error">${escapeHtml(message)}</p>` : ''}<p><a class="button" href="/login">Entrar com Discord</a></p><p class="muted">Sua senha é informada somente no Discord. O Taverneiro verifica seu acesso ao servidor.</p></section></main>`,
    nonce,
  );
}
export function adminPage({
  config,
  settings,
  user,
  csrf,
  nonce,
  revision,
  channels = [],
  roles = [],
}) {
  const value = (key) => fieldValue(config, key);
  const inputRaw = (def) => {
    const { path, label, type } = def,
      v = value(path);
    const attr = `data-key="${path}"`;
    if (type === 'boolean')
      return `<label class="field check"><span>${escapeHtml(label)}</span><input ${attr} type="checkbox" ${v ? 'checked' : ''}></label>`;
    if (type === 'integer')
      return `<label class="field">${escapeHtml(label)}<input ${attr} type="number" min="${def.min}" max="${def.max}" value="${escapeHtml(v)}" required></label>`;
    if (type === 'rows') return rowsControl(def, v);
    if (type === 'options')
      return `<label class="field">${escapeHtml(label)}<select ${attr} multiple>${def.choices.map((c) => `<option value="${escapeHtml(c)}" ${(v ?? []).includes(c) ? 'selected' : ''}>${escapeHtml(def.choiceLabels?.[c] ?? c)}</option>`).join('')}</select></label>`;
    if (type === 'enum')
      return `<label class="field">${escapeHtml(label)}<select ${attr}>${def.choices.map((choice) => `<option value="${escapeHtml(choice)}" ${v === choice ? 'selected' : ''}>${escapeHtml(def.choiceLabels?.[choice] ?? { todos: 'Todos os canais de texto', selecionados: 'Somente canais e categorias selecionados' }[choice] ?? choice)}</option>`).join('')}</select></label>`;
    const multiple = ['channels', 'roles'].includes(type);
    const options =
      type === 'role'
        ? roles.filter((r) => commonStreamerRole(r, config.guildId))
        : type === 'roles'
          ? roles.filter(
              (r) =>
                !r.managed &&
                r.id !== config.guildId &&
                BigInt(r.permissions) & (8n | 32n | 8192n | 1099511627776n),
            )
          : channels.filter((ch) => def.channelTypes.includes(ch.type));
    return `<label class="field">${escapeHtml(label)}${multiple ? '<small>Segure Ctrl para selecionar ou remover mais de uma opção.</small>' : ''}<select ${attr} data-type="${type}" ${multiple ? 'multiple' : ''}>${multiple ? '' : '<option value="">Não configurado</option>'}${options.map((o) => `<option value="${o.id}" ${(multiple ? (v ?? []).includes(o.id) : v === o.id) ? 'selected' : ''}>${escapeHtml(o.name)}</option>`).join('')}</select></label>`;
  };
  const input = (def) => {
    const help =
      def.type === 'integer'
        ? `Use de ${def.min} a ${def.max}. A unidade está indicada no nome da opção.`
        : def.type === 'boolean'
          ? 'Desativar preserva os dados salvos. Confira a explicação desta função antes de aplicar.'
          : ['channel', 'channels'].includes(def.type)
            ? `Escolha ${def.visibility === 'private' ? 'um destino privado para a equipe' : 'um destino compatível com a função'}. O botão de diagnóstico confere as permissões atuais do bot.`
            : ['role', 'roles'].includes(def.type)
              ? 'A hierarquia de cargos e as permissões exigidas continuam sendo verificadas ao salvar.'
              : 'Escolha as opções desta função. As preferências atuais são mantidas até aplicar.';
    return inputRaw(def).replace(
      /<\/label>$/,
      `<small class="muted">${escapeHtml(help)}</small></label>`,
    );
  };
  const groups = [...new Set(SHARED_FIELDS.map((f) => f.group))];
  const slug = (group, index) =>
    group === '📡 Streamers'
      ? 'streamers'
      : group === 'Comandos e funções'
        ? 'comandos'
        : group === '🧾 Auditoria'
          ? 'auditoria'
          : group === 'Geral'
            ? 'geral'
            : group === '🍻 Mesas temporárias'
              ? 'mesas'
              : 'funcao-' + index;
  const notes = {
    '⚔️ Formar Grupo':
      'Selecione os canais públicos e o tipo de menção. Os avisos usam o início de cada grupo: duas horas antes, a cada hora antes da partida e, durante o jogo, a cada 30 minutos até uma hora após o início. Cada novo aviso substitui o anterior do mesmo grupo naquele canal. Não divulga grupos encerrados, lotados, com fila ou reservas pendentes. Limpar a seleção de canais desativa a divulgação. ' +
      'O grupo e as inscrições são criados normalmente. A sala principal é criada, por padrão, 30 minutos antes do início; ajuste a antecedência abaixo, de zero (no início) até 1440 minutos. Se o prazo já chegou, a sala é criada imediatamente. Reagendar recalcula a abertura das salas ainda não criadas; salas existentes são preservadas. A verificação automática ocorre a cada 30 segundos. ' +
      'A entrada nas salas é manual: o bot libera o acesso e informa os links, sem mover pessoas ao participar, confirmar, aceitar uma vaga, abrir a sala ou entrar em voz. A sala privada da fila é independente da abertura da principal e é criada quando há pessoas aguardando, incluindo reservas ainda não aceitas. Se alguém for promovido enquanto estiver nela, pode sair por conta própria; a sala é apagada quando não há fila e os confirmados já saíram. A proteção contra acesso de quem perdeu a participação continua ativa. ' +
      'Cinco minutos antes, confirmados e fila recebem Vou participar ou Não vou participar por mensagem privada. A recusa retira a participação. Confirmados que não responderem recebem uma segunda pergunta no início, com prazo até dez minutos após o início. Sem resposta, perdem a vaga. Quem confirmou na primeira pergunta mantém a vaga. Pessoas da fila sem resposta inicial continuam aguardando: cada convite de vaga durante o jogo dá cinco minutos para aceitar; recusa ou vencimento chama a próxima pessoa. Confirmar interesse na fila não garante vaga. Mensagens privadas bloqueadas são informadas à equipe. ' +
      'Os controles de sala da fila e confirmação pessoal podem ser desativados abaixo. Lembretes e prazos são conferidos a cada 30 segundos. As confirmações do organizador em uma hora e trinta minutos permanecem independentes. Há um único reagendamento por grupo. Recusar a participação não transfere automaticamente a organização. O horário e a saída da voz não encerram o grupo.',
    '📅 Agenda da Taverna':
      'Crie séries com /agenda recorrencia. Cada edição tem confirmações novas. Parar a recorrência preserva edições já publicadas; cancele cada edição pelo comando se necessário. Bônus de XP exige revisão da presença real pela equipe.',
    '📜 Livro de Conquistas':
      'Cadastre títulos honorários com critério manual ou um fato verificável registrado pelo bot. Identificadores permanecem estáveis; trocar o nome não altera conquistas já recebidas.',
    '🏷️ Promoções Steam e Epic':
      'Escolha as lojas consultadas. A Epic usa o catálogo público brasileiro de promoções selecionadas: inclui resgates gratuitos com prazo ativo e descontos disponíveis nessa fonte, sem cobrir todas as ofertas da loja. Não anuncia jogos que ainda ficarão gratuitos nem jogos permanentemente gratuitos. O limite de até 15 avisos por consulta é compartilhado entre as lojas; /promocoes ver mostra até cinco. Os avisos identificam a loja, o preço em reais e o link de resgate. Cards com data de validade informada são apagados após o vencimento, com conferência a cada minuto. Sem data de validade, o card é apagado após 24 horas da publicação. /steam, /seguir e alertas de preço continuam exclusivos da Steam.',
    '📡 Streamers':
      'Um card por membro para Twitch, YouTube e Kick, mantido entre transmissões. Aprovação por canal concede o cargo permanente; o cargo ao vivo depende de transmissão confirmada. Cadastros e conexões são administrados abaixo.',
    '🧾 Auditoria':
      'Escolha os canais de origem ou categorias inteiras. A seleção inclui tópicos e novos canais de texto da categoria. Eventos gerais de membros, cargos e servidor têm um controle separado. Voz, palco e mesas temporárias nunca são registrados pelo Taverneiro. Os registros publicados pelo Taverneiro neste canal são apagados após 48 horas, em lotes conferidos a cada minuto. A retenção das cópias temporárias abaixo é independente. A auditoria nativa do Discord permanece disponível. Para registrar texto e copiar fotos/vídeos, habilite Message Content Intent em Developer Portal → Bot e confirme a habilitação abaixo; salve e reinicie. Só mensagens recebidas pelo Taverneiro podem ser preservadas. Cópias temporárias: até 2500 mensagens, 8 MiB por arquivo e 256 MiB de mídia no total, por 24 horas (retenção ajustável). Voz, palco, auditoria e atendimentos privados ficam fora da cópia de conteúdo. O destino precisa estar reservado à equipe. Backups anteriores mantêm sua própria retenção.',
    '🧩 Desafio do Bardo':
      'Escolha Fácil, Médio, Difícil ou Misto para as próximas rodadas; o padrão é Médio. As perguntas reutilizam a última mensagem do quiz no canal, com botões atualizados. O ranking mensal do quiz usa o mesmo canal do quadro de XP, configurado no menu XP e Ranking. O Taverneiro mantém uma mensagem própria com os 10 maiores, sem misturar os pontos. Pausar perguntas automáticas permite continuar usando /quiz iniciar; desativar /quiz pausa toda a função, inclusive o ranking.',
    '🍻 Mesas temporárias':
      'Use /mesa preparar para criar os destinos. A contagem em segundos começa quando a sala fica vazia; uma nova entrada cancela a exclusão. 60 = um minuto; 0 = imediato. O Taverneiro só remove salas registradas por esta função. As permissões padrão das mesas foram mantidas.',
    'Comandos e funções':
      'Ao desativar um comando, ele sai da lista do Discord, os botões antigos param e as publicações automáticas da função são pausadas. Os dados ficam preservados. Desativar /xp pausa pontos, títulos e rankings de XP. Desativar /quiz também pausa o quadro mensal do Bardo.',
    'Geral':
      'Defina a central de comandos e os destinos básicos da comunidade. Use /taverna preparar no Discord para preparar os canais de participação.',
  };
  const generalChannels = Object.entries({
    comandos: 'Central de comandos',
    apresentacoes: 'Apresentações',
    regras: 'Regras',
    anuncios: 'Anúncios',
  })
    .map(([key, label]) =>
      input({ path: 'canais.' + key, label, type: 'channel', channelTypes: [0, 5] }),
    )
    .join('');
  const form = groups
    .map(
      (group, index) =>
        `<section class="pane" data-pane="${slug(group, index)}" data-group="${escapeHtml(group)}" hidden><div class="page-heading"><span class="eyebrow">CONFIGURAÇÕES</span><h2>${escapeHtml(group.replace(/^[^\p{L}\p{N}]+/u, ''))}</h2><p>${escapeHtml(PANEL_MODULES.find((m) => m.label === group)?.detail ?? (group === '🎶 Música' ? 'Defina os canais, a reprodução por voz e o acesso ao YouTube.' : group === 'Geral' ? 'Defina a central de comandos e os destinos básicos da comunidade.' : 'Gerencie as funções disponíveis para os membros do servidor.'))}</p></div>${notes[group] ? `<details class="function-guide"><summary>Como funciona esta função</summary><p>${escapeHtml(notes[group])}</p></details>` : ''}<div class="card"><div class="grid">${SHARED_FIELDS.filter(
          (f) => f.group === group,
        )
          .map(input)
          .join(
            '',
          )}${group === 'Geral' ? generalChannels : ''}</div>${group === '🎶 Música' ? YOUTUBE_CONTROLS : ''}${group === '📡 Streamers' ? streamerPanelControls : ''}${group === '🧾 Auditoria' ? '<p class="note">No modo “Somente selecionados”, uma seleção vazia não registra canais. Desative também os eventos do servidor se quiser acompanhar exclusivamente os canais escolhidos. A configuração de auditoria é feita apenas neste painel.</p>' : ''}${group === 'Geral' ? `<hr><label class="check"><span>Habilitei Server Members Intent no Portal do Discord</span><input type="checkbox" id="members" ${settings.membersIntent ? 'checked' : ''}></label><small>Necessário para boas-vindas, despedidas e atualização de membros.</small>` : ''}</div></section>`,
    )
    .join('');
  const integrationGroups = new Set(['🎶 Música', '🎶 Playlists', '🏷️ Alertas de Preço', '🏷️ Promoções Steam e Epic', '📡 Streamers']);
  const protectionGroups = new Set(['🛎️ Chamar a Guarda', '🧾 Auditoria', '🛡️ Proteção']);
  const configurationGroups = new Set(['Geral', 'Comandos e funções']);
  const menuLink = (key, label, icon) => `<a href="#${key}" data-nav="${key}">${icon}<span class="nav-link-label">${escapeHtml(label)}</span></a>`;
  const groupLinks = (predicate) => groups.map((group, index) => predicate(group) ? menuLink(slug(group,index),group.replace(/^[^\p{L}\p{N}]+/u,''),groupIcon(group)) : '').join('');
  const navSection = (label, content, open = false) => `<details class="nav-section"${open ? ' open' : ''}><summary><span>${escapeHtml(label)}</span><span class="nav-chevron" aria-hidden="true">${panelIcon('chevron')}</span></summary>${content}</details>`;
  const navGroups = navSection('CONFIGURAÇÃO', groupLinks(g => configurationGroups.has(g)), true)
    + navSection('PARTICIPAÇÃO', groupLinks(g => !configurationGroups.has(g) && !integrationGroups.has(g) && !protectionGroups.has(g)))
    + navSection('MÚSICA E INTEGRAÇÕES', groupLinks(g => integrationGroups.has(g)))
    + navSection('PROTEÇÃO E SUPORTE', groupLinks(g => protectionGroups.has(g)))
    + navSection('SISTEMA', [['diagnostico','Diagnóstico por função','diagnostic'],['historico','Histórico administrativo','history'],['backups','Backups e restauração','backup'],['cofre','Credenciais protegidas','lock']].map(([key,label,icon])=>menuLink(key,label,navIcon(icon))).join(''));
  const musicPane = slug('🎶 Música', groups.indexOf('🎶 Música'));
  const body = `<button type="button" id="mobile-menu" aria-expanded="false" aria-controls="portal-sidebar" aria-label="Abrir menu">${panelIcon('menu')}<span>Menu do portal</span></button><aside class="sidebar" id="portal-sidebar"><a class="sidebar-brand" href="#estado"><img src="/logo.png" alt=""><span>TAVERNEIRO<span class="muted">Taverna do Norte</span></span></a><div class="search-panel"><label for="settings-search">Buscar no painel</label><div class="search-control"><span class="search-icon" aria-hidden="true">${panelIcon('search')}</span><input id="settings-search" type="search" placeholder="Música, cargo, tempo da mesa…" autocomplete="off"></div><div id="settings-search-results" class="search-results"></div></div><nav aria-label="Configurações do Taverneiro">${menuLink('estado','Visão geral',navIcon('overview'))}${UPDATE_NAV}${menuLink('mensagens','Mensagens e aparência',navIcon('appearance'))}${menuLink('servidor','Informações do servidor',navIcon('server'))}${navGroups}</nav><div class="sidebar-version">Versão ${escapeHtml(BOT_VERSION)} · Português BR</div></aside><main class="workspace">${header(user.username)}<div id="update-notice" class="update-banner" role="status" aria-live="polite" hidden></div><section class="pane" data-pane="estado"><div class="page-heading"><span class="eyebrow">VISÃO GERAL</span><h2>Sua comunidade em um só lugar.</h2><p>Acompanhe a operação do bot e encontre rapidamente as configurações da Taverna.</p></div><div id="overview-details" class="state-summary" aria-label="Resumo da instalação"></div><div class="overview-grid"><div class="card"><span class="card-kicker">OPERAÇÃO</span><div class="actions"><h3>Controle do bot</h3><span id="status" class="status">Conferindo…</span></div><p id="feedback" role="status">Você está conectado como administrador.</p><div class="actions"><button id="start">Iniciar Taverneiro</button><button id="stop" class="secondary">Parar</button><button id="backup" class="secondary">Criar backup</button></div></div><div class="card"><span class="card-kicker">ATALHOS</span><h3>Acesso rápido</h3><div class="quick-links"><a href="#${musicPane}"><span>Música e playlists<small>Reprodução por voz e acesso ao YouTube</small></span></a><a href="#mensagens"><span>Mensagens e aparência<small>Perfil e publicações da comunidade</small></span></a><a href="#diagnostico"><span>Diagnóstico por função<small>Confira canais, cargos e permissões</small></span></a><a href="#backups"><span>Backups e restauração<small>Gerencie as cópias dos seus dados</small></span></a></div></div></div><div id="overview-errors" aria-live="polite"></div><p class="overview-footnote">As configurações só são aplicadas após revisão. Cadastros e atividades em uso ficam preservados; históricos encerrados seguem a retenção configurada. O acesso ao painel é exclusivo do proprietário e de membros com permissão Administrador no Discord.</p></section><form id="settings">${form}<div class="sticky"><span id="save-hint">Salve para aplicar as alterações.</span><button type="submit">Revisar e salvar</button></div></form><section class="pane" data-pane="servidor" hidden><div class="page-heading"><span class="eyebrow">COMUNIDADE</span><h2>Informações do servidor</h2><p>Uma visão da Taverna para os membros.</p></div><div class="card"><h3>Comando /servidor</h3><p>Mostra nome, ícone, responsável, data de criação, total de membros, contagem de canais e cargos e impulsos.</p><p>Os membros usam o comando na central do bot. Para ativá-lo ou desativá-lo, abra <a href="#comandos">Comandos e funções</a>.</p></div></section><section class="pane" data-pane="cofre" hidden><div class="page-heading"><span class="eyebrow">CONEXÃO</span><h2>Credenciais protegidas</h2><p>Os valores salvos nunca são exibidos.</p></div><div class="card"><form id="vault"><div class="grid"><label class="field">Novo token do bot<input type="password" id="token" autocomplete="new-password" spellcheck="false" placeholder="Deixe vazio para manter"></label><label class="field">Novo Client Secret do OAuth2<input type="password" id="oauth" autocomplete="new-password" spellcheck="false" placeholder="Deixe vazio para manter"></label></div><div class="actions"><button class="secondary">Atualizar cofre e reiniciar</button></div></form><p class="note">As credenciais ficam protegidas no cofre desta instalação. Ao migrar para outra hospedagem, siga o procedimento de transferência dos dados e recadastro das credenciais.</p></div></section>${MANAGEMENT_PANES}${UPDATE_PANE}<div id="toast" class="toast" role="status" hidden></div></main>`;
  const script = `
${rowsScript}
const csrf = ${JSON.stringify(csrf)};
let revision = ${JSON.stringify(revision)};
const feedback = document.querySelector('#feedback');
async function action(path, data = {}) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Taverna-CSRF': csrf },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (typeof result.revisao === 'string') revision = result.revisao;
  feedback.textContent = result.mensagem || 'Concluído.';
  if (response.status === 401 || response.status === 403) {
    setTimeout(() => location.assign('/'), 1000);
  }
  return response.ok;
}
document.querySelector('#settings').onsubmit = async (event) => {
  event.preventDefault();
  const values = {};
  document.querySelectorAll('[data-key]').forEach((input) => {
    values[input.dataset.key] = input.dataset.type==='rows' ? JSON.parse(input.value) : input.multiple
      ? [...input.selectedOptions].map((o) => o.value)
      : input.type === 'checkbox'
        ? input.checked
        : input.type === 'number'
          ? Number(input.value)
          : input.value;
  });
  const b = event.submitter;
  b.disabled = true;
  try {
    await action('/api/config', {
      values,
      members: document.querySelector('#members').checked,
      restart: true,
      revisao: revision,
    });
  } finally {
    b.disabled = false;
  }
};
document.querySelector('#vault').onsubmit = async (event) => {
  event.preventDefault();
  const b = event.submitter;
  b.disabled = true;
  try {
    if (
      await action('/api/cofre', {
        token: document.querySelector('#token').value,
        oauthSecret: document.querySelector('#oauth').value,
        restart: true,
      })
    ) {
      document.querySelector('#token').value = '';
      document.querySelector('#oauth').value = '';
    }
  } finally {
    b.disabled = false;
  }
};
document.querySelector('#start').onclick = () => action('/api/iniciar');
document.querySelector('#stop').onclick = () => action('/api/parar');
document.querySelector('#backup').onclick = () => action('/api/backup');
document.querySelector('#logout').onclick = async () => {
  await action('/api/sair');
  location.assign('/');
};
let waitingForDiscord = false;
async function status() {
  let next = 10000;
  try {
    const response = await fetch('/api/estado');
    if (response.status === 401 || response.status === 403) {
      location.assign('/');
      return;
    }
    if (!response.ok) {
      const result = await response.json();
      const seconds = Number(response.headers.get('Retry-After'));
      if (Number.isFinite(seconds) && seconds > 0)
        next = Math.max(10000, Math.min(86400000, Math.ceil(seconds * 1000) + 250));
      document.querySelector('#status').textContent = 'Verificação temporariamente indisponível';
      feedback.textContent =
        result.mensagem || 'Não foi possível conferir o acesso agora. Aguarde uma nova tentativa.';
      waitingForDiscord = true;
      return;
    }
    const state = await response.json();
    if(typeof window!=='undefined' && typeof CustomEvent!=='undefined')window.dispatchEvent(new CustomEvent('taverna-state',{detail:state}));
    document.querySelector('#status').dataset.state = state.online ? 'online' : state.executando ? 'connecting' : 'offline';
    document.querySelector('#status').textContent = state.online
      ? 'Online'
      : state.executando
        ? 'Conectando…'
        : 'Parado';
    if (waitingForDiscord) {
      feedback.textContent = 'Acesso confirmado novamente. Você pode continuar.';
      waitingForDiscord = false;
    }
  } catch {
    document.querySelector('#status').textContent = 'Sem conexão com o painel';
    next = 30000;
  } finally {
    setTimeout(status, next);
  }
}
status();
`;
  return shell(body, nonce, script).replace(
    '</body>',
    `<script nonce="${escapeHtml(nonce)}">${navigationScript}</script><script nonce="${escapeHtml(nonce)}">${YOUTUBE_SCRIPT}</script><script nonce="${escapeHtml(nonce)}">${streamerPanelScript}</script><script nonce="${escapeHtml(nonce)}">${MANAGEMENT_SCRIPT}</script><script nonce="${escapeHtml(nonce)}">${UPDATE_SCRIPT}</script></body>`,
  );
}
