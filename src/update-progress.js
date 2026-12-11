/** Consulta somente o estado público de uma operação autorizada; não instala nem recupera. */
export const PROGRESS_STAGES = Object.freeze({
  preparada: [5, 'Pacote preparado'],
  backup: [15, 'Criando backup dos dados'],
  entregando: [25, 'Preparando o reinício do portal'],
  aguardando_painel: [30, 'Encerrando o portal com segurança'],
  copiando: [40, 'Preservando os arquivos da versão atual'],
  instalando: [60, 'Instalando os arquivos da nova versão'],
  dependencias: [75, 'Preparando as dependências'],
  validando: [90, 'Validando a versão e os dados'],
  concluida: [100, 'Atualização concluída'],
  recuperando: [55, 'Recuperando a versão e os dados anteriores'],
  retomando_anterior: [90, 'Validando a versão anterior'],
  recuperada: [100, 'Versão anterior recuperada'],
  falhou: [null, 'Atualização interrompida'],
  precisa_recuperacao: [null, 'A recuperação precisa de atenção'],
});
export function progressSnapshot(job) {
  const stage = Object.hasOwn(PROGRESS_STAGES, job.estado) ? PROGRESS_STAGES[job.estado] : null;
  if (!stage) return null;
  const encerrado = ['concluida', 'recuperada', 'falhou', 'precisa_recuperacao'].includes(
    job.estado,
  );
  return {
    id: job.id,
    estado: job.estado,
    percentual: stage[0],
    etapa: stage[1],
    encerrado,
    erro: ['falhou', 'precisa_recuperacao'].includes(job.estado),
    versao: job.toVersion,
    anterior: job.fromVersion,
    atualizado: job.atualizado,
  };
}
export const UPDATE_PROGRESS_PANE = `<section id="update-progress" class="card update-progress" hidden aria-labelledby="update-progress-title"><div class="update-progress-heading"><h3 id="update-progress-title">Atualização do Taverneiro</h3><strong id="update-progress-percent"></strong></div><p id="update-progress-stage" role="status" aria-live="polite"></p><progress id="update-progress-bar" max="100" aria-label="Progresso por etapas da atualização"></progress><p id="update-progress-detail" class="muted">Progresso por etapas. O tempo de cada etapa pode variar.</p><div class="actions"><button type="button" id="update-progress-close" class="secondary" hidden>Fechar acompanhamento</button></div></section>`;
export const UPDATE_PROGRESS_SCRIPT = String.raw`
(()=>{
 const key='taverneiro:update-progress', $=id=>document.getElementById(id);
 const box=$('update-progress'),bar=$('update-progress-bar');if(!box||!bar)return;
 let active=null,timer=null,busy=false,lastPercent=0;
 const save=()=>{try{active?sessionStorage.setItem(key,JSON.stringify(active)):sessionStorage.removeItem(key);}catch{}};
 function show(etapa,percentual=null,detail='Progresso por etapas. O tempo de cada etapa pode variar.',error=false){box.hidden=false;box.classList.toggle('is-error',error);$('update-progress-stage').textContent=etapa;$('update-progress-detail').textContent=detail;
  if(active)$('update-progress-title').textContent=active.operacao==='recuperar'?'Recuperação do Taverneiro':'Atualização do Taverneiro';
  $('update-progress-close').hidden=!!active;
  if(percentual===null){bar.removeAttribute('value');$('update-progress-percent').textContent='';}
  else{lastPercent=percentual;bar.value=percentual;$('update-progress-percent').textContent=percentual+'%';}
 }
 function stop(){clearTimeout(timer);timer=null;active=null;save();}
 function start(tracking,instance){stop();lastPercent=0;active={id:tracking.id,token:tracking.token,instance,operacao:tracking.operacao,versaoEsperada:tracking.versaoEsperada,started:Date.now(),reloaded:false};save();$('update-progress-close').hidden=true;$('update-progress-title').textContent=tracking.operacao==='recuperar'?'Recuperação do Taverneiro':'Atualização do Taverneiro';show('Preparando a operação…');void poll();}
 async function poll(){if(!active)return;if(busy){timer=setTimeout(poll,250);return;}busy=true;const current=active;let again=true;
  try{
   if(Date.now()-current.started>3600000)throw Object.assign(Error('O acompanhamento expirou. Entre no portal para consultar o histórico.'),{expired:true});
   const response=await fetch('/api/atualizador/progresso?id='+encodeURIComponent(current.id),{headers:{'X-Taverna-Progresso':current.token},cache:'no-store',signal:AbortSignal.timeout(6000)});
   if([401,404].includes(response.status)&&current.operacao==='recuperar'&&!current.reloaded){
    const healthResponse=await fetch('/api/saude-painel',{cache:'no-store',signal:AbortSignal.timeout(6000)}),health=await healthResponse.json();
    if(active!==current)return;
    if(healthResponse.ok&&health.instancia!==current.instance&&health.versao===current.versaoEsperada&&health.emManutencao!==true){again=false;current.reloaded=true;save();show('Portal reiniciado na versão anterior',lastPercent,'Esta versão não oferece acompanhamento por etapas. Consulte o resultado no histórico.');location.assign('/#atualizacoes');return;}
   }
   if(response.status===403)throw Object.assign(Error('O acompanhamento expirou. Entre no portal para consultar o histórico.'),{expired:true});
   if(!response.ok)throw Error('Aguardando o portal');const result=await response.json();if(active!==current)return;
   show(result.etapa,result.percentual===null?lastPercent:result.percentual,result.erro?'Confira o histórico ou os logs da hospedagem. Os backups foram preservados.':'Progresso por etapas. O tempo de cada etapa pode variar.',result.erro);
   if(result.encerrado){
    $('update-progress-close').hidden=false;
    const healthResponse=await fetch('/api/saude-painel',{cache:'no-store',signal:AbortSignal.timeout(6000)}),health=await healthResponse.json();
    if(active!==current)return;
    if(healthResponse.ok&&!health.emManutencao){
     again=false;const redirect=!current.reloaded&&health.instancia!==current.instance;
     const completed=!result.erro&&(result.estado==='concluida'||(result.estado==='recuperada'&&current.operacao==='recuperar'));
     if(completed){stop();box.hidden=true;}
     else if(redirect){current.reloaded=true;save();}
     window.dispatchEvent(new CustomEvent('taverneiro:update-finished',{detail:result}));
     if(redirect)location.assign('/#atualizacoes');
    }else $('update-progress-detail').textContent='Validação concluída. Aguardando a liberação do portal…';
   }
  }catch(error){if(active!==current)return;if(error.expired){again=false;show('Acompanhamento indisponível',lastPercent,error.message,true);$('update-progress-close').hidden=false;}
   else{box.hidden=false;$('update-progress-detail').textContent='O portal está reiniciando ou sem conexão. A última etapa foi mantida; aguardando reconexão…';}}
  finally{busy=false;if(again&&active===current)timer=setTimeout(poll,2500);}
 }
 $('update-progress-close').onclick=()=>{stop();box.hidden=true;};
 window.TavernaUpdateProgress={start,show,cancel(message){stop();show('Operação interrompida',lastPercent,message,true);$('update-progress-close').hidden=false;}};
 try{const stored=JSON.parse(sessionStorage.getItem(key)||'null');if(stored&&/^[a-f0-9]{24}$/.test(stored.id)&&/^[a-f0-9]{64}$/.test(stored.token)&&typeof stored.instance==='string'&&Number.isFinite(stored.started)){active=stored;show('Consultando a atualização em andamento…');void poll();}}catch{}
})();`;
