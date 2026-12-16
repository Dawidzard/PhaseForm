'use strict';

/* =========================================================================
   Editing, connecting, history
   ========================================================================= */
function inputsJSON(){
  return {app:'Ciklon',format:1,title:S.title,fluid:S.fluid,ref:S.ref,unit:S.unit,note:S.note,system:gClone(G),workspace:workspaceMode,compiled:compiledMeta?gClone(compiledMeta):null,
    states:S.states.map(({id,label,pair,a,b})=>({id,label,pair,a,b})),conns:S.conns.map(({a,b,accounting})=>({a,b,...(accounting===true?{accounting:true}:{})})),
    isobars:S.isobars.map(({p})=>({p})),results:S.results.map(({name,expr,unit})=>({name,expr,unit}))};
}
function commit(){hist.push(JSON.stringify(inputsJSON()));if(hist.length>200)hist.shift();future.length=0}
function restore(json){
  pinnedFocus=hoverFocus=liveProbe=null;
  const p=JSON.parse(json),old=new Map(S.states.map(s=>[s.id,s])),full=p.fluid!==S.fluid||p.ref!==S.ref;
  Object.assign(S,{title:p.title,fluid:p.fluid,ref:p.ref,unit:p.unit,note:p.note});
  ccLoadMeta(p.compiled);
  if(p.system&&JSON.stringify(G)!==JSON.stringify(p.system))sbLoadGraph(p.system,p.workspace||workspaceMode);
  S.states=p.states.map(s=>({...(old.get(s.id)||{status:'pending'}),...s}));
  S.conns=p.conns.map(c=>({...c,path:null}));S.isobars=p.isobars.map(b=>({p:b.p,pts:null}));S.results=p.results.map(r=>({...r}));
  nextId=Math.max(1,...S.states.map(s=>s.id+1));chain=chain.filter(id=>stById(id));
  if(full){sat=null;invalidateGrid()}
  renderAll();solveAll({full});
}
function undo(){if(!hist.length){toast('Nothing to undo');return}future.push(JSON.stringify(inputsJSON()));restore(hist.pop())}
function redo(){if(!future.length){toast('Nothing to redo');return}hist.push(JSON.stringify(inputsJSON()));restore(future.pop())}
function nextLabel(){const n=S.states.map(s=>parseInt(s.label,10)).filter(Number.isFinite);return String(n.length?Math.max(...n)+1:1)}
function addState(){
  commit();
  const st={id:nextId++,label:nextLabel(),pair:'PT',a:'',b:'',status:'pending',_new:true};
  S.states.push(st);renderTable();drawCharts();save();
  setTimeout(()=>$('a-'+st.id)?.focus(),30);
}
function removeState(id){
  commit();S.states=S.states.filter(s=>s.id!==id);S.conns=S.conns.filter(c=>c.a!==id&&c.b!==id);chain=chain.filter(x=>x!==id);
  renderTable();solveAll();
}
function pickState(id){
  if(!chain.length){chain=[id];renderProcesses();drawCharts();return}
  const last=chain[chain.length-1];
  if(last===id){toast('Pick a different state');return}
  commit();const c={a:last,b:id,path:null};c.path=processPath(c);S.conns.push(c);chain.push(id);
  renderProcesses();renderHeader();drawCharts();save();
}
function endChain(){chain=[];renderProcesses();drawCharts()}
function closeLoop(){
  if(chain.length<3){toast('Pick at least three states before closing the loop');return}
  pickState(chain[0]);chain=[];renderProcesses();drawCharts();toast('Loop closed');
}
function setConnecting(on){connecting=on;if(!on)chain=[];renderProcesses();drawCharts();if(on)toast('Pick states on a diagram, in flow order')}

// states table
let editBase=null;
$('stBody').addEventListener('focusin',()=>{if(editBase===null)editBase=JSON.stringify(inputsJSON())});
$('stBody').addEventListener('focusout',e=>{if(!$('stBody').contains(e.relatedTarget)){if(editBase!==null&&editBase!==JSON.stringify(inputsJSON())){hist.push(editBase);future.length=0}editBase=null}});
$('stBody').addEventListener('input',e=>{
  const tr=e.target.closest('tr[data-id]'),st=tr&&stById(Number(tr.dataset.id)),f=e.target.dataset.f;if(!st||!f)return;
  if(f==='pair'){st.pair=e.target.value;const id=st.id;renderTable();$('pair-'+id)?.focus()}
  else{st[f]=e.target.value;if(f==='label'){renderProcesses();drawCharts()}}
  save();scheduleSolve();
});
$('stBody').addEventListener('click',e=>{const b=e.target.closest('[data-del]');if(b)removeState(Number(b.dataset.del))});
$('addBtn').addEventListener('click',addState);
$('undoBtn').addEventListener('click',undo);$('redoBtn').addEventListener('click',redo);

// processes
$('connBtn').addEventListener('click',()=>setConnecting(!connecting));
$('loopBtn').addEventListener('click',closeLoop);
$('clearBtn').addEventListener('click',()=>{if(!S.conns.length)return;commit();S.conns=[];chain=[];renderProcesses();renderHeader();drawCharts();save();toast('All processes removed · Ctrl+Z to undo')});
$('stChips').addEventListener('click',e=>{const b=e.target.closest('[data-pick]');if(b){if(connecting)pickState(Number(b.dataset.pick));else pinFocus(stateFocus(b.dataset.pick))}});
$('plist').addEventListener('click',e=>{const b=e.target.closest('[data-delc]');if(b){commit();S.conns.splice(Number(b.dataset.delc),1);renderProcesses();renderHeader();drawCharts();save();return}const li=e.target.closest('li[data-c]');if(li)pinFocus(processFocus(li.dataset.c))});
$('plist').addEventListener('keydown',e=>{if(e.target.matches('li[data-c]')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();pinFocus(processFocus(e.target.dataset.c))}});
for(const [el,selector,make] of [[$('plist'),'li[data-c]',x=>processFocus(x.dataset.c)],[$('stBody'),'tr[data-id]',x=>stateFocus(x.dataset.id)],[$('stChips'),'[data-pick]',x=>stateFocus(x.dataset.pick)]]){
  const target=t=>{const x=t?.closest?.(selector);return x&&el.contains(x)?make(x):null};
  el.addEventListener('pointerover',e=>setHover(target(e.target)));el.addEventListener('pointerout',e=>setHover(target(e.relatedTarget)));
  el.addEventListener('focusin',e=>setHover(target(e.target)));el.addEventListener('focusout',e=>setHover(target(e.relatedTarget)));
}
$('stBody').addEventListener('click',e=>{if(e.target.closest('input,select,button,textarea'))return;const tr=e.target.closest('tr[data-id]');if(tr)pinFocus(stateFocus(tr.dataset.id))});
$('clearFocus').addEventListener('click',resetFocus);

// results
let resBase=null;
$('resList').addEventListener('focusin',()=>{if(resBase===null)resBase=JSON.stringify(inputsJSON())});
$('resList').addEventListener('focusout',e=>{if(!$('resList').contains(e.relatedTarget)){if(resBase!==null&&resBase!==JSON.stringify(inputsJSON())){hist.push(resBase);future.length=0}resBase=null}});
$('resList').addEventListener('input',e=>{const li=e.target.closest('li[data-r]'),f=e.target.dataset.rf;if(!li||!f)return;S.results[Number(li.dataset.r)][f]=e.target.value;renderResults(false);save()});
$('resList').addEventListener('click',e=>{const b=e.target.closest('[data-delr]');if(b){commit();S.results.splice(Number(b.dataset.delr),1);renderResults(true);save()}});
$('addRes').addEventListener('click',()=>{commit();S.results.push({name:'r'+(S.results.length+1),expr:'',unit:''});renderResults(true);save();setTimeout(()=>$('re-'+(S.results.length-1))?.focus(),30)});

// pressure lines
function parseList(txt){
  const t=String(txt).trim();if(!t)return [];
  const parts=t.includes(';')?t.split(';').map(s=>s.replace(',','.')):t.split(/[\s,]+/);
  return parts.map(s=>Number(s.trim())).filter(v=>Number.isFinite(v)&&v>0);
}
function addIsobars(list){
  const have=new Set(S.isobars.map(b=>b.p.toPrecision(6)));let n=0;
  list.forEach(pk=>{if(have.has(pk.toPrecision(6)))return;have.add(pk.toPrecision(6));S.isobars.push({p:pk,pts:tsIsobar(pk)});n++});
  S.isobars.sort((a,b)=>a.p-b.p);renderIsobars();drawCharts();save();return n;
}
$('isoAdd').addEventListener('click',()=>{const v=parseList($('isoIn').value);if(!v.length){toast('Type one or more pressures, e.g. 2.5; 16');return}commit();addIsobars(v.map(x=>x*PU[S.unit]));$('isoIn').value=''});
$('isoIn').addEventListener('keydown',e=>{if(e.key==='Enter')$('isoAdd').click()});
$('isoAll').addEventListener('click',()=>{const ps=S.states.filter(s=>s.status==='ok').map(s=>s.p);if(!ps.length){toast('No solved states yet');return}commit();const n=addIsobars(ps);toast(n?`${n} pressure line(s) added`:'Those pressures are already drawn')});
$('isoChips').addEventListener('click',e=>{const b=e.target.closest('[data-deliso]');if(b){commit();S.isobars.splice(Number(b.dataset.deliso),1);renderIsobars();drawCharts();save()}});

// project fields
$('titleIn').addEventListener('input',e=>{S.title=e.target.value;renderHeader();save()});
$('note').addEventListener('input',e=>{S.note=e.target.value;save()});

// header controls
$('fluid').innerHTML=Object.entries(FLUIDS.reduce((m,f)=>{(m[f[2]]=m[f[2]]||[]).push(f);return m},{})).map(([g,list])=>`<optgroup label="${esc(g)}">${list.map(f=>`<option value="${esc(f[0])}">${esc(f[1])}</option>`).join('')}</optgroup>`).join('');
$('ref').innerHTML=Object.entries(REFS).map(([k,r])=>`<option value="${k}">${esc(k==='DEF'?'CoolProp default':k)}</option>`).join('');
$('fluid').addEventListener('change',e=>{commit();S.fluid=e.target.value;sat=null;invalidateGrid();views.ph=views.ts=null;animateNext=true;S.conns.forEach(c=>c.path=null);renderHeader();solveAll({full:true})});
$('ref').addEventListener('change',async e=>{
  const next=e.target.value,tok=solveRevision();
  let o,target;
  try{
    if(!properties.ready)await loadCP();
    if(tok!==solveRevision()||e.target.value!==next)return;
    try{o=offsetsFor(S.ref)}catch(err){
      if(!(err instanceof StateError))throw err;
      // The previous reference is undefined for this fluid, so retain literal inputs.
      o=null;
    }
    target=offsetsFor(next);
  }catch(err){e.target.value=S.ref;toast(errText(err),'err');return}
  commit();S.ref=next;Object.assign(off,target);
  const shifted=!!o;
  if(!o)o=target;
  const dh=(off.dh-o.dh)/1e3,ds=(off.ds-o.ds)/1e3;
  S.states.forEach(st=>{PAIRS[st.pair].forEach((q,i)=>{const k=i?'b':'a';if(shifted&&(q==='h'||q==='s')&&isPlain(st[k]))st[k]=String(Number((toNum(st[k])+(q==='h'?dh:ds)).toPrecision(10)))})});
  sat=null;invalidateGrid();views.ph=views.ts=null;renderTable();solveAll({full:true});
  toast(`Reference state: ${REFS[next].label}. ${shifted?'Typed h and s values were shifted to match.':'Previous reference undefined. Check unchanged h and s inputs.'}`);
});
$('unit').addEventListener('change',e=>{
  const next=e.target.value,k=PU[S.unit]/PU[next];commit();
  S.states.forEach(st=>{if(PAIRS[st.pair][0]==='p'&&isPlain(st.a))st.a=String(Number((toNum(st.a)*k).toPrecision(10)))});
  S.unit=next;views.ph=null;renderTable();drawCharts();save();scheduleSolve(0);
});
$('isoDensity').value=isoDensity;
$('isoDensity').addEventListener('change',e=>{isoDensity=e.target.value;try{localStorage.setItem('phaseform.isoDensity',isoDensity)}catch(_){}drawCharts()});
$('gridTog').addEventListener('click',e=>{showGrid=!showGrid;e.currentTarget.setAttribute('aria-pressed',String(showGrid));if(showGrid&&!grid)buildGrid();fieldStatus();drawCharts()});
$('flowTog').addEventListener('click',e=>{showFlow=!showFlow;e.currentTarget.setAttribute('aria-pressed',String(showFlow));drawCharts()});
$('resetBtn').addEventListener('click',()=>{views.ph=views.ts=null;resetPhaseCamera();drawCharts()});
document.addEventListener('keydown',e=>{
  if(workspaceMode==='system')return;
  const typing=e.target.matches?.('input,select,textarea');
  if(e.key==='Escape'){if(!$('exMenu').hidden){closeMenu();return}if(chain.length)endChain();else if(connecting)setConnecting(false);else resetFocus()}
  else if(!typing&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}
  else if(!typing&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo()}
});
