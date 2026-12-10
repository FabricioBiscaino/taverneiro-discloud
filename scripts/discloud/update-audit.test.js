import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, rmSync, lstatSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { TavernaDatabase } from '../../src/database.js';
import { appendPanelHistory } from '../../src/panel-history.js';
import { preserveStores } from './validation.js';
import { stageLegacyAudit, finishLegacyAudit } from './update-audit.js';

const root=resolve('work');mkdirSync(root,{recursive:true});const directories=[];
after(()=>{for(const d of directories){assert.equal(dirname(d),root);assert.equal(lstatSync(d).isSymbolicLink(),false);rmSync(d,{recursive:true,force:true,maxRetries:3});}});
function fixture(t,{full=false}={}){
 const home=mkdtempSync(join(root,'audit-update-test-'));directories.push(home);
 const database=new TavernaDatabase(join(home,'taverna.sqlite'));t.after(()=>database.close());
 database.store('xp',{membros:{synthetic:{pontos:500}}});
 for(let n=0;n<(full?200:2);n++)appendPanelHistory(database,'admin','Evento sintético');
 const job={id:'a'.repeat(24),estado:'validando',fromVersion:'3.5.2',toVersion:'3.5.4',admin:'admin',criado:Date.now()-1000};
 const folder=join(home,'atualizacoes',job.id);mkdirSync(folder,{recursive:true});job.databaseBackup=join(folder,'database-before.sqlite');
 database.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');copyFileSync(join(home,'taverna.sqlite'),job.databaseBackup);
 const authorize=()=>appendPanelHistory(database,'admin','Instalação de atualização autorizada',[{campo:'versao',antes:job.fromVersion,depois:job.toVersion}]);
 return {runtime:{database,dataDir:home},job,authorize};
}
for(const full of [false,true])test('reproduz falha antiga e preserva auditoria com '+(full?'200 eventos':'histórico curto'),t=>{
 const f=fixture(t,{full});f.authorize();
 const authorized=structuredClone(f.runtime.database.store('painel_historico',{}).data);
 assert.throws(()=>preserveStores(f.job.databaseBackup,join(f.runtime.dataDir,'taverna.sqlite')),/não preservados/);
 assert.equal(stageLegacyAudit(f.runtime,f.job),true);
 assert.doesNotThrow(()=>preserveStores(f.job.databaseBackup,join(f.runtime.dataDir,'taverna.sqlite')));
 assert.equal(finishLegacyAudit(f.runtime),true);
 assert.deepEqual(f.runtime.database.store('painel_historico',{}).data,authorized);
 assert.equal(finishLegacyAudit(f.runtime),false);
});
test('não aceita uma mudança de auditoria alheia e continua detectando perda de XP',t=>{
 const f=fixture(t);f.authorize();appendPanelHistory(f.runtime.database,'other','Outra operação');
 assert.throws(()=>stageLegacyAudit(f.runtime,f.job),/além da autorização/);
 const g=fixture(t);g.authorize();stageLegacyAudit(g.runtime,g.job);
 const xp=g.runtime.database.store('xp',{});xp.data.membros.synthetic.pontos=0;xp.save();
 assert.throws(()=>preserveStores(g.job.databaseBackup,join(g.runtime.dataDir,'taverna.sqlite')),/não preservados/);
});
test('o fluxo novo com autorização incluída no backup não precisa ajustar a auditoria',t=>{
 const f=fixture(t);f.authorize();f.runtime.database.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');copyFileSync(join(f.runtime.dataDir,'taverna.sqlite'),f.job.databaseBackup);
 assert.equal(stageLegacyAudit(f.runtime,f.job),false);assert.equal(finishLegacyAudit(f.runtime),false);
 assert.doesNotThrow(()=>preserveStores(f.job.databaseBackup,join(f.runtime.dataDir,'taverna.sqlite')));
});
