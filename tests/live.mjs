import fs from 'node:fs';
import assert from 'node:assert/strict';
import factory from 'coolprop-wasm/coolprop';

const html=fs.readFileSync('index.html','utf8').replaceAll('\r\n','\n');
const file='phaseform_v1_1_test_runner.html';
const runner=fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
const synced=html.slice(0,html.indexOf('(function start()'))+runner.slice(runner.indexOf('save=()=>{};showGrid'));
if(process.argv.includes('--sync')){fs.writeFileSync(file,synced);process.exit()}
assert(runner===synced,'Run npm run sync-runner after changing the app');
for(const src of [html,runner])new Function(src.split('<script>')[1].split('</script>')[0]);
const module=await WebAssembly.compile(fs.readFileSync(new URL('coolprop.wasm',import.meta.resolve('coolprop-wasm/coolprop'))));
// Execute current production functions. Only DOM rendering, downloads and persistence are stubbed.
function section(start,end,src=html){
  const i=src.indexOf(start),j=src.indexOf(end,i+1);
  assert(i>=0&&j>i,start+' to '+end);
  return src.slice(i,j);
}
const code=[
 section('const FLUIDS=','function renderHeader()'),
 section('function evalResults()', 'function renderResults('),
 section('function inputsJSON()', 'function restore('),
 section('function nextLabel()', '// states table'),
 section('// header controls', "$('isoDensity').value=isoDensity;"),
 section('function cacheJSON()', 'function save()'),
 section('function applyProject(', "$('newBtn').addEventListener"),
 section('function sbLoadExample(', "sb('sbTemplate').onchange"),
 section('let compiledMeta=', 'function ccRender()'),
 section('function ccAccounting(', 'function ccJumpSystem('),
 section('function ccPreflight(', "$('ccFocusSystem').addEventListener"),
 section('const FULL_CASES=', 'const fe=',runner),
 section('function rValues(', 'function renderFull()',runner),
 section('async function runFull()', "fe('full-run').onclick",runner)
].join('\n');
const AsyncFunction=Object.getPrototypeOf(async()=>{}).constructor;
const harness=`
'use strict';
let G,workspaceMode,liveProbe,pinnedFocus,hoverFocus,fullReport;
const elements=new Map(),noop=()=>{},window={confirm:()=>true},localStorage={setItem:noop};
function $(id){
 if(!elements.has(id))elements.set(id,{dataset:{},focus:noop,addEventListener(k,fn){this[k]=fn},dispatchEvent(e){this[e.type]({target:this})}});
 return elements.get(id);
}
const fe=$,clone=structuredClone,esc=String,save=noop,sbFit=noop,sbHint=noop,drawCharts=noop,renderTable=noop,renderProcesses=noop,drawSoon=noop,showVeils=noop,ccRender=noop,sbRender=noop,renderFull=noop;
function sbLoadGraph(raw,mode){G=gNormalize(raw);workspaceMode=mode}
function renderHeader(){$('fluid').value=S.fluid}
function renderAll(){renderHeader()}
function renderOutputs(){evalResults()}
`;
await new AsyncFunction('factory','module','assert','example',harness+code+
  "\nshowGrid=false;engineSource=[factory,module];$('sbTemplate').change=e=>sbLoadExample(e.target.value);return ("+suite.toString()+")();")(factory,module,assert,JSON.parse(fs.readFileSync('examples/R134a_System.json')));

async function suite(){
  let stack;
  // Observe the real stack without changing any property calculation.
  engineSource=[opts=>factory({instantiateWasm(imports,receive){
    return opts.instantiateWasm(imports,(instance,compiled)=>{
      stack=instance.exports.emscripten_stack_get_current;
      receive(instance,compiled);
    });
  }}),module];
  await runFull();
  console.log(fullReport.total);
  for(const c of fullReport.cases)console.log(c.label,c.status,c.cycleCOP,c.systemCOP,c.error||'');
  assert.equal(fullReport.total.pass,12);
  assert.equal(fullReport.total.templatesPassed,12);
  assert(fullReport.deltaCOP.modePass&&fullReport.deltaCOP.tablePass);
  const change=async(id,value)=>{
    const target=$(id);target.value=value;
    await target.change({target});clearTimeout(solveTimer);
  };
  const near=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<tol, a+' != '+b);
  const cop=()=>S.results.find(r=>r.name==='COP').val;
  const compile=()=>ccCompile({navigate:false,confirmReplace:false});
  const solved=()=>assert(S.states.length&&S.states.every(s=>s.status==='ok'),JSON.stringify(S.states.filter(s=>s.status!=='ok')));
  applyProject(example);
  const compiled=await compile();assert(compiled.ok,compiled.error);
  const target=cop();assert(target>0);
  console.log('R134a COP',target);
  const state=label=>S.states.find(s=>s.label===String(label));
  near(state(1).T,-15);near(state(3).T,27);
  near((state('2s').h-state(1).h)/(state(2).h-state(1).h),.8);
  near(state(3).h,state(4).h);
  const saved=JSON.stringify(inputsJSON());
  newProject();assert.equal(S.states.length+G.nodes.length,0);
  for(const row of JSON.parse(saved).states){
    addState();Object.assign(S.states.at(-1),row);solveStateInputs();
  }
  for(const n of [1,2,3,4])pickState(n);
  closeLoop();assert.equal(S.conns.length,4);
  S.results=[{name:'COP',expr:'(h1-h4)/(h2-h1)'}];
  for(let i=0;i<100;i++){solveStateInputs();evalResults();solved();near(cop(),target)}
  const manual=JSON.stringify(inputsJSON());
  newProject();applyProject(JSON.parse(manual));await solveAll({full:true});solved();near(cop(),target);
  assert.equal(S.conns.length,4);
  applyProject(JSON.parse(saved));await solveAll({full:true});assert(ccSolved());near(cop(),target);
  console.log('Manual construction, 100 solves, JSON round trips PASS');
  const p=state(1).p;
  state(1).a=String(p/100);
  for(const unit of ['kPa','MPa','bar']){
    await change('unit',unit);await solveAll();solved();near(state(1).p,p);near(cop(),target);
  }
  for(const ref of ['IIR','ASHRAE','NBP','DEF']){
    await change('ref',ref);assert.equal(S.ref,ref);solved();near(cop(),target);
  }
  assert.throws(()=>applyProject({...example,unit:'psi'}),/unit/);
  assert.throws(()=>applyProject({...example,states:[{pair:'XX'}]}),/pair/);
  for(const args of [['PT',0,20],['PT',1,-273.15],['PQ',50,-1],['TQ',1000,1],['PS',Infinity,1],['PH',5,1e308],['XX',0,0]])
    assert.throws(()=>flash(...args),StateError);
  const input=state(4),savedInput=input.b;
  input.b=String(state(3).h);
  for(const ref of ['ASHRAE','DEF']){
    await change('ref',ref);near(input.h,state(3).h,1e-6);
  }
  input.b=savedInput;
  const former=state(3).b;state(3).b='-300';
  solveStateInputs();assert.match(state(3).msg,/absolute zero/);assert.match(state(2).msg,/absolute zero/);
  state(3).b=former;await solveAll();solved();near(cop(),target);
  console.log('Pressure units, references, invalid inputs and correction PASS');
  newProject();
  for(const [fluid] of FLUIDS){
    S.fluid=fluid;
    const a=as(),t=(a.Ttriple()+a.T_critical())/2-273.15;
    assert(flash('TQ',t,0).p>0,fluid);
  }
  console.log('Catalog smoke test PASS',FLUIDS.length);
  for(const f of ['R717','R134a','R744','R290','R717']){
    const old=as();await change('fluid',f);assert.notEqual(as(),old);assert.throws(()=>old.p(),EngineFailure);
    assert(flash('TQ',0,1).p>0);
    if(f==='R744'){await change('ref','NBP');assert.equal(S.ref,'DEF');assert.match($('toast').textContent,/saturation range/)}
  }
  const start=stack();
  const original=CP,handle=as(),baseline=flash('TQ',0,0);
  for(let i=0;i<3000;i++){
    assert.throws(()=>handle.update(pair('QT_INPUTS'),0,520),StateError);
    if(i%100===0)near(flash('TQ',0,0).h,baseline.h);
  }
  assert.equal(stack(),start);assert.equal(CP,original);assert.equal(as(),handle);
  await buildGrid();assert(grid?.T.length&&grid.s.length&&grid.h.length&&grid.p.length);
  console.log('Fluid switching, unsupported reference, 3000 native rejections and diagram field PASS');
  applyProject({...example,ref:'IIR'});await solveAll({full:true});
  function trap(){
    const old=CP,call=CP.nativeCall;
    let attempts=0;
    CP.nativeCall=()=>call(()=>{attempts++;throw new WebAssembly.RuntimeError('memory access out of bounds')});
    return ()=>{assert.equal(attempts,1);assert.notEqual(CP,old)};
  }
  let check=trap();
  assert.throws(()=>ccPreflight(ccPlan(G,ccSettings())),/engine failed: memory access/);
  check();assert.equal(CP,null);assert.equal(AS,null);assert.equal(cpPromise,null);
  const engines=await Promise.all([loadCP(),loadCP()]);assert.equal(engines[0],engines[1]);
  setOffsets();check=trap();assert((await compile()).ok);check();near(cop(),target);
  check=trap();await solveAll();check();solved();near(cop(),target);
  const before=JSON.stringify(inputsJSON().states);
  G.nodes.find(n=>n.type==='condenser').params.T_sat_C=200;
  const rejected=await compile();assert(!rejected.ok);assert.match(rejected.error,/State 3.*saturation/i);
  assert.equal(JSON.stringify(inputsJSON().states),before);
  console.log('Fatal trap isolation, concurrent reload, preflight rollback and retry PASS');
}
