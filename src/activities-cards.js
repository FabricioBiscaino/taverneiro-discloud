import { adventureCard } from './adventure-card.js';
import { publicCode } from './activity-codes.js';
/**
 * Cartões e botões dos módulos de participação.
 * Ajuste os textos e a aparência; preserve os IDs que vinculam os botões aos registros.
 * Consulte MANUTENCAO.md para localizar configurações e pontos de segurança.
 */
import { QUIZ_CATEGORIES } from './upgrade-settings.js';
import { QUIZ_DIFFICULTIES } from './quiz-settings.js';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, escapeMarkdown } from 'discord.js';
import { embed, cut } from './utils.js';
import { voteResult } from './activities-core.js';
import { ACHIEVEMENTS } from './activities-core.js';
import { statusLabel, seasonLabel } from './card-text.js';
import { mentorDetails } from './mentor-card.js';

export const plain = (value) =>
  escapeMarkdown(String(value ?? '').replace(/@/g, '@\u200b')).slice(0, 1800);
export const stamp = (ms) => `<t:${Math.floor(ms / 1000)}:f>`;
export const mention = (id) => `<@${id}>`;
const list = (ids) => ids.slice(0, 32).map(mention).join(', ') || 'Nenhum participante confirmado.';
export const BUTTON_ACTIONS = {
  aventura: ['indicar','sair'],
  grupo: ['entrar', 'sair', 'encerrar'],
  campeonato: ['entrar', 'sair'],
  agenda: ['sim', 'talvez', 'nao'],
  votacao: Array.from({ length: 10 }, (_, i) => 'v' + i),
  destaques: Array.from({ length: 10 }, (_, i) => 'v' + i),
  quiz: ['v0', 'v1', 'v2', 'v3'],
  painel_atendimento: ['abrir'],
  atendimento: ['assumir', 'encerrar'],
};
function buttons(record, specs, disabled = false) {
  const result = [];
  for (let start = 0; start < specs.length; start += 5)
    result.push(
      new ActionRowBuilder().addComponents(
        specs
          .slice(start, start + 5)
          .map(([action, label, style = ButtonStyle.Secondary]) =>
            new ButtonBuilder()
              .setCustomId(`ativ:${record.tipo}:${record.id}:${action}`)
              .setLabel(label.slice(0, 80))
              .setStyle(style)
              .setDisabled(disabled),
          ),
      ),
    );
  return result;
}
export function activityCard(r) {
  if(r.tipo==='aventura') return adventureCard(r);
  let title = '',
    description = '',
    components = [];
  const closed =
    r.tipo === 'grupo' ? !['aberto', 'em_jogo'].includes(r.status) : r.status !== 'aberto';
  if (r.tipo === 'livro') {
    title = '📜 Livro de Conquistas';
    description =
      'Confira os reconhecimentos recentes dos membros da comunidade.\n\n' +
      (r.itens
        .map(
          (item) =>
            `${item.modelo?.emoji ?? ACHIEVEMENTS[item.tipo]?.emoji ?? '🏅'} ${mention(item.user)} • **${plain(item.modelo?.nome ?? ACHIEVEMENTS[item.tipo]?.nome ?? item.tipo)}**\n${stamp(item.data)}`,
        )
        .join('\n\n') || 'As primeiras conquistas ainda estão por vir.') +
      '\n\n**Consultar seu histórico**\nUse `/conquista ver` ou `/perfil ver` na central de comandos. As conquistas são reconhecimentos honorários e não concedem permissões de moderação.';
  } else if (r.tipo === 'mentores') {
    title = '🤝 Mentores da Taverna';
    description =
      (r.ofertas.map(mentorDetails).join('\n\n') || 'Ainda não há ofertas de mentoria.') +
      '\n\n**Como participar**\nMostramos até cinco ofertas. Use `/mentor buscar` para encontrar ajuda, `/mentor pedir` para enviar um pedido ou `/mentor oferecer` para se voluntariar. Cada mentor pode aceitar ou recusar os pedidos recebidos.';
  } else if (r.tipo === 'instrucoes') {
    title = r.titulo;
    description = r.descricao;
  } else if (r.tipo === 'grupo') {
    title = `⚔️ Grupo para ${r.jogo}`;
    description = `**Início:** ${stamp(r.inicio)}\n**Organizador:** ${mention(r.criador)}\n**Vagas ocupadas:** ${r.inscritos.length} de ${r.capacidade}\n**Situação:** ${statusLabel(r.status)}\n\n**Sobre a partida**\n${plain(r.detalhes || 'O organizador não informou detalhes adicionais.')}\n\n**Participantes confirmados**\n${list(r.inscritos)}\n\n**Lista de espera (${r.espera.length})**\n${r.espera.length ? list(r.espera) : 'Nenhum membro na lista de espera.'}${closed ? '\n\nAs inscrições deste grupo estão encerradas.' : '\n\n**Participar da partida**\nUse os botões abaixo para entrar ou cancelar sua participação. Quando as vagas terminarem, novas inscrições entram na lista de espera.'}`;
    description += `\n\n**Reservas aguardando resposta:** ${Object.keys(r.reservas ?? {}).length + Object.keys(r.reconfirmacoes ?? {}).length}\n**Reagendamentos utilizados:** ${r.reagendamentos ?? 0} de 1${r.sala ? `\n**Sala da partida:** <#${r.sala}>` : r.salaAgendadaPara ? `\n**Criação da sala de voz:** ${stamp(r.salaAgendadaPara)}` : ''}${r.salaEspera ? `\n**Sala da fila:** <#${r.salaEspera}>` : ''}${r.motivoEncerramento ? `\n**Motivo do encerramento:** ${plain(r.motivoEncerramento)}` : ''}`;
    components = buttons(
      r,
      [
        [
          'entrar',
          r.inscritos.length +
            Object.keys(r.reservas ?? {}).length +
            Object.keys(r.reconfirmacoes ?? {}).length >=
          r.capacidade
            ? 'Grupo completo — entrar na fila'
            : 'Participar',
          ButtonStyle.Success,
        ],
        ['sair', 'Sair da lista'],
        ['encerrar', 'Encerrar grupo', ButtonStyle.Danger],
      ],
      closed,
    );
  } else if (r.tipo === 'campeonato') {
    title = `🏆 ${r.titulo}`;
    description = `**Jogo:** ${plain(r.jogo)}\n**Início:** ${stamp(r.inicio)}\n**Organizador:** ${mention(r.criador)}\n**Situação:** ${statusLabel(r.status)}\n\n**Regras do campeonato**\n${plain(r.regras)}\n\n**Inscritos (${r.inscritos.length} de ${r.capacidade})**\n${list(r.inscritos)}\n\n**Lista de espera**\n${r.espera.length ? list(r.espera) : 'Nenhum membro na lista de espera.'}`;
    if (r.rodadas?.length)
      description +=
        `\n\n**Rodada ${r.rodadas.length}**\n` +
        r.rodadas
          .at(-1)
          .map(
            (m) =>
              `**${m.id}** — ${m.jogadores.map(mention).join(' × ')}${m.vencedor ? ` → ${mention(m.vencedor)} ${plain(m.placar || '')}` : m.relato ? ' • aguardando confirmação do adversário' : ''}`,
          )
          .join('\n');
    if (r.vencedor) description += `\n\n👑 **Campeão:** ${mention(r.vencedor)}`;
    components = buttons(
      r,
      [
        ['entrar', 'Inscrever-se', ButtonStyle.Success],
        ['sair', 'Retirar inscrição'],
      ],
      closed,
    );
  } else if (r.tipo === 'agenda') {
    title = `📅 ${r.titulo}`;
    const people = (choice) =>
      Object.entries(r.presencas)
        .filter(([, value]) => value === choice)
        .map(([id]) => id);
    description = `**Início:** ${stamp(r.inicio)}\n**Término:** ${stamp(r.fim)}\n**Organizador:** ${mention(r.criador)}\n**Situação:** ${statusLabel(r.status)}\n${r.voz ? `**${r.palco ? 'Palco' : 'Sala de voz'}:** <#${r.voz}>\n` : ''}${r.eventoDiscord ? `**Evento no Discord:** https://discord.com/events/${r.guildId}/${r.eventoDiscord}\n` : ''}\n**Sobre o evento**\n${plain(r.descricao)}\n\n**Presenças confirmadas (${people('sim').length})**\n${list(people('sim'))}\n\n**Talvez participem (${people('talvez').length})**\n${people('talvez').length ? list(people('talvez')) : 'Nenhuma resposta nesta opção.'}\n\n${closed ? 'As confirmações deste evento estão encerradas.' : '**Confirmar presença**\nEscolha uma opção nos botões abaixo. Os confirmados recebem lembretes por mensagem direta, uma hora e 15 minutos antes. Mantenha as mensagens diretas habilitadas para recebê-los.'}`;
    components = buttons(
      r,
      [
        ['sim', 'Vou participar', ButtonStyle.Success],
        ['talvez', 'Talvez'],
        ['nao', 'Não vou'],
      ],
      closed,
    );
  } else if (['votacao', 'destaques'].includes(r.tipo)) {
    title = r.tipo === 'destaques' ? '🌟 Destaques da Semana' : '🗳️ Escolha da próxima partida';
    const result = voteResult(r);
    description =
      `**${plain(r.pergunta)}**\n\n**Encerramento:** ${stamp(r.encerra)}\n**Situação:** ${statusLabel(r.status)}${r.segundaRodada ? '\n**Etapa:** rodada de desempate' : ''}\n\n**Opções e votos**\n` +
      result.contagens
        .map(
          (o, idx) =>
            `${idx + 1}. **${plain(o.titulo)}**${o.url ? ` — [${o.midia ? 'ver anexo' : 'assistir'}](${o.url})` : ''} • ${o.votos} voto(s)`,
        )
        .join('\n');
    if (closed)
      description +=
        '\n\n' +
        (r.status === 'cancelado'
          ? 'A votação foi cancelada. Não há resultado oficial para esta edição.'
          : result.vencedores.length === 1
            ? `🏆 **Vencedor:** ${plain(result.vencedores[0].titulo)}`
            : result.vencedores.length
              ? '**Empate:** a comunidade não definiu um vencedor único.'
              : 'Encerrada sem votos.');
    else
      description +=
        '\n\n**Como votar**\nEscolha uma opção nos botões abaixo. Cada membro tem um voto e pode alterar a escolha até o encerramento.';
    components = buttons(
      r,
      r.opcoes.map((o, idx) => [
        'v' + (o.botao ?? idx),
        `${idx + 1}. ${o.titulo}`,
        ButtonStyle.Primary,
      ]),
      closed,
    );
  } else if (r.tipo === 'quiz') {
    title = '🧩 Desafio do Bardo';
    description = `**${plain(r.pergunta.texto)}**\n\n${r.pergunta.alternativas.map((a, idx) => `**${idx + 1}.** ${plain(a)}`).join('\n')}\n\n**Dificuldade:** ${QUIZ_DIFFICULTIES[r.pergunta.dificuldade] ?? 'Médio'}\n**Categoria:** ${QUIZ_CATEGORIES[r.pergunta.categoria] ?? 'Conhecimentos gerais'}\n**Temporada:** ${seasonLabel(r.mes)}\n**Encerramento:** ${stamp(r.encerra)}\n**Pontuação:** 10 pontos por acerto\n\n${closed ? 'Esta rodada está encerrada.' : '**Responder à pergunta**\nEscolha uma alternativa nos botões abaixo. É permitida uma tentativa por membro.'}\nA pontuação do quiz é independente do XP da comunidade.`;
    if (closed)
      description += `\n\n**Resultado da rodada**\n✅ **Resposta correta:** ${plain(r.pergunta.alternativas[r.pergunta.correta])}\n**Acertos:** ${Object.values(r.respostas).filter((a) => a === r.pergunta.correta).length} de ${Object.keys(r.respostas).length} respostas.`;
    if (closed && r.pergunta.explicacao)
      description += `\n\n**Por que essa resposta?**\n${plain(r.pergunta.explicacao)}`;
    components = buttons(
      r,
      r.pergunta.alternativas.map((_, idx) => [
        'v' + idx,
        `Alternativa ${idx + 1}`,
        ButtonStyle.Primary,
      ]),
      closed,
    );
  } else if (r.tipo === 'painel_atendimento') {
    title = '🛎️ Chamar a Guarda';
    description =
      '**Fale com a equipe**\nUse o botão abaixo para abrir um atendimento sobre dúvidas, denúncias ou problemas na comunidade.\n\n**Atendimento privado**\nA conversa fica disponível para você, a equipe responsável e os administradores. Escolha a categoria e preencha o formulário privado quando estiver habilitado. Você também pode complementar o relato no canal criado.\n\n**Limite:** um atendimento aberto por membro.';
    components = buttons(r, [['abrir', 'Abrir atendimento', ButtonStyle.Primary]]);
  } else if (r.tipo === 'atendimento') {
    title = `🛎️ Atendimento #${publicCode(r)}`;
    // O assunto e o relato só são renderizados dentro do canal privado registrado.
    description = `${r.categoriaNome ? `**Categoria:** ${plain(r.categoriaNome)}\n` : ''}**Solicitante:** ${mention(r.criador)}\n**Responsável:** ${r.responsavel ? mention(r.responsavel) : 'Aguardando um integrante da equipe'}\n**Situação:** ${r.status === 'aberto' ? plain(r.situacao ?? (r.responsavel ? 'Em atendimento' : 'Aguardando equipe')) : statusLabel(r.status)}\n\n**Assunto**\n${plain(r.assunto)}\n\n**Descrição do pedido**\n${plain(r.descricao)}${r.motivo ? `\n\n**Motivo do encerramento**\n${plain(r.motivo)}` : ''}${closed ? '' : '\n\nA equipe pode assumir ou encerrar o atendimento pelos botões abaixo.'}`;
    components = buttons(
      r,
      [
        ['assumir', 'Assumir atendimento', ButtonStyle.Primary],
        ['encerrar', 'Encerrar', ButtonStyle.Danger],
      ],
      closed,
    );
  } else if (r.tipo === 'playlist') {
    title = `🎶 Playlist: ${r.titulo}`;
    description =
      r.status === 'cancelado'
        ? 'O autor encerrou o compartilhamento desta lista. As músicas não estão mais disponíveis neste cartão.'
        : `**Criada por:** ${mention(r.criador)}\n**Músicas salvas:** ${r.faixas.length}\n**Código da playlist:** \`${r.playlistCodigo ?? r.playlistId}\`\n\n**Lista de músicas**\n${
            r.faixas
              .slice(0, 30)
              .map((t, idx) => `${idx + 1}. ${plain(t.title)}`)
              .join('\n') || 'Esta playlist ainda não possui músicas.'
          }\n\n**Ouvir esta playlist**\nEntre na Mesa do Bardo e use \`/playlist tocar codigo:${r.playlistCodigo ?? r.playlistId}\` na central de comandos.`;
  }
  if (r.mesaTemporariaId && ['grupo', 'agenda', 'campeonato'].includes(r.tipo))
    description += `\n\n🍻 Mesa temporária: <#${r.mesaTemporariaId}>`;
  if (r.tipo === 'campeonato' && Object.keys(r.mesasTemporarias ?? {}).length)
    description +=
      '\n\n🍻 Mesas dos confrontos:\n' +
      Object.entries(r.mesasTemporarias)
        .slice(0, 16)
        .map(([match, channel]) => `${plain(match)}: <#${channel}>`)
        .join('\n');
  // Apenas códigos usados em comandos de gestão permanecem visíveis. O vínculo de suporte é interno.
  const reference = ['grupo', 'agenda', 'campeonato', 'votacao', 'atendimento'].includes(r.tipo)
    ? `\n\n**Código para gerenciar:** ${publicCode(r)}`
    : '';
  return {
    embeds: [
      embed(title, cut(description, 4000 - reference.length) + reference, 'atividade_' + r.tipo, {
        codigo: publicCode(r),
        usuario: mention(r.criador ?? ''),
        jogo: r.jogo ?? 'Não informado',
        horario: r.inicio ? stamp(r.inicio) : 'Não informado',
      }),
    ],
    components,
    allowedMentions: { parse: [] },
  };
}
