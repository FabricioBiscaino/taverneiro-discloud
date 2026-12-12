import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupAdvertisementSlot } from '../../src/group-advertisements.js';
import { UPGRADE_DEFAULTS, migrateUpgrades } from '../../src/upgrade-settings.js';
import { GroupService } from '../../src/group-service.js';
import { CommunityUpgrades } from '../../src/community-upgrades.js';
import { ActivitiesService } from '../../src/activities-service.js';
import { activityCard } from '../../src/activities-cards.js';
import { PANEL_FIELDS, validateSettingsPatch, createPanelSettingsController } from '../../src/panel-settings.js';
import { applyPanelValues } from '../../src/panel-server.js';
import { adminPage } from '../../src/panel-page.js';
const guild = '111111111111111111', first = '222222222222222222', second = '333333333333333333';
const start = Date.parse('2026-12-12T22:00:00Z'); // Exemplo de 19h em Brasília; a agenda usa instantes.
const config = () => ({ guildId: guild, melhorias: { grupos: { ...structuredClone(UPGRADE_DEFAULTS.grupos),
  canaisDivulgacao: [first, second], mencao: 'here' } } });
const record = () => ({ id: '7', tipo: 'grupo', guildId: guild, inicio: start, status: 'aberto', geracao: 0,
  criador: 'person', jogo: 'Synthetic', capacidade: 4, inscritos: ['person'], espera: [], reservas: {}, reconfirmacoes: {} });
function fixture() {
  let now = start - 180 * 60000, serial = 0;
  const data = config(), sent = [], deleted = [], errors = [], channels = new Map();
  for (const id of [first, second]) {
    const messages = new Map();
    const channel = { id, messages: { async fetch(key) {
      if (!messages.has(key)) throw Object.assign(Error('Unknown message'), { code: 10008 });
      return messages.get(key);
    } }, async send(payload) {
      const msg = { id: String(++serial), author: { id: 'bot' }, edits: [],
        async edit(value) { this.edits.push(value); },
        async delete() { if (channel.deleteError) throw channel.deleteError; deleted.push({ id, message: this.id }); messages.delete(this.id); } };
      messages.set(msg.id, msg); sent.push({ id, message: msg, payload, when: now }); return msg;
    }, messagesData: messages };
    channels.set(id, channel);
  }
  const s = { config: data, now: () => now, save() {}, client: { user: { id: 'bot' }, channels: { fetch: async id => channels.get(id) } },
    channel: async (_name, _guild, id) => channels.get(id), view: (title, body) => ({ embeds: [{ title, description: body }] }),
    recordFailure: (_kind, error) => errors.push(error), lookup: () => r,
    member: async () => {}, lock: async (_key, fn) => fn(), reply: text => ({ content: text }) };
  const up = { s, cfg: data.melhorias, enabled: () => true }, groups = new GroupService(up), r = groups.init(record());
  up.groups = groups;
  s.data = { registros: { [r.id]: r } }; s.upgrades = up;
  s.acceptsButton = input => ActivitiesService.prototype.acceptsButton.call(s, input);
  return { s, up, groups, r, channels, sent, deleted, errors, setTime(minutes) { now = start + minutes * 60000; } };
}
test('agenda é relativa a qualquer início, atravessa meia-noite e não envia aviso no instante da partida', () => {
  for (const inicio of [start, Date.parse('2026-12-12T03:30:00Z')]) {
    const r = { ...record(), inicio };
    for (const [minute, expected] of [[-121, null], [-120, 'antes'], [-60, 'antes'], [0, null], [29, null], [30, 'durante'], [60, 'durante'], [62, null]]) {
      r.status = minute >= 0 ? 'em_jogo' : 'aberto';
      assert.equal(groupAdvertisementSlot(r, {}, inicio + minute * 60000)?.phase ?? null, expected);
    }
  }
});
test('horários configurados alteram a agenda; limites e período sem avisos durante são respeitados', () => {
  const r = { ...record(), status: 'em_jogo' };
  assert.equal(groupAdvertisementSlot(r, { divulgarAteMinutos: 0 }, start + 30 * 60000), null);
  assert.equal(groupAdvertisementSlot(r, { divulgarDuranteIntervaloMinutos: 0 }, start + 30 * 60000), null);
  const custom = { divulgarAntecedenciaMinutos: 90, divulgarAntesIntervaloMinutos: 30 };
  assert.equal(groupAdvertisementSlot(r, custom, start - 91 * 60000), null);
  assert.equal(groupAdvertisementSlot(r, custom, start - 60 * 60000).at, start - 60 * 60000);
  assert.equal(groupAdvertisementSlot(r, {}, start + 60020), null);
  assert.equal(groupAdvertisementSlot(r, {}, start + 60 * 60000 + 20000).at, start + 60 * 60000);
});
test('mantém um aviso por canal, substitui só nos horários devidos e não repete após reinício', async () => {
  const f = fixture();
  f.setTime(-121); await f.groups.advertise(f.r); assert.equal(f.sent.length, 0);
  for (const minute of [-120, -60, 30, 60]) {
    f.setTime(minute); if (minute >= 0) f.r.status = 'em_jogo';
    await f.groups.advertise(f.r);
    const count = f.sent.length; await f.groups.advertise(f.r); assert.equal(f.sent.length, count);
    assert.equal(f.channels.get(first).messagesData.size, 1); assert.equal(f.channels.get(second).messagesData.size, 1);
  }
  assert.equal(f.sent.length, 8); assert.equal(f.deleted.length, 6);
  assert.ok(f.sent.every(item => item.payload.content === '@here' && item.payload.enforceNonce));
  assert.equal(new Set(f.sent.map(item => item.payload.nonce)).size, 8);
  const reloaded = structuredClone(f.r);
  await new GroupService(f.up).advertise(reloaded); assert.equal(f.sent.length, 8);
  f.setTime(62); await f.groups.advertise(f.r); assert.equal(f.sent.length, 8);
  f.setTime(-120); await f.groups.advertise(f.r); assert.equal(f.sent.length, 8);
  assert.equal(f.errors.length, 0);
});
test('início, grupo lotado, encerramento e remoção do destino não geram novas menções', async () => {
  const f = fixture(); f.setTime(-120); await f.groups.advertise(f.r);
  f.setTime(0); f.r.status = 'em_jogo'; await f.groups.advertise(f.r); assert.equal(f.sent.length, 2);
  f.setTime(30); f.r.capacidade = 1; await f.groups.advertise(f.r); assert.equal(f.sent.length, 2);
  const previous = f.sent[0].message;
  assert.equal(previous.edits.at(-1).components[0].components.length, 3);
  assert.deepEqual(previous.edits.at(-1).allowedMentions.parse, []);
  f.r.capacidade = 4; f.up.cfg.grupos.canaisDivulgacao = [second];
  await f.groups.advertise(f.r); assert.equal(f.sent.length, 3); assert.equal(f.sent.at(-1).id, second);
  f.r.status = 'concluido'; f.setTime(60); await f.groups.advertise(f.r); assert.equal(f.sent.length, 3);
});
test('falha ao apagar impede duplicação naquele canal e não bloqueia os demais destinos', async () => {
  const f = fixture(); f.setTime(-120); await f.groups.advertise(f.r);
  f.channels.get(first).deleteError = Error('Synthetic missing access');
  f.setTime(-60); await f.groups.advertise(f.r);
  assert.equal(f.sent.filter(item => item.id === first).length, 1);
  assert.equal(f.sent.filter(item => item.id === second).length, 2);
  assert.equal(f.errors.length, 1);
  delete f.channels.get(first).deleteError; await f.groups.advertise(f.r);
  assert.equal(f.sent.length, 4); assert.equal(f.channels.get(first).messagesData.size, 1);
});
test('reagendamento recalcula os avisos a partir do novo início e reservas ou fila suspendem novos envios', async () => {
  const f = fixture(); f.setTime(-120); await f.groups.advertise(f.r);
  f.r.inicio += 120 * 60000; f.r.geracao++;
  f.setTime(-60); await f.groups.advertise(f.r); assert.equal(f.sent.length, 2);
  f.setTime(0); f.r.reservas.member = { expira: start + 60000 };
  await f.groups.advertise(f.r); assert.equal(f.sent.length, 2);
  delete f.r.reservas.member; f.r.espera.push('member');
  await f.groups.advertise(f.r); assert.equal(f.sent.length, 2);
  f.r.espera = []; await f.groups.advertise(f.r);
  assert.equal(f.sent.length, 4);
  assert.equal(f.r.divulgacoes[first].horario, f.r.inicio - 120 * 60000);
  assert.equal(f.r.divulgacoes[first].geracao, 1);
});
test('canal legado é preservado; limpar destinos não reativa o canal antigo e o aviso não é duplicado na conversão', async () => {
  const data = { melhorias: { grupos: { canalDivulgacaoId: first } } };
  migrateUpgrades(data); assert.deepEqual(data.melhorias.grupos.canaisDivulgacao, [first]);
  data.melhorias.grupos.canaisDivulgacao = []; migrateUpgrades(data);
  assert.deepEqual(data.melhorias.grupos.canaisDivulgacao, []);
  const f = fixture(); f.setTime(-120); await f.groups.advertise(f.r);
  delete f.r.divulgacoes;
  f.up.cfg.grupos.canaisDivulgacao = [second];
  f.groups.init(f.r); await f.groups.advertise(f.r);
  assert.equal(f.sent.length, 2);
});
test('botões aceitam os avisos atuais de todos os canais e recusam mensagens substituídas ou destinos removidos', async () => {
  const f = fixture(); f.setTime(-120); await f.groups.advertise(f.r);
  let joined = 0; f.groups.join = async () => { joined++; return 'Joined'; };
  const input = item => ({ customId: `gp:${f.r.id}:0:entrar`, channelId: item.id, guildId: guild,
    message: item.message, user: { id: 'member' }, deferReply: async () => {}, editReply: async value => value });
  for (const item of f.sent) await CommunityUpgrades.prototype.publicJoin.call(f.up, input(item));
  assert.equal(joined, 2);
  f.setTime(-60); await f.groups.advertise(f.r);
  await assert.rejects(CommunityUpgrades.prototype.publicJoin.call(f.up, input(f.sent[0])), /não corresponde/);
  f.up.cfg.grupos.canaisDivulgacao = [];
  await assert.rejects(CommunityUpgrades.prototype.publicJoin.call(f.up, input(f.sent.at(-1))), /não corresponde/);
});
test('aviso usa o mesmo card e botões da criação, com participação, saída e encerramento protegidos', async () => {
  const f = fixture(); f.r.detalhes = 'Modo cooperativo'; f.r.sala = first;
  f.setTime(-120); await f.groups.advertise(f.r);
  const normalize = builder => { const { timestamp, ...data } = builder.toJSON(); return data; };
  assert.deepEqual(normalize(f.sent[0].payload.embeds[0]), normalize(activityCard(f.r).embeds[0]));
  assert.deepEqual(f.sent[0].payload.components.map(row => row.toJSON()), activityCard(f.r).components.map(row => row.toJSON()));
  let joined = 0, left = 0, forms = 0;
  f.groups.join = async () => { joined++; return 'Joined'; }; f.groups.leave = async () => { left++; return 'Left'; };
  f.s.owner = input => assert.equal(input.user.id, f.r.criador);
  f.up.openForm = async () => { forms++; return 'Form'; };
  const input = (item, action) => ({ customId: `ativ:grupo:${f.r.id}:${action}`, channelId: item.id,
    guildId: guild, message: item.message, user: { id: f.r.criador }, isButton: () => true,
    channel: { permissionsFor: () => ({ has: () => true }) } });
  for (const item of f.sent) {
    await ActivitiesService.prototype.button.call(f.s, input(item, 'entrar'));
    await ActivitiesService.prototype.button.call(f.s, input(item, 'sair'));
    await CommunityUpgrades.prototype.handle.call(f.up, input(item, 'encerrar'));
    const outsider = input(item, 'encerrar'); outsider.user.id = 'other';
    await assert.rejects(CommunityUpgrades.prototype.handle.call(f.up, outsider));
  }
  assert.equal(joined, 2); assert.equal(left, 2); assert.equal(forms, 2);
  f.setTime(-60); await f.groups.advertise(f.r);
  assert.equal(f.s.acceptsButton(input(f.sent[0], 'entrar')), false);
  const active = input(f.sent.at(-1), 'entrar'); assert.equal(f.s.acceptsButton(active), true);
  assert.equal(f.s.acceptsButton({ ...active, guildId: 'other-guild' }), false);
  assert.equal(f.s.acceptsButton({ ...active, message: { ...active.message, author: { id: 'other-bot' } } }), false);
  f.up.cfg.grupos.canaisDivulgacao = []; assert.equal(f.s.acceptsButton(active), false);
});
test('portal valida horários e canais de publicação e mantém a edição exclusiva de administradores', async () => {
  const current = config(), path = 'melhorias.grupos.canaisDivulgacao';
  const choices = { channels: [first, second].map(id => ({ id, guildId: guild, type: 0, public: true,
    adminCanView: true, botCanView: true, botCanPublish: true })) };
  const patch = { [path]: [first, second], 'melhorias.grupos.divulgarAntecedenciaMinutos': 120 };
  assert.deepEqual(applyPanelValues(current, patch).melhorias.grupos.canaisDivulgacao, [first, second]);
  assert.deepEqual(validateSettingsPatch(current, patch, choices).melhorias.grupos.canaisDivulgacao, [first, second]);
  for (const ch of [{ ...choices.channels[0], botCanPublish: false }, { ...choices.channels[0], guildId: second },
    { ...choices.channels[0], public: false }, { ...choices.channels[0], type: 2 }])
    assert.throws(() => validateSettingsPatch(current, { [path]: [first] }, { channels: [ch] }));
  assert.throws(() => validateSettingsPatch(current, { [path]: [first, first] }, choices));
  assert.throws(() => applyPanelValues(current, { 'melhorias.grupos.divulgarAntesIntervaloMinutos': 0 }));
  let saves = 0;
  const controller = createPanelSettingsController({ readConfig: async () => ({ data: current, revision: 1 }),
    saveConfig: async () => { saves++; }, authorize: async () => ({ id: first, guildId: guild, permissions: '32' }),
    verifyMutation: async () => true, resolveChoices: async () => choices, isBotRunning: async () => false });
  assert.equal((await controller({ method: 'POST', body: { revisao: 1, valores: patch } })).status, 403);
  assert.equal(saves, 0);
  const pageConfig = JSON.parse(readFileSync('config.example.json', 'utf8')); migrateUpgrades(pageConfig);
  const html = adminPage({ config: pageConfig, settings: {}, user: 'Synthetic admin', csrf: 'synthetic', nonce: 'synthetic', revision: '1', channels: [], roles: [] });
  assert.match(html, /data-key="melhorias.grupos.canaisDivulgacao"[^>]*multiple/);
  assert.match(html, /data-key="melhorias.grupos.divulgarAntecedenciaMinutos"/);
  assert.equal(PANEL_FIELDS.some(field => field.path === 'melhorias.grupos.canalDivulgacaoId'), false);
  const schedule = 'melhorias.grupos.salaAntecedenciaMinutos';
  assert.match(html, /data-key="melhorias.grupos.salaAntecedenciaMinutos"/);
  assert.equal(PANEL_FIELDS.find(field => field.path === schedule).fallback, 30);
  for (const value of [0, 30, 45, 1440]) {
    assert.equal(applyPanelValues(current, { [schedule]: value }).melhorias.grupos.salaAntecedenciaMinutos, value);
    assert.equal(validateSettingsPatch(current, { [schedule]: value }).melhorias.grupos.salaAntecedenciaMinutos, value);
  }
  for (const value of [-1, 1441, '30', 1.5]) {
    assert.throws(() => applyPanelValues(current, { [schedule]: value }));
    assert.throws(() => validateSettingsPatch(current, { [schedule]: value }));
  }
});
