import { publicCode } from './activity-codes.js';
/** Grupos com reserva de vaga, confirmação explícita e uma única mudança de horário. */
import { randomBytes, createHash } from 'node:crypto';
import { ensure, parseBrasilia } from './activities-core.js';
import { plain, stamp, mention, activityCard } from './activities-cards.js';
import { GroupVoice } from './group-voice.js';
import { groupAdvertisementChannels } from './upgrade-settings.js';
import { groupAdvertisementSlot } from './group-advertisements.js';
import { GroupAttendance } from './group-attendance.js';
const live = (r) => ['aberto', 'em_jogo'].includes(r.status);
export class GroupService {
  constructor(up) {
    this.up = up;
    this.s = up.s;
    this.voice = new GroupVoice(up);
    this.attendance = new GroupAttendance(this);
  }
  init(r) {
    r.versaoGrupo = 3;
    r.geracao ??= 0;
    r.reagendamentos ??= 0;
    r.reservas ??= {};
    r.reconfirmacoes ??= {};
    r.inscritos ??= [];
    r.espera ??= [];
    const opening = this.up.cfg.grupos.salas && !r.sala && live(r) ? this.voice.openingAt(r) : null;
    if (r.salaAgendadaPara !== opening) { r.salaAgendadaPara = opening; r.sujo = true; }
    if (!r.divulgacoes) {
      r.divulgacoes = {};
      if (r.divulgacao?.canal && r.divulgacao?.mensagem)
        r.divulgacoes[r.divulgacao.canal] = { ...r.divulgacao,
          slot: groupAdvertisementSlot(r, this.up.cfg.grupos, r.ultimaDivulgacao)?.key };
    }
    return r;
  }
  reserved(r) {
    return Object.keys(r.reservas).length + Object.keys(r.reconfirmacoes).length;
  }
  free(r) {
    return Math.max(0, r.capacidade - r.inscritos.length - this.reserved(r));
  }
  deadline(r, reconfirm = false) {
    return r.status === 'em_jogo' || this.s.now() >= r.inicio
      ? this.s.now() + 5 * 60000
      : Math.min(
          this.s.now() +
            (reconfirm
              ? this.up.cfg.grupos.reconfirmarSegundos
              : this.up.cfg.grupos.antesSegundos) *
              1000,
          r.inicio + 5 * 60000,
        );
  }
  info(r) {
    return `**Game:** ${plain(r.jogo)}\n**Organizador:** ${mention(r.criador)}\n**Horário:** ${stamp(r.inicio)}\n**Confirmados:** ${r.inscritos.map(mention).join(', ') || 'Nenhum'}\n**Na fila:** ${r.espera.map(mention).join(', ') || 'Ninguém'}\n**Reagendamento utilizado:** ${r.reagendamentos} de 1`;
  }
  async create(i) {
    const s = this.s,
      o = i.options;
    s.quota(s.data.registros, i.user.id, 3, (r) => r.tipo === 'grupo' && live(r));
    await s.channel('grupos', i.guild);
    const r = this.init(
      s.record('grupo', {
        criador: i.user.id,
        jogo: o.getString('jogo', true),
        inicio: parseBrasilia(o.getString('horario', true), s.now()),
        capacidade: o.getInteger('vagas', true),
        detalhes: o.getString('detalhes') ?? '',
        inscritos: [i.user.id],
        espera: [],
        preparando: true,
      }),
    );
    try {
      await this.voice.ensureRoom(r);
      r.preparando = false;
      s.save();
    } catch (e) {
      r.preparando = false;
      r.erroSala = true;
      s.save();
      throw e;
    }
    s.achievement(i.user.id, 'primeiro_grupo');
    return s.reply(`⚔️ Grupo criado: ${await s.publish(r)}`);
  }
  async join(r, id) {
    this.init(r);
    ensure(live(r), 'As inscrições deste grupo foram encerradas.');
    if (r.inscritos.includes(id)) return 'Você já está confirmado neste grupo.';
    if (r.reservas[id] || r.reconfirmacoes[id])
      return 'Você tem uma vaga reservada. Responda ao convite privado; se a DM não chegou, use /grupo confirmar.';
    if (r.espera.includes(id)) return 'Você já está na fila. Aguarde sua vez.';
    if (!r.espera.length && this.free(r) > 0) {
      r.inscritos.push(id);
      r.vozSuja = true;
      if (this.s.now() >= r.inicio) this.attendance.accepted(r, id);
      this.s.save();
      await this.attendance.tick(r);
      this.s.achievement(id, 'primeiro_grupo');
      await this.s.publish(r);
      try {
        return await this.voice.move(r, id);
      } catch (e) {
        this.s.recordFailure('grupo_voz', e);
        return 'Sua vaga foi confirmada, mas não consegui mover você. Confira o acesso da sala com a equipe.';
      }
    }
    ensure(r.espera.length < 100, 'A fila chegou ao limite de 100 pessoas.');
    r.espera.push(id);
    r.vozSuja = true;
    this.s.save();
    await this.fill(r);
    await this.attendance.tick(r);
    await this.s.publish(r);
    try { return `Você entrou na fila. ${await this.voice.moveWaiting(r, id)}`; }
    catch (error) { this.s.recordFailure('grupo_fila_voz', error); return 'Você entrou na fila. A sala de espera está indisponível; sua posição foi preservada.'; }
  }
  async fill(r) {
    if (!this.up.enabled('grupo') || !live(r)) return;
    while (this.free(r) > 0 && r.espera.length) {
      const id = r.espera.shift();
      if (r.inscritos.includes(id) || r.reservas[id] || r.reconfirmacoes[id]) continue;
      const token = randomBytes(6).toString('hex'),
        expires = this.deadline(r);
      r.reservas[id] = { token, expira: expires };
      r.vozSuja = true;
      this.s.save();
      await this.up.queueAction(
        `grupo:vaga:${r.id}:${r.geracao}:${id}:${token}`,
        id,
        'grupo',
        r.id,
        [
          ['aceitar', 'Aceitar vaga e entrar'],
          ['desistir', 'Desistir'],
        ],
        `⚔️ **Sua vez na fila!**\n${this.info(r)}\n\nConfirme até ${stamp(expires)}. O convite é pessoal.`,
        { generation: r.geracao, expires, details: { reserva: token } },
      );
    }
  }
  async confirm(r, id) {
    ensure(live(r), 'Este grupo foi encerrado.');
    const pending = r.reservas[id] ?? r.reconfirmacoes[id];
    ensure(
      pending && pending.expira > this.s.now(),
      'Sua reserva não está mais disponível. Entre novamente na fila.',
    );
    delete r.reservas[id];
    delete r.reconfirmacoes[id];
    ensure(
      r.inscritos.length < r.capacidade,
      'A capacidade mudou. Peça à equipe para revisar as vagas.',
    );
    r.inscritos.push(id);
    this.attendance.accepted(r, id);
    r.vozSuja = true;
    this.s.save();
    await this.s.publish(r);
    try {
      const result = await this.voice.move(r, id);
      await this.voice.syncWaiting(r);
      return result;
    } catch (e) {
      this.s.recordFailure('grupo_voz', e);
      return 'Vaga confirmada. Não consegui mover você agora; entre na sala do grupo ou procure a equipe.';
    }
  }
  async leave(r, id) {
    ensure(
      r.criador !== id,
      'Como organizador, transfira a organização com /grupo transferir ou encerre o grupo informando o motivo.',
    );
    this.attendance.removed(r, id);
    await this.withdraw(r, id);
    return 'Sua participação foi retirada. A próxima pessoa da fila receberá a reserva.';
  }
  async withdraw(r, id) {
    r.inscritos = r.inscritos.filter((x) => x !== id);
    r.espera = r.espera.filter((x) => x !== id);
    delete r.reservas[id];
    delete r.reconfirmacoes[id];
    r.vozSuja = true;
    this.s.save();
    await this.fill(r);
    for (const operation of [() => this.voice.sync(r), () => this.voice.syncWaiting(r)])
      try { await operation(); } catch (error) { this.s.recordFailure('grupo_voz', error); }
    await this.s.publish(r);
  }
  async keep(r, id) {
    ensure(r.criador === id, 'Somente o organizador atual responde esta confirmação.');
    ensure(live(r), 'Este grupo foi encerrado.');
    r.confirmacao = { geracao: r.geracao, resposta: 'manter', data: this.s.now() };
    this.s.save();
    await this.s.publish(r);
    return 'Partida confirmada. O segundo aviso desse horário foi cancelado.';
  }
  async reschedule(r, id, when, reason) {
    ensure(
      r.criador === id || (await this.up.isStaffId(id)),
      'Somente o organizador ou a equipe pode reagendar.',
    );
    ensure(live(r), 'Este grupo foi encerrado.');
    ensure(r.reagendamentos < 1, 'O único reagendamento deste grupo já foi utilizado.');
    ensure(reason.length >= 3 && reason.length <= 300, 'Informe um motivo de 3 a 300 caracteres.');
    const start = parseBrasilia(when, this.s.now()),
      old = r.inicio,
      participants = r.inscritos.filter((x) => x !== r.criador),
      waiting = [...Object.keys(r.reservas), ...r.espera];
    r.reagendamentos = 1;
    r.geracao++;
    r.inicio = start;
    r.status = 'aberto';
    r.inicioReal = null;
    r.confirmacao = null;
    r.semRespostaAvisada = false;
    r.reservas = {};
    r.reconfirmacoes = {};
    r.inscritos = [r.criador];
    r.espera = [...new Set(waiting.filter((x) => !participants.includes(x) && x !== r.criador))];
    r.motivoReagendamento = reason;
    r.vozSuja = true;
    r.proximaVoz = null;
    this.init(r);
    for (const uid of participants)
      r.reconfirmacoes[uid] = {
        expira: this.deadline(r, true),
        token: randomBytes(6).toString('hex'),
      };
    this.s.save();
    const users = new Set([...participants, ...r.espera]);
    for (const uid of users) {
      const expires = r.reconfirmacoes[uid]?.expira ?? start;
      await this.up.queueAction(
        `grupo:reagendado:${r.id}:${r.geracao}:${uid}`,
        uid,
        'grupo',
        r.id,
        [
          ['novo_sim', 'Confirmar novo horário'],
          ['novo_nao', 'Não poderei participar'],
        ],
        `📅 **Grupo reagendado**\n${this.info(r)}\n**Horário anterior:** ${stamp(old)}\n**Motivo:** ${plain(reason)}\n${r.reconfirmacoes[uid] ? `Sua vaga tem prioridade até ${stamp(expires)}.` : 'Sua posição na fila foi preservada. Você pode confirmar interesse ou desistir.'}`,
        { generation: r.geracao, expires },
      );
    }
    await this.voice.sync(r);
    await this.voice.syncWaiting(r);
    await this.s.publish(r);
    return 'Reagendamento confirmado e participantes avisados. O limite de uma alteração foi utilizado; os lembretes serão calculados para o novo horário.';
  }
  async finish(r, id, reason, cancelled = false) {
    ensure(
      r.criador === id || (await this.up.isStaffId(id)),
      'Somente o organizador ou a equipe pode encerrar.',
    );
    ensure(live(r), 'O grupo já foi encerrado.');
    ensure(
      reason.length >= 3 && reason.length <= 300,
      'Informe um motivo de 3 a 300 caracteres; ele será compartilhado.',
    );
    const users = new Set([
      ...r.inscritos,
      ...r.espera,
      ...Object.keys(r.reservas),
      ...Object.keys(r.reconfirmacoes),
    ]);
    r.status = cancelled ? 'cancelado' : 'concluido';
    r.encerradoEm = this.s.now();
    r.motivoEncerramento = reason;
    r.geracao++;
    r.reservas = {};
    r.reconfirmacoes = {};
    this.s.save();
    for (const uid of users)
      await this.up.notify(
        `grupo:encerrado:${r.id}:${uid}`,
        uid,
        'grupo',
        `⚔️ **Grupo encerrado**\n**Game:** ${plain(r.jogo)}\n**Organizador:** ${mention(r.criador)}\n**Horário previsto:** ${stamp(r.inicio)}\n**Motivo:** ${plain(reason)}`,
        { record: r.id, generation: r.geracao },
      );
    await this.s.publish(r);
    await this.advertise(r);
    await this.voice.cleanupWaiting(r);
    await this.voice.cleanup(r);
    return 'Grupo encerrado. Participantes e fila foram avisados do motivo. A sala será mantida enquanto houver pessoas.';
  }
  async transfer(r, uid, newId) {
    ensure(
      r.criador === uid || (await this.up.isStaffId(uid)),
      'Somente o organizador ou equipe pode transferir.',
    );
    ensure(live(r) && r.inscritos.includes(newId), 'Escolha um participante confirmado.');
    r.criador = newId;
    r.confirmacao = null;
    r.semRespostaAvisada = false;
    r.vozSuja = true;
    this.s.save();
    await this.up.notify(
      `grupo:transferido:${r.id}:${newId}:${this.s.now()}`,
      newId,
      'grupo',
      `Você assumiu a organização do grupo de **${plain(r.jogo)}**. Reagendamentos utilizados: ${r.reagendamentos} de 1.`,
      { record: r.id, generation: r.geracao },
    );
    await this.s.publish(r);
    return 'Organização transferida. O limite de reagendamento do grupo foi preservado.';
  }
  async start(r) {
    if (r.status !== 'aberto') return;
    r.status = 'em_jogo';
    r.inicioReal = this.s.now();
    for (const p of Object.values(r.reservas))
      p.expira = Math.min(p.expira, this.s.now() + 5 * 60000);
    for (const p of Object.values(r.reconfirmacoes))
      p.expira = Math.min(p.expira, this.s.now() + 5 * 60000);
    this.s.save();
    await this.s.publish(r);
  }
  async advertise(r) {
    const cfg = this.up.cfg.grupos;
    if (!this.up.enabled('grupo')) return;
    this.init(r);
    const available =
      live(r) && this.free(r) > 0 && !r.espera.length && !this.reserved(r) && !r.salaVaziaDesde;
    const channels = new Set(groupAdvertisementChannels(cfg));
    const slot = live(r) ? groupAdvertisementSlot(r, cfg, this.s.now()) : null;
    const payload = activityCard(r);
    // A hora de renderização muda a cada ciclo; só mudanças do card exigem edição.
    const signature = JSON.stringify({ ...payload, embeds: payload.embeds.map(embed => {
      const { timestamp, ...data } = embed.toJSON(); return data;
    }) });
    const mentionText =
      cfg.mencao === 'everyone'
        ? '@everyone'
        : cfg.mencao === 'here'
          ? '@here'
          : cfg.mencao === 'cargo' && cfg.cargoVagas
            ? `<@&${cfg.cargoVagas}>`
            : '';
    for (const id of new Set([...Object.keys(r.divulgacoes), ...channels])) {
      try {
        const ref = r.divulgacoes[id], active = channels.has(id) && live(r);
        if (!ref && (!active || !available || !slot)) continue;
        const alreadySent = ref?.slot === slot?.key || (ref?.inicio === r.inicio &&
          ref?.geracao === r.geracao && Number.isFinite(ref?.horario) && slot && ref.horario >= slot.at);
        if (ref?.assinatura === signature && (active
          ? !ref.inativa && (!slot || alreadySent || !available)
          : ref.inativa)) continue;
        const ch = await this.s.channel('grupos', null, id);
        const old = ref?.mensagem ? await ch.messages.fetch(ref.mensagem).catch(error => {
          if (error.code === 10008) return null;
          throw error;
        }) : null;
        ensure(!old || old.author.id === this.s.client.user.id, 'O aviso registrado não pertence ao Taverneiro.');
        if (!active) {
          if (old && (!ref.inativa || ref.assinatura !== signature)) {
            await old.edit({ ...payload, content: '', components: channels.has(id) ? payload.components : [],
              allowedMentions: { parse: [], users: [], roles: [] } });
            ref.inativa = true; ref.assinatura = signature; this.s.save();
          }
          continue;
        }
        if (!slot || alreadySent || !available) {
          if (old && (ref.inativa || ref.assinatura !== signature)) {
            await old.edit({ ...payload, allowedMentions: { parse: [], users: [], roles: [] } });
            ref.inativa = false; ref.assinatura = signature; ref.geracao = r.geracao; this.s.save();
          }
          continue;
        }
        // Só publica se conseguiu retirar o aviso anterior; falha na exclusão não duplica.
        if (old) await old.delete().catch(error => { if (error.code !== 10008) throw error; });
        const nonce = BigInt('0x' + createHash('sha256').update(
          `${this.s.config.guildId}:${r.id}:${id}:${slot.key}`).digest('hex').slice(0, 16)).toString();
        const m = await ch.send({ ...payload, content: mentionText || undefined, nonce, enforceNonce: true,
          allowedMentions: { parse: ['everyone', 'here'].includes(cfg.mencao) ? ['everyone'] : [],
            roles: cfg.mencao === 'cargo' && cfg.cargoVagas ? [cfg.cargoVagas] : [], users: [] } });
        r.divulgacoes[id] = { canal: id, mensagem: m.id, slot: slot.key, horario: slot.at,
          inicio: r.inicio, geracao: r.geracao, assinatura: signature, inativa: false };
        r.divulgacao = { canal: id, mensagem: m.id };
        r.ultimaDivulgacao = this.s.now();
        this.s.save();
      } catch (error) { this.s.recordFailure('grupo_divulgacao', error); }
    }
  }
  async tick() {
    for (const r of Object.values(this.s.data.registros).filter((r) => r.tipo === 'grupo')) {
      this.init(r);
      if (r.preparando) continue;
      try {
        if (this.s.locks.has('registro:' + r.id)) continue;
        await this.s.lock('registro:' + r.id, async () => {
          if (!this.up.enabled('grupo')) return;
          if (!live(r)) {
            await this.advertise(r);
            await this.voice.cleanupWaiting(r);
            await this.voice.cleanup(r);
            return;
          }
          if (!r.proximaVoz || r.proximaVoz <= this.s.now())
            try {
              if (this.up.cfg.grupos.salas && !r.sala) await this.voice.ensureRoom(r);
              if (r.vozSuja) {
                await this.voice.sync(r);
                await this.voice.syncWaiting(r);
                r.vozSuja = false;
              }
              const wantsWaiting = this.up.cfg.grupos.salas && this.up.cfg.grupos.salaEsperaAutomatica !== false &&
                this.voice.waiting(r).length > 0;
              if (!!r.salaEspera !== !!wantsWaiting) await this.voice.syncWaiting(r);
              await this.voice.movePending(r);
              r.erroSala = false;
              r.proximaVoz = null;
              this.s.save();
            } catch (error) {
              r.erroSala = true;
              r.proximaVoz = this.s.now() + 60000;
              this.s.recordFailure('grupo_voz', error);
              await this.up.notifyStaff(
                'grupo',
                `Não consegui preparar o acesso à sala do grupo ${publicCode(r)}. Confira categoria e permissões. Lembretes e fila continuam ativos.`,
                r.id,
              );
            }
          if (r.status === 'aberto' && this.s.now() >= r.inicio) await this.start(r);
          await this.attendance.tick(r);
          for (const table of [r.reservas, r.reconfirmacoes])
            for (const [uid, p] of Object.entries(table))
              if (p.expira <= this.s.now()) {
                delete table[uid];
                r.vozSuja = true;
                this.s.save();
                await this.up.notify(
                  `grupo:expirado:${r.id}:${uid}:${p.token}`,
                  uid,
                  'grupo',
                  'Seu prazo de confirmação terminou. Você pode entrar novamente na fila pelo card.',
                  { record: r.id, generation: r.geracao },
                );
              }
          await this.fill(r);
          if (r.vozSuja) {
            try { await this.voice.syncWaiting(r); }
            catch (error) { this.s.recordFailure('grupo_fila_voz', error); }
          }
          if (r.status === 'aberto' && !r.confirmacao) {
            for (const minutes of [60, 30]) {
              const due = r.inicio - minutes * 60000;
              if (
                this.s.now() < due ||
                this.s.now() >= r.inicio ||
                (minutes === 60 && this.s.now() >= r.inicio - 30 * 60000)
              )
                continue;
              // A segunda confirmação só existe se a primeira não teve resposta concluída.
              await this.up.queueAction(
                `grupo:organizador:${r.id}:${r.geracao}:${r.criador}:${minutes}`,
                r.criador,
                'grupo',
                r.id,
                [
                  ['manter', 'Manter grupo'],
                  ...(r.reagendamentos < 1 ? [['reagendar', 'Reagendar — 1 disponível']] : []),
                  ['encerrar', 'Encerrar grupo'],
                ],
                `⚔️ **Confirmação da jogatina**\n${this.info(r)}\n\nDeseja manter a partida? Este grupo pode ser reagendado apenas uma vez.`,
                {
                  generation: r.geracao,
                  expires: r.inicio,
                  details: { organizador: true, minutes },
                },
              );
            }
          }
          if (r.status === 'em_jogo' && !r.confirmacao && !r.semRespostaAvisada) {
            await this.up.notifyStaff(
              'grupo',
              `O organizador de **${plain(r.jogo)}** não concluiu a confirmação. O grupo permanece ativo.`,
              r.id,
            );
            r.semRespostaAvisada = true;
            this.s.save();
          }
          await this.advertise(r);
        });
      } catch (error) {
        this.s.recordFailure('grupos', error);
      }
    }
  }
  async voiceEvent(before, after) {
    if (!this.up.enabled('grupo') || after.guild.id !== this.s.config.guildId) return;
    const uid = after.id ?? after.member?.id;
    for (const r of Object.values(this.s.data.registros).filter(
      (r) => r.tipo === 'grupo' && (r.sala || r.salaEspera),
    )) {
      await this.s.lock('registro:' + r.id, () => this.voiceRecord(r, before, after, uid));
    }
  }
  async voiceRecord(r, before, after, uid) {
    if (!this.up.enabled('grupo')) return;
    if (!live(r)) {
      if (before.channelId === r.salaEspera || after.channelId === r.salaEspera) await this.voice.cleanupWaiting(r);
      if (before.channelId === r.sala || after.channelId === r.sala) await this.voice.cleanup(r);
      return;
    }
    if (
      r.sala && before.channelId === r.sala &&
      after.channelId !== r.sala &&
      uid === r.criador &&
      (!r.ultimaSaidaAviso || this.s.now() - r.ultimaSaidaAviso > 120000)
    ) {
      r.ultimaSaidaAviso = this.s.now();
      this.s.save();
      await this.up.queueAction(
        `grupo:saiu:${r.id}:${this.s.now()}`,
        uid,
        'grupo',
        r.id,
        [
          ['manter', 'O grupo continua'],
          ['volto', 'Volto em breve'],
          ['encerrar', 'Encerrar grupo'],
        ],
        `Você saiu da sala de **${plain(r.jogo)}**. A jogatina terminou? A saída sozinha não encerra o grupo.`,
        {
          generation: r.geracao,
          expires: this.s.now() + 86400000,
          details: { organizador: true, alertarEm: this.s.now() + 15 * 60000 },
        },
      );
    }
    if (after.channelId && before.channelId !== after.channelId && !after.member?.user?.bot) {
      const groups = Object.values(this.s.data.registros).filter(g => g.tipo === 'grupo' && live(g) &&
        (g.inscritos.includes(uid) || this.voice.waiting(this.init(g)).includes(uid)));
      const unique = groups.length === 1 && groups[0].id === r.id;
      if (r.inscritos.includes(uid) && after.channelId !== r.sala && (unique || after.channelId === r.salaEspera))
        await this.voice.move(r, uid);
      else if (unique && this.voice.waiting(r).includes(uid) && after.channelId !== r.salaEspera)
        await this.voice.moveWaiting(r, uid);
    }
    if (r.sala && (before.channelId === r.sala || after.channelId === r.sala)) {
      const ch = await this.s.client.channels.fetch(r.sala);
      r.salaVaziaDesde = ch.members.some((m) => !m.user.bot) ? null : this.s.now();
      this.s.save();
    }
  }
}
