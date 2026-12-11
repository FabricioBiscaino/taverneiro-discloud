/** Ponte de controle: o worker possui os processos, o relógio e os sockets de áudio. */
import { Worker } from 'node:worker_threads';
import { EventEmitter } from 'node:events';
import { AudioPlayerStatus as A, VoiceConnectionStatus as V } from '@discordjs/voice';
import { audioFailure } from './music-errors.js';
import { youtubeEnvironment } from './youtube-access.js';

export class IsolatedAudioSession {
  constructor({ guildId, channelId, adapterCreator, tools, dataDir }, { workerFactory } = {}) {
    this.closed = false;
    this.adapter = null;
    this.resource = null;
    this.connection = Object.assign(new EventEmitter(), {
      joinConfig: { guildId, channelId }, state: { status: V.Signalling },
      subscribe() {}, destroy: () => this.close(),
    });
    this.player = Object.assign(new EventEmitter(), {
      state: { status: A.Idle },
      pause: () => this.control('pause', A.Paused),
      unpause: () => this.control('resume', A.Playing),
      stop: () => this.control('stop'),
    });
    const options = {
      workerData: { guildId, channelId, tools, dataDir },
      // Não herdar MYSQL_*, chave do cofre, token do bot ou opções de diagnóstico do pai.
      env: youtubeEnvironment(), execArgv: [], stdout: true, stderr: true,
    };
    this.worker = workerFactory
      ? workerFactory(options)
      : new Worker(new URL('./music-audio-worker.js', import.meta.url), options);
    this.worker.stdout?.resume(); this.worker.stderr?.resume();
    this.exited = new Promise(resolve => this.worker.once('exit', resolve));
    this.worker.on('message', message => this.receive(message));
    this.worker.on('error', () => this.fatal());
    this.worker.on('exit', () => { if (!this.closed) this.fatal(); });
    try {
      this.adapter = adapterCreator({
        onVoiceServerUpdate: data => this.send({ type: 'voiceServer', data }),
        onVoiceStateUpdate: data => {
          if (data?.guild_id === guildId && typeof data.channel_id === 'string')
            this.connection.joinConfig.channelId = data.channel_id;
          this.send({ type: 'voiceState', data });
        },
        destroy: () => this.fatal(),
      });
    } catch {
      void this.close();
      throw audioFailure('unavailable');
    }
  }
  send(message) {
    if (this.closed) return false;
    try { this.worker.postMessage(message); return true; }
    catch { this.fatal(); return false; }
  }
  connectionState(status) {
    const previous = this.connection.state;
    if (previous.status === status) return;
    this.connection.state = { status };
    this.connection.emit('stateChange', previous, this.connection.state);
    this.connection.emit(status, previous, this.connection.state);
  }
  receive(message) {
    if (this.closed || !message || typeof message !== 'object') return;
    if (message.type === 'gateway') {
      const p = message.payload;
      // A ponte só pode transmitir a presença de voz desta sessão.
      if (p?.op !== 4 || p.d?.guild_id !== this.connection.joinConfig.guildId ||
          (p.d.channel_id !== null && p.d.channel_id !== this.connection.joinConfig.channelId) ||
          typeof p.d.self_deaf !== 'boolean' || typeof p.d.self_mute !== 'boolean') return this.fatal();
      let sent = false;
      try { sent = this.adapter?.sendPayload(p) === true; } catch {}
      if (!sent) this.fatal();
      return;
    }
    if (message.type === 'connection') {
      if (!Object.values(V).includes(message.status)) return;
      if (message.status === V.Destroyed) return this.fatal();
      this.connectionState(message.status);
      return;
    }
    if (message.type === 'fatal') return this.fatal();
    if (!this.resource || message.token !== this.resource.token) return;
    if (message.type === 'playing') {
      const previous = this.player.state;
      this.player.state = { status: A.Playing, resource: this.resource };
      this.player.emit(A.Playing, previous, this.player.state);
    } else if (message.type === 'ended') {
      const previous = { ...this.player.state, resource: this.resource };
      this.resource = null;
      this.player.state = { status: A.Idle };
      if (message.failed) {
        const error = audioFailure(message.category);
        error.resource = previous.resource;
        error.category = error.code.slice(6);
        this.player.emit('error', error);
      } else this.player.emit(A.Idle, previous, this.player.state);
    }
  }
  play(descriptor) {
    if (this.closed || !/^[a-f0-9]{16}$/.test(descriptor.token ?? '')) throw audioFailure('unavailable');
    const resource = {
      token: descriptor.token,
      volume: { setVolume: value => this.send({ type: 'volume', token: descriptor.token, value }) },
    };
    this.resource = resource;
    this.player.state = { status: A.Buffering, resource };
    if (!this.send({ ...descriptor, type: 'play' })) throw audioFailure('unavailable');
    return resource;
  }
  control(type, status) {
    if (!this.resource || this.closed) return false;
    const sent = this.send({ type, token: this.resource.token });
    if (sent && status) this.player.state = { status, resource: this.resource };
    return sent;
  }
  fatal() {
    if (this.closed) return;
    // Retira o adaptador imediatamente para não apagar o adaptador de uma nova sessão.
    const error = audioFailure('unavailable');
    void this.close();
    const report = () => { if (this.connection.listenerCount('error')) this.connection.emit('error', error); };
    if (this.connection.listenerCount('error')) report(); else queueMicrotask(report);
  }
  close() {
    if (this.closing) return this.closing;
    this.closed = true;
    const adapter = this.adapter; this.adapter = null;
    try {
      adapter?.sendPayload({ op: 4, d: { guild_id: this.connection.joinConfig.guildId,
        channel_id: null, self_deaf: true, self_mute: false } });
    } catch {}
    try { adapter?.destroy(); } catch {}
    this.connectionState(V.Destroyed);
    this.resource = null; this.player.state = { status: A.Idle };
    try { this.worker.postMessage({ type: 'destroy' }); } catch {}
    this.closing = (async () => {
      let timer;
      const timeout = new Promise(resolve => { timer = setTimeout(resolve, 4000); timer.unref?.(); });
      await Promise.race([this.exited, timeout]); clearTimeout(timer);
      try { await this.worker.terminate(); } catch {}
    })();
    return this.closing;
  }
}
