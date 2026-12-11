import { notificationCodeText } from './activity-codes.js';
/** Fluxos persistidos de participação. Botões privados pertencem ao destinatário e à mensagem registrada. */
import { randomBytes, createHash } from 'node:crypto';
import { MessageFlags, PermissionFlagsBits as P, Events } from 'discord.js';
import { ensure } from './activities-core.js';
import { plain, stamp } from './activities-cards.js';
import { isCommandEnabled } from './command-visibility.js';
import { activityFunctionEnabled } from './panel-settings.js';
import { migrateUpgrades, newUpgradeData, groupAdvertisementChannels } from './upgrade-settings.js';
import { actionButtons, actionForm, field } from './upgrade-ui.js';
import { GroupService } from './group-service.js';
import { FeatureExtensions } from './feature-extensions.js';
const token = () => randomBytes(12).toString('hex');
export class CommunityUpgrades {
  constructor(s) {
    this.s = s;
    migrateUpgrades(s.config);
    s.data.melhorias ??= newUpgradeData();
    // Uma criação interrompida por desligamento pode ser retomada no ciclo normal.
    for (const r of Object.values(s.data.registros))
      if (r.tipo === 'grupo' && r.preparando) {
        r.preparando = false;
        r.erroSala = true;
      }
    this.groups = new GroupService(this);
    this.features = new FeatureExtensions(this);
    s.client.on(Events.GuildRoleUpdate, (_before, role) => {
      if (role.guild.id !== s.config.guildId || !s.cfg.cargosEquipe.includes(role.id)) return;
      for (const r of Object.values(s.data.registros))
        if (r.tipo === 'grupo' && r.sala) r.vozSuja = true;
      try {
        s.save();
      } catch (e) {
        s.recordFailure('grupo_cargos', e);
      }
    });
    s.client.on(Events.VoiceStateUpdate, (a, b) => {
      if (!s.stopped && this.enabled('grupo'))
        s.track(this.groups.voiceEvent(a, b).catch((e) => s.recordFailure('grupo_voz', e)));
    });
  }
  get cfg() {
    return this.s.config.melhorias;
  }
  get data() {
    return this.s.data.melhorias;
  }
  enabled(func) {
    return (
      this.s.cfg.ativo &&
      isCommandEnabled(this.s.config, func) &&
      (func === 'xp'
        ? this.s.config.xp?.ativo !== false
        : activityFunctionEnabled(this.s.config, func))
    );
  }
  async isStaffId(id) {
    const guild = this.s.client.guilds.cache.get(this.s.config.guildId);
    const member = await guild.members.fetch(id);
    return (
      member.permissions.has(P.ManageGuild) ||
      this.s.cfg.cargosEquipe.some((r) => member.roles.cache.has(r))
    );
  }
  async notify(key, user, func, content, options = {}) {
    return this.queueAction(key, user, func, options.record ?? '', [], content, options);
  }
  async queueAction(
    key,
    user,
    func,
    record,
    actions,
    content,
    { generation, expires = this.s.now() + 7 * 86400000, details = {} } = {},
  ) {
    let job = this.data.entregas[key];
    if (!job) {
      job = {
        key,
        token: token(),
        user,
        func,
        record,
        generation,
        actions,
        content: content.slice(0, 3900),
        expires,
        details,
        criado: this.s.now(),
        tentativas: 0,
      };
      this.data.entregas[key] = job;
      this.data.acoes[job.token] = key;
      this.s.save();
    }
    return job;
  }
  async notifyStaff(func, content, record) {
    const g = this.s.client.guilds.cache.get(this.s.config.guildId);
    if (!g) return;
    const channelId = this.cfg.grupos.canalEquipeId;
    if (channelId) {
      try {
        const ch = await this.s.client.channels.fetch(channelId);
        const roles = await g.roles.fetch();
        const privateRoom =
          ch.guildId === g.id &&
          ch.type === 0 &&
          [...roles.values()].every(
            (role) =>
              role.permissions.any([
                P.Administrator,
                P.ManageGuild,
                P.ManageMessages,
                P.ModerateMembers,
              ]) || !ch.permissionsFor(role)?.has(P.ViewChannel),
          );
        const memberLeak = ch.permissionOverwrites.cache.some(
          (ow) => ow.type === 1 && ow.id !== this.s.client.user.id && ow.allow.has(P.ViewChannel),
        );
        if (privateRoom && !memberLeak) {
          const key = `staff:${func}:${record}:${createHash('sha256').update(content).digest('hex').slice(0, 12)}`;
          const j = this.data.entregas[key];
          if (!j) {
            this.data.entregas[key] = {
              token: token(),
              key,
              func,
              user: g.ownerId,
              record,
              actions: [],
              content,
              expires: this.s.now() + 86400000,
              enviado: this.s.now(),
            };
            this.s.save();
            await ch.send(this.s.view('🛡️ Acompanhamento da equipe', content));
          }
          return;
        }
      } catch (e) {
        this.s.recordFailure('aviso_equipe', e);
      }
    }
    await this.notify(
      `equipe:${func}:${record}:${createHash('sha256').update(content).digest('hex').slice(0, 12)}`,
      g.ownerId,
      func,
      content,
      { record },
    );
  }
  validJob(j) {
    if (j.respondido || j.expires <= this.s.now() || j.cancelado) return false;
    const r = this.s.data.registros[j.record];
    if (j.func === 'grupo') {
      if (!r || (j.generation !== undefined && r.geracao !== j.generation)) return false;
      if (j.details?.organizador && r.criador !== j.user) return false;
      if (j.details?.minutes && (r.confirmacao || r.status !== 'aberto')) return false;
      if (j.details?.reserva && r.reservas?.[j.user]?.token !== j.details.reserva) return false;
      if (j.details?.presencaGrupo && !this.groups.attendance.valid(r, j.user, j.details.presencaGrupo)) return false;
    }
    if (j.func === 'mentor' && j.generation !== undefined) {
      const r = this.s.data.pedidosMentoria[j.record];
      if (
        r?.status !== 'aceito' ||
        r.sessao?.geracao !== j.generation ||
        r.sessao.status !== 'proposta'
      )
        return false;
    }
    if (j.func === 'campeonato' && j.details?.confronto) {
      const m = r?.rodadas?.at(-1)?.find((m) => m.id === j.details.confronto);
      if (r?.status !== 'andamento' || !m || m.vencedor || m.prazo !== j.details.prazo)
        return false;
    }
    return true;
  }
  async deliver() {
    for (const j of Object.values(this.data.entregas)) {
      if (j.enviado || !this.enabled(j.func) || !this.validJob(j) || j.proxima > this.s.now())
        continue;
      j.tentativas++;
      j.proxima = this.s.now() + Math.min(900000, 60000 * 2 ** Math.min(j.tentativas, 4));
      this.s.save();
      try {
        const g = this.s.client.guilds.cache.get(this.s.config.guildId),
          m = await g.members.fetch(j.user);
        if (!this.enabled(j.func) || !this.validJob(j) || m.user.bot || m.pending) continue;
        const payload = {
          ...this.s.view('🍻 Taverneiro', notificationCodeText(this.s.data, j)),
          components: j.actions.length ? actionButtons(j.token, j.actions) : [],
        };
        const msg = await this.s.dm(j.user, payload, 'up:' + j.token);
        j.mensagem = msg.id;
        j.canal = msg.channelId ?? msg.channel?.id;
        j.enviado = this.s.now();
        this.s.save();
      } catch (e) {
        this.s.recordFailure('notificacao_privada', e);
        if (e.code === 50007 || j.tentativas >= 5) {
          j.cancelado = true;
          this.s.save();
          if (!j.key.startsWith('equipe:'))
            await this.notifyStaff(
              j.func,
              `Uma mensagem privada de ${j.func} não pôde ser entregue ao membro <@${j.user}>. Registro: ${j.record || 'pessoal'}. O membro pode consultar os comandos na central.`,
              j.record,
            );
        }
      }
    }
  }
  recognizes(i) {
    return (
      /^(up:|uf:|gp:)/.test(i.customId ?? '') ||
      (i.isButton?.() && i.customId?.startsWith('ativ:grupo:') && i.customId.endsWith(':encerrar'))
    );
  }
  async handle(i) {
    const s = this.s;
    if (i.customId.startsWith('gp:')) return this.publicJoin(i);
    if (i.customId.startsWith('ativ:grupo:')) {
      ensure(s.acceptsButton(i), 'Este cartão não corresponde ao grupo registrado.');
      await s.member(i);
      ensure(this.enabled('grupo'), 'A função de grupos está pausada.');
      const r = s.lookup(i.customId.split(':')[2], 'grupo');
      s.owner(i, r);
      return this.openForm(
        i,
        { func: 'grupo', record: r.id, generation: r.geracao, user: i.user.id },
        'encerrar',
      );
    }
    const modal = i.customId.startsWith('uf:');
    ensure(modal ? i.isModalSubmit?.() : i.isButton?.(), 'Tipo de interação inválido.');
    const id = i.customId.split(':')[1];
    const j = modal ? this.data.formularios[id] : this.data.entregas[this.data.acoes[id]];
    ensure(
      j && j.user === i.user.id && j.expires > s.now(),
      'Esta ação expirou ou pertence a outra pessoa.',
    );
    ensure(this.enabled(j.func), 'Esta função está pausada no painel.');
    const guild = s.client.guilds.cache.get(s.config.guildId),
      member = await guild.members.fetch(i.user.id);
    ensure(
      !member.user.bot && !member.pending && !member.isCommunicationDisabled?.(),
      'Conclua as regras e verifique seu acesso ao servidor.',
    );
    if (!modal)
      ensure(
        i.message?.id === j.mensagem &&
          i.channelId === j.canal &&
          i.message?.author?.id === s.client.user.id,
        'Use o botão na mensagem original enviada pelo Taverneiro.',
      );
    if (modal && j.origem) {
      const origin = this.data.entregas[this.data.acoes[j.origem]];
      ensure(
        origin && !origin.respondido && !origin.cancelado,
        'A solicitação original já foi respondida ou cancelada.',
      );
    }
    const action = modal ? j.action : i.customId.split(':')[2];
    ensure(modal || j.actions.some((a) => a[0] === action), 'Ação indisponível.');
    const r = s.data.registros[j.record];
    if (j.func === 'grupo')
      ensure(
        r && r.geracao === j.generation,
        'O grupo mudou de horário ou foi encerrado. Consulte o cartão atual.',
      );
    if (!modal && ['reagendar', 'encerrar', 'avaliar'].includes(action))
      return this.openForm(i, j, action);
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const lock = 'registro:' + j.record;
    const result = await s.lock(lock, async () => {
      ensure(!j.respondido, 'Esta resposta já foi registrada.');
      ensure(this.enabled(j.func), 'Esta função foi pausada.');
      if (modal && j.origem)
        ensure(
          !this.data.entregas[this.data.acoes[j.origem]]?.respondido,
          'A solicitação já foi respondida.',
        );
      let result;
      if (j.func === 'grupo') {
        ensure(r.geracao === j.generation, 'O grupo foi alterado.');
        this.groups.init(r);
        if (j.details?.presencaGrupo)
          result = await this.groups.attendance.respond(r, i.user.id, j.details.presencaGrupo, action === 'presenca_sim');
        else if (action === 'manter' || action === 'volto')
          result = await this.groups.keep(r, i.user.id);
        else if (action === 'reagendar')
          result = await this.groups.reschedule(
            r,
            i.user.id,
            field(i, 'horario'),
            field(i, 'motivo'),
          );
        else if (action === 'encerrar')
          result = await this.groups.finish(r, i.user.id, field(i, 'motivo'));
        else if (action === 'aceitar' || action === 'novo_sim') {
          if (r.espera.includes(i.user.id) && r.reinteresse) delete r.reinteresse[i.user.id];
          result = r.espera.includes(i.user.id)
            ? 'Interesse no novo horário confirmado. Sua posição na fila está preservada.'
            : await this.groups.confirm(r, i.user.id);
        } else result = await this.groups.leave(r, i.user.id);
      } else result = await this.features.action(i, j, action);
      j.respondido = s.now();
      if (modal && j.origem && this.data.acoes[j.origem])
        this.data.entregas[this.data.acoes[j.origem]].respondido = s.now();
      s.save();
      return result;
    });
    return i.editReply(s.reply(result));
  }
  async openForm(i, j, action) {
    if (j.func === 'grupo') {
      const r = this.s.lookup(j.record, 'grupo');
      ensure(
        r.criador === i.user.id || (await this.isStaffId(i.user.id)),
        'Somente organizador ou equipe.',
      );
      ensure(['aberto', 'em_jogo'].includes(r.status), 'O grupo já foi encerrado.');
      if (action === 'reagendar')
        ensure((r.reagendamentos ?? 0) < 1, 'O único reagendamento já foi utilizado.');
    }
    const id = token();
    this.data.formularios[id] = {
      ...structuredClone(j),
      token: id,
      origem: j.token,
      action,
      respondido: null,
      expires: this.s.now() + 15 * 60000,
    };
    this.s.save();
    const fields =
      action === 'reagendar'
        ? [
            ['horario', 'Novo horário de Brasília', 16, true, 'AAAA-MM-DD HH:MM'],
            ['motivo', 'Motivo compartilhado com o grupo', 300],
          ]
        : action === 'avaliar'
          ? [
              ['nota', 'Nota de 1 a 5', 1],
              ['comentario', 'Comentário opcional para a equipe', 500, false],
            ]
          : [['motivo', 'Motivo compartilhado com o grupo', 300]];
    return i.showModal(
      actionForm(
        id,
        action === 'reagendar'
          ? 'Reagendar — disponível uma única vez'
          : action === 'avaliar'
            ? 'Avalie o atendimento'
            : 'Encerrar grupo',
        fields,
      ),
    );
  }
  async publicJoin(i) {
    const [, id, gen, action] = i.customId.split(':'),
      r = this.s.lookup(id, 'grupo');
    const publication = r.divulgacoes ? r.divulgacoes[i.channelId] : r.divulgacao;
    ensure(
      action === 'entrar' &&
        r.geracao === Number(gen) &&
        publication?.mensagem === i.message?.id &&
        publication?.canal === i.channelId &&
        groupAdvertisementChannels(this.cfg.grupos).includes(i.channelId) &&
        i.guildId === this.s.config.guildId &&
        i.message.author.id === this.s.client.user.id,
      'Este aviso não corresponde ao grupo atual.',
    );
    ensure(this.enabled('grupo'), 'Grupos pausados.');
    await this.s.member(i);
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    return i.editReply(
      this.s.reply(await this.s.lock('registro:' + id, () => this.groups.join(r, i.user.id))),
    );
  }
  async tick() {
    for (const j of Object.values(this.data.entregas))
      if (
        j.details?.alertarEm &&
        j.details.alertarEm <= this.s.now() &&
        !j.respondido &&
        !j.equipeAvisada &&
        this.enabled(j.func) &&
        this.validJob(j)
      ) {
        await this.notifyStaff(
          j.func,
          `O organizador não respondeu à pergunta após sair da sala do grupo ${j.record}. A sala continua ativa; confira com os participantes.`,
          j.record,
        );
        j.equipeAvisada = true;
        this.s.save();
      }
    if (this.enabled('grupo')) await this.groups.tick();
    await this.features.tick();
    await this.deliver();
  }
}
