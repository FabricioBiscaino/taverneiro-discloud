/** Execução exclusiva do áudio. Este módulo não abre banco nem cofre. */
import { spawn } from 'node:child_process';
import { existsSync, lstatSync, realpathSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import {
  joinVoiceChannel, createAudioPlayer, createAudioResource, entersState,
  AudioPlayerStatus as A, VoiceConnectionStatus as V, NoSubscriberBehavior, StreamType,
} from '@discordjs/voice';
import { classifyInput, ytArgs } from './music.js';
import { audioFailureMessage } from './music-errors.js';
import { youtubeEnvironment } from './youtube-access.js';

export class AudioRuntime {
  constructor({ port, guildId, channelId, tools, dataDir }, dependencies = {}) {
    this.port = port; this.guildId = guildId; this.channelId = channelId;
    this.tools = tools; this.dataDir = dataDir; this.current = null; this.closed = false;
    this.audio = { spawn, joinVoiceChannel, createAudioPlayer, createAudioResource, entersState, ...dependencies };
    this.connection = this.audio.joinVoiceChannel({
      guildId, channelId, selfDeaf: true, selfMute: false,
      adapterCreator: methods => {
        this.gateway = methods;
        return { sendPayload: payload => { this.send({ type: 'gateway', payload }); return !this.closed; }, destroy() {} };
      },
    });
    this.player = this.audio.createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
    this.connection.subscribe(this.player);
    this.connection.on('stateChange', (_old, state) => {
      this.send({ type: 'connection', status: state.status });
      if (state.status === V.Destroyed && !this.closed) this.fatal();
    });
    this.connection.on('error', () => this.fatal());
    this.connection.on(V.Disconnected, async () => {
      try {
        await Promise.race([
          this.audio.entersState(this.connection, V.Signalling, 5000),
          this.audio.entersState(this.connection, V.Connecting, 5000),
        ]);
      } catch { this.fatal(); }
    });
    this.player.on(A.Playing, (_old, state) => {
      const track = this.current;
      if (!track || state.resource !== track.resource || track.started) return;
      track.started = true; clearTimeout(track.timer);
      this.send({ type: 'playing', token: track.token });
    });
    this.player.on(A.Idle, previous => {
      const track = this.current;
      if (track && previous.resource === track.resource)
        this.finish(track, !track.started || !!track.category, track.category ?? 'decode');
    });
    this.player.on('error', error => {
      const track = this.current;
      if (track && error.resource === track.resource) this.finish(track, true, track.category ?? 'decode');
    });
    this.send({ type: 'connection', status: this.connection.state.status });
  }
  send(message) { if (!this.closed) this.port.postMessage(message); }
  sessionArgs(args, source) {
    if (!Array.isArray(args)) throw Error('Sessão inválida.');
    if (!args.length) return [];
    if (source !== 'youtube' || args.length !== 6 || args[0] !== '--cookies' ||
        args[2] !== '--match-filters' || args[3] !== 'availability=public' ||
        args[4] !== '--match-filters' || args[5] !== 'availability=unlisted' || typeof args[1] !== 'string')
      throw Error('Sessão inválida.');
    const file = resolve(args[1]), directory = dirname(file), parent = resolve(this.dataDir, 'youtube-sessoes');
    if (dirname(directory) !== parent || !existsSync(file) ||
        lstatSync(file).isSymbolicLink() || !lstatSync(file).isFile() ||
        realpathSync(parent) !== parent || realpathSync(directory) !== directory || realpathSync(file) !== file)
      throw Error('Sessão fora da pasta privada.');
    return args;
  }
  message(message) {
    if (this.closed || !message || typeof message !== 'object') return;
    if (message.type === 'voiceServer') return this.gateway?.onVoiceServerUpdate(message.data);
    if (message.type === 'voiceState') return this.gateway?.onVoiceStateUpdate(message.data);
    if (message.type === 'destroy') return this.destroy();
    if (message.type === 'play') return this.play(message);
    const track = this.current;
    if (!track || message.token !== track.token) return;
    if (message.type === 'stop') this.finish(track, false);
    else if (message.type === 'pause') this.player.pause();
    else if (message.type === 'resume') this.player.unpause();
    else if (message.type === 'volume' && Number.isFinite(message.value) && message.value >= 0 && message.value <= 1)
      track.resource?.volume?.setVolume(message.value);
  }
  play(message) {
    if (!/^[a-f0-9]{16}$/.test(message.token ?? '')) return;
    if (this.current) this.dispose(this.current);
    this.current = null; this.player.stop(true);
    const track = { token: message.token, started: false, processes: [], category: null, resource: null };
    this.current = track;
    const active = () => !this.closed && this.current === track;
    const watch = (proc, kind) => {
      let diagnostic = '';
      proc.stderr.on('data', bytes => {
        if (!active()) return;
        diagnostic = (diagnostic + bytes.toString()).slice(-4096);
        const category = audioFailureMessage(diagnostic, kind);
        if (category && !['blocked', 'auth'].includes(track.category)) track.category = category;
      });
      proc.on('error', () => { if (active()) this.finish(track, true, 'unavailable'); });
      proc.on('close', code => {
        if (code && active()) this.finish(track, true, track.category ?? (kind === 'youtube' ? 'source' : 'decode'));
      });
    };
    try {
      const input = classifyInput(message.track?.url ?? '');
      if (input.type !== message.track.source || input.input.startsWith('ytsearch') ||
          !Number.isInteger(message.maxMinutes) || message.maxMinutes < 1 || message.maxMinutes > 120 ||
          !Number.isFinite(message.volume) || message.volume < 0 || message.volume > 100)
        throw Error('Faixa inválida.');
      const accessArgs = this.sessionArgs(message.accessArgs ?? [], input.type),
        env = youtubeEnvironment();
      let source;
      if (input.type === 'youtube') {
        source = this.audio.spawn(this.tools.youtube.command,
          [...this.tools.youtube.args, ...ytArgs, ...accessArgs, '-f', 'bestaudio/best', '--no-progress',
            '--max-filesize', '250M', '-o', '-', '--', input.input],
          { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env });
        track.processes.push(source); watch(source, 'youtube');
      }
      const args = ['-hide_banner', '-loglevel', 'error'];
      if (!source) args.push('-protocol_whitelist', 'https,http,tls,tcp,crypto', '-reconnect', '1',
        '-reconnect_streamed', '1', '-reconnect_delay_max', '5');
      const ffmpeg = this.audio.spawn(this.tools.ffmpeg,
        [...args, '-i', source ? 'pipe:0' : input.input, '-t', String(message.maxMinutes * 60),
          '-vn', '-f', 's16le', '-ar', '48000', '-ac', '2', 'pipe:1'],
        { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env });
      track.processes.push(ffmpeg);
      ffmpeg.stdin.on('error', () => {});
      if (source) source.stdout.pipe(ffmpeg.stdin); else ffmpeg.stdin.end();
      watch(ffmpeg, 'ffmpeg');
      track.resource = this.audio.createAudioResource(ffmpeg.stdout, { inputType: StreamType.Raw, inlineVolume: true });
      track.resource.volume.setVolume(message.volume / 100);
      this.player.play(track.resource);
      if (active() && !track.started) {
        track.timer = setTimeout(() => this.finish(track, true, 'timeout'), 60000);
        track.timer.unref?.();
      }
    } catch { if (active()) this.finish(track, true, 'unavailable'); }
  }
  dispose(track) {
    clearTimeout(track.timer);
    for (const proc of track.processes) {
      proc.stdout?.unpipe(); proc.stdin?.destroy();
      if (proc.exitCode === null) proc.kill();
    }
    track.processes = [];
  }
  finish(track, failed, category = null) {
    if (this.closed || this.current !== track) return;
    this.current = null;
    this.dispose(track); this.player.stop(true);
    this.send({ type: 'ended', token: track.token, failed, category });
  }
  fatal() {
    if (this.closed) return;
    this.send({ type: 'fatal' }); this.destroy();
  }
  destroy() {
    if (this.closed) return;
    this.closed = true;
    if (this.current) this.dispose(this.current);
    this.current = null; this.player.stop(true);
    if (this.connection.state.status !== V.Destroyed) this.connection.destroy(false);
  }
}
