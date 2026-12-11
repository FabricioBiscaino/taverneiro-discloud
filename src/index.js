import { assertNoUpdate } from './update-handoff.js';
import { startPanelBridge } from './panel-bridge.js';
/**
 * Inicialização e encerramento do bot; conecta os serviços ao Discord.
 * Ajustes comuns ficam no painel; parâmetros técnicos estão em configuracao/operacao.js.
 * Consulte MANUTENCAO.md para localizar configurações e pontos de segurança.
 */
import { readFileSync, existsSync, openSync, closeSync, unlinkSync, writeSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import {
  Client,
  Events,
  GatewayIntentBits as G,
  Partials,
  ActivityType,
  PermissionFlagsBits as P,
} from 'discord.js';
import { openRuntime } from './runtime.js';
import { syncGuildCommands } from './command-sync.js';
import { isCommandEnabled } from './command-visibility.js';
import { StreamerService } from './streamer-service.js';
import { StreamProviders } from './streamer-providers.js';
import { newStreamerData } from './streamer-settings.js';
import { MusicService } from './music.js';
import { IsolatedAudioSession } from './music-audio-session.js';
import { syncBotNickname } from './bot-identity.js';
import { PublicationMaintenance } from './publication-maintenance.js';
import { createPromotionService } from './steam.js';
import { communityService, panel } from './community.js';
import { createHandlers } from './handlers.js';
import { createXpService } from './xp-service.js';
import { newXpData, xpOptions } from './xp.js';
import { ActivitiesService } from './activities-service.js';
import { newActivityData } from './activities-core.js';
import { TempVoiceService } from './temp-voice.js';
import { newMesaData } from './temp-voice-settings.js';
import { OPERATION_DEFAULTS } from './configuracao/operacao.js';
import { migrateBotConfiguration } from './configuracao/migracoes.js';
import { createSafeLogger } from './seguranca/logs.js';
import { runDataRetention, prepareRetentionStorage } from './data-retention.js';

assertNoUpdate(process.cwd());

// 1. Abrir os dados e o cofre. Credenciais não devem estar em config.json ou neste código.
let runtime, token;
try {
  runtime = openRuntime(process.cwd(), { migrateToken: true });
  token = runtime.vault.get('bot_token');
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
if (!token?.trim()) {
  console.error(
    'Falta o token no cofre. Abra atalhos/instalacao/Configurar.cmd na hospedagem e preencha-o localmente. Não envie o token pelo chat.',
  );
  process.exit(1);
}
const { dataDir, database, settings } = runtime;
// O lock impede duas instâncias de publicar ou alterar o mesmo banco ao mesmo tempo.
const lockPath = resolve(dataDir, 'bot.pid');
if (existsSync(lockPath)) {
  const pid = Number(readFileSync(lockPath, 'utf8'));
  let alive = false;
  if (Number.isSafeInteger(pid) && pid > 0) {
    try {
      process.kill(pid, 0);
      alive = true;
    } catch (error) {
      if (error.code === 'EPERM') alive = true;
    }
  }
  if (alive) {
    console.error(
      'Já existe uma instância do bot nesta pasta de dados. Feche-a antes de iniciar outra.',
    );
    process.exit(1);
  }
  unlinkSync(lockPath);
}
const lock = openSync(lockPath, 'wx');
writeSync(lock, String(process.pid));
closeSync(lock);
process.once('exit', () => {
  try {
    unlinkSync(lockPath);
  } catch {}
});

const defaults = JSON.parse(
  readFileSync(new URL('../config.json', import.meta.url), 'utf8').replace(/^\uFEFF/, ''),
);
const configStore = database.store('config', defaults);
const state = database.store('estado', { casos: [], ofertasEnviadas: {}, seguidos: {} });
// A migração fica separada da conexão. Grava somente depois de aplicar todos os padrões.
migrateBotConfiguration(configStore.data, defaults);
configStore.save();
const xpStore = database.store('xp', newXpData());
const activityStore = database.store('atividades', newActivityData());
const mesaStore = database.store('mesas', newMesaData());

// 2. Preparar o cliente e os serviços. A autenticação/permissões continuam nos módulos próprios.
const membersEnabled = settings.data.membersIntent === true;
const intents = [
  G.Guilds,
  G.GuildVoiceStates,
  G.GuildMessages,
  G.GuildModeration,
  G.GuildScheduledEvents,
];
if (membersEnabled) intents.push(G.GuildMembers);
// Confirme no painel somente depois de habilitar a mesma opção no Developer Portal.
if (configStore.data.auditoria.solicitarConteudo === true) intents.push(G.MessageContent);
const client = new Client({
  intents,
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember],
  allowedMentions: { parse: [] },
});
let panelBridge;
const originalSafeLog = createSafeLogger({ secrets: [token] });
const safeLog = (error) => {
  originalSafeLog(error);
  panelBridge?.recordFailure(error);
};
const publications = new PublicationMaintenance(
  client,
  configStore,
  database.store('publicacoes', { musicaCartoes: {}, promocoes: {}, varreduras: {} }),
  safeLog,
);
const music = new MusicService(client, configStore, safeLog, publications, {
  vault: runtime.vault, dataDir,
  createIsolatedSession: options => new IsolatedAudioSession(options),
});
const promotions = createPromotionService(client, configStore, state, safeLog, undefined, {
  publications,
});
const community = communityService(client, configStore, music, safeLog, { database });
const xp = createXpService(client, configStore, xpStore, safeLog);
// A migração dos códigos renumera apenas a apresentação; faça backup antes da primeira gravação.
if (activityStore.data.versaoCodigos !== 1) {
  try {
    await database.backup(resolve(dataDir, 'backups'), { force: true });
  } catch (error) {
    safeLog(error);
    process.exit(1);
  }
}
const activities = new ActivitiesService(
  client,
  configStore,
  activityStore,
  { music, promotions, community, xp },
  safeLog,
  { resolveMusic: (query, limit) => music.resolveTrack(query, limit) },
);
const mesas = new TempVoiceService(client, configStore, mesaStore, activities, community, safeLog);
activities.services.mesas = mesas;
const streamers = new StreamerService(
  client,
  configStore,
  database.store('streamers', newStreamerData()),
  new StreamProviders(runtime.vault),
  safeLog,
);
const retentionStores = [state, activityStore, mesaStore, streamers.store];
// Executa antes de conectar o bot e abrir sessões de áudio. Backup prévio protege a primeira migração.
try {
  await database.backup(resolve(dataDir, 'backups'), {
    force: !database.db.prepare("SELECT 1 FROM metadata WHERE name='ultima_limpeza'").get(),
  });
  runDataRetention(database, retentionStores, {
    guildId: configStore.data.guildId,
    incremental: false,
  });
  if (!prepareRetentionStorage(database))
    console.error('A compactação inicial foi adiada; a limpeza lógica continua disponível.');
} catch (error) {
  safeLog(error);
}
let nextRetention = Date.now() + 3600000;
const retentionTimer = setInterval(() => {
  if (Date.now() < nextRetention) return;
  const idle =
    !activities.busy &&
    !activities.priceBusy &&
    !activities.tasks.size &&
    !activities.locks.size &&
    !mesas.tasks.size &&
    !mesas.locks.size &&
    !promotions.busy &&
    !publications.job &&
    !publications.musicJobs.size &&
    !community.busy &&
    !streamers.job &&
    !streamers.reviewJob &&
    !streamers.approvalJob &&
    !streamers.memberJobs.size;
  try {
    if (
      !runDataRetention(database, retentionStores, { guildId: configStore.data.guildId, idle })
        .adiado
    )
      nextRetention = Date.now() + 3600000;
  } catch (error) {
    safeLog(error);
    nextRetention = Date.now() + 300000;
  }
}, 60000);
retentionTimer.unref();
client.on(
  Events.InteractionCreate,
  createHandlers(
    client,
    configStore,
    state,
    { music, promotions, community, xp, activities, mesas, streamers },
    membersEnabled,
  ),
);
panelBridge = startPanelBridge({
  client,
  database,
  state,
  root: process.cwd(),
  guildId: configStore.data.guildId,
  log: originalSafeLog,
});
client.on(Events.Error, safeLog);
// 3. Registrar comandos e iniciar agendamentos somente depois da conexão confirmada.
client.once(Events.ClientReady, async (ready) => {
  try {
    console.log(`🐉 ${ready.user.tag} conectado. Taverneiro em PT-BR.`);
    ready.user.setPresence({
      activities: [
        {
          name: 'Histórias ao redor da fogueira',
          type: ActivityType.Listening,
          state: 'Limpando as canecas',
        },
      ],
      status: 'online',
    });
    await panelBridge.identity();
    const guild = await ready.guilds.fetch(configStore.data.guildId).catch(() => null);
    if (!guild) {
      console.log('Adicione o bot à Taverna do Norte pelo link abaixo. Depois reinicie-o.');
      console.log(
        ready.generateInvite({
          scopes: ['bot', 'applications.commands'],
          guild: configStore.data.guildId,
          disableGuildSelect: true,
          permissions: [
            P.ViewChannel,
            P.SendMessages,
            P.EmbedLinks,
            P.AttachFiles,
            P.ReadMessageHistory,
            P.Connect,
            P.Speak,
            P.MoveMembers,
            P.MuteMembers,
            P.ViewAuditLog,
            P.ManageMessages,
            P.PinMessages,
            P.ModerateMembers,
            P.KickMembers,
            P.BanMembers,
            P.ManageRoles,
            P.ManageChannels,
            P.CreateEvents,
          ],
        }),
      );
      return;
    }
    await syncBotNickname(guild, safeLog, panelBridge.store.data);
    const cachedGuild = await ready.guilds.fetch(guild.id);
    // Os comandos pertencem somente a esta aplicação; outros bots não são alterados.
    const registeredCommands = await syncGuildCommands(ready.application, configStore.data);
    if (!configStore.data.canais.vozMusica) {
      const channels = await cachedGuild.channels.fetch();
      const room = channels.find(
        (ch) => ch?.isVoiceBased() && /𝕭𝖆𝖗𝖉𝖔|bardo|𝕸𝖚𝖘𝖎𝖈𝖆|música|musica/i.test(ch.name),
      );
      if (room) {
        configStore.data.canais.vozMusica = room.id;
        configStore.save();
      }
    }
    console.log(`${registeredCommands} comandos em português registrados na Taverna.`);
    console.log(
      membersEnabled
        ? 'Entradas, boas-vindas e despedidas habilitadas.'
        : 'Server Members Intent desativado: boas-vindas e despedidas automáticas indisponíveis.',
    );
    const commandsChannelId = configStore.data.canais.comandos;
    if (
      isCommandEnabled(configStore.data, 'painel') &&
      commandsChannelId &&
      state.data.centralComandos !== commandsChannelId
    ) {
      try {
        const welcome = await ready.channels.fetch(configStore.data.canais.boasVindas);
        const pins = await welcome.messages.fetchPins();
        for (const { message } of pins.items) {
          if (
            message.author.id === ready.user.id &&
            message.embeds.some((e) => e.title === '🐉 Balcão da Taverna')
          )
            await message.edit(panel(configStore.data));
        }
        state.data.centralComandos = commandsChannelId;
        state.save();
        console.log('Painel de boas-vindas atualizado para a central de comandos.');
      } catch {
        console.error(
          'Não consegui atualizar o painel fixado agora. Os comandos continuam restritos ao canal configurado.',
        );
      }
    }
    publications.start();
    promotions.start();
    xp.start();
    activities.start();
    streamers.start();
    await mesas.start();
    console.log(
      `XP ${xpOptions(configStore.data).ativo ? 'ativo' : 'pausado'}: consulte as funções ativadas no painel. Movimentação de voz fora da auditoria.`,
    );
    console.log('Bot em execução. Para encerrar, use Ctrl+C nesta janela.');
  } catch (error) {
    safeLog(error);
    await shutdown(1);
  }
});
// 4. Backups e encerramento: aguardar as gravações antes de fechar o banco.
let closing = false;
const backupTimer = setInterval(
  () => database.backup(resolve(dataDir, 'backups')).catch(safeLog),
  OPERATION_DEFAULTS.backupIntervalMs,
);
backupTimer.unref();
database.backup(resolve(dataDir, 'backups')).catch(safeLog);
async function shutdown(code = 0) {
  if (closing) return;
  closing = true;
  const promotionsStopped = promotions.stop();
  const musicStopped = music.closeAll();
  clearInterval(backupTimer);
  clearInterval(retentionTimer);
  const deadline = setTimeout(() => process.exit(code), OPERATION_DEFAULTS.shutdownTimeoutMs);
  deadline.unref();
  await Promise.allSettled([
    musicStopped,
    panelBridge.stop(),
    publications.stop(),
    promotionsStopped,
    community.stop(),
    xp.stop(),
    activities.stop(),
    mesas.stop(),
    streamers.stop(),
    ...(database.backupJob ? [database.backupJob] : []),
  ]);
  client.destroy();
  database.close();
  process.exit(code);
}
process.on('SIGINT', () => shutdown());
process.on('SIGTERM', () => shutdown());
process.on('message', (message) => {
  if (message?.type === 'parar') shutdown();
});
process.on('unhandledRejection', safeLog);
try {
  await client.login(token.trim());
} catch (error) {
  console.error(
    error.code === 'DisallowedIntents' || error.message?.includes('disallowed intents')
      ? 'Confira Server Members Intent e Message Content Intent em Developer Portal → Bot. As opções solicitadas pelo painel precisam estar habilitadas no Portal; para conteúdo, veja painel → Auditoria.'
      : 'Não consegui conectar ao Discord. Confira o token no cofre e a conexão, sem compartilhar o token.',
  );
  await shutdown(1);
}
