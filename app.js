'use strict';
/* ---------- utilidades ---------- */
const $=s=>document.querySelector(s);
function el(tag,attrs,...kids){const e=document.createElement(tag);for(const k in attrs||{}){const v=attrs[k];if(k.startsWith('on'))e[k]=v;else if(k==='class')e.className=v;else if(v===true)e.setAttribute(k,'');else if(v!==false&&v!=null)e.setAttribute(k,v)}for(const c of kids.flat())if(c!=null&&c!==false)e.append(c);return e}
function sv(tag,attrs,...kids){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const k in attrs||{})e.setAttribute(k,attrs[k]);for(const c of kids)if(c!=null)e.append(c);return e}
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const fmt=n=>(Math.round(n*100)/100).toLocaleString('es-MX');
const bare=id=>id.replace(/^(item|fluid):/,'');
const isFluid=id=>id.startsWith('fluid:');
const qty=(id,n)=>isFluid(id)?fmt(n)+' mB':fmt(n);
const clip=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;
const duration=t=>t>=72000?fmt(t/72000)+' h':t>=1200?fmt(t/1200)+' min':fmt(t/20)+' s';
const big=n=>n>=1e6?fmt(n/1e6)+' M':fmt(n);
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

/* ---------- datos del modpack ---------- */
let DB,P,result=null,packId='';
const IW=220,IH=72,RW=250;
let COL=312,MW=RW,GAP=22,tall=false; /* tall: árbol de arriba hacia abajo, para teléfonos */
const nameOf=id=>id[0]==='#'?bare(id.slice(1)):(DB.items[id]?.n||bare(id));
const expandTag=key=>DB.tags[key]||[];
const allRecipes=()=>DB.recipes;
const isHand=r=>r.type==='craft';
const nodeH=lines=>50+lines.length*19;
const recipeLines=e=>{const l=inputsOf(e).map(x=>({t:`${qty(x.id,x.n)} ${nameOf(x.id)}`,cls:''}));if(e.R.energy!==undefined)l.push({t:big(e.R.energy*e.runs)+' FE',cls:'s'});return l};
const iconCache=new Map();
function iconUrl(id){
  const key=DB.items[id]?.i;if(key)return DB.icons[key];
  if(!iconCache.has(id)){let h=0;for(const c of id)h=(h*31+c.charCodeAt(0))%360;
    const letters=nameOf(id).split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase().replace(/[<>&]/g,'');
    iconCache.set(id,'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="5" fill="hsl(${h} 45% 42%)"/><text x="16" y="21" font-family="sans-serif" font-size="13" font-weight="700" fill="#fff" text-anchor="middle">${letters}</text></svg>`))}
  return iconCache.get(id);
}
const img=(id,size=32)=>el('img',{src:iconUrl(id),alt:'',width:size,height:size,loading:'lazy'});

function newProject(){return{targets:[],choices:Object.create(null),tags:Object.create(null),raw:new Set(),stock:Object.create(null)}}
const key=()=>'arbol.'+packId;
function save(){store.set(key(),{targets:P.targets,choices:{...P.choices},raw:[...P.raw],done:[...done]})}
let done=new Set();
async function loadPack(meta){
  const d=await (await fetch('data/'+meta.file+'?v=2')).json();
  packId=meta.id;iconCache.clear();
  DB={items:d.items,icons:d.icons,tags:d.tags,machines:d.machines,name:d.name};
  DB.recipes=d.recipes.map(r=>{const m=d.machines[r.m];return{id:r.id,type:r.m,machine:m.n,mkey:r.m,station:m.st,
    in:r.in.map(([alts,amt,c])=>({alts,amt,consumed:c!==0})),out:r.out.map(([id,amt,ch])=>({id,amt,chance:ch??1})),
    notes:r.notes||[],energy:r.e,time:r.t,gen:r.gen,pen:r.p,grid:r.grid,src:r.src}});
  DB.producible=new Set(DB.recipes.flatMap(r=>r.out.map(o=>o.id)));
  P=newProject();done=new Set();
  const s=store.get(key(),null);
  if(s){P.targets=(s.targets||[]).filter(t=>DB.items[t.id]&&t.qty>0);Object.assign(P.choices,s.choices||{});P.raw=new Set(s.raw||[]);done=new Set(s.done||[])}
  $('#packName').textContent=d.name;document.title=d.name+': árbol de recetas';
}

/* ---------- pantalla de inicio ---------- */
const FILTERS=[['all','Todo'],['1','Capítulo 1'],['2','Capítulo 2'],['3','Capítulo 3'],['4','Capítulo 4'],['5','Capítulo 5'],['6','Capítulo 6'],['machine','Máquinas'],['fluid','Fluidos'],['mods','Otros mods']];
let filter='all',limit=60;
const kindText=id=>{const c=DB.items[id].c;if(id.startsWith('item:cm_machine:'))return'Máquina'+(c?', capítulo '+c:'');if(c)return(isFluid(id)?'Fluido, c':'C')+'apítulo '+c;return isFluid(id)?'Fluido':bare(id).split(':')[0]};
const inFilter=id=>filter==='all'||(filter==='machine'?id.startsWith('item:cm_machine:'):filter==='fluid'?isFluid(id):filter==='mods'?!/^(item|fluid):(kubejs|cm_machine|minecraft):/.test(id):String(DB.items[id].c)===filter);
const card=id=>el('button',{type:'button',class:'card',onclick:()=>addTarget(id)},img(id,36),el('span',{},nameOf(id),el('small',{},kindText(id))));
function renderResults(){
  const q=norm($('#search').value.trim()),box=$('#results'),active=q||filter!=='all';
  box.textContent='';$('#suggest').hidden=!!active;
  $('#filters').replaceChildren(...FILTERS.map(([v,t])=>el('button',{type:'button','aria-pressed':String(filter===v),onclick:()=>{filter=v;limit=60;renderResults()}},t)));
  if(!active)return;
  const hits=[];
  for(const id of DB.producible){if(!DB.items[id]||!inFilter(id))continue;const n=norm(nameOf(id));if(q&&!n.includes(q)&&!bare(id).includes(q))continue;hits.push([!q?0:n===q?0:n.startsWith(q)?1:2,n,id])}
  hits.sort((a,b)=>a[0]-b[0]||a[1].localeCompare(b[1],'es',{numeric:true}));
  box.append(...hits.slice(0,limit).map(h=>card(h[2])));
  if(!hits.length)box.append(el('p',{class:'mut'},'No hay nada con ese nombre. Los nombres del pack están en inglés: prueba “plate”, “circuit” o “casing”.'));
  if(hits.length>limit)box.append(el('button',{type:'button',onclick:()=>{limit+=120;renderResults()}},`Mostrar más (${hits.length-limit})`));
}
const COLORS=['white','light_gray','gray','black','brown','red','orange','yellow','lime','green','cyan','light_blue','blue','purple','magenta','pink'];
const GOALS=['item:kubejs:rainbow_materia','item:kubejs:circuit','item:kubejs:improved_circuit','item:kubejs:advanced_circuit','item:kubejs:perfect_circuit','item:cm_machine:custommachinery/manufactory','item:cm_machine:custommachinery/mixer','item:cm_machine:custommachinery/distillery','item:cm_machine:custommachinery/crystallizer','item:cm_machine:custommachinery/precision_manufactory','item:cm_machine:custommachinery/fission_reactor','item:cm_machine:custommachinery/fusion_reactor'];
function renderSuggest(){
  $('#matrix').replaceChildren(...COLORS.concat('rainbow').map(c=>`item:kubejs:${c}_materia`).filter(id=>DB.items[id]).map(id=>el('button',{type:'button',onclick:()=>addTarget(id)},img(id,44),nameOf(id).replace(' Materia',''))));
  $('#goals').replaceChildren(...GOALS.filter(id=>DB.producible.has(id)).map(card));
}
function showView(name){
  $('#home').hidden=name!=='home';$('#plan').hidden=name!=='plan';
  $('#bPlan').hidden=name==='plan'||!P.targets.length;
  if(name==='home')renderResults();
  scrollTo(0,0);
}

/* ---------- plan ---------- */
function addTarget(id,n){
  open.clear();
  const unit=isFluid(id)?1000:1,t=P.targets.find(t=>t.id===id);
  if(t)t.qty+=n||unit;else P.targets.push({id,qty:n||unit});
  $('#search').value='';filter='all';
  showView('plan');refresh();
}
function setQty(t,v){open.clear();t.qty=Math.max(1,Math.min(100000,Math.round(v)||1));refresh()}
function refresh(refit=true){
  save();
  if(!P.targets.length){result=null;showView('home');return}
  renderTargets();
  try{result=compute()}catch(e){console.error(e);result=null;$('#stats').replaceChildren(el('p',{},'No se pudo calcular: '+e.message));return}
  renderStats();renderStages();renderExplorer();renderMats();picked=null;if(!$('#diagram').hidden)draw(refit);else if(refit)view.textContent='';
}
function renderTargets(){
  $('#targets').replaceChildren(...P.targets.map((t,i)=>{const step=isFluid(t.id)?1000:1;
    return el('div',{class:'target'},img(t.id,30),el('b',{},nameOf(t.id)),
      el('span',{class:'step-n'},el('button',{type:'button','aria-label':'Menos',onclick:()=>setQty(t,t.qty-step)},'−'),
        el('input',{type:'number',min:1,value:t.qty,inputmode:'numeric','aria-label':'Cantidad de '+nameOf(t.id),onchange:e=>setQty(t,+e.target.value)}),
        el('button',{type:'button','aria-label':'Más',onclick:()=>setQty(t,t.qty+step)},'+')),
      el('button',{type:'button','aria-label':'Quitar '+nameOf(t.id),onclick:()=>{P.targets.splice(i,1);refresh()}},'×'))}),
    el('button',{type:'button',onclick:()=>showView('home')},'Agregar otra cosa'));
}
function renderStats(){
  const t=totals(result),s=(k,v)=>el('div',{},el('dt',{},k),el('dd',{},v));
  $('#stats').replaceChildren(s('Energía',big(t.energy)+' FE'),s('Operaciones',fmt(t.ops)),s('Tiempo (1 máquina c/u)',duration(t.time)),s('Recetas distintas',fmt(result.active.length)));
}
const stepKey=e=>e.R.id+'*'+e.runs;
const mainOut=e=>(e.R.out.find(o=>result.chosen.get(o.id)?.id===e.R.id)||e.R.out[0]).id;

/* ---------- etapas ---------- */
/* Quién fabrica cada entrada de una receta dentro del plan */
function planIndex(){
  const byRecipe=new Map(result.active.map(e=>[e.R.id,e]));
  const maker=(e,i)=>{const s=e.R.slots[i];if(!s.consumed)return null;const x=e.p[i];if(result.cuts.has(e.R.id+'\n'+x))return null;const m=byRecipe.get(result.chosen.get(x)?.id);return m&&m!==e?m:null};
  return{byRecipe,maker};
}
/* Las cadenas seguidas en una misma máquina (como los 16 pasos del Rainbow Materia) se juntan en una sola fila */
function buildStages(){
  const {maker}=planIndex(),list=steps(result),users=new Map();
  for(const e of list)e.R.slots.forEach((s,i)=>{const m=maker(e,i);if(m){if(!users.has(m))users.set(m,new Set());users.get(m).add(e)}});
  const next=new Map(),prevOf=new Map();
  for(const a of list){const u=users.get(a);if(!u||u.size!==1)continue;const b=[...u][0];
    if(b.R.mkey===a.R.mkey&&!prevOf.has(b)&&!P.targets.some(t=>t.id===mainOut(a))){next.set(a,b);prevOf.set(b,a)}}
  const groups=[],groupOf=new Map();
  for(const e of list){
    if(prevOf.has(e))continue;
    const chain=[e];while(next.has(chain.at(-1)))chain.push(next.get(chain.at(-1)));
    for(const part of chain.length>=4?[chain]:chain.map(x=>[x])){const g={chain:part,head:part.at(-1),level:0};groups.push(g);part.forEach(x=>groupOf.set(x,g))}
  }
  const lv=new Map(),level=g=>{
    if(lv.has(g))return lv.get(g);lv.set(g,0);
    let deps=0,uses=false;
    for(const e of g.chain)e.R.slots.forEach((s,i)=>{if(!s.consumed)return;uses=true;const m=maker(e,i),h=m&&groupOf.get(m);if(h&&h!==g)deps=Math.max(deps,level(h))});
    const v=uses?deps+1:0;lv.set(g,v);return v;
  };
  const stages=[];
  for(const g of groups){g.level=level(g);(stages[g.level]||=[]).push(g)}
  return{stages,groupOf};
}
const chip=(id,n)=>el('button',{type:'button',class:'chip',onclick:ev=>{ev.preventDefault();openItem(id)}},img(id,22),el('span',{},`${n===undefined?'':qty(id,n)+' '}${nameOf(id)}`));
/* suma las entradas iguales de toda una cadena, sin contar lo que la cadena produce para sí misma */
function groupInputs(g){
  const own=new Set(g.chain.slice(0,-1).map(mainOut)),sum=new Map();
  for(const e of g.chain)for(const x of inputsOf(e))if(!own.has(x.id))sum.set(x.id,(sum.get(x.id)||0)+x.n);
  return[...sum].map(([id,n])=>({id,n}));
}
const open=new Map();
function renderStages(){
  const pane=$('#pane-stages'),{stages}=buildStages(),t=totals(result);
  const items=[]; /* una entrada por casilla, agrupadas por etapa */
  const raws=[...t.raw].map(([id,n])=>({key:'raw '+id+'*'+n,id,n,raw:true}));
  const rows0=(stages[0]||[]).map(g=>({key:stepKey(g.head),g}));
  items.push([...raws,...rows0]);
  for(let i=1;i<stages.length;i++)items.push((stages[i]||[]).map(g=>({key:stepKey(g.head),g})));
  const all=items.flat(),doneN=l=>l.filter(x=>done.has(x.key)).length;
  const firstPending=items.findIndex(l=>l.length&&doneN(l)<l.length);
  const bar=el('progress',{max:all.length}),label=el('b',{}),cards=[];
  const paint=()=>{const n=doneN(all);bar.value=n;label.textContent=`${n} de ${all.length} tareas hechas`;cards.forEach(f=>f())};
  const mark=(list,on)=>{for(const x of list)on?done.add(x.key):done.delete(x.key);save();paint()};
  const box=(x,content)=>{const c=el('input',{type:'checkbox','aria-label':'Hecho'}),li=el('li',{},c,content);
    c.onchange=()=>mark([x],c.checked);cards.push(()=>{c.checked=done.has(x.key);li.classList.toggle('done',c.checked)});return li};
  const rawRow=x=>box(x,el('div',{class:'what'},el('div',{class:'make'},img(x.id,32),el('b',{},`Consigue ${qty(x.id,x.n)} ${nameOf(x.id)}`))));
  const recipeRow=x=>{const g=x.g,e=g.head,id=mainOut(e),out=e.R.out.find(o=>o.id===id),inp=groupInputs(g);
    const keep=[...new Set(g.chain.flatMap(c=>c.R.slots.map((s,i)=>s.consumed?null:c.p[i]).filter(Boolean)))];
    const notes=[...new Set(g.chain.flatMap(c=>c.R.notes))];
    const extra=e.R.out.filter(o=>o.id!==id).map(o=>`${qty(o.id,o.amt*o.chance*e.runs)} ${nameOf(o.id)}`);
    return box(x,el('div',{class:'what'},
      el('div',{class:'make'},img(id,32),el('b',{},`Haz ${qty(id,out.amt*out.chance*e.runs)} ${nameOf(id)}`),
        el('span',{class:'mut'},g.chain.length>1?`en ${g.chain.length} pasos seguidos`:`${fmt(e.runs)} ${e.runs===1?'vez':'veces'}`)),
      inp.length?el('div',{class:'chips-in'},el('span',{class:'mut'},'con'),inp.map(a=>chip(a.id,a.n))):el('div',{class:'mut'},'No gasta materiales'),
      extra.length?el('div',{class:'mut'},'También sale: '+extra.join(', ')):null,
      keep.length?el('div',{class:'mut'},'Ten a la mano (no se gasta): '+keep.map(nameOf).join(', ')):null,
      g.chain.length>1?el('details',{},el('summary',{},'Ver el orden de los pasos'),el('ol',{},g.chain.map(c=>el('li',{},el('b',{},nameOf(mainOut(c))),' con '+listText(inputsOf(c)))))):null,
      notes.map(n=>el('span',{class:'note'},n))))};
  const sections=items.map((list,i)=>{
    if(!list.length)return null;
    const machines=new Map();for(const x of list)if(x.g){const m=x.g.head.R.mkey;if(!machines.has(m))machines.set(m,[]);machines.get(m).push(x)}
    const rows=list.filter(x=>x.raw);
    const body=el('div',{class:'stage-body'},
      rows.length?el('ul',{},rows.map(rawRow)):null,
      [...machines.values()].map(l=>{const R=l[0].g.head.R;return el('div',{},el('h4',{},R.station&&DB.items[R.station]?img(R.station,28):null,R.machine),el('ul',{},l.map(recipeRow)))}));
    const peek=el('span',{class:'peek'},list.slice(0,8).map(x=>img(x.raw?x.id:mainOut(x.g.head),22)),list.length>8?el('span',{},`+${list.length-8}`):null);
    const count=el('span',{class:'mut'}),all_=el('input',{type:'checkbox','aria-label':`Marcar toda la etapa ${i}`});
    const d=el('details',{class:'stage'},el('summary',{},el('span',{class:'title'},i===0?'Etapa 0: junta materias primas':`Etapa ${i}`),count,peek),
      el('label',{class:'all'},all_,'Marcar toda la etapa'),body);
    d.open=open.has(i)?open.get(i):i===(firstPending<0?0:firstPending);
    d.addEventListener('toggle',()=>open.set(i,d.open));
    all_.onchange=()=>mark(list,all_.checked);
    cards.push(()=>{const n=doneN(list);count.textContent=n===list.length?'Lista':`${n} de ${list.length}`;all_.checked=n===list.length;d.classList.toggle('complete',n===list.length)});
    return d;
  });
  const setAll=v=>{sections.forEach(d=>d&&(d.open=v))};
  pane.replaceChildren(el('div',{class:'progress'},label,el('span',{},
      el('button',{type:'button',onclick:()=>setAll(true)},'Abrir todo'),el('button',{type:'button',onclick:()=>setAll(false)},'Cerrar todo'),
      el('button',{type:'button',onclick:()=>{done.clear();save();paint()}},'Desmarcar'))),
    bar,el('p',{class:'hint'},'Haz las etapas en orden: cada una solo usa cosas de las anteriores.'),...sections.filter(Boolean));
  paint();
}

/* ---------- explorador: una meta y sus ingredientes, rama por rama ---------- */
let trail=[];
const openBranches=new Set();
function renderExplorer(){
  const box=$('#explorer'),{byRecipe,maker}=planIndex();
  const entryFor=id=>byRecipe.get(result.chosen.get(id)?.id);
  trail=trail.filter(id=>entryFor(id));
  if(!trail.length||!P.targets.some(t=>t.id===trail[0]))trail=[P.targets[0].id];
  const id=trail.at(-1),e=entryFor(id);
  const go=next=>{trail=next;renderExplorer();$('#explorer').scrollIntoView({block:'nearest'})};
  const inner=(entry,path)=>el('ul',{class:'branch'},entry.R.slots.map((s,i)=>{
    const x=entry.p[i],m=maker(entry,i),n=s.amt*(s.consumed?entry.runs:1),key=path+'>'+x+i;
    const holder=el('div'),can=!!m;
    const btn=can?el('button',{type:'button',class:'expand','aria-expanded':'false'},'Ver cómo se hace'):null;
    const show=on=>{holder.replaceChildren(...(on?[recipeHead(m),inner(m,key)]:[]));btn.setAttribute('aria-expanded',String(on));btn.textContent=on?'Ocultar':'Ver cómo se hace'};
    if(btn){btn.onclick=()=>{const on=!openBranches.has(key);on?openBranches.add(key):openBranches.delete(key);show(on)};if(openBranches.has(key))show(true)}
    return el('li',{},el('div',{class:'ing'},
      el('button',{type:'button',class:'name',onclick:()=>openItem(x)},img(x,36),el('span',{},el('b',{},`${qty(x,n)} ${nameOf(x)}`),
        el('small',{},!s.consumed?'No se gasta, solo tenlo':can?(m.R.machine):'Consíguelo'))),
      btn,can?el('button',{type:'button',onclick:()=>go([...trail,x])},'Centrar'):null),holder);
  }));
  const recipeHead=entry=>el('p',{class:'via'},entry.R.station&&DB.items[entry.R.station]?img(entry.R.station,24):null,
    el('span',{},`En ${entry.R.machine}, ${fmt(entry.runs)} ${entry.runs===1?'vez':'veces'}`),entry.R.notes.map(n=>el('span',{class:'note'},n)));
  const goals=P.targets.length>1?el('div',{class:'chips'},P.targets.map(t=>el('button',{type:'button','aria-pressed':String(trail[0]===t.id),onclick:()=>go([t.id])},nameOf(t.id)))):null;
  const crumbs=trail.length>1?el('nav',{class:'crumbs','aria-label':'Ruta'},el('button',{type:'button',onclick:()=>go(trail.slice(0,-1))},'Atrás'),
    trail.map((x,i)=>i===trail.length-1?el('b',{},nameOf(x)):el('button',{type:'button',class:'link',onclick:()=>go(trail.slice(0,i+1))},nameOf(x)))):null;
  const made=e?e.R.out.filter(o=>o.id===id).reduce((a,o)=>a+o.amt*o.chance*e.runs,0):0;
  const head=el('div',{class:'focus'},img(id,48),el('div',{},el('h3',{},e?`${qty(id,made)} ${nameOf(id)}`:nameOf(id)),e?recipeHead(e):el('p',{class:'mut'},'No necesitas fabricarlo.')),
    el('button',{type:'button',onclick:()=>openItem(id)},'Cambiar receta'));
  box.replaceChildren(...[goals,crumbs,head,e&&e.R.slots.length?el('h4',{},'Necesitas'):null,e?inner(e,id):null].filter(Boolean));
}

const row=(id,value,extra)=>el('li',{},img(id,28),el('span',{class:'nm'},nameOf(id)),el('b',{},value),extra);
function renderMats(){
  const t=totals(result),pane=$('#pane-mats');
  const section=(title,rows,empty)=>el('div',{},el('h3',{},title),rows.length?el('ul',{class:'rows'},rows):el('p',{class:'mut'},empty));
  const raw=[...t.raw].map(([id,n])=>row(id,qty(id,n),P.raw.has(id)?el('button',{type:'button',onclick:()=>{P.raw.delete(id);refresh(false)}},'Fabricarlo'):null));
  const free=result.active.filter(e=>!inputsOf(e).length).map(e=>{const id=mainOut(e),o=e.R.out.find(o=>o.id===id);return el('li',{},img(id,28),el('span',{class:'nm'},nameOf(id),el('div',{class:'mut'},e.R.machine)),el('b',{},qty(id,o.amt*o.chance*e.runs)))});
  const machines=new Map();for(const e of result.active){const m=machines.get(e.R.mkey)||{r:e.R,n:0};m.n+=e.runs;machines.set(e.R.mkey,m)}
  const mrows=[...machines.values()].sort((a,b)=>b.n-a.n).map(m=>el('li',{},m.r.station&&DB.items[m.r.station]?img(m.r.station,28):null,el('span',{class:'nm'},m.r.machine),el('b',{},fmt(m.n)+(m.n===1?' uso':' usos'))));
  const catalysts=new Set();for(const e of result.active)e.R.slots.forEach((s,i)=>{if(!s.consumed)catalysts.add(e.p[i])});
  const structures=[...new Set(result.active.flatMap(e=>e.R.notes.filter(n=>n.startsWith('Estructura')).map(n=>`${e.R.machine}: ${n.replace('Estructura: ','')}`)))];
  const fuels=t.energy?DB.recipes.filter(r=>r.mkey==='cm:materia_burner'&&r.gen).map(r=>({id:r.in[0].alts[0],per:r.gen,n:Math.ceil(t.energy/r.gen)})).sort((a,b)=>b.per-a.per).slice(0,5):[];
  const blocks=[
    section('Materiales que debes conseguir',raw,'Nada: todo sale de tus propias máquinas.'),
    section('Sale sin gastar materiales',free,'Nada en este plan.'),
    section('Máquinas',mrows,''),
    section('Ten a la mano (no se gasta)',[...catalysts].map(id=>row(id,'')),'Nada.'),
    section('Sobrantes',[...t.surplus].map(([id,n])=>row(id,qty(id,n))),'Sin sobrantes.'),
    section(`Para generar ${big(t.energy)} FE en el Materia Burner`,fuels.map(f=>row(f.id,`${big(f.n)} (${big(f.per)} FE c/u)`)),'Este plan no gasta energía.')];
  if(structures.length)blocks.push(el('div',{},el('h3',{},'Estructuras que piden las máquinas'),el('ul',{class:'rows'},structures.map(s=>el('li',{},el('span',{class:'nm'},s))))));
  if(P.targets.length>1){
    const solo=individual(),sum=solo.reduce((a,x)=>a+x.tot.energy,0);
    blocks.push(el('div',{},el('h3',{},'Costo de cada meta por separado'),el('ul',{class:'rows'},solo.map(x=>row(x.t.id,`${big(x.tot.energy)} FE, ${fmt(x.tot.ops)} op.`))),
      el('p',{},sum>t.energy?`Al juntarlas ahorras ${big(sum-t.energy)} FE.`:'Juntarlas no cambia la energía total.')));
  }
  if(result.warn.length)blocks.push(el('div',{},el('h3',{},'Avisos'),result.warn.map(w=>el('p',{class:'note'},w))));
  if(result.active.some(e=>e.R.out.some(o=>o.chance<1)))blocks.push(el('p',{class:'note'},'Hay salidas con probabilidad: las cantidades son un promedio, junta un poco de más.'));
  pane.replaceChildren(el('div',{class:'cols'},blocks));
}

/* ---------- árbol ---------- */
const svg=$('#svg'),view=$('#view');
let V={x:20,y:20,k:1},bounds=null,goalPoint=null,needView=false;
const applyView=()=>view.setAttribute('transform',`translate(${V.x},${V.y}) scale(${V.k})`);
const T=(x,y,t,cls,anchor)=>sv('text',{x,y,class:cls||'','text-anchor':anchor||'start'},t);
const pic=(x,y,s,id)=>sv('image',{x,y,width:s,height:s,href:iconUrl(id),style:'image-rendering:pixelated'});
function draw(refit){
  view.textContent='';
  tall=svg.parentNode.clientWidth?svg.parentNode.clientWidth<640:innerWidth<700;
  const G=buildGraph(result);
  /* vertical: se distribuye con ancho y alto intercambiados y luego se gira, con la meta arriba */
  const flip=n=>{[n.w,n.h]=[n.h,n.w]};
  if(tall){G.nodes.forEach(flip);MW=Math.max(...G.nodes.map(n=>n.w));COL=MW+56;GAP=14}else{MW=RW;COL=312;GAP=22}
  layout(G);
  if(tall){
    const all=[...G.nodes,...G.edges.flatMap(e=>e.pts)],end=Math.max(...G.nodes.map(n=>n.x+n.w));
    for(const n of all){if(n.kind==='dummy'){n.w=COL-56;n.h=12}else flip(n);const main=n.x,cross=n.y;n.x=cross;n.y=end-main-(n.kind==='dummy'?n.h:n.h)}
  }
  view.append(sv('defs',{},sv('marker',{id:'arrow',viewBox:'0 0 8 8',refX:8,refY:4,markerWidth:7,markerHeight:7,orient:'auto'},sv('path',{d:'M0 0L8 4L0 8z'}))));
  /* materias primas: cosas sin ingredientes que alimentan muchas recetas */
  const fanOut=new Map();
  for(const n of G.nodes)if(n.kind!=='recipe'){const raw=n.inn.every(e=>!e.a.inn.length);if(raw&&n.out.length>=3)fanOut.set(n,true)}
  links=[];nodeEls=new Map();
  for(const e of G.edges){
    const pts=tall?[[e.a.x+e.a.w/2,e.a.y],...e.pts.flatMap(d=>[[d.x+d.w/2,d.y+d.h],[d.x+d.w/2,d.y]]),[e.b.x+e.b.w/2,e.b.y+e.b.h]]
      :[[e.a.x+e.a.w,e.a.y+e.a.h/2],...e.pts.flatMap(d=>[[d.x,d.y+d.h/2],[d.x+d.w,d.y+d.h/2]]),[e.b.x,e.b.y+e.b.h/2]];
    let d=`M${pts[0]}`;for(let i=1;i<pts.length;i++){const [x0,y0]=pts[i-1],[x,y]=pts[i],m=(x0+x)/2,my=(y0+y)/2;d+=tall?`C${x0},${my} ${x},${my} ${x},${y}`:`C${m},${y0} ${m},${y} ${x},${y}`}
    const path=sv('path',{class:'edge'+(fanOut.has(e.a)?' common':''),d,'marker-end':'url(#arrow)'});links.push({a:e.a.key,b:e.b.key,path});view.append(path);
  }
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;goalPoint=null;
  for(const n of G.nodes){
    x0=Math.min(x0,n.x);y0=Math.min(y0,n.y);x1=Math.max(x1,n.x+n.w);y1=Math.max(y1,n.y+n.h);
    const s=n.s,goal=n.kind!=='recipe'&&s?.target,isRaw=n.kind!=='recipe'&&s&&(s.raw>0||s.external>0);
    const g=sv('g',{class:`node ${n.kind==='recipe'?'recipe':''} ${goal?'goal':''} ${isRaw?'raw':''}`,transform:`translate(${n.x},${n.y})`,tabindex:0,role:'button'});
    g.append(sv('rect',{width:n.w,height:n.h,rx:10}));
    if(n.kind==='recipe'){
      const R=n.e.R;
      if(R.station&&DB.items[R.station])g.append(pic(10,10,28,R.station));
      const x=R.station&&DB.items[R.station]?46:12;
      g.append(sv('title',{},`${R.machine}: ${listText(inputsOf(n.e))||'sin materiales'}`),T(x,21,clip(R.machine,24),'t'),T(x,39,`${fmt(n.e.runs)} ${n.e.runs===1?'vez':'veces'}`,'s'));
      n.lines.forEach((l,i)=>g.append(T(12,60+i*19,clip(l.t,32),l.cls)));
      g.dataset.id=mainOut(n.e);
    }else{
      const total=isRaw?s.raw+s.external:s?Math.max(s.made,s.used+s.target,s.target):0;
      g.append(sv('title',{},nameOf(n.id)),pic(12,18,36,n.id),T(58,24,clip(nameOf(n.id),20),'t'),T(58,44,qty(n.id,total)),T(58,62,goal?'Tu meta':isRaw?'Consíguelo':'Se fabrica','s'));
      g.dataset.id=n.id;
      if(goal&&!goalPoint)goalPoint=tall?{x:n.x+n.w/2,y:n.y}:{x:n.x+n.w,y:n.y+n.h/2};
    }
    const tap=()=>pick(n.key,g.dataset.id);
    g.addEventListener('click',()=>{if(travel<8)tap()});g.addEventListener('keydown',e=>{if(e.key==='Enter'){tap()}});
    nodeEls.set(n.key,g);view.append(g);
  }
  bounds={x0,y0,w:x1-x0,h:y1-y0};
  if(refit)needView=true;
  if(edgeChoice===null)$('#chkEdges').checked=G.nodes.length>25;
  paintPick();placeView();
}
/* tocar un cuadro deja visible solo lo que lleva a él y lo que sale de él */
let links=[],nodeEls=new Map(),picked=null,edgeChoice=null;
function pick(key,id){picked=picked?.key===key?null:{key,id};paintPick()}
function paintPick(){
  const chain=new Set();
  if(picked&&nodeEls.has(picked.key)){
    for(const [from,to] of [['b','a'],['a','b']]){const next=new Map();for(const l of links){if(!next.has(l[from]))next.set(l[from],[]);next.get(l[from]).push(l[to])}
      const seen=new Set([picked.key]),todo=[picked.key];while(todo.length)for(const k of next.get(todo.pop())||[])if(!seen.has(k)){seen.add(k);todo.push(k);chain.add(k)}}
    chain.add(picked.key);
  }else picked=null;
  view.classList.toggle('picking',!!picked);view.classList.toggle('no-common',$('#chkEdges').checked);
  for(const [k,g] of nodeEls){g.classList.toggle('lit',chain.has(k));g.classList.toggle('picked',picked?.key===k)}
  for(const l of links)l.path.classList.toggle('lit',chain.has(l.a)&&chain.has(l.b));
  $('#picked').hidden=!picked;if(picked)$('#pickedName').textContent=nameOf(picked.id);
}
$('#chkEdges').onchange=e=>{edgeChoice=e.target.checked;paintPick()};
$('#bClear').onclick=()=>{picked=null;paintPick()};
$('#bDetail').onclick=()=>openItem(picked.id);
$('#bDiagram').onclick=()=>{
  const d=$('#diagram'),on=d.hidden;d.hidden=!on;$('#bDiagram').textContent=on?'Cerrar diagrama completo':'Ver diagrama completo';$('#bDiagram').setAttribute('aria-expanded',String(on));
  if(on){picked=null;draw(true);d.scrollIntoView({block:'start'})}
};
/* Vista inicial: todo completo si se lee bien; si no, tamaño real empezando por la meta */
function placeView(){
  const r=svg.getBoundingClientRect();if(!needView||!r.width)return applyView();
  needView=false;
  const k=Math.min((r.width-32)/bounds.w,(r.height-80)/bounds.h);
  if(k>=.72)fit();else goEnd();
}
function goEnd(){const r=svg.getBoundingClientRect(),g=goalPoint||{x:bounds.x0+bounds.w,y:bounds.y0};const k=tall?.9:1;V=tall?{k,x:r.width/2-g.x*k,y:16-g.y*k}:{k,x:r.width-24-g.x*k,y:r.height/2-g.y*k};applyView()}
function fit(){const r=svg.getBoundingClientRect(),k=Math.min(1.25,(r.width-32)/bounds.w,(r.height-80)/bounds.h);V={k,x:(r.width-bounds.w*k)/2-bounds.x0*k,y:(r.height-48-bounds.h*k)/2-bounds.y0*k};applyView()}
function zoomAt(f,cx,cy){const k=Math.min(3,Math.max(.08,V.k*f));V.x=cx-(cx-V.x)*k/V.k;V.y=cy-(cy-V.y)*k/V.k;V.k=k;applyView()}
const ptr=new Map();let travel=0;
svg.addEventListener('pointerdown',e=>{if(!ptr.size)travel=0;ptr.set(e.pointerId,[e.clientX,e.clientY])});
addEventListener('pointermove',e=>{
  const p=ptr.get(e.pointerId);if(!p)return;const q=[e.clientX,e.clientY];
  if(ptr.size===1){V.x+=q[0]-p[0];V.y+=q[1]-p[1];travel+=Math.abs(q[0]-p[0])+Math.abs(q[1]-p[1]);applyView()}
  else{const o=[...ptr].find(([i])=>i!==e.pointerId)[1],a=Math.hypot(p[0]-o[0],p[1]-o[1]),b=Math.hypot(q[0]-o[0],q[1]-o[1]),r=svg.getBoundingClientRect();travel+=50;if(a>0)zoomAt(b/a,(q[0]+o[0])/2-r.left,(q[1]+o[1])/2-r.top)}
  ptr.set(e.pointerId,q);
});
for(const n of ['pointerup','pointercancel'])addEventListener(n,e=>ptr.delete(e.pointerId));
svg.addEventListener('wheel',e=>{e.preventDefault();const r=svg.getBoundingClientRect();zoomAt(Math.exp(-e.deltaY*.0015),e.clientX-r.left,e.clientY-r.top)},{passive:false});
for(const b of document.querySelectorAll('[data-z]'))b.onclick=()=>{const r=svg.getBoundingClientRect();zoomAt(+b.dataset.z,r.width/2,r.height/2)};
$('#bFit').onclick=fit;$('#bEnd').onclick=goEnd;

/* ---------- detalle de un objeto ---------- */
function craftGrid(r){
  if(!r.grid)return null;
  const w=Math.max(...r.grid.map(x=>x.length));
  return el('div',{class:'craft',style:`grid-template-columns:repeat(${w},40px)`},r.grid.flatMap(row=>Array.from({length:w},(_,i)=>{const a=row[i];if(!a)return el('span');
    const id=a[0]==='#'?expandTag(a.slice(1))[0]:a;return el('span',{title:nameOf(id)},img(id,30))})));
}
function openItem(id){
  const dlg=$('#sheet'),current=result?.chosen.get(id)?.id;
  const options=DB.recipes.filter(r=>r.out.some(o=>o.id===id)&&!r.in.some(s=>s.alts.includes(id)));
  options.sort((a,b)=>(b.id===current)-(a.id===current));
  const close=()=>dlg.close();
  const names=s=>{const a=s.alts.flatMap(x=>x[0]==='#'?expandTag(x.slice(1)):[x]);return nameOf(a[0])+(a.length>1?` (o ${a.length-1} parecidos)`:'')};
  const opt=r=>el('div',{class:'recipe-opt'+(r.id===current?' on':'')},
    el('b',{},r.machine),r.id===current?el('span',{class:'mut'},'  (la que usa tu plan)'):null,
    el('div',{},r.in.length?r.in.map(s=>`${qty(s.alts[0],s.amt)} ${names(s)}${s.consumed?'':' (no se gasta)'}`).join(' + '):'Sin materiales'),
    el('div',{class:'mut'},'Sale: '+r.out.map(o=>`${qty(o.id,o.amt)} ${nameOf(o.id)}${o.chance<1?` (${fmt(o.chance*100)}%)`:''}`).join(' + ')+(r.energy?`. ${fmt(r.energy)} FE`:'')+(r.time?`, ${duration(r.time)}`:'')),
    craftGrid(r),r.notes.map(n=>el('span',{class:'note'},n)),
    r.id===current?null:el('button',{type:'button',onclick:()=>{P.choices[id]=r.id;P.raw.delete(id);close();refresh(false)}},'Usar esta receta'));
  const have=P.raw.has(id),target=P.targets.some(t=>t.id===id);
  let shown=8;const list=el('div');
  const paint=()=>{list.replaceChildren(...options.slice(0,shown).map(opt));if(options.length>shown)list.append(el('button',{type:'button',onclick:()=>{shown+=40;paint()}},`Ver las ${options.length-shown} recetas restantes`))};
  paint();
  dlg.replaceChildren(el('div',{class:'head'},img(id,44),el('h2',{id:'sheetTitle'},nameOf(id)),el('button',{type:'button',onclick:close},'Cerrar')),
    el('p',{class:'mut'},bare(id)),
    target?null:el('button',{type:'button',onclick:()=>{have?P.raw.delete(id):P.raw.add(id);close();refresh(false)}},have?'Quitar “ya lo tengo”':'Ya lo tengo, no lo desgloses'),
    el('h3',{},options.length?'Formas de conseguirlo':'No tiene receta: se consigue en el mundo'),list);
  dlg.showModal();dlg.scrollTop=0;
}
$('#sheet').addEventListener('click',e=>{if(e.target===$('#sheet'))$('#sheet').close()});

/* ---------- navegación ---------- */
function setTab(name){
  for(const b of document.querySelectorAll('[data-tab]')){const on=b.dataset.tab===name;b.setAttribute('aria-selected',String(on));$('#pane-'+b.dataset.tab).hidden=!on}
  if(name==='explore'&&result&&!$('#diagram').hidden)placeView();
}
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>setTab(b.dataset.tab);
$('#bHome').onclick=()=>showView('home');
$('#bPlan').onclick=()=>{showView('plan');if(result&&!$('#diagram').hidden)placeView()};
let timer;$('#search').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{limit=60;renderResults()},120)};
const dark=()=>{const t=document.documentElement.dataset.theme;return t?t==='dark':matchMedia('(prefers-color-scheme:dark)').matches};
const paintTheme=()=>{$('#bTheme').textContent=dark()?'Modo claro':'Modo oscuro'};
$('#bTheme').onclick=()=>{const t=dark()?'light':'dark';document.documentElement.dataset.theme=t;store.set('arbol.tema',t);paintTheme()};

(async()=>{
  const theme=store.get('arbol.tema',null);if(theme)document.documentElement.dataset.theme=theme;paintTheme();
  try{
    const packs=await (await fetch('data/packs.json?v=2')).json(),sel=$('#packSel');
    const start=async p=>{await loadPack(p);renderSuggest();setTab('stages');if(P.targets.length){showView('plan');refresh()}else showView('home')};
    sel.replaceChildren(...packs.map(p=>el('option',{value:p.id},p.name)));sel.hidden=packs.length<2;sel.onchange=()=>start(packs.find(p=>p.id===sel.value));
    await start(packs[0]);$('#loading').hidden=true;
  }catch(e){console.error(e);$('#home').hidden=true;$('#loading').textContent='No se pudieron cargar las recetas. Si abriste el archivo directamente, sírvelo con un servidor local (mira el README).'}
})();
