'use strict';
/* Motor de cálculo. Depende de globales definidos en app.js: DB, P, nameOf, expandTag, isFluid, bare, qty, fmt, recipeLines, nodeH, IW, IH, RW, COL, GAP */
const MPEN=0.2,INVPEN=1000,EPS=1e-9;
class Heap{constructor(){this.a=[]}push(c,v){const a=this.a;a.push([c,v]);let i=a.length-1;while(i){const p=(i-1)>>1;if(a[p][0]<=a[i][0])break;[a[p],a[i]]=[a[i],a[p]];i=p}}pop(){const a=this.a,top=a[0],last=a.pop();if(a.length){a[0]=last;let i=0;for(;;){let l=2*i+1,m=i;if(l<a.length&&a[l][0]<a[m][0])m=l;if(l+1<a.length&&a[l+1][0]<a[m][0])m=l+1;if(m===i)break;[a[m],a[i]]=[a[i],a[m]];i=m}}return top}get size(){return this.a.length}}
function netFixed(r,id){let n=0;for(const o of r.out)if(o.id===id)n+=o.amt*o.chance;for(const s of r.slots)if(s.consumed&&s.opts.length===1&&s.opts[0]===id)n-=s.amt;return n}
/* Compila las recetas: expande etiquetas, índice de productores y pares inversos */
function model(){
  const byId=new Map(),prod=new Map(),ids=new Set(),pairs=new Set();
  for(const r of allRecipes()){
    const slots=r.in.map(s=>{const opts=[...new Set(s.alts.flatMap(a=>a[0]==='#'?expandTag(a.slice(1)):[a]))];return{amt:s.amt,consumed:s.consumed,sig:s.alts.join('|'),opts:opts.length?opts:[s.alts[0]]}});
    const R={...r,slots};byId.set(R.id,R);
    for(const s of slots)for(const x of s.opts)ids.add(x);
    for(const o of R.out){ids.add(o.id);if(netFixed(R,o.id)>0){if(!prod.has(o.id))prod.set(o.id,[]);if(!prod.get(o.id).includes(R))prod.get(o.id).push(R)}}
    const c=slots.filter(s=>s.consumed);
    if(c.length===1)for(const x of c[0].opts.slice(0,60))for(const o of R.out)pairs.add(x+'>'+o.id);
  }
  for(const R of byId.values()){const c=R.slots.filter(s=>s.consumed);R.inverse=c.length===1&&c[0].opts.slice(0,60).some(x=>R.out.some(o=>pairs.has(o.id+'>'+x)))}
  return{byId,prod,ids};
}
const unit=id=>isFluid(id)?0.001:1;
function isSeed(id){
  if(/(_ore$|[:_\/]log$|:raw_[a-z_]+$)/.test(bare(id))&&!/_block$/.test(id))return true;
  return /:(water|agua)$/.test(id);
}
const pref=x=>/(ingot|lingote|dust|polvo|gem)/.test(x)?1:0;
/* Costo estilo Dijkstra: una receta se puntúa solo cuando todas sus entradas ya son definitivas */
function costs(M){
  const cost=new Map(),def=new Map(),heap=new Heap(),uses=new Map(),st=new Map();
  for(const R of M.byId.values()){
    const s={left:0,got:[]};st.set(R.id,s);
    R.slots.forEach((sl,i)=>{if(!sl.consumed)return;s.left++;for(const x of sl.opts){if(!uses.has(x))uses.set(x,[]);uses.get(x).push([R,i])}});
  }
  const score=R=>{
    const s=st.get(R.id);let sum=MPEN+(R.pen||0)+(R.inverse?INVPEN:0);
    R.slots.forEach((sl,i)=>{if(sl.consumed)sum+=sl.amt*s.got[i]});
    for(const o of R.out){const n=netFixed(R,o.id);if(n>0&&!cost.has(o.id))heap.push(sum/n,[o.id,R])}
  };
  for(const id of M.ids)if(P.raw.has(id)||!M.prod.has(id)||isSeed(id))heap.push(unit(id),[id,null]);
  const stuck=[...M.ids].sort((a,b)=>pref(b)-pref(a));let sp=0;
  const settle=(c,id,R)=>{
    if(cost.has(id))return;
    cost.set(id,c);if(R)def.set(id,R.id);
    for(const [Q,i] of uses.get(id)||[]){const s=st.get(Q.id);if(s.got[i]!==undefined)continue;s.got[i]=c;if(--s.left===0)score(Q)}
  };
  /* primero todas las materias primas, para que las recetas que las usan compitan entre sí */
  const seeds=heap.a.filter(x=>!x[1][1]);heap.a=[];
  for(const R of M.byId.values())if(!st.get(R.id).left)score(R);
  for(const [c,[id]] of seeds)settle(c,id,null);
  for(;;){
    while(heap.size){const [c,[id,R]]=heap.pop();settle(c,id,R)}
    while(sp<stuck.length&&cost.has(stuck[sp]))sp++;
    if(sp>=stuck.length)break;
    /* atorado en un ciclo: recorrer hasta encontrarlo y tomar uno como materia prima */
    let x=stuck[sp];const path=[],at=new Map();
    while(!at.has(x)){
      at.set(x,path.length);path.push(x);let next=null;
      for(const R of M.prod.get(x)||[]){const i=R.slots.findIndex((sl,i)=>sl.consumed&&st.get(R.id).got[i]===undefined);if(i>=0){next=R.slots[i].opts.find(y=>!cost.has(y));if(next)break}}
      if(!next)break;x=next;
    }
    const cyc=at.has(x)?path.slice(at.get(x)):[x],pick=cyc.find(pref)||cyc[0];
    heap.push(unit(pick)*5,[pick,null]);
  }
  return{cost,def};
}
function chooser(M,C,alt){
  return id=>{
    if(P.raw.has(id))return null;
    const u=P.choices[id];
    if(u==='__raw')return null;
    if(u&&M.byId.has(u)&&M.byId.get(u).out.some(o=>o.id===id))return M.byId.get(u);
    const a=alt.get(id)||C.def.get(id);
    return a?M.byId.get(a):null;
  };
}
function netOf(R,p,id,cuts){
  let n=0;for(const o of R.out)if(o.id===id)n+=o.amt*o.chance;
  R.slots.forEach((s,i)=>{if(s.consumed&&p[i]===id&&!cuts.has(R.id+'\n'+id))n-=s.amt});
  return n;
}
/* Selecciona el subgrafo desde las metas, rompiendo ciclos */
function select(M,C,alt0){
  const alt=new Map(alt0),tried=new Map(),RESTART={};let attempts=0;
  for(;;){
    const choose=chooser(M,C,alt),state=new Map(),stack=[],order=[],chosen=new Map(),picks=new Map(),cuts=new Set();
    const pick=sl=>{
      const u=P.tags[sl.sig];if(u&&sl.opts.includes(u))return u;
      if(sl.opts.length===1)return sl.opts[0];
      const free=sl.opts.filter(x=>state.get(x)!==1),pool=free.length?free:sl.opts;
      const seen=pool.find(x=>state.has(x)||P.targets.some(t=>t.id===x)||P.stock[x]);if(seen)return seen;
      let best=pool[0],bc=Infinity;for(const x of pool){const c=(C.cost.get(x)??1e12)/unit(x)+(/^item:minecraft:|^fluid:minecraft:/.test(x)?0:1e-6);if(c<bc){bc=c;best=x}}return best;
    };
    const breakLoop=x=>{
      if(attempts>=200)return false;
      for(let k=stack.length-1;k>=stack.indexOf(x);k--){
        const y=stack[k];if(P.choices[y])continue;
        if(!tried.has(y))tried.set(y,new Set());const t=tried.get(y),cur=chosen.get(y);if(cur)t.add(cur.id);
        const above=new Set(stack.slice(0,k+1));
        const next=(M.prod.get(y)||[]).filter(R=>!t.has(R.id)&&R.slots.every(s=>!s.consumed||s.opts.some(o=>!above.has(o))))
          .map(R=>[R,R.slots.reduce((a,s)=>a+(s.consumed?s.amt*Math.min(...s.opts.map(o=>C.cost.get(o)??1e12)):0),(R.inverse?INVPEN:0)+MPEN+(R.pen||0))/netFixed(R,y)]).sort((a,b)=>a[1]-b[1])[0];
        if(next){t.add(next[0].id);alt.set(y,next[0].id);attempts++;return true}
      }
      return false;
    };
    const visit=id=>{
      if(state.has(id))return;
      state.set(id,1);stack.push(id);
      const R=stack.length<600?choose(id):null;
      if(R){
        chosen.set(id,R);
        if(!picks.has(R.id))picks.set(R.id,R.slots.map(s=>s.consumed?pick(s):(s.opts.includes(P.tags[s.sig])?P.tags[s.sig]:s.opts[0])));
        const p=picks.get(R.id);
        for(let i=0;i<p.length;i++){
          if(!R.slots[i].consumed)continue;
          const x=p[i];
          if(x===id&&netOf(R,p,id,cuts)>0)continue;
          if(state.get(x)===1){if(breakLoop(x))throw RESTART;cuts.add(R.id+'\n'+x)}
          else visit(x);
        }
      }
      stack.pop();state.set(id,2);order.push(id);
    };
    try{for(const t of P.targets)visit(t.id);return{alt,state,order,chosen,picks,cuts}}
    catch(e){if(e!==RESTART)throw e}
  }
}
function solve(M,S){
  const recs=new Map(),warn=[];
  const rorder=[...S.order].reverse(),pos=new Map(rorder.map((x,i)=>[x,i]));
  for(const [id,R] of S.chosen){
    if(!recs.has(R.id)){
      const p=S.picks.get(R.id),items=new Set(R.out.map(o=>o.id));R.slots.forEach((s,i)=>{if(s.consumed)items.add(p[i])});
      recs.set(R.id,{R,p,runs:0,pos:Infinity,net:new Map([...items].map(x=>[x,netOf(R,p,x,S.cuts)]))});
    }
    const e=recs.get(R.id);e.pos=Math.min(e.pos,pos.get(id));
    if(!(e.net.get(id)>0)){S.chosen.delete(id);warn.push(`La receta elegida no produce ${nameOf(id)} en neto; se toma como materia prima.`)}
  }
  const bal=new Map(),add=(x,v)=>bal.set(x,(bal.get(x)||0)+v);
  const all=new Set(S.state.keys());for(const e of recs.values())for(const x of e.net.keys())all.add(x);
  for(const x of all)add(x,P.stock[x]||0);
  for(const t of P.targets)add(t.id,-t.qty);
  const run=(e,n)=>{e.runs+=n;for(const [x,v] of e.net)add(x,n*v)};
  const up=()=>{for(let pass=0;pass<60;pass++){let ch=false;for(const x of rorder){const R=S.chosen.get(x);if(!R)continue;const b=bal.get(x)||0;if(b<-1e-6){const e=recs.get(R.id);run(e,Math.ceil(-b/e.net.get(x)-EPS));ch=true}}if(!ch)return true}return false};
  if(!up())warn.push('Hay un ciclo que consume más de lo que produce; revisa las recetas elegidas.');
  const list=[...recs.values()].sort((a,b)=>a.pos-b.pos);
  for(let pass=0;pass<60;pass++){
    let ch=false;
    for(const e of list){
      if(!e.runs)continue;let k=e.runs,any=false;
      for(const [x,v] of e.net){if(v>0&&S.chosen.has(x)){any=true;k=Math.min(k,Math.floor((bal.get(x)||0)/v+1e-7))}}
      if(any&&k>0){run(e,-k);ch=true}
    }
    if(!ch)break;
  }
  up();
  /* estadísticas */
  const stats=new Map(),st=x=>{if(!stats.has(x))stats.set(x,{id:x,made:0,used:0,target:0,raw:0,surplus:0,external:0,covered:false,fromStock:0});return stats.get(x)};
  const active=list.filter(e=>e.runs>0),ext=new Map();
  for(const e of active){
    for(const o of e.R.out)st(o.id).made+=o.amt*o.chance*e.runs;
    e.R.slots.forEach((s,i)=>{if(!s.consumed)return;const x=e.p[i];if(S.cuts.has(e.R.id+'\n'+x)){ext.set(x,(ext.get(x)||0)+s.amt*e.runs);st(x)}else st(x).used+=s.amt*e.runs});
  }
  for(const t of P.targets)st(t.id).target+=t.qty;
  for(const s of stats.values()){
    const b=bal.get(s.id)??0;
    if(!S.chosen.has(s.id))s.raw=Math.max(0,-b);
    s.surplus=Math.max(0,Math.min(b,s.made));
    s.fromStock=Math.min(P.stock[s.id]||0,s.used+s.target);
    const R=S.chosen.get(s.id);
    s.covered=!!R&&!recs.get(R.id).runs&&s.made>0;
  }
  for(const [x,v] of ext){st(x).external=v;warn.push(`Ciclo sin salida en ${nameOf(x)}: se cuentan ${qty(x,v)} como entrada externa.`)}
  return{active,stats,chosen:S.chosen,cuts:S.cuts,ext,warn,alt:S.alt,needed:new Set(S.state.keys())};
}
function scoreOf(r){
  let raw=0,sur=0;for(const s of r.stats.values()){raw+=(s.raw+s.external)*unit(s.id);if(!s.target)sur+=s.surplus*unit(s.id)}
  return raw+0.5*r.active.length+0.001*sur;
}
function prepare(){const M=model();return{M,C:costs(M)}}
function compute(ctx=prepare()){
  const {M,C}=ctx;
  const run=alt=>solve(M,select(M,C,alt));
  let best=run(new Map()),score=scoreOf(best),trials=0;
  /* Fusionar ramas: probar recetas que entregan dos o más cosas necesarias */
  const done=new Set();
  for(let again=true;again&&trials<100;){
    again=false;
    const cand=new Map();
    for(const x of best.needed)for(const R of M.prod.get(x)||[]){if(!cand.has(R.id))cand.set(R.id,{R,outs:new Set()});cand.get(R.id).outs.add(x)}
    for(const {R,outs} of cand.values()){
      if(outs.size<2||done.has(R.id)||trials>=100)continue;
      const move=[...outs].filter(x=>!P.choices[x]&&!P.raw.has(x)&&best.chosen.get(x)?.id!==R.id);
      if(!move.length)continue;
      const alt=new Map(best.alt);for(const x of move)alt.set(x,R.id);
      trials++;const res=run(alt);
      if(!res.cuts.size&&move.every(x=>res.alt.get(x)===R.id)&&scoreOf(res)<score-1e-9){best=res;score=scoreOf(res);done.add(R.id);again=true;break}
    }
  }
  best.M=M;best.cost=C.cost;return best;
}

function totals(res){
  const t={raw:new Map(),surplus:new Map(),ops:0,energy:0,time:0,noEnergy:0,noTime:0,hasEnergy:false,hasTime:false};
  for(const e of res.active){
    t.ops+=e.runs;const R=e.R;
    if(R.energy!==undefined){t.energy+=R.energy*e.runs;t.hasEnergy=true}else if(!isHand(R))t.noEnergy+=e.runs;
    if(R.time!==undefined){t.time+=R.time*e.runs;t.hasTime=true}else if(!isHand(R))t.noTime+=e.runs;
  }
  for(const s of res.stats.values()){if(s.raw+s.external>EPS)t.raw.set(s.id,s.raw+s.external);if(s.surplus>EPS)t.surplus.set(s.id,s.surplus)}
  return t;
}
/* Orden de ejecución: primero quien produce lo que otros usan */
function steps(res){
  const makers=new Map();
  for(const e of res.active)for(const o of e.R.out){if(!makers.has(o.id))makers.set(o.id,[]);makers.get(o.id).push(e)}
  const out=[],seen=new Set();
  const visit=e=>{
    if(seen.has(e))return;seen.add(e);
    e.R.slots.forEach((s,i)=>{if(!s.consumed||res.cuts.has(e.R.id+'\n'+e.p[i]))return;const own=res.chosen.get(e.p[i]);for(const m of makers.get(e.p[i])||[])if(m!==e&&(!own||own.id===m.R.id||m.runs))visit(m)});
    out.push(e);
  };
  [...res.active].reverse().forEach(visit);
  return out;
}
const inputsOf=e=>e.R.slots.map((s,i)=>s.consumed?{id:e.p[i],n:s.amt*e.runs}:null).filter(Boolean);
const outputsOf=e=>e.R.out.map(o=>({id:o.id,n:o.amt*o.chance*e.runs,chance:o.chance}));
const listText=l=>l.map(x=>`${qty(x.id,x.n)} ${nameOf(x.id)}`).join(' + ');
/* Costo de cada meta por separado, con las mismas elecciones */
function individual(){
  const keep=P.targets,ctx=prepare(),out=[];
  try{for(const t of keep){P.targets=[t];out.push({t,tot:totals(compute(ctx))})}}finally{P.targets=keep}
  return out;
}
function sumTotals(list){
  const s={raw:new Map(),ops:0,energy:0,time:0,noEnergy:0,noTime:0,hasEnergy:false,hasTime:false};
  for(const t of list){for(const [k,v] of t.raw)s.raw.set(k,(s.raw.get(k)||0)+v);for(const k of ['ops','energy','time','noEnergy','noTime'])s[k]+=t[k];s.hasEnergy||=t.hasEnergy;s.hasTime||=t.hasTime}
  return s;
}

function buildGraph(res){
  const nodes=new Map(),edges=[];
  const item=id=>{const k='i '+id;if(!nodes.has(k))nodes.set(k,{key:k,kind:'item',id,w:IW,h:IH,s:res.stats.get(id),out:[],inn:[]});return nodes.get(k)};
  const link=(a,b,id,v)=>{let e=a.out.find(e=>e.b===b);if(e){e.v+=v;return}e={a,b,id,v};a.out.push(e);b.inn.push(e);edges.push(e)};
  for(const e of res.active){
    const lines=recipeLines(e);
    const n={key:'r '+e.R.id,kind:'recipe',e,w:RW,h:nodeH(lines),lines,out:[],inn:[]};nodes.set(n.key,n);
    e.R.slots.forEach((s,i)=>{if(!s.consumed)return;const x=e.p[i];
      if(res.cuts.has(e.R.id+'\n'+x)){const k='x '+x;if(!nodes.has(k))nodes.set(k,{key:k,kind:'ext',id:x,w:IW,h:IH,s:res.stats.get(x),out:[],inn:[]});link(nodes.get(k),n,x,s.amt*e.runs)}
      else link(item(x),n,x,s.amt*e.runs)});
    for(const o of e.R.out)link(n,item(o.id),o.id,o.amt*o.chance*e.runs);
  }
  for(const t of P.targets)item(t.id);
  return{nodes:[...nodes.values()],edges};
}
function layout(G){
  const mark=new Map();
  for(const start of G.nodes){
    if(mark.has(start))continue;
    const stack=[[start,0]];mark.set(start,1);
    while(stack.length){
      const top=stack[stack.length-1],[n]=top;
      if(top[1]<n.out.length){const e=n.out[top[1]++];const m=mark.get(e.b);if(m===1)e.back=true;else if(!m){mark.set(e.b,1);stack.push([e.b,0])}}
      else{mark.set(n,2);stack.pop()}
    }
  }
  const H=new Map(),h=n=>{if(H.has(n))return H.get(n);H.set(n,0);let v=0;for(const e of n.out)if(!e.back)v=Math.max(v,1+h(e.b));H.set(n,v);return v};
  G.nodes.forEach(h);
  for(const n of G.nodes)if(n.kind==='item'&&!n.s?.target&&!n.out.length&&n.inn.length)H.set(n,Math.max(0,Math.min(...n.inn.map(e=>H.get(e.a)))-1));
  const max=Math.max(0,...H.values()),layers=Array.from({length:max+1},()=>[]);
  for(const n of G.nodes){n.col=max-H.get(n);n.up=[];n.dn=[];layers[n.col].push(n)}
  for(const e of G.edges){
    e.pts=[];if(e.back||e.b.col<=e.a.col)continue;
    let prev=e.a;
    for(let c=e.a.col+1;c<e.b.col;c++){const d={kind:'dummy',col:c,w:RW,h:12,up:[],dn:[]};layers[c].push(d);e.pts.push(d);prev.dn.push(d);d.up.push(prev);prev=d}
    prev.dn.push(e.b);e.b.up.push(prev);
  }
  layers.forEach(l=>l.forEach((n,i)=>n.i=i));
  for(let s=0;s<8;s++){
    const fwd=s%2===0;
    for(let k=1;k<layers.length;k++){
      const l=layers[fwd?k:layers.length-1-k];
      for(const n of l){const a=fwd?n.up:n.dn;n.b=a.length?a.reduce((t,m)=>t+m.i,0)/a.length:n.i}
      l.sort((a,b)=>a.b-b.b);l.forEach((n,i)=>n.i=i);
    }
  }
  const cross=(a,b,side)=>{let c=0;for(const x of a[side])for(const y of b[side])if(x.i>y.i)c++;return c};
  if(G.nodes.length<1500)for(let pass=0;pass<4;pass++){
    let ch=false;
    for(const l of layers)for(let i=0;i+1<l.length;i++){
      const a=l[i],b=l[i+1];
      if(cross(b,a,'up')+cross(b,a,'dn')<cross(a,b,'up')+cross(a,b,'dn')){l[i]=b;l[i+1]=a;b.i=i;a.i=i+1;ch=true}
    }
    if(!ch)break;
  }
  for(const l of layers){let y=0;for(const n of l){n.y=y;y+=n.h+GAP}for(const n of l)n.y-=y/2}
  const mid=n=>n.y+n.h/2;
  for(let it=0;it<10;it++){
    const ls=it%2?[...layers].reverse():layers;
    for(const l of ls){
      const want=l.map(n=>{const a=it<8?(it%2?n.dn:n.up):n.up.concat(n.dn);const src=a.length?a:n.up.concat(n.dn);if(!src.length)return n.y;const v=src.map(mid).sort((x,y)=>x-y),m=v.length;return(m%2?v[(m-1)/2]:(v[m/2-1]+v[m/2])/2)-n.h/2});
      const lo=[],hi=[];
      l.forEach((n,i)=>lo[i]=i?Math.max(want[i],lo[i-1]+l[i-1].h+GAP):want[i]);
      for(let i=l.length-1;i>=0;i--)hi[i]=i<l.length-1?Math.min(want[i],hi[i+1]-l[i].h-GAP):want[i];
      let prev=-Infinity;l.forEach((n,i)=>{n.y=Math.max((lo[i]+hi[i])/2,prev);prev=n.y+n.h+GAP});
    }
  }
  for(const l of layers)for(const n of l)n.x=n.col*COL+(MW-n.w)/2;
  return G;
}

