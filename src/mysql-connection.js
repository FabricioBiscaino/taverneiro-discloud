import { Worker, MessageChannel, receiveMessageOnPort } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { TABLES } from './mysql-schema.js';

export function mysqlConfig(env = process.env) {
  for (const key of ['MYSQL_HOST', 'MYSQL_DATABASE', 'MYSQL_USER', 'MYSQL_PASSWORD'])
    if (!env[key])
      throw Error(
        'Configure MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE, MYSQL_USER e MYSQL_PASSWORD nos campos privados da aplicação.',
      );
  const port = Number(env.MYSQL_PORT || 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('MYSQL_PORT inválida.');
  const config = {
    host: env.MYSQL_HOST,
    port,
    database: env.MYSQL_DATABASE,
    user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD,
    connectTimeout: 5000,
    charset: 'utf8mb4_bin',
    supportBigNumbers: true,
    bigNumberStrings: false,
    decimalNumbers: true,
    jsonStrings: true,
    multipleStatements: false,
    enableKeepAlive: true,
    trace: false,
    debug: false,
  };
  if (env.MYSQL_SSL === '1')
    config.ssl = env.MYSQL_SSL_CA_FILE
      ? { ca: readFileSync(env.MYSQL_SSL_CA_FILE, 'utf8'), rejectUnauthorized: true }
      : { rejectUnauthorized: true };
  else if (env.MYSQL_SSL && env.MYSQL_SSL !== '0') throw Error('MYSQL_SSL deve ser 0 ou 1.');
  return config;
}
export function mysqlTarget(config) {
  return createHash('sha256')
    .update(JSON.stringify([config.host, config.port, config.database, config.user]))
    .digest('hex');
}
function normalize(value) {
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normalize(v)]));
  return value;
}
export class MysqlConnection {
  constructor(config, { initialize = false, verifySchema = false } = {}) {
    this.kind = 'mysql';
    this.target = mysqlTarget(config);
    this.closed = false;
    const { port1, port2 } = new MessageChannel();
    this.port = port1;
    this.signal = new Int32Array(new SharedArrayBuffer(4));
    this.worker = new Worker(new URL('./mysql-worker.js', import.meta.url), {
      workerData: {
        config,
        initialize,
        verifySchema,
        port: port2,
        signal: this.signal.buffer,
        lockName:
          'taverneiro:' +
          createHash('sha256')
            .update(JSON.stringify([config.host, config.port, config.database]))
            .digest('hex')
            .slice(0, 40),
      },
      transferList: [port2],
      // O driver recebe somente a configuração do banco, sem herdar tokens de integrações.
      env: {},
      stdout: true,
      stderr: true,
    });
    this.worker.on('error', () => {});
    this.worker.stdout.resume();
    this.worker.stderr.resume();
    this.worker.unref();
    this.port.unref();
    try {
      this.receive();
    } catch (error) {
      this.abort();
      throw error;
    }
  }
  receive() {
    const until = performance.now() + 12000;
    while (Atomics.load(this.signal, 0) !== 1) {
      const remaining = until - performance.now();
      if (remaining <= 0) {
        this.abort();
        throw Error(
          'MySQL não respondeu no prazo. Nenhuma operação será repetida automaticamente; confira a conexão antes de reiniciar.',
        );
      }
      Atomics.wait(this.signal, 0, 0, remaining);
    }
    const message = receiveMessageOnPort(this.port)?.message;
    if (!message?.ok) {
      if (message?.fatal || !message) this.abort();
      const code = /^[A-Z_0-9]{1,60}$/.test(message?.code ?? '')
        ? message.code
        : 'MYSQL_OPERATION_FAILED';
      throw Object.assign(
        Error(
          'Não foi possível confirmar a operação no MySQL (' +
            code +
            '). Confira a rede privada e as credenciais. Nenhuma repetição automática será feita.',
        ),
        { code },
      );
    }
    return normalize(message.result);
  }
  request(message) {
    if (this.closed)
      throw Error('Conexão MySQL encerrada. Reinicie o serviço após conferir a conexão.');
    Atomics.store(this.signal, 0, 0);
    this.port.postMessage(message);
    return this.receive();
  }
  prepare(sql) {
    const table = /^PRAGMA table_info\(([a-z_]+)\)$/i.exec(sql)?.[1];
    if (table && TABLES[table])
      return {
        all: () => TABLES[table].columns.map((name, cid) => ({ cid, name })),
        get: () => undefined,
      };
    const query = (method, params) => this.request({ method, sql, params });
    return {
      get: (...p) => query('get', p),
      all: (...p) => query('all', p),
      run: (...p) => query('run', p),
      iterate: (...p) => query('all', p)[Symbol.iterator](),
    };
  }
  exec(sql) {
    for (const statement of sql
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean)) {
      // Todos os esquemas já foram criados antes de abrir transações. MySQL DDL faria COMMIT implícito.
      const table = /^CREATE TABLE IF NOT EXISTS ([a-z_]+)\s*\(/i.exec(statement)?.[1];
      if (table && TABLES[table]) continue;
      this.request({ method: 'run', sql: statement, params: [] });
    }
  }
  beginRead() {
    this.request({ method: 'beginRead', sql: '' });
  }
  abort() {
    this.closed = true;
    void this.worker.terminate();
    this.port.close();
  }
  close() {
    if (this.closed) return;
    try {
      this.request({ method: 'close', sql: '' });
    } finally {
      this.abort();
    }
  }
}
