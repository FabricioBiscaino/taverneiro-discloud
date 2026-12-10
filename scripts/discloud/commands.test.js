import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Collection, MessageFlags } from 'discord.js';
import { commandModules } from '../../src/command-registry.js';
import { commandPayload, visibleCommandPayload } from '../../src/commands.js';
import { createHandlers } from '../../src/handlers.js';
import { activityCodeInteraction } from '../../src/activity-codes.js';
import { rollDice, splitTeams } from '../../src/activities-core.js';
import { UserError } from '../../src/utils.js';

const config = () => ({ ...JSON.parse(readFileSync('config.example.json', 'utf8')), guildId: 'guild', canais: { comandos: 'text' } });
function interaction(name, extra = {}) {
  const responses = [];
  const i = {
    commandName: name, guildId: 'guild', channelId: 'text', user: { id: 'person' }, responses,
    inGuild: () => true, isChatInputCommand: () => true, isButton: () => false,
    options: { getSubcommand: () => null, getInteger: () => null, getString: () => null, getBoolean: () => null },
    async reply(value) { responses.push(value); i.replied = true; },
    async deferReply(value) { responses.push(value); i.deferred = true; },
    async editReply(value) { responses.push(value); return { id: 'reply' }; },
    ...extra,
  };
  return i;
}

test('42 comandos serializam para o Discord com nomes, opções e limites válidos', () => {
  assert.equal(commandModules.size, 42); assert.equal(commandPayload.length, 42);
  function validate(entries, root = false) {
    assert.ok(entries.length <= (root ? 100 : 25));
    assert.equal(new Set(entries.map(v => v.name)).size, entries.length);
    let optional = false;
    for (const item of entries) {
      assert.match(item.name, /^[a-z_0-9]{1,32}$/);
      assert.ok(item.description.length >= 1 && item.description.length <= 100);
      if (root) assert.equal(item.dm_permission, false);
      else if (item.type > 2) { if (!item.required) optional = true; else assert.equal(optional, false, item.name); }
      if (item.options) validate(item.options);
    }
  }
  validate(commandPayload, true);
});
test('todos os comandos recusam outro servidor, outro canal e função desativada', async () => {
  for (const name of commandModules.keys()) {
    for (const scenario of ['guild', 'channel', 'disabled']) {
      const cfg = config(); cfg.comandos = { visibilidade: {} };
      if (scenario === 'disabled') cfg.comandos.visibilidade[name] = false;
      const i = interaction(name, scenario === 'guild' ? { guildId: 'other' } : scenario === 'channel' ? { channelId: 'other' } : {});
      const handler = createHandlers({}, { data: cfg }, { data: {} }, {}, false);
      await handler(i);
      assert.equal(i.deferred, undefined, `${name}: ${scenario}`);
      assert.equal(i.responses.length, 1); assert.equal(i.responses[0].flags, MessageFlags.Ephemeral);
    }
  }
});
test('todos os comandos de atividades são encaminhados uma vez com resposta privada', async () => {
  for (const [name, module] of commandModules) {
    if (!module.activity) continue;
    let calls = 0;
    const i = interaction(name);
    const handler = createHandlers({}, { data: config() }, { data: {} }, {
      activities: { acceptsButton: () => false, async handle(input) { assert.equal(input, i); calls++; return { content: 'synthetic' }; } },
    }, false);
    await handler(i);
    assert.equal(calls, 1, name); assert.equal(i.responses[0].flags, MessageFlags.Ephemeral);
    assert.equal(i.responses[1].content, 'synthetic');
  }
});
test('/ajuda e /status executam pelo roteador e ocultam funções desativadas', async () => {
  const cfg = config(); cfg.comandos = { visibilidade: { musica: false, playlist: false } };
  assert.ok(!visibleCommandPayload(cfg).some(c => ['musica', 'playlist'].includes(c.name)));
  for (const name of ['ajuda', 'status']) {
    const i = interaction(name);
    await createHandlers({ ws: { ping: 10 } }, { data: cfg }, { data: {} }, {}, false)(i);
    assert.equal(i.responses[1].embeds.length, 1);
    const card = i.responses[1].embeds[0].toJSON();
    assert.ok(card.description.length <= 4096);
    if (name === 'ajuda') assert.doesNotMatch(card.description, /\/musica|\/playlist/);
  }
});
test('/servidor apresenta dono, membros, canais e cargos com chamadas simuladas', async () => {
  const guild = { id: 'guild', name: 'Synthetic', ownerId: 'owner', memberCount: 7, iconURL: () => null,
    channels: { fetch: async () => new Collection([['a', { type: 0 }], ['b', { type: 2 }]]) },
    roles: { fetch: async () => new Collection([['guild', { id: 'guild' }], ['r', { id: 'role' }]]) },
  };
  const i = interaction('servidor', { guild: { fetch: async () => guild } });
  await commandModules.get('servidor').execute(i);
  const card = i.responses[0].embeds[0].toJSON();
  assert.ok(card.fields.some(f => f.value.includes('<@owner>')));
  assert.ok(card.fields.some(f => f.value.includes('7 contas')));
});
test('/moderar, /configurar, /boas_vindas e /despedidas recusam falta de permissão sem efeitos externos', async () => {
  for (const name of ['moderar', 'configurar', 'boas_vindas', 'despedidas']) {
    const i = interaction(name, { memberPermissions: { has: () => false } });
    await assert.rejects(commandModules.get(name).execute(i, { configStore: { data: config() }, services: {} }), UserError);
    assert.equal(i.responses.length, 0);
  }
});
test('/musica encaminha opções de tocar, volume e repetição sem trocar seus tipos', async () => {
  for (const [sub, value] of [['tocar', 'synthetic'], ['volume', 55], ['repetir', false]]) {
    const i = interaction('musica', { options: { getSubcommand: () => sub, getString: () => value, getInteger: () => sub === 'volume' ? value : null, getBoolean: () => sub === 'repetir' ? value : null } });
    let called = 0;
    const music = { async add(input, query) { called++; assert.equal(query, value); return 'queued'; }, async control(input, action, option) { called++; assert.equal(action, sub); assert.equal(option, value); return 'controlled'; } };
    await commandModules.get('musica').execute(i, { services: { music } });
    assert.equal(called, 1); assert.equal(typeof i.responses[0].content, 'string');
  }
});
test('playlist código público 1 encontra ID interno e protege listas privadas', async () => {
  const list = { id: '80', codigo: '1', criador: 'person', titulo: 'Synthetic', faixas: [{ source: 'youtube', url: 'https://www.youtube.com/watch?v=synthetic', title: 'Faixa', duration: 20 }] };
  let called = 0;
  const service = { data: { playlists: { '80': list } }, config: config(), reply: content => ({ content }), services: { music: { async playSaved(i, tracks) { called++; assert.equal(tracks, list.faixas); return 'queued'; } } } };
  const i = interaction('playlist', { options: { getString: key => key === 'codigo' ? '1' : null, getSubcommand: () => 'tocar' } });
  const translated = activityCodeInteraction(i, service.data, 'guild');
  assert.equal((await commandModules.get('playlist').execute(translated, service)).content, 'queued');
  i.user.id = 'other';
  await assert.rejects(commandModules.get('playlist').execute(translated, service), /não encontrada|não compartilhada/);
  assert.equal(called, 1);
});
test('regras de dados e equipes respeitam limites e não perdem participantes', () => {
  const roll = rollDice('2d20+5', () => 19); assert.equal(roll.total, 45);
  assert.throws(() => rollDice('100d1000'), UserError);
  const players = Array.from({ length: 9 }, (_, n) => ({ id: String(n), habilidade: n % 5 }));
  for (const balanced of [true, false]) {
    const teams = splitTeams(players, 3, balanced, () => 0);
    assert.equal(new Set(teams.flatMap(t => t.pessoas.map(p => p.id))).size, 9);
    assert.equal(teams.flatMap(t => t.pessoas).length, 9);
  }
});
