import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, realpathSync, lstatSync, rmSync, symlinkSync, readdirSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { ensureAudioRuntime, audioEnvironment } from './audio-runtime.js';
function fixture(t) {
  const base = realpathSync(resolve('work')), root = mkdtempSync(join(base,'audio-runtime-test-')),
    bin = join(root,'.venv','bin'), python = join(bin,'python');
  mkdirSync(bin,{recursive:true});
  writeFileSync(join(root,'private-data.fixture'),'preservar banco e cofre');
  writeFileSync(join(root,'.venv','packages.fixture'),'preservar pacotes');
  t.after(()=>{assert.equal(dirname(realpathSync(root)),base); assert.equal(lstatSync(root).isSymbolicLink(),false); rmSync(root,{recursive:true});});
  return {root,bin,python};
}
test('interpretador ausente é reparado sem substituir pacotes, banco ou cofre e sem reinstalar dependências válidas',async t=>{
  const f=fixture(t), calls=[];
  const result=await ensureAudioRuntime({root:f.root,execute:async(command,args)=>{
    calls.push([command,args]);
    if(command==='python3') {assert.ok(args.includes('--copies'));writeFileSync(f.python,'executable fixture');}
    else {assert.equal(command,f.python);assert.deepEqual(args,['-m','yt_dlp','--version']);}
  }});
  assert.equal(result.repaired,true); assert.equal(calls.length,2);
  assert.equal(readFileSync(join(f.root,'private-data.fixture'),'utf8'),'preservar banco e cofre');
  assert.equal(readFileSync(join(f.root,'.venv','packages.fixture'),'utf8'),'preservar pacotes');
  assert.equal(lstatSync(f.python).isSymbolicLink(),false);
  calls.length=0;
  assert.equal((await ensureAudioRuntime({root:f.root,execute:async(command,args)=>calls.push([command,args])})).repaired,false);
  assert.equal(calls.length,1);
});
test('pacote Python ausente só é instalado no venv privado e os erros não revelam stderr ou credenciais',async t=>{
  const f=fixture(t);let installed=false;
  const result=await ensureAudioRuntime({root:f.root,execute:async(command,args)=>{
    if(command==='python3') return writeFileSync(f.python,'executable fixture');
    if(args[1]==='pip') {installed=true;return;}
    if(!installed) throw Error('synthetic-private-stderr');
  }});
  assert.equal(result.repaired,true);assert.equal(installed,true);
  await assert.rejects(ensureAudioRuntime({root:f.root,execute:async()=>{throw Error('MYSQL_PASSWORD=synthetic-secret');}}),e=>{
    assert.match(e.message,/Não foi possível reparar/);assert.doesNotMatch(e.message,/PASSWORD|synthetic-secret/);return true;
  });
  assert.deepEqual(audioEnvironment({PATH:'ok',MYSQL_PASSWORD:'secret',DISCORD_TOKEN:'secret',TAVERNA_MASTER_KEY:'secret'}),{PATH:'ok'});
});
test('links de interpretadores antigos são preservados antes de criar executáveis reais',async t=>{
  const f=fixture(t);
  try {symlinkSync(join(f.root,'missing-python'),f.python,'file');}
  catch(e) {if(e.code==='EPERM') return t.skip('Criação de symlink exige permissão nesta instalação Windows.');throw e;}
  await ensureAudioRuntime({root:f.root,execute:async(command)=>{
    if(command==='python3') {assert.equal(existsSync(f.python),false);writeFileSync(f.python,'real executable fixture');}
  }});
  assert.equal(lstatSync(f.python).isFile(),true);
  assert.ok(readdirSync(f.bin).some(name=>name.startsWith('python.antes-')));
});
test('pasta de ambiente redirecionada é recusada antes de executar comandos',async t=>{
  const f=fixture(t), other=fixture(t), directory=join(f.root,'redirect');
  symlinkSync(join(other.root,'.venv'),directory,'junction');
  // root/.venv/bin não pode apontar para dados em outro diretório.
  const root=join(f.root,'nested');mkdirSync(root);
  symlinkSync(join(other.root,'.venv'),join(root,'.venv'),'junction');
  await assert.rejects(ensureAudioRuntime({root,execute:()=>assert.fail('Não executar em destino redirecionado.')}),/pasta privada/);
});
