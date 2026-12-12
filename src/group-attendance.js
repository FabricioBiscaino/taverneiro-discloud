/** Confirmação pessoal em duas etapas; fila só perde a vez ao recusar ou expirar sua reserva. */
import { randomBytes } from 'node:crypto';
import { ensure } from './activities-core.js';
import { plain, stamp } from './activities-cards.js';
export class GroupAttendance {
  constructor(groups) { this.groups = groups; this.s = groups.s; this.up = groups.up; }
  members(r) {
    return [...new Set([...r.inscritos, ...r.espera, ...Object.keys(r.reservas), ...Object.keys(r.reconfirmacoes)])];
  }
  current(r) {
    const state = r.presencaFinal;
    return state?.geracao === r.geracao && state.inicio === r.inicio ? state : null;
  }
  valid(r, id, details) {
    const entry = this.current(r)?.pessoas[id];
    return this.up.cfg.grupos.confirmarParticipacao !== false && ['aberto', 'em_jogo'].includes(r.status) &&
      entry && entry.resposta === null && entry.token === details.token && entry.etapa === details.etapa &&
      entry.prazo > this.s.now() && this.members(r).includes(id);
  }
  accepted(r, id) {
    const entry = this.current(r)?.pessoas[id];
    if (entry) { entry.resposta = 'sim'; entry.respondidoEm = this.s.now(); }
  }
  removed(r, id, reason = 'nao') {
    const entry = this.current(r)?.pessoas[id];
    if (entry) { entry.resposta = reason; entry.respondidoEm = this.s.now(); }
  }
  async queue(r, id, entry) {
    const second = entry.etapa === 2, confirmed = r.inscritos.includes(id);
    return this.up.queueAction(`grupo:presenca:${r.id}:${r.geracao}:${id}:${entry.token}:${entry.etapa}`,
      id, 'grupo', r.id, [['presenca_sim', 'Vou participar'], ['presenca_nao', 'Não vou participar']],
      `⚔️ **${second ? 'Última confirmação da sua vaga' : 'Sua partida começa em até cinco minutos'}**\n` +
      `**Jogo:** ${plain(r.jogo)}\n**Início:** ${stamp(r.inicio)}\n` +
      `**Sua situação:** ${confirmed ? 'Vaga confirmada' : 'Na fila ou aguardando aceitar uma reserva'}\n\n` +
      `Você vai participar? Responda até ${stamp(entry.prazo)}. ` +
      (second ? 'Sem resposta até esse prazo, sua vaga será oferecida à fila.' : confirmed
        ? 'Se não responder, você receberá uma última confirmação no início, com prazo até dez minutos depois.'
        : 'Confirmar interesse mantém sua posição na fila; não garante uma vaga. Quando chegar sua vez, você terá cinco minutos para aceitar a vaga.'),
      { generation: r.geracao, expires: entry.prazo,
        details: { presencaGrupo: { token: entry.token, etapa: entry.etapa } } });
  }
  async tick(r) {
    if (this.up.cfg.grupos.confirmarParticipacao === false || !['aberto', 'em_jogo'].includes(r.status)) return;
    const now = this.s.now();
    if (now < r.inicio - 5 * 60000) return;
    if (now < r.inicio) {
      let state = this.current(r);
      if (!state) r.presencaFinal = state = { geracao: r.geracao, inicio: r.inicio, pessoas: {} };
      for (const id of this.members(r)) {
        let entry = state.pessoas[id];
        if (!entry || ['nao', 'ausente'].includes(entry.resposta)) {
          state.pessoas[id] = entry = { token: randomBytes(6).toString('hex'), etapa: 1,
            prazo: r.inicio, resposta: null, solicitadoEm: now };
          this.s.save();
        }
        if (entry.resposta === null) await this.queue(r, id, entry);
      }
      return;
    }
    const state = this.current(r);
    if (!state) return; // Não retira vagas de grupos antigos que nunca receberam este fluxo.
    for (const id of [...r.inscritos]) {
      const entry = state.pessoas[id];
      if (!entry || entry.resposta !== null) continue;
      if (entry.etapa === 1) {
        // Após indisponibilidade, não presume uma segunda pergunta que nunca foi enviada.
        if (now >= r.inicio + 10 * 60000) continue;
        entry.etapa = 2; entry.prazo = r.inicio + 10 * 60000; this.s.save();
      }
      if (now < entry.prazo) await this.queue(r, id, entry);
      else {
        this.removed(r, id, 'ausente'); this.s.save();
        await this.groups.withdraw(r, id);
        await this.up.notify(`grupo:presenca:expirada:${r.id}:${r.geracao}:${id}:${entry.token}`,
          id, 'grupo', `Sua vaga em **${plain(r.jogo)}** foi retirada porque a segunda confirmação ficou sem resposta até ${stamp(entry.prazo)}. A fila será chamada na ordem.`,
          { record: r.id, generation: r.geracao });
      }
    }
  }
  async respond(r, id, details, yes) {
    ensure(this.valid(r, id, details), 'Esta confirmação expirou, já foi respondida ou sua participação mudou.');
    const entry = this.current(r).pessoas[id];
    entry.resposta = yes ? 'sim' : 'nao'; entry.respondidoEm = this.s.now(); this.s.save();
    if (!yes) {
      await this.groups.withdraw(r, id);
      return r.criador === id ? 'Sua participação foi retirada. Você continua como organizador e pode transferir ou encerrar o grupo.'
        : 'Sua participação e suas reservas foram retiradas. A próxima pessoa da fila será chamada.';
    }
    const pending = r.reservas[id] ?? r.reconfirmacoes[id];
    if (pending?.expira > this.s.now()) return this.groups.confirm(r, id);
    if (r.inscritos.includes(id)) {
      try { return `Participação confirmada. ${await this.groups.voice.destination(r, id)}`; }
      catch (error) { this.s.recordFailure('grupo_voz', error); return 'Participação confirmada. Não consegui conferir o acesso à sala; procure a equipe.'; }
    }
    return 'Interesse confirmado. Sua posição na fila foi preservada; aguarde o convite de vaga, válido por cinco minutos.';
  }
}
