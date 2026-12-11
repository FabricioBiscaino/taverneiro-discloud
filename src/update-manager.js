/** Atualizações autorizadas pelo painel. Arquivos/dados só mudam após revisão e confirmação. */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { progressSnapshot } from './update-progress.js';
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
  copyFileSync,
  realpathSync,
  lstatSync,
  unlinkSync,
  accessSync,
  constants,
} from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import worker from '../scripts/atualizador-worker.cjs';
import { UserError } from './utils.js';
import { GithubUpdates, repository } from './update-github.js';
import { BOT_VERSION } from './discord-http.js';
import { appendPanelHistory } from './panel-history.js';
import tools from '../scripts/atualizador-pacote.cjs';
const defaults = { repo: '', avisos: true, intervaloHoras: 6 };
const PORTAL_CHECK_MS = 5 * 60000;
export const DISCLOUD_UPDATE_REPO = 'FabricioBiscaino/taverneiro-discloud';
function supportsMysql(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version ?? '');
  return !!match && (+match[1] > 3 || (+match[1] === 3 && +match[2] >= 6));
}
const originalRepositories = new Set(['fabriciobiscaino/taverneiro', 'fabriciodba/taverneiro']);
const terminal = new Set(['concluida', 'recuperada', 'falhou', 'precisa_recuperacao']);
const parse = (file) => JSON.parse(readFileSync(file, 'utf8'));
function write(file, data) {
  const temp = file + '.tmp-' + randomBytes(6).toString('hex');
  try {
    writeFileSync(temp, JSON.stringify(data, null, 2), { mode: 0o600, flag: 'wx' });
    renameSync(temp, file);
  } finally {
    if (existsSync(temp)) unlinkSync(temp);
  }
}
function lockDependencies(value) {
  const v = structuredClone(value);
  delete v.version;
  if (v.packages?.['']) delete v.packages[''].version;
  return JSON.stringify(v);
}
export class UpdateManager {
  constructor({
    runtime,
    controller,
    fetcher = fetch,
    version = BOT_VERSION,
    canHandoff = false,
    clock = Date.now,
    github,
  } = {}) {
    Object.assign(this, { runtime, controller, version, canHandoff, clock });
    this.tail = Promise.resolve();
    this.installing = false;
    this.github =
      github ??
      new GithubUpdates({
        fetcher,
        clock,
        token: () => (runtime.vault.has('github_token') ? runtime.vault.get('github_token') : ''),
        ...(runtime.hosting === 'discloud'
          ? { assetName: (v) => 'taverneiro-discloud-v' + v + '.zip' }
          : {}),
      });
  }
  store() {
    const cloud = this.runtime.hosting === 'discloud';
    const store = this.runtime.database.store('atualizador', {
      config: { ...defaults, ...(cloud ? { repo: DISCLOUD_UPDATE_REPO } : {}) },
      ultima: null,
      verificado: 0,
      erro: '',
      ultimoJob: '',
    });
    if (cloud && !store.data.repositorioDiscloudMigrado) {
      const config = { ...defaults, ...store.data.config };
      const source = String(config.repo ?? '')
        .trim()
        .replace(/^https:\/\/github\.com\//i, '')
        .replace(/\/$/, '')
        .toLowerCase();
      if (!source || originalRepositories.has(source)) {
        config.repo = DISCLOUD_UPDATE_REPO;
        store.data.ultima = null;
        store.data.verificado = 0;
        store.data.erro = '';
      }
      store.data.config = config;
      store.data.repositorioDiscloudMigrado = true;
      store.save();
    }
    return store;
  }
  exclusive(fn) {
    const task = this.tail.catch(() => {}).then(fn);
    this.tail = task;
    return task;
  }
  directory() {
    const folder = resolve(this.runtime.dataDir, 'atualizacoes');
    mkdirSync(folder, { recursive: true });
    if (realpathSync(folder) !== folder || lstatSync(folder).isSymbolicLink())
      throw new UserError('Confira a pasta de atualizações: links não são permitidos.');
    return folder;
  }
  job(id) {
    if (!/^[a-f0-9]{24}$/.test(id ?? '')) throw new UserError('Confira a atualização preparada.');
    const folder = resolve(this.directory(), id),
      file = join(folder, 'job.json');
    if (!existsSync(file) || realpathSync(folder) !== folder || lstatSync(file).isSymbolicLink())
      throw new UserError('Confira a atualização: registro não encontrado.');
    const job = parse(file);
    if (
      job.id !== id ||
      job.root !== realpathSync(this.runtime.root) ||
      job.dataDir !== realpathSync(this.runtime.dataDir)
    )
      throw new UserError('Confira a instalação vinculada à atualização.');
    return { folder, file, job };
  }
  release(data) {
    if (!data.ultima || data.ultima.repo !== data.config.repo) return null;
    try {
      return { ...data.ultima, disponivel: tools.compare(data.ultima.versao, this.version) > 0 };
    } catch {
      return null;
    }
  }
  track(data) {
    return this.exclusive(async () => {
      const { job, file } = this.job(data.id);
      const operation = data.operacao ?? 'instalar';
      if (!['instalar','recuperar'].includes(operation)) throw new UserError('Operação de acompanhamento inválida.');
      if (terminal.has(job.estado) || !/^[a-f0-9]{64}$/.test(job.progressToken ?? '') || !Number.isFinite(job.progressExpiresAt) || job.progressExpiresAt <= this.clock()) {
        if (!terminal.has(job.estado) && job.estado !== 'preparada')
          throw new UserError('Aguarde a operação atual antes de abrir outro acompanhamento.');
        job.progressToken = randomBytes(32).toString('hex');
        job.progressExpiresAt = this.clock() + 3600000;
        job.progressAwaitingStart = true;
        job.progressOperation = operation;
        write(file, job);
      }
      return { id: job.id, token: job.progressToken, operacao: job.progressOperation,
        versaoEsperada: job.progressOperation === 'recuperar' ? job.fromVersion : job.toVersion };
    });
  }
  progress(id, token) {
    if (!/^[a-f0-9]{64}$/.test(token ?? '')) return null;
    try {
      const { job } = this.job(id);
      if (!/^[a-f0-9]{64}$/.test(job.progressToken ?? '') ||
          !Number.isFinite(job.progressExpiresAt) || job.progressExpiresAt <= this.clock() ||
          !timingSafeEqual(Buffer.from(token, 'hex'), Buffer.from(job.progressToken, 'hex')))
        return null;
      return job.progressAwaitingStart
        ? { ...progressSnapshot({ ...job, estado: 'preparada' }), percentual: 0,
            etapa: job.progressOperation === 'recuperar' ? 'Preparando a recuperação' : 'Preparando a instalação' }
        : progressSnapshot(job);
    } catch { return null; }
  }
  snapshot() {
    const s = this.store().data;
    let jobs = [];
    try {
      const ids = (s.jobs ?? []).slice(0, 20);
      jobs = ids.flatMap((id) => {
        try {
          const { job } = this.job(id);
          return [
            {
              id,
              estado: job.estado,
              mensagem: job.mensagem,
              versao: job.toVersion,
              anterior: job.fromVersion,
              criado: job.criado,
              atualizado: job.atualizado,
              podeRecuperar:
                !!job.backupHash &&
                job.id === s.ultimoJob &&
                job.toVersion === this.version &&
                !worker.alive(job.helperPid),
            },
          ];
        } catch {
          return [];
        }
      });
    } catch {}
    return {
      versaoInstalada: this.version,
      config: { ...defaults, ...s.config },
      githubTokenConfigurado: this.runtime.vault.has('github_token'),
      ultima: this.release(s),
      verificado: s.verificado,
      erro: s.erro,
      proximaConsulta: Math.max(
        this.github.blockedUntil ?? 0,
        s.verificado + (s.config.intervaloHoras ?? 6) * 3600000,
      ),
      suportaInstalacao: this.canHandoff,
      jobs,
      emInstalacao: this.maintenance(),
    };
  }
  maintenance() {
    if (this.installing || existsSync(resolve(this.runtime.root, '.taverneiro-atualizando.json')))
      return true;
    try {
      const id = this.store().data.ultimoJob;
      if (!id) return false;
      const { job } = this.job(id);
      return !terminal.has(job.estado) && job.estado !== 'preparada' && worker.alive(job.helperPid);
    } catch {
      return false;
    }
  }
  saveSettings(data, admin) {
    return this.exclusive(async () => {
      const repo = repository(data.repo);
      if (
        typeof data.avisos !== 'boolean' ||
        !Number.isInteger(data.intervaloHoras) ||
        data.intervaloHoras < 1 ||
        data.intervaloHoras > 168
      )
        throw new UserError('Confira as consultas automáticas: use um intervalo de 1 a 168 horas.');
      const token = typeof data.token === 'string' ? data.token.trim() : '';
      if (token && !/^[A-Za-z0-9_]{20,255}$/.test(token))
        throw new UserError('Confira o token GitHub: informe somente a credencial, sem espaços.');
      const store = this.store();
      this.runtime.database.db.exec('BEGIN IMMEDIATE');
      try {
        if (token) this.runtime.vault.set('github_token', token);
        if (store.data.config.repo !== repo || token) {
          store.data.ultima = null;
          store.data.verificado = 0;
          store.data.erro = '';
        }
        store.data.config = { repo, avisos: data.avisos, intervaloHoras: data.intervaloHoras };
        store.save();
        appendPanelHistory(this.runtime.database, admin, 'Fonte de atualizações configurada', [
          { campo: 'atualizador.repo', nome: 'Repositório GitHub', antes: null, depois: repo },
        ]);
        this.runtime.database.db.exec('COMMIT');
      } catch (e) {
        this.runtime.database.db.exec('ROLLBACK');
        throw e;
      }
      return {
        mensagem:
          'Fonte de atualizações salva. O token, quando informado, fica criptografado no cofre. A instalação sempre exige confirmação de um administrador.',
      };
    });
  }
  check(force = false, { portal = false } = {}) {
    return this.exclusive(async () => {
      const store = this.store(),
        cfg = { ...defaults, ...store.data.config };
      if (!cfg.repo || this.maintenance()) return this.snapshot();
      const interval = portal || store.data.erro ? PORTAL_CHECK_MS : cfg.intervaloHoras * 3600000;
      if (
        !force &&
        (!cfg.avisos || (store.data.verificado && this.clock() - store.data.verificado < interval) ||
          this.clock() < (this.github.blockedUntil ?? 0))
      )
        return this.snapshot();
      if (force && this.clock() - store.data.verificado < 60000)
        throw new UserError('Aguarde um minuto entre as verificações de atualização.');
      try {
        store.data.ultima = await this.github.latest(cfg.repo, this.version);
        store.data.erro = '';
      } catch (e) {
        store.data.erro =
          e instanceof UserError ? e.message : 'Não consegui verificar atualizações no GitHub.';
      }
      store.data.verificado = this.clock();
      store.save();
      return this.snapshot();
    });
  }
  prepare(data, admin) {
    return this.exclusive(async () => {
      const store = this.store(),
        latest = this.release(store.data),
        cfg = store.data.config;
      if (!latest?.disponivel || latest.id !== data.releaseId || latest.repo !== cfg.repo)
        throw new UserError('Verifique a versão disponível antes de preparar a atualização.');
      const fresh = await this.github.latest(cfg.repo, this.version);
      if (
        fresh.id !== latest.id ||
        fresh.versao !== latest.versao ||
        fresh.asset?.sha256 !== latest.asset?.sha256
      )
        throw new UserError('A Release mudou. Verifique e revise a nova versão antes de instalar.');
      const bytes = await this.github.download(fresh);
      let parsed;
      try {
        parsed = tools.validatePackage(bytes, fresh.versao, this.version);
        if (this.runtime.hosting === 'discloud' && parsed.manifest.distribuicao !== 'discloud')
          throw new Error('Esta instalação aceita somente pacotes Taverneiro para Discloud.');
      } catch (e) {
        throw new UserError(e.message);
      }
      const basePath = resolve(this.runtime.root, tools.MANIFEST);
      let installed;
      try {
        installed = parse(basePath);
        if (
          installed.schema !== 1 ||
          installed.versao !== this.version ||
          !Array.isArray(installed.arquivos)
        )
          throw Error();
      } catch {
        throw new UserError(
          'Confira a instalação: falta o manifesto desta versão. Instale primeiro o pacote completo oficial com suporte ao atualizador.',
        );
      }
      const expectedFiles = {},
        changed = [],
        local = [];
      for (const [name, content] of parsed.files) {
        let file;
        try {
          file = tools.safePath(this.runtime.root, name);
        } catch (e) {
          throw new UserError(e.message);
        }
        const current = existsSync(file) ? tools.sha(readFileSync(file)) : null;
        expectedFiles[name] = current;
        if (current !== tools.sha(content)) changed.push(name);
        const base = installed.arquivos.find((f) => f.nome === name);
        if (name !== tools.MANIFEST && current !== null && (!base || current !== base.sha256))
          local.push(name);
        if (existsSync(file)) {
          if (!lstatSync(file).isFile())
            throw new UserError('Confira a instalação: um destino não é arquivo regular.');
          try {
            accessSync(file, constants.W_OK);
          } catch {
            throw new UserError(
              'O usuário do Windows precisa de permissão de gravação nos arquivos do bot. Abra o painel com acesso à pasta da instalação.',
            );
          }
        }
      }
      const id = randomBytes(12).toString('hex'),
        folder = resolve(this.directory(), id);
      mkdirSync(folder, { recursive: false });
      const oldLock = parse(resolve(this.runtime.root, 'package-lock.json')),
        newLock = JSON.parse(parsed.files.get('package-lock.json'));
      const dependenciesChanged =
        lockDependencies(oldLock) !== lockDependencies(newLock) ||
        (this.runtime.hosting === 'discloud' && changed.includes('requirements.txt')) ||
        !existsSync(resolve(this.runtime.root, 'node_modules/discord.js/package.json'));
      const plan = {
        versao: fresh.versao,
        anterior: this.version,
        arquivos: changed,
        personalizados: local,
        dependencias: dependenciesChanged,
        repo: cfg.repo,
        sha256: fresh.asset.sha256,
      };
      const job = {
        schema: 1,
        databaseBackend: this.runtime.database.kind === 'mysql' ? 'mysql' : 'sqlite',
        ...(this.runtime.database.kind === 'mysql' ? { databaseTarget: this.runtime.database.db.target } : {}),
        panelPort: 8765,
        id,
        nonce: randomBytes(24).toString('hex'),
        root: realpathSync(this.runtime.root),
        dataDir: realpathSync(this.runtime.dataDir),
        repo: cfg.repo,
        fromVersion: this.version,
        toVersion: fresh.versao,
        digest: fresh.asset.sha256,
        criado: this.clock(),
        atualizado: this.clock(),
        estado: 'preparada',
        mensagem: 'Pacote baixado e validado. Aguardando confirmação do administrador.',
        expectedFiles,
        changedNames: changed,
        dependenciesChanged,
        plan,
        planHash: tools.sha(Buffer.from(JSON.stringify(plan))),
        admin,
      };
      writeFileSync(join(folder, 'pacote.zip'), bytes, { flag: 'wx', mode: 0o600 });
      write(join(folder, 'job.json'), job);
      store.data.ultimoJob = id;
      store.data.jobs = [id, ...(store.data.jobs ?? [])].slice(0, 20);
      store.save();
      appendPanelHistory(this.runtime.database, admin, 'Atualização preparada', [
        { campo: 'versao', antes: this.version, depois: fresh.versao },
      ]);
      return {
        id,
        plano: plan,
        planoHash: job.planHash,
        mensagem:
          'Pacote validado. Revise os arquivos e confirme a instalação. Será criado um backup antes de substituir o programa.',
      };
    });
  }
  install(data, admin) {
    return this.exclusive(async () => {
      if (!this.canHandoff)
        throw new UserError(
          'Abra o painel pelo atalho oficial para permitir a atualização e reabertura automática.',
        );
      const { file, folder, job } = this.job(data.id),
        store = this.store();
      if (
        data.confirmado !== true ||
        data.planoHash !== job.planHash ||
        job.estado !== 'preparada' ||
        store.data.ultimoJob !== job.id ||
        job.repo !== store.data.config.repo ||
        job.fromVersion !== this.version ||
        this.clock() - job.criado > 1800000
      )
        throw new UserError(
          'Confira a revisão: prepare o pacote novamente e confirme a instalação pelo botão.',
        );
      if (job.plan.personalizados.length && data.substituirPersonalizados !== true)
        throw new UserError(
          'Há arquivos locais personalizados. Confirme explicitamente a substituição ou restaure os arquivos oficiais antes de atualizar.',
        );
      const root = realpathSync(this.runtime.root),
        probe = join(root, '.teste-escrita-atualizador-' + job.id);
      try {
        writeFileSync(probe, 'teste', { flag: 'wx', mode: 0o600 });
        unlinkSync(probe);
      } catch {
        throw new UserError(
          'O usuário do Windows precisa de permissão de gravação na pasta do bot para atualizar.',
        );
      }
      for (const [name, hash] of Object.entries(job.expectedFiles)) {
        const file = tools.safePath(root, name),
          current = existsSync(file) ? tools.sha(readFileSync(file)) : null;
        if (current !== hash)
          throw new UserError(
            'Os arquivos mudaram depois da revisão. Prepare a atualização novamente.',
          );
      }
      const status = this.controller.status();
      if (this.runtime.database.kind === 'mysql' &&
          (!supportsMysql(job.toVersion) || !supportsMysql(job.fromVersion) || job.databaseBackend !== 'mysql' ||
           process.env.TAVERNA_SUPERVISOR_DATABASES !== 'sqlite,mysql'))
        throw new UserError('Esta atualização não é compatível com o banco MySQL. Use uma versão 3.6.0 ou superior e o supervisor atualizado.');
      job.wasRunning = status.executando;
      job.wasOnline = !!status.online;
      await this.controller.stop();
      if (this.controller.status().executando)
        throw new UserError('Pare a instância do bot que continua em execução antes de atualizar.');
      try {
        job.estado = 'backup';
        job.progressAwaitingStart = false;
        job.atualizado = this.clock();
        write(file, job);
        appendPanelHistory(this.runtime.database, admin, 'Instalação de atualização autorizada', [
          { campo: 'versao', antes: this.version, depois: job.toVersion },
        ]);
        const backup = await this.runtime.database.backup(
            resolve(this.runtime.dataDir, 'backups'),
            { force: true },
          ),
          copy = join(folder, 'database-before.sqlite');
        copyFileSync(backup, copy, constants.COPYFILE_EXCL);
        job.databaseBackup = copy;
        job.databaseSha256 = (await import('node:crypto')).createHash('sha256');
        // Hash do backup por blocos para não carregar bancos grandes na memória.
        const { openSync, readSync, closeSync } = await import('node:fs'),
          fd = openSync(copy, 'r'),
          buffer = Buffer.alloc(1024 * 1024);
        try {
          let n;
          while ((n = readSync(fd, buffer, 0, buffer.length, null)))
            job.databaseSha256.update(buffer.subarray(0, n));
          job.databaseSha256 = job.databaseSha256.digest('hex');
        } finally {
          closeSync(fd);
        }
        for (const name of ['atualizador-pacote.cjs', 'atualizador-worker.cjs'])
          copyFileSync(resolve(root, 'scripts', name), join(folder, name), constants.COPYFILE_EXCL);
        job.parentPid = process.pid;
        job.admin = admin;
        job.estado = 'entregando';
        job.mensagem = 'Backup verificado. O painel será fechado para atualizar e reabrir.';
        job.atualizado = this.clock();
        write(file, job);
        write(resolve(this.runtime.dataDir, 'ultima-atualizacao.json'), { id: job.id });
        this.installing = true;
        return {
          job: {
            file,
            helper: join(folder, 'atualizador-worker.cjs'),
            id: job.id,
            nonce: job.nonce,
          },
          resposta: {
            mensagem:
              'Backup pronto. Atualizando o programa; aguarde o painel reabrir e entre novamente com Discord.',
            id: job.id,
          },
        };
      } catch (e) {
        job.estado = 'falhou';
        job.mensagem =
          'Não foi possível preparar a instalação. Os arquivos do programa foram preservados; o bot ficou parado.';
        write(file, job);
        throw new UserError(job.mensagem);
      }
    });
  }
  failHandoff(id) {
    this.installing = false;
    try {
      const { job, file } = this.job(id);
      job.estado = 'falhou';
      job.mensagem =
        'O auxiliar não iniciou. Nenhum arquivo do programa foi substituído; o bot ficou parado. Confira as permissões e prepare novamente.';
      write(file, job);
    } catch {}
  }
  recover(data, admin) {
    return this.exclusive(async () => {
      if (!this.canHandoff)
        throw new UserError('Abra o painel pelo atalho oficial para recuperar a versão anterior.');
      const { job, folder, file } = this.job(data.id);
      if (this.runtime.database.kind === 'mysql' &&
          (job.databaseBackend !== 'mysql' || !supportsMysql(job.fromVersion)))
        throw new UserError('Não recuperar uma versão SQLite sobre os dados atuais do MySQL. Use um pacote com suporte MySQL.');
      if (
        data.confirmado !== true ||
        !job.backupHash ||
        worker.alive(job.helperPid) ||
        this.store().data.ultimoJob !== job.id ||
        job.toVersion !== this.version
      )
        throw new UserError(
          'Confira a recuperação: aguarde o auxiliar terminar e confirme pelo botão.',
        );
      const before = this.controller.status();
      await this.controller.stop();
      if (this.controller.status().executando)
        throw new UserError('Pare o bot antes de recuperar.');
      job.estado = 'backup';
      job.progressAwaitingStart = false;
      job.atualizado = this.clock();
      write(file, job);
      try {
        await this.runtime.database.backup(resolve(this.runtime.dataDir, 'backups'), { force: true });
      } catch(error) {
        job.estado = 'falhou';
        job.mensagem = 'Não foi possível criar o backup antes da recuperação. Os dados foram preservados; o bot ficou parado.';
        write(file, job);
        throw new UserError(job.mensagem);
      }
      job.parentPid = process.pid;
      job.wasRunning = before.executando;
      job.wasOnline = !!before.online;
      job.estado = 'entregando';
      job.mensagem = 'Recuperação autorizada. O painel será reaberto na versão anterior.';
      job.atualizado = this.clock();
      write(file, job);
      this.installing = true;
      appendPanelHistory(
        this.runtime.database,
        admin,
        'Recuperação da versão anterior autorizada',
        [{ campo: 'versao', antes: this.version, depois: job.fromVersion }],
      );
      return {
        job: {
          file,
          helper: join(folder, 'atualizador-worker.cjs'),
          id: job.id,
          nonce: job.nonce,
          recover: true,
        },
        resposta: {
          id: job.id,
          mensagem:
            'Recuperando arquivos e banco do backup anterior. Aguarde o painel reabrir e entre novamente com Discord.',
        },
      };
    });
  }
}
