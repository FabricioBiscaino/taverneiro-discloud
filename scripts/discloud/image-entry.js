/** A imagem é somente a base: versões instaladas no volume têm prioridade em todo rebuild. */
import { existsSync, lstatSync, realpathSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
export function imageEntry(root, dataDir) {
  const target = resolve(dataDir, 'programa'),
    entry = resolve(target, 'scripts/discloud/start.js'),
    receipt = resolve(target, 'persistencia-pronta.json');
  if (existsSync(target)) {
    if (
      lstatSync(target).isSymbolicLink() ||
      realpathSync(target) !== target ||
      !existsSync(receipt) ||
      JSON.parse(readFileSync(receipt, 'utf8')).schema !== 1 ||
      !existsSync(entry) ||
      lstatSync(entry).isSymbolicLink()
    )
      throw Error(
        'A instalação persistente está incompleta. Não iniciar uma versão antiga sobre os dados atuais.',
      );
    return entry;
  }
  if (existsSync(resolve(dataDir, 'banco-mysql.json')))
    throw Error(
      'O programa persistente do MySQL está ausente. Preserve os dados e confira a instalação.',
    );
  return resolve(root, 'scripts/discloud/supervisor.js');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = realpathSync(fileURLToPath(new URL('../../', import.meta.url))),
    dataDir = resolve(process.env.DATA_DIR || '/home/discloud/taverneiro');
  await import(pathToFileURL(imageEntry(root, dataDir)).href);
}
