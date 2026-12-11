import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, existsSync, readdirSync, rmSync, lstatSync, statSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { once } from 'node:events';
import { request } from 'node:http';
import { TavernaDatabase } from '../../src/database.js';
import { SecretVault } from '../../src/vault.js';
import { YoutubeAccess, validateYoutubeCookies, youtubeEnvironment, YOUTUBE_COOKIE_SECRET } from '../../src/youtube-access.js';
import { saveYoutubeSession, removeYoutubeSession, youtubeSnapshot, probeYoutube } from '../../src/youtube-panel.js';
import { resolveTrack } from '../../src/music.js';
import { audioFailureMessage } from '../../src/music-errors.js';
import { createPanelServer } from '../../src/panel-server.js';
import { YOUTUBE_CONTROLS, YOUTUBE_SCRIPT } from '../../src/youtube-panel-page.js';

const root = resolve('work'); mkdirSync(root, { recursive: true });
const directories = new Set();
after(() => { for (const dir of directories) { assert.equal(dirname(dir), root); assert.equal(lstatSync(dir).isSymbolicLink(), false); rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } });
function fixture() {
  const dir = mkdtempSync(join(root, 'youtube-test-')); directories.add(dir);
  const database = new TavernaDatabase(join(dir, 'taverna.sqlite'));
  const vault = new SecretVault(database, { platform: 'linux', key: 'a'.repeat(64) });
  return { database, vault, dataDir: dir };
}
const syntheticValue = 'synthetic-session-value';
const cookies = (value = syntheticValue, expiry = '9999999999') => '# Netscape HTTP Cookie File\n.youtube.com\tTRUE\t/\tTRUE\t' + expiry + '\t__Secure-3PSID\t' + value + '\n';
function playlist(runtime, url = 'https://www.youtube.com/watch?v=synthetic00') {
  const store = runtime.database.store('atividades', { playlists: { '80': { id: '80', codigo: '1', faixas: [{ source: 'youtube', url, title: 'Synthetic', duration: 200 }] } } }); store.save();
}

test('aceita cookies autenticados do YouTube e recusa domínios extras, expirados e formatos inválidos', () => {
  assert.equal(validateYoutubeCookies(cookies()), cookies());
  assert.equal(validateYoutubeCookies(cookies().replace('.youtube.com', '#HttpOnly_.youtube.com')), cookies().replace('.youtube.com', '#HttpOnly_.youtube.com'));
  for (const value of [cookies().replace('.youtube.com','.google.com'), cookies().replace('.youtube.com','.youtube.com.evil.test'), cookies(syntheticValue,'1'), cookies().replace('__Secure-3PSID','visitor'), '{}', cookies()+'bad', cookies('x'.repeat(65536)), cookies()+'\0'])
    assert.throws(() => validateYoutubeCookies(value));
});
test('sessão acima de 2 KB fica criptografada e nunca retorna no snapshot/histórico', t => {
  const f = fixture(); t.after(() => f.database.close());
  saveYoutubeSession(f, cookies('synthetic'.repeat(600)), 'admin');
  const row = f.database.db.prepare('SELECT provider,ciphertext FROM secrets WHERE name=?').get(YOUTUBE_COOKIE_SECRET);
  assert.equal(row.provider, 'aes-256-gcm-external-key');
  assert.equal(Buffer.from(row.ciphertext).includes(Buffer.from('synthetic')), false);
  assert.deepEqual(youtubeSnapshot(f), { configurada: true });
  const history = f.database.store('painel_historico', {}).data;
  assert.doesNotMatch(JSON.stringify(history), /synthetic|3PSID|Cookie File/);
  assert.throws(() => f.vault.set('other_secret', 'x'.repeat(2049)));
  assert.throws(() => removeYoutubeSession(f, '', 'admin'));
  removeYoutubeSession(f, 'REMOVER', 'admin'); assert.deepEqual(youtubeSnapshot(f), { configurada: false });
});
test('validação recusada mantém a sessão anterior', t => {
  const f = fixture(); t.after(() => f.database.close()); saveYoutubeSession(f, cookies(), 'admin');
  assert.throws(() => saveYoutubeSession(f, 'not-cookies', 'admin'));
  assert.equal(f.vault.get(YOUTUBE_COOKIE_SECRET), cookies());
});
test('cada processo recebe arquivo temporário próprio e somente variáveis necessárias', t => {
  const f = fixture(); t.after(() => f.database.close()); saveYoutubeSession(f, cookies(), 'admin');
  const access = new YoutubeAccess({ vault: f.vault, dataDir: f.dataDir });
  const a = access.prepare(), b = access.prepare();
  assert.notEqual(a.args[1], b.args[1]); assert.equal(readFileSync(a.args[1], 'utf8'), cookies());
  if (process.platform !== 'win32') assert.equal(statSync(a.args[1]).mode & 0o777, 0o600);
  assert.deepEqual(youtubeEnvironment({ PATH:'ok', DISCORD_TOKEN:'sensitive', TAVERNA_MASTER_KEY:'sensitive' }), { PATH:'ok', PYTHONUTF8:'1', PYTHONIOENCODING:'utf-8' });
  a.dispose(); a.dispose(); assert.equal(existsSync(a.args[1]), false); assert.equal(existsSync(b.args[1]), true);
  b.dispose(); assert.deepEqual(readdirSync(join(f.dataDir, 'youtube-sessoes')), []);
});
test('ausência da sessão mantém acesso público; sessão expirada dá orientação de autenticação', t => {
  const f = fixture(); t.after(() => f.database.close()); const a = new YoutubeAccess({ vault: f.vault, dataDir: f.dataDir });
  assert.deepEqual(a.prepare().args, []);
  f.vault.set(YOUTUBE_COOKIE_SECRET, cookies(syntheticValue, '1'));
  assert.throws(() => a.prepare(), { code: 'MUSIC_auth' });
});
test('busca de música e cadastro em playlist usam sessão privada e limpam após sucesso ou falha', async t => {
  const f = fixture(); t.after(() => f.database.close()); saveYoutubeSession(f, cookies(), 'admin');
  const a = new YoutubeAccess({ vault: f.vault, dataDir: f.dataDir }); let file;
  const track = await resolveTrack('synthetic song', 120, a, async (command, args, options) => {
    file = args[args.indexOf('--cookies')+1]; assert.ok(existsSync(file)); assert.ok(!args.join(' ').includes(syntheticValue));
    assert.equal(options.env.DISCORD_TOKEN, undefined);
    return { stdout: JSON.stringify({ id:'synthetic00', title:'Synthetic', duration:200, availability:'public' }) };
  });
  await assert.rejects(resolveTrack('private',120,a,async()=>({stdout:JSON.stringify({id:'synthetic00',title:'Private',duration:200,availability:'private'})})), /não reproduz conteúdo privado/);
  assert.equal(track.source, 'youtube'); assert.equal(existsSync(file), false);
  await assert.rejects(resolveTrack('synthetic song', 120, a, async () => { throw { stderr:'ERROR: Sign in to confirm you are not a bot https://private.test' }; }), /sessão autenticada/);
  assert.deepEqual(readdirSync(join(f.dataDir, 'youtube-sessoes')), []);
});
test('teste de acesso baixa trecho sem Discord e informa apenas resultado seguro', async t => {
  const f = fixture(); t.after(() => f.database.close()); saveYoutubeSession(f, cookies(), 'admin'); playlist(f); let file;
  const result = await probeYoutube(f, { codigo:'1', posicao:1 }, async (command,args,options) => {
    assert.ok(args.includes('--test')); assert.ok(args.includes('--cookies')); assert.ok(args.includes('bestaudio/best'));assert.ok(args.includes('availability=public'));assert.ok(args.includes('availability=unlisted'));
    assert.equal(options.env.DISCORD_TOKEN, undefined); file=args[args.indexOf('--cookies')+1]; return { stdout:Buffer.alloc(10240) };
  });
  assert.equal(result.ok, true); assert.equal(existsSync(file), false);
  const rejected = await probeYoutube(f, { codigo:'1',posicao:1 }, async () => { throw { stderr:'ERROR: Sign in to confirm you are not a bot; token=synthetic-secret' }; });
  assert.equal(rejected.codigo, 'auth'); assert.doesNotMatch(JSON.stringify(rejected), /synthetic|token=/);
  const timeout = await probeYoutube(f, { codigo:'1' }, async () => { throw { killed:true }; }); assert.equal(timeout.codigo, 'timeout');
  for (const code of ['ENOENT','EACCES','ENOEXEC']) {
    const missing = await probeYoutube(f, { codigo:'1' }, async () => { throw { code, stderr:'synthetic-private' }; });
    assert.equal(missing.codigo,'unavailable'); assert.doesNotMatch(JSON.stringify(missing),/synthetic-private/);
    await assert.rejects(resolveTrack('synthetic song',120,new YoutubeAccess({vault:f.vault,dataDir:f.dataDir}),async()=>{throw {code};}),/componente de áudio/);
  }
  await assert.rejects(probeYoutube(f, { codigo:'1',posicao:0 }));
});
test('teste não aceita URLs de rede local nem faixas fora de playlists', async t => {
  const f = fixture(); t.after(() => f.database.close()); playlist(f,'https://127.0.0.1/x');
  let calls=0; await assert.rejects(probeYoutube(f,{codigo:'1'},async()=>{calls++;})); assert.equal(calls,0);
});
function http(server, path, body, headers={}) {
  return new Promise((done,reject)=>{
    const req=request({hostname:'127.0.0.1',port:server.address().port,path,method:body?'POST':'GET',headers:{Host:'taverneiro.discloud.app',...headers}},res=>{let data='';res.on('data',b=>data+=b);res.on('end',()=>done({status:res.statusCode,body:JSON.parse(data)}));});req.on('error',reject);req.end(body?JSON.stringify(body):undefined);
  });
}
test('rotas YouTube exigem administração, origem e CSRF, sem devolver sessão', async t => {
  const f=fixture(); let authorized=true; const auth={async require(){if(!authorized)throw Object.assign(Error('Entre novamente'),{status:401});return {user:{id:'admin'},csrf:'synthetic-csrf'};}};
  const {server}=createPanelServer({runtime:f,defaults:{},auth,publicOrigin:'https://taverneiro.discloud.app',updateService:{maintenance:()=>false,check:async()=>{}}});
  server.listen(0,'127.0.0.1');await once(server,'listening'); t.after(async()=>{await new Promise(r=>server.close(r));f.database.close();});
  for(const path of ['/api/youtube/sessao','/api/youtube/remover','/api/youtube/testar']) assert.equal((await http(server,path,{cookies:cookies()})).status,403);
  const saved=await http(server,'/api/youtube/sessao',{cookies:cookies()},{Origin:'https://taverneiro.discloud.app','X-Taverna-CSRF':'synthetic-csrf'});
  assert.equal(saved.status,200);assert.equal(saved.body.configurada,true);assert.doesNotMatch(JSON.stringify(saved),/synthetic-session/);
  assert.deepEqual((await http(server,'/api/youtube')).body,{configurada:true});
  authorized=false;assert.notEqual((await http(server,'/api/youtube')).status,200);
});
test('formulário não contém sessão persistida e limpa campos depois do envio',()=>{
  assert.ok(YOUTUBE_CONTROLS.includes('autocomplete="off"'));assert.ok(YOUTUBE_CONTROLS.includes('youtube-file'));
  assert.ok(YOUTUBE_SCRIPT.includes("field.value='';"));assert.ok(YOUTUBE_SCRIPT.includes("document.querySelector('#youtube-file').value='';"));
  assert.equal(audioFailureMessage('Sign in to confirm you are not a bot','youtube'),'auth');
  assert.doesNotMatch(YOUTUBE_SCRIPT,/innerHTML/);
});

test('HTML administrativo integra o formulário e mantém o script válido sem dados privados', async () => {
  const { adminPage } = await import('../../src/panel-page.js');
  const { Script } = await import('node:vm');
  const html=adminPage({config:JSON.parse(readFileSync('config.example.json','utf8')),settings:{},user:{username:'Synthetic'},csrf:'synthetic-csrf',nonce:'test',revision:'test',channels:[],roles:[]});
  assert.ok(html.includes('id="youtube-cookies"'));assert.ok(html.includes('id="youtube-probe"'));assert.ok(html.includes("youtubeRequest('/api/youtube/sessao'"));
  const scripts=[...html.matchAll(/<script nonce="test">([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length>0);
  for(const match of scripts) assert.doesNotThrow(()=>new Script(match[1]));assert.doesNotMatch(html,/synthetic-session-value/);
});
