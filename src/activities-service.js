import { AdventureService } from './adventure-service.js';
import { TicketForms } from './ticket-forms.js';
import {
  migrateActivityCodes,
  nextPublicCode,
  publicCode,
  recordCodeScope,
  activityCodeInteraction,
} from './activity-codes.js';
/**
 * Coordenação dos módulos de participação e dos atendimentos privados.
 * Ajuste opções no painel e mensagens nos cartões; preserve a privacidade e a origem dos botões.
 * Consulte MANUTENCAO.md para localizar configurações e pontos de segurança.
 */
import { CommunityUpgrades } from './community-upgrades.js';
import { publishQuizCard } from './quiz-card.js';
import { discordAction } from './command-errors.js';
import { QUIZ_DIFFICULTIES } from './quiz-settings.js';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { PermissionFlagsBits as P, ChannelType, Events, escapeMarkdown } from 'discord.js';
import {
  ACTIVITY_DEFAULTS,
  newActivityData,
  nextId,
  ensure,
  short,
  integer,
  grantAchievement,
  roster,
  castVote,
  answerQuiz,
} from './activities-core.js';
import { ACTIVITY_CHANNELS } from './activity-channels.js';
import { commandModules, activityCommandNames } from './command-registry.js';
import { activityCard, BUTTON_ACTIONS, plain, mention } from './activities-cards.js';
import { activityTick } from './activities-jobs.js';
import { gameDetails } from './steam.js';
import { resolveTrack } from './music.js';
import { PANEL_MODULES, activityFunctionEnabled } from './panel-settings.js';
import { embed, UserError, requirePermission } from './utils.js';
import { isCommandEnabled, activityCommandEnabled } from './command-visibility.js';
import { bindPublication, validatePublication } from './publication-bindings.js';
import { groupAdvertisementChannels } from './upgrade-settings.js';
import { cardTextVersion } from './card-text.js';

export function migrateActivities(config, defaults = {}) {
  const old = config.atividades ?? {};
  config.atividades = {
    ...structuredClone(ACTIVITY_DEFAULTS),
    ...old,
    funcoes: {
      ...Object.fromEntries(
        PANEL_MODULES.filter((m) => !m.fixed).map((m) => [m.command, m.command !== 'aventura']),
      ),
      ...old.funcoes,
    },
    canais: { ...defaults.canais, ...old.canais },
    quiz: { ...ACTIVITY_DEFAULTS.quiz, ...old.quiz },
  };
  config.atividades.canais.grupos ??= '1571941189287018647';
  config.atividades.canais.playlists ??= config.canais.musica ?? '';
}
const nonce = (key) =>
  String(BigInt('0x' + createHash('sha256').update(key).digest('hex').slice(0, 15)));
const CLEANUP_COMMANDS = {
  perfil: ['remover'],
  aniversario: ['remover'],
  lembrar: ['cancelar'],
  alerta: ['remover'],
  mentor: ['remover', 'recusar'],
  playlist: ['excluir'],
  grupo: ['cancelar', 'encerrar'],
  campeonato: ['cancelar'],
  agenda: ['cancelar', 'encerrar'],
  atendimento: ['encerrar'],
  votacao: ['encerrar'],
};
function cleanupAction(i) {
  if (i.isButton()) {
    const [prefix, tipo, , action, extra] = String(i.customId).split(':');
    return (
      prefix === 'ativ' &&
      extra === undefined &&
      ((['grupo', 'campeonato'].includes(tipo) && action === 'sair') ||
        (['grupo', 'atendimento'].includes(tipo) && action === 'encerrar') ||
        (tipo === 'agenda' && action === 'nao'))
    );
  }
  const sub = i.options.getSubcommand(false);
  return (
    !!CLEANUP_COMMANDS[i.commandName]?.includes(sub) ||
    (i.commandName === 'playlist' &&
      sub === 'compartilhar' &&
      i.options.getBoolean('publico') === false)
  );
}
export class ActivitiesService {
  constructor(client, configStore, store, services, log = console.error, options = {}) {
    this.client = client;
    this.configStore = configStore;
    this.store = store;
    this.services = services;
    this.log = log;
    this.clock = options.clock ?? Date.now;
    this.loadGame = options.loadGame ?? gameDetails;
    this.resolveMusic = options.resolveMusic ?? resolveTrack;
    this.locks = new Map();
    this.tasks = new Set();
    this.timer = null;
    this.busy = false;
    this.stopped = true;
    for (const [key, value] of Object.entries(newActivityData()))
      this.store.data[key] ??= structuredClone(value);
    if (migrateActivityCodes(this.store.data)) this.store.save();
    this.questions =
      options.questions ??
      JSON.parse(readFileSync(new URL('../assets/quiz-perguntas.json', import.meta.url), 'utf8'));
    ensure(
      Array.isArray(this.questions) &&
        this.questions.length > 0 &&
        this.questions.every(
          (q) =>
            (q.explicacao == null ||
              (typeof q.explicacao === 'string' && q.explicacao.length <= 600)) &&
            typeof q.texto === 'string' &&
            q.texto.length <= 300 &&
            Array.isArray(q.alternativas) &&
            q.alternativas.length === 4 &&
            q.alternativas.every((a) => typeof a === 'string' && a.length <= 150) &&
            Number.isInteger(q.correta) &&
            q.correta >= 0 &&
            q.correta < 4 &&
            (q.dificuldade == null ||
              (Object.hasOwn(QUIZ_DIFFICULTIES, q.dificuldade) && q.dificuldade !== 'misto')),
        ),
      'O arquivo de perguntas do quiz está inválido.',
    );
    migrateActivities(this.configStore.data);
    this.upgrades = new CommunityUpgrades(this);
    this.ticketForms = new TicketForms(this);
    this.adventures = new AdventureService(this);
    client.on(Events.GuildMemberRemove, (member) => {
      if (member.guild.id !== this.config.guildId) return;
      this.track(
        this.lock('saida:' + member.id, async () => {
          for (const r of Object.values(this.data.registros)) {
            if (r.tipo === 'grupo' && ['aberto', 'em_jogo'].includes(r.status)) {
              await this.lock('registro:' + r.id, async () => {
                this.upgrades.groups.init(r);
                if (r.criador === member.id) {
                  r.inscritos = r.inscritos.filter((id) => id !== member.id);
                  r.vozSuja = true;
                  await this.upgrades.notifyStaff(
                    'grupo',
                    'O organizador saiu do servidor. Transfira a organização ou encerre o grupo com motivo.',
                    r.id,
                  );
                } else await this.upgrades.groups.leave(r, member.id);
              });
            }
            if (r.tipo === 'campeonato' && r.status === 'aberto') {
              roster(r, member.id, 'sair');
              r.sujo = true;
            }
            if (r.tipo === 'agenda' && r.status === 'aberto') {
              delete r.presencas[member.id];
              r.sujo = true;
            }
          }
          this.save();
        }),
      );
    });
  }
  get config() {
    return this.configStore.data;
  }
  get cfg() {
    return this.config.atividades;
  }
  get data() {
    return this.store.data;
  }
  now() {
    return this.clock();
  }
  save() {
    this.store.save();
  }
  recordFailure(modulo, error) {
    const failures = (this.data.ultimasFalhas ??= []);
    failures.push({
      modulo,
      codigo: String(error?.code ?? 'operacao').slice(0, 40),
      data: this.now(),
    });
    if (failures.length > 20) failures.splice(0, failures.length - 20);
    try {
      this.save();
    } catch {}
  }
  reply(content) {
    return { content, allowedMentions: { parse: [] } };
  }
  view(title, description) {
    return { embeds: [embed(title, description)], allowedMentions: { parse: [] } };
  }
  isStaff(i) {
    return (
      !!i.memberPermissions?.has(P.ManageGuild) ||
      this.cfg.cargosEquipe.some((id) => i.member?.roles?.cache?.has(id))
    );
  }
  staff(i) {
    ensure(this.isStaff(i), 'Somente a equipe configurada pode usar esta função.');
  }
  manager(i) {
    requirePermission(i, P.ManageGuild);
  }
  owner(i, record) {
    ensure(
      record.criador === i.user.id || this.isStaff(i),
      'Somente quem criou ou a equipe pode alterar este registro.',
    );
  }
  record(tipo, fields) {
    const r = {
      id: nextId(this.data),
      codigo: nextPublicCode(this.data, recordCodeScope(tipo)),
      tipo,
      guildId: this.config.guildId,
      criado: this.now(),
      status: 'aberto',
      sujo: true,
      ...fields,
    };
    if (tipo === 'playlist' && this.data.playlists[r.playlistId])
      r.playlistCodigo = publicCode(this.data.playlists[r.playlistId]);
    this.data.registros[r.id] = r;
    this.save();
    return r;
  }
  lookup(id, tipo) {
    ensure(/^[1-9]\d{0,8}$/.test(String(id)), 'Confira o código informado.');
    const record = this.data.registros[id];
    ensure(
      record?.tipo === tipo && record.guildId === this.config.guildId,
      'Registro não encontrado para esta função.',
    );
    return record;
  }
  quota(table, user, max, condition = () => true) {
    ensure(
      Object.values(table).filter((r) => r.criador === user && condition(r)).length < max,
      `Você chegou ao limite de ${max} registros desta função. Encerre ou remova um antes de criar outro.`,
    );
  }
  lock(key, fn) {
    const previous = this.locks.get(key) ?? Promise.resolve(),
      task = previous.catch(() => {}).then(fn);
    this.locks.set(key, task);
    task.then(
      () => {
        if (this.locks.get(key) === task) this.locks.delete(key);
      },
      () => {
        if (this.locks.get(key) === task) this.locks.delete(key);
      },
    );
    return task;
  }
  track(promise) {
    const task = Promise.resolve(promise)
      .catch((error) => {
        this.recordFailure('tarefa', error);
        this.log(
          new Error(
            `Atividades: ${error instanceof UserError ? error.message : 'operação indisponível (' + (error.code ?? 'rede') + ')'}`,
          ),
        );
      })
      .finally(() => this.tasks.delete(task));
    this.tasks.add(task);
    return task;
  }
  async member(i, { cleanup = false } = {}) {
    const member = await i.guild.members.fetch(i.user.id);
    ensure(
      !member.user.bot && (cleanup || (!member.pending && !member.isCommunicationDisabled?.())),
      'Conclua a triagem de regras e aguarde terminar qualquer tempo de espera antes de participar.',
    );
    return member;
  }
  acceptsButton(i) {
    if (i.guildId !== this.config.guildId || i.message?.author?.id !== this.client.user?.id)
      return false;
    const parts = String(i.customId).split(':');
    if (parts.length !== 4 || parts[0] !== 'ativ') return false;
    const [, tipo, id, action] = parts,
      r = this.data.registros[id];
    const advertised = tipo === 'grupo' && r?.divulgacoes?.[i.channelId];
    const bound = r?.canal === i.channelId && r?.mensagem === i.message.id;
    const advertisementBound = advertised && advertised.canal === i.channelId &&
      advertised.mensagem === i.message.id && advertised.geracao === r.geracao && !advertised.inativa &&
      groupAdvertisementChannels(this.config.melhorias?.grupos ?? {}).includes(i.channelId);
    return (
      !!r &&
      r.guildId === i.guildId &&
      r.tipo === tipo &&
      (bound || advertisementBound) &&
      !!BUTTON_ACTIONS[tipo]?.includes(action)
    );
  }
  inactiveTicketPanelMessage(i) {
    if (
      i.guildId !== this.config.guildId ||
      i.message?.author?.id !== this.client.user?.id ||
      !/^ativ:painel_atendimento:[1-9]\d{0,8}:abrir$/.test(String(i.customId)) ||
      this.acceptsButton(i)
    )
      return null;
    if (!this.cfg.ativo || !activityFunctionEnabled(this.config, 'atendimento'))
      return '🛎️ Os atendimentos estão pausados ou desativados. Peça à equipe para conferir a função Atendimento e os módulos de participação no painel do Taverneiro.';
    const central = this.config.canais?.comandos
      ? ` em <#${this.config.canais.comandos}>`
      : ' na central de comandos';
    return `🛎️ Este cartão de atendimento não está registrado como painel ativo nesta instalação do Taverneiro. Peça à equipe para conferir o destino com /taverna canal e executar /atendimento painel${central}. Depois, use o cartão indicado pelo link retornado. Nenhum atendimento foi aberto por este botão antigo.`;
  }
  async channel(key, guild = null, channelId = null) {
    const id = channelId ?? this.cfg.canais[key];
    ensure(id, `Configure o canal de ${key} com /taverna canal ou /taverna preparar.`);
    const ch = await discordAction(
      {
        action: `acessar o canal de ${key}`,
        channelId: id,
        permissions: ['Ver canal', 'Ler histórico'],
      },
      () => this.client.channels.fetch(id),
    );
    ensure(
      ch?.guildId === this.config.guildId && ch.type === ChannelType.GuildText,
      'O destino precisa ser um canal de texto da Taverna.',
    );
    const g = guild ?? ch.guild,
      me = g.members.me ?? (await g.members.fetchMe());
    ensure(
      ch.permissionsFor(g.roles.everyone)?.has(P.ViewChannel),
      'Escolha um canal público para os cartões da comunidade.',
    );
    ensure(
      ch
        .permissionsFor(me)
        ?.has([P.ViewChannel, P.SendMessages, P.EmbedLinks, P.ReadMessageHistory]),
      `Permita ao Taverneiro Ver canal, Enviar mensagens, Inserir links e Ver histórico em <#${ch.id}> (canal de ${key}). Confira também os bloqueios da categoria.`,
    );
    return ch;
  }
  assertTicketChannel(channel, record) {
    ensure(
      channel?.guildId === this.config.guildId &&
        channel.type === ChannelType.GuildText &&
        !channel.permissionsFor(channel.guild.roles.everyone)?.has(P.ViewChannel),
      'O canal do atendimento perdeu a configuração privada. A equipe precisa corrigir o acesso antes de continuar.',
    );
    const allowed = new Set([record.criador, this.client.user.id, ...(record.equipe ?? [])]);
    for (const overwrite of channel.permissionOverwrites?.cache?.values() ?? [])
      if (overwrite.allow.has(P.ViewChannel))
        ensure(
          allowed.has(overwrite.id),
          'Há um acesso extra neste atendimento. A equipe precisa revisar suas permissões.',
        );
  }
  async publish(record, module = null, { existingOnly = false } = {}) {
    if (record.tipo === 'aventura' && !this.adventures.enabled()) return null;
    if (record.tipo === 'quiz') return publishQuizCard(this, record);
    return this.lock('publicar:' + record.id, async () => {
      if (!activityCommandEnabled(this.config, record.tipo)) return null;
      // A exclusão mantém uma marca persistente: nem tarefas antigas podem recriar o cartão.
      if (
        record.tipo === 'playlist' &&
        (record.exclusaoPendente ||
          record.publicacaoExcluida ||
          this.data.playlists[record.playlistId]?.exclusaoPendente)
      )
        return null;
      let channel;
      if (record.tipo === 'atendimento') {
        channel = await this.client.channels.fetch(record.canal);
        this.assertTicketChannel(channel, record);
        if (record.atualizarNumeroCanal) {
          const name = `atendimento-${publicCode(record)}`;
          try {
            if (/^atendimento-\d+$/.test(channel.name) && channel.name !== name)
              await channel.setName(name, 'Numeração própria dos atendimentos');
            record.atualizarNumeroCanal = false;
            this.save();
          } catch (error) {
            this.recordFailure('ticket_numero_canal', error);
          }
        }
      } else if (record.canal) {
        channel = await this.client.channels.fetch(record.canal);
        ensure(
          channel?.guildId === this.config.guildId &&
            channel.type === ChannelType.GuildText &&
            channel.permissionsFor(channel.guild.roles.everyone)?.has(P.ViewChannel),
          'O canal do cartão deixou de ser público ou foi removido.',
        );
      } else
        channel = await this.channel(
          module ??
            {
              grupo: 'grupos',
              campeonato: 'campeonatos',
              agenda: 'agenda',
              votacao: 'votacoes',
              aventura: 'aventuras',
              destaques: 'destaques',
              quiz: 'quiz',
              painel_atendimento: 'atendimento',
              playlist: 'playlists',
            }[record.tipo],
        );
      record.canal = channel.id;
      let message;
      if (record.mensagem)
        message = await channel.messages.fetch(record.mensagem).catch((error) => {
          if (error.code !== 10008) throw error;
          return null;
        });
      if (existingOnly && !message) {
        record.versaoTexto = cardTextVersion();
        this.save();
        return null;
      }
      const version = () =>
        JSON.stringify(
          Object.fromEntries(
            Object.entries(record).filter(
              ([key]) => !['sujo', 'mensagem', 'canal', 'publicacao'].includes(key),
            ),
          ),
        );
      const before = version();
      if (message) {
        ensure(
          message.author.id === this.client.user.id,
          'O cartão salvo não pertence ao Taverneiro.',
        );
        if (record.tipo === 'playlist') validatePublication(this, record, channel, message);
        await discordAction(
          { action: `atualizar o cartão de ${record.tipo}`, channelId: channel.id },
          () => message.edit(activityCard(record)),
        );
      } else {
        if (record.mensagem) record.publicacao = (record.publicacao ?? 0) + 1;
        this.save();
        message = await discordAction(
          { action: `publicar o cartão de ${record.tipo}`, channelId: channel.id },
          () =>
            channel.send({
              ...activityCard(record),
              nonce: nonce(`cartao:${record.id}:${record.publicacao ?? 0}`),
              enforceNonce: true,
            }),
        );
        record.mensagem = message.id;
        if (record.tipo === 'playlist') bindPublication(this, record, channel, message);
      }
      record.sujo = version() !== before;
      record.versaoTexto = cardTextVersion();
      this.save();
      return (
        message.url ??
        `https://discord.com/channels/${this.config.guildId}/${channel.id}/${message.id}`
      );
    });
  }
  achievement(user, type, by = 'automatico') {
    if (
      isCommandEnabled(this.config, 'conquista') &&
      grantAchievement(this.data, user, type, this.now(), by)
    )
      this.save();
  }
  async dm(user, payload, key = null) {
    const account = await this.client.users.fetch(user);
    return account.send({
      ...payload,
      allowedMentions: { parse: [] },
      ...(key ? { nonce: nonce(key), enforceNonce: true } : {}),
    });
  }
  async deliver(key, user, payload, expires = Infinity) {
    return this.lock('entrega:' + key, async () => {
      if (!activityCommandEnabled(this.config, key.split(':')[0])) return 'pausado';
      const job = (this.data.entregas[key] ??= {
        estado: 'pendente',
        tentativas: 0,
        criado: this.now(),
      });
      if (
        job.estado === 'enviado' ||
        job.estado === 'falhou' ||
        this.now() > expires ||
        job.proxima > this.now()
      )
        return job.estado;
      job.estado = 'enviando';
      job.tentativas++;
      job.proxima = this.now() + 60000;
      this.save();
      try {
        const message = await this.dm(user, payload, key);
        job.estado = 'enviado';
        job.mensagem = message?.id ?? '';
        job.enviado = this.now();
      } catch (error) {
        job.estado = error.code === 50007 || job.tentativas >= 5 ? 'falhou' : 'pendente';
        job.motivo = error.code === 50007 ? 'Mensagens diretas indisponíveis' : 'Falha de entrega';
        job.proxima = this.now() + Math.min(3600000, 60000 * 2 ** job.tentativas);
      }
      this.save();
      return job.estado;
    });
  }
  async privateTicket(i, subject = '', description = '', metadata = {}) {
    await this.member(i);
    const me = i.guild.members.me ?? (await i.guild.members.fetchMe());
    ensure(
      me.permissions.has(P.ManageChannels),
      'Para abrir atendimentos, permita Gerenciar canais ao Taverneiro. Depois confira /diagnostico.',
    );
    ensure(
      this.cfg.cargosEquipe.length,
      'A equipe precisa definir um cargo com /taverna equipe antes de abrir atendimentos.',
    );
    const staff = [];
    for (const id of this.cfg.cargosEquipe) {
      const role = await i.guild.roles.fetch(id);
      ensure(
        role &&
          role.id !== i.guildId &&
          !role.managed &&
          role.permissions.any([
            P.Administrator,
            P.ManageGuild,
            P.ModerateMembers,
            P.ManageMessages,
          ]),
        'Revise os cargos da equipe com /taverna equipe.',
      );
      staff.push(id);
    }
    let r = Object.values(this.data.registros).find(
      (r) =>
        r.tipo === 'atendimento' &&
        r.criador === i.user.id &&
        ['aberto', 'criando'].includes(r.status),
    );
    if (!r)
      r = this.record('atendimento', {
        criador: i.user.id,
        status: 'criando',
        assunto: 'Atendimento privado',
        categoria: metadata.categoria ?? '',
        categoriaNome: metadata.categoriaNome ?? '',
        descricao:
          'Descreva seu pedido neste canal. O Taverneiro não copia o conteúdo das conversas para os arquivos locais.',
        equipe: staff,
      });
    let channel = r.canal ? await this.client.channels.fetch(r.canal) : null;
    if (!channel) {
      const channels = await i.guild.channels.fetch();
      channel = channels.find(
        (ch) =>
          ch?.type === ChannelType.GuildText && ch.topic === `Taverneiro: atendimento ${r.id}`,
      );
      if (!channel)
        channel = await discordAction(
          {
            action: 'criar o canal privado de atendimento',
            channelName: `atendimento-${publicCode(r)}`,
            permissions: ['Gerenciar canais', 'Gerenciar cargos para definir permissões'],
            hint: 'Confira o acesso do Taverneiro para definir regras privadas; não torne o atendimento público para contornar a falha.',
          },
          () =>
            i.guild.channels.create({
              name: `atendimento-${publicCode(r)}`,
              type: ChannelType.GuildText,
              topic: `Taverneiro: atendimento ${r.id}`,
              permissionOverwrites: [
                { id: i.guildId, deny: [P.ViewChannel] },
                {
                  id: i.user.id,
                  allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles],
                },
                {
                  id: this.client.user.id,
                  allow: [
                    P.ViewChannel,
                    P.SendMessages,
                    P.ReadMessageHistory,
                    P.EmbedLinks,
                    P.ManageChannels,
                  ],
                },
                ...staff.map((id) => ({
                  id,
                  allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles],
                })),
              ],
              reason: `Atendimento privado #${publicCode(r)} solicitado pelo próprio membro`,
            }),
        );
      r.canal = channel.id;
    }
    this.assertTicketChannel(channel, r);
    r.status = 'aberto';
    this.save();
    await this.publish(r);
    if (subject || description)
      await channel.send({
        // Fragmentos limitados antes de escapar Markdown preservam todas as respostas.
        embeds: Array.from(
          { length: Math.max(1, Math.ceil(Array.from(description).length / 900)) },
          (_, n) =>
            embed(
              `📨 Pedido de ${plain(i.user.username)}${n ? ' • continuação' : ''}`,
              `${n ? '' : `**${plain(subject)}**\n`}${escapeMarkdown(
                Array.from(description)
                  .slice(n * 900, (n + 1) * 900)
                  .join(''),
              )}`,
              false,
            ),
        ),
        allowedMentions: { parse: [] },
        nonce: nonce(`relato:${r.id}`),
        enforceNonce: true,
      });
    await this.services.community
      ?.audit(
        'Atendimento aberto',
        `Protocolo #${publicCode(r)} • solicitante: ${mention(i.user.id)}. O conteúdo permanece no atendimento privado.`,
        [],
        { channelId: r.canal },
      )
      .catch(() => {});
    return this.reply(
      `🛎️ Seu atendimento privado: <#${channel.id}> • protocolo #${publicCode(r)}.`,
    );
  }
  async closeTicket(i, r, reason) {
    ensure(
      r.criador === i.user.id || this.isStaff(i),
      'Somente o solicitante ou a equipe pode encerrar este atendimento.',
    );
    ensure(r.status === 'aberto', 'Este atendimento já está encerrado.');
    const channel = await this.client.channels.fetch(r.canal);
    this.assertTicketChannel(channel, r);
    // Não guardamos relato nem motivo privado no arquivo de atividades.
    await discordAction(
      {
        action: 'encerrar o atendimento e bloquear novas respostas',
        channelId: channel.id,
        permissions: ['Ver canal', 'Gerenciar permissões (Gerenciar cargos)'],
      },
      () => channel.permissionOverwrites.edit(r.criador, { SendMessages: false }),
    );
    r.status = 'concluido';
    r.encerrado = this.now();
    r.encerradoPor = i.user.id;
    this.save();
    await this.publish(r);
    await channel.send({
      embeds: [embed('🛎️ Atendimento encerrado', `Por ${mention(i.user.id)}\n${plain(reason)}`)],
      allowedMentions: { parse: [] },
    });
    await this.services.community
      ?.audit(
        'Atendimento encerrado',
        `Protocolo #${publicCode(r)} • responsável: ${mention(i.user.id)}. O canal foi preservado.`,
        [],
        { channelId: r.canal },
      )
      .catch(() => {});
    await this.upgrades.features.ticketClosed(r);
    return this.reply('✅ Atendimento encerrado e preservado para consulta.');
  }
  async ticketPanel(i) {
    this.manager(i);
    const channelId = this.cfg.canais.atendimento;
    ensure(
      channelId,
      'Escolha o canal de atendimento com /taverna canal modulo:atendimento canal:#canal e depois execute /atendimento painel.',
    );
    return this.lock('painel-atendimento:' + channelId, async () => {
      // Registros legados sem servidor/destino válidos não devem produzir outro botão sem vínculo.
      let record = Object.entries(this.data.registros).find(
        ([id, r]) =>
          id === String(r.id) &&
          /^[1-9]\d{0,8}$/.test(id) &&
          r.tipo === 'painel_atendimento' &&
          r.guildId === this.config.guildId &&
          r.status === 'aberto' &&
          r.canal === channelId,
      )?.[1];
      record ??= this.record('painel_atendimento', { criador: i.user.id, canal: channelId });
      return this.reply(`🛎️ Painel de atendimento: ${await this.publish(record)}`);
    });
  }
  async button(i) {
    ensure(this.acceptsButton(i), 'Esse botão não pertence a um cartão ativo do Taverneiro.');
    const cleanup = cleanupAction(i);
    await this.member(i, { cleanup });
    const [, tipo, id, action] = i.customId.split(':'),
      r = this.lookup(id, tipo);
    ensure(
      activityCommandEnabled(this.config, tipo),
      'Esta função está desativada no painel do Taverneiro.',
    );
    ensure(
      cleanup ||
        activityFunctionEnabled(
          this.config,
          { painel_atendimento: 'atendimento', destaques: 'destaque' }[tipo] ?? tipo,
        ),
      'Essa função foi pausada pela equipe.',
    );
    ensure(
      i.channel?.permissionsFor(i.member)?.has(P.ViewChannel),
      'Você precisa ter acesso ao canal do cartão.',
    );
    if (tipo === 'aventura') return this.adventures.button(i, r, action);
    if (tipo === 'painel_atendimento')
      return this.lock('atendimento:' + i.user.id, () => this.privateTicket(i));
    if (tipo === 'atendimento') {
      this.assertTicketChannel(await this.client.channels.fetch(r.canal), r);
      if (action === 'encerrar')
        return this.closeTicket(i, r, 'Encerrado pelo botão do atendimento.');
      this.staff(i);
      ensure(r.status === 'aberto', 'Este atendimento foi encerrado.');
      ensure(
        !r.responsavel || r.responsavel === i.user.id,
        'Outra pessoa da equipe já assumiu este atendimento.',
      );
      r.responsavel = i.user.id;
      r.situacao = 'em atendimento';
    } else if (tipo === 'grupo') {
      this.upgrades.groups.init(r);
      if (action === 'encerrar') {
        this.owner(i, r);
        throw new UserError(
          'Use o botão pelo Discord para informar o motivo, ou /grupo encerrar motivo.',
        );
      }
      const result =
        action === 'entrar'
          ? await this.upgrades.groups.join(r, i.user.id)
          : await this.upgrades.groups.leave(r, i.user.id);
      return this.reply(result);
    } else if (tipo === 'campeonato') {
      if (action === 'encerrar') {
        this.owner(i, r);
        ensure(r.status === 'aberto', 'Este grupo já foi encerrado.');
        r.status = 'concluido';
        r.encerradoEm = this.now();
      } else {
        ensure(action === 'sair' || this.now() < r.inicio, 'O horário de inscrição terminou.');
        const answer = roster(r, i.user.id, action, { promote: this.now() < r.inicio });
        if (tipo === 'grupo' && activityFunctionEnabled(this.config, 'grupo'))
          for (const id of r.inscritos) this.achievement(id, 'primeiro_grupo');
        r.sujo = true;
        this.save();
        await this.publish(r);
        return this.reply(answer);
      }
    } else if (tipo === 'agenda') {
      ensure(
        r.status === 'aberto' && (action === 'nao' || this.now() < r.inicio),
        'As confirmações deste evento estão encerradas.',
      );
      r.presencas[i.user.id] = action;
      if (action === 'sim') this.achievement(i.user.id, 'primeiro_evento');
    } else if (tipo === 'quiz') {
      answerQuiz(r, i.user.id, action.slice(1), this.now());
      this.save();
      return this.reply(
        '🧩 Resposta registrada! O resultado será revelado ao encerrar a pergunta.',
      );
    } else
      castVote(
        r,
        i.user.id,
        r.opcoes.find((option, idx) => (option.botao ?? idx) === Number(action.slice(1)))?.id,
        this.now(),
      );
    r.sujo = true;
    this.save();
    await this.publish(r);
    return this.reply('✅ Participação atualizada no cartão.');
  }
  async handle(i) {
    const cleanup = cleanupAction(i);
    if (!i.isButton())
      ensure(
        isCommandEnabled(this.config, i.commandName),
        'Este comando e sua função estão desativados no painel do Taverneiro.',
      );
    ensure(
      cleanup || this.cfg.ativo || ['taverna', 'diagnostico'].includes(i.commandName),
      'Os módulos de participação estão pausados pela equipe.',
    );
    if (i.isButton())
      return this.lock('registro:' + i.customId.split(':')[2], () => this.button(i));
    ensure(activityCommandNames.has(i.commandName), 'Função de comunidade não encontrada.');
    ensure(
      cleanup || activityFunctionEnabled(this.config, i.commandName),
      'Essa função foi pausada pela equipe.',
    );
    const code = i.options.getString?.('codigo'),
      key =
        i.commandName === 'taverna'
          ? 'configuracao'
          : i.commandName === 'atendimento' && !code
            ? 'atendimento:' + i.user.id
            : code
              ? `codigo:${i.commandName}:${code}`
              : `${i.commandName}:${i.user.id}`;
    return this.lock(key, async () => {
      if (!['taverna', 'diagnostico'].includes(i.commandName)) await this.member(i, { cleanup });
      const input = activityCodeInteraction(i, this.data, this.config.guildId);
      if (code)
        return this.lock('registro:' + input.options.getString('codigo'), () =>
          commandModules.get(input.commandName).execute(input, this),
        );
      return commandModules.get(input.commandName).execute(input, this);
    });
  }
  start() {
    if (!this.stopped) return;
    this.stopped = false;
    this.track(this.tick());
    this.timer = setInterval(() => this.track(this.tick()), 30000);
    this.timer.unref();
  }
  async tick() {
    if (this.busy || this.stopped || !this.cfg.ativo || !this.client.isReady()) return;
    this.busy = true;
    try {
      await activityTick(this);
    } finally {
      this.busy = false;
    }
  }
  async stop() {
    this.stopped = true;
    clearInterval(this.timer);
    while (this.tasks.size || this.locks.size)
      await Promise.allSettled([...this.tasks, ...this.locks.values()]);
  }
}
