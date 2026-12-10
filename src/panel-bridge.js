/** Ponte de apresentação: lê somente seu store independente, sem sobrescrever config de funções. */
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { usePresentation } from './message-templates.js';
import { syncBotIdentity, syncBotNickname } from './bot-identity.js';
import { musicFailureSummary } from './music-errors.js';
import { BOT_VERSION } from './discord-http.js';
export function startPanelBridge({ client, database, state, root, guildId, log = () => {} }) {
  const store = database.store('apresentacao', {
      identidade: { nome: 'Taverneiro', avatar: '' },
      modelos: {},
    }),
    health = database.store('saude_painel', {}),
    started = Date.now();
  usePresentation(() => store.data);
  let attempted = null,
    busy = false,
    closed = false,
    lastAttempt = 0,
    lastIdentity = '',
    failures = [];
  function failure(error) {
    const code = Number.isSafeInteger(error?.code) ? ` (Discord ${error.code})` : '';
    failures.unshift({
      quando: Date.now(),
      mensagem:
        musicFailureSummary(error) ??
        ('Uma operação do bot falhou' + code + '. Confira o diagnóstico da função e as permissões.'),
    });
    failures = failures.slice(0, 8);
  }
  function beat() {
    health.reload();
    health.data = {
      iniciado: started,
      atualizado: Date.now(),
      online: !closed && client.isReady(),
      versao: BOT_VERSION,
      identidade: lastIdentity,
      falhas: failures,
    };
    health.save();
  }
  async function identity() {
    if (busy || closed || !client.isReady()) return;
    const settings = structuredClone(store.data),
      revision = JSON.stringify(settings.identidade);
    if (attempted === revision || Date.now() - lastAttempt < 60000) return;
    attempted = revision;
    lastAttempt = Date.now();
    busy = true;
    let failed = false;
    const report = (e) => {
      failed = true;
      failure(e);
      log(e);
    };
    try {
      await syncBotIdentity(client, report, settings);
      const guild = await client.guilds.fetch(guildId);
      await syncBotNickname(guild, report, settings);
      const defaultPath = resolve(root, 'logo.png'),
        avatar = settings.identidade?.avatar;
      const bytes = avatar
        ? Buffer.from(avatar.split(',')[1], 'base64')
        : existsSync(defaultPath)
          ? readFileSync(defaultPath)
          : null;
      if (bytes) {
        const hash = createHash('sha256').update(bytes).digest('hex');
        if (state.data.logoHash !== hash) {
          try {
            await client.user.setAvatar(bytes);
            await client.application.edit({ icon: bytes });
            state.data.logoHash = hash;
            state.save();
          } catch {
            report(
              new Error(
                'Não foi possível aplicar a foto do bot. O Discord pode limitar alterações; tente após aguardar e reiniciar.',
              ),
            );
          }
        }
      }
      lastIdentity = failed
        ? 'Não foi possível aplicar toda a identidade. Confira as permissões e limites do Discord.'
        : 'Nome e foto conferidos no Discord.';
    } catch (e) {
      report(e);
      lastIdentity = 'Não foi possível confirmar a identidade. Confira a conexão e o diagnóstico.';
    } finally {
      busy = false;
      if (!closed) beat();
    }
  }
  async function tick() {
    if (closed) return;
    try {
      store.reload();
      beat();
      await identity();
    } catch (e) {
      failure(e);
      log(e);
    }
  }
  const timer = setInterval(() => void tick(), 5000);
  timer.unref();
  return {
    store,
    identity,
    recordFailure: failure,
    async stop() {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      while (busy) await new Promise((r) => setTimeout(r, 10));
      beat();
    },
    tick,
  };
}
