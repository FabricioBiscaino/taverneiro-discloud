import test from 'node:test';
import assert from 'node:assert/strict';
import { Collection, ChannelType } from 'discord.js';
import { GroupService } from '../../src/group-service.js';
import { CommunityUpgrades } from '../../src/community-upgrades.js';
import { migrateUpgrades, newUpgradeData } from '../../src/upgrade-settings.js';
import { activityCard } from '../../src/activities-cards.js';
const guildId = '111111111111111111', categoryId = '222222222222222222';
const start = Date.parse('2026-12-13T00:00:00Z');
function fixture() {
  let now = start - 6 * 60000, serial = 400;
  const channels = new Collection(), members = new Collection(), moves = [], created = [], deleted = [], errors = [], messages = [];
  const guild = { id: guildId, roles: { everyone: { id: guildId }, fetch: async id => ({ id, permissions: { any: () => true } }) },
    members: { me: { permissions: { has: () => true } }, fetch: async id => members.get(id) },
    channels: { async create(options) { const channel = room(String(++serial), options); created.push(options); return channel; } } };
  function room(id, options = {}) {
    const channel = { id, guild, guildId, type: options.type ?? ChannelType.GuildVoice,
      parentId: options.parent ?? categoryId, members: new Collection(), permissionsFor: () => ({ has: () => true }),
      permissionOverwrites: { cache: new Collection(), async edit(key) { this.cache.set(key, { id: key, type: members.has(key) ? 1 : 0 }); }, async delete(key) { this.cache.delete(key); } },
      async setUserLimit(limit) { this.userLimit = limit; }, async delete() { channels.delete(id); deleted.push(id); } };
    channels.set(id, channel); return channel;
  }
  function member(id, voiceId = null) {
    const m = { id, user: { id, bot: false }, pending: false, roles: { cache: new Collection() },
      permissions: { has: () => false }, isCommunicationDisabled: () => false,
      voice: { channelId: voiceId, async setChannel(channel) {
        channels.get(this.channelId)?.members.delete(id); this.channelId = channel.id;
        channel.members.set(id, m); moves.push({ id, to: channel.id });
      }, async disconnect() { channels.get(this.channelId)?.members.delete(id); this.channelId = null; moves.push({ id, to: null }); } } };
    members.set(id, m); channels.get(voiceId)?.members.set(id, m); return m;
  }
  const main = room('333333333333333333'), outside = room('444444444444444444');
  room(categoryId, { type: ChannelType.GuildCategory });
  for (const id of ['owner', 'confirmed', 'waiting1', 'waiting2', 'waiting3']) member(id, outside.id);
  const config = { guildId, atividades: { ativo: true, cargosEquipe: [] } }; migrateUpgrades(config);
  config.melhorias.grupos.categoriaId = categoryId;
  const data = { registros: {}, melhorias: newUpgradeData() };
  const s = { config, cfg: config.atividades, data, locks: new Set(), configStore: { save() {} },
    client: { user: { id: 'bot' }, guilds: { cache: new Collection([[guildId, guild]]) },
      channels: { async fetch(id) { if (!channels.has(id)) throw Object.assign(Error('Unknown channel'), { code: 10003 }); return channels.get(id); } } },
    now: () => now, save() {}, async publish() {}, achievement() {}, async lock(_key, fn) { return fn(); },
    recordFailure: (kind, error) => errors.push({ kind, error }), reply: content => ({ content }), view: (_title, content) => ({ content }),
    async dm(id, payload) { const msg = { id: `message-${++serial}`, channelId: `dm-${id}`, author: { id: 'bot' } };
      messages.push({ id, payload, msg }); return msg; } };
  const up = { s, cfg: config.melhorias, data: data.melhorias, enabled: () => true, async notifyStaff() {} };
  for (const method of ['queueAction', 'notify', 'validJob', 'deliver', 'handle']) up[method] = (...args) => CommunityUpgrades.prototype[method].call(up, ...args);
  const groups = new GroupService(up); up.groups = groups; s.upgrades = up;
  const r = groups.init({ id: '1', codigo: '1', tipo: 'grupo', guildId, inicio: start, status: 'aberto',
    criador: 'owner', jogo: 'Synthetic', capacidade: 2, inscritos: ['owner', 'confirmed'], espera: [],
    sala: main.id, salaCriada: true, salaCategoria: categoryId, confirmacao: { resposta: 'manter' } });
  data.registros[r.id] = r;
  const jobs = () => Object.values(up.data.entregas);
  const attendanceJob = (id, step) => jobs().find(job => job.user === id && job.details.presencaGrupo?.etapa === step);
  return { s, up, groups, r, main, outside, channels, members, moves, created, deleted, errors, messages, member,
    jobs, attendanceJob, setTime(minutes) { now = start + minutes * 60000; },
    async answer(job, action) {
      return up.handle({ customId: `up:${job.token}:${action}`, user: { id: job.user }, isButton: () => true,
        isModalSubmit: () => false, message: { id: job.mensagem, author: { id: 'bot' } }, channelId: job.canal,
        deferReply: async () => {}, editReply: async response => response });
    } };
}
test('fila cria sala privada por grupo, preserva reservas e apaga só a própria sala após aceitar a última vaga', async () => {
  const f = fixture(); f.r.espera = ['waiting1'];
  const wait = await f.groups.voice.syncWaiting(f.r);
  assert.equal(f.created.length, 1); assert.equal(wait.parentId, categoryId);
  assert.equal(f.created[0].permissionOverwrites[0].id, guildId);
  const link = await f.groups.voice.waitingDestination(f.r, 'waiting1', wait);
  assert.match(link, new RegExp(wait.id));
  assert.equal(f.members.get('waiting1').voice.channelId, f.outside.id);
  await f.groups.voice.syncWaiting(f.r); assert.equal(f.created.length, 1);
  await f.groups.leave(f.r, 'confirmed');
  assert.ok(f.r.reservas.waiting1); assert.equal(f.r.salaEspera, wait.id);
  await f.groups.confirm(f.r, 'waiting1');
  assert.equal(f.members.get('waiting1').voice.channelId, f.outside.id);
  assert.equal(f.moves.length, 0);
  assert.equal(f.r.salaEspera, null); assert.deepEqual(f.deleted, [wait.id]);
  assert.ok(f.channels.has(f.main.id)); assert.ok(f.channels.has(f.outside.id));
});
test('salas alheias ou movidas de categoria não são alteradas nem apagadas', async () => {
  const f = fixture(); f.r.espera = ['waiting1'];
  const wait = await f.groups.voice.syncWaiting(f.r); wait.parentId = 'other-category';
  f.r.espera = [];
  await assert.rejects(f.groups.voice.cleanupWaiting(f.r), /não corresponde/);
  assert.equal(f.deleted.length, 0); assert.ok(f.channels.has(wait.id));
});
test('entrar e sair da fila cria e remove a sala sem mover o participante', async () => {
  const f = fixture();
  await f.groups.join(f.r, 'waiting1');
  assert.ok(f.r.salaEspera); assert.equal(f.members.get('waiting1').voice.channelId, f.outside.id);
  assert.equal(f.moves.length, 0);
  await f.groups.voice.cleanupWaiting(f.r); assert.equal(f.deleted.length, 0);
  await f.groups.leave(f.r, 'waiting1');
  assert.equal(f.r.salaEspera, null); assert.equal(f.deleted.length, 1);
});
test('encerrar grupo remove a sala da fila e preserva uma sala principal ainda ocupada', async () => {
  const f = fixture(); f.r.espera = ['waiting1'];
  const wait = await f.groups.voice.syncWaiting(f.r);
  // O próprio membro entra nas salas; as ações do serviço nunca o transportam.
  await f.members.get('waiting1').voice.setChannel(wait);
  await f.members.get('confirmed').voice.setChannel(f.main);
  await f.groups.finish(f.r, 'owner', 'Partida encerrada');
  assert.equal(f.r.salaEspera, null); assert.ok(f.channels.has(f.main.id));
  assert.equal(f.members.get('waiting1').voice.channelId, null);
});
test('salas e confirmação podem ser desativadas pelo administrador sem perder a fila', async () => {
  const f = fixture(); f.r.espera = ['waiting1'];
  f.up.cfg.grupos.salaEsperaAutomatica = false; f.up.cfg.grupos.confirmarParticipacao = false;
  assert.equal(await f.groups.voice.syncWaiting(f.r), null);
  f.setTime(-5); await f.groups.attendance.tick(f.r);
  assert.equal(f.jobs().length, 0); assert.deepEqual(f.r.espera, ['waiting1']);
});
test('cinco minutos antes pergunta a confirmados e fila uma única vez e protege o destinatário', async () => {
  const f = fixture(); f.r.espera = ['waiting1'];
  await f.groups.attendance.tick(f.r); assert.equal(f.jobs().length, 0);
  f.setTime(-5); await f.groups.attendance.tick(f.r); await f.groups.attendance.tick(f.r);
  assert.equal(f.jobs().length, 3); await f.up.deliver(); assert.equal(f.messages.length, 3);
  const job = f.attendanceJob('confirmed', 1);
  await assert.rejects(f.up.handle({ customId: `up:${job.token}:presenca_sim`, user: { id: 'waiting1' },
    isButton: () => true, isModalSubmit: () => false }), /pertence/);
  await f.answer(job, 'presenca_sim');
  assert.equal(f.r.presencaFinal.pessoas.confirmed.resposta, 'sim');
  assert.equal(f.members.get('confirmed').voice.channelId, f.outside.id);
  assert.equal(f.moves.length, 0);
  await assert.rejects(f.answer(job, 'presenca_sim'), /já foi registrada|já foi respondida/);
});
test('sem resposta inicial mantém a vaga e pergunta de novo só aos confirmados até dez minutos após o início', async () => {
  const f = fixture(); f.r.espera = ['waiting1'];
  f.setTime(-5); await f.groups.attendance.tick(f.r); await f.up.deliver();
  await f.answer(f.attendanceJob('owner', 1), 'presenca_sim');
  f.setTime(0); await f.groups.tick(); await f.up.deliver();
  assert.ok(f.r.inscritos.includes('confirmed'));
  assert.ok(f.attendanceJob('confirmed', 2)); assert.equal(f.attendanceJob('owner', 2), undefined);
  assert.equal(f.attendanceJob('waiting1', 2), undefined); assert.ok(f.r.espera.includes('waiting1'));
  assert.equal(f.attendanceJob('confirmed', 2).expires, start + 10 * 60000);
  f.setTime(9); await f.groups.tick(); assert.ok(f.r.inscritos.includes('confirmed'));
  f.setTime(10); await f.groups.tick();
  assert.equal(f.r.inscritos.includes('confirmed'), false); assert.ok(f.r.reservas.waiting1);
  assert.equal(f.r.reservas.waiting1.expira, start + 15 * 60000);
});
test('resposta à segunda pergunta preserva a vaga; recusa inicial remove também o organizador da participação', async () => {
  const f = fixture(); f.setTime(-5); await f.groups.attendance.tick(f.r); await f.up.deliver();
  await f.answer(f.attendanceJob('owner', 1), 'presenca_nao');
  assert.equal(f.r.inscritos.includes('owner'), false); assert.equal(f.r.criador, 'owner');
  f.setTime(0); await f.groups.tick(); await f.up.deliver();
  f.setTime(5); await f.answer(f.attendanceJob('confirmed', 2), 'presenca_sim');
  f.setTime(10); await f.groups.tick(); assert.ok(f.r.inscritos.includes('confirmed'));
});
test('reservas vencem em cinco minutos durante o jogo e chamam a fila em ordem até alguém aceitar', async () => {
  const f = fixture(); f.r.espera = ['waiting1', 'waiting2', 'waiting3'];
  f.setTime(-5); await f.groups.attendance.tick(f.r); await f.up.deliver();
  await f.answer(f.attendanceJob('owner', 1), 'presenca_sim');
  f.setTime(0); await f.groups.tick(); await f.up.deliver();
  f.setTime(10); await f.groups.tick(); await f.up.deliver();
  const firstJob = f.jobs().find(job => job.user === 'waiting1' && job.details.reserva);
  f.setTime(15); await f.groups.tick(); await f.up.deliver();
  assert.equal(f.r.reservas.waiting1, undefined); assert.ok(f.r.reservas.waiting2);
  await assert.rejects(f.answer(firstJob, 'aceitar'), /expirou/);
  const secondJob = f.jobs().find(job => job.user === 'waiting2' && job.details.reserva);
  await f.answer(secondJob, 'desistir'); await f.up.deliver();
  assert.equal(f.r.reservas.waiting2, undefined); assert.ok(f.r.reservas.waiting3);
  const thirdJob = f.jobs().find(job => job.user === 'waiting3' && job.details.reserva);
  await f.answer(thirdJob, 'aceitar');
  assert.ok(f.r.inscritos.includes('waiting3')); assert.equal(f.r.salaEspera, null);
  assert.equal(f.members.get('waiting3').voice.channelId, f.outside.id);
  assert.equal(f.moves.length, 0);
});
test('recusa de quem está na fila cancela a participação, e a confirmação de interesse não fura a ordem', async () => {
  const f = fixture(); f.r.espera = ['waiting1', 'waiting2'];
  f.setTime(-5); await f.groups.attendance.tick(f.r); await f.up.deliver();
  await f.answer(f.attendanceJob('waiting2', 1), 'presenca_sim');
  assert.deepEqual(f.r.espera, ['waiting1', 'waiting2']); assert.equal(f.r.inscritos.includes('waiting2'), false);
  await f.answer(f.attendanceJob('waiting1', 1), 'presenca_nao');
  assert.deepEqual(f.r.espera, ['waiting2']);
});
test('reagendamento, encerramento e reinício invalidam perguntas antigas sem remover grupos sem confirmação enviada', async () => {
  const f = fixture(); f.setTime(-5); await f.groups.attendance.tick(f.r); await f.up.deliver();
  const old = f.attendanceJob('confirmed', 1); f.r.geracao++; f.r.inicio += 3600000;
  await assert.rejects(f.answer(old, 'presenca_nao'), /mudou de horário|alterado/);
  const reloaded = structuredClone(f.r); f.s.data.registros[reloaded.id] = reloaded;
  f.setTime(61); await f.groups.attendance.tick(reloaded); assert.equal(reloaded.inscritos.length, 2);
  reloaded.status = 'concluido'; await f.groups.attendance.tick(reloaded); assert.equal(reloaded.inscritos.length, 2);
});
test('reinício preserva as respostas e a segunda etapa sem reenviar perguntas ou repetir a exclusão', async () => {
  const f = fixture(); f.setTime(-5); await f.groups.attendance.tick(f.r); await f.up.deliver();
  await f.answer(f.attendanceJob('owner', 1), 'presenca_sim');
  const restart = () => {
    f.s.data.registros[f.r.id] = structuredClone(f.s.data.registros[f.r.id]);
    f.up.data = f.s.data.melhorias = structuredClone(f.up.data);
    f.up.groups = new GroupService(f.up);
  };
  restart(); f.setTime(0); await f.up.groups.tick(); await f.up.deliver();
  assert.equal(f.jobs().filter(job => job.details.presencaGrupo?.etapa === 2).length, 1);
  const delivered = f.messages.length; restart();
  f.setTime(5); await f.up.groups.tick(); await f.up.deliver(); assert.equal(f.messages.length, delivered);
  f.setTime(10); await f.up.groups.tick();
  assert.deepEqual(f.s.data.registros[f.r.id].inscritos, ['owner']);
  const jobs = f.jobs().length; restart(); f.setTime(11); await f.up.groups.tick(); assert.equal(f.jobs().length, jobs);
});
test('DM bloqueada avisa a equipe e não equivale a presença confirmada', async () => {
  const f = fixture(), dm = f.s.dm, staff = [];
  f.s.dm = async (id, payload) => { if (id === 'confirmed') throw Object.assign(Error('Synthetic DM blocked'), { code: 50007 }); return dm(id, payload); };
  f.up.notifyStaff = async (...args) => staff.push(args);
  f.setTime(-5); await f.groups.attendance.tick(f.r); await f.up.deliver();
  await f.answer(f.attendanceJob('owner', 1), 'presenca_sim');
  assert.equal(f.attendanceJob('confirmed', 1).cancelado, true);
  f.setTime(0); await f.groups.tick(); await f.up.deliver();
  assert.equal(f.attendanceJob('confirmed', 2).cancelado, true); assert.equal(staff.length, 2);
  f.setTime(10); await f.groups.tick(); assert.equal(f.r.inscritos.includes('confirmed'), false);
});
test('confirmados recebem link e não são movidos ao entrar em voz, com um ou vários grupos', async () => {
  const f = fixture(); await f.members.get('confirmed').voice.disconnect();
  f.setTime(-5); await f.groups.attendance.tick(f.r); await f.up.deliver();
  const answer = await f.answer(f.attendanceJob('confirmed', 1), 'presenca_sim');
  assert.match(answer.content, /Entre em/); assert.equal(f.members.get('confirmed').voice.channelId, null);
  await f.members.get('confirmed').voice.setChannel(f.outside);
  await f.groups.voiceEvent({ channelId: null }, { guild: f.main.guild, channelId: f.outside.id,
    id: 'confirmed', member: f.members.get('confirmed') });
  assert.equal(f.members.get('confirmed').voice.channelId, f.outside.id);
  f.s.data.registros.other = { ...f.r, id: 'other' };
  await f.members.get('confirmed').voice.setChannel(f.outside);
  await f.groups.voiceEvent({ channelId: null }, { guild: f.main.guild, channelId: f.outside.id,
    id: 'confirmed', member: f.members.get('confirmed') });
  assert.equal(f.members.get('confirmed').voice.channelId, f.outside.id);
});
function scheduledFixture(lead = 30) {
  const f = fixture(); f.channels.delete(f.main.id); f.r.sala = null; f.r.salaCriada = false;
  f.up.cfg.grupos.salaAntecedenciaMinutos = lead; f.groups.init(f.r); f.setTime(-120); return f;
}
test('cria grupo, card e inscrições antes da sala, sem exigir criação antecipada de voz', async () => {
  const f = scheduledFixture(), published = [];
  f.s.quota = () => {}; f.s.channel = async () => ({});
  f.s.record = (tipo, fields) => {
    const record = { id: '2', codigo: '2', tipo, status: 'aberto', guildId, ...fields };
    f.s.data.registros[record.id] = record; return record;
  };
  f.s.publish = async record => { published.push(record.id); return 'synthetic-url'; };
  const options = { getString: key => ({ horario: '2026-12-12 21:00', jogo: 'Synthetic', detalhes: 'Cooperativo' })[key],
    getInteger: () => 2 };
  const result = await f.groups.create({ user: { id: 'owner' }, options });
  const r = f.s.data.registros['2'];
  assert.match(result.content, /Grupo criado/); assert.deepEqual(published, ['2']); assert.equal(f.created.length, 0);
  assert.equal(r.salaAgendadaPara, start - 30 * 60000);
  assert.match(activityCard(r).embeds[0].toJSON().description, /Criação da sala de voz/);
  const joined = await f.groups.join(r, 'confirmed');
  assert.ok(r.inscritos.includes('confirmed')); assert.match(joined, /programada para/);
  assert.equal(f.created.length, 0); assert.equal(f.moves.length, 0);
});
test('ciclo cria uma única sala ao atingir 30 minutos e mantém os confirmados onde estão', async () => {
  const f = scheduledFixture(); f.setTime(-31); await f.groups.tick();
  assert.equal(f.r.sala, null); assert.equal(f.created.length, 0); assert.equal(f.r.erroSala, false);
  f.setTime(-30); await f.groups.tick();
  assert.ok(f.r.sala); assert.equal(f.created.length, 1); assert.equal(f.r.salaAgendadaPara, null);
  assert.equal(f.members.get('owner').voice.channelId, f.outside.id);
  assert.equal(f.members.get('confirmed').voice.channelId, f.outside.id);
  assert.equal(f.moves.length, 0);
  await f.groups.tick(); assert.equal(f.created.length, 1); assert.equal(f.errors.length, 0);
});
test('cria imediatamente dentro do prazo e respeita antecedência personalizada, zero e virada do dia', async () => {
  for (const lead of [30, 15, 0]) {
    const f = scheduledFixture(lead);
    f.r.inicio = Date.parse('2026-12-13T03:15:00Z'); f.groups.init(f.r);
    const shift = (f.r.inicio - start) / 60000;
    f.setTime(shift - lead - .01); assert.equal(await f.groups.voice.ensureRoom(f.r), null);
    f.setTime(shift - lead); assert.ok(await f.groups.voice.ensureRoom(f.r)); assert.equal(f.created.length, 1);
  }
  const f = scheduledFixture(); f.setTime(-10); assert.ok(await f.groups.voice.ensureRoom(f.r));
  assert.equal(f.created.length, 1);
});
test('promoção mantém o membro na sala da fila até que ele próprio saia, mesmo após abrir a principal', async () => {
  const f = scheduledFixture(); f.setTime(-60); f.r.espera = ['waiting1'];
  const waiting = await f.groups.voice.syncWaiting(f.r);
  assert.equal(f.r.sala, null); assert.ok(waiting); assert.equal(f.created.length, 1);
  await f.members.get('waiting1').voice.setChannel(waiting); f.moves.length = 0;
  await f.groups.leave(f.r, 'confirmed'); await f.groups.confirm(f.r, 'waiting1');
  assert.ok(f.r.inscritos.includes('waiting1')); assert.equal(f.r.salaEspera, waiting.id);
  assert.equal(f.members.get('waiting1').voice.channelId, waiting.id); assert.equal(f.deleted.length, 0);
  f.setTime(-30); await f.groups.tick();
  assert.equal(f.members.get('waiting1').voice.channelId, waiting.id);
  assert.equal(f.moves.length, 0);
  const main = f.channels.get(f.r.sala);
  await f.members.get('waiting1').voice.setChannel(main);
  await f.groups.voiceEvent({ channelId: waiting.id }, { guild: main.guild, id: 'waiting1', channelId: main.id,
    member: f.members.get('waiting1') });
  assert.equal(f.r.salaEspera, null); assert.deepEqual(f.deleted, [waiting.id]);
});
test('reagendamento recalcula abertura pendente e mantém salas existentes sem exclusão', async () => {
  const f = scheduledFixture(); f.r.inscritos = ['owner'];
  await f.groups.reschedule(f.r, 'owner', '2026-12-12 23:00', 'Novo horário da partida');
  assert.equal(f.r.salaAgendadaPara, start + 90 * 60000);
  f.setTime(-30); await f.groups.tick(); assert.equal(f.r.sala, null);
  f.setTime(90); await f.groups.tick(); assert.ok(f.r.sala); assert.equal(f.created.length, 1);
  const g = fixture(); g.r.inscritos = ['owner'];
  await g.groups.reschedule(g.r, 'owner', '2026-12-12 23:00', 'Novo horário da partida');
  assert.equal(g.r.sala, g.main.id); assert.equal(g.r.salaAgendadaPara, null); assert.equal(g.deleted.length, 0);
});
test('reinício antes do prazo não cria sala e cancelamento ou função pausada impedem criação', async () => {
  const f = scheduledFixture(), saved = structuredClone(f.r);
  f.s.data.registros[saved.id] = saved; f.up.groups = new GroupService(f.up);
  f.setTime(-31); await f.up.groups.tick(); assert.equal(f.created.length, 0);
  f.setTime(-30); await f.up.groups.tick(); assert.equal(f.created.length, 1);
  const g = scheduledFixture(); g.setTime(-10); g.r.status = 'cancelado';
  assert.equal(await g.groups.voice.ensureRoom(g.r), null); assert.equal(g.created.length, 0);
  g.r.status = 'aberto'; g.up.cfg.grupos.salas = false;
  assert.equal(await g.groups.voice.ensureRoom(g.r), null); assert.equal(g.created.length, 0);
});
test('inscrição com sala já aberta informa o destino e descarta movimentos pendentes antigos', async () => {
  const f = fixture(); f.r.inscritos = ['owner']; f.r.salaMovimentosPendentes = ['owner', 'confirmed'];
  f.groups.init(f.r); assert.equal(Object.hasOwn(f.r, 'salaMovimentosPendentes'), false);
  const result = await f.groups.join(f.r, 'confirmed'); assert.match(result, new RegExp(f.main.id));
  await f.groups.tick();
  assert.equal(f.members.get('confirmed').voice.channelId, f.outside.id);
  assert.equal(f.members.get('owner').voice.channelId, f.outside.id); assert.equal(f.moves.length, 0);
});
test('manutenção de uma fila com outras pessoas não transporta um participante promovido', async () => {
  const f = fixture(); f.r.espera = ['waiting1', 'waiting2'];
  const wait = await f.groups.voice.syncWaiting(f.r);
  await f.members.get('waiting1').voice.setChannel(wait); f.moves.length = 0;
  await f.groups.leave(f.r, 'confirmed'); await f.groups.confirm(f.r, 'waiting1');
  await f.groups.voice.syncWaiting(f.r); await f.groups.tick();
  assert.equal(f.members.get('waiting1').voice.channelId, wait.id);
  assert.equal(f.members.get('waiting2').voice.channelId, f.outside.id); assert.equal(f.moves.length, 0);
});
