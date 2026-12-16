'use strict';

/* =========================================================================
   Projects: examples, local storage, open/save JSON, PDF
   ========================================================================= */
function cacheJSON(){
  return {fluid:S.fluid,ref:S.ref,vals:Object.fromEntries(S.states.filter(s=>s.status==='ok').map(s=>[s.id,{p:s.p,T:s.T,h:s.h,s:s.s,v:s.v,x:s.x}])),
    sat,paths:S.conns.map(c=>c.path),iso:S.isobars.map(b=>b.pts),fieldVersion:2,grid};
}
let saveT=0;
function save(){clearTimeout(saveT);saveT=setTimeout(()=>{try{localStorage.setItem(STORE,JSON.stringify({project:inputsJSON(),cache:cacheJSON()}))}catch(_){}},400)}
function applyProject(p,cache){
  pinnedFocus=hoverFocus=liveProbe=null;connecting=false;cancelSolve();
  if(p.unit!=null&&!Object.hasOwn(PU,p.unit))throw new Error('Unknown pressure unit '+p.unit);
  if(p.ref!=null&&!Object.hasOwn(REFS,p.ref))throw new Error('Unknown reference '+p.ref);
  for(const st of p.states||[])if(!Object.hasOwn(PAIRS,st.pair))throw new Error('Invalid input pair for state '+st.label);
  S.title=p.title||'';S.fluid=p.fluid||'R134a';S.ref=REFS[p.ref]?p.ref:'IIR';S.unit=PU[p.unit]?p.unit:'bar';S.note=p.note||'';
  if(!FLUIDS.some(f=>f[0]===S.fluid))FLUIDS.push([S.fluid,S.fluid,'Other','']);
  S.states=(p.states||[]).map((s,i)=>({id:Number(s.id)||i+1,label:String(s.label??i+1),pair:PAIRS[s.pair]?s.pair:'PT',a:String(s.a??''),b:String(s.b??''),status:'pending'}));
  nextId=Math.max(1,...S.states.map(s=>s.id+1));
  S.conns=(p.conns||[]).map(c=>({a:Number(c.a),b:Number(c.b),path:null,...(c.accounting===true?{accounting:true}:{})})).filter(c=>stById(c.a)&&stById(c.b));
  S.isobars=(p.isobars||[]).map(b=>({p:Number(b.p),pts:null})).filter(b=>b.p>0);
  S.results=(p.results||[]).map(r=>({name:String(r.name??''),expr:String(r.expr??''),unit:String(r.unit??'')}));
  sat=null;invalidateGrid();chain=[];views.ph=views.ts=null;animateNext=true;
  if(cache&&cache.fluid===S.fluid&&cache.ref===S.ref){
    S.states.forEach(s=>{const v=cache.vals?.[s.id];if(v){Object.assign(s,v);s.status='ok'}});
    sat=cache.sat||null;if(cache.fieldVersion===2&&cache.grid&&['T','s','x','p','h'].every(k=>Array.isArray(cache.grid[k])))grid=cache.grid;(cache.paths||[]).forEach((pt,i)=>{if(S.conns[i])S.conns[i].path=pt});
    (cache.iso||[]).forEach((pt,i)=>{if(S.isobars[i])S.isobars[i].pts=pt});
  }
  ccLoadMeta(p.compiled);
  sbLoadGraph(p.system,p.workspace||(p.system?.nodes?.length?'system':'cycle'));
}
function exampleProject(ex){
  const ids=new Map(ex.states.map((s,i)=>[s[0],i+1]));
  return {title:ex.title,fluid:ex.fluid,ref:'IIR',unit:ex.unit,note:ex.note,
    states:ex.states.map((s,i)=>({id:i+1,label:s[0],pair:s[1],a:s[2],b:s[3]})),
    conns:ex.conns.map(([a,b])=>({a:ids.get(a),b:ids.get(b)})),isobars:[],
    results:ex.results.map(([name,expr,unit])=>({name,expr,unit}))};
}
function newProject(){
  if((G.nodes.length||S.states.length||S.conns.length||S.results.length||S.isobars.length||S.note||S.title)&&!window.confirm('Start a new blank project? Save the current project as JSON first if you want to keep a separate copy.'))return;
  commit();
  const field={fluid:S.fluid,ref:S.ref,sat,fieldVersion:2,grid,vals:{},paths:[],iso:[]};
  applyProject({title:'',fluid:S.fluid,ref:S.ref,unit:S.unit,states:[],conns:[],isobars:[],results:[],note:'',system:gBlank(),workspace:workspaceMode},field);
  $('titleIn').value='';$('note').value='';showVeils(false);renderAll();
  // Save immediately, even without the property engine.
  clearTimeout(saveT);try{localStorage.setItem(STORE,JSON.stringify({project:inputsJSON(),cache:cacheJSON()}))}catch(_){}
  if(properties.ready&&!sat)solveAll({full:true});else if(properties.ready&&showGrid&&!grid)buildGrid();
  toast(workspaceMode==='system'?'New project · add your first component':'New project · add your first state');
}
$('newBtn').addEventListener('click',newProject);
function loadExample(i){
  commit();applyProject(exampleProject(EXAMPLES[i]),null);
  renderAll();if(!properties.ready)showVeils(true);solveAll({full:true});
}
// legacy Refrigeration Diagram Studio (v3.x) projects
function fromLegacy(p){
  const unit=p.pressureUnit==='kPa'?'kPa':'bar',k=PU[unit];
  const states=(p.states||[]).map((s,i)=>{
    const id=Number(s.id)||i+1,label=String(s.label??i+1);
    if(s.mode==='auto'&&PAIRS[s.pair])return {id,label,pair:s.pair,a:String(s.a??''),b:String(s.b??'')};
    return {id,label,pair:'PH',a:s.p!=null&&s.p!==''?String(Number((Number(s.p)/k).toPrecision(8))):'',b:s.h!=null?String(s.h):''};
  });
  const conns=Array.isArray(p.connections)?p.connections.map(c=>({a:Number(c.a),b:Number(c.b)})):states.slice(1).map((s,i)=>({a:states[i].id,b:s.id}));
  return {title:p.title||'Imported project',fluid:p.fluid,ref:'DEF',unit,note:p.note||'',states,conns,
    isobars:(p.isobars||[]).map(b=>({p:Number(b.p)/1e3})),results:[]};
}
$('openBtn').addEventListener('click',()=>$('fileIn').click());
$('fileIn').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
    const p=JSON.parse(await f.text());if(!p||!Array.isArray(p.states))throw new Error('the file has no list of states');
    if(p.system){const valid=gNormalize(p.system);if(p.system.version!==1||!Array.isArray(p.system.nodes)||!Array.isArray(p.system.links)||valid.nodes.length!==p.system.nodes.length||valid.links.length!==p.system.links.length)throw new Error('invalid component graph, unknown types or conflicting ports');}
    commit();
    if(p.app==='Ciklon')applyProject(p,p.cache);else applyProject(fromLegacy(p),null);
    renderAll();save();solveAll({full:true});toast(`Opened “${f.name}”`);
  }catch(err){toast('Could not open the file: '+errText(err),'err')}
});
function download(blob,name){const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}
const slug=()=>(S.title||'phaseform-project').toLowerCase().normalize('NFD').replace(/[^\w]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'phaseform-project';
$('saveBtn').addEventListener('click',()=>{download(new Blob([JSON.stringify({...inputsJSON(),cache:cacheJSON()},null,1)],{type:'application/json'}),slug()+'.json');toast('Project saved as JSON')});

// examples menu
function closeMenu(){$('exMenu').hidden=true;$('exBtn').setAttribute('aria-expanded','false')}
$('exMenu').innerHTML=EXAMPLES.map((x,i)=>`<button role="menuitem" data-ex="${i}"><b>${esc(x.title)}</b><span>${esc(x.desc)}</span></button>`).join('');
$('exBtn').addEventListener('click',e=>{
  e.stopPropagation();const m=$('exMenu');if(!m.hidden){closeMenu();return}
  const r=e.currentTarget.getBoundingClientRect();m.hidden=false;
  m.style.top=(r.bottom+8)+'px';m.style.left=Math.max(12,Math.min(r.right-m.offsetWidth,innerWidth-m.offsetWidth-12))+'px';
  $('exBtn').setAttribute('aria-expanded','true');m.querySelector('button')?.focus();
});
$('exMenu').addEventListener('click',e=>{const b=e.target.closest('[data-ex]');if(b){closeMenu();loadExample(Number(b.dataset.ex));toast(`Example: ${EXAMPLES[b.dataset.ex].title}`)}});
document.addEventListener('click',e=>{if(!$('exMenu').hidden&&!e.target.closest('#exMenu'))closeMenu()});
