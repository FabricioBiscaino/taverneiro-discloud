import { messageText } from './message-templates.js';
import { randomBytes } from 'node:crypto';
import { skipVoteStatus } from './music-votes.js';
import { YoutubeAccess } from './youtube-access.js';
import { audioFailure, audioFailureMessage, audioProcessFailure } from './music-errors.js';
/**
 * Fila, reprodução e controles da Mesa do Bardo.
 * Volume, duração e limites ficam no painel; preserve a validação das fontes de áudio.
 * Consulte MANUTENCAO.md para localizar configurações e pontos de segurança.
 */
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import ffmpegPath from 'ffmpeg-static';
const ffmpegBinary = process.env.FFMPEG_PATH || ffmpegPath;
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits as P,
} from 'discord.js';
import {
  AudioPlayerStatus,
  VoiceConnectionStatus,
  StreamType,
  NoSubscriberBehavior,
  createAudioPlayer,
  createAudioResource,
  entersState,
  joinVoiceChannel,
} from '@discordjs/voice';
import { UserError, publicHttps, embed, cut, duration } from './utils.js';
import { isCommandEnabled } from './command-visibility.js';
import { PublicationMaintenance } from './publication-maintenance.js';

const exec = promisify(execFile);
export function ytCommand() {
  if (process.env.YTDLP_PATH) return { command: process.env.YTDLP_PATH, args: [] };
  const python = process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python';
  return {
    command: existsSync(resolve(python))
      ? resolve(python)
      : process.platform === 'win32'
        ? 'python'
        : 'python3',
    args: ['-m', 'yt_dlp'],
  };
}
export const ytArgs = [
  '--ignore-config',
  '--no-cache-dir',
  '--no-playlist',
  '--no-warnings',
  '--js-runtimes',
  `node:${process.execPath}`,
];
const youtubeHosts = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
]);
const audioHosts = new Set(['cdn.discordapp.com', 'media.discordapp.net']);

export function classifyInput(query) {
  const input = query.trim();
  if (!input || input.length > 500)
    throw new UserError('Digite o nome da música ou um link, com até 500 caracteres.');
  if (/^[a-z][a-z\d+.-]*:/i.test(input)) {
    const url = publicHttps(input);
    if (youtubeHosts.has(url.hostname)) return { type: 'youtube', input: url.href };
    if (audioHosts.has(url.hostname) && /\.(mp3|ogg|opus|wav|m4a|webm)$/i.test(url.pathname))
      return { type: 'audio', input: url.href };
    throw new UserError(
      'Aceito links do YouTube e anexos de áudio do Discord. Spotify e Apple Music não fornecem áudio completo para este bot.',
    );
  }
  return { type: 'youtube', input: `ytsearch1:${input}` };
}

export async function resolveTrack(query, maxMinutes = 120, access = new YoutubeAccess(), run = exec) {
  const source = classifyInput(query);
  if (source.type === 'audio')
    return {
      source: 'audio',
      url: source.input,
      title: decodeURIComponent(new URL(source.input).pathname.split('/').at(-1)),
      duration: null,
    };
  const cmd = ytCommand();
  let result;
  const session = access.prepare();
  try {
    const { stdout } = await run(
      cmd.command,
      [...cmd.args, ...ytArgs, ...session.args, '--dump-single-json', '--skip-download', '--', source.input],
      { timeout: 45000, windowsHide: true, maxBuffer: 8 * 1024 * 1024, env: session.env },
    );
    const raw = JSON.parse(stdout);
    result = raw.entries ? raw.entries.find(Boolean) : raw;
  } catch (error) {
    const category = audioProcessFailure(error) ?? audioFailureMessage(String(error.stderr ?? ''), 'youtube');
    if (category) throw new UserError(audioFailure(category).message);
    throw new UserError(
      'Não consegui acessar essa música. Verifique a instalação do yt-dlp e tente outro vídeo público ou um anexo de áudio. Algumas fontes bloqueiam bots.',
    );
  } finally { session.dispose(); }
  if (access.configured() && !['public', 'unlisted'].includes(result?.availability))
    throw new UserError('Escolha um vídeo público ou não listado. O bot não reproduz conteúdo privado da conta autenticada.');
  if (
    !result?.id ||
    result.is_live ||
    !Number.isFinite(result.duration) ||
    result.duration > maxMinutes * 60
  )
    throw new UserError(
      `Escolha uma música de até ${maxMinutes} minutos, sem transmissão ao vivo.`,
    );
  return {
    source: 'youtube',
    url: `https://www.youtube.com/watch?v=${result.id}`,
    title: cut(result.title, 150),
    duration: result.duration,
  };
}

export class TrackQueue {
  constructor(limit = 50) {
    this.items = [];
    this.limit = limit;
  }
  add(track) {
    if (this.items.length >= this.limit)
      throw new UserError('A fila está cheia. Aguarde algumas músicas terminarem.');
    this.items.push(track);
  }
  next() {
    return this.items.shift();
  }
  clear() {
    this.items.length = 0;
  }
  shuffle(random = Math.random) {
    for (let i = this.items.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [this.items[i], this.items[j]] = [this.items[j], this.items[i]];
    }
  }
}

export function musicButtons(token = '') {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('musica:pausa')
      .setLabel('Pausar / continuar')
      .setEmoji('⏯️')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(token ? `musica:pular:${token}` : 'musica:pular')
      .setLabel('Pular')
      .setEmoji('⏭️')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('musica:fila')
      .setLabel('Ver fila')
      .setEmoji('📜')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('musica:parar')
      .setLabel('Parar')
      .setEmoji('⏹️')
      .setStyle(ButtonStyle.Danger),
  );
}

export class MusicService {
  constructor(client, configStore, log = console.error, publications = null, audio = {}) {
    this.audio = {
      spawn, createAudioPlayer, createAudioResource, entersState, joinVoiceChannel, ...audio,
    };
    this.dataDir = audio.dataDir;
    this.youtube = new YoutubeAccess({ vault: audio.vault, dataDir: audio.dataDir });
    this.client = client;
    this.config = configStore;
    this.sessions = new Map();
    this.log = log;
    this.pending = new Set();
    this.publications =
      publications ?? new PublicationMaintenance(client, configStore, undefined, log);
  }
  resolveTrack(query, maxMinutes = this.config.data.musica.maximoMinutos) {
    return resolveTrack(query, maxMinutes, this.youtube);
  }
  async memberAndVoice(i) {
    const cfg = this.config.data;
    if (!isCommandEnabled(cfg, 'musica'))
      throw new UserError('A função de música está desativada no painel do Taverneiro.');
    const commandsChannel = cfg.canais.comandos || cfg.canais.musica;
    if (i.channelId !== commandsChannel)
      throw new UserError(`Use os controles de música em <#${commandsChannel}>.`);
    const member = await i.guild.members.fetch(i.user.id);
    const channel = member.voice.channel;
    if (!channel || channel.type !== ChannelType.GuildVoice)
      throw new UserError('Entre na Mesa do Bardo antes de usar este controle.');
    if (cfg.canais.vozMusica && channel.id !== cfg.canais.vozMusica)
      throw new UserError(`Entre em <#${cfg.canais.vozMusica}> para ouvir música.`);
    const session = this.sessions.get(i.guildId);
    if (session && channel.id !== session.voiceId)
      throw new UserError('Entre no mesmo canal de voz do bot para controlar a fila.');
    const me = i.guild.members.me ?? (await i.guild.members.fetchMe());
    if (!channel.permissionsFor(me)?.has([P.ViewChannel, P.Connect, P.Speak]))
      throw new UserError(
        `Em <#${channel.id}>, permita ao Taverneiro Ver canal, Conectar e Falar. Confira as permissões da sala e da categoria.`,
      );
    if (
      channel.full &&
      !channel.members.has(me.id) &&
      !channel.permissionsFor(me).has(P.MoveMembers)
    )
      throw new UserError('A sala está cheia. Libere uma vaga para o bot.');
    return { member, channel, session };
  }
  createSession(i, channel) {
    const cfg = this.config.data.musica;
    const join = {
      channelId: channel.id,
      guildId: i.guildId,
      adapterCreator: i.guild.voiceAdapterCreator,
      selfDeaf: true,
      selfMute: false,
    };
    const engine = this.audio.createIsolatedSession?.({ ...join, dataDir: this.dataDir,
      tools: { youtube: ytCommand(), ffmpeg: ffmpegBinary } });
    const connection = engine?.connection ?? this.audio.joinVoiceChannel(join);
    const player = engine?.player ?? this.audio.createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
    const session = {
      player,
      connection,
      engine,
      voiceId: channel.id,
      textId: i.channelId,
      queue: new TrackQueue(cfg.limiteFila),
      volume: cfg.volume,
      repeat: false,
      current: null,
      processes: [],
      closed: false,
      timer: null,
    };
    connection.subscribe(player);
    player.on(AudioPlayerStatus.Playing, (_previous, state) => {
      if (state.resource !== session.resource) return;
      session.started = true;
      clearTimeout(session.startTimer);
      void this.notify(
        session,
        `🐉 Tocando: **${session.current.title}** • ${duration(session.current.duration)}`,
        [musicButtons(session.trackToken)],
        session.current,
      );
    });
    player.on(AudioPlayerStatus.Idle, (previous) => {
      if (previous.resource !== session.resource) return;
      this.finishTrack(
        session, session.trackToken,
        !session.skip && (!session.started || !!session.failureCategory),
      );
    });
    player.on('error', (error) => {
      if (error.resource !== session.resource) return;
      session.failureCategory ??= error.category ?? 'decode';
      this.finishTrack(session, session.trackToken, true);
    });
    connection.on('error', () => {
      this.notify(session, 'A conexão de voz falhou. Use /musica tocar para tentar novamente.');
      this.close(i.guildId);
    });
    connection.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([
          this.audio.entersState(connection, VoiceConnectionStatus.Signalling, 5000),
          this.audio.entersState(connection, VoiceConnectionStatus.Connecting, 5000),
        ]);
      } catch {
        this.close(i.guildId);
      }
    });
    this.sessions.set(i.guildId, session);
    return session;
  }
  finishTrack(s, token, failed = false) {
    // Invalide a reprodução antes de encerrar os processos: eventos atrasados são da faixa antiga.
    if (s.closed || !s.current || s.trackToken !== token) return;
    const track = s.current;
    if (failed || (s.repeat && !s.skip)) s.queue.items.unshift(track);
    s.current = null;
    s.resource = null;
    s.trackToken = null;
    s.skip = false;
    s.skipVotes = null;
    clearTimeout(s.startTimer);
    clearTimeout(s.voteTimer);
    this.cleanupAudio(s);
    s.player.stop(true);
    if (failed) {
      s.halted = true;
      const error = audioFailure(s.failureCategory);
      this.log(error);
      void this.notify(s, `${error.message} A fila foi preservada (${s.queue.items.length} músicas). Use /musica continuar para tentar novamente ou /musica pular para remover esta faixa.`);
      clearTimeout(s.timer);
      s.timer = setTimeout(() => this.close(s.connection.joinConfig.guildId),
        this.config.data.musica.sairAposMinutos * 60000);
      s.timer.unref?.();
    } else {
      // Termine a transição do player antes de instalar o próximo recurso.
      queueMicrotask(() => this.advance(s).catch(this.log));
    }
  }
  releaseYoutubeAccess(access) {
    try { access?.dispose(); }
    catch { this.log(new Error('Não foi possível remover uma sessão temporária do YouTube. Confira a pasta privada de dados.')); }
  }
  cleanupAudio(s) {
    const processes = s.processes;
    s.processes = [];
    const access = s.youtubeAccess;
    s.youtubeAccess = null;
    for (const process of processes) {
      process.stdout?.unpipe();
      process.stdin?.destroy();
      if (process.exitCode === null) process.kill();
    }
    this.releaseYoutubeAccess(access);
  }
  notify(s, content, components = [], track = null) {
    if (!isCommandEnabled(this.config.data, 'musica') || s.closed) return Promise.resolve();
    const generation = s.trackToken;
    return this.publications
      .music(
        s,
        { content: messageText('musica', content), components, allowedMentions: { parse: [] } },
        () => !s.closed && s.trackToken === generation && (!track || (s.current === track && !s.skip)),
      )
      .catch(this.log);
  }
  clearNotice(s, terminal = false) {
    const guild = s.connection?.joinConfig.guildId;
    return this.publications
      .removeMusic(s, () =>
        terminal ? !this.sessions.has(guild) : !s.closed && !s.current && !s.queue.items.length,
      )
      .catch(this.log);
  }
  async add(i, query) {
    if (!isCommandEnabled(this.config.data, 'musica'))
      throw new UserError('A função de música está desativada no painel do Taverneiro.');
    if (this.pending.has(i.guildId))
      throw new UserError('Estou preparando outra música. Tente novamente em alguns segundos.');
    this.pending.add(i.guildId);
    try {
      const { channel } = await this.memberAndVoice(i);
      const track = {
        ...(await this.resolveTrack(query)),
        requestedBy: i.user.id,
      };
      // A pessoa pode sair ou mudar de sala enquanto a fonte é consultada.
      const check = await this.memberAndVoice(i);
      if (check.channel.id !== channel.id)
        throw new UserError('Você mudou de sala. Faça o pedido novamente.');
      const s = check.session ?? this.createSession(i, channel);
      try {
        await this.audio.entersState(s.connection, VoiceConnectionStatus.Ready, 20000);
      } catch {
        this.close(i.guildId);
        throw new UserError(
          'Não consegui entrar na voz. Confira a conexão e as permissões do bot.',
        );
      }
      clearTimeout(s.timer);
      s.queue.add(track);
      if (!s.current) await this.advance(s);
      return `🎶 **${track.title}** adicionada à fila (${duration(track.duration)}).`;
    } finally {
      this.pending.delete(i.guildId);
    }
  }
  async playSaved(i, tracks) {
    if (!isCommandEnabled(this.config.data, 'musica'))
      throw new UserError('A função de música está desativada no painel do Taverneiro.');
    if (this.pending.has(i.guildId))
      throw new UserError('Estou preparando outro pedido de música. Aguarde alguns segundos.');
    if (!Array.isArray(tracks) || !tracks.length || tracks.length > 50)
      throw new UserError('Escolha uma playlist com 1 a 50 músicas.');
    const checked = tracks.map((track) => {
      const source = classifyInput(track.url);
      if (
        source.input.startsWith('ytsearch') ||
        source.type !== track.source ||
        (track.duration != null &&
          (!Number.isFinite(track.duration) ||
            track.duration <= 0 ||
            track.duration > this.config.data.musica.maximoMinutos * 60))
      )
        throw new UserError(
          'Uma música salva não atende aos limites atuais. Remova-a e adicione um link válido novamente.',
        );
      return {
        source: track.source,
        url: track.url,
        title: cut(track.title, 150),
        duration: track.duration,
        requestedBy: i.user.id,
      };
    });
    this.pending.add(i.guildId);
    try {
      const { channel, session } = await this.memberAndVoice(i);
      if (
        (session?.queue.items.length ?? 0) + checked.length >
        (session?.queue.limit ?? this.config.data.musica.limiteFila)
      )
        throw new UserError(
          'A playlist não cabe na fila atual. Aguarde ou remova algumas músicas.',
        );
      const s = session ?? this.createSession(i, channel);
      try {
        await this.audio.entersState(s.connection, VoiceConnectionStatus.Ready, 20000);
      } catch {
        this.close(i.guildId);
        throw new UserError(
          'Não consegui conectar à Mesa do Bardo. Confira as permissões e a conexão.',
        );
      }
      const current = await this.memberAndVoice(i);
      if (current.channel.id !== channel.id)
        throw new UserError('Você mudou de sala. Faça o pedido novamente.');
      clearTimeout(s.timer);
      for (const track of checked) s.queue.add(track);
      if (!s.current) await this.advance(s);
      return `🎶 ${checked.length} músicas da playlist foram adicionadas à Mesa do Bardo.`;
    } finally {
      this.pending.delete(i.guildId);
    }
  }
  async advance(s) {
    if (!isCommandEnabled(this.config.data, 'musica')) {
      this.closeAll();
      return;
    }
    if (s.closed || s.current || s.halted) return;
    const track = s.queue.next();
    if (!track) {
      await this.clearNotice(s);
      if (s.closed || s.current || s.queue.items.length) return;
      s.timer = setTimeout(
        () => this.close(s.connection.joinConfig.guildId),
        this.config.data.musica.sairAposMinutos * 60000,
      );
      return;
    }
    s.current = track;
    s.trackToken = randomBytes(8).toString('hex');
    const token = s.trackToken;
    s.started = false;
    s.failureCategory = null;
    clearTimeout(s.timer);
    const active = () => !s.closed && s.current === track && s.trackToken === token;
    if (s.engine) {
      try {
        const access = track.source === 'youtube' ? this.youtube.prepare() : null;
        s.youtubeAccess = access;
        s.resource = s.engine.play({ token, track: { source: track.source, url: track.url },
          maxMinutes: this.config.data.musica.maximoMinutos, volume: s.volume,
          accessArgs: access?.args ?? [] });
      } catch (error) {
        s.failureCategory = error.code === 'MUSIC_auth' ? 'auth' : 'unavailable';
        this.finishTrack(s, token, true);
      }
      if (active()) await this.notify(s, `🐉 Preparando: **${track.title}** • ${duration(track.duration)}`,
        [musicButtons(s.trackToken)], track);
      return;
    }
    const watch = (process, kind) => {
      let diagnostic = '';
      process.stderr.on('data', (bytes) => {
        if (!active()) return;
        // Apenas uma janela curta em memória; nunca registre ou persista a saída bruta da fonte.
        diagnostic = (diagnostic + bytes.toString()).slice(-4096);
        const category = audioFailureMessage(diagnostic, kind);
        if (category && !['blocked', 'auth'].includes(s.failureCategory)) s.failureCategory = category;
      });
      process.on('error', () => {
        if (!active()) return;
        s.failureCategory = 'unavailable';
        this.finishTrack(s, token, true);
      });
      process.on('close', (code) => {
        if (code && active()) {
          s.failureCategory ??= kind === 'youtube' ? 'source' : 'decode';
          this.finishTrack(s, token, true);
        }
      });
    };
    let source;
    try {
      s.skipVotes = null;
      clearTimeout(s.voteTimer);
      let input = track.url;
      const args = ['-hide_banner', '-loglevel', 'error'];
      if (track.source === 'youtube') {
        const cmd = ytCommand();
        const access = this.youtube.prepare();
        s.youtubeAccess = access;
        source = this.audio.spawn(
          cmd.command,
          [
            ...cmd.args,
            ...ytArgs,
            ...access.args,
            '-f',
            'bestaudio/best',
            '--no-progress',
            '--max-filesize',
            '250M',
            '-o',
            '-',
            '--',
            track.url,
          ],
          { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: access.env },
        );
        input = 'pipe:0';
        s.processes.push(source);
        source.once('close', () => this.releaseYoutubeAccess(access));
        watch(source, 'youtube');
      } else
        args.push(
          '-protocol_whitelist',
          'https,http,tls,tcp,crypto',
          '-reconnect',
          '1',
          '-reconnect_streamed',
          '1',
          '-reconnect_delay_max',
          '5',
        );
      const ffmpeg = this.audio.spawn(
        ffmpegBinary,
        [
          ...args,
          '-i',
          input,
          '-t',
          String(this.config.data.musica.maximoMinutos * 60),
          '-vn',
          '-f',
          's16le',
          '-ar',
          '48000',
          '-ac',
          '2',
          'pipe:1',
        ],
        { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] },
      );
      if (source) source.stdout.pipe(ffmpeg.stdin);
      else ffmpeg.stdin.end();
      ffmpeg.stdin.on('error', () => {});
      watch(ffmpeg, 'ffmpeg');
      s.processes.push(ffmpeg);
      const resource = this.audio.createAudioResource(ffmpeg.stdout, {
        inputType: StreamType.Raw,
        inlineVolume: true,
      });
      resource.volume.setVolume(s.volume / 100);
      s.resource = resource;
      s.player.play(resource);
      if (active() && !s.started) {
        s.startTimer = setTimeout(() => {
          if (!active()) return;
          s.failureCategory = 'timeout';
          this.finishTrack(s, token, true);
        }, 60000);
        s.startTimer.unref?.();
      }
    } catch (error) {
      if (active()) {
        s.failureCategory = error.code === 'MUSIC_auth' ? 'auth' : 'unavailable';
        this.finishTrack(s, token, true);
      }
      return;
    }
    if (!active()) return;
    await this.notify(
      s,
      `🐉 ${s.started ? 'Tocando' : 'Preparando'}: **${track.title}** • ${duration(track.duration)}`,
      [musicButtons(s.trackToken)],
      track,
    );
  }
  async control(i, action, value) {
    if (!isCommandEnabled(this.config.data, 'musica'))
      throw new UserError('A função de música está desativada no painel do Taverneiro.');
    if (action === 'fila') return this.queueEmbed(i.guildId);
    const { session: s, member: requester } = await this.memberAndVoice(i);
    if (!s) throw new UserError('A Mesa do Bardo está vazia. Use /musica tocar.');
    if ((action === 'continuar' || action === 'pausa') && s.halted) {
      s.halted = false;
      clearTimeout(s.timer);
      await this.advance(s);
      return s.halted ? 'A fonte continua indisponível. A fila foi preservada.' : '▶️ Tentando retomar a fila preservada.';
    }
    if (action === 'pular' && s.halted) {
      // Uma fila interrompida também deve respeitar a política de acesso ao controle Pular.
      if (i.isButton?.()) throw new UserError('Use /musica pular para remover a faixa da fila interrompida.');
      const member = requester;
      if (member.pending || member.user.bot || member.isCommunicationDisabled?.())
        throw new UserError('Conclua a triagem e aguarde terminar o tempo de espera antes de controlar a música.');
      const staff = [P.ManageGuild, P.ManageMessages, P.ModerateMembers].some((p) => member.permissions?.has(p)) ||
        (this.config.data.atividades?.cargosEquipe ?? []).some((id) => member.roles?.cache?.has(id));
      if (!staff && this.config.data.melhorias?.musica?.votacaoPular !== false)
        throw new UserError('A fila está interrompida. Peça à equipe para remover a faixa com falha ou tente /musica continuar.');
      s.queue.next();
      s.halted = false;
      clearTimeout(s.timer);
      await this.advance(s);
      return '⏭️ Faixa com falha removida. Preparando a próxima música.';
    }
    if (action === 'pausa') {
      const paused = s.player.state.status === AudioPlayerStatus.Paused;
      paused ? s.player.unpause() : s.player.pause();
      return paused ? '▶️ Reprodução retomada.' : '⏸️ Música pausada.';
    }
    if (action === 'pausar') {
      s.player.pause();
      return '⏸️ Música pausada.';
    }
    if (action === 'continuar') {
      s.player.unpause();
      return '▶️ Reprodução retomada.';
    }
    if (action === 'pular') {
      if (!s.current || s.skip)
        throw new UserError(
          'Nenhuma música está tocando ou a próxima faixa já está sendo preparada.',
        );
      if (i.isButton?.()) {
        const ref = this.publications.store.data.musicaCartoes?.[`${i.guildId}:${s.textId}`];
        if (
          !ref ||
          i.message?.id !== ref.message ||
          i.message?.author?.id !== this.client.user.id ||
          i.customId.split(':')[2] !== s.trackToken
        )
          throw new UserError('Use o botão Pular do aviso da música atual.');
      }
      const trackAtClick = s.current,
        tokenAtClick = s.trackToken;
      const { member, session: currentSession } = await this.memberAndVoice(i);
      if (
        !isCommandEnabled(this.config.data, 'musica') ||
        currentSession !== s ||
        s.closed ||
        s.skip ||
        s.current !== trackAtClick ||
        s.trackToken !== tokenAtClick
      )
        throw new UserError(
          'A música mudou enquanto seu pedido era validado. Use o controle da faixa atual.',
        );
      if (member.pending || member.user.bot || member.isCommunicationDisabled?.())
        throw new UserError(
          'Conclua a triagem e aguarde terminar o tempo de espera antes de controlar a música.',
        );
      const staff =
        [P.ManageGuild, P.ManageMessages, P.ModerateMembers].some((p) =>
          member.permissions?.has(p),
        ) ||
        (this.config.data.atividades?.cargosEquipe ?? []).some((id) =>
          member.roles?.cache?.has(id),
        );
      const settings = this.config.data.melhorias?.musica ?? {};
      if (staff || settings.votacaoPular === false) {
        s.skip = true;
        clearTimeout(s.voteTimer);
        s.skipVotes = null;
        s.player.stop(true);
        return '⏭️ Música pulada.';
      }
      const track = s.current,
        status = skipVoteStatus(s, member.voice.channel, settings);
      if (!status.listeners.has(i.user.id))
        throw new UserError('Entre na sala e habilite a escuta para votar.');
      const duplicate = s.skipVotes.users.has(i.user.id);
      s.skipVotes.users.add(i.user.id);
      const votes = s.skipVotes.users.size;
      s.voteNeeded = status.needed;
      if (votes >= status.needed) {
        s.skip = true;
        clearTimeout(s.voteTimer);
        s.skipVotes = null;
        s.player.stop(true);
        return `⏭️ Votação aprovada: ${votes}/${status.needed}. Música pulada.`;
      }
      clearTimeout(s.voteTimer);
      s.voteTimer = setTimeout(
        () => {
          if (!s.closed && s.current === track) {
            s.skipVotes = null;
            void this.notify(
              s,
              `🐉 Tocando: **${track.title}** • ${duration(track.duration)}\nA votação anterior expirou sem votos suficientes.`,
              [musicButtons(s.trackToken)],
              track,
            );
          }
        },
        Math.max(1, status.expires - Date.now()),
      );
      s.voteTimer.unref();
      await this.notify(
        s,
        `🐉 Tocando: **${track.title}** • ${duration(track.duration)}\n⏭️ Votação para pular: **${votes}/${status.needed}** • termina <t:${Math.floor(status.expires / 1000)}:R>`,
        [musicButtons(s.trackToken)],
        track,
      );
      return `${duplicate ? 'Você já votou.' : 'Voto registrado.'} ${votes}/${status.needed} votos para pular.`;
    }
    if (action === 'parar' || action === 'sair') {
      await this.close(i.guildId);
      return '⏹️ Fila limpa. Saí da Mesa do Bardo.';
    }
    if (action === 'volume') {
      s.volume = value;
      s.resource?.volume?.setVolume(value / 100);
      return `🔊 Volume ajustado para ${value}%.`;
    }
    if (action === 'repetir') {
      s.repeat = value;
      return value ? '🔁 Repetição da música atual ativada.' : 'Repetição desativada.';
    }
    if (action === 'embaralhar') {
      s.queue.shuffle();
      return '🔀 Próximas músicas embaralhadas.';
    }
    throw new UserError('Controle de música desconhecido.');
  }
  queueEmbed(guildId) {
    const s = this.sessions.get(guildId);
    const lines =
      s?.queue.items.slice(0, 15).map((t, n) => `${n + 1}. ${t.title} • ${duration(t.duration)}`) ??
      [];
    return embed(
      '🎶 Fila da Mesa do Bardo',
      `**Em reprodução**\n${s?.halted ? 'Fila interrompida por falha de áudio. Use /musica continuar.' : s?.current?.title ?? 'Nenhuma música em reprodução.'}\n\n**Próximas músicas**\n${lines.join('\n') || 'Nenhuma música na fila.'}\n\n**Total na fila:** ${s?.queue.items.length ?? 0} música(s).`,
    );
  }
  close(guildId) {
    const s = this.sessions.get(guildId);
    if (!s) return;
    this.sessions.delete(guildId);
    s.closed = true;
    const removed = this.clearNotice(s, true);
    clearTimeout(s.timer);
    clearTimeout(s.voteTimer);
    clearTimeout(s.startTimer);
    s.trackToken = null;
    s.skipVotes = null;
    s.queue.clear();
    s.player.stop(true);
    if (s.engine) {
      const access = s.youtubeAccess; s.youtubeAccess = null;
      return Promise.allSettled([removed, s.engine.close().finally(() => this.releaseYoutubeAccess(access))]);
    }
    this.cleanupAudio(s);
    if (s.connection.state.status !== VoiceConnectionStatus.Destroyed) s.connection.destroy();
    return removed;
  }
  checkEmpty(guild) {
    if (!isCommandEnabled(this.config.data, 'musica')) {
      this.closeAll();
      return;
    }
    const s = this.sessions.get(guild.id);
    if (!s) return;
    const channel = guild.channels.cache.get(s.voiceId);
    if (s.current && s.skipVotes && this.config.data.melhorias?.musica?.votacaoPular !== false) {
      const previousVotes = s.skipVotes.users.size,
        previousNeeded = s.voteNeeded;
      const status = skipVoteStatus(s, channel, this.config.data.melhorias?.musica);
      s.voteNeeded = status.needed;
      if (status.votes >= status.needed && status.listeners.size) {
        s.skip = true;
        clearTimeout(s.voteTimer);
        s.skipVotes = null;
        s.player.stop(true);
      } else if (previousVotes !== status.votes || previousNeeded !== status.needed) {
        const track = s.current;
        void this.notify(
          s,
          `🐉 Tocando: **${track.title}** • ${duration(track.duration)}\n⏭️ Votação para pular: **${status.votes}/${status.needed}** • termina <t:${Math.floor(status.expires / 1000)}:R>`,
          [musicButtons(s.trackToken)],
          track,
        );
      }
    }
    if (channel && !channel.members.some((m) => !m.user.bot)) {
      clearTimeout(s.timer);
      s.timer = setTimeout(
        () => this.close(guild.id),
        this.config.data.musica.sairAposMinutos * 60000,
      );
    } else if (s.current) clearTimeout(s.timer);
  }
  closeAll() {
    return Promise.allSettled([...this.sessions.keys()].map(id => this.close(id)));
  }
}
