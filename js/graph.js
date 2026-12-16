'use strict';

const { GD, GP, GW, GH, NW, NH, GRID, gBlank, gClone, gClamp, gPos, gId, gEndEq, gLinkError, gNormalize, gValidate, gRectFree, gSlot, gPortPosition, gRouteAll, SB_EXAMPLES, sbExampleProject } = (() => {
  /* Iteration 08: component graph data model. All pressures in kPa absolute. */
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
    g.nodes.push({id:item.id,type:item.type,name:String(item.name||GD[item.type].name).slice(0,70),...gPos(Number.isFinite(item.x)?item.x:100,Number.isFinite(item.y)?item.y:100),flip:item.flip===true,rotation:[90,180,270].includes(item.rotation)?item.rotation:0,params:gParams(item.params,GD[item.type].params)});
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
  // The symbol turns inside an upright card. Rendering and routing share these coordinates.
  function gPortPosition(n,dir,i){
    const count=(dir==='in'?GD[n.type].ins:GD[n.type].outs).length;
    const sign=(dir==='out')!==!!n.flip?1:-1;
    const y=gPortY(count,i);
    const x=gSnap(NW*(i+1)/(count+1));
    switch(n.rotation){
      case 90: return {x:count===1?x:NW-x,y:sign>0?NH:0,dx:0,dy:sign};
      case 180:return {x:sign>0?0:NW,y:120-y,dx:-sign,dy:0};
      case 270:return {x,y:sign>0?0:NH,dx:0,dy:-sign};
      default: return {x:sign>0?NW:0,y,dx:sign,dy:0};
    }
  }
  function gAnchor(g,end,dir){
    const n=g.nodes.find(n=>n.id===end.node);if(!n)return null;
    const i=(dir==='in'?GD[n.type].ins:GD[n.type].outs).indexOf(end.port);
    if(i<0)return null;
    const p=gPortPosition(n,dir,i);
    return {...p,x:n.x+p.x,y:n.y+p.y};
  }
  // Bottom edge is 112 px from the top, between routing grid lines.
  const stub=p=>({x:p.x+p.dx*GRID,y:gSnap(p.y+p.dy*GRID)});
  const gSegment=(ax,ay,bx,by)=>{const a=ax+','+ay,b=bx+','+by;return a<b?a+'|'+b:b+'|'+a};
  function gRoute(g,l,occupied=new Set()){
   const a=gAnchor(g,l.from,'out'),b=gAnchor(g,l.to,'in');if(!a||!b)return [];
   const s=stub(a),t=stub(b);const cols=GW/GRID+1,rows=GH/GRID+1,key=(x,y)=>y*cols+x;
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
   for(const l of g.links){
    const pts=gRoute(g,l,occupied);
    routes.set(l.id,pts);
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i];
      let x=gSnap(a.x),y=gSnap(a.y);
      const dx=gSnap(b.x)-x,dy=gSnap(b.y)-y;
      const steps=(Math.abs(dx)+Math.abs(dy))/GRID;
      for(let j=0;j<steps;j++){
        const nx=x+Math.sign(dx)*GRID,ny=y+Math.sign(dy)*GRID;
        occupied.add(gSegment(x,y,nx,ny));x=nx;y=ny;
      }
    }
   }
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

  return { GD, GP, GW, GH, NW, NH, GRID, gBlank, gClone, gClamp, gPos, gId, gEndEq, gLinkError, gNormalize, gValidate, gRectFree, gSlot, gPortPosition, gRouteAll, SB_EXAMPLES, sbExampleProject };
})();
