import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { AudioPlayerStatus as A, createAudioPlayer, NoSubscriberBehavior, entersState } from '@discordjs/voice';
import { IsolatedAudioSession } from '../../src/music-audio-session.js';
import { ChannelType, Collection, PermissionFlagsBits as P } from 'discord.js';
import { MusicService } from '../../src/music.js';
import { audioFailure, audioFailureMessage, musicFailureSummary } from '../../src/music-errors.js';

const tick = () => new Promise(setImmediate);
const tracks = (count = 3) => Array.from({ length: count }, (_, i) => ({
  source: 'youtube', url: `https://www.youtube.com/watch?v=synthetic${i}`,
  title: `Faixa ${i + 1}`, duration: 200,
}));
class Player extends EventEmitter {
  state = { status: A.Idle };
  play(resource) { this.state = { status: A.Buffering, resource }; }
  begin() { const old = this.state; this.state = { status: A.Playing, resource: old.resource }; this.emit(A.Playing, old, this.state); }
  stop() { if (this.state.status === A.Idle) return false; const old = this.state; this.state = { status: A.Idle }; this.emit(A.Idle, old, this.state); return true; }
  pause() { this.state.status = A.Paused; return true; }
  unpause() { this.state.status = A.Playing; return true; }
}
function fixture(t, extra = {}) {
  const processes = [], errors = [], notices = [];
  const player = extra.player ?? new Player();
  const config = { data: { canais: { comandos: 'text', vozMusica: 'voice' }, musica: { limiteFila: 50, volume: 30, maximoMinutos: 120, sairAposMinutos: 5 } } };
  const member = { id: 'user', user: { bot: false }, permissions: { has: () => true }, roles: { cache: new Map() }, voice: {} };
  const channel = { id: 'voice', type: ChannelType.GuildVoice, members: new Collection([['user', member]]), permissionsFor: () => ({ has: () => true }) };
  member.voice.channel = channel;
  const i = { guildId: 'guild', channelId: 'text', user: { id: 'user' }, guild: { members: { fetch: async () => member, me: { id: 'bot' } } } };
  const connection = Object.assign(new EventEmitter(), { joinConfig: { guildId: 'guild' }, state: { status: 'ready' }, subscribe() {}, destroy() { this.state.status = 'destroyed'; } });
  const service = new MusicService({ user: { id: 'bot' } }, config, e => errors.push(e), {
    async music(s, payload, guard) { if (guard()) notices.push(payload); },
    async removeMusic() {},
  }, {
    createAudioPlayer: () => player,
    createAudioResource: stream => ({ stream, volume: { setVolume(value) { this.value = value; } } }),
    joinVoiceChannel: () => connection, entersState: async () => connection,
    spawn(command, args, options) {
      const proc = Object.assign(new EventEmitter(), { command, args, options, stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), exitCode: null,
        kill() { this.killed = true; return true; } });
      processes.push(proc); return proc;
    },
    ...extra.audio,
  });
  t.after(() => service.closeAll());
  return { service, player, processes, errors, notices, i, config, member, channel };
}

test('playlist de 31 faixas avança uma por vez e mantém a ordem', async t => {
  const f = fixture(t); await f.service.playSaved(f.i, tracks(31));
  const s = f.service.sessions.get('guild');
  for (let n = 1; n <= 31; n++) {
    assert.equal(s.current.title, `Faixa ${n}`);
    assert.equal(s.queue.items.length, 31 - n);
    f.player.begin(); f.player.stop(); await tick();
  }
  assert.equal(s.current, null); assert.equal(f.errors.length, 0);
  assert.equal(f.processes.length, 62);
});
test('playlist usa o worker para todas as faixas sem iniciar fonte ou codificador no processo do banco', async t => {
  const workers = [], sent = [];
  const f = fixture(t, { audio: {
    entersState,
    createIsolatedSession(options) {
      const worker = Object.assign(new EventEmitter(), {
        postMessage(message) { sent.push(message); if (message.type === 'destroy') queueMicrotask(() => this.emit('exit', 0)); },
        async terminate() { return 0; },
      });
      workers.push(worker);
      const engine = new IsolatedAudioSession({ ...options,
        adapterCreator: () => ({ sendPayload: () => true, destroy() {} }),
      }, { workerFactory: () => worker });
      queueMicrotask(() => worker.emit('message', { type: 'connection', status: 'ready' }));
      return engine;
    },
  } });
  await f.service.playSaved(f.i, tracks(31));
  const s = f.service.sessions.get('guild');
  for (let n = 1; n <= 31; n++) {
    assert.equal(s.current.title, `Faixa ${n}`);
    const token = s.trackToken;
    workers[0].emit('message', { type: 'playing', token });
    workers[0].emit('message', { type: 'ended', token, failed: false });
    await tick();
    workers[0].emit('message', { type: 'ended', token, failed: true, category: 'source' });
  }
  assert.equal(sent.filter(m => m.type === 'play').length, 31);
  assert.equal(f.processes.length, 0); assert.equal(f.errors.length, 0); assert.equal(s.current, null);
  await f.service.closeAll();
  assert.equal(sent.at(-1).type, 'destroy');
});
test('eventos tardios de processos e recursos anteriores não interrompem a próxima faixa', async t => {
  const f = fixture(t); await f.service.playSaved(f.i, tracks());
  const s = f.service.sessions.get('guild'), old = s.resource, previous = [...f.processes];
  f.player.begin(); f.player.stop(); await tick();
  const current = s.resource;
  for (const proc of previous) { proc.emit('error', Error('late')); proc.emit('close', 1); }
  f.player.emit('error', { resource: old });
  f.player.emit(A.Idle, { resource: old });
  assert.equal(s.resource, current); assert.equal(s.current.title, 'Faixa 2');
  assert.equal(s.queue.items.length, 1); assert.equal(f.errors.length, 0);
});
test('repetição usa uma nova geração mesmo reutilizando a mesma faixa', async t => {
  const f = fixture(t); await f.service.playSaved(f.i, tracks());
  const s = f.service.sessions.get('guild'), source = f.processes[0], token = s.trackToken;
  s.repeat = true; f.player.begin(); f.player.stop(); await tick();
  assert.equal(s.current.title, 'Faixa 1'); assert.notEqual(s.trackToken, token);
  source.emit('close', 1); source.emit('error', Error('late'));
  assert.equal(s.halted, undefined); assert.equal(s.current.title, 'Faixa 1');
});
test('bloqueio YouTube preserva a faixa e toda a fila, registra somente categoria segura', async t => {
  const f = fixture(t); await f.service.playSaved(f.i, tracks(31));
  const s = f.service.sessions.get('guild'); f.player.begin(); f.player.stop(); await tick();
  const source = f.processes[2], decoder = f.processes[3];
  source.stderr.write('ERROR: HTTP Error 403: Forbidden https://example.test/?token=private');
  decoder.stderr.write('Invalid data found when processing input');
  source.emit('close', 1); decoder.emit('close', 1); await tick();
  assert.equal(s.halted, true); assert.equal(s.current, null);
  assert.equal(s.queue.items.length, 30); assert.equal(s.queue.items[0].title, 'Faixa 2');
  assert.equal(f.processes.length, 4); assert.equal(f.errors.length, 1);
  assert.equal(f.errors[0].code, 'MUSIC_blocked');
  assert.doesNotMatch(JSON.stringify(f.notices) + f.errors[0].message, /token=|example.test|private/);
  await f.service.control(f.i, 'continuar');
  assert.equal(s.current.title, 'Faixa 2'); assert.equal(s.queue.items.length, 29);
});
test('áudio vazio e falha durante buffering interrompem sem descartar faixas', async t => {
  const f = fixture(t); await f.service.playSaved(f.i, tracks());
  const s = f.service.sessions.get('guild');
  f.player.stop(); await tick();
  assert.equal(s.halted, true); assert.equal(s.queue.items.length, 3);
  assert.equal(f.processes.length, 2);
});
test('falha síncrona ao iniciar fonte preserva a fila e libera pedido pendente', async t => {
  const f = fixture(t, { audio: { spawn() { throw Error('synthetic'); } } });
  await f.service.playSaved(f.i, tracks());
  const s = f.service.sessions.get('guild');
  assert.equal(s.halted, true); assert.equal(s.queue.items.length, 3); assert.equal(f.service.pending.size, 0);
});
test('fonte sem áudio expira em 60 segundos e não consome a fila', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const f = fixture(t); await f.service.playSaved(f.i, tracks());
  t.mock.timers.tick(60000);
  const s = f.service.sessions.get('guild');
  assert.equal(s.halted, true); assert.equal(s.queue.items.length, 3); assert.equal(f.errors[0].code, 'MUSIC_timeout');
});
test('controles pausa, continuar, volume, repetir, pular e parar preservam sessão e permissões', async t => {
  const f = fixture(t); await f.service.playSaved(f.i, tracks()); f.player.begin();
  const s = f.service.sessions.get('guild');
  await f.service.control(f.i, 'pausar'); assert.equal(f.player.state.status, A.Paused);
  await f.service.control(f.i, 'continuar'); assert.equal(f.player.state.status, A.Playing);
  await f.service.control(f.i, 'volume', 55); assert.equal(s.resource.volume.value, .55);
  await f.service.control(f.i, 'repetir', true); assert.equal(s.repeat, true);
  await f.service.control(f.i, 'pular'); await tick(); assert.equal(s.current.title, 'Faixa 2');
  await f.service.control(f.i, 'parar'); await tick(); assert.equal(f.service.sessions.size, 0); assert.equal(s.queue.items.length, 0);
});
test('fila cheia, fonte não autorizada e usuário fora da voz são recusados antes de tocar', async t => {
  const f = fixture(t); f.config.data.musica.limiteFila = 2;
  await assert.rejects(f.service.playSaved(f.i, tracks()), /não cabe/);
  await assert.rejects(f.service.playSaved(f.i, [{ source: 'audio', url: 'https://127.0.0.1/a.mp3' }]), /HTTPS|públic|local|Aceito/i);
  f.member.voice.channel = null;
  await assert.rejects(f.service.playSaved(f.i, tracks(1)), /Entre/);
  assert.equal(f.processes.length, 0);
});
test('anexo do Discord inicia apenas FFmpeg, sem reutilizar fonte YouTube anterior', async t => {
  const f = fixture(t); await f.service.playSaved(f.i, [{ source: 'audio', url: 'https://cdn.discordapp.com/attachments/a/b/test.mp3', title: 'Anexo', duration: null }]);
  assert.equal(f.processes.length, 1); assert.ok(f.processes[0].args.includes('https://cdn.discordapp.com/attachments/a/b/test.mp3'));
});
test('categorias públicas não exibem conteúdo arbitrário do processo', () => {
  assert.equal(audioFailureMessage('HTTP Error 429', 'youtube'), 'blocked');
  assert.equal(audioFailureMessage('Private video', 'youtube'), 'removed');
  assert.equal(musicFailureSummary({ code: 'MUSIC_bad', message: 'secret' }), null);
  assert.equal(musicFailureSummary(audioFailure('decode')), audioFailure('decode').message);
});

test('player e encoder reais percorrem três recursos PCM sem conectar ao Discord', { timeout: 10000 }, async t => {
  const { createAudioResource } = await import('@discordjs/voice');
  const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Play } });
  const f = fixture(t, { player, audio: { createAudioResource } });
  const played = [];
  player.on(A.Playing, () => played.push(f.service.sessions.get('guild').current.title));
  await f.service.playSaved(f.i, tracks());
  for (let n = 0; n < 3; n++) {
    const decoder = f.processes.at(-1);
    decoder.stdout.end(Buffer.alloc(48000 * 2 * 2 / 10));
    const deadline = Date.now() + 2500;
    while (f.service.sessions.get('guild').current?.title === `Faixa ${n + 1}` && Date.now() < deadline)
      await new Promise(r => setTimeout(r, 20));
  }
  assert.deepEqual(played, ['Faixa 1', 'Faixa 2', 'Faixa 3']);
  assert.equal(f.errors.length, 0); assert.equal(f.service.sessions.get('guild').current, null);
});

test('pular uma falha exige equipe quando a votação está ativa; botões antigos são recusados', async t => {
  const f = fixture(t); await f.service.playSaved(f.i, tracks());
  const s = f.service.sessions.get('guild'); f.processes[0].emit('close', 1);
  f.member.permissions.has = () => false;
  await assert.rejects(f.service.control(f.i, 'pular'), /equipe/);
  assert.equal(s.queue.items.length, 3);
  f.member.permissions.has = () => true; f.i.isButton = () => true;
  await assert.rejects(f.service.control(f.i, 'pular'), /Use \/musica pular/);
  f.i.isButton = () => false; await f.service.control(f.i, 'pular');
  assert.equal(s.current.title, 'Faixa 2'); assert.equal(s.queue.items.length, 1);
});
test('iniciar áudio cancela o prazo inicial; parar cancela callbacks pendentes', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const f = fixture(t); await f.service.playSaved(f.i, tracks()); f.player.begin();
  t.mock.timers.tick(60000);
  const s = f.service.sessions.get('guild'); assert.equal(s.current.title, 'Faixa 1');
  const previous = [...f.processes]; await f.service.control(f.i, 'parar');
  for (const p of previous) { p.emit('error', Error('late')); p.emit('close', 1); }
  t.mock.timers.tick(60000); await tick();
  assert.equal(f.service.sessions.size, 0); assert.equal(f.errors.length, 0);
});

test('reprodução por voz usa sessão atual do cofre e limpa arquivos nas transições e ao parar', async t => {
  const { mkdtempSync, readFileSync, existsSync, rmSync, lstatSync } = await import('node:fs');
  const { resolve, dirname } = await import('node:path');
  const root=resolve('work'), dir=mkdtempSync(resolve(root,'youtube-playback-test-'));
  let secret='# Netscape HTTP Cookie File\n.youtube.com\tTRUE\t/\tTRUE\t9999999999\t__Secure-3PSID\tsynthetic-first\n';
  const f=fixture(t,{audio:{dataDir:dir,vault:{has:()=>true,get:()=>secret}}});
  t.after(()=>{assert.equal(dirname(dir),root);assert.equal(lstatSync(dir).isSymbolicLink(),false);rmSync(dir,{recursive:true,force:true,maxRetries:3});});
  await f.service.playSaved(f.i,tracks());
  const source=f.processes[0], file=source.args[source.args.indexOf('--cookies')+1];
  assert.equal(readFileSync(file,'utf8'),secret);assert.equal(source.options.env.DISCORD_TOKEN,undefined);
  assert.ok(!source.args.join(' ').includes('synthetic-first'));
  secret=secret.replace('synthetic-first','synthetic-renewed');
  f.player.begin();f.player.stop();await tick();
  assert.equal(existsSync(file),false);
  const second=f.processes[2], nextFile=second.args[second.args.indexOf('--cookies')+1];
  assert.equal(readFileSync(nextFile,'utf8'),secret);
  second.stderr.write('ERROR: Sign in to confirm you are not a bot');second.emit('close',1);await tick();
  assert.equal(existsSync(nextFile),false);assert.equal(f.errors.at(-1).code,'MUSIC_auth');
  assert.equal(f.service.sessions.get('guild').queue.items.length,2);
});
