/** Salas reservadas a grupos. IDs e categoria persistidos impedem agir sobre salas alheias. */
import { ChannelType, PermissionFlagsBits as P } from 'discord.js';
import { ensure } from './activities-core.js';
import { stamp } from './activities-cards.js';
export class GroupVoice {
  constructor(up) {
    this.up = up;
    this.s = up.s;
  }
  openingAt(r) {
    const configured = this.up.cfg.grupos.salaAntecedenciaMinutos ?? 30;
    const minutes = Number.isSafeInteger(configured) && configured >= 0 && configured <= 1440 ? configured : 30;
    return Number.isFinite(r.inicio) ? r.inicio - minutes * 60000 : null;
  }
  ready(r) {
    const at = this.openingAt(r);
    return ['aberto', 'em_jogo'].includes(r.status) && (r.status === 'em_jogo' || (at !== null && this.s.now() >= at));
  }
  async guild() {
    const guild = this.s.client.guilds.cache.get(this.s.config.guildId);
    ensure(guild, 'A comunidade está indisponível.');
    const me = guild.members.me ?? (await guild.members.fetchMe());
    ensure(me.permissions.has([P.ManageChannels, P.ManageRoles, P.MoveMembers]),
      'Para salas de grupos, permita ao Taverneiro Gerenciar canais, Gerenciar permissões e Mover membros.');
    return guild;
  }
  async category(guild, preferred = '') {
    const categoryId = preferred || await this.s.lock('categoria-grupos', async () => {
      if (this.up.cfg.grupos.categoriaId) return this.up.cfg.grupos.categoriaId;
      ensure(this.up.enabled('grupo'), 'Grupos pausados no painel.');
      const category = await guild.channels.create({ name: '⚔️ GRUPOS DA TAVERNA', type: ChannelType.GuildCategory,
        reason: 'Categoria de salas dos grupos do Taverneiro' });
      this.up.cfg.grupos.categoriaId = category.id; this.s.configStore.save(); return category.id;
    });
    const category = await this.s.client.channels.fetch(categoryId);
    ensure(category?.guildId === this.s.config.guildId && category.type === ChannelType.GuildCategory,
      'Escolha uma categoria válida para os grupos no painel.');
    return category;
  }
  async crew(guild) {
    const ids = [];
    for (const id of this.s.cfg.cargosEquipe ?? []) {
      const role = await guild.roles.fetch(id);
      if (
        role &&
        id !== guild.id &&
        role.permissions.any([P.Administrator, P.ManageGuild, P.ManageMessages, P.ModerateMembers])
      )
        ids.push(id);
    }
    return ids;
  }
  async ensureRoom(r) {
    ensure(this.up.enabled('grupo'), 'Grupos pausados no painel.');
    if (!this.up.cfg.grupos.salas || !['aberto', 'em_jogo'].includes(r.status)) return null;
    const s = this.s;
    if (r.sala) {
      const ch = await s.client.channels.fetch(r.sala).catch((e) => {
        if (e.code === 10003) return null;
        throw e;
      });
      if (ch) {
        ensure(
          this.owned(ch, r),
          'A sala do grupo mudou de categoria ou servidor. Peça à equipe para revisar.',
        );
        return ch;
      }
      r.sala = null;
    }
    if (!this.ready(r)) {
      r.salaAgendadaPara = this.openingAt(r); r.sujo = true; s.save(); return null;
    }
    const guild = await this.guild(), category = await this.category(guild, r.salaEspera ? r.salaEsperaCategoria : ''), categoryId = category.id;
    const allowed = new Set([...r.inscritos, s.client.user.id]);
    const crew = await this.crew(guild);
    const overwrites = [
      { id: s.config.guildId, deny: [P.ViewChannel, P.Connect] },
      ...Array.from(allowed, (id) => ({
        id,
        allow: [
          P.ViewChannel,
          P.Connect,
          P.Speak,
          ...(id === s.client.user.id ? [P.ManageChannels, P.ManageRoles, P.MoveMembers] : []),
        ],
      })),
      ...crew
        .filter((id) => !allowed.has(id))
        .map((id) => ({ id, allow: [P.ViewChannel, P.Connect, P.Speak] })),
    ];
    ensure(this.up.enabled('grupo'), 'Grupos pausados no painel.');
    const ch = await guild.channels.create({
      name: `🎮 ${r.jogo}`.slice(0, 90),
      type: ChannelType.GuildVoice,
      parent: categoryId,
      userLimit: r.capacidade,
      permissionOverwrites: overwrites,
      reason: 'Sala reservada aos participantes confirmados do grupo',
    });
    r.sala = ch.id;
    r.salaCategoria = categoryId;
    r.salaCriada = true;
    r.salaAgendadaPara = null;
    r.salaMovimentosPendentes = [...r.inscritos];
    r.vozSuja = true; r.sujo = true;
    s.save();
    return ch;
  }
  owned(ch, r) {
    return (
      r.salaCriada &&
      ch.id === r.sala &&
      ch.guildId === this.s.config.guildId &&
      ch.type === ChannelType.GuildVoice &&
      ch.parentId === r.salaCategoria
    );
  }
  async sync(r) {
    if (!this.up.enabled('grupo') || !r.sala) return;
    const ch = await this.s.client.channels.fetch(r.sala).catch((e) => {
      if (e.code === 10003) return null;
      throw e;
    });
    if (!ch) return;
    ensure(this.owned(ch, r), 'A sala não corresponde ao grupo salvo.');
    return this.syncPermissions(ch, r.inscritos, r.capacidade);
  }
  async syncPermissions(ch, participants, capacity = 0) {
    const allowed = new Set(participants);
    const crew = new Set(await this.crew(ch.guild));
    ensure(new Set([this.s.config.guildId, this.s.client.user.id, ...allowed, ...crew]).size <= 100,
      'A fila excede o limite de permissões do Discord para esta sala.');
    for (const ow of ch.permissionOverwrites.cache.values())
      if (
        ow.id !== this.s.config.guildId &&
        ow.id !== this.s.client.user.id &&
        (ow.type === 1 ? !allowed.has(ow.id) : !crew.has(ow.id))
      ) {
        if (!this.up.enabled('grupo')) return;
        await ch.permissionOverwrites.delete(ow.id, 'Participante sem vaga confirmada neste grupo');
      }
    if (!this.up.enabled('grupo')) return;
    await ch.permissionOverwrites.edit(this.s.config.guildId, {
      ViewChannel: false,
      Connect: false,
    });
    for (const id of crew)
      await ch.permissionOverwrites.edit(id, { ViewChannel: true, Connect: true, Speak: true });
    for (const id of allowed)
      await ch.permissionOverwrites.edit(id, { ViewChannel: true, Connect: true, Speak: true });
    for (const member of ch.members.values())
      if (
        !member.user.bot &&
        !allowed.has(member.id) &&
        !member.permissions.has(P.Administrator) &&
        ![...crew].some((id) => member.roles.cache.has(id))
      )
        await member.voice.disconnect('Vaga não confirmada neste grupo');
    if (!this.up.enabled('grupo')) return;
    await ch.setUserLimit(capacity);
    return ch;
  }
  waiting(r) {
    return [...new Set([...r.espera, ...Object.keys(r.reservas), ...Object.keys(r.reconfirmacoes)])]
      .filter(id => !r.inscritos.includes(id));
  }
  ownedWaiting(ch, r) {
    return r.salaEsperaCriada && ch?.id === r.salaEspera && ch.guildId === this.s.config.guildId &&
      ch.type === ChannelType.GuildVoice && ch.parentId === r.salaEsperaCategoria;
  }
  async syncWaiting(r) {
    const waiting = this.waiting(r);
    if (!waiting.length || !['aberto', 'em_jogo'].includes(r.status) ||
        !this.up.cfg.grupos.salas || this.up.cfg.grupos.salaEsperaAutomatica === false) {
      await this.cleanupWaiting(r); return null;
    }
    ensure(this.up.enabled('grupo'), 'Grupos pausados no painel.');
    const guild = await this.guild();
    let ch = r.salaEspera ? await this.s.client.channels.fetch(r.salaEspera).catch(error => {
      if (error.code === 10003) return null; throw error;
    }) : null;
    if (ch) ensure(this.ownedWaiting(ch, r), 'A sala de espera não corresponde ao grupo salvo.');
    else {
      const category = await this.category(guild, r.sala ? r.salaCategoria : '');
      const crew = await this.crew(guild), allowed = new Set([...waiting, this.s.client.user.id]);
      const overwrites = [{ id: this.s.config.guildId, deny: [P.ViewChannel, P.Connect] },
        ...Array.from(allowed, id => ({ id, allow: [P.ViewChannel, P.Connect, P.Speak,
          ...(id === this.s.client.user.id ? [P.ManageChannels, P.ManageRoles, P.MoveMembers] : [])] })),
        ...crew.filter(id => !allowed.has(id)).map(id => ({ id, allow: [P.ViewChannel, P.Connect, P.Speak] }))];
      ensure(overwrites.length <= 100, 'A fila excede o limite de permissões da sala de espera. Peça à equipe para revisar.');
      ensure(this.up.enabled('grupo'), 'Grupos pausados no painel.');
      ch = await guild.channels.create({ name: `⏳ Fila · ${r.jogo}`.slice(0, 90),
        type: ChannelType.GuildVoice, parent: category.id, userLimit: 0,
        permissionOverwrites: overwrites, reason: 'Sala temporária para a fila do grupo' });
      r.salaEspera = ch.id; r.salaEsperaCategoria = category.id; r.salaEsperaCriada = true;
      r.sujo = true; this.s.save();
    }
    for (const member of ch.members.values())
      if (r.inscritos.includes(member.id) && member.voice.channelId === ch.id) await this.move(r, member.id);
    const awaitingMain = [...ch.members.values()].filter(member => r.inscritos.includes(member.id)).map(member => member.id);
    await this.syncPermissions(ch, [...waiting, ...awaitingMain]);
    return ch;
  }
  async moveWaiting(r, id, room = null) {
    const ch = room ?? await this.syncWaiting(r);
    if (!ch) return 'Sua posição na fila foi preservada.';
    const member = await ch.guild.members.fetch(id);
    ensure(this.up.enabled('grupo') && this.waiting(r).includes(id), 'A posição na fila mudou.');
    if (!member.voice.channelId) return `Você está na fila. Entre em <#${ch.id}> para aguardar.`;
    if (member.voice.channelId !== ch.id)
      await member.voice.setChannel(ch, 'Participante aguardando uma vaga neste grupo');
    return `Você está na fila, em <#${ch.id}>. A entrada na sala do grupo depende de aceitar uma vaga.`;
  }
  async cleanupWaiting(r) {
    if (!this.up.enabled('grupo') || !r.salaEspera) return;
    if (this.waiting(r).length && ['aberto', 'em_jogo'].includes(r.status) &&
        this.up.cfg.grupos.salas && this.up.cfg.grupos.salaEsperaAutomatica !== false) return;
    const ch = await this.s.client.channels.fetch(r.salaEspera).catch(error => {
      if (error.code === 10003) return null; throw error;
    });
    if (ch) {
      ensure(this.ownedWaiting(ch, r), 'A sala de espera não corresponde ao grupo salvo.');
      for (const member of ch.members.values()) {
        if (member.voice.channelId !== ch.id) continue;
        if (this.up.cfg.grupos.salas && r.inscritos.includes(member.id) && ['aberto', 'em_jogo'].includes(r.status)) {
          await this.move(r, member.id);
          if (member.voice.channelId === ch.id) return; // Não desconectar quem aguarda a abertura da sala principal.
        }
        else await member.voice.disconnect('A fila deste grupo foi encerrada');
      }
      ensure(this.up.enabled('grupo'), 'Grupos pausados no painel.');
      await ch.delete('Fila do grupo encerrada ou sem participantes aguardando');
    }
    r.salaEspera = null; r.salaEsperaCriada = false; r.salaEsperaCategoria = null; r.sujo = true; this.s.save();
  }
  async movePending(r) {
    if (!r.salaMovimentosPendentes?.length || !this.up.enabled('grupo')) return;
    const ch = await this.sync(r);
    if (!ch) return;
    const pending = [];
    for (const id of r.salaMovimentosPendentes) {
      if (!r.inscritos.includes(id)) continue;
      const memberships = Object.values(this.s.data.registros).filter(other => other.tipo === 'grupo' &&
        ['aberto', 'em_jogo'].includes(other.status) && ((other.inscritos ?? []).includes(id) ||
          (other.espera ?? []).includes(id) || other.reservas?.[id] || other.reconfirmacoes?.[id]));
      if (memberships.length > 1) continue;
      try { await this.move(r, id, ch); }
      catch (error) { pending.push(id); this.s.recordFailure('grupo_voz', error); }
    }
    r.salaMovimentosPendentes = pending; this.s.save();
  }
  async move(r, id, readyRoom = null) {
    const ch = readyRoom ?? await this.ensureRoom(r);
    if (!ch) return this.up.cfg.grupos.salas && this.openingAt(r) !== null
      ? `Sua vaga está confirmada. A sala de voz está programada para ${stamp(this.openingAt(r))}.`
      : 'Sala de voz desativada no painel.';
    ensure(this.owned(ch, r), 'A sala não corresponde ao grupo salvo.');
    if (!readyRoom) await this.sync(r);
    const guild = ch.guild,
      member = await guild.members.fetch(id);
    ensure(
      this.up.enabled('grupo') &&
        r.inscritos.includes(id) &&
        ['aberto', 'em_jogo'].includes(r.status),
      'A vaga ou a função mudou antes da movimentação.',
    );
    if (!member.voice.channelId)
      return `Sua vaga está confirmada. Entre em <#${ch.id}> para participar.`;
    ensure(
      ch.permissionsFor(member)?.has([P.ViewChannel, P.Connect]),
      'A vaga está confirmada, mas falta acesso à sala. Avise a equipe.',
    );
    if (member.voice.channelId !== ch.id)
      await member.voice.setChannel(ch, 'Participante aceitou a vaga no grupo');
    return `Vaga confirmada. Você foi movido para <#${ch.id}>.`;
  }
  async cleanup(r) {
    if (!this.up.enabled('grupo') || !r.sala || !['concluido', 'cancelado'].includes(r.status))
      return;
    const ch = await this.s.client.channels.fetch(r.sala).catch((e) => {
      if (e.code === 10003) return null;
      throw e;
    });
    if (!ch) {
      r.sala = null;
      this.s.save();
      return;
    }
    if (!this.owned(ch, r) || ch.members.some((m) => !m.user.bot)) return;
    if (!this.up.enabled('grupo')) return;
    await ch.delete('Grupo encerrado e sala sem participantes humanos');
    r.sala = null;
    r.sujo = true;
    this.s.save();
  }
}
