import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  realpathSync,
  lstatSync,
  rmSync,
} from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { preparePersistentProgram } from './persistent-program.js';
import { buildPackage } from './package.js';
import tools from '../atualizador-pacote.cjs';
import { imageEntry } from './image-entry.js';
function fixture(t) {
  const base = realpathSync(resolve('work')),
    dir = mkdtempSync(join(base, 'persistent-test-')),
    root = join(dir, 'image'),
    dataDir = join(dir, 'volume');
  mkdirSync(root);
  mkdirSync(dataDir);
  t.after(() => {
    assert.equal(dirname(realpathSync(dir)), base);
    assert.equal(lstatSync(dir).isSymbolicLink(), false);
    rmSync(dir, { recursive: true });
  });
  const p = buildPackage(),
    parsed = tools.validatePackage(p.bytes, p.version, p.version);
  for (const [name, bytes] of parsed.files) {
    const file = join(root, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes);
  }
  return { root, dataDir };
}
test('programa persistente copia somente o manifesto oficial e prepara dependências sem abrir o bot', async (t) => {
  const f = fixture(t),
    commands = [];
  writeFileSync(join(f.root, 'config.json'), 'private');
  writeFileSync(join(f.root, 'runtime.json'), 'private');
  const run = async (command, args, cwd) => {
    commands.push({ command, args, cwd });
  };
  const result = await preparePersistentProgram({ ...f, run }),
    target = join(f.dataDir, 'programa');
  assert.deepEqual(result, { ready: true, active: false });
  assert.equal(commands.length, 3);
  assert.equal(commands[1].args.at(-1), join(target, '.venv'));
  assert.ok(commands[1].args.includes('--copies'));
  assert.equal(existsSync(join(target, 'config.json')), false);
  assert.equal(existsSync(join(target, 'runtime.json')), false);
  assert.equal(existsSync(join(target, 'persistencia-pronta.json')), true);
  await preparePersistentProgram({ ...f, run });
  assert.equal(commands.length, 3);
  assert.deepEqual(
    readFileSync(join(target, 'package.json')),
    readFileSync(join(f.root, 'package.json')),
  );
});
test('arquivos modificados e destino desconhecido não são ativados nem sobrescritos', async (t) => {
  const f = fixture(t);
  writeFileSync(join(f.root, 'package.json'), '{"version":"changed"}');
  await assert.rejects(
    preparePersistentProgram({
      ...f,
      run: async () => {
        assert.fail('Não instalar dependências de arquivos alterados.');
      },
    }),
    /Manifesto/,
  );
  const g = fixture(t),
    target = join(g.dataDir, 'programa');
  mkdirSync(target);
  writeFileSync(join(target, 'private.txt'), 'keep');
  await assert.rejects(
    preparePersistentProgram({ ...g, run: async () => {} }),
    /nenhum arquivo foi sobrescrito/,
  );
  assert.equal(readFileSync(join(target, 'private.txt'), 'utf8'), 'keep');
});

test('entrada Docker prioriza o volume e nunca usa a imagem antiga quando a instalação está incompleta', async (t) => {
  const f = fixture(t);
  assert.equal(imageEntry(f.root, f.dataDir), join(f.root, 'scripts/discloud/supervisor.js'));
  await preparePersistentProgram({ ...f, run: async () => {} });
  assert.equal(
    imageEntry(f.root, f.dataDir),
    join(f.dataDir, 'programa/scripts/discloud/start.js'),
  );
  writeFileSync(join(f.dataDir, 'programa/persistencia-pronta.json'), '{"schema":99}');
  assert.throws(() => imageEntry(f.root, f.dataDir), /Não iniciar uma versão antiga/);
});
