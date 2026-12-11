import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { Worker } from 'node:worker_threads';
import { PassThrough } from 'node:stream';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AudioPlayerStatus as A, entersState } from '@discordjs/voice';
import { IsolatedAudioSession } from '../../src/music-audio-session.js';
import { AudioRuntime } from '../../src/music-audio-runtime.js';
import { MysqlConnection } from '../../src/mysql-connection.js';
const tools = { youtube: { command: 'synthetic-ytdlp', args: [] }, ffmpeg: 'synthetic-ffmpeg' };
const descriptor = token => ({ token, track: { source: 'audio', url: 'https://cdn.discordapp.com/audio/synthetic.mp3' },
  volume: 30, maxMinutes: 120, accessArgs: [] });
function fixture(t) {
  const messages = [], gateway = [], errors = [];
  let adapterMethods, released = 0, options;
  const worker = Object.assign(new EventEmitter(), {
    postMessage(message) { messages.push(message); if (message.type === 'destroy') queueMicrotask(() => this.emit('exit', 0)); },
    async terminate() { return 0; },
  });
  const engine = new IsolatedAudioSession({ guildId: 'guild', channelId: 'voice', tools,
    adapterCreator(methods) { adapterMethods = methods; return { sendPayload(payload) { gateway.push(payload); return true; }, destroy() { released++; } }; },
  }, { workerFactory(value) { options = value; return worker; } });
  engine.connection.on('error', error => errors.push(error));
  t.after(() => engine.close());
  return { engine, worker, messages, gateway, errors, options, adapterMethods, released: () => released };
}
test('ponte mantém o gateway existente, restringe a presença de voz e fecha o adaptador uma única vez', async t => {
  const f = fixture(t), payload = { op: 4, d: { guild_id: 'guild', channel_id: 'voice', self_deaf: true, self_mute: false } };
  f.worker.emit('message', { type: 'gateway', payload });
  assert.deepEqual(f.gateway, [payload]);
  f.adapterMethods.onVoiceServerUpdate({ guild_id: 'guild', token: 'synthetic-voice-token' });
  assert.equal(f.messages.at(-1).type, 'voiceServer');
  f.worker.emit('message', { type: 'gateway', payload: { ...payload, d: { ...payload.d, guild_id: 'other-guild' } } });
  assert.equal(f.engine.closed, true); assert.equal(f.errors[0].code, 'MUSIC_unavailable');
  await f.engine.close(); await f.engine.close();
  assert.equal(f.released(), 1);
  assert.equal(f.gateway.some(p => p.d.guild_id === 'other-guild'), false);
});
test('controle isolado ignora gerações antigas e mantém pausa, volume, fim e falha associados à faixa atual', async t => {
  const f = fixture(t), playing = [], ended = [], errors = [];
  f.engine.player.on(A.Playing, (_old, state) => playing.push(state.resource.token));
  f.engine.player.on(A.Idle, previous => ended.push(previous.resource.token));
  f.engine.player.on('error', error => errors.push(error));
  f.engine.play(descriptor('a'.repeat(16)));
  const resource = f.engine.play(descriptor('b'.repeat(16)));
  f.worker.emit('message', { type: 'playing', token: 'a'.repeat(16) });
  f.worker.emit('message', { type: 'ended', token: 'a'.repeat(16), failed: true, category: 'blocked' });
  assert.equal(f.engine.resource, resource); assert.equal(errors.length, 0);
  f.worker.emit('message', { type: 'playing', token: resource.token });
  assert.deepEqual(playing, [resource.token]);
  f.engine.player.pause(); assert.equal(f.engine.player.state.status, A.Paused);
  f.engine.player.unpause(); assert.equal(f.engine.player.state.status, A.Playing);
  resource.volume.setVolume(.55); assert.equal(f.messages.at(-1).value, .55);
  f.engine.player.stop(); assert.equal(f.messages.at(-1).type, 'stop');
  f.worker.emit('message', { type: 'ended', token: resource.token, failed: false });
  assert.deepEqual(ended, [resource.token]); assert.equal(f.engine.player.state.status, A.Idle);
  const next = f.engine.play(descriptor('c'.repeat(16)));
  f.worker.emit('message', { type: 'ended', token: next.token, failed: true, category: 'auth', diagnostic: 'synthetic-private' });
  assert.equal(errors[0].code, 'MUSIC_auth'); assert.equal(errors[0].resource, next);
  assert.doesNotMatch(errors[0].message, /synthetic-private/);
});
test('worker de áudio recebe somente ambiente mínimo e não herda credenciais ou opções de execução do banco', t => {
  const names = ['MYSQL_PASSWORD', 'TAVERNA_MASTER_KEY', 'DISCORD_TOKEN'];
  const previous = names.map(key => process.env[key]);
  try {
    for (const key of names) process.env[key] = 'synthetic-private';
    const f = fixture(t);
    for (const key of names) assert.equal(f.options.env[key], undefined);
    assert.deepEqual(f.options.execArgv, []);
    assert.equal(JSON.stringify(f.options.workerData).includes('synthetic-private'), false);
  } finally {
    names.forEach((key, i) => { if (previous[i] === undefined) delete process.env[key]; else process.env[key] = previous[i]; });
  }
});
function runtimeFixture(t) {
  const messages = [], processes = [];
  const player = Object.assign(new EventEmitter(), { state: { status: A.Idle },
    play(resource) { this.state = { status: A.Buffering, resource }; },
    begin() { const old = this.state; this.state = { status: A.Playing, resource: old.resource }; this.emit(A.Playing, old, this.state); },
    stop() { if (this.state.status === A.Idle) return false; const old = this.state; this.state = { status: A.Idle }; this.emit(A.Idle, old, this.state); return true; },
    pause() { this.state.status = A.Paused; }, unpause() { this.state.status = A.Playing; },
  });
  const runtime = new AudioRuntime({ guildId: 'guild', channelId: 'voice', tools,
    port: { postMessage: message => messages.push(message) }, dataDir: process.cwd(),
  }, {
    joinVoiceChannel(options) {
      options.adapterCreator({ onVoiceServerUpdate() {}, onVoiceStateUpdate() {}, destroy() {} });
      return Object.assign(new EventEmitter(), { state: { status: 'ready' }, subscribe() {}, destroy() { this.state.status = 'destroyed'; } });
    },
    createAudioPlayer: () => player,
    createAudioResource: stream => ({ stream, volume: { setVolume(value) { this.value = value; } } }),
    spawn(command, args, options) {
      const proc = Object.assign(new EventEmitter(), { command, args, options, stdout: new PassThrough(),
        stdin: new PassThrough(), stderr: new PassThrough(), exitCode: null, kill() { this.killed = true; return true; } });
      processes.push(proc); return proc;
    },
  });
  t.after(() => runtime.destroy());
  return { runtime, player, messages, processes };
}
test('worker preserva categorias de falha, controles e geração de faixa sem devolver diagnósticos privados', t => {
  const f = runtimeFixture(t), first = { ...descriptor('a'.repeat(16)), type: 'play',
    track: { source: 'youtube', url: 'https://www.youtube.com/watch?v=synthetic00' } };
  f.runtime.message(first); f.player.begin();
  assert.equal(f.messages.at(-1).type, 'playing');
  f.runtime.message({ type: 'pause', token: first.token }); assert.equal(f.player.state.status, A.Paused);
  f.runtime.message({ type: 'resume', token: first.token }); assert.equal(f.player.state.status, A.Playing);
  f.runtime.message({ type: 'volume', token: first.token, value: .6 }); assert.equal(f.runtime.current.resource.volume.value, .6);
  const old = [...f.processes];
  old[0].stderr.write('HTTP Error 403: https://private.test/?token=synthetic-private');
  old[1].stderr.write('Invalid data found when processing input');
  old[0].emit('close', 1);
  const failure = f.messages.at(-1);
  assert.equal(failure.failed, true); assert.equal(failure.category, 'blocked');
  assert.doesNotMatch(JSON.stringify(f.messages), /private\.test|synthetic-private/);
  assert.ok(old.every(proc => proc.killed));
  f.runtime.message({ ...first, token: 'b'.repeat(16) }); f.player.begin();
  old[0].emit('close', 1); old[1].emit('error', Error('late'));
  f.runtime.message({ type: 'stop', token: first.token });
  assert.equal(f.runtime.current.token, 'b'.repeat(16));
  f.runtime.message({ type: 'stop', token: 'b'.repeat(16) });
  assert.equal(f.messages.at(-1).failed, false); assert.equal(f.runtime.current, null);
  assert.equal(f.messages.filter(m => m.type === 'ended').length, 2);
});
test('worker valida fontes, limites e caminho da sessão antes de iniciar qualquer processo', t => {
  const f = runtimeFixture(t);
  for (const changes of [
    { track: { source: 'audio', url: 'http://127.0.0.1/private.mp3' } },
    { maxMinutes: 121 }, { volume: 101 },
    { track: { source: 'youtube', url: 'https://www.youtube.com/watch?v=synthetic00' },
      accessArgs: ['--cookies', '/outside/cookies.txt', '--match-filters', 'availability=public', '--match-filters', 'availability=unlisted'] },
  ]) {
    f.runtime.message({ ...descriptor('e'.repeat(16)), ...changes, type: 'play' });
    assert.equal(f.messages.at(-1).failed, true);
  }
  assert.equal(f.processes.length, 0);
});
test('falha de inicialização da fonte interrompe apenas a faixa e permite novo pedido', t => {
  const f = runtimeFixture(t), first = { ...descriptor('f'.repeat(16)), type: 'play' };
  f.runtime.message(first); f.processes[0].emit('error', { code: 'ENOENT' });
  assert.equal(f.messages.at(-1).category, 'unavailable'); assert.equal(f.runtime.current, null);
  f.runtime.message({ ...first, token: 'a'.repeat(16) }); f.player.begin();
  assert.equal(f.messages.at(-1).type, 'playing');
});
test('worker aceita somente a sessão privada preparada e conserva os filtros públicos do YouTube', t => {
  const f = runtimeFixture(t), root = mkdtempSync(join(tmpdir(), 'taverna-audio-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const directory = join(root, 'youtube-sessoes', 'synthetic'), file = join(directory, 'cookies.txt');
  mkdirSync(directory, { recursive: true }); writeFileSync(file, '# synthetic, no credentials');
  f.runtime.dataDir = root;
  const accessArgs = ['--cookies', file, '--match-filters', 'availability=public', '--match-filters', 'availability=unlisted'];
  f.runtime.message({ ...descriptor('c'.repeat(16)), type: 'play', accessArgs,
    track: { source: 'youtube', url: 'https://www.youtube.com/watch?v=synthetic00' } });
  assert.equal(f.processes.length, 2);
  assert.ok(accessArgs.every(arg => f.processes[0].args.includes(arg)));
  assert.doesNotMatch(JSON.stringify(f.messages), /cookies\.txt|synthetic, no credentials/);
});
test('limite inicial de 60 segundos e falha inesperada encerram os recursos isolados', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const f = runtimeFixture(t);
  f.runtime.message({ ...descriptor('d'.repeat(16)), type: 'play' });
  t.mock.timers.tick(60000);
  assert.equal(f.messages.at(-1).category, 'timeout');
  assert.ok(f.processes.every(proc => proc.killed));
  const bridge = fixture(t);
  bridge.worker.emit('exit', 1);
  await bridge.engine.close();
  assert.equal(bridge.engine.closed, true); assert.equal(bridge.released(), 1);
  assert.equal(bridge.errors[0].code, 'MUSIC_unavailable');
});
async function clockSession(t, realFfmpeg = false) {
  const shared = new SharedArrayBuffer(32), counter = new Int32Array(shared);
  const engine = new IsolatedAudioSession({ guildId: 'synthetic-guild', channelId: 'synthetic-voice', tools,
    adapterCreator: () => ({ sendPayload: () => true, destroy() {} }),
  }, { workerFactory: options => new Worker(new URL('./fixtures/audio-clock.test.js', import.meta.url),
    { ...options, workerData: { ...options.workerData, shared, realFfmpeg } }) });
  const errors = []; engine.connection.on('error', e => errors.push(e)); engine.player.on('error', e => errors.push(e));
  t.after(() => engine.close());
  await entersState(engine.connection, 'ready', 10000);
  const started = once(engine.player, A.Playing);
  engine.play(descriptor('d'.repeat(16))); await started;
  await new Promise(resolve => setTimeout(resolve, 100));
  return { engine, counter, errors };
}
test('player e encoder reais continuam consumindo áudio durante 600 ms de bloqueio síncrono do pai', async t => {
  const f = await clockSession(t);
  Atomics.store(f.counter, 3, 1);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 600);
  Atomics.store(f.counter, 3, 0);
  assert.ok(Atomics.load(f.counter, 4) >= 12, 'O áudio deve avançar enquanto o pai está bloqueado.');
  assert.ok(Atomics.load(f.counter, 5) < 300000, 'O relógio do áudio não deve herdar a pausa de 600 ms.');
  assert.equal(Atomics.load(f.counter, 6), 0); assert.equal(f.errors.length, 0);
});
test('FFmpeg e codificador reais funcionam no worker com pausa, volume e encerramento sem Discord', async t => {
  const f = await clockSession(t, true);
  f.engine.player.pause(); await new Promise(resolve => setTimeout(resolve, 100));
  const paused = Atomics.load(f.counter, 0);
  await new Promise(resolve => setTimeout(resolve, 120));
  assert.ok(Atomics.load(f.counter, 0) - paused <= 1);
  f.engine.resource.volume.setVolume(.55); f.engine.player.unpause();
  await new Promise(resolve => setTimeout(resolve, 120));
  assert.ok(Atomics.load(f.counter, 0) - paused >= 2);
  const ended = once(f.engine.player, A.Idle); f.engine.player.stop(); await ended;
  await f.engine.close(); assert.equal(f.engine.worker.threadId, -1);
  assert.equal(f.errors.length, 0);
});
test('MySQL real pode aguardar 400 ms sem bloquear o player e o encoder do worker', { skip: process.env.TAVERNA_TEST_MYSQL !== '1' }, async t => {
  const f = await clockSession(t);
  // Somente o servidor local de testes; não usa MYSQL_* da instalação.
  const db = new MysqlConnection({ host: '127.0.0.1', port: 33316, user: 'root', password: '', database: 'mysql' });
  t.after(() => db.close());
  Atomics.store(f.counter, 3, 1);
  assert.equal(db.prepare('SELECT SLEEP(?) AS waited').get(.4).waited, 0);
  Atomics.store(f.counter, 3, 0);
  assert.ok(Atomics.load(f.counter, 4) >= 8, 'O áudio deve avançar enquanto o driver espera o MySQL.');
  assert.ok(Atomics.load(f.counter, 5) < 300000);
  assert.equal(f.errors.length, 0);
});
