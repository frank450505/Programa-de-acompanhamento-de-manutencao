{
const $=s=>document.querySelector(s);
const TIPOS=[["Troca de óleo e filtro",10000,12],["Filtro de ar do motor",15000,12],["Filtro de cabine (ar-condicionado)",15000,12],["Filtro de combustível",20000,24],["Alinhamento e balanceamento",10000,12],["Rodízio de pneus",10000,0],["Troca de pneus",50000,60],["Pastilhas de freio",30000,0],["Fluido de freio",0,24],["Líquido de arrefecimento",40000,24],["Velas de ignição",30000,36],["Correia dentada",60000,48],["Bateria",0,36],["Palhetas do limpador",0,12],["Revisão geral",10000,12]];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl=n=>(+n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const num=n=>Math.round(+n||0).toLocaleString('pt-BR');
const kmf=n=>num(n)+' km';
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const pd=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const fd=s=>s?pd(s).toLocaleDateString('pt-BR'):'';
const addM=(s,m)=>{const d=pd(s);d.setMonth(d.getMonth()+m);return d};
const nid=()=>(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2,10));
const tempo=d=>{const a=Math.abs(d);return a>=60?Math.round(a/30.4)+' meses':a===1?'1 dia':a+' dias'};

let view=null,dueMode=(()=>{try{return localStorage.getItem('manut-due-mode')||'all'}catch{return 'all'}})();
let S={cars:[],recs:[]},sel=null,user=null,undoBuf=null,toastT,authMode='in';
try{sel=localStorage.getItem('manut-sel')}catch{}
const setSel=id=>{sel=id;try{localStorage.setItem('manut-sel',id)}catch{}};

/* ---------- Supabase ---------- */
const cfg=window.APP_CONFIG||{};
const configured=window.supabase&&cfg.supabaseUrl&&!/SEU-PROJETO/.test(cfg.supabaseUrl)&&cfg.supabaseAnonKey&&!/COLE_AQUI/.test(cfg.supabaseAnonKey);
const sb=configured?window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey):null;

let hasKmAt=true; // falso enquanto a coluna km_at não existir no banco
const fromCar=r=>({id:r.id,nome:r.nome,placa:r.placa||'',km:r.km||0,kmAt:r.km_at||null});
const toCar=c=>({id:c.id,nome:c.nome,placa:c.placa||null,km:c.km||0,...(hasKmAt?{km_at:c.kmAt||null}:{})});
const withKm=(c,k)=>({...c,km:k,kmAt:new Date().toISOString()});
const fromRec=r=>({id:r.id,carId:r.car_id,tipo:r.tipo,data:r.data,km:r.km||0,custo:r.custo==null?'':+r.custo,local:r.local||'',obs:r.obs||'',intKm:r.int_km||0,intM:r.int_m||0});
const toRec=r=>({id:r.id,car_id:r.carId,tipo:r.tipo,data:r.data,km:r.km||0,custo:r.custo===''||r.custo==null?null:+r.custo,local:r.local||null,obs:r.obs||null,int_km:r.intKm||0,int_m:r.intM||0});
const TB={cars:['cars',toCar,fromCar],recs:['services',toRec,fromRec]};

async function fetchAll(table){
  const out=[];
  for(let i=0;;i+=1000){
    const {data,error}=await sb.from(table).select('*').order('created_at').range(i,i+999);
    if(error)throw error;
    out.push(...data);if(data.length<1000)return out;
  }
}
/* ---------- Sem internet: cópia local e fila de envio ---------- */
// Cada usuário tem, neste aparelho, uma cópia dos dados e uma fila com o que ainda não foi enviado.
const LKEY=()=>'manut-cache-'+user.id, QKEY=()=>'manut-queue-'+user.id;
const lsGet=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k)||'null');return v??d}catch{return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const lsDel=k=>{try{localStorage.removeItem(k)}catch{}};
let offline=false,flushing=false;
const isNetErr=e=>!navigator.onLine||/fetch|network|load failed|timed? ?out/i.test(String(e?.message||e||''));
const queue=()=>user?lsGet(QKEY(),[]):[];
const saveCache=()=>{if(user)lsSet(LKEY(),{cars:S.cars,recs:S.recs,at:new Date().toISOString()})};
function enqueue(op){const q=queue();q.push(op);lsSet(QKEY(),q);setOffline(true)}
function setOffline(v){offline=v;netLine()}
function netLine(){
  const e=$('#net');if(!e)return;
  const n=queue().length;
  if(!offline&&!n){e.hidden=true;return}
  const c=user&&lsGet(LKEY(),null);
  e.hidden=false;
  e.textContent=offline
    ?'Sem internet: mostrando os dados salvos neste aparelho'+(c?.at?' (de '+new Date(c.at).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})+')':'')+'. '+(n?n+' alteraç'+(n>1?'ões serão enviadas':'ão será enviada')+' quando a conexão voltar.':'O que você registrar será enviado quando a conexão voltar.')
    :'Enviando '+n+' alteraç'+(n>1?'ões':'ão')+' feitas sem internet…';
}
// Envia um pedido ao Supabase. Devolve 'ok', 'net' (sem conexão) ou o erro.
async function send(op){
  try{
    let error;
    if(op.t==='put'){
      const [t,to]=TB[op.k];
      ({error}=await sb.from(t).upsert(op.rows.map(to)));
      if(error&&op.k==='cars'&&hasKmAt&&/km_at/.test(error.message||'')){
        hasKmAt=false;({error}=await sb.from(t).upsert(op.rows.map(to)));
        if(!error)note('O km foi salvo, mas a data da atualização ainda não: falta rodar no Supabase o SQL que adiciona a coluna km_at (veja o README).');
      }
    }else ({error}=await sb.from(TB[op.k][0]).delete().in('id',op.ids));
    if(!error)return 'ok';
    return isNetErr(error)?'net':error;
  }catch(e){return isNetErr(e)?'net':e}
}
// Manda a fila, na ordem em que as alterações foram feitas.
async function flush(){
  if(!user||flushing)return true;
  flushing=true;let ok=true,lost=0;
  try{
    let q=queue();
    while(q.length){
      netLine();
      const r=await send(q[0]);
      if(r==='net'){ok=false;break}
      if(r!=='ok')lost++;
      q=queue();q.shift();lsSet(QKEY(),q);
    }
  }finally{flushing=false}
  if(lost)note(lost+' alteraç'+(lost>1?'ões feitas':'ão feita')+' sem internet não pôde ser salva no servidor.');
  setOffline(!ok);
  return ok;
}
async function load(){
  const online=navigator.onLine&&await flush();
  if(online){
    try{
      const [c,r]=await Promise.all([fetchAll('cars'),fetchAll('services')]);
      S={cars:c.map(fromCar),recs:r.map(fromRec)};saveCache();setOffline(false);
      $('#foot').textContent='Seus dados ficam salvos na sua conta e só você os vê.';
      render();return;
    }catch(e){if(!isNetErr(e)){note('Não foi possível carregar seus dados. Recarregue a página.');render();return}}
  }
  const c=lsGet(LKEY(),null);
  if(c){S={cars:c.cars||[],recs:c.recs||[]};setOffline(true)}
  else{setOffline(true);note('Sem internet e sem dados salvos neste aparelho. Conecte-se uma vez para usar o app sem internet.')}
  render();
}
async function syncFail(){note('Não foi possível salvar a última alteração. A lista foi recarregada do servidor.');await load()}
// Atualiza a tela na hora, guarda a cópia local e envia (ou põe na fila, se estiver sem internet).
async function commit(op){
  saveCache();render();
  if(offline||queue().length){enqueue(op);if(navigator.onLine)flush();return}
  const r=await send(op);
  if(r==='net')enqueue(op);
  else if(r!=='ok')await syncFail();
}
async function put(kind,list){
  for(const o of list){const a=S[kind],i=a.findIndex(x=>x.id===o.id);if(i>=0)a[i]=o;else a.push(o)}
  await commit({t:'put',k:kind,rows:list});
}
async function del(kind,ids){
  S[kind]=S[kind].filter(x=>!ids.includes(x.id));
  await commit({t:'del',k:kind,ids});
}
addEventListener('online',async()=>{
  if(!user)return;
  const {data}=await sb.auth.getSession(); // renova o login, se preciso
  if(!data.session){cur=null;showLogin();return}
  await load();
});
addEventListener('offline',()=>{if(user)setOffline(true)});
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))navigator.serviceWorker.register('sw.js').catch(()=>{});

/* ---------- Login ---------- */
const ERR=[[/invalid login credentials/i,'E-mail ou senha incorretos.'],[/signups? not allowed|signup.*disabled/i,'O cadastro está fechado. Peça acesso ao administrador do sistema.'],[/email not confirmed/i,'Confirme seu e-mail antes de entrar: abra o link que enviamos.'],[/already registered|already exists/i,'Já existe uma conta com este e-mail. Use “Entrar” ou “Esqueci minha senha”.'],[/password should be|weak password|at least/i,'Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.'],[/rate limit|too many|security purposes/i,'Muitas tentativas. Espere alguns minutos e tente de novo.'],[/invalid.*email|email.*invalid/i,'E-mail inválido.'],[/same.*password|different from the old/i,'A nova senha precisa ser diferente da anterior.'],[/failed to fetch|network/i,'Sem conexão com o servidor. Verifique a internet.']];
const trErr=e=>{const m=String(e?.message||e||'');for(const[r,t]of ERR)if(r.test(m))return t;return 'Algo deu errado: '+m};
const msg=(t,ok)=>{const m=$('#auMsg');m.textContent=t||'';m.classList.toggle('ok',!!ok)};
const hide=(id,h)=>{const e=$(id);if(e)e.hidden=h};

function setAuthMode(m){
  authMode=m;msg('');
  $('#auT').textContent={in:'Entrar',recover:'Nova senha'}[m];
  hide('#lbEmail',m==='recover');
  hide('#lbPass2',m!=='recover');
  hide('#pwHint',m!=='recover');
  $('#aPass').autocomplete=m==='in'?'current-password':'new-password';
  $('#auGo').textContent={in:'Entrar',recover:'Salvar nova senha'}[m];
  hide('#noAcc',m!=='in');
  $('#aPass').value='';$('#aPass2').value='';
}
function showLogin(){
  $('#login').hidden=false;$('#app').hidden=true;
  if(!sb){
    $('#lgCard').innerHTML='<h2>Falta configurar</h2><p>Preencha o endereço e a chave do seu projeto Supabase no arquivo <b>config.js</b> e recarregue a página. O passo a passo está no README.</p>';
    return;
  }
  setTimeout(()=>{const f=authMode==='recover'?$('#aPass'):$('#aEmail');f&&f.focus()},0);
}

$('#fAuth').addEventListener('submit',async e=>{
  e.preventDefault();if(!sb)return;
  const email=$('#aEmail').value.trim(),pw=$('#aPass').value,pw2=$('#aPass2').value,go=$('#auGo');
  if(authMode!=='recover'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return msg('Digite um e-mail válido.');
  if(!pw)return msg('Digite a senha.');
  if(authMode==='recover'){if(pw.length<8)return msg('A senha precisa ter pelo menos 8 caracteres.');if(pw!==pw2)return msg('As senhas não são iguais.')}
  const label=go.textContent;go.disabled=true;go.textContent='Aguarde…';msg('');
  const back=location.origin+location.pathname;
  try{
    if(authMode==='in'){
      const {error}=await sb.auth.signInWithPassword({email,password:pw});if(error)throw error;
    }else{
      const {error}=await sb.auth.updateUser({password:pw});if(error)throw error;
      history.replaceState(null,'',back);
      setAuthMode('in');enter();
    }
  }catch(err){msg(trErr(err))}
  go.disabled=false;if(go.textContent==='Aguarde…')go.textContent=label;
});

function enter(){
  if(!user||authMode==='recover')return;
  $('#login').hidden=true;$('#app').hidden=false;scrollTo(0,0);
  S={cars:[],recs:[]};note('');view=null;
  $('#hero').innerHTML='<p style="color:#b7bec4">Carregando seus dados…</p>';$('#main').hidden=true;$('#cars').innerHTML='';
  const e=$('#me');e.innerHTML='<span></span><button data-act="logout">Sair</button>';e.querySelector('span').textContent=user.email||'';
  lsSet('manut-last-user',{id:user.id,email:user.email});
  load();
}
let cur=null;
if(sb){
  sb.auth.onAuthStateChange((ev,session)=>{
    setTimeout(()=>{ // fora do callback, como recomenda o Supabase
      if(ev==='PASSWORD_RECOVERY'){user=session?.user||null;setAuthMode('recover');showLogin();return}
      const u=session?.user||null;
      if(u&&u.id!==cur){cur=u.id;user=u;if(authMode!=='recover')enter()}
      else if(!u&&!navigator.onLine&&!cur&&lsGet('manut-last-user',null)){
        // Sem internet o login não pode ser renovado: abre com a cópia salva neste aparelho.
        user=lsGet('manut-last-user',null);cur=user.id;enter();
      }
      else if(!u&&ev!=='INITIAL_SESSION'&&!navigator.onLine&&user){}
      else if(!u){cur=null;user=null;S={cars:[],recs:[]};if(authMode==='recover')setAuthMode('in');showLogin()}
    },0);
  });
}else showLogin();

/* ---------- App ---------- */
function note(t){$('#note').innerHTML=t?'<p class="note">'+esc(t)+'</p>':''}
const car=()=>S.cars.find(c=>c.id===sel)||S.cars[0];

function dueList(c){
  const last={};
  for(const r of S.recs)if(r.carId===c.id){const p=last[r.tipo];if(!p||r.data>p.data||(r.data===p.data&&+r.km>+p.km))last[r.tipo]=r}
  const hoje=pd(today()),ck=+c.km||0;
  return Object.values(last).filter(r=>+r.intKm||+r.intM).map(r=>{
    let pct=0,st=0,parts=[];
    if(+r.intKm){const rem=+r.km+ +r.intKm-ck;pct=Math.max(pct,(ck-+r.km)/+r.intKm);parts.push(rem<0?'passou '+kmf(-rem):'faltam '+kmf(rem));if(rem<0)st=2;else if(rem<=1000)st=Math.max(st,1)}
    if(+r.intM){const dd=addM(r.data,+r.intM),days=Math.round((dd-hoje)/864e5);pct=Math.max(pct,(hoje-pd(r.data))/(dd-pd(r.data)||1));parts.push(days<0?'venceu há '+tempo(days):'vence em '+dd.toLocaleDateString('pt-BR')+(days<=60?' ('+tempo(days)+')':''));if(days<0)st=2;else if(days<=30)st=Math.max(st,1)}
    if(st===0&&pct>=.9)st=1;
    return {r,pct,st,txt:parts.join(' · ')};
  }).sort((a,b)=>b.st-a.st||b.pct-a.pct);
}

const CARSVG='<svg class="car" viewBox="0 0 340 140" role="img" aria-label="Ilustração de carro"><rect x="0" y="122" width="340" height="4" rx="2" fill="#3b444a"/><rect x="30" y="123" width="40" height="2" fill="#f2f2ef"/><rect x="150" y="123" width="40" height="2" fill="#f2f2ef"/><rect x="270" y="123" width="40" height="2" fill="#f2f2ef"/><path d="M22 98V76q2-12 20-15l62-8 38-28q8-6 20-6h62q14 0 22 8l32 30 22 5q16 4 16 18v18z" fill="var(--acc)"/><path d="M150 30l-26 23h66V30zM200 30v23h66l-24-23z" fill="#cfe3ee"/><rect x="292" y="70" width="12" height="7" rx="3" fill="#ffe7a1"/><rect x="24" y="74" width="10" height="7" rx="3" fill="#8f1d10"/><circle cx="86" cy="100" r="23" fill="#121416"/><circle cx="86" cy="100" r="10" fill="#c3c8cc"/><circle cx="262" cy="100" r="23" fill="#121416"/><circle cx="262" cy="100" r="10" fill="#c3c8cc"/></svg>';

function kmAtLine(c){
  if(!c.kmAt)return '<p class="kmat">Data da última atualização do km não registrada.</p>';
  const d=new Date(c.kmAt);if(isNaN(d))return '';
  const dias=Math.round((pd(today())-new Date(d.getFullYear(),d.getMonth(),d.getDate()))/864e5);
  const quando=dias<=0?'hoje':dias===1?'ontem':'há '+tempo(dias);
  const velho=dias>30;
  return '<p class="kmat'+(velho?' old':'')+'">Km atualizado em '+d.toLocaleDateString('pt-BR')+' ('+quando+')'+(velho?'. Atualize para os lembretes ficarem certos.':'')+'</p>';
}
/* ---------- Serviços vencidos (todos os carros) ---------- */
function allDue(){
  return S.cars.map(c=>({c,items:dueList(c).filter(d=>d.st>0)}));
}
function kmAge(c){
  if(!c.kmAt)return '';
  const d=new Date(c.kmAt);if(isNaN(d))return '';
  const dias=Math.round((pd(today())-new Date(d.getFullYear(),d.getMonth(),d.getDate()))/864e5);
  return ' · atualizado '+(dias<=0?'hoje':dias===1?'ontem':'há '+tempo(dias));
}
function renderDue(all){
  const lbl=['','Em breve','Atrasado'];
  const shown=all.map(x=>({c:x.c,items:x.items.filter(d=>dueMode==='all'||d.st===2)})).filter(x=>x.items.length)
    .sort((a,b)=>Math.max(...b.items.map(d=>d.st*10+d.pct))-Math.max(...a.items.map(d=>d.st*10+d.pct)));
  const over=all.reduce((n,x)=>n+x.items.filter(d=>d.st===2).length,0),soon=all.reduce((n,x)=>n+x.items.filter(d=>d.st===1).length,0);
  const ok=S.cars.filter(c=>!shown.some(x=>x.c.id===c.id));
  $('#ovw').innerHTML='<section aria-labelledby="hOv"><div class="ov-head"><div><h2 id="hOv">Serviços vencidos</h2><p>Todos os seus carros num só lugar, do mais atrasado para o menos.</p></div>'+
    '<div class="seg" role="group" aria-label="Mostrar"><button data-act="duemode" data-v="all" aria-pressed="'+(dueMode==='all')+'">Vencidos e em breve</button><button data-act="duemode" data-v="over" aria-pressed="'+(dueMode==='over')+'">Só vencidos</button></div></div>'+
    '<div class="sum"><div class="r"><span>Serviços vencidos</span><b>'+over+'</b></div><div class="y"><span>Vencem em breve</span><b>'+soon+'</b></div><div><span>Carros com pendência</span><b>'+shown.length+' de '+S.cars.length+'</b></div></div>'+
    (shown.length?shown.map(({c,items})=>{
      const pl=String(c.placa||'').toUpperCase();
      return '<article class="ovcar"><header><div class="l">'+(pl?'<span class="plate"><i>BRASIL</i><b>'+esc(pl)+'</b></span>':'')+'<div><h3>'+esc(c.nome)+'</h3><span class="km">'+kmf(c.km)+kmAge(c)+'</span></div></div><button data-act="opencar" data-id="'+esc(c.id)+'">Abrir carro</button></header>'+
        items.map(d=>'<div class="ovrow s'+d.st+'"><span class="tag">'+lbl[d.st]+'</span><div><b>'+esc(d.r.tipo)+'</b><span class="st'+d.st+'">'+esc(d.txt)+'</span><br><small>Último: '+fd(d.r.data)+' a '+kmf(d.r.km)+'</small></div><button data-act="duerec" data-id="'+esc(c.id)+'" data-tipo="'+esc(d.r.tipo)+'">Registrar</button></div>').join('')+'</article>';
    }).join(''):'<p class="empty">'+(dueMode==='over'&&soon?'Nenhum serviço vencido. Há '+soon+' vencendo em breve: escolha “Vencidos e em breve” para ver.':'Nenhum serviço vencido ou vencendo. Tudo em dia!')+'</p>')+
    (ok.length&&shown.length?'<p class="okcar"><i></i> '+ok.map(c=>esc(c.nome)).join(', ')+(ok.length>1?' estão em dia.':' está em dia.')+'</p>':'')+'</section>';
}

function render(){
  const all=allDue(),over=all.reduce((n,x)=>n+x.items.filter(d=>d.st===2).length,0),pend=all.reduce((n,x)=>n+x.items.length,0);
  if(view===null&&S.cars.length)view=over?'due':'car';
  if(view==='due'&&!S.cars.length)view='car';
  const c=car(),dueOn=view==='due';
  $('#cars').innerHTML=(pend||dueOn?'<button class="due-chip'+(over?'':' soon')+'" data-act="showdue" aria-pressed="'+dueOn+'">Vencidos'+(pend?' <span>'+(over||pend)+'</span>':'')+'</button>':'')+
    S.cars.map(x=>'<button data-act="sel" data-id="'+esc(x.id)+'" aria-pressed="'+(!dueOn&&c&&x.id===c.id)+'">'+esc(x.nome)+'</button>').join('')+'<button data-act="newcar">+ Carro</button>';
  $('#ovw').hidden=!dueOn;
  if(dueOn){$('#main').hidden=true;$('#hero').innerHTML='';renderDue(all);return}
  if(!c){
    $('#main').hidden=true;
    $('#hero').innerHTML='<div class="hero"><div class="welcome"><div class="carname big">Comece pelo seu carro</div><p>Cadastre o carro com a quilometragem atual e registre cada serviço: troca de óleo, pneus, freios, revisões. O app avisa o que está vencendo por km ou por data e soma quanto você já gastou.</p><div class="acts"><button class="pri" data-act="newcar">Cadastrar carro</button><button data-act="sample">Ver com dados de exemplo</button></div></div>'+CARSVG+'</div>';
    return;
  }
  $('#main').hidden=false;
  const recs=S.recs.filter(r=>r.carId===c.id),ano=String(new Date().getFullYear());
  const tot=recs.reduce((s,r)=>s+(+r.custo||0),0),totA=recs.filter(r=>String(r.data).startsWith(ano)).reduce((s,r)=>s+(+r.custo||0),0);
  const ult=recs.slice().sort((a,b)=>b.data<a.data?-1:1)[0];
  const pl=String(c.placa||'').toUpperCase();
  $('#hero').innerHTML='<div class="hero"><div>'+(pl?'<span class="plate"><i>BRASIL</i><b>'+esc(pl)+'</b></span>':'')+
    '<div class="carname big">'+esc(c.nome)+'</div>'+
    '<div class="odo"><div class="big">'+num(c.km)+' <small>km</small></div><form id="fKm"><input id="kmNow" type="number" min="0" step="1" inputmode="numeric" aria-label="Nova quilometragem" placeholder="Novo km"><button>Atualizar km</button></form></div>'+kmAtLine(c)+
    '<div class="acts"><button class="pri" data-act="newrec">+ Registrar serviço</button><button data-act="editcar">Editar carro</button><button data-act="delcar">Excluir carro</button></div></div>'+
    '<div>'+CARSVG+'<div class="stats"><div><span>Gasto total</span><b>'+brl(tot)+'</b></div><div><span>Gasto em '+ano+'</span><b>'+brl(totA)+'</b></div><div><span>Último serviço</span><b>'+(ult?fd(ult.data):'—')+'</b></div></div></div></div>';

  const due=dueList(c),lbl=['Em dia','Em breve','Atrasado'];
  $('#due').innerHTML=due.length?due.map(d=>'<article class="item s'+d.st+'"><span class="tag">'+lbl[d.st]+'</span><h3>'+esc(d.r.tipo)+'</h3><div class="bar" aria-hidden="true"><i style="width:'+Math.min(100,Math.max(3,d.pct*100)).toFixed(0)+'%"></i></div><div><b>'+esc(d.txt)+'</b></div><div class="row"><span class="meta">Último: '+fd(d.r.data)+' a '+kmf(d.r.km)+'</span><button data-act="again" data-tipo="'+esc(d.r.tipo)+'">Registrar</button></div></article>').join(''):'<p class="empty">Nenhum lembrete ainda. Registre um serviço com intervalo de km ou meses para acompanhar o próximo.</p>';

  const ft=$('#ft'),fv=ft.value,tipos=[...new Set(recs.map(r=>r.tipo))].sort();
  ft.innerHTML='<option value="">Todos os serviços</option>'+tipos.map(t=>'<option'+(t===fv?' selected':'')+'>'+esc(t)+'</option>').join('');
  renderHist();
}

function filtered(){
  const c=car();if(!c)return[];
  const q=$('#q').value.trim().toLowerCase(),f=$('#ft').value;
  return S.recs.filter(r=>r.carId===c.id&&(!f||r.tipo===f)&&(!q||[r.tipo,r.local,r.obs].join(' ').toLowerCase().includes(q))).sort((a,b)=>a.data===b.data?(+b.km)-(+a.km):(b.data>a.data?1:-1));
}
function renderHist(){
  const rows=filtered();
  if(!rows.length){$('#hist').innerHTML='<p class="empty">'+(S.recs.some(r=>r.carId===car().id)?'Nenhum serviço encontrado com esse filtro.':'Nenhum serviço registrado para este carro.')+'</p>';return}
  const tot=rows.reduce((s,r)=>s+(+r.custo||0),0);
  $('#hist').innerHTML='<table class="stack"><thead><tr><th>Data</th><th>Serviço</th><th class="n">Km</th><th>Local</th><th class="n">Custo</th><th></th></tr></thead><tbody>'+
    rows.map(r=>'<tr><td>'+fd(r.data)+'</td><td><b>'+esc(r.tipo)+'</b>'+(r.obs?'<span class="obs">'+esc(r.obs)+'</span>':'')+'</td><td class="n">'+num(r.km)+'</td><td>'+esc(r.local)+'</td><td class="n">'+(r.custo!==''&&r.custo!=null?brl(r.custo):'')+'</td><td class="tb"><button data-act="editrec" data-id="'+esc(r.id)+'">Editar</button><button data-act="delrec" data-id="'+esc(r.id)+'">Excluir</button></td></tr>').join('')+
    '</tbody><tfoot><tr><td colspan="4">'+rows.length+' serviço'+(rows.length>1?'s':'')+'</td><td class="n">'+brl(tot)+'</td><td></td></tr></tfoot></table>';
}

$('#tipos').innerHTML=TIPOS.map(t=>'<option value="'+esc(t[0])+'">').join('');
$('#lgCar').innerHTML=CARSVG;

let editCar=null,editRec=null;
function openCar(c){
  editCar=c||null;
  $('#carTitle').textContent=c?'Editar carro':'Novo carro';
  $('#cNome').value=c?c.nome:'';$('#cPlaca').value=c?c.placa||'':'';$('#cKm').value=c?c.km:'';
  $('#dlgCar').showModal();
}
function fillInt(){const t=TIPOS.find(x=>x[0]===$('#rTipo').value);if(t){$('#rIntKm').value=t[1]||'';$('#rIntM').value=t[2]||''}}
function openRec(r,tipo){
  editRec=r||null;const c=car();
  $('#recTitle').textContent=r?'Editar serviço':'Registrar serviço';
  $('#rCar').innerHTML=S.cars.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.nome)+'</option>').join('');
  $('#rCar').value=r?r.carId:c.id;
  $('#rTipo').value=r?r.tipo:(tipo||'');
  $('#rData').value=r?r.data:today();
  $('#rKm').value=r?r.km:(c.km||'');
  $('#rCusto').value=r?r.custo??'':'';$('#rLocal').value=r?r.local||'':'';$('#rObs').value=r?r.obs||'':'';
  if(r){$('#rIntKm').value=r.intKm||'';$('#rIntM').value=r.intM||''}else{$('#rIntKm').value='';$('#rIntM').value='';fillInt()}
  $('#dlgRec').showModal();
}
$('#rTipo').addEventListener('change',fillInt);

$('#fCar').addEventListener('submit',e=>{
  e.preventDefault();
  const k=Math.max(0,Math.round(+$('#cKm').value||0));
  let o={...(editCar||{id:nid()}),nome:$('#cNome').value.trim(),placa:$('#cPlaca').value.trim().toUpperCase()};
  o=!editCar||editCar.km!==k?withKm(o,k):o;
  setSel(o.id);$('#dlgCar').close();put('cars',[o]);
});
$('#fRec').addEventListener('submit',async e=>{
  e.preventDefault();
  const o={...(editRec||{id:nid()}),carId:$('#rCar').value,tipo:$('#rTipo').value.trim(),data:$('#rData').value,km:Math.round(+$('#rKm').value||0),custo:$('#rCusto').value===''?'':+$('#rCusto').value,local:$('#rLocal').value.trim(),obs:$('#rObs').value.trim(),intKm:+$('#rIntKm').value||0,intM:+$('#rIntM').value||0};
  $('#dlgRec').close();
  const c=S.cars.find(x=>x.id===o.carId);
  await put('recs',[o]);
  if(c&&o.km>(+c.km||0))put('cars',[withKm(c,o.km)]);
});
document.addEventListener('submit',e=>{
  if(e.target.id!=='fKm')return;e.preventDefault();
  const v=$('#kmNow').value;if(v==='')return;
  const c=car(),k=Math.max(0,Math.round(+v));
  if(k<(+c.km||0)&&!e.target.dataset.ok){e.target.dataset.ok=1;$('#kmNow').setCustomValidity('Menor que o km atual. Clique de novo para confirmar.');$('#kmNow').reportValidity();return}
  $('#kmNow').setCustomValidity('');
  put('cars',[withKm(c,k)]);
});
document.addEventListener('input',e=>{if(e.target.id==='q')renderHist();if(e.target.id==='kmNow'){e.target.setCustomValidity('');delete e.target.form.dataset.ok}});
$('#ft').addEventListener('change',renderHist);

function toast(m,buf){
  undoBuf=buf;$('#toastMsg').textContent=m;$('#toast').style.display='flex';
  clearTimeout(toastT);toastT=setTimeout(()=>{$('#toast').style.display='none';undoBuf=null},7000);
}
function arm(b,label){
  if(b.dataset.arm)return true;
  b.dataset.arm=1;const t=b.textContent;b.textContent=label;
  setTimeout(()=>{if(b.isConnected){b.textContent=t;delete b.dataset.arm}},3500);
  return false;
}

async function sample(){
  const id=nid(),y=new Date().getFullYear(),d=(dy,m,dd)=>(y-dy)+'-'+pad(m)+'-'+pad(dd);
  const c=withKm({id,nome:'Carro de exemplo',placa:'ABC1D23'},84500);
  const L=[["Troca de óleo e filtro",d(1,1,12),66200,289.9,"Auto Center Silva","Óleo 5W30 sintético"],["Alinhamento e balanceamento",d(1,3,2),68900,140,"Pneus Rota",""],["Pastilhas de freio",d(1,6,20),72400,420,"Auto Center Silva","Dianteiras"],["Troca de óleo e filtro",d(1,8,5),75600,299.9,"Auto Center Silva",""],["Revisão geral",d(1,8,5),75600,650,"Concessionária","Revisão dos 75 mil"],["Bateria",d(2,11,10),58000,560,"Baterias Já","60Ah, garantia 18 meses"],["Troca de óleo e filtro",d(0,5,3),83100,309.9,"Auto Center Silva",""],["Filtro de cabine (ar-condicionado)",d(0,5,3),83100,85,"Auto Center Silva",""],["Correia dentada",d(3,4,18),26000,980,"Mecânica do Zé","Kit completo com tensor"]];
  setSel(id);
  await put('cars',[c]);
  await put('recs',L.map(([t,dt,km,cu,lo,ob])=>{const ti=TIPOS.find(x=>x[0]===t);return {id:nid(),carId:id,tipo:t,data:dt,km,custo:cu,local:lo,obs:ob,intKm:ti[1],intM:ti[2]}}));
  note('Carro de exemplo com dados fictícios. Exclua-o quando quiser e cadastre o seu.');
}

document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  const a=b.dataset.act,c=car();
  if(a==='showpw'){const s=$('#aPass').type==='password';for(const i of ['#aPass','#aPass2'])$(i).type=s?'text':'password';b.textContent=s?'Ocultar':'Mostrar';b.setAttribute('aria-label',s?'Ocultar senha':'Mostrar senha')}
  else if(a==='logout'){
    if(queue().length&&!(await flush())){note('Há alterações feitas sem internet que ainda não foram enviadas. Conecte-se à internet antes de sair, para não perdê-las.');return}
    b.disabled=true;$('#toast').style.display='none';undoBuf=null;
    lsDel(LKEY());lsDel(QKEY());lsDel('manut-last-user');
    await sb.auth.signOut();b.disabled=false;
  }
  else if(a==='sel'){setSel(b.dataset.id);view='car';$('#q').value='';$('#ft').value='';render()}
  else if(a==='showdue'){view='due';render();scrollTo(0,0)}
  else if(a==='opencar'){setSel(b.dataset.id);view='car';$('#q').value='';$('#ft').value='';render();scrollTo(0,0)}
  else if(a==='duerec'){setSel(b.dataset.id);openRec(null,b.dataset.tipo)}
  else if(a==='duemode'){dueMode=b.dataset.v;try{localStorage.setItem('manut-due-mode',dueMode)}catch{}render()}
  else if(a==='newcar')openCar();
  else if(a==='editcar')openCar(c);
  else if(a==='newrec')openRec();
  else if(a==='again')openRec(null,b.dataset.tipo);
  else if(a==='editrec')openRec(S.recs.find(r=>r.id===b.dataset.id));
  else if(a==='close')b.closest('dialog').close();
  else if(a==='sample')sample();
  else if(a==='delrec'){
    if(!arm(b,'Confirmar?'))return;
    const r=S.recs.find(x=>x.id===b.dataset.id);toast('Serviço excluído.',{cars:[],recs:[r]});del('recs',[r.id]);
  }else if(a==='delcar'){
    if(!arm(b,'Excluir carro e histórico?'))return;
    const rs=S.recs.filter(r=>r.carId===c.id);
    S.recs=S.recs.filter(r=>r.carId!==c.id);sel=null;note('');
    toast('"'+c.nome+'" excluído.',{cars:[c],recs:rs});
    del('cars',[c.id]); // o banco apaga os serviços do carro junto
  }else if(a==='undo'&&undoBuf){
    const u=undoBuf;undoBuf=null;$('#toast').style.display='none';
    if(u.cars[0]){setSel(u.cars[0].id);await put('cars',u.cars)}
    if(u.recs.length)put('recs',u.recs);
  }else if(a==='csv'){
    const rows=filtered(),q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
    const txt=['Data;Serviço;Km;Custo;Local;Observações',...rows.map(r=>[fd(r.data),r.tipo,r.km,r.custo===''?'':String(r.custo).replace('.',','),r.local,r.obs].map(q).join(';'))].join('\n');
    try{await navigator.clipboard.writeText(txt);b.textContent='Copiado!'}catch{b.textContent='Não foi possível copiar'}
    setTimeout(()=>b.textContent='Copiar CSV',2000);
  }
});

/* ---------- Instalar como app (tela inicial) ---------- */
const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isMacSafari=!isIOS&&/Macintosh/.test(navigator.userAgent)&&/Safari\//.test(navigator.userAgent)&&!/Chrome|Chromium|CriOS|Edg|OPR|Firefox/.test(navigator.userAgent);
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const SHARE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
const IK='manut-inst-x';
let installEv=null;
const dismissed=()=>{try{return Date.now()-(+localStorage.getItem(IK)||0)<14*864e5}catch{return false}};
function showInst(force){
  if(standalone||(!force&&dismissed()))return;
  if(isIOS){$('#instTxt').innerHTML='Instale no '+(/ipad/i.test(navigator.userAgent)||navigator.platform==='MacIntel'?'iPad':'iPhone')+': toque em '+SHARE+' <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>.';hide('#instGo',true)}
  else if(isMacSafari){$('#instTxt').innerHTML='Instale no Mac: no Safari, abra o menu <b>Arquivo</b> e escolha <b>Adicionar ao Dock</b>.';hide('#instGo',true)}
  else if(installEv){$('#instTxt').textContent=matchMedia('(pointer:coarse)').matches?'Instale o app no seu aparelho para abrir direto da tela inicial.':'Instale o app no computador para abrir numa janela própria, sem o navegador.';hide('#instGo',false)}
  else if(force){$('#instTxt').innerHTML=matchMedia('(pointer:coarse)').matches?'No menu do navegador (⋮), escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.':'Use o Chrome ou o Edge: clique no ícone de instalar na barra de endereço ou, no menu (⋮), em <b>Instalar app</b>.';hide('#instGo',true)}
  else return;
  hide('#inst',false);
}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEv=e;hide('#instLink',false);showInst()});
addEventListener('appinstalled',()=>{hide('#inst',true);hide('#instLink',true)});
if(!standalone&&(isIOS||isMacSafari||matchMedia('(pointer:coarse)').matches))hide('#instLink',false);
if(isIOS||isMacSafari)setTimeout(()=>showInst(),1500);
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  const a=b.dataset.act;
  if(a==='instshow')showInst(true);
  else if(a==='instx'){try{localStorage.setItem(IK,String(Date.now()))}catch{}hide('#inst',true)}
  else if(a==='instgo'&&installEv){hide('#inst',true);installEv.prompt();try{await installEv.userChoice}catch{}installEv=null}
});

if(sb)setAuthMode('in');
}
