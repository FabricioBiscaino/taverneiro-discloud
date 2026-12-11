import { youtubeSnapshot, saveYoutubeSession, removeYoutubeSession, probeYoutube } from './youtube-panel.js';
import { randomUUID } from 'node:crypto';
import { UpdateManager } from './update-manager.js';
import { validatePresentation, MESSAGE_TEMPLATES, templateDefault } from './message-templates.js';
import { validateAvatar } from './panel-avatar.js';
import { appendPanelHistory, configChanges } from './panel-history.js';
import { listPanelBackups, inspectPanelBackup, restorePanelBackup } from './panel-backups.js';
import { diagnoseSettings } from './panel-function-checks.js';
import { previewMessage } from './panel-previews.js';
import { BOT_VERSION } from './discord-http.js';
import { isCommandEnabled } from './command-visibility.js';
import { PANEL_MODULES, activityFunctionEnabled } from './panel-settings.js';
/**
 * Rotas HTTP locais, autenticação e gravação das configurações.
 * Preserve host local, origem, CSRF, revisão e revalidação do administrador antes de gravar.
 * Consulte MANUTENCAO.md para localizar configurações e pontos de segurança.
 */
import { migrateStreamers, STREAM_DEFAULTS } from './streamer-settings.js';
import { streamerPanelSnapshot, mutateStreamerPanel } from './streamer-panel.js';
import { UserError } from './utils.js';
import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { PermissionFlagsBits as P } from 'discord.js';
import { PanelAuth, PanelAuthError, equalSecret } from './panel-auth.js';
import { PanelControl } from './panel-control.js';
import { loginPage, adminPage, PANEL_FIELDS, setPath, getPath } from './panel-page.js';
import { ACTIVITY_CHANNELS } from './activity-channels.js';
import { migrateActivities } from './activities-service.js';
import { XP_DEFAULTS } from './xp.js';
import {
  PANEL_FIELDS as SHARED_FIELDS,
  validateSettingsPatch,
  PanelSettingsError,
} from './panel-settings.js';
import { panelChoices } from './panel-choices.js';
import { migrateAudit } from './audit-policy.js';
import { migrateMesas } from './temp-voice-settings.js';
import { migrateUpgrades, validateRows } from './upgrade-settings.js';

// Limite em bytes para o formulário completo, inclusive os modelos em português.
// Continua limitado antes de interpretar JSON e não autoriza campos fora do catálogo.
export const PANEL_REQUEST_MAX_BYTES = 128 * 1024;

const MAIN_CHANNELS = new Set([
  'comandos',
  'promocoes',
  'musica',
  'vozMusica',
  'auditoria',
  'boasVindas',
  'despedidas',
  'apresentacoes',
  'regras',
  'anuncios',
  'ranking',
]);
export function panelRevision(config, settings) {
  const keys = [
    ...new Set([
      ...SHARED_FIELDS.map((field) => field.path),
      ...[...MAIN_CHANNELS].map((key) => 'canais.' + key),
      ...Object.keys(ACTIVITY_CHANNELS).map((key) => 'atividades.canais.' + key),
      'atividades.cargosEquipe',
      'atividades.aventura.cargosResponsaveis',
      'xp.canaisTexto',
      ...SHARED_FIELDS.filter((field) => field.type === 'enum').map((field) => field.path),
      'auditoria.canais',
      'auditoria.categorias',
      'mesas.categoriaId',
      'mesas.entradaId',
      ...Object.keys(STREAM_DEFAULTS).map((key) => 'streamers.' + key),
    ]),
  ].sort();
  return createHash('sha256')
    .update(
      JSON.stringify([
        settings.membersIntent,
        keys.map((key) => [key, getPath(config, key) ?? null]),
      ]),
    )
    .digest('hex');
}
export function applyPanelValues(current, values) {
  if (!values || typeof values !== 'object' || Array.isArray(values))
    throw new Error('Configuração inválida.');
  const next = structuredClone(current);
  for (const [key, submitted] of Object.entries(values)) {
    let value = submitted;
    if (Object.hasOwn(PANEL_FIELDS, key)) {
      const [, , type, min, max] = PANEL_FIELDS[key];
      if (
        type === 'boolean'
          ? typeof value !== 'boolean'
          : !Number.isSafeInteger(value) || value < min || value > max
      )
        throw new Error('Confira o valor de ' + PANEL_FIELDS[key][1] + '.');
    } else if (
      SHARED_FIELDS.some((field) => field.path === key && ['channel', 'role'].includes(field.type))
    ) {
      if (typeof value !== 'string' || (value !== '' && !/^\d{17,20}$/.test(value)))
        throw new Error('Escolha um canal ou cargo válido.');
    } else if (
      (key.startsWith('canais.') && MAIN_CHANNELS.has(key.slice(7))) ||
      (key.startsWith('atividades.canais.') && Object.hasOwn(ACTIVITY_CHANNELS, key.slice(18))) ||
      ['mesas.categoriaId', 'mesas.entradaId'].includes(key)
    ) {
      if (typeof value !== 'string' || (value !== '' && !/^\d{17,20}$/.test(value)))
        throw new Error('Escolha um canal válido.');
    } else if (SHARED_FIELDS.some((field) => field.path === key && field.type === 'enum')) {
      const field = SHARED_FIELDS.find((field) => field.path === key);
      if (!field.choices.includes(value))
        throw new Error('Confira a opção de ' + field.label + '.');
    } else if (SHARED_FIELDS.some((field) => field.path === key && field.type === 'options')) {
      const field = SHARED_FIELDS.find((field) => field.path === key);
      if (
        !Array.isArray(value) ||
        value.length > field.choices.length ||
        new Set(value).size !== value.length ||
        !value.every((v) => field.choices.includes(v))
      )
        throw new PanelSettingsError(
          400,
          `${field.label}: escolha categorias válidas, sem repetições.`,
        );
    } else if (SHARED_FIELDS.some((field) => field.path === key && field.type === 'rows')) {
      const field = SHARED_FIELDS.find((field) => field.path === key);
      try {
        value = validateRows(key, value);
      } catch (error) {
        throw new PanelSettingsError(400, `${field.label}: ${error.message}`);
      }
    } else if (
      [
        'atividades.cargosEquipe',
        'atividades.aventura.cargosResponsaveis',
        'xp.canaisTexto',
        'auditoria.canais',
        'auditoria.categorias',
        'melhorias.grupos.canaisDivulgacao',
      ].includes(key)
    ) {
      if (
        !Array.isArray(value) ||
        value.length >
          (['atividades.cargosEquipe', 'atividades.aventura.cargosResponsaveis'].includes(key)
            ? 10
            : 50) ||
        new Set(value).size !== value.length ||
        value.some((id) => typeof id !== 'string' || !/^\d{17,20}$/.test(id))
      )
        throw new Error('Confira a seleção de canais ou cargos.');
    } else
      throw new PanelSettingsError(
        400,
        'Esta opção não pode ser alterada pelo painel. Reabra o formulário e confira a versão instalada.',
      );
    setPath(next, key, value);
  }
  return next;
}
export function createPanelServer({
  runtime,
  defaults,
  port = 8765,
  controller = new PanelControl(runtime),
  fetcher = fetch,
  auth = null,
  onUpdateReady = null,
  updateService = null,
  publicOrigin = null,
  maintenance = () => false,
}) {
  const origin = publicOrigin ?? `http://127.0.0.1:${port}`;
  const expected = new URL(origin);
  if (
    publicOrigin &&
    (expected.protocol !== 'https:' ||
      expected.username ||
      expected.password ||
      expected.pathname !== '/' ||
      expected.search ||
      expected.hash ||
      expected.origin !== publicOrigin)
  )
    throw new Error('O painel público exige uma origem HTTPS completa, sem caminho.');
  const security =
    auth ??
    new PanelAuth({
      vault: runtime.vault,
      applicationId: runtime.settings.data.applicationId,
      guildId: defaults.guildId,
      origin,
      fetcher,
    });
  const updater =
    updateService ??
    new UpdateManager({
      runtime,
      controller,
      fetcher,
      canHandoff: typeof onUpdateReady === 'function',
    });
  const instanceId = randomUUID();
  let mutation = Promise.resolve(),
    queued = 0;
  const rates = new Map();
  function configuration() {
    const store = runtime.database.store('config', defaults);
    store.data.xp = { ...XP_DEFAULTS, ...store.data.xp };
    migrateActivities(store.data);
    migrateMesas(store.data);
    migrateAudit(store.data);
    migrateStreamers(store.data);
    migrateUpgrades(store.data);
    return store;
  }
  async function guildData() {
    const headers = { Authorization: 'Bot ' + runtime.vault.get('bot_token') };
    const [guild, channels, bot] = await Promise.all(
      [
        '/guilds/' + defaults.guildId,
        '/guilds/' + defaults.guildId + '/channels',
        '/guilds/' + defaults.guildId + '/members/' + runtime.settings.data.applicationId,
      ].map((path) => security.api(path, headers.Authorization)),
    );
    return { guild, channels, choices: panelChoices(guild, channels, bot) };
  }
  const server = createServer(async (req, res) => {
    const nonce = randomBytes(24).toString('base64url');
    const headers = {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': `default-src 'self'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'`,
    };
    const json = (status, body, extra = {}) => {
      res.writeHead(status, {
        ...headers,
        'Content-Type': 'application/json; charset=utf-8',
        ...extra,
      });
      res.end(JSON.stringify(body));
    };
    const html = (status, body) => {
      res.writeHead(status, { ...headers, 'Content-Type': 'text/html; charset=utf-8' });
      res.end(body);
    };
    const redirect = (location, cookies = []) => {
      res.writeHead(303, {
        ...headers,
        Location: location,
        ...(cookies.length ? { 'Set-Cookie': cookies } : {}),
      });
      res.end();
    };
    // O Host permanece fixo, inclusive quando há um proxy HTTPS na hospedagem.
    if (req.headers.host !== expected.host)
      return json(403, { mensagem: 'Use somente o endereço autorizado do painel.' });
    const url = new URL(req.url, origin),
      path = url.pathname;
    const rateKey = path === '/login' || path === '/oauth/callback' ? 'login' : 'geral',
      now = Date.now(),
      rate = rates.get(rateKey);
    if (!rate || now - rate.start >= 60000) rates.set(rateKey, { start: now, count: 1 });
    else if (++rate.count > (rateKey === 'login' ? 20 : 180))
      return json(429, { mensagem: 'Muitas solicitações. Aguarde um minuto.' });
    try {
      if (req.method === 'GET' && path === '/api/saude-painel')
        return json(200, { versao: BOT_VERSION, instancia: instanceId, banco: runtime.database?.kind ?? 'sqlite', emManutencao: maintenance() || updater.maintenance() });
      if (req.method === 'GET' && path === '/api/atualizador/progresso') {
        const progress = updater.progress?.(url.searchParams.get('id'), req.headers['x-taverna-progresso']);
        return progress ? json(200, progress) : json(403, { mensagem: 'Acompanhamento indisponível ou expirado.' });
      }
      if (maintenance())
        return json(503, { mensagem: 'Atualização em validação. Aguarde a liberação do painel.' });
      if (req.method === 'GET' && path === '/logo.png') {
        const selected =
          url.searchParams.get('padrao') !== '1'
            ? runtime.database.store('apresentacao', {
                identidade: { nome: 'Taverneiro', avatar: '' },
                modelos: {},
              }).data.identidade?.avatar
            : '';
        if (
          typeof selected === 'string' &&
          /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(selected)
        ) {
          res.writeHead(200, {
            ...headers,
            'Content-Type': selected.startsWith('data:image/png') ? 'image/png' : 'image/jpeg',
          });
          return res.end(Buffer.from(selected.split(',')[1], 'base64'));
        }
        res.writeHead(200, { ...headers, 'Content-Type': 'image/png' });
        return res.end(
          readFileSync(resolve(runtime.root, 'assets/guardiao-da-taverna-avatar.png')),
        );
      }
      if (req.method === 'GET' && path === '/login') {
        const flow = security.begin();
        return redirect(flow.url, [flow.cookie]);
      }
      if (req.method === 'GET' && path === '/oauth/callback') {
        const result = await security.callback(url, req.headers.cookie);
        return redirect('/', result.cookies);
      }
      let session;
      try {
        session = await security.require(req.headers.cookie);
      } catch (error) {
        if (req.method === 'GET' && path === '/')
          return html(
            200,
            loginPage(
              error.message === 'Entre com sua conta do Discord para acessar o painel.'
                ? ''
                : error.message,
              { origin, nonce },
            ),
          );
        throw error;
      }
      if (req.method === 'GET' && path === '/') {
        const data = await guildData(),
          store = configuration(),
          settings = runtime.settings.reload().data;
        return html(
          200,
          adminPage({
            config: store.data,
            settings,
            user: session.user,
            csrf: session.csrf,
            nonce,
            revision: panelRevision(store.data, settings),
            channels: data.channels,
            roles: data.guild.roles,
          }),
        );
      }
      if (req.method === 'GET' && path === '/api/youtube') return json(200, youtubeSnapshot(runtime));
      if (req.method === 'GET' && path === '/api/atualizador')
        return json(200, await updater.check(false, { portal: true }));
      if (req.method === 'GET' && path === '/api/streamers') {
        configuration();
        return json(200, streamerPanelSnapshot(runtime));
      }
      if (req.method === 'GET' && path === '/api/apresentacao') {
        const store = runtime.database.store('apresentacao', {
          identidade: { nome: 'Taverneiro', avatar: '' },
          modelos: {},
        });
        return json(200, {
          ...store.data,
          revisao: store.revision,
          catalogo: MESSAGE_TEMPLATES,
          padrao: templateDefault(),
        });
      }
      if (req.method === 'GET' && path === '/api/historico')
        return json(200, {
          eventos: runtime.database.store('painel_historico', { sequencia: 0, eventos: [] }).data
            .eventos,
        });
      if (req.method === 'GET' && path === '/api/backups')
        return json(200, { backups: listPanelBackups(runtime) });
      if (req.method === 'GET' && path === '/api/estado') {
        const status = controller.status(),
          health = runtime.database.store('saude_painel', {}).data,
          cfg = configuration().data;
        return json(200, {
          ...status,
          online:
            status.executando && health.atualizado > Date.now() - 20000
              ? !!health.online
              : status.online,
          versao: BOT_VERSION,
          banco: runtime.database.kind ?? 'sqlite',
          versaoEmExecucao:
            status.executando && health.atualizado > Date.now() - 20000 ? health.versao : null,
          tempoOnline:
            status.executando && health.online && health.atualizado > Date.now() - 20000
              ? Math.max(0, Date.now() - health.iniciado)
              : null,
          identidade: health.identidade ?? '',
          falhas: health.falhas ?? [],
          funcoes: PANEL_MODULES.filter((m) => !m.fixed).map((m) => ({
            nome: m.label,
            ativo: isCommandEnabled(cfg, m.command) && activityFunctionEnabled(cfg, m.command),
          })),
          ultimoBackup: listPanelBackups(runtime)[0] ?? null,
        });
      }
      if (
        req.method !== 'POST' ||
        ![
          '/api/config',
          '/api/cofre',
          '/api/youtube/sessao',
          '/api/youtube/remover',
          '/api/youtube/testar',
          '/api/iniciar',
          '/api/parar',
          '/api/backup',
          '/api/sair',
          '/api/streamers',
          '/api/apresentacao',
          '/api/modelo-previa',
          '/api/diagnostico',
          '/api/backup-previa',
          '/api/restaurar',
          '/api/atualizador/config',
          '/api/atualizador/verificar',
          '/api/atualizador/preparar',
          '/api/atualizador/acompanhar',
          '/api/atualizador/instalar',
          '/api/atualizador/recuperar',
        ].includes(path)
      )
        return json(404, { mensagem: 'Página não encontrada.' });
      // Toda gravação exige a origem correta e o segredo CSRF desta sessão.
      if (
        req.headers.origin !== origin ||
        !equalSecret(req.headers['x-taverna-csrf'], session.csrf)
      )
        return json(403, { mensagem: 'Reabra o painel para validar sua sessão.' });
      const chunks = [];
      let bodyBytes = 0;
      for await (const chunk of req) {
        bodyBytes += chunk.length;
        if (bodyBytes > (path === '/api/apresentacao' ? 512 * 1024 : PANEL_REQUEST_MAX_BYTES))
          throw new PanelSettingsError(
            413,
            'O formulário ultrapassou o limite de tamanho. Reduza os textos ou a quantidade de modelos e tente novamente.',
          );
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks, bodyBytes).toString('utf8');
      const data = body ? JSON.parse(body) : {};
      if (++queued > 10) {
        queued--;
        return json(429, { mensagem: 'Aguarde concluir a operação anterior.' });
      }
      const task = mutation
        .catch(() => {})
        .then(async () => {
          // Revalidar aqui impede que uma permissão revogada continue autorizando a fila.
          await security.require(req.headers.cookie, true);
          if (updater.maintenance() && !['/api/sair', '/api/atualizador/recuperar'].includes(path))
            throw new UserError(
              'Uma atualização está em andamento. Aguarde o painel reabrir antes de alterar configurações.',
            );
          if (path === '/api/youtube/sessao') return json(200, saveYoutubeSession(runtime, data.cookies, session.user.id));
          if (path === '/api/youtube/remover') return json(200, removeYoutubeSession(runtime, data.confirmacao, session.user.id));
          if (path === '/api/youtube/testar') return json(200, await probeYoutube(runtime, data));
          if (path === '/api/atualizador/config')
            return json(200, await updater.saveSettings(data, session.user.id));
          if (path === '/api/atualizador/verificar') return json(200, await updater.check(true));
          if (path === '/api/atualizador/preparar')
            return json(200, await updater.prepare(data, session.user.id));
          if (path === '/api/atualizador/acompanhar')
            return json(200, await updater.track(data));
          if (['/api/atualizador/instalar', '/api/atualizador/recuperar'].includes(path)) {
            const result = path.endsWith('/recuperar')
              ? await updater.recover(data, session.user.id)
              : await updater.install(data, session.user.id);
            res.once('finish', () =>
              setImmediate(() => Promise.resolve(onUpdateReady(result.job)).catch(() => {})),
            );
            return json(202, result.resposta);
          }
          if (path === '/api/apresentacao') {
            const store = runtime.database.store('apresentacao', {
              identidade: { nome: 'Taverneiro', avatar: '' },
              modelos: {},
            });
            if (!Number.isInteger(data.revisao) || data.revisao !== store.revision)
              throw new PanelAuthError(
                'Outra alteração de textos foi salva. Reabra esta seção antes de continuar.',
                409,
              );
            const next = validatePresentation(data.valores);
            next.identidade.avatar = await validateAvatar(next.identidade.avatar);
            const changes = [];
            for (const key of ['nome', 'avatar'])
              if (store.data.identidade[key] !== next.identidade[key])
                changes.push({
                  campo: 'identidade.' + key,
                  nome: key === 'nome' ? 'Nome do bot' : 'Foto do bot',
                  antes: key === 'nome' ? store.data.identidade[key] : 'Imagem anterior',
                  depois: key === 'nome' ? next.identidade[key] : 'Imagem atualizada',
                });
            for (const t of MESSAGE_TEMPLATES)
              if (JSON.stringify(store.data.modelos[t.id]) !== JSON.stringify(next.modelos[t.id]))
                changes.push({
                  campo: 'modelos.' + t.id,
                  nome: t.label,
                  antes: 'Modelo anterior',
                  depois: next.modelos[t.id] ? 'Modelo personalizado' : 'Modelo padrão',
                });
            runtime.database.db.exec('BEGIN IMMEDIATE');
            try {
              store.data = next;
              store.save();
              appendPanelHistory(
                runtime.database,
                session.user.id,
                'Mensagens e aparência alteradas',
                changes,
              );
              runtime.database.db.exec('COMMIT');
            } catch (e) {
              runtime.database.db.exec('ROLLBACK');
              throw e;
            }
            return json(200, {
              mensagem:
                'Textos e aparência salvos. O bot lê as alterações em até cinco segundos, sem reiniciar. Nome e foto dependem dos limites e permissões do Discord; mensagens anteriores mudam nas próximas atualizações elegíveis.',
              revisaoApresentacao: store.revision,
            });
          }
          if (path === '/api/modelo-previa') {
            const current = runtime.database.store('apresentacao', {
              identidade: { nome: 'Taverneiro', avatar: '' },
              modelos: {},
            }).data;
            const draft = validatePresentation({
              identidade: current.identidade,
              modelos: { [data.id]: data.modelo },
            });
            return json(200, await previewMessage(data.id, draft));
          }
          if (path === '/api/diagnostico') {
            const current = configuration().data,
              remote = await guildData();
            const draft = data.values ? applyPanelValues(current, data.values) : current;
            return json(200, diagnoseSettings(draft, remote.choices));
          }
          if (path === '/api/backup-previa') {
            const preview = inspectPanelBackup(runtime, data.nome, defaults.guildId);
            return json(200, {
              nome: preview.nome,
              hash: preview.hash,
              stores: preview.stores,
              mensagem:
                'Restaura os dados e configurações deste backup. Credenciais, endereço de instalação e histórico administrativo atual são mantidos. Não desfaz alterações já feitas no Discord.',
            });
          }
          if (path === '/api/restaurar')
            return json(
              200,
              await restorePanelBackup(
                runtime,
                data,
                defaults.guildId,
                session.user.id,
                controller,
              ),
            );
          if (path === '/api/sair') {
            security.logout(req.headers.cookie);
            return json(
              200,
              { mensagem: 'Sessão encerrada.' },
              {
                'Set-Cookie':
                  'taverna_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' +
                  (publicOrigin ? '; Secure' : ''),
              },
            );
          }
          if (path === '/api/backup') {
            const backup = await runtime.database.backup(resolve(runtime.dataDir, 'backups'), {
              force: true,
            });
            appendPanelHistory(runtime.database, session.user.id, 'Backup criado');
            return json(200, { mensagem: 'Backup verificado e salvo: ' + basename(backup) });
          }
          if (path === '/api/iniciar') {
            await controller.start();
            appendPanelHistory(runtime.database, session.user.id, 'Inicialização solicitada');
            return json(200, {
              mensagem: 'Inicialização solicitada. Confira o estado da conexão.',
            });
          }
          if (path === '/api/parar') {
            await controller.stop();
            appendPanelHistory(runtime.database, session.user.id, 'Bot parado');
            return json(200, { mensagem: 'Taverneiro parado.' });
          }
          if (path === '/api/streamers') {
            configuration();
            const wasRunning = controller.status().executando;
            if (wasRunning) await controller.stop();
            if (controller.status().executando) throw new Error('Aguarde o encerramento do bot.');
            let message;
            try {
              message = await mutateStreamerPanel(runtime, data, session.user.id, fetcher);
              appendPanelHistory(
                runtime.database,
                session.user.id,
                'Administração de streamers atualizada',
              );
              await runtime.database.backup(resolve(runtime.dataDir, 'backups'), { force: true });
            } finally {
              if (wasRunning) await controller.start();
            }
            return json(200, { mensagem: message });
          }
          if (path === '/api/config') {
            const store = configuration(),
              next = applyPanelValues(store.data, data.values),
              remote = await guildData();
            const known = new Set(SHARED_FIELDS.map((field) => field.path));
            const recognized = Object.fromEntries(
              Object.entries(data.values).filter(([key]) => known.has(key)),
            );
            if (Object.keys(recognized).length)
              validateSettingsPatch(store.data, recognized, remote.choices);
            if (
              !equalSecret(data.revisao, panelRevision(store.data, runtime.settings.reload().data))
            )
              throw new PanelAuthError(
                'Outra alteração foi salva. Recarregue o painel antes de continuar.',
                409,
              );
            for (const [key, value] of Object.entries(data.values))
              if ((key.startsWith('canais.') || key.startsWith('atividades.canais.')) && value) {
                const ch = remote.channels.find((ch) => ch.id === value);
                if (!ch || (key === 'canais.vozMusica' ? ch.type !== 2 : ![0, 5].includes(ch.type)))
                  throw new Error(
                    'Um canal escolhido não pertence ao servidor ou tem um formato incompatível.',
                  );
                if (
                  key === 'canais.auditoria' &&
                  !(
                    ch.permission_overwrites?.find((p) => p.id === defaults.guildId)?.deny &&
                    BigInt(ch.permission_overwrites.find((p) => p.id === defaults.guildId).deny) &
                      P.ViewChannel
                  )
                )
                  throw new Error(
                    'A auditoria deve ficar em um canal privado, oculto para @everyone.',
                  );
              }
            if (Object.hasOwn(data.values, 'atividades.cargosEquipe'))
              for (const id of data.values['atividades.cargosEquipe']) {
                const role = remote.guild.roles.find((r) => r.id === id);
                if (
                  !role ||
                  role.managed ||
                  role.id === defaults.guildId ||
                  !(
                    BigInt(role.permissions) &
                    (P.Administrator | P.ManageGuild | P.ManageMessages | P.ModerateMembers)
                  )
                )
                  throw new Error('Escolha cargos da equipe com poderes de moderação.');
              }
            if (typeof data.members !== 'boolean')
              throw new Error('Confira a opção Server Members Intent.');
            const wasRunning = controller.status().executando;
            if (wasRunning) {
              if (!data.restart) throw new Error('Pare o bot ou escolha Salvar e reiniciar.');
              await controller.stop();
            }
            if (controller.status().executando)
              throw new Error('Aguarde o encerramento do bot antes de salvar.');
            // Releitura após parar evita perder uma configuração que o bot acabou de salvar.
            const latest = configuration(),
              merged = applyPanelValues(latest.data, data.values);
            runtime.settings.reload();
            if (!equalSecret(data.revisao, panelRevision(latest.data, runtime.settings.data)))
              throw new PanelAuthError(
                'Outra alteração foi salva. Recarregue o painel antes de continuar.',
                409,
              );
            runtime.database.db.exec('BEGIN IMMEDIATE');
            try {
              appendPanelHistory(runtime.database, session.user.id, 'Configurações alteradas', [
                ...configChanges(latest.data, merged, data.values),
                ...(runtime.settings.data.membersIntent !== data.members
                  ? [
                      {
                        campo: 'membersIntent',
                        nome: 'Server Members Intent',
                        antes: runtime.settings.data.membersIntent,
                        depois: data.members,
                      },
                    ]
                  : []),
              ]);
              latest.data = merged;
              latest.save();
              runtime.settings.data.membersIntent = data.members;
              runtime.settings.save();
              runtime.database.db.exec('COMMIT');
            } catch (error) {
              runtime.database.db.exec('ROLLBACK');
              runtime.settings.reload();
              throw error;
            }
            await runtime.database.backup(resolve(runtime.dataDir, 'backups'), { force: true });
            if (data.restart) await controller.start();
            return json(200, {
              mensagem:
                'Configurações salvas no SQLite.' +
                (data.restart ? ' O Taverneiro está iniciando com as novas opções.' : ''),
              revisao: panelRevision(merged, runtime.settings.data),
            });
          }
          const token = typeof data.token === 'string' ? data.token.trim() : '',
            secret = typeof data.oauthSecret === 'string' ? data.oauthSecret.trim() : '';
          if (!token && !secret)
            throw new Error('Preencha uma nova credencial ou mantenha o cofre atual.');
          if (
            (token && !/^[\w.-]{30,200}$/.test(token)) ||
            (secret && !/^[\w.-]{20,200}$/.test(secret))
          )
            throw new Error('Credencial inválida. Confira o valor no Portal do Discord.');
          if (token) {
            const bot = await security.api('/users/@me', 'Bot ' + token);
            if (!bot.bot || bot.id !== runtime.settings.data.applicationId)
              throw new Error('O token deve pertencer à aplicação Taverneiro configurada.');
          }
          if (controller.status().executando) await controller.stop();
          if (token) runtime.vault.set('bot_token', token);
          if (secret) runtime.vault.set('oauth_client_secret', secret);
          appendPanelHistory(
            runtime.database,
            session.user.id,
            'Credenciais atualizadas sem registrar seus valores',
          );
          await runtime.database.backup(resolve(runtime.dataDir, 'backups'), { force: true });
          if (data.restart) await controller.start();
          return json(200, {
            mensagem: 'Cofre atualizado com criptografia. As credenciais não serão exibidas.',
          });
        });
      mutation = task;
      try {
        await task;
      } finally {
        queued--;
      }
    } catch (error) {
      if (!res.headersSent) {
        if (error instanceof PanelAuthError && error.retryAfter > 0)
          res.setHeader('Retry-After', String(error.retryAfter));
        const status =
          error instanceof PanelAuthError || error instanceof PanelSettingsError
            ? error.status
            : 400;
        const message =
          error instanceof SyntaxError
            ? 'Preenchimento inválido.'
            : error instanceof PanelAuthError ||
                error instanceof PanelSettingsError ||
                error instanceof UserError ||
                /^(Confira|Escolha|Um canal|A auditoria|Preencha|Credencial|O Discord|O token|O bot|Aguarde|Pare|Não consegui|A chave|O cofre|Neste sistema)/.test(
                  error.message,
                )
              ? error.message
              : 'Não foi possível concluir a operação. Confira a configuração da hospedagem.';
        if (path === '/oauth/callback') return html(status, loginPage(message, { origin, nonce }));
        json(status, { mensagem: message });
      }
    }
  });
  const updateTimer = setInterval(() => {
    if (!updater.maintenance()) void updater.check(false).catch(() => {});
  }, 60000);
  updateTimer.unref();
  server.once('listening', () => {
    if (!updater.maintenance()) void updater.check(false).catch(() => {});
  });
  server.once('close', () => clearInterval(updateTimer));
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  return { server, auth: security, controller, origin, updater };
}
