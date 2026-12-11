// Ponto de entrada absoluto para o campo "Comando de início" da Discloud.
import { fileURLToPath } from 'node:url';
import { realpathSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const root = realpathSync(fileURLToPath(new URL('../../', import.meta.url))),
  home = realpathSync(process.env.DATA_DIR || '/home/discloud/taverneiro');
if (root !== resolve(home, 'programa') || !existsSync(resolve(root, 'persistencia-pronta.json')))
  throw Error(
    'A instalação persistente ainda não está pronta. Preserve os dados e confira a preparação.',
  );
process.chdir(root);
process.env.YTDLP_PATH = resolve(root, '.venv/bin/yt-dlp');
await import('./supervisor.js');
