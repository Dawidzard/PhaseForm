
const fs=require('fs'),assert=require('node:assert/strict'),path=require('node:path');
const PU={bar:100,kPa:1,MPa:1000},PAIRS={PT:['p','T'],PH:['p','h'],PS:['p','s'],PQ:['p','x'],TQ:['T','x'],TS:['T','s'],TH:['T','h'],HS:['h','s']};
const S={unit:'bar',states:[],results:[]},pOut=p=>p/PU[S.unit],CP=true,errText=e=>e.message;
let samples=[],queries=0;
const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=Math.max(1e-7,Math.abs(b)*1e-7);
function flash(pair,a,b){queries++;const [k1,k2]=PAIRS[pair],r=samples.find(s=>near(s[k1],a)&&near(s[k2],b));if(!r)throw new Error('Table oracle has no matching calculated state: '+pair+' '+a+', '+b);return {...r}}
function evalModel(p){S.unit=p.unit;S.states=p.states.map(s=>({...s}));S.results=p.results.map(r=>({...r}));queries=0;solveStateInputs();evalResults();assert(S.states.every(s=>s.status==='ok'),JSON.stringify(S.states.filter(s=>s.status!=='ok')));assert(S.results.every(r=>Number.isFinite(r.val)&&!r.err),JSON.stringify(S.results.filter(r=>r.err)));return Object.fromEntries(S.results.map(r=>[r.name,r.val]))}
const GD={
 compressor:{name:'Compressor',short:'CP',group:'Pressure',ins:['in'],outs:['out'],params:{eta_is:['Isentropic efficiency','–',0.000001,1],p_out_kPa:['Discharge pressure','kPa abs',0.000001,Infinity],W_kW:['Known shaft power','kW',0.000001,Infinity],V_m3h:['Theoretical suction volume','m³/h',0.000001,Infinity]},desc:'Vapor compression'},
 condenser:{name:'Condenser',short:'CD',group:'Heat transfer',ins:['in'],outs:['out'],params:{T_sat_C:['Condensing temperature','°C',-273.149,Infinity],p_sat_kPa:['Condensing pressure','kPa abs',0.000001,Infinity],subcool_K:['Subcooling','K',0,Infinity]},desc:'Heat rejection / condensation'},
 evaporator:{name:'Evaporator',short:'EV',group:'Heat transfer',ins:['in'],outs:['out'],params:{T_sat_C:['Evaporating temperature','°C',-273.149,Infinity],p_sat_kPa:['Evaporating pressure','kPa abs',0.000001,Infinity],Q0_kW:['Known cooling duty','kW',0.000001,Infinity],superheat_K:['Superheat','K',0,Infinity]},desc:'Heat absorption / evaporation'},
 valve:{name:'Expansion valve',short:'XV',group:'Pressure',ins:['in'],outs:['out'],params:{p_out_kPa:['Outlet pressure','kPa abs',0.000001,Infinity]},desc:'Throttling'},
 intercooler:{name:'Intercooler',short:'IC',group:'Heat transfer',ins:['in'],outs:['out'],params:{T_out_C:['Outlet temperature','°C',-273.149,Infinity]},desc:'Intermediate cooling'},
 subcooler:{name:'Subcooler',short:'SC',group:'Heat transfer',ins:['in'],outs:['out'],params:{T_out_C:['Outlet temperature','°C',-273.149,Infinity]},desc:'Liquid subcooling'},
 exchanger:{name:'Internal heat exchanger',short:'HX',group:'Heat transfer',ins:['hot_in','cold_in'],outs:['hot_out','cold_out'],params:{effectiveness:['Effectiveness','–',0,1],T_cold_out_C:['Cold-side outlet temperature','°C',-273.149,Infinity],T_hot_out_C:['Hot-side outlet temperature','°C',-273.149,Infinity]},desc:'Two independent flow channels'},
 flash_intercooler:{name:'Flash intercooler',short:'FI',group:'Flow topology',ins:['vapor_in','liquid_in'],outs:['vapor','liquid'],params:{p_kPa:['Flash pressure','kPa abs',0.000001,Infinity]},desc:'Direct-contact intercooling and equilibrium vapor/liquid outlets'},
 separator:{name:'Flash separator',short:'FS',group:'Flow topology',ins:['in'],outs:['vapor','liquid'],params:{p_kPa:['Flash pressure','kPa abs',0.000001,Infinity],T_sat_C:['Vessel saturation temperature','°C',-273.149,Infinity]},desc:'Separate vapor and liquid'},
 mixer:{name:'Mixer',short:'MX',group:'Flow topology',ins:['in_1','in_2'],outs:['out'],params:{},desc:'Merge two streams'},
 splitter:{name:'Splitter',short:'SP',group:'Flow topology',ins:['in'],outs:['out_1','out_2'],params:{fraction_1:['Mass fraction to outlet 1','–',0,1]},desc:'Divide one stream'},
 coil_intercooler:{name:'Coil intercooler',short:'CI',group:'Flow topology',ins:['coil_in','flash_in','vapor_1','vapor_2'],outs:['coil_out','vapor'],params:{T_sat_C:['Vessel saturation temperature','°C',-273.149,Infinity],p_kPa:['Vessel pressure','kPa abs',0.000001,Infinity],T_coil_out_C:['Coil liquid outlet temperature','°C',-273.149,Infinity]},desc:'Two independent LP vapor feeds and flash make-up; separate high-pressure liquid subcooling coil. The HP discharge is saturated vapor.'},
 flooded_evaporator:{name:'Flooded evaporator',short:'FE',group:'Heat transfer',ins:['in'],outs:['out'],params:{T_sat_C:['Evaporating temperature','°C',-273.149,Infinity],p_sat_kPa:['Evaporating pressure','kPa abs',0.000001,Infinity],Q0_kW:['Known net cooling duty','kW',0.000001,Infinity]},desc:'Integrated flooded evaporator and local liquid separator, net-flow model. Internal circulation rate is not determined by net duty.'},
 pressure_regulator:{name:'Vapor pressure regulator',short:'PR',group:'Pressure',ins:['in'],outs:['out'],params:{p_out_kPa:['Outlet pressure','kPa abs',0.000001,Infinity]},desc:'Isenthalpic vapor throttling to the downstream lower evaporating pressure.'},
 receiver:{name:'Liquid receiver',short:'LR',group:'Flow topology',ins:['in'],outs:['out'],params:{},desc:'Liquid vessel'}
};
const GP={p_kPa:['Pressure','kPa abs',0.000001,Infinity],T_C:['Temperature','°C',-273.149,Infinity],x:['Vapor quality','–',0,1],m_dot:['Mass flow','kg/s',0,Infinity]};
const GW=1280,GH=860,NW=180,NH=112,GRID=20;
const gBlank=()=>({version:1,nodes:[],links:[]});
const gClone=o=>JSON.parse(JSON.stringify(o));
const gSnap=v=>Math.round(v/GRID)*GRID;
const gClamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const gPos=(x,y)=>({x:gClamp(gSnap(x),40,GW-NW-40),y:gClamp(gSnap(y),40,Math.floor((GH-NH-40)/20)*20)});
const gId=(prefix,items)=>{let i=1;while(items.some(x=>x.id===prefix+i))i++;return prefix+i};
function gParams(raw,spec){const o={};for(const [k,p] of Object.entries(spec)){const v=raw?.[k];if(typeof v==='number'&&Number.isFinite(v)&&v>=p[2]&&v<=p[3])o[k]=v}return o}
function gPort(g,end,dir){const n=g.nodes.find(n=>n.id===end?.node);return !!n&&(dir==='out'?GD[n.type].outs:GD[n.type].ins).includes(end?.port)}
const gEndEq=(a,b)=>a.node===b.node&&a.port===b.port;
function gLinkError(g,from,to){
 if(!gPort(g,from,'out')||!gPort(g,to,'in'))return 'Connect an outlet to an inlet.';
 if(from.node===to.node)return 'A component cannot connect to itself.';
 if(g.links.some(l=>gEndEq(l.from,from)))return 'This outlet already has a stream. Add a splitter for branches.';
 if(g.links.some(l=>gEndEq(l.to,to)))return 'This inlet already has a stream. Add a mixer for branches.';
 return '';
}
function gNormalize(raw){
 const g=gBlank();if(!raw||!Array.isArray(raw.nodes)||!Array.isArray(raw.links))return g;
 for(const item of raw.nodes.slice(0,60)){
  if(!item||!Object.hasOwn(GD,item.type)||typeof item.id!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,40}$/.test(item.id)||g.nodes.some(n=>n.id===item.id))continue;
  g.nodes.push({id:item.id,type:item.type,name:String(item.name||GD[item.type].name).slice(0,70),...gPos(Number.isFinite(item.x)?item.x:100,Number.isFinite(item.y)?item.y:100),flip:item.flip===true,params:gParams(item.params,GD[item.type].params)});
 }
 for(const l of raw.links.slice(0,120)){
  if(!l||typeof l.id!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,40}$/.test(l.id)||g.links.some(x=>x.id===l.id)||gLinkError(g,l.from,l.to))continue;
  g.links.push({id:l.id,name:String(l.name||l.id).slice(0,70),from:{node:l.from.node,port:l.from.port},to:{node:l.to.node,port:l.to.port},params:gParams(l.params,GP)});
 }
 return g;
}
function gValidate(g){
 const missing=[];for(const n of g.nodes){
  for(const p of GD[n.type].ins)if(!g.links.some(l=>gEndEq(l.to,{node:n.id,port:p})))missing.push({node:n.id,port:p,dir:'in'});
  for(const p of GD[n.type].outs)if(!g.links.some(l=>gEndEq(l.from,{node:n.id,port:p})))missing.push({node:n.id,port:p,dir:'out'});
 }
 const seen=new Set();const visit=id=>{if(seen.has(id))return;seen.add(id);for(const l of g.links){if(l.from.node===id)visit(l.to.node)}};
 const reverse=new Set();const back=id=>{if(reverse.has(id))return;reverse.add(id);for(const l of g.links){if(l.to.node===id)back(l.from.node)}};
 if(g.nodes.length){visit(g.nodes[0].id);back(g.nodes[0].id)}
 const connected=!!g.nodes.length&&seen.size===g.nodes.length&&reverse.size===g.nodes.length;
 return {missing,connected,closed:!!g.nodes.length&&!missing.length&&connected};
}
function gRectFree(g,x,y,except=null){return g.nodes.every(n=>n.id===except||x+NW+20<=n.x||n.x+NW+20<=x||y+NH+20<=n.y||n.y+NH+20<=y)}
function gSlot(g,x,y,except=null){const p=gPos(x,y);if(gRectFree(g,p.x,p.y,except))return p;let best=null,dist=Infinity;for(let y=40;y<=GH-NH-40;y+=20)for(let x=40;x<=GW-NW-40;x+=20)if(gRectFree(g,x,y,except)){let d=(x-p.x)**2+(y-p.y)**2;if(d<dist){best={x,y};dist=d}}return best}
const gPortY=(n,i)=>n===1?60:n===2?40+i*40:n===3?20+i*40:20+i*20;
function gAnchor(g,end,dir){const n=g.nodes.find(n=>n.id===end.node);if(!n)return null;const ports=dir==='in'?GD[n.type].ins:GD[n.type].outs;const i=ports.indexOf(end.port);if(i<0)return null;const right=(dir==='out')!==!!n.flip;return {x:n.x+(right?NW:0),y:n.y+gPortY(ports.length,i),side:right?1:-1}}
const gSegment=(ax,ay,bx,by)=>{const a=ax+','+ay,b=bx+','+by;return a<b?a+'|'+b:b+'|'+a};
function gRoute(g,l,occupied=new Set()){
 const a=gAnchor(g,l.from,'out'),b=gAnchor(g,l.to,'in');if(!a||!b)return [];
 const s={x:a.x+a.side*20,y:a.y},t={x:b.x+b.side*20,y:b.y};const cols=GW/GRID+1,rows=GH/GRID+1,key=(x,y)=>y*cols+x;
 const sx=s.x/GRID,sy=s.y/GRID,tx=t.x/GRID,ty=t.y/GRID,start=key(sx,sy),goal=key(tx,ty);
 const forbidden=(x,y)=>g.nodes.some(n=>x>n.x-12&&x<n.x+NW+12&&y>n.y-12&&y<n.y+NH+12);
 const parent=new Int32Array(cols*rows);parent.fill(-2);parent[start]=-1;
 const q=[start];for(let i=0;i<q.length&&parent[goal]===-2;i++){const k=q[i],x=k%cols,y=Math.floor(k/cols);for(const [dx,dy] of [[1,0],[0,1],[0,-1],[-1,0]]){const nx=x+dx,ny=y+dy;if(nx<1||ny<1||nx>=cols-1||ny>=rows-1)continue;const nk=key(nx,ny);if(parent[nk]!==-2||(nk!==goal&&forbidden(nx*GRID,ny*GRID))||occupied.has(gSegment(x*GRID,y*GRID,nx*GRID,ny*GRID)))continue;parent[nk]=k;q.push(nk)}}
 let middle=[];
 if(parent[goal]!==-2){for(let k=goal;k!==-1;k=parent[k])middle.push({x:(k%cols)*GRID,y:Math.floor(k/cols)*GRID});middle.reverse()}
 else{if(occupied.size)return gRoute(g,l);const y=Math.min(s.y,t.y)>80?Math.min(s.y,t.y)-60:Math.max(s.y,t.y)+60;middle=[s,{x:s.x,y},{x:t.x,y},t]}
 const pts=[a,...middle,b];return pts.filter((p,i)=>i===0||i===pts.length-1||!((pts[i-1].x===p.x&&p.x===pts[i+1].x)||(pts[i-1].y===p.y&&p.y===pts[i+1].y)));
}
function gRouteAll(g){
 const occupied=new Set(),routes=new Map();
 for(const l of g.links){const pts=gRoute(g,l,occupied);routes.set(l.id,pts);for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],dx=Math.sign(b.x-a.x)*GRID,dy=Math.sign(b.y-a.y)*GRID;let x=a.x,y=a.y;while(x!==b.x||y!==b.y){const nx=x+dx,ny=y+dy;occupied.add(gSegment(x,y,nx,ny));x=nx;y=ny}}}
 return routes;
}
const SB_EXAMPLES=Object.freeze({
 simple:{title:'OTH 01 · Single-stage loop',fluid:'R717'},
 subcooled:{title:'OTH 02 · Single-stage + subcooler',fluid:'R717'},
 ihx:{title:'OTH 03 · Internal heat exchanger',fluid:'R717'},
 'two-stage':{title:'OTH 04 · Two-stage compression',fluid:'R717'},
 flash:{title:'OTH 05 · Flash separator + mixer',fluid:'R717'},
 flash_complete:{title:'OTH 06 · Complete flash intercooling',fluid:'R717'},
 adv01:{title:'Advanced 01 · Two flooded evaporators',fluid:'R717'},
 adv02:{title:'Advanced 02 · Two direct evaporators',fluid:'R717'},
 adv03:{title:'Advanced 03 · Complete flash intercooling',fluid:'R717'},
 adv03b:{title:'Advanced 03b · No external intercooler',fluid:'R717'},
 adv04:{title:'Advanced 04 · Vapor pressure regulation',fluid:'R134a'},
 adv05:{title:'Advanced 05 · Direct + flooded evaporators',fluid:'R717'}
});
function sbExampleProject(name){
 const ex=SB_EXAMPLES[name];if(!Object.hasOwn(SB_EXAMPLES,name))return null;
 return {app:'Ciklon',format:1,title:ex.title,fluid:ex.fluid,ref:'IIR',unit:'bar',
  note:'',states:[],conns:[],isobars:[],results:[],workspace:'system',system:gTemplate(name)};
}
function acTemplate(name){
 if(name==='adv03'||name==='adv03b'){
  const g=gTemplate('flash_complete');
  g.nodes.find(n=>n.id==='C1').params.T_sat_C=-30;
  g.nodes.find(n=>n.id==='C5').params.V_m3h=300;
  g.nodes.find(n=>n.id==='C6').params.T_sat_C=40;
  for(const n of g.nodes.filter(n=>['intercooler','subcooler'].includes(n.type)))n.params.T_out_C=34;
  if(name==='adv03b'){
   g.nodes=g.nodes.filter(n=>n.id!=='C3');g.links=g.links.filter(l=>l.from.node!=='C3');
   const l=g.links.find(l=>l.to.node==='C3');l.to={node:'C4',port:'vapor_in'};
  }return g;
 }
 const g=gBlank(),add=(id,type,x,y,params={},flip=false,label)=>{g.nodes.push({id,type,name:label||GD[type].name,x,y,params,flip});return id},
 link=(f,t,fp='out',tp='in')=>{const i=g.links.length+1;g.links.push({id:'L'+i,name:'S'+i,from:{node:f,port:fp},to:{node:t,port:tp},params:{}})};
 if(['adv01','adv02','adv05'].includes(name)){
  const t2={adv01:-40,adv02:-30,adv05:-20}[name],q1=name==='adv05'?75:85,q2=name==='adv05'?120:100,tc=name==='adv02'?30:40,sub={adv01:5,adv02:2,adv05:12}[name];
  add('HP','compressor',660,60,{eta_is:1},false,'HP compressor');add('CD','condenser',940,60,{T_sat_C:tc},true);
  add('HS','splitter',80,60,{},false,'Condenser liquid split');add('FV','valve',340,260,{},false,'Flash valve');
  add('TK','coil_intercooler',660,260,{T_sat_C:-10,T_coil_out_C:sub},false,'Coil intercooler');
  add('LS','splitter',80,260,{},true,'Subcooled liquid split');
  add('V1','valve',80,480,{},false,'Expansion valve 1');add('V2','valve',80,660,{},false,'Expansion valve 2');
  add('E1',name==='adv01'?'flooded_evaporator':'evaporator',340,480,{T_sat_C:-40,Q0_kW:q1},false,'Evaporator 1');
  add('E2',name==='adv02'?'evaporator':'flooded_evaporator',340,660,{T_sat_C:t2,Q0_kW:q2},false,'Evaporator 2');
  add('LP1','compressor',660,480,{eta_is:1},false,'LP compressor 1');add('LP2','compressor',660,660,{eta_is:1},false,'LP compressor 2');
  link('TK','HP','vapor');link('HP','CD');link('CD','HS');link('HS','TK','out_1','coil_in');link('HS','FV','out_2');link('FV','TK','out','flash_in');link('TK','LS','coil_out');
  link('LS','V1','out_1');link('LS','V2','out_2');link('V1','E1');link('V2','E2');link('E1','LP1');link('E2','LP2');link('LP1','TK','out','vapor_1');link('LP2','TK','out','vapor_2');
 }else if(name==='adv04'){
  add('HP','compressor',940,60,{eta_is:1},true,'HP compressor');add('CD','condenser',660,60,{T_sat_C:30},true);add('SC','subcooler',340,60,{T_out_C:24},true);
  add('FV','valve',80,60,{},true,'Flash valve');add('SEP','separator',80,260,{T_sat_C:0},false);
  add('HM','mixer',940,260,{},true,'HP suction mixer');add('LP','compressor',660,260,{eta_is:1},false,'LP compressor');
  add('LS','splitter',80,440,{},false,'Separator liquid split');
  add('V1','valve',340,440,{},false,'Expansion valve 1');add('V2','valve',340,660,{},false,'Expansion valve 2');
  add('E1','evaporator',660,440,{T_sat_C:-20,Q0_kW:50},false,'Evaporator 1');add('E2','evaporator',660,660,{T_sat_C:-30,Q0_kW:105},false,'Evaporator 2');
  add('PR','pressure_regulator',940,440,{},false);add('LM','mixer',940,660,{},true,'LP suction mixer');
  link('HP','CD');link('CD','SC');link('SC','FV');link('FV','SEP');link('SEP','HM','vapor','in_2');link('HM','HP');
  link('SEP','LS','liquid');link('LS','V1','out_1');link('LS','V2','out_2');link('V1','E1');link('V2','E2');
  link('E1','PR');link('PR','LM','out','in_1');link('E2','LM','out','in_2');link('LM','LP');link('LP','HM','out','in_1');
 }
 return g;
}

function gTemplate(name){
 if(name.startsWith('adv'))return acTemplate(name);
 const g=gBlank(),add=(id,type,x,y,params={},flip=false)=>{g.nodes.push({id,type,name:GD[type].name,x,y,params,flip});return id},
 link=(f,t,fp='out',tp='in')=>{const i=g.links.length+1;g.links.push({id:'L'+i,name:'S'+i,from:{node:f,port:fp},to:{node:t,port:tp},params:{}})};
 if(name==='simple'){
  add('C1','compressor',100,180,{eta_is:1});add('C2','condenser',780,180,{T_sat_C:30,subcool_K:0});add('C3','valve',780,500,{},true);add('C4','evaporator',100,500,{T_sat_C:-10,superheat_K:0},true);
  link('C1','C2');link('C2','C3');link('C3','C4');link('C4','C1');
 }else if(name==='subcooled'){
  add('C1','compressor',100,160,{eta_is:1});add('C2','condenser',780,160,{T_sat_C:30,subcool_K:0});add('C5','subcooler',780,380,{T_out_C:20},true);add('C3','valve',780,640,{},true);add('C4','evaporator',100,640,{T_sat_C:-10,superheat_K:0},true);
  link('C1','C2');link('C2','C5');link('C5','C3');link('C3','C4');link('C4','C1');
 }else if(name==='ihx'){
  add('C1','compressor',700,100,{eta_is:1});add('C2','condenser',980,100,{T_sat_C:30,subcool_K:0});add('C3','exchanger',620,360,{T_cold_out_C:30},true);add('C4','valve',300,360,{},true);add('C5','evaporator',300,620,{T_sat_C:-10,superheat_K:0});
  link('C5','C3','out','cold_in');link('C3','C1','cold_out','in');link('C1','C2');link('C2','C3','out','hot_in');link('C3','C4','hot_out','in');link('C4','C5');
 }else if(name==='two-stage'){
  add('C1','compressor',80,100,{eta_is:1});add('C2','intercooler',340,100,{T_out_C:26});add('C3','compressor',600,100,{eta_is:1});add('C4','condenser',860,100,{T_sat_C:30,subcool_K:0});
  add('C5','subcooler',860,480,{T_out_C:26},true);add('C6','valve',500,480,{},true);add('C7','evaporator',100,480,{T_sat_C:-40,superheat_K:0},true);
  link('C1','C2');link('C2','C3');link('C3','C4');link('C4','C5');link('C5','C6');link('C6','C7');link('C7','C1');
 }else if(name==='flash_complete'){
  add('C1','evaporator',60,620,{T_sat_C:-40,superheat_K:0});add('C2','compressor',340,620,{eta_is:1});add('C3','intercooler',620,620,{T_out_C:26});add('C4','flash_intercooler',900,380);
  add('C5','compressor',900,100,{eta_is:1},true);add('C6','condenser',620,100,{T_sat_C:30},true);add('C7','subcooler',340,100,{T_out_C:26},true);add('C8','valve',60,100,{},true);add('C9','valve',60,380,{},true);
  link('C1','C2');link('C2','C3');link('C3','C4','out','vapor_in');link('C4','C5','vapor');link('C5','C6');link('C6','C7');link('C7','C8');link('C8','C4','out','liquid_in');link('C4','C9','liquid');link('C9','C1');
 }else if(name==='flash'){
  add('C1','evaporator',60,620,{T_sat_C:-40,superheat_K:0});add('C2','compressor',340,620,{eta_is:1});add('C3','intercooler',620,620,{T_out_C:26});add('C4','mixer',900,620);
  add('C5','compressor',900,340,{eta_is:1});add('C6','condenser',620,100,{T_sat_C:30},true);add('C7','subcooler',340,100,{T_out_C:26},true);add('C8','valve',60,100,{},true);add('C9','separator',340,340);add('C10','valve',60,340);
  link('C1','C2');link('C2','C3');link('C3','C4','out','in_1');link('C4','C5');link('C5','C6');link('C6','C7');link('C7','C8');link('C8','C9');link('C9','C4','vapor','in_2');link('C9','C10','liquid','in');link('C10','C1');
 }
 return g;
}

/* Iteration 09: deterministic graph → cycle compiler, independent of CoolProp/DOM.
   Temperatures specify dew at evaporator and bubble at condenser; pressures are checks.
   Scope: one simple subcritical closed loop with optional external subcooler. */
function ccStable(v){if(Array.isArray(v))return '['+v.map(ccStable).join(',')+']';if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+ccStable(v[k])).join(',')+'}';return JSON.stringify(v)}
function ccGraphSignature(g,settings){return ccStable({fluid:settings.fluid,ref:settings.ref,unit:settings.unit,nodes:g.nodes.map(({id,type,params})=>({id,type,params})).sort((a,b)=>a.id.localeCompare(b.id)),links:g.links.map(({id,from,to,params})=>({id,from,to,params})).sort((a,b)=>a.id.localeCompare(b.id))})}
function ccCycleSignature(c){return ccStable({states:c.states.map(({id,label,pair,a,b})=>({id,label,pair,a,b})),conns:c.conns.map(({a,b,accounting})=>({a,b,...(accounting===true?{accounting:true}:{})})),results:c.results.map(({name,expr,unit})=>({name,expr,unit}))})}
const ccNum=n=>String(Number(n.toPrecision(12)));
function ccPlan09(g){
 const errors=[],assumptions=['Steady flow · one refrigerant · no pressure losses.','Evaporator saturation temperature = dew point; condenser = bubble point.','Adiabatic compression; isenthalpic expansion.'];
 const bad=(message,node)=>errors.push({message,...(node?{node}: {})});
 if(!g.nodes.length){bad('Place the four required components or load Single-stage loop.');return {ok:false,errors}}
 const supported=['compressor','condenser','valve','evaporator','subcooler'];
 for(const n of g.nodes)if(!supported.includes(n.type))bad(GD[n.type].name+' is not supported by the single-stage compiler yet.',n.id);
 const by=type=>g.nodes.filter(n=>n.type===type);
 for(const t of supported.slice(0,4))if(by(t).length!==1)bad('Exactly one '+GD[t].name.toLowerCase()+' is required.',by(t)[0]?.id);
 if(by('subcooler').length>1)bad('At most one external subcooler is supported.',by('subcooler')[0].id);
 const topology=gValidate(g);if(!topology.closed){bad(topology.missing.length?topology.missing.length+' unconnected ports. Close the refrigerant loop first.':'All equipment must belong to one directed closed loop.');}
 if(errors.length)return {ok:false,errors};
 const ev=by('evaporator')[0],cp=by('compressor')[0],cd=by('condenser')[0],xv=by('valve')[0],sc=by('subcooler')[0];
 const order=[ev,cp,cd,...(sc?[sc]:[]),xv],links=[];
 for(let i=0;i<order.length;i++){
  const a=order[i],b=order[(i+1)%order.length],l=g.links.find(l=>l.from.node===a.id&&l.from.port==='out'&&l.to.node===b.id&&l.to.port==='in');
  if(!l)bad('Expected '+a.name+' outlet → '+b.name+' inlet. The supported cycle order is evaporator → compressor → condenser → optional subcooler → valve.',a.id);
  else links.push(l);
 }
 if(errors.length)return {ok:false,errors};
 const te=ev.params.T_sat_C,tc=cd.params.T_sat_C,sh=ev.params.superheat_K??0,sub=cd.params.subcool_K??0,eta=cp.params.eta_is??1,tsc=sc?.params.T_out_C;
 if(!Number.isFinite(te))bad('Set evaporating temperature (°C) in the evaporator inspector.',ev.id);
 if(!Number.isFinite(tc))bad('Set condensing temperature (°C) in the condenser inspector.',cd.id);
 if(Number.isFinite(te)&&Number.isFinite(tc)&&tc<=te)bad('Condensing temperature must exceed evaporating temperature.',cd.id);
 if(!Number.isFinite(sh)||sh<0)bad('Superheat must be nonnegative.',ev.id);
 if(!Number.isFinite(sub)||sub<0||tc-sub<=-273.15)bad('Invalid condenser subcooling.',cd.id);
 if(!Number.isFinite(eta)||eta<=0||eta>1)bad('Isentropic efficiency must be greater than zero and at most one.',cp.id);
 if(sc&&!Number.isFinite(tsc))bad('Set the external subcooler outlet temperature (°C).',sc.id);
 if(sc&&Number.isFinite(tsc)&&Number.isFinite(tc)&&tsc>=tc-sub)bad('Subcooler outlet temperature must be below the condenser outlet temperature.',sc.id);
 if(cp.params.eta_is===undefined)assumptions.push('Compressor efficiency unspecified: ideal η = 1.');
 if(ev.params.superheat_K===undefined)assumptions.push('Evaporator superheat unspecified: 0 K.');
 if(cd.params.subcool_K===undefined)assumptions.push('Condenser subcooling unspecified: 0 K.');
 const flows=links.filter(l=>l.params.m_dot!==undefined).map(l=>({id:l.id,value:l.params.m_dot,name:l.name}));
 let flow=null;
 if(flows.length){flow=flows[0].value;if(!Number.isFinite(flow)||flow<=0)bad('Mass flow must be positive in a working cycle.');for(const f of flows)if(!Number.isFinite(f.value)||Math.abs(f.value-flow)>Math.max(1e-8,Math.abs(flow)*.001))bad('Conflicting mass-flow specifications ('+f.name+'). One series loop has one mass flow.');}
 if(errors.length)return {ok:false,errors};
 if(flow===null)assumptions.push('No mass flow specified: results are reported per kg of refrigerant.');
 else assumptions.push('Mass flow specified: '+ccNum(flow)+' kg/s, constant around the loop.');
 const n=order.length,states=[],map={},devMap={},checks=[];
 const state=(id,label,pair,a,b)=>{states.push({id,label:String(label),pair,a:String(a),b:String(b)});return id};
 const high='psat('+ccNum(tc)+',0)',low='psat('+ccNum(te)+',1)';
 if(sh===0)state(1,1,'TQ',ccNum(te),'1');else state(1,1,'PT',low,ccNum(te+sh));
 if(sub===0)state(3,3,'TQ',ccNum(tc),'0');else state(3,3,'PT',high,ccNum(tc-sub));
 if(eta===1)state(2,2,'PS','p3','s1');else{
  state(n+1,'2s','PS','p3','s1');
  state(2,2,'PH','p3','h1+(h2s-h1)/'+ccNum(eta));
 }
 if(sc)state(4,4,'PT','p3',ccNum(tsc));
 state(n,n,'PH','p1','h'+(n-1));
 states.sort((a,b)=>a.id-b.id);
 const conns=[],results=[
 {name:'q0',expr:'h1-h'+n,unit:'kJ/kg'},
 {name:'w',expr:'h2-h1',unit:'kJ/kg'},
 {name:'qc',expr:'h2-h3',unit:'kJ/kg'},
 ...(sc?[{name:'qsub',expr:'h3-h4',unit:'kJ/kg'}]:[]),
 {name:'COP',expr:'q0/w',unit:'–'},
 {name:'T_out',expr:'t2',unit:'°C'},
 {name:'balance',expr:'q0+w-qc'+(sc?'-qsub':''),unit:'kJ/kg'}
 ];
 if(flow!==null)results.push({name:'Q0_kW',expr:ccNum(flow)+'*q0',unit:'kW'},{name:'W_kW',expr:ccNum(flow)+'*w',unit:'kW'},{name:'Qc_kW',expr:ccNum(flow)+'*(qc'+(sc?'+qsub':'')+')',unit:'kW'});
 for(let i=0;i<n;i++){
  const l=links[i],id=i+1,next=(i+1)%n+1;map[l.id]=id;devMap[order[(i+1)%n].id]={in:id,out:next};conns.push({a:id,b:next});
  for(const prop of ['p_kPa','T_C','x'])if(l.params[prop]!==undefined)checks.push({id,property:prop,expected:l.params[prop],source:l.name});
 }
 if(cp.params.p_out_kPa!==undefined)checks.push({id:2,property:'p_kPa',expected:cp.params.p_out_kPa,source:cp.name+' discharge pressure'});
 if(xv.params.p_out_kPa!==undefined)checks.push({id:n,property:'p_kPa',expected:xv.params.p_out_kPa,source:xv.name+' outlet pressure'});
 if(checks.length)assumptions.push('Additional known P/T/quality values are checked for consistency, not used as independent solver constraints.');
 return {ok:true,errors:[],kind:sc?'Single-stage with external subcooler':'Single-stage vapor compression',states,conns,results,map,devMap,checks,assumptions,parameters:{te,tc,sh,sub,eta,flow,sc:!!sc,tsc:tsc??null}};
}
function ccVerify09(plan,solved,results){
 const errors=[],checks=[];const by=id=>solved.find(s=>s.id===id),value=name=>results.find(r=>r.name===name)?.val;
 const check=(name,pass,detail)=>{checks.push({name,pass,detail});if(!pass)errors.push(name+(detail?' · '+detail:''))};
 for(const s of solved)check('State '+s.label,s.status==='ok'&&['p','T','h','s','v'].every(k=>Number.isFinite(s[k]))&&s.p>0&&s.T>-273.15&&s.v>0,s.status==='ok'?'':s.msg||'not solved');
 for(const r of results)check('Formula '+r.name,Number.isFinite(r.val)&&!r.err,r.err||'');
 if(errors.length)return {ok:false,errors,checks};
 const a=by(1),b=by(2),c=by(3),d=by(plan.conns.length),eta=plan.parameters.eta;
 check('Positive pressure lift',b.p>a.p,'');
 check('Equal high- and low-side pressures',Math.abs(b.p-c.p)<=Math.max(.001,1e-5*c.p)&&Math.abs(d.p-a.p)<=Math.max(.001,1e-5*a.p),'');
 check('Positive cooling, compressor work and heat rejection',value('q0')>0&&value('w')>0&&value('qc')>0&&value('COP')>0,'');
 check('Throttle enthalpy equality',Math.abs(d.h-by(plan.conns.length-1).h)<.02,'');
 check('Cycle energy balance',Math.abs(value('balance'))<.02,'');
 check('Compression entropy',eta===1?Math.abs(b.s-a.s)<1e-5:b.s>=a.s-1e-5,'');
 if(eta!==1){const is=solved.find(s=>s.label==='2s');check('Isentropic efficiency relation',!!is&&Math.abs((is.h-a.h)/(b.h-a.h)-eta)<1e-6,'');}
 if(plan.parameters.sc)check('External subcooler extracts heat',value('qsub')>0,'');
 for(const k of plan.checks){const s=by(k.id),actual=k.property==='p_kPa'?s.p:k.property==='T_C'?s.T:s.x;
 const tol=k.property==='p_kPa'?Math.max(.2,Math.abs(k.expected)*.005):k.property==='T_C'?.15:.001;
 check(k.source+' · '+k.property,Number.isFinite(actual)&&Math.abs(actual-k.expected)<=tol,'expected '+ccNum(k.expected)+', got '+(Number.isFinite(actual)?ccNum(actual):'undefined'));
 }
 return {ok:errors.length===0,errors,checks};
}

/* Iteration 10: constraint resolution on a single series refrigerant circuit.
   Multi-port HX is two independent channels (same flow), not a mixer.
   Build pressure equality domains, resolve pressure sources, then emit state equations. */
function ncPlan(g,settings={unit:'bar'}){
 const errors=[],assumptions=['Steady series mass flow · one refrigerant · zero pressure losses.','Evaporation uses dew-point saturation; condensation uses bubble-point saturation.','Compressor is adiabatic; valve is isenthalpic.'];
 const bad=(message,node)=>errors.push({message,...(node?{node}: {})}),by=t=>g.nodes.filter(n=>n.type===t),get=id=>g.nodes.find(n=>n.id===id);
 const allowed=['compressor','condenser','valve','evaporator','subcooler','intercooler','exchanger'];
 if(!g.nodes.length)return {ok:false,errors:[{message:'Add equipment or choose a system example.'}]};
 for(const n of g.nodes)if(!allowed.includes(n.type))bad(GD[n.type].name+' needs the branched-flow solver (next iteration).',n.id);
 for(const t of ['evaporator','condenser','valve'])if(by(t).length!==1)bad('Exactly one '+GD[t].name.toLowerCase()+' is required.',by(t)[0]?.id);
 if(by('compressor').length<1||by('compressor').length>2)bad('One or two compressors are supported.');
 if(by('exchanger').length>1)bad('At most one internal heat exchanger is supported.');
 if(by('subcooler').length>1||by('intercooler').length>1)bad('At most one subcooler and one intercooler are supported.');
 const gv=gValidate(g);if(!gv.closed)bad(gv.missing.length?gv.missing.length+' open ports. Close the refrigerant loop.':'Equipment must make one closed refrigerant network.');
 if(errors.length)return {ok:false,errors};
 const ev=by('evaporator')[0],cd=by('condenser')[0],xv=by('valve')[0];
 const first=g.links.find(l=>l.from.node===ev.id&&l.from.port==='out');
 const route=[],steps=[],visited=new Set();
 let l=first;
 while(l&&!visited.has(l.id)){
  visited.add(l.id);route.push(l);
  const node=get(l.to.node),port=l.to.port,out=node.type==='exchanger'?(port==='hot_in'?'hot_out':'cold_out'):'out';
  steps.push({node,port,outPort:out,input:route.length,output:route.length+1});
  l=g.links.find(x=>x.from.node===node.id&&x.from.port===out);
 }
 if(!l||l.id!==first.id||visited.size!==g.links.length){bad('Refrigerant channels must form one series circuit; parallel branches are not supported.');return {ok:false,errors}}
 const n=route.length;steps.at(-1).output=1;
 const cond=steps.find(s=>s.node.type==='condenser'),evap=steps.at(-1),comps=steps.filter(s=>s.node.type==='compressor'),valve=steps.find(s=>s.node.type==='valve'),hxHot=steps.find(s=>s.node.type==='exchanger'&&s.port==='hot_in'),hxCold=steps.find(s=>s.node.type==='exchanger'&&s.port==='cold_in');
 const iCond=steps.indexOf(cond),iValve=steps.indexOf(valve);
 if(evap.node.type!=='evaporator'||iCond>=iValve||comps.some(s=>steps.indexOf(s)>=iCond))bad('Expected compression(s) → condensation → expansion → evaporation.');
 if(steps.some(s=>s.node.type==='intercooler'&&!(comps.length===2&&steps.indexOf(s)>steps.indexOf(comps[0])&&steps.indexOf(s)<steps.indexOf(comps[1]))))bad('An intercooler must be between two compressors.');
 if(steps.some(s=>s.node.type==='subcooler'&&!(steps.indexOf(s)>iCond&&steps.indexOf(s)<iValve)))bad('A subcooler must be between condenser and valve.');
 if(hxHot&&hxCold&&!(steps.indexOf(hxHot)>iCond&&steps.indexOf(hxHot)<iValve&&steps.indexOf(hxCold)<steps.indexOf(comps[0])))bad('Connect HX hot side after condenser and cold side before first compressor.');
 if(errors.length)return {ok:false,errors};
 const unitFactor={bar:100,kPa:1,MPa:1000}[settings.unit]||100;
 const num=ccNum,ref=(p,id)=>p+id;
 // Union pressure-equal state variables across all isobaric components/channels.
 const parent=Array.from({length:n+1},(_,i)=>i);
 const root=i=>parent[i]===i?i:(parent[i]=root(parent[i]));
 for(const s of steps)if(!['compressor','valve'].includes(s.node.type))parent[root(s.input)]=root(s.output);
 const groups={};for(let i=1;i<=n;i++){const r=root(i);(groups[r]??={id:r,ids:[],known:[],anchors:[]}).ids.push(i)}
 const group=i=>groups[root(i)];
 const gl=group(1),gh=group(cond.output);
 if(gl===gh||Object.keys(groups).length!==comps.length+1){bad('Pressure domains are inconsistent with the intended compression/expansion stages.');return {ok:false,errors}}
 const pressureKnown=(id,value,source)=>{if(value!==undefined){if(!(Number.isFinite(value)&&value>0))bad('Invalid absolute pressure: '+source);else group(id).known.push({id,value,source})}};
 for(let i=1;i<=n;i++)pressureKnown(i,route[i-1].params.p_kPa,route[i-1].name);
 pressureKnown(evap.output,ev.params.p_sat_kPa,ev.name+' saturation pressure');pressureKnown(cond.output,cd.params.p_sat_kPa,cd.name+' saturation pressure');
 for(const s of [...comps,valve])pressureKnown(s.output,s.node.params.p_out_kPa,s.node.name+' outlet');
 for(const gr of Object.values(groups))if(gr.known.length>1){const a=gr.known[0];if(gr.known.some(k=>Math.abs(k.value-a.value)>Math.max(.2,a.value*.005)))bad('Conflicting pressure inputs in the same isobaric domain: '+gr.known.map(k=>k.source).join(', '))}
 // Each outer domain anchored by a saturation state, either temperature or pressure specified.
 const outer=(gr,s,quality,delta)=>{
  const p=s.node.params,k=gr.known[0],outlet=route[s.output-1].params.T_C,T=Number.isFinite(p.T_sat_C)?p.T_sat_C:(!k&&Number.isFinite(outlet)?outlet-delta:undefined);gr.anchor=s.output;gr.satT=T;gr.quality=quality;gr.delta=delta;
  if(Number.isFinite(T)){if(T<=-273.15||T+delta<=-273.15)bad('Invalid saturation or outlet temperature.',s.node.id);gr.source='temperature';gr.expr='psat('+num(T)+','+quality+')';if(p.T_sat_C===undefined)assumptions.push(s.node.name+': saturation temperature inferred from outlet temperature and superheat/subcooling.')}
  else if(k){gr.source='pressure';gr.expr=num(k.value/unitFactor)}
  else bad('Specify saturation temperature or absolute pressure on a stream in this pressure domain.',s.node.id);
 };
 const sh=ev.params.superheat_K??0,sub=cd.params.subcool_K??0;
 if(sh<0||sub<0)bad('Superheat/subcooling must be nonnegative.');
 outer(gl,evap,1,sh);outer(gh,cond,0,-sub);
 if(Number.isFinite(gl.satT)&&Number.isFinite(gh.satT)&&gh.satT<=gl.satT)bad('Condensing saturation temperature must exceed evaporating saturation temperature.',cd.id);
 if(comps.length===2){
  const mid=group(comps[0].output);
  if(mid===gl||mid===gh||group(comps[1].input)!==mid||group(comps[1].output)!==gh||group(comps[0].input)!==gl)bad('Could not identify an independent intermediate pressure domain.');
  else{mid.anchor=comps[0].output;mid.source=mid.known.length?'pressure':'geometric-mean';mid.expr=mid.known.length?num(mid.known[0].value/unitFactor):'sqrt(p'+gl.anchor+'*p'+gh.anchor+')';assumptions.push(mid.source==='pressure'?'Intermediate pressure fixed by known pressure input.':'Intermediate pressure uses geometric mean of low/high pressures (equal pressure ratio).')}
 }
 if(errors.length)return {ok:false,errors};
 const states=[],conns=[],map={},devMap={},checks=[],components=[],duties=[];
 const state=(id,label,pair,a,b)=>{states.push({id,label:String(label),pair,a:String(a),b:String(b)});return String(label)};
 let nextAux=n+1,aux=(label,pair,a,b)=>state(nextAux++,label,pair,a,b);
 const P=id=>'p'+group(id).anchor;
 const h=id=>'h'+id,t=id=>'t'+id;
 const outletT=s=>s.node.params.T_out_C??route[s.output-1].params.T_C;
 function emitOuter(gr){
  const id=gr.anchor,x=gr.quality,d=gr.delta;
  if(gr.source==='temperature'){if(d===0)state(id,id,'TQ',num(gr.satT),x);else state(id,id,'PT',gr.expr,num(gr.satT+d))}
  else if(d===0)state(id,id,'PQ',gr.expr,x);
  else{const tag=aux(id+'sat','PQ',gr.expr,x);state(id,id,'PT','p'+tag,'t'+tag+(d>=0?'+':'')+num(d))}
  assumptions.push((x===1?'Low':'High')+' pressure determined from '+(gr.source==='temperature'?'saturation temperature':'known pressure')+'.');
 }
 emitOuter(gl);emitOuter(gh);
 for(const s of steps){
  const {node,input,output}=s;const z={type:node.type,id:node.id,input,output,port:s.port};
  components.push(z);conns.push({a:input,b:output});map[route[input-1].id]=input;
  if(node.type==='exchanger'){const v=devMap[node.id]??(devMap[node.id]={channels:[]});v.channels.push({name:s.port.startsWith('hot')?'Hot':'Cold',in:input,out:output});continue}
  devMap[node.id]={in:input,out:output};
  if(node.type==='evaporator'||node.type==='condenser')continue;
  if(node.type==='compressor'){
   const eta=node.params.eta_is??1;z.eta=eta;
   if(!(eta>0&&eta<=1)){bad('Compressor efficiency must be in (0, 1].',node.id);continue}
   if(node.params.eta_is===undefined)assumptions.push(node.name+': unspecified efficiency → ideal η=1.');
   const gr=group(output),p=gr.anchor===output?gr.expr:P(output);
   if(eta===1)state(output,output,'PS',p,'s'+input);
   else{const tag=aux(output+'s','PS',p,'s'+input);z.auxLabel=tag;state(output,output,'PH','p'+tag,h(input)+'+(h'+tag+'-'+h(input)+')/'+num(eta))}
   if(node.params.W_kW!==undefined)duties.push({name:node.name+' input power',value:node.params.W_kW,expr:'('+h(output)+'-'+h(input)+')'});
   if(node.params.V_m3h!==undefined)duties.push({name:node.name+' theoretical suction volume',value:node.params.V_m3h,expr:'3600*v'+input,unit:'m³/h'});
  }else if(node.type==='valve')state(output,output,'PH',P(output),h(input));
  else if(node.type==='subcooler'||node.type==='intercooler'){
   const T=outletT(s);if(!Number.isFinite(T))bad('Specify outlet temperature on this device or its outlet stream.',node.id);else state(output,output,'PT',P(output),num(T));
  }
 }
 // Equal-flow adiabatic heat exchanger: one temperature or an enthalpy-based effectiveness constraint.
 if(hxHot&&hxCold){
  const a=hxHot,b=hxCold,pr=a.node.params,Th=pr.T_hot_out_C??route[a.output-1].params.T_C,Tc=pr.T_cold_out_C??route[b.output-1].params.T_C,eff=pr.effectiveness;
  const hotTarget=Number.isFinite(Th),coldTarget=Number.isFinite(Tc);
  if(eff!==undefined&&(hotTarget||coldTarget))bad('Choose either HX effectiveness OR a specified outlet temperature, not both.',a.node.id);
  else if(coldTarget){
   state(b.output,b.output,'PT',P(b.output),num(Tc));state(a.output,a.output,'PH',P(a.output),h(a.input)+'-('+h(b.output)+'-'+h(b.input)+')');
   if(hotTarget)checks.push({id:a.output,property:'T_C',expected:Th,source:a.node.name+' hot outlet'});
  }else if(hotTarget){state(a.output,a.output,'PT',P(a.output),num(Th));state(b.output,b.output,'PH',P(b.output),h(b.input)+'+('+h(a.input)+'-'+h(a.output)+')')}
  else if(Number.isFinite(eff)&&eff>=0&&eff<=1){
   const hm=aux('hxHotLimit','PT',P(a.input),t(b.input)),cm=aux('hxColdLimit','PT',P(b.input),t(a.input));
   const dq=num(eff)+'*min('+h(a.input)+'-h'+hm+',h'+cm+'-'+h(b.input)+')';
   state(a.output,a.output,'PH',P(a.output),h(a.input)+'-('+dq+')');
   state(b.output,b.output,'PH',P(b.output),h(b.input)+'+('+dq+')');
   assumptions.push('HX effectiveness = actual heat transfer / minimum enthalpy-limited maximum heat transfer (equal mass flow).');
  }else bad('Set one HX outlet temperature or effectiveness to resolve the energy balance.',a.node.id);
  assumptions.push('Internal heat exchanger is adiabatic to surroundings; hot/cold streams have identical mass flow and opposite heat transfer.');
 }
 if(errors.length)return {ok:false,errors};
 const results=[],res=(name,expr,unit)=>results.push({name,expr,unit});
 const gain=s=>h(s.output)+'-'+h(s.input),loss=s=>h(s.input)+'-'+h(s.output);
 const sum=ss=>ss.map(s=>'('+loss(s)+')').join('+')||'0';
 res('q0',gain(evap),'kJ/kg');res('w',comps.map(s=>'('+gain(s)+')').join('+'),'kJ/kg');res('qc',loss(cond),'kJ/kg');
 const sc=steps.filter(s=>s.node.type==='subcooler'),ic=steps.filter(s=>s.node.type==='intercooler');
 if(sc.length)res('qsub',sum(sc),'kJ/kg');if(ic.length)res('qic',sum(ic),'kJ/kg');
 if(hxHot)res('qHX',loss(hxHot),'kJ/kg');
 res('COP','q0/w','–');res('T_out',t(comps.at(-1).output),'°C');res('balance','q0+w-qc'+(sc.length?'-qsub':'')+(ic.length?'-qic':''),'kJ/kg');
 // Reference cycle for the OTH03 topology: remove IHX and compare dry-suction compression.
 if(hxHot&&comps.length===1&&!sc.length&&!ic.length){
  const eta=comps[0].node.params.eta_is??1;
  let label;if(eta===1)label=aux('2ref','PS',P(cond.output),'s'+evap.output);
  else{const l=aux('2refs','PS',P(cond.output),'s'+evap.output);label=aux('2ref','PH','p'+l,h(evap.output)+'+(h'+l+'-'+h(evap.output)+')/'+num(eta))}
  res('COP_ref','('+h(evap.output)+'-'+h(cond.output)+')/(h'+label+'-'+h(evap.output)+')','–');res('delta_COP','COP_ref-COP','–');res('drop_pct','100*delta_COP/COP_ref','%');
 }
 if(ev.params.Q0_kW!==undefined)duties.push({name:'Specified cooling duty',value:ev.params.Q0_kW,expr:'q0'});
 const flows=route.filter(l=>l.params.m_dot!==undefined).map(l=>({value:l.params.m_dot,name:l.name}));
 const flow=flows[0]?.value;
 if(flow!==undefined&&(!(flow>0)||flows.some(f=>Math.abs(f.value-flow)>Math.max(1e-8,flow*.001))))bad('Series streams have conflicting/nonpositive mass flow.');
 if(duties.some(d=>!(d.value>0)))bad('Specified cooling or compressor power must be positive.');
 if(flow!==undefined||duties.length){
  res('m_dot',flow!==undefined?num(flow):num(duties[0].value)+'/('+duties[0].expr+')','kg/s');res('Q0_kW','m_dot*q0','kW');res('W_kW','m_dot*w','kW');res('Qc_kW','m_dot*(qc'+(sc.length?'+qsub':'')+(ic.length?'+qic':'')+')','kW');
  for(let i=0;i<duties.length;i++){const d=duties[i],name='duty_check_'+(i+1);res(name,'m_dot*('+d.expr+')',d.unit||'kW');d.result=name}
  assumptions.push(flow!==undefined?'Single mass flow specified on stream.':'Mass flow inferred from '+duties[0].name+'.');
 }else assumptions.push('Mass flow unspecified: specific results per kg refrigerant.');
 for(let i=1;i<=n;i++)for(const property of ['p_kPa','T_C','x'])if(route[i-1].params[property]!==undefined)checks.push({id:i,property,expected:route[i-1].params[property],source:route[i-1].name});
 for(const gr of Object.values(groups))for(const k of gr.known)checks.push({id:k.id,property:'p_kPa',expected:k.value,source:k.source});
 if(errors.length)return {ok:false,errors};
 states.sort((a,b)=>a.id-b.id);
 if(new Set(states.map(s=>s.id)).size!==states.length||states.filter(s=>s.id<=n).length!==n)return {ok:false,errors:[{message:'Could not resolve one thermodynamic state per stream.'}]};
 return {ok:true,mode:'network',kind:comps.length===2?'Two-stage series refrigeration':hxHot?'Single-stage with internal heat exchanger':'Single-stage constraint-resolved loop',states,conns,results,map,devMap,checks,duties,assumptions,components,domains:Object.values(groups).map(gr=>({states:gr.ids,source:gr.source,anchor:gr.anchor})),parameters:{eta:comps[0].node.params.eta_is??1,flow:flow??null}};
}
function ncVerify(plan,solved,results){
 const errors=[],checks=[],by=id=>solved.find(s=>s.id===id),v=name=>results.find(r=>r.name===name)?.val;
 const check=(name,pass,detail='')=>{checks.push({name,pass:!!pass,detail});if(!pass)errors.push(name+(detail?' · '+detail:''))};
 for(const s of solved)check('State '+s.label,s.status==='ok'&&['p','T','h','s','v'].every(k=>Number.isFinite(s[k]))&&s.p>0&&s.T>-273.15&&s.v>0,s.status==='ok'?'':s.msg||'not solved');
 for(const r of results)check('Formula '+r.name,Number.isFinite(r.val)&&!r.err,r.err||'');
 if(errors.length)return {ok:false,errors,checks};
 for(const c of plan.components){
  const a=by(c.input),b=by(c.output),dh=b.h-a.h,k=c.type+' '+c.id;
  if(c.type==='compressor'){check(k+' pressure rise / positive work',b.p>a.p&&dh>0);check(k+' vapor suction',a.x===null||a.x>=1-1e-5);check(k+' compression entropy',c.eta===1?Math.abs(b.s-a.s)<1e-5:b.s>=a.s-1e-5);if(c.eta!==1){const is=solved.find(s=>s.label===c.auxLabel);check(k+' efficiency',!!is&&Math.abs((is.h-a.h)/dh-c.eta)<1e-6)}}
  else if(c.type==='valve')check(k+' throttling',a.p>b.p&&Math.abs(dh)<.02);
  else{
   check(k+' pressure equality',Math.abs(b.p-a.p)<=Math.max(.001,1e-5*a.p));
   if(['condenser','subcooler','intercooler'].includes(c.type))check(k+' heat rejection',dh<0);
   if(c.type==='evaporator')check(k+' refrigeration effect',dh>0);
  }
 }
 const hot=plan.components.find(c=>c.type==='exchanger'&&c.port==='hot_in'),cold=plan.components.find(c=>c.type==='exchanger'&&c.port==='cold_in');
 if(hot&&cold){const hi=by(hot.input),ho=by(hot.output),ci=by(cold.input),co=by(cold.output);check('HX energy balance',Math.abs((hi.h-ho.h)-(co.h-ci.h))<.02);check('HX direction and temperature approach',hi.h>=ho.h-.02&&co.h>=ci.h-.02&&hi.T+.15>=co.T&&ho.T+.15>=ci.T)}
 check('Positive COP and refrigeration',v('q0')>0&&v('w')>0&&v('COP')>0);
 check('Whole-loop energy balance',Math.abs(v('balance'))<.02);
 for(const c of plan.checks){const s=by(c.id),actual=c.property==='p_kPa'?s.p:c.property==='T_C'?s.T:s.x,tol=c.property==='p_kPa'?Math.max(.2,Math.abs(c.expected)*.005):c.property==='T_C'?.15:.001;check(c.source+' · '+c.property,Number.isFinite(actual)&&Math.abs(actual-c.expected)<=tol,'expected '+ccNum(c.expected)+', got '+(Number.isFinite(actual)?ccNum(actual):'undefined'))}
 if(results.some(r=>r.name==='m_dot'))check('Positive mass flow',v('m_dot')>0);
 for(const d of plan.duties)check(d.name,Math.abs(v(d.result)-d.value)<=Math.max(.02,Math.abs(d.value)*.005),'expected '+d.value+', got '+v(d.result));
 return {ok:errors.length===0,errors,checks};
}
/* Iteration 11: mass/energy-resolved economizer and direct-contact flash intercooler.
   Reference basis is one kg through the high-stage compressor. No generic network solver. */
function bcPlan(g,settings={}){
 const errors=[],bad=(message,node)=>errors.push({message,node}),fail=()=>({ok:false,errors});
 if(settings.fluid&&['R404A','R407C','R410A','R507A'].includes(settings.fluid)){bad('Branch phase separation requires a pure refrigerant; blend composition changes are not modeled.');return fail()}
 if(!gValidate(g).closed){bad('Close all equipment ports before compiling the refrigerant system.');return fail()}
 const direct=g.nodes.some(n=>n.type==='flash_intercooler'),get=id=>g.nodes.find(n=>n.id===id),hasIC=g.nodes.some(n=>n.type==='intercooler');
 const counts=direct?{evaporator:1,compressor:2,...(hasIC?{intercooler:1}:{}),flash_intercooler:1,condenser:1,subcooler:1,valve:2}:{evaporator:1,compressor:2,intercooler:1,mixer:1,separator:1,condenser:1,subcooler:1,valve:2};
 if(g.nodes.some(n=>!counts[n.type])||Object.entries(counts).some(([k,v])=>g.nodes.filter(n=>n.type===k).length!==v)){bad('Supported branch arrangements: two-stage separator + mixer or direct-contact flash intercooler, with external intercooling and liquid subcooling.');return fail()}
 const one=t=>g.nodes.find(n=>n.type===t),ev=one('evaporator'),cd=one('condenser'),ic=one('intercooler'),sc=one('subcooler'),tank=one(direct?'flash_intercooler':'separator'),mx=direct?tank:one('mixer');
 const L={},used=new Set(),edge=(id,from,port,toType,toPort='in')=>{
  const l=g.links.find(l=>l.from.node===from?.id&&l.from.port===port);
  if(!l||get(l.to.node)?.type!==toType||(toPort&&l.to.port!==toPort)||used.has(l.id)){bad('Unexpected connection from '+(from?.name||'equipment')+' / '+port+'.',from?.id);return null}
  L[id]=l;used.add(l.id);return get(l.to.node);
 };
 const low=edge(1,ev,'out','compressor');
 if(hasIC){const cool=edge(2,low,'out','intercooler');edge(3,cool,'out',direct?'flash_intercooler':'mixer',direct?'vapor_in':null)}
 else edge(2,low,'out','flash_intercooler','vapor_in');
 const high=direct?edge(4,tank,'vapor','compressor'):edge(5,mx,'out','compressor');
 if(!direct)edge(4,tank,'vapor','mixer',null);
 const hiDis=direct?5:6, condOut=direct?6:7, subOut=direct?7:8, valveOut=direct?8:9, liq=direct?9:10, n=direct?10:11;
 edge(hiDis,high,'out','condenser');edge(condOut,cd,'out','subcooler');const hpv=edge(subOut,sc,'out','valve');edge(valveOut,hpv,'out',direct?'flash_intercooler':'separator',direct?'liquid_in':'in');
 const lpv=edge(liq,tank,'liquid','valve');edge(n,lpv,'out','evaporator');
 if(errors.length||used.size!==g.links.length||low===high||hpv===lpv){bad('All streams must match the supported closed branch topology.');return fail()}
 const factor={bar:100,kPa:1,MPa:1000}[settings.unit]||100,num=ccNum,h=i=>'h'+i;
 const domains=[{states:[1,n],anchor:1,known:[]},{states:direct?[2,3,4,8,9]:[2,3,4,5,9,10],anchor:2,known:[]},{states:[hiDis,condOut,subOut],anchor:condOut,known:[]}];
 const group=id=>domains.find(d=>d.states.includes(id)),known=(id,value,source)=>{if(value!==undefined)group(id).known.push({id,value,source})};
 for(let i=1;i<=n;i++)if(L[i])known(i,L[i].params.p_kPa,L[i].name);
 known(1,ev.params.p_sat_kPa,ev.name);known(condOut,cd.params.p_sat_kPa,cd.name);
 known(2,low.params.p_out_kPa,low.name);known(hiDis,high.params.p_out_kPa,high.name);known(valveOut,hpv.params.p_out_kPa,hpv.name);known(n,lpv.params.p_out_kPa,lpv.name);known(2,tank.params.p_kPa,tank.name);
 for(const d of domains){const a=d.known[0];if(a&&d.known.some(b=>Math.abs(a.value-b.value)>Math.max(.2,a.value*.005)))bad('Conflicting pressure specifications in pressure domain '+d.anchor+'.')}
 const states=[],conns=[],map={},devMap={},checks=[],components=[],duties=[],massMap={},processMap={},accountingEdges=[],results=[],assumptions=[
  'Steady flow · pure refrigerant · no pressure losses · adiabatic compressor, valves and flash vessel.',
  'Specific results and stream mass fractions use 1 kg through the high-stage compressor (not the evaporator).',
  direct?'Direct-contact flash vessel: saturated vapor and saturated liquid outlets; energy conservation resolves low-stage mass flow.':'Flash separator: equilibrium quality resolves vapor/liquid split; adiabatic mixer conserves mass and enthalpy.',
  'Dashed branch paths represent accounting connections, not continuous single-stream thermodynamic processes.'
 ];
 const st=(id,pair,a,b,label=id)=>{states.push({id,label:String(label),pair,a:String(a),b:String(b)});return String(label)};
 let next=n+1;
 function outer(node,id,q,delta){const d=group(id),p=node.params,T=p.T_sat_C,k=d.known[0];if(T!==undefined){d.source='temperature';if(delta===0)st(id,'TQ',num(T),q);else st(id,'PT','psat('+num(T)+','+q+')',num(T+delta))}
  else if(k){d.source='pressure';const p=num(k.value/factor);if(delta===0)st(id,'PQ',p,q);else{const tag=st(next++,'PQ',p,q,id+'sat');st(id,'PT','p'+tag,'t'+tag+(delta>=0?'+':'')+num(delta))}}
  else bad('Specify saturation temperature or absolute pressure.',node.id);
 }
 outer(ev,1,1,ev.params.superheat_K??0);outer(cd,condOut,0,-(cd.params.subcool_K??0));
 const mid=domains[1],Tmid=tank.params.T_sat_C,P=Tmid!==undefined?'psat('+num(Tmid)+',1)':mid.known.length?num(mid.known[0].value/factor):'sqrt(p1*p'+condOut+')';
 mid.source=Tmid!==undefined?'temperature':mid.known.length?'pressure':'geometric-mean';
 assumptions.push(mid.source==='temperature'?'Intermediate saturation temperature specified.':mid.source==='pressure'?'Intermediate pressure explicitly specified.':'Intermediate pressure uses geometric mean of low and high pressures.');
 const cooling=(node,id,p)=>{const t=node.params.T_out_C??L[id].params.T_C;if(!Number.isFinite(t))bad('Specify outlet temperature.',node.id);else st(id,'PT',p,num(t))};
 const comp=(node,a,b,p)=>{const eta=node.params.eta_is??1;let auxLabel;if(!(eta>0&&eta<=1))bad('Efficiency must be in (0, 1].',node.id);
  if(eta===1)st(b,'PS',p,'s'+a);else{auxLabel=st(next++,'PS',p,'s'+a,b+'s');st(b,'PH','p'+auxLabel,h(a)+'+(h'+auxLabel+'-'+h(a)+')/'+num(eta))}
  components.push({id:node.id,type:'compressor',input:a,output:b,eta,auxLabel});devMap[node.id]={in:a,out:b};
  if(node.params.W_kW!==undefined)duties.push({name:node.name+' shaft power',value:node.params.W_kW,expr:(a===1?'a*':'')+'('+h(b)+'-'+h(a)+')'});
  if(node.params.V_m3h!==undefined)duties.push({name:node.name+' theoretical suction volume',value:node.params.V_m3h,expr:(a===1?'a*':'')+'3600*v'+a,unit:'m³/h'});
 };
 comp(low,1,2,P);if(hasIC)cooling(ic,3,'p2');else{st(3,'PH','p2','h2');assumptions.push('External intercooler omitted; auxiliary state 3 equals LP discharge state 2.')}
 st(4,'PQ','p2',1);
 if(!direct)st(5,'PH','p2','x9*h4+(1-x9)*h3');
 comp(high,direct?4:5,hiDis,'p'+condOut);
 cooling(sc,subOut,'p'+condOut);st(valveOut,'PH','p2',h(subOut));st(liq,'PQ','p2',0);st(n,'PH','p1',h(liq));
 const device=(node,a,b)=>{components.push({id:node.id,type:node.type,input:a,output:b});devMap[node.id]={in:a,out:b}};
 if(hasIC)device(ic,2,3);device(cd,hiDis,condOut);device(sc,condOut,subOut);device(hpv,subOut,valveOut);device(lpv,liq,n);device(ev,n,1);
 const connect=(a,b,node,accounting=false)=>{conns.push({a,b});processMap[a+':'+b]=node.id;if(accounting)accountingEdges.push(a+':'+b)};
 connect(1,2,low);if(hasIC)connect(2,3,ic);
 if(direct){devMap[tank.id]={ports:[{name:'Vapor inlet',id:hasIC?3:2},{name:'Two-phase inlet',id:8},{name:'Vapor outlet',id:4},{name:'Liquid outlet',id:9}]};connect(hasIC?3:2,4,tank,true);connect(8,4,tank,true);connect(8,9,tank,true)}
 else{devMap[tank.id]={ports:[{name:'Inlet',id:9},{name:'Vapor outlet',id:4},{name:'Liquid outlet',id:10}]};devMap[mx.id]={ports:[{name:'Low-stage vapor inlet',id:3},{name:'Flash vapor inlet',id:4},{name:'Mixed outlet',id:5}]};connect(3,5,mx,true);connect(4,5,mx,true);connect(9,4,tank,true);connect(9,10,tank,true)}
 connect(direct?4:5,hiDis,high);connect(hiDis,condOut,cd);connect(condOut,subOut,sc);connect(subOut,valveOut,hpv);connect(liq,n,lpv);connect(n,1,ev);
 const res=(name,expr,unit)=>results.push({name,expr,unit});
 if(direct){res('g','(h3-h4)/(h3-h9)*(1-x8)','–');res('a','1-x8-g','–');res('flash_balance','h8+a*h3-h4-a*h9','kJ/kg HP')}
 else{res('a','1-x9','–');res('flash_balance','h9-(x9*h4+a*h10)','kJ/kg HP');res('mix_balance','a*h3+x9*h4-h5','kJ/kg HP')}
 res('q0','a*(h1-h'+n+')','kJ/kg HP');res('w','a*(h2-h1)+(h'+hiDis+'-h'+(direct?4:5)+')','kJ/kg HP');res('qc','h'+hiDis+'-h'+condOut,'kJ/kg HP');res('qsub','h'+condOut+'-h'+subOut,'kJ/kg HP');res('qic','a*(h2-h3)','kJ/kg HP');res('COP','q0/w','–');res('T_out','t'+hiDis,'°C');res('balance','q0+w-qc-qsub-qic','kJ/kg HP');
 const frac=i=>[1,2,3,liq,n].includes(i)?'a':!direct&&i===4?'1-a':'1';
 for(let i=1;i<=n;i++){if(!L[i])continue;map[L[i].id]=i;massMap[L[i].id]={state:i,fraction:'f'+i,flow:'mS'+i};res('f'+i,frac(i),'kg/kg HP')}
 if(ev.params.Q0_kW!==undefined)duties.push({name:'Cooling duty',value:ev.params.Q0_kW,expr:'q0'});
 const flows=Object.entries(L).filter(([i,l])=>l.params.m_dot!==undefined).map(([i,l])=>({id:+i,value:l.params.m_dot,name:l.name}));
 if(flows.some(f=>f.value<=0)||duties.some(d=>d.value<=0))bad('Known mass flows, cooling duty and shaft powers must be positive.');
 if(flows.length||duties.length){res('m_dot',flows.length?num(flows[0].value)+'/f'+flows[0].id:num(duties[0].value)+'/('+duties[0].expr+')','kg/s HP');
  for(let i=1;i<=n;i++)if(L[i])res('mS'+i,'m_dot*f'+i,'kg/s');
  res('Q0_kW','m_dot*q0','kW');res('W_kW','m_dot*w','kW');res('Qc_kW','m_dot*(qc+qsub+qic)','kW');
  if(duties.some(d=>d.unit==='m³/h')){res('WLP_kW','m_dot*a*(h2-h1)','kW');res('WHP_kW','m_dot*(h'+hiDis+'-h'+(direct?4:5)+')','kW');res('VLP_m3h','3600*m_dot*a*v1','m³/h');res('VHP_m3h','3600*m_dot*v'+(direct?4:5),'m³/h');}
  for(const f of flows)duties.push({name:f.name+' mass flow',value:f.value,expr:'f'+f.id});
  duties.forEach((d,i)=>{d.result='duty_check_'+(i+1);res(d.result,'m_dot*('+d.expr+')',d.unit||(d.expr.startsWith('f')?'kg/s':'kW'))});
  assumptions.push('Absolute mass flow derived from the first known stream flow or duty. Additional specifications are checked.');
 }else assumptions.push('Absolute flow unspecified; only normalized mass fractions and specific heat/work are calculated.');
 for(let i=1;i<=n;i++)if(L[i])for(const property of ['p_kPa','T_C','x'])if(L[i].params[property]!==undefined)checks.push({id:i,property,expected:L[i].params[property],source:L[i].name});
 for(const d of domains)for(const k of d.known)checks.push({id:k.id,property:'p_kPa',expected:k.value,source:k.source});
 if(errors.length)return fail();
 states.sort((a,b)=>a.id-b.id);
 return {ok:true,mode:'branch',kind:direct?'Two-stage direct-contact flash intercooler':'Two-stage flash separator + mixer',direct,states,conns,results,map,devMap,checks,duties,assumptions,components,domains,processMap,massMap,accountingEdges,parameters:{eta:low.params.eta_is??1}};
}
function bcVerify(plan,solved,results){
 const out=ncVerify(plan,solved,results),v=name=>results.find(r=>r.name===name)?.val,st=id=>solved.find(s=>s.id===id);
 const check=(name,pass,detail='')=>{out.checks.push({name,pass:!!pass,detail});if(!pass)out.errors.push(name+(detail?' · '+detail:''))};
 if(!out.ok)return out;
 const x=st(plan.direct?8:9).x,a=v('a'),g=v('g');
 check('Strictly ordered low/intermediate/high pressures',st(1).p<st(2).p&&st(2).p<st(plan.direct?6:7).p);
 for(const d of plan.domains)check('Isobaric domain '+d.anchor,d.states.every(i=>Math.abs(st(i).p-st(d.anchor).p)<Math.max(.001,1e-5*st(d.anchor).p)));
 check('Two-phase flash inlet',Number.isFinite(x)&&x>=0&&x<1);
 check('Positive low-stage mass fraction',a>0&&a<1);
 check('Flash energy conservation',Math.abs(v('flash_balance'))<.02);
 if(plan.direct){check('Additional flashed mass is nonnegative',g>=-1e-8&&g<1);check('Flash mass conservation',Math.abs(a+g+x-1)<1e-8);check('Vapor cooled in direct contact',st(3).h>=st(4).h-.02)}
 else{check('Separator mass conservation',Math.abs(a+x-1)<1e-8);check('Mixer enthalpy conservation',Math.abs(v('mix_balance'))<.02)}
 for(const d of plan.duties.filter(d=>d.expr.startsWith('f')))check(d.name+' strict mass-flow consistency',Math.abs(v(d.result)-d.value)<=Math.max(1e-6,d.value*.001));
 for(const m of Object.values(plan.massMap))check('Stream '+m.state+' normalized flow',v(m.fraction)>0&&v(m.fraction)<=1+1e-8);
 out.ok=!out.errors.length;return out;
}

/* Phaseform 1.1: graph-derived parallel evaporator families.
   Roles are inferred from directed ports and equipment types, not case names or IDs. */
function acPlan(g,settings={}){
 const errors=[],fail=(msg,node)=>{throw Object.assign(new Error(msg),{node})};
 try{
  if(!gValidate(g).closed)fail('Close every equipment port before compiling this network.');
  if(['R404A','R407C','R410A','R507A'].includes(settings.fluid))fail('Parallel phase separation requires a pure refrigerant; blend composition is not modeled.');
  const coil=g.nodes.some(n=>n.type==='coil_intercooler'),N=g.nodes.length,get=id=>g.nodes.find(n=>n.id===id),types=x=>Array.isArray(x)?x:[x],evTypes=['evaporator','flooded_evaporator'];
  const one=type=>{const a=g.nodes.filter(n=>n.type===type);if(a.length!==1)fail('Expected exactly one '+GD[type].name+'.');return a[0]};
  const L={},used=new Set(),roles=new Set();
  const edge=(id,src,port,expected,toPort='in')=>{
   const l=g.links.find(l=>l.from.node===src?.id&&l.from.port===port),dst=l&&get(l.to.node);
   if(!l||!dst||!types(expected).includes(dst.type)||(toPort!==null&&l.to.port!==toPort)||used.has(l.id))fail('Unexpected connection from '+(src?.name||'equipment')+' / '+port+'. Expected '+types(expected).map(t=>GD[t].name).join(' or ')+'.',src?.id);
   used.add(l.id);L[id]=l;roles.add(src.id);roles.add(dst.id);return dst;
  };
  const same=(a,b)=>{if(a?.id!==b?.id)fail('Branches terminate at different equipment; check schematic.',a?.id)};
  const factor={bar:100,kPa:1,MPa:1000}[settings.unit]||100,num=ccNum;
  const states=[],conns=[],results=[],map={},devMap={},checks=[],duties=[],massMap={},processMap={},accountingEdges=[],components=[],domains=[],extraChecks=[];
  const assumptions=['Steady flow · single pure refrigerant · negligible pressure losses except valves.','Absolute branch flows are determined by both evaporator cooling duties. Compressors use specified isentropic efficiencies (default ideal).','Dashed links indicate mass/energy accounting through junctions, not a single-stream path.'];
  let next=40;
  const st=(id,pair,a,b,label=id)=>{states.push({id,label:String(label),pair,a:String(a),b:String(b)});return String(label)};
  const res=(name,expr,unit)=>{results.push({name,expr:String(expr),unit});return name};
  const spec=(id,property,expected,source)=>{if(expected!==undefined)checks.push({id,property,expected,source})};
  function satState(node,id,q,delta=0){
   const p=node.params,T=p.T_sat_C,P=p.p_sat_kPa;
   if(T===undefined&&P===undefined)fail('Specify a saturation temperature or absolute pressure.',node.id);
   if(T!==undefined){if(delta===0)st(id,'TQ',num(T),q);else st(id,'PT','psat('+num(T)+','+q+')',num(T+delta))}
   else if(delta===0)st(id,'PQ',num(P/factor),q);
   else{const a=st(next++,'PQ',num(P/factor),q,id+'sat');st(id,'PT','p'+a,'t'+a+(delta>=0?'+':'')+num(delta))}
   spec(id,'p_kPa',P,node.name);
  }
  function midpoint(node,id,quality){
   const {T_sat_C:T,p_kPa:P}=node.params;
   if(T===undefined&&P===undefined)fail('Specify the vessel saturation temperature or intermediate pressure.',node.id);
   if(T!==undefined)st(id,'TQ',num(T),quality);else st(id,'PQ',num(P/factor),quality);
   spec(id,'p_kPa',P,node.name);
  }
  const duty=ev=>{const q=ev.params.Q0_kW;if(!(q>0))fail('Specify positive cooling duty for each evaporator.',ev.id);return num(q)};
  const pressure=(node,id)=>spec(id,'p_kPa',node.params.p_out_kPa,node.name);
  const connect=(a,b,n,acc=false)=>{conns.push({a,b});processMap[a+':'+b]=n.id;if(acc)accountingEdges.push(a+':'+b)};
  const dev=(n,a,b,type=n.type)=>{components.push({id:n.id,type,input:a,output:b});devMap[n.id]={in:a,out:b};connect(a,b,n)};
  const multi=(n,ports,connections)=>{devMap[n.id]={ports:ports.map(([name,id])=>({name,id}))};for(const [a,b] of connections)connect(a,b,n,true)};
  const split=(n,a,b,c,first)=>{multi(n,[['Inlet',a],['Outlet 1',b],['Outlet 2',c]],[[a,b],[a,c]]);if(n.params.fraction_1!==undefined)extraChecks.push({name:n.name+' split ratio',result:first,expected:n.params.fraction_1,tol:.001})};
  const comp=(n,a,b,P)=>{
   const eta=n.params.eta_is??1;if(!(eta>0&&eta<=1))fail('Compressor efficiency must be in (0,1].',n.id);
   let auxLabel;if(eta===1)st(b,'PS',P,'s'+a);else{auxLabel=st(next++,'PS',P,'s'+a,b+'s');st(b,'PH','p'+auxLabel,'h'+a+'+(h'+auxLabel+'-h'+a+')/'+num(eta))}
   components.push({id:n.id,type:'compressor',input:a,output:b,eta,auxLabel});devMap[n.id]={in:a,out:b};connect(a,b,n);pressure(n,b);
  };
  const known=(n,name,W,V)=>{if(n.params.W_kW!==undefined)duties.push({name:n.name+' shaft power',value:n.params.W_kW,result:W});if(n.params.V_m3h!==undefined)duties.push({name:n.name+' theoretical suction volume',value:n.params.V_m3h,result:V})};
  const val=(n,a,b,P)=>{st(b,'PH',P,'h'+a);dev(n,a,b,'valve');pressure(n,b)};
  const duplicate=(a,b)=>st(b,'PH','p'+a,'h'+a);
  const dom=(anchor,ids,source)=>domains.push({anchor,states:ids,source});
  let flow,physical;
  if(coil){
   const tank=one('coil_intercooler'),cd=one('condenser');
   const hp=edge(5,tank,'vapor','compressor');same(edge(6,hp,'out','condenser'),cd);
   const hs=edge(7,cd,'out','splitter');
   // Recover the coil and flash legs by downstream equipment, independent of splitter outlet order.
   const firstCoil=g.links.some(l=>l.from.node===hs.id&&l.from.port==='out_1'&&l.to.node===tank.id&&l.to.port==='coil_in');
   same(edge(12,hs,firstCoil?'out_1':'out_2','coil_intercooler','coil_in'),tank);
   const fv=edge(13,hs,firstCoil?'out_2':'out_1','valve');same(edge(11,fv,'out','coil_intercooler','flash_in'),tank);
   const ls=edge(8,tank,'coil_out','splitter');
   const v1=edge(14,ls,'out_1','valve'),v2=edge(15,ls,'out_2','valve');
   const e1=edge(9,v1,'out',evTypes),e2=edge(10,v2,'out',evTypes);
   const l1=edge(1,e1,'out','compressor'),l2=edge(3,e2,'out','compressor');
   // Either vapor inlet may receive either independent compressor.
   same(edge(2,l1,'out','coil_intercooler',null),tank);same(edge(4,l2,'out','coil_intercooler',null),tank);
   if(!['vapor_1','vapor_2'].includes(L[2].to.port)||!['vapor_1','vapor_2'].includes(L[4].to.port))fail('LP compressors must feed separate vessel vapor ports.',tank.id);
   if(new Set([hp,l1,l2].map(n=>n.id)).size!==3||hs===ls||v1===v2||e1===e2)fail('Expected two distinct evaporator/compressor branches.');
   const q1=duty(e1),q2=duty(e2),tc=tank.params.T_coil_out_C;
   if(!Number.isFinite(tc))fail('Specify deep subcooling coil outlet temperature.',tank.id);
   satState(e1,1,1,e1.params.superheat_K??0);satState(e2,3,1,e2.params.superheat_K??0);
   midpoint(tank,5,1);satState(cd,7,0,-(cd.params.subcool_K??0));
   comp(l1,1,2,'p5');comp(l2,3,4,'p5');comp(hp,5,6,'p7');dev(cd,6,7);
   duplicate(7,12);duplicate(7,13);st(8,'PT','p12',num(tc));dev(tank,12,8,'subcooler');
   duplicate(8,14);duplicate(8,15);val(v1,14,9,'p1');val(v2,15,10,'p3');val(fv,13,11,'p5');
   dev(e1,9,1,'evaporator');dev(e2,10,3,'evaporator');
   multi(tank,[['LP vapor 1',2],['LP vapor 2',4],['Flash feed',11],['Coil inlet',12],['HP vapor',5],['Coil outlet',8]],[[2,5],[4,5],[11,5]]);
   split(hs,7,firstCoil?12:13,firstCoil?13:12,firstCoil?'hp_split':'hp_split_other');split(ls,8,14,15,'lp_split');
   res('Q1',q1,'kW');res('Q2',q2,'kW');
   res('m1','Q1/(h1-h9)','kg/s');res('m2','Q2/(h3-h10)','kg/s');res('mH','(m1*(h2-h8)+m2*(h4-h8))/(h5-h7)','kg/s');
   res('mflash','mH-m1-m2','kg/s');res('mL','m1+m2','kg/s');
   res('W1','m1*(h2-h1)','kW');res('W2','m2*(h4-h3)','kW');res('WH','mH*(h6-h5)','kW');res('W','W1+W2+WH','kW');
   res('Qc','mH*(h6-h7)','kW');res('COP','(Q1+Q2)/W','–');
   res('V1_m3s','m1*v1','m³/s');res('V2_m3s','m2*v3','m³/s');res('VH_m3s','mH*v5','m³/s');
   res('V1','3600*V1_m3s','m³/h');res('V2','3600*V2_m3s','m³/h');res('VH','3600*VH_m3s','m³/h');
   res('T_out','t6','°C');res('Q0_kW','Q1+Q2','kW');res('W_kW','W','kW');
   res('vessel_balance','m1*h2+m2*h4+mflash*h11+mL*h12-mH*h5-mL*h8','kW');
   res('hp_split','mL/mH','–');res('hp_split_other','mflash/mH','–');res('lp_split','m1/mL','–');
   res('balance','Q0_kW+W-Qc','kW');
   known(l1,'LP1','W1','V1');known(l2,'LP2','W2','V2');known(hp,'HP','WH','VH');
   flow={1:'m1',2:'m1',3:'m2',4:'m2',5:'mH',6:'mH',7:'mH',8:'mL',9:'m1',10:'m2',11:'mflash',12:'mL',13:'mflash',14:'m1',15:'m2'};
   dom(1,[1,9],'Evaporator 1');dom(3,[3,10],'Evaporator 2');dom(5,[2,4,5,11],'Vessel');dom(7,[6,7,8,12,13,14,15],'High-pressure coil');
   assumptions.push('Central vessel: two LP vapor inlets and flash make-up cool to saturated HP suction. A separate sealed high-pressure liquid coil supplies both evaporators.','Splitters preserve pressure and enthalpy; their fractions are solved, not imposed. Flooded evaporator blocks represent net duty and flow across their integrated local separator; internal recirculation is not specified.');
   physical={kind:'coil',dry:[1,3,5],quality:[11],order:[[1,5],[3,5],[5,7]],zero:['vessel_balance'],positive:['m1','m2','mH','mflash','W1','W2','WH','Q0_kW'],approach:[[8,5]],coil:[12,8]};
  }else{
   const tank=one('separator'),cd=one('condenser'),pr=one('pressure_regulator');
   const e1=get(g.links.find(l=>l.to.node===pr.id&&l.to.port==='in')?.from.node);if(!e1||!evTypes.includes(e1.type))fail('Pressure regulator must follow the higher-pressure evaporator.',pr.id);
   same(edge(1,e1,'out','pressure_regulator'),pr);
   const lm=edge(3,pr,'out','mixer',null),lp=edge(4,lm,'out','compressor'),hm=edge(5,lp,'out','mixer',null);
   if(hm===lm)fail('Two distinct mixers are required.');
   const hp=edge(7,hm,'out','compressor');same(edge(8,hp,'out','condenser'),cd);
   const sc=edge(9,cd,'out','subcooler'),fv=edge(10,sc,'out','valve');same(edge(11,fv,'out','separator'),tank);
   same(edge(6,tank,'vapor','mixer',null),hm);
   const ls=edge(12,tank,'liquid','splitter');
   // Identify which splitter leg feeds the regulated evaporator; outlet order may be swapped.
   const a=g.links.find(l=>l.from.node===ls.id&&l.from.port==='out_1'),aValve=a&&get(a.to.node);
   const firstIsReg=g.links.some(l=>l.from.node===aValve?.id&&l.to.node===e1.id);
   const v1=edge(15,ls,firstIsReg?'out_1':'out_2','valve'),v2=edge(16,ls,firstIsReg?'out_2':'out_1','valve');
   same(edge(13,v1,'out',evTypes),e1);const e2=edge(14,v2,'out',evTypes);
   same(edge(2,e2,'out','mixer',null),lm);
   if(e1===e2||lp===hp||v1===v2)fail('Expected separate LP evaporator branches and two compressors.');
   const q1=duty(e1),q2=duty(e2),tc=sc.params.T_out_C;
   if(!Number.isFinite(tc))fail('Specify external subcooler outlet temperature.',sc.id);
   satState(e1,1,1,e1.params.superheat_K??0);satState(e2,2,1,e2.params.superheat_K??0);
   midpoint(tank,6,1);satState(cd,9,0,-(cd.params.subcool_K??0));st(12,'PQ','p6',0);
   duplicate(12,15);duplicate(12,16);val(v1,15,13,'p1');val(v2,16,14,'p2');val(pr,1,3,'p2');
   const m1='('+q1+'/(h1-h13))',m2='('+q2+'/(h2-h14))';
   st(4,'PH','p2','('+m1+'*h3+'+m2+'*h2)/('+m1+'+'+m2+')');
   comp(lp,4,5,'p6');st(10,'PT','p9',num(tc));val(fv,10,11,'p6');
   st(7,'PH','p6','(1-x11)*h5+x11*h6');comp(hp,7,8,'p9');dev(cd,8,9);dev(sc,9,10);
   dev(e1,13,1,'evaporator');dev(e2,14,2,'evaporator');
   multi(lm,[['Regulated vapor',3],['Low-pressure vapor',2],['Mixed outlet',4]],[[3,4],[2,4]]);
   multi(hm,[['LP discharge',5],['Flash vapor',6],['Mixed outlet',7]],[[5,7],[6,7]]);
   multi(tank,[['Two-phase inlet',11],['Vapor',6],['Liquid',12]],[[11,6],[11,12]]);
   split(ls,12,firstIsReg?15:16,firstIsReg?16:15,firstIsReg?'lp_split':'lp_split_other');
   res('Q1',q1,'kW');res('Q2',q2,'kW');res('m1','Q1/(h1-h13)','kg/s');res('m2','Q2/(h2-h14)','kg/s');
   res('mL','m1+m2','kg/s');res('mH','mL/(1-x11)','kg/s');res('mflash','mH-mL','kg/s');
   res('WLP','mL*(h5-h4)','kW');res('WHP','mH*(h8-h7)','kW');res('W','WLP+WHP','kW');
   res('Qc','mH*(h8-h9)','kW');res('Qsub','mH*(h9-h10)','kW');res('COP','(Q1+Q2)/W','–');res('VLP','3600*mL*v4','m³/h');res('VHP','3600*mH*v7','m³/h');
   res('Q0_kW','Q1+Q2','kW');res('W_kW','W','kW');res('T_out','t5','°C');
   res('lp_mix_balance','m1*h3+m2*h2-mL*h4','kW');res('hp_mix_balance','mL*h5+mflash*h6-mH*h7','kW');res('flash_balance','mH*h11-mL*h12-mflash*h6','kW');
   res('lp_split','m1/mL','–');res('lp_split_other','m2/mL','–');res('balance','Q0_kW+W-Qc-Qsub','kW');
   known(lp,'LP','WLP','VLP');known(hp,'HP','WHP','VHP');
   flow={1:'m1',2:'m2',3:'m1',4:'mL',5:'mL',6:'mflash',7:'mH',8:'mH',9:'mH',10:'mH',11:'mH',12:'mL',13:'m1',14:'m2',15:'m1',16:'m2'};
   dom(1,[1,13],'Higher-temperature evaporator');dom(2,[2,3,4,14],'Lower-temperature evaporator & LP suction');dom(6,[5,6,7,11,12,15,16],'Intermediate separator');dom(9,[8,9,10],'Condenser');
   assumptions.push('Constant-pressure regulator throttles vapor isenthalpically from the warmer evaporator to the colder evaporator pressure. The separator and both mixers conserve mass and enthalpy.');
   physical={kind:'regulator',dry:[1,2,3,4,5,6,7],quality:[11],order:[[2,1],[1,6],[6,9]],zero:['lp_mix_balance','hp_mix_balance','flash_balance'],positive:['m1','m2','mL','mH','mflash','WLP','WHP','Q0_kW']};
  }
  if(used.size!==g.links.length||roles.size!==N)fail('Unsupported additional equipment or stream: all connections must belong to one supported parallel topology.');
  // Validate user-specified stream properties and flow against every mapped stream.
  for(const [k,l] of Object.entries(L)){
   const id=+k;map[l.id]=id;const f='f'+id,m='mS'+id;
   res(f,flow[id]+'/mH','kg/kg HP');res(m,flow[id],'kg/s');massMap[l.id]={state:id,fraction:f,flow:m};
   for(const prop of ['p_kPa','T_C','x'])spec(id,prop,l.params[prop],l.name);
   if(l.params.m_dot!==undefined){if(!(l.params.m_dot>0))fail('Known mass flow must be positive.');duties.push({name:l.name+' mass flow',value:l.params.m_dot,result:m})}
  }
  res('q0','Q0_kW/mH','kJ/kg HP');res('w','W_kW/mH','kJ/kg HP');
  states.sort((a,b)=>a.id-b.id);
  return {ok:true,mode:'parallel',kind:coil?'Parallel evaporators · deep coil intercooling':'Parallel evaporators · vapor pressure regulation',states,conns,results,map,devMap,checks,duties,assumptions,components,domains,processMap,massMap,accountingEdges,physical,extraChecks};
 }catch(e){return {ok:false,errors:[{message:e.message||String(e),node:e.node}]}}
}
function acVerify(plan,states,results){
 const r=ncVerify(plan,states,results),v=k=>results.find(x=>x.name===k)?.val,s=id=>states.find(x=>x.id===id);
 const check=(name,pass,detail='')=>{r.checks.push({name,pass:!!pass,detail});if(!pass)r.errors.push(name+(detail?' · '+detail:''))};
 if(!r.ok)return r;
 const p=plan.physical;
 for(const d of plan.domains)check('Pressure domain '+d.anchor,d.states.every(id=>Math.abs(s(id).p-s(d.anchor).p)<=Math.max(.001,s(d.anchor).p*1e-5)));
 for(const [a,b] of p.order)check('Pressure order #'+a+' < #'+b,s(a).p<s(b).p);
 for(const id of p.dry)check('Dry vapor #'+id,s(id).x===null||s(id).x>=1-1e-5);
 for(const id of p.quality)check('Flash inlet two-phase #'+id,Number.isFinite(s(id).x)&&s(id).x>=0&&s(id).x<1);
 for(const k of p.zero)check(k+' energy conservation',Math.abs(v(k))<.02);
 for(const k of p.positive)check(k+' positive',v(k)>0);
 for(const [a,b] of p.approach||[])check('Coil temperature above vessel saturation',s(a).T>=s(b).T-1e-5);
 if(p.coil){const [a,b]=p.coil;check('Coil cools high-pressure liquid',s(b).T<s(a).T&&s(b).h<s(a).h&&Math.abs(s(b).p-s(a).p)<Math.max(.001,s(a).p*1e-5))}
 for(const c of plan.extraChecks)check(c.name,Math.abs(v(c.result)-c.expected)<=c.tol,'expected '+c.expected+', got '+v(c.result));
 for(const m of Object.values(plan.massMap))check('Positive flow #'+m.state,v(m.flow)>0&&v(m.fraction)>0&&v(m.fraction)<=1+1e-8);
 r.ok=!r.errors.length;return r;
}

function ccPlan(g,settings={unit:'bar'}){
 if(g.nodes.some(n=>['coil_intercooler','pressure_regulator','flooded_evaporator'].includes(n.type)))return acPlan(g,settings);
 if(g.nodes.some(n=>['separator','mixer','flash_intercooler'].includes(n.type)))return bcPlan(g,settings);
 // Preserve exact standard compiler expression layout for previous projects.
 const legacy=ccPlan09(g);
 const advanced=g.nodes.some(n=>n.type==='exchanger'||n.type==='intercooler'||n.params.Q0_kW!==undefined||n.params.W_kW!==undefined||n.params.V_m3h!==undefined||n.params.p_sat_kPa!==undefined)||g.nodes.filter(n=>n.type==='compressor').length>1;
 if(legacy.ok&&!advanced)return legacy;
 return ncPlan(g,settings);
}
function ccVerify(plan,solved,results){return plan.mode==='parallel'?acVerify(plan,solved,results):plan.mode==='branch'?bcVerify(plan,solved,results):plan.mode==='network'?ncVerify(plan,solved,results):ccVerify09(plan,solved,results)}


class Pending extends Error{}
const FN={
  sqrt:Math.sqrt,abs:Math.abs,min:Math.min,max:Math.max,exp:Math.exp,ln:Math.log,log10:Math.log10,
  psat:(t,x=0)=>{if(!CP)throw new Pending();return pOut(flash('TQ',t,x).p)},
  tsat:(p,x=0)=>{if(!CP)throw new Pending();return flash('PQ',p*PU[S.unit],x).T}
};
function resolveRef(q,label){
  const st=S.states.find(s=>String(s.label)===label);
  if(!st)throw new Error(`no state “${label}”`);
  if(st.status==='pending')throw new Pending();
  if(st.status!=='ok')throw new Error(`state ${label} has no result`);
  if(q==='x'&&st.x==null)throw new Error(`state ${label} is not two-phase or saturated, so x is undefined`);
  return q==='p'?pOut(st.p):st[q];
}
function evalExpr(src,names={}){
  let s=String(src??'').trim();
  if(!s)throw new Error('missing input');
  if(/^[-+]?\d+,\d+$/.test(s))s=s.replace(',','.');
  const re=/\s*(?:(\d+(?:\.\d*)?(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|(\*\*|[-+*/^(),]))/y;
  let js='',vals=[];re.lastIndex=0;
  while(re.lastIndex<s.length){
    const at=re.lastIndex,m=re.exec(s);
    if(!m||re.lastIndex===at)throw new Error(`can't read “${s.slice(at).trim()}”`);
    if(m[1])js+=m[1];
    else if(m[2]){
      const id=m[2],call=/^\s*\(/.test(s.slice(re.lastIndex));
      if(call){if(!FN[id])throw new Error(`unknown function “${id}”`);js+='F.'+id}
      else if(id==='pi')js+='Math.PI';
      else if(Object.prototype.hasOwnProperty.call(names,id)){if(names[id]==null)throw new Error(`${id} has no value`);vals.push(names[id]);js+=`R[${vals.length-1}]`}
      else{
        const r=/^([pTthsxv])(\w+)$/.exec(id);
        if(!r)throw new Error(`unknown name “${id}”`);
        vals.push(resolveRef(r[1]==='t'?'T':r[1],r[2]));js+=`R[${vals.length-1}]`;
      }
    }else js+=m[3]==='^'?'**':m[3];
  }
  let v;
  try{v=Function('F','R',`"use strict";return (${js});`)(FN,vals)}
  catch(e){if(e instanceof Pending)throw e;if(e instanceof SyntaxError)throw new Error(`invalid expression “${s}”`);throw e}
  if(!Number.isFinite(v))throw new Error(`“${s}” is not a finite number`);
  return v;
}


function solveStateInputs(){
  S.states.forEach(st=>{st.status='pending';st.msg=''});
  let moved=true;
  while(moved){
    moved=false;
    for(const st of S.states){
      if(st.status!=='pending')continue;
      try{
        const [qa,qb]=PAIRS[st.pair];
        let A=evalExpr(st.a),B=evalExpr(st.b);
        if(qa==='p'){if(A<=0)throw new Error('pressure must be positive (absolute)');A*=PU[S.unit]}
        if(qb==='x'&&(B<0||B>1))throw new Error('quality x must be between 0 and 1');
        Object.assign(st,flash(st.pair,A,B));st.status='ok';moved=true;
      }catch(e){if(e instanceof Pending)continue;st.status='error';st.msg=errText(e);moved=true}
    }
  }
  S.states.forEach(st=>{
    if(st.status==='pending'){st.status='error';st.msg='waits for a state without a result (missing, failed or circular reference)'}
    if(st.status==='error')Object.assign(st,{p:null,T:null,h:null,s:null,v:null,x:null});
  });
}

function evalResults(){
  const names={};
  for(const r of S.results){
    try{r.val=evalExpr(r.expr,names);r.err='';if(/^[A-Za-z_]\w*$/.test(r.name))names[r.name]=r.val}
    catch(e){r.val=null;r.err=e instanceof Pending?'waiting for states':errText(e);if(/^[A-Za-z_]\w*$/.test(r.name))names[r.name]=null}
  }
}

const cases=JSON.parse(fs.readFileSync(path.join(__dirname,'cases.json'),'utf8'));
const keys=['adv01','adv02','adv03','adv03b','adv04','adv05'],out=[];
function compare(c,plan,vals){
 const v=c.id.startsWith('03')?{mH:vals.m_dot,a:vals.a,mL:vals.mS1,Q0:vals.Q0_kW,WLP:vals.WLP_kW,WHP:vals.WHP_kW,Qc:vals.qc*vals.m_dot,Qsub:vals.qsub*vals.m_dot,Qic:vals.qic*vals.m_dot,COP:vals.COP,T_out:vals.T_out,p_mid:S.states.find(s=>s.id===4).p/100,balance:vals.balance*vals.m_dot}:c.id==='01'?{...vals,V1:vals.V1_m3s,V2:vals.V2_m3s,VH:vals.VH_m3s}:vals;
 for(const [key,target] of Object.entries(c.reference))assert(near(v[key],target),c.id+' '+key+' expected '+target+' got '+v[key]);
 for(let i=0;i<c.states.length;i++){const a=c.states[i],b=S.states.find(s=>s.label===String(i+1));assert(b);for(const k of ['p','T','h','s','v'])assert(near(k==='p'?b.p/100:b[k],a[k]),c.id+' state '+(i+1)+' '+k)}
 return Object.keys(c.reference).length;
}
function run(c,g,settings){const plan=ccPlan(g,settings);assert(plan.ok,JSON.stringify(plan.errors));assert.equal(Object.keys(plan.map).length,g.links.length);assert.equal(new Set(Object.values(plan.map)).size,g.links.length);
 const vals=evalModel({...plan,unit:settings.unit});const ver=ccVerify(plan,S.states,S.results);assert(ver.ok,JSON.stringify(ver.errors));return {plan,vals,ver};}
for(let i=0;i<keys.length;i++){
 const c=cases[i],p=sbExampleProject(keys[i]),g=gNormalize(p.system);assert(gValidate(g).closed);assert.equal(p.fluid,c.project.fluid);
 samples=c.states.map(s=>({...s,p:s.p*100}));
 const {plan,vals,ver}=run(c,g,p);const n=compare(c,plan,vals);
 assert(Math.abs(vals.balance)<1e-8);assert(g.nodes.every(n=>gRectFree(g,n.x,n.y,n.id)),'Node overlap');
 // Renaming and shuffling storage must not change numerical solution or depend on fixture IDs.
 const shuffled=gClone(g),ids=Object.fromEntries(shuffled.nodes.map((n,j)=>[n.id,'Z'+(100+j)]));
 shuffled.nodes=shuffled.nodes.reverse().map(n=>({...n,id:ids[n.id],name:'Renamed '+ids[n.id]}));shuffled.links=shuffled.links.reverse().map((l,j)=>({...l,id:'X'+j,from:{...l.from,node:ids[l.from.node]},to:{...l.to,node:ids[l.to.node]}}));
 const rerun=run(c,shuffled,p);compare(c,rerun.plan,rerun.vals);
 // Changing load scales absolute performance and flow, not COP, when both duties scale.
 if(plan.mode==='parallel'){
  const scaled=gClone(g);scaled.nodes.filter(n=>['evaporator','flooded_evaporator'].includes(n.type)).forEach(n=>n.params.Q0_kW*=2);
  const r=run(c,scaled,p);assert(near(r.vals.COP,vals.COP));assert(near(r.vals.mH,2*vals.mH));assert(near(r.vals.W,2*vals.W));
  const invalid=gClone(g);delete invalid.nodes.find(n=>['evaporator','flooded_evaporator'].includes(n.type)).params.Q0_kW;assert(!ccPlan(invalid,p).ok);
  const conflict=gClone(g);conflict.links[0].params.m_dot=1000;const z=ccPlan(conflict,p);evalModel({...z,unit:p.unit});assert(!ccVerify(z,S.states,S.results).ok);
 }
 if(plan.mode==='branch'){
  const scaled=gClone(g);scaled.nodes.find(n=>n.params.V_m3h===300).params.V_m3h=600;
  const r=run(c,scaled,p);assert(near(r.vals.COP,vals.COP));assert(near(r.vals.m_dot,2*vals.m_dot));assert(near(r.vals.Q0_kW,2*vals.Q0_kW));
 }
 if(plan.mode==='parallel'){
  const switched=gClone(g);for(const n of switched.nodes.filter(n=>n.type==='splitter'))for(const l of switched.links.filter(l=>l.from.node===n.id))l.from.port=l.from.port==='out_1'?'out_2':'out_1';
  const r=run(c,switched,p);assert(near(r.vals.COP,vals.COP));assert(near(r.vals.mH,vals.mH));assert(near(r.vals.W,vals.W));
 }
 const kpa=run(c,g,{...p,unit:'kPa'});compare(c,kpa.plan,kpa.vals);
 const open=gClone(g);open.links.pop();assert(!ccPlan(open,p).ok);
 const routes=gRouteAll(g);assert(routes.size===g.links.length&&[...routes.values()].every(a=>a.length>=2));
 const r={case:c.id,fluid:p.fluid,mode:plan.mode,states:plan.states.length,streams:g.links.length,formulas:plan.results.length,checks:ver.checks.length,compared:n,COP:vals.COP,pass:true};out.push(r);console.log(r);
 if(process.env.GENERATE_PROJECTS)fs.writeFileSync(path.join(__dirname,'Advanced_'+c.id+'_System.json'),JSON.stringify(p,null,2));
}
for(const k of ['simple','subcooled','ihx','two-stage','flash','flash_complete'])assert(ccPlan(gTemplate(k),{unit:'bar',fluid:'R717'}).ok);
fs.writeFileSync(path.join(__dirname,'offline_results.json'),JSON.stringify({method:'Actual compiler, state evaluator and independent table-state oracle; no fresh WASM claims',cases:out},null,2));
