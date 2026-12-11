/**
 * Persistência SQLite, migrações, revisões e backups verificados.
 * Históricos seguem data-retention.js; backups têm idade/quantidade limitadas abaixo.
 * Não edite o banco nem remova transações manualmente.
 * Consulte MANUTENCAO.md para localizar configurações e pontos de segurança.
 */
import { DatabaseSync, backup } from 'node:sqlite';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  copyFileSync,
  renameSync,
  readdirSync,
  unlinkSync,
  lstatSync,
} from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { HISTORY_RETENTION_MS } from './data-retention.js';

export class TavernaDatabase {
  constructor(path) {
    this.kind = 'sqlite';
    this.path = resolve(path);
    mkdirSync(dirname(this.path), { recursive: true });
    this.db = new DatabaseSync(this.path);
    // WAL e gravação síncrona protegem a consistência. Não desative para tentar acelerar o bot.
    this.db.exec(
      'PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;',
    );
    const check = this.db.prepare('PRAGMA quick_check').get();
    if (Object.values(check)[0] !== 'ok')
      throw new Error(
        'O banco precisa ser restaurado a partir de um backup. Nenhum dado foi substituído.',
      );
    this.db
      .exec(`CREATE TABLE IF NOT EXISTS stores (name TEXT PRIMARY KEY, value TEXT NOT NULL CHECK(json_valid(value)), revision INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS secrets (name TEXT PRIMARY KEY, provider TEXT NOT NULL, ciphertext BLOB NOT NULL, updated INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS metadata (name TEXT PRIMARY KEY, value TEXT NOT NULL); PRAGMA user_version=1;`);
  }
  store(name, defaults) {
    return new SqliteStore(this, name, defaults);
  }
  migrateJson(directory, names = ['config', 'estado', 'xp', 'atividades']) {
    const rows = [];
    for (const name of names) {
      const file = resolve(directory, name + '.json');
      if (!this.db.prepare('SELECT 1 FROM stores WHERE name=?').get(name) && existsSync(file)) {
        let parsed;
        try {
          parsed = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
        } catch {
          throw new Error(
            `O arquivo ${name}.json está inválido. Seus dados foram preservados; corrija ou restaure um backup antes de migrar.`,
          );
        }
        rows.push({ name, file, value: JSON.stringify(parsed) });
      }
    }
    if (!rows.length) return 0;
    const archive = resolve(directory, 'antes-do-sqlite');
    mkdirSync(archive, { recursive: true });
    for (const row of rows)
      if (!existsSync(join(archive, row.name + '.json')))
        copyFileSync(row.file, join(archive, row.name + '.json'));
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const row of rows)
        this.db
          .prepare('INSERT OR IGNORE INTO stores(name,value,updated) VALUES(?,?,?)')
          .run(row.name, row.value, Date.now());
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return rows.length;
  }
  // Use a API de backup para obter uma cópia consistente mesmo com WAL ativo.
  async backup(directory, { force = false, now = Date.now() } = {}) {
    if (this.backupJob) return this.backupJob;
    this.backupJob = (async () => {
      const dir = resolve(directory);
      mkdirSync(dir, { recursive: true });
      const day = new Date(now).toISOString().slice(0, 10),
        target = join(dir, `taverna-${day}${force ? '-' + now : ''}.sqlite`);
      if (existsSync(target)) {
        this.pruneBackups(dir, now, target);
        return target;
      }
      const temp = target + '.tmp';
      await backup(this.db, temp);
      const verification = new DatabaseSync(temp, { readOnly: true });
      try {
        if (Object.values(verification.prepare('PRAGMA quick_check').get())[0] !== 'ok')
          throw new Error('A verificação do backup falhou.');
      } finally {
        verification.close();
      }
      renameSync(temp, target);
      this.pruneBackups(dir, now, target);
      return target;
    })().finally(() => {
      this.backupJob = null;
    });
    return this.backupJob;
  }
  pruneBackups(directory, now = Date.now(), preservePath = null) {
    const dir = resolve(directory),
      files = [];
    for (const name of readdirSync(dir)) {
      const m = /^taverna-(\d{4}-\d{2}-\d{2})(?:-(\d{13}))?\.sqlite$/.exec(name);
      if (!m) continue;
      const date = Date.parse(m[1] + 'T00:00:00Z'),
        stamp = m[2] ? Number(m[2]) : date,
        path = resolve(dir, name);
      if (
        !Number.isFinite(date) ||
        !Number.isSafeInteger(stamp) ||
        new Date(date).toISOString().slice(0, 10) !== m[1] ||
        new Date(stamp).toISOString().slice(0, 10) !== m[1] ||
        dirname(path) !== dir
      )
        continue;
      const stat = lstatSync(path);
      if (!stat.isFile() || stat.isSymbolicLink()) continue;
      files.push({ path, stamp });
    }
    const recent = files
      .filter((file) => file.stamp >= now - HISTORY_RETENTION_MS)
      .sort((a, b) => b.stamp - a.stamp || a.path.localeCompare(b.path));
    const pinned = recent.find((file) => file.path === preservePath);
    const ordered = pinned ? [pinned, ...recent.filter((file) => file !== pinned)] : recent;
    const keep = new Set(ordered.slice(0, 14).map((file) => file.path));
    // Só arquivos regulares reconhecidos nesta pasta; nunca segue links nem remove pastas.
    for (const file of files) if (!keep.has(file.path)) unlinkSync(file.path);
  }
  close() {
    this.db.close();
  }
}
export class SqliteStore {
  constructor(database, name, defaults) {
    this.database = database;
    this.name = name;
    this.path = database.path;
    database.db
      .prepare('INSERT OR IGNORE INTO stores(name,value,updated) VALUES(?,?,?)')
      .run(name, JSON.stringify(defaults), Date.now());
    this.reload();
  }
  reload() {
    const row = this.database.db
      .prepare('SELECT value, revision FROM stores WHERE name=?')
      .get(this.name);
    this.data = JSON.parse(row.value);
    this.revision = row.revision;
    return this;
  }
  // A revisão impede sobrescrever uma gravação mais recente de outro processo.
  save() {
    const result = this.database.db
      .prepare(
        'UPDATE stores SET value=?, revision=revision+1, updated=? WHERE name=? AND revision=?',
      )
      .run(JSON.stringify(this.data), Date.now(), this.name, this.revision);
    if (result.changes !== 1)
      throw new Error(
        'Os dados foram alterados por outro processo. Recarregue a configuração antes de salvar.',
      );
    this.revision++;
  }
}
