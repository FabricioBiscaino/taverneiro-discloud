// Auxiliar executado somente como worker pelos testes. Nunca abre conexão Discord.
import { parentPort, workerData } from 'node:worker_threads';
import { EventEmitter } from 'node:events';
import { Readable, PassThrough } from 'node:stream';
import { performance } from 'node:perf_hooks';
import { spawn } from 'node:child_process';
import ffmpeg from 'ffmpeg-static';
import { createAudioPlayer, createAudioResource, NoSubscriberBehavior } from '@discordjs/voice';
import { AudioRuntime } from '../../../src/music-audio-runtime.js';
const counter = new Int32Array(workerData.shared);
counter[6] = Number(Object.keys(process.env).some(key => /^MYSQL_|TAVERNA_MASTER_KEY|DISCORD_TOKEN/.test(key)));
let previous = 0;
const runtime = new AudioRuntime({ port: parentPort, ...workerData }, {
  joinVoiceChannel(options) {
    const connection = Object.assign(new EventEmitter(), { state: { status: 'ready' }, subscribe() {},
      destroy() { this.state = { status: 'destroyed' }; this.emit('stateChange', {}, this.state); } });
    options.adapterCreator({ onVoiceServerUpdate() {}, onVoiceStateUpdate() {}, destroy() {} });
    return connection;
  },
  createAudioPlayer: () => createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Play } }),
  createAudioResource(stream, options) {
    const resource = createAudioResource(stream, options), read = resource.read.bind(resource);
    resource.read = () => {
      const packet = read();
      if (packet) {
        const now = performance.now(); Atomics.add(counter, 0, 1);
        if (Atomics.load(counter, 3)) {
          Atomics.add(counter, 4, 1);
          if (previous) Atomics.store(counter, 5, Math.max(Atomics.load(counter, 5), Math.round((now - previous) * 1000)));
        }
        previous = now;
      }
      return packet;
    };
    return resource;
  },
  spawn(_command, _args, options) {
    if (workerData.realFfmpeg) return spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '2',
      '-ac', '2', '-f', 's16le', 'pipe:1'], options);
    const proc = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stderr: new PassThrough(),
      stdout: Readable.from(Array.from({ length: 200 }, () => Buffer.alloc(3840)), { objectMode: false }),
      exitCode: null, kill() { this.exitCode = 0; this.stdout.destroy(); this.stdin.destroy(); this.stderr.destroy(); return true; } });
    return proc;
  },
});
parentPort.on('message', message => { runtime.message(message); if (message.type === 'destroy') parentPort.close(); });
parentPort.on('close', () => runtime.destroy());
process.on('exit', () => runtime.destroy());
