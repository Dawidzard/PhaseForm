'use strict';

/* Graph compiler integration: validate first without publishing candidate states. */
let compiledMeta=null,ccBusy=false,ccFailure=null,ccToken=0;
const ccSettings=()=>({fluid:S.fluid,ref:S.ref,unit:S.unit});
const ccCurrentGraph=()=>ccGraphSignature(G,ccSettings());
const ccCurrentCycle=()=>ccCycleSignature(S);
function ccFresh(){return !!compiledMeta&&compiledMeta.graphSignature===ccCurrentGraph()&&compiledMeta.cycleSignature===ccCurrentCycle()}
function ccSolved(){return ccFresh()&&S.states.length>0&&S.states.every(s=>s.status==='ok')&&S.results.every(r=>Number.isFinite(r.val)&&!r.err)}
function ccLoadMeta(raw){ccToken++;ccBusy=false;ccFailure=null;compiledMeta=raw&&raw.version===1&&typeof raw.graphSignature==='string'&&typeof raw.cycleSignature==='string'&&raw.map&&typeof raw.map==='object'&&raw.devMap&&typeof raw.devMap==='object'?gClone(raw):null}
function ccRender(){
 const el=$('ccStatus');if(!el)return;
 const plan=ccPlan(G,ccSettings()),fresh=ccFresh(),solved=ccSolved();
 let status='NOT READY',klass='warn',message;
 if(ccBusy){status='COMPILING';klass='busy';message='Loading CoolProp and validating generated state equations…'}
 else if(ccFailure?.signature===ccCurrentGraph()){status='CHECK INPUTS';klass='warn';message=ccFailure.message}
 else if(fresh){status=solved?(engine==='ready'?'SOLVED':'SAVED SOLUTION'):'GENERATED';klass=solved?'ok':'warn';message=compiledMeta.kind+' · '+S.states.length+' states · '+S.conns.length+' processes'+(solved?' · COP '+fp(S.results.find(r=>r.name==='COP')?.val,5):'')}
 else if(plan.ok){status=compiledMeta?'OUT OF DATE':'READY';klass='ready';message=plan.kind+' · '+plan.states.length+' states · '+plan.conns.length+' processes'+(plan.domains?' · '+plan.domains.length+' pressure domains':'')+(compiledMeta?' · recompile after model changes':'')}
 else{message=plan.errors[0]?.message||'Configure equipment.';if(compiledMeta)status='OUT OF DATE';else if(G.nodes.length&&gValidate(G).closed)status='UNSUPPORTED / INCOMPLETE'}
 el.textContent=status;el.dataset.status=klass;$('ccSummary').textContent=message;
 $('ccCompile').disabled=ccBusy||!plan.ok;$('ccView').disabled=ccBusy||!solved;
 $('ccDetails').innerHTML=plan.ok?'<summary>Model assumptions &amp; generated equations</summary><div class="cc-details-inner"><ul>'+plan.assumptions.map(t=>'<li>'+esc(t)+'</li>').join('')+(plan.domains?plan.domains.map(d=>'<li>Pressure domain #'+esc(d.anchor)+': states '+esc(d.states.join(', '))+' · '+esc(d.source)+'</li>').join(''):'')+'</ul><div class="cc-equations">'+plan.states.map(s=>'<div><b>'+esc(s.label)+'</b><code>'+esc(s.pair)+' ('+esc(s.a)+', '+esc(s.b)+')</code></div>').join('')+'</div></div>':'<summary>'+plan.errors.length+' compiler requirement'+(plan.errors.length===1?'':'s')+'</summary><ul class="cc-issues">'+plan.errors.map(e=>'<li>'+(e.node?'<button data-cc-node="'+esc(e.node)+'">'+esc(e.message)+'</button>':esc(e.message))+'</li>').join('')+'</ul>';
 const badge=$('ccCycleLink');badge.hidden=!compiledMeta;
 if(compiledMeta){$('ccCycleSource').textContent=fresh?'SYSTEM-GENERATED CYCLE':'GENERATED CYCLE · OUT OF DATE';$('ccCycleSource').dataset.fresh=String(fresh);$('ccCycleSource').title=fresh?'Compiled from the System builder':'Graph, fluid, units, reference or cycle inputs changed; recompile to reconnect.'}
 if(fresh&&gValidate(G).closed)$('sbStatus').textContent=solved?'Closed topology · solved'+(Object.keys(compiledMeta.massMap||{}).length?' · HP mass basis':''):'Closed topology · generated';
}
function ccAccounting(c){return c.accounting===true||!!(ccFresh()&&compiledMeta.accountingEdges?.includes(c.a+':'+c.b))}
function ccFocusTarget(f){
 if(!f||!ccSolved())return null;
 if(f.type==='state'){const link=Object.keys(compiledMeta.map).find(k=>compiledMeta.map[k]===f.id);return link&&sbLink(link)?{kind:'link',id:link}:null}
 if(f.type==='process'){const c=f.id,key=c.a+':'+c.b,dm=compiledMeta.devMap;let node=compiledMeta.processMap?.[key];
  if(!node)node=Object.keys(dm).find(k=>dm[k].in===c.a&&dm[k].out===c.b||dm[k].channels?.some(v=>v.in===c.a&&v.out===c.b));
  return node&&sbNode(node)?{kind:'node',id:node}:null}
 return null
}
function ccJumpSystem(){const target=ccFocusTarget(pinnedFocus);if(!target)return;sbSwitch('system');sbSelect(target.kind,target.id);sbHint('Selected from cycle analysis · '+target.id)}
function ccDeviceProcesses(id){if(!ccSolved())return [];const dm=compiledMeta.devMap[id];return S.conns.flatMap((c,i)=>{const k=c.a+':'+c.b;if(compiledMeta.processMap?.[k]===id||(dm&&((dm.in===c.a&&dm.out===c.b)||dm.channels?.some(v=>v.in===c.a&&v.out===c.b))))return [{i,a:c.a,b:c.b}];return []})}
function ccMappedLabel(l){const id=ccFresh()?compiledMeta.map[l.id]:null;return l.name+(Number.isInteger(id)?' · #'+id:'')}
function ccMassHtml(id){const m=Object.values(compiledMeta?.massMap||{}).find(x=>x.state===id);if(!m)return '';const f=S.results.find(r=>r.name===m.fraction)?.val,flow=S.results.find(r=>r.name===m.flow)?.val;return '<dt>Flow / HP flow</dt><dd>'+esc(fp(f,5))+'</dd>'+(Number.isFinite(flow)?'<dt>Mass flow</dt><dd>'+esc(fp(flow,5))+' kg/s</dd>':'')}
function ccInspectorHtml(kind,obj){
 if(!ccSolved())return compiledMeta&&!ccFresh()?'<div class="sb-i-section"><h4>Generated state</h4><p>Model changed; recompile to refresh mapped values.</p></div>':'';
 const dm=compiledMeta.devMap[obj.id];const ids=kind==='link'?[['State',compiledMeta.map[obj.id]]]:dm?.ports?dm.ports.map(c=>[c.name,c.id]):dm?.channels?dm.channels.flatMap(c=>[[c.name+' inlet',c.in],[c.name+' outlet',c.out]]):[['Inlet',dm?.in],['Outlet',dm?.out]];
 const body=ids.map(([label,id])=>{const s=stById(id);if(!s||s.status!=='ok')return '';return '<div class="cc-props"><div class="cc-prop-head"><b>'+label+' #'+esc(s.label)+'</b><button data-cc-state="'+s.id+'">Inspect ↗</button></div><dl><dt>Pressure</dt><dd>'+esc(fmtQ('p',s.p))+' '+esc(S.unit)+'</dd><dt>Temperature</dt><dd>'+esc(fmtQ('T',s.T))+' °C</dd><dt>Enthalpy</dt><dd>'+esc(fmtQ('h',s.h))+' kJ/kg</dd><dt>Entropy</dt><dd>'+esc(fmtQ('s',s.s))+'</dd><dt>Quality</dt><dd>'+esc(fmtQ('x',s.x))+'</dd>'+ccMassHtml(id)+'</dl></div>'}).join('');
 const actions=kind==='node'?ccDeviceProcesses(obj.id).map(c=>'<button class="sb-btn" data-cc-process="'+c.i+'">Inspect #'+c.a+' → #'+c.b+'</button>').join(''):'';
 return body?'<div class="sb-i-section"><h4>Compiled thermodynamic states</h4>'+body+(actions?'<h4>Linked processes</h4><div class="sb-inspector-actions">'+actions+'</div>':'')+'</div>':'';
}
function ccPreflight(plan){
 // Reuse the exact solver kernel and formula evaluator. Temporary inputs never reach the UI or storage.
 const backup={states:S.states,results:S.results,dh:off.dh,ds:off.ds};
 try{
  setOffsets();
  S.states=plan.states.map(s=>({...s,status:'pending'}));S.results=plan.results.map(r=>({...r}));
  solveStateInputs();
  const failed=S.states.find(st=>st.status==='error'&&!st.msg.startsWith('state '))||S.states.find(st=>st.status==='error');
  if(failed)throw new Error('State '+failed.label+' ('+failed.pair+'): '+failed.msg);
  evalResults();if(!properties.ready)throw properties.failure;
  const states=GCloneSafe(S.states),results=GCloneSafe(S.results),verified=ccVerify(plan,states,results);
  if(verified.ok&&['network','branch','parallel'].includes(plan.mode)){
   for(const c of [...plan.components.filter(c=>c.type==='compressor'),...(plan.mode==='parallel'?(plan.physical.dry||[]).map(id=>({id:'dry-'+id,input:id})):[])]){
    const a=states.find(st=>st.id===c.input);let pass=false,detail='';
    try{const dew=flash('PQ',a.p,1);pass=a.h>=dew.h-.02;detail=pass?'':'Inlet enthalpy below saturated vapor at this pressure.'}catch(e){checkEngine(e);detail=errText(e)}
    verified.checks.push({name:'Compressor '+c.id+' dry-vapor suction (CoolProp)',pass,detail});
    if(!pass){verified.ok=false;verified.errors.push('Compressor '+c.id+' suction must be dry vapor · '+detail)}
   }
  }
  return {...verified,states,results};
 }finally{S.states=backup.states;S.results=backup.results;off.dh=backup.dh;off.ds=backup.ds}
}
function GCloneSafe(obj){return JSON.parse(JSON.stringify(obj))}
async function ccCompile({navigate=true,confirmReplace=true}={}){
 if(ccBusy)return {ok:false,error:'A compile is already running.'};
 const plan=ccPlan(G,ccSettings());if(!plan.ok){ccRender();return {ok:false,error:plan.errors[0]?.message,errors:plan.errors}}
 const graphSignature=ccCurrentGraph(),oldCycleSignature=ccCurrentCycle();
 const previousGenerated=compiledMeta?.cycleSignature===oldCycleSignature;
 if(confirmReplace&&(S.states.length||S.conns.length||S.results.length||S.isobars.length)&&!previousGenerated&&!window.confirm('Replace the existing cycle analysis with the generated model? Save a copy first if needed. The system graph is kept.'))return {ok:false,canceled:true};
 const token=++ccToken;ccBusy=true;ccFailure=null;ccRender();
 try{
  let preview;
  for(let attempt=0;attempt<2;attempt++){
    await loadCP();
    if(token!==ccToken||graphSignature!==ccCurrentGraph()||oldCycleSignature!==ccCurrentCycle())throw new Error('Project changed during compilation. Compile again.');
    try{preview=ccPreflight(plan);break}
    catch(e){if(!(e instanceof EngineFailure)||attempt)throw e}
  }
  if(!preview.ok)throw new Error(preview.errors.slice(0,3).join(' | '));
  // Publish only after the real property solver has accepted every generated state/input.
  commit();cancelSolve();
  pinnedFocus=hoverFocus=liveProbe=null;connecting=false;chain=[];
  S.states=preview.states;S.conns=plan.conns.map(c=>({...c,path:null}));S.results=preview.results;S.isobars=[];
  nextId=Math.max(...S.states.map(s=>s.id))+1;views.ph=views.ts=null;animateNext=true;
  compiledMeta={version:1,kind:plan.kind,graphSignature,cycleSignature:ccCurrentCycle(),map:gClone(plan.map),devMap:gClone(plan.devMap),domains:plan.domains||[],massMap:plan.massMap||{},processMap:plan.processMap||{},accountingEdges:plan.accountingEdges||[],assumptions:plan.assumptions,generatedAt:new Date().toISOString()};
  renderAll();const outcome=await solveAll({full:true});
  if(outcome?.error)throw new Error(outcome.error);
  if(token!==ccToken)return {ok:false,error:'Project changed during solve.'};
  if(!ccSolved())throw new Error('Generated cycle needs attention. Check the state table.');
  save();if(navigate){sbSwitch('cycle');setDock('states');document.querySelector('.view-modes [data-view="dual"]')?.click()}
  toast('System compiled · '+S.conns.length+' processes · COP '+fp(S.results.find(r=>r.name==='COP')?.val,5),'ok');
  return {ok:true,checks:preview.checks,states:GCloneSafe(S.states),results:GCloneSafe(S.results),map:gClone(compiledMeta.map)};
 }catch(e){
  const error=errText(e);if(token===ccToken){ccFailure={signature:graphSignature,message:error};toast('Compiler: '+error,'err')}
  return {ok:false,error};
 }finally{if(token===ccToken){ccBusy=false;ccRender();if(workspaceMode==='system')sbRender()}}
}
$('ccFocusSystem').addEventListener('click',ccJumpSystem);
 $('inspectBody').addEventListener('click',e=>{if(e.target.closest('[data-cc-system]'))ccJumpSystem()});
 $('sbInspector').addEventListener('click',e=>{const b=e.target.closest('[data-cc-process]');if(!b||!ccSolved())return;const f=processFocus(Number(b.dataset.ccProcess));if(f){sbSwitch('cycle');pinnedFocus=f;hoverFocus=null;requestAnimationFrame(updateFocus)}});
 $('ccCompile').addEventListener('click',()=>ccCompile());
$('ccView').addEventListener('click',()=>{if(ccSolved()){sbSwitch('cycle');setDock('states')}});
$('ccGoSystem').addEventListener('click',()=>sbSwitch('system'));
$('ccDetails').addEventListener('click',e=>{const b=e.target.closest('[data-cc-node]');if(b)sbFocus(b.dataset.ccNode)});
$('sbInspector').addEventListener('click',e=>{const b=e.target.closest('[data-cc-state]');if(!b||!ccSolved())return;const id=Number(b.dataset.ccState);if(stById(id)){sbSwitch('cycle');pinnedFocus=stateFocus(id);hoverFocus=null;requestAnimationFrame(()=>{updateFocus();setDock('states')})}});
