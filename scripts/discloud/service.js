import { stageLegacyAudit, finishLegacyAudit } from './update-audit.js';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'node:http';
import { prepareHostingRuntime } from './bootstrap.js';
import { createPanelServer } from '../../src/panel-server.js';
import { PanelControl } from '../../src/panel-control.js';
import { resumeAuthorization, assertNoUpdate } from '../../src/update-handoff.js';
import { diagnosePanelAccess } from '../../src/panel-diagnostic.js';
import { preparePersistentProgram } from './persistent-program.js';
import { ensureAudioRuntime } from './audio-runtime.js';

assertNoUpdate(process.cwd());
const origin = process.env.PUBLIC_ORIGIN || 'https://taverneiro.discloud.app';
let state;
try {
  const audio = await ensureAudioRuntime();
  if (audio.repaired) console.log('[Taverneiro/Discloud] Ambiente de áudio reparado com executáveis persistentes.');
  state = await prepareHostingRuntime();
} catch (error) {
  // Uma implantação aguardando importação não cria banco vazio nem conecta o bot.
  console.error('[Taverneiro/Discloud] ' + error.message);
  const server = createServer((req, res) => {
    res.writeHead(req.url === '/api/saude-painel' ? 503 : 200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(
      'Taverneiro: implantação aguardando importação dos dados e configuração privada. Consulte DISCLOUD.md.',
    );
  }).listen(8080, '0.0.0.0');
  process.on('SIGTERM', () => server.close(() => process.exit(0)));
  process.on('message', (m) => {
    if (m?.type === 'CLOUD_STOP') server.close(() => process.exit(0));
  });
  process.send?.({ type: 'CLOUD_SETUP_REQUIRED' });
}
if (state) {
  const { runtime, defaults, home } = state,
    lock = resolve(home, 'painel.pid');
  let persistentPreparation;
  function preparePersistence() {
    persistentPreparation ??= preparePersistentProgram({root:runtime.root,dataDir:home}).then(()=>{
      console.log('[Taverneiro/Discloud] Programa persistente pronto. Comando de início: node '+resolve(home,'programa/scripts/discloud/start.js'));
    }).catch(()=>{
      console.error('[Taverneiro/Discloud] Preparação persistente incompleta. Preserve a pasta de preparação e confira antes de trocar o comando de início.');
    });
  }
  if (existsSync(lock)) {
    const pid = Number(readFileSync(lock, 'utf8'));
    let alive = false;
    if (Number.isSafeInteger(pid) && pid > 0) {
      try {
        process.kill(pid, 0);
        alive = true;
      } catch (e) {
        alive = e.code === 'EPERM';
      }
    }
    if (alive) throw Error('Outro painel está em execução nesta pasta de dados.');
    unlinkSync(lock);
  }
  writeFileSync(lock, String(process.pid), { flag: 'wx', mode: 0o600 });
  process.once('exit', () => {
    try {
      if (Number(readFileSync(lock, 'utf8')) === process.pid) unlinkSync(lock);
    } catch {}
  });
  let probing = process.argv.includes('--retomar-atualizacao'),
    ending = false;
  const desired = runtime.database.store('operacao_discloud', {
    autoStart: process.env.TAVERNA_AUTO_START === '1',
  });
  class CloudControl extends PanelControl {
    async start() {
      const check = await diagnosePanelAccess({
        vault: runtime.vault,
        applicationId: runtime.settings.data.applicationId,
        guildId: defaults.guildId,
      });
      if (!check.ok)
        throw Error(
          'Confira o token, a aplicação e o acesso à comunidade nos campos privados da Discloud.',
        );
      await super.start();
      desired.reload();
      desired.data.autoStart = true;
      desired.save();
    }
    async stop() {
      await super.stop();
      if (!ending) {
        desired.reload();
        desired.data.autoStart = false;
        desired.save();
      }
    }
  }
  const controller = new CloudControl(runtime);
  const { server, updater } = createPanelServer({
    runtime,
    defaults,
    controller,
    port: 8080,
    publicOrigin: origin,
    maintenance: () => probing,
    onUpdateReady: async (prepared) => {
      if (!process.connected) throw Error('Supervisor de atualização indisponível.');
      process.send({ type: 'CLOUD_UPDATE', prepared });
      await close();
      process.exit(0);
    },
  });
  async function close() {
    ending = true;
    await controller.stop();
    await new Promise((r) => server.close(r));
    runtime.database.close();
  }
  server.on('error', () => {
    console.error('[Taverneiro/Discloud] Porta do painel indisponível.');
    process.exit(1);
  });
  server.listen(8080, '0.0.0.0', async () => {
    try {
      if (probing) {
        const i = process.argv.indexOf('--retomar-atualizacao');
        const job = resumeAuthorization(runtime, process.argv[i + 1], process.argv[i + 2]);
        if (!job) throw Error('Retomada de atualização não autorizada.');
        stageLegacyAudit(runtime, job);
        controller.shouldResume = job.wasRunning;
      } else if (desired.data.autoStart) {
        try {
          await controller.start();
        } catch {
          console.error(
            '[Taverneiro/Discloud] Bot aguardando correção das credenciais. Painel preservado.',
          );
        }
      }
      console.log('[Taverneiro/Discloud] Painel HTTPS preparado.');
      if (!probing) preparePersistence();
      process.send?.({ type: 'CLOUD_READY' });
    } catch {
      await close();
      process.exit(1);
    }
  });
  for (const signal of ['SIGTERM', 'SIGINT'])
    process.on(signal, () => {
      void close().then(() => process.exit(0));
    });
  process.on('message', async (message) => {
    if (message?.type === 'CLOUD_STOP') {
      await close();
      process.exit(0);
    }
    if (message?.type === 'CLOUD_ACTIVATE' && probing) {
      finishLegacyAudit(runtime);
      probing = false;
      if (controller.shouldResume) await controller.start();
      process.send?.({ type: 'CLOUD_ACTIVE' });
      preparePersistence();
    }
  });
}
