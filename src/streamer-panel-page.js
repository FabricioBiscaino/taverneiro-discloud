/**
 * Formulários e controles de streamer dentro do painel.
 * Pode ajustar a interface; valores privados nunca devem voltar preenchidos ao navegador.
 * Consulte MANUTENCAO.md para localizar configurações e pontos de segurança.
 */
export const streamerPanelControls = `<hr><h3>Avisos privados para administradores</h3><p>Escolha a categoria acima e use o botão para criar ou mover <strong>📋・aprovacoes-de-streamers</strong>. Somente administradores, o dono do servidor e o Taverneiro terão acesso. As permissões da categoria não são copiadas. Salve outras alterações do formulário antes de usar o botão; o painel será recarregado.</p><div class="actions"><button type="button" id="streamer-prepare-approvals" class="secondary">Criar ou ajustar canal privado</button></div><p id="streamer-approval-channel" class="note"></p><p class="note">Uma única mensagem reúne até 10 pedidos pendentes, com os mais recentes primeiro. Novos cadastros, retiradas e análises atualizam a mesma mensagem; todos os pedidos ficam no painel. Editar o aviso não gera outra notificação nem leva a mensagem ao final do canal. Administradores e o dono também podem aprovar ou rejeitar pelos botões numerados do aviso no canal privado. A decisão aparece aqui ao atualizar os cadastros.</p><hr><h3>Cadastros e aprovação</h3><p>Os membros solicitam pela central: <strong>/streamer cadastrar</strong>. Confira os links e a propriedade dos canais antes de aprovar. A pausa vale para todos os anúncios do membro e mantém o cargo permanente. Revogue todos os canais para retirar esse cargo.</p><div id="streamer-list" aria-live="polite">Abra este menu para carregar os pedidos.</div><div class="actions"><button type="button" id="streamer-refresh" class="secondary">Atualizar cadastros</button></div><hr><h3>Conexões protegidas</h3><p id="streamer-health" class="note"></p><p id="streamer-connections">Conferindo conexões…</p><p>Deixe vazio para manter. As chaves são guardadas no cofre criptografado e nunca são exibidas. Você não precisa da senha nem da chave de transmissão de nenhum streamer.</p><div class="grid"><label class="field">Twitch · Client ID<input type="password" id="stream-twitch_client_id" autocomplete="new-password"></label><label class="field">Twitch · Client Secret<input type="password" id="stream-twitch_client_secret" autocomplete="new-password"></label><label class="field">YouTube · API Key<input type="password" id="stream-youtube_api_key" autocomplete="new-password"></label><label class="field">Kick · Client ID<input type="password" id="stream-kick_client_id" autocomplete="new-password"></label><label class="field">Kick · Client Secret<input type="password" id="stream-kick_client_secret" autocomplete="new-password"></label></div><div class="actions"><button type="button" id="streamer-secrets" class="secondary">Salvar conexões e reiniciar</button></div><p class="note">Use /streamer preparar para criar canal e cargos. Twitch e Kick usam o intervalo de consulta configurado. Novas lives no YouTube são descobertas com intervalo e orçamento diários próprios; com mais canais, a descoberta pode demorar mais. Vídeos já ao vivo são conferidos pelo intervalo normal. Uma postagem fixa não sobe no canal nem envia outra notificação ao ser editada.</p>`;
export const streamerPanelScript = `
const streamList = document.querySelector('#streamer-list');
async function streamLoad() {
  try {
    const r = await fetch('/api/streamers');
    const data = await r.json();
    if (!r.ok) {
      streamList.textContent = data.mensagem || 'Não foi possível carregar.';
      return;
    }
    document.querySelector('#streamer-approval-channel').textContent = data.canalAprovacoesId
      ? 'Canal configurado: ' + data.canalAprovacoesId + '.'
      : 'Canal de solicitações ainda não preparado.';
    streamList.replaceChildren();
    const failures = data.falhas ?? [];
    document.querySelector('#streamer-health').textContent = failures.length
      ? 'Últimas ocorrências: ' +
        failures
          .map(
            (f) =>
              f.plataforma +
              ' • ' +
              f.codigo +
              ' • ' +
              new Date(f.data).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
          )
          .join(' | ')
      : 'Sem falhas recentes registradas.';
    document.querySelector('#streamer-connections').textContent = Object.entries(data.conexoes)
      .map(([p, ok]) => p + ': ' + (ok ? 'configurada' : 'pendente'))
      .join(' • ');
    if (!data.contas.length)
      streamList.textContent = 'Ainda não há cadastros. Use /streamer cadastrar no Discord.';
    for (const a of data.contas) {
      const row = document.createElement('div');
      row.className = 'card';
      const title = document.createElement('strong');
      title.textContent =
        a.nomeMembro +
        ' • ' +
        a.plataforma +
        ' • ' +
        a.status +
        (a.pausado ? ' • anúncios pausados' : '');
      row.append(title);
      const p = document.createElement('p');
      p.textContent = 'Membro: ' + a.membroId;
      row.append(p);
      const link = document.createElement('a');
      link.textContent = a.url;
      link.href = a.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      row.append(link);
      const actions = document.createElement('p');
      actions.className = 'actions';
      for (const [action, label] of a.status === 'pendente'
        ? [
            ['aprovar', 'Aprovar'],
            ['recusar', 'Recusar'],
          ]
        : a.status === 'aprovado'
          ? [
              ['revogar', 'Revogar'],
              [
                a.pausado ? 'retomar' : 'pausar',
                a.pausado ? 'Retomar anúncios' : 'Pausar anúncios',
              ],
            ]
          : ['recusado', 'revogado'].includes(a.status)
            ? [['aprovar', 'Aprovar novamente']]
            : []) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'secondary';
        b.textContent = label;
        b.onclick = async () => {
          b.disabled = true;
          try {
            await actionStreamer({ acao: action, id: a.id });
          } finally {
            b.disabled = false;
          }
        };
        actions.append(b);
      }
      row.append(actions);
      streamList.append(row);
    }
  } catch {
    streamList.textContent = 'Não foi possível consultar os cadastros agora.';
  }
}
async function actionStreamer(body) {
  const r = await fetch('/api/streamers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Taverna-CSRF': csrf },
    body: JSON.stringify(body),
  });
  const result = await r.json();
  document.querySelector('#feedback').textContent = result.mensagem || 'Concluído.';
  if (r.status === 401 || r.status === 403) {
    location.assign('/');
    return;
  }
  if (r.ok) await streamLoad();
  return r.ok;
}
document.querySelector('#streamer-refresh').onclick = streamLoad;
document.querySelector('#streamer-prepare-approvals').onclick = async (event) => {
  const b = event.currentTarget,
    category = [...document.querySelectorAll('select[data-key]')].find(
      (el) => el.dataset.key === 'streamers.categoriaAprovacoesId',
    );
  if (!category.value) {
    document.querySelector('#feedback').textContent =
      'Escolha a categoria do canal privado de solicitações.';
    category.focus();
    return;
  }
  b.disabled = true;
  try {
    if (await actionStreamer({ acao: 'preparar-aprovacoes', categoriaId: category.value }))
      location.reload();
  } finally {
    b.disabled = false;
  }
};
document.querySelector('#streamer-secrets').onclick = async (event) => {
  const b = event.currentTarget,
    values = {};
  for (const key of [
    'twitch_client_id',
    'twitch_client_secret',
    'youtube_api_key',
    'kick_client_id',
    'kick_client_secret',
  ]) {
    const input = document.querySelector('#stream-' + key);
    if (input.value.trim()) values[key] = input.value.trim();
  }
  b.disabled = true;
  try {
    if (await actionStreamer({ acao: 'credenciais', valores: values }))
      for (const key of Object.keys(values)) document.querySelector('#stream-' + key).value = '';
  } finally {
    b.disabled = false;
  }
};
window.addEventListener('hashchange', () => {
  if (location.hash === '#streamers') streamLoad();
});
if (location.hash === '#streamers') streamLoad();
`;
