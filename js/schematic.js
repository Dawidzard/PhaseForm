'use strict';

/* Derived schematic: existing states and connections are the sole source of truth. */
let systemSignature='';
function schematicKind(a,b,branch,merge){
  if(!a||!b||a.status!=='ok'||b.status!=='ok')return {type:'unknown',title:'Unsolved',sub:'Pending properties'};
  const k=classify(a,b),dh=b.h-a.h,dp=b.p-a.p;
  if(branch && Math.abs(dp)<=Math.max(.01,Math.abs(a.p)*.002) && Number.isFinite(a.x)&&a.x>0&&a.x<1&&Number.isFinite(b.x))return {type:'branch',title:b.x>.99?'Vapor branch':b.x<.01?'Liquid branch':'Phase branch',sub:'Inferred phase split'};
  if(k.kind==='comp')return {type:'compressor',title:'Compressor',sub:k.name};
  if(k.kind==='throttle'&&dp<0)return {type:'valve',title:'Expansion valve',sub:'h ≈ const'};
  if(merge&&k.kind==='isobar')return {type:'branch',title:'Cooling / merge',sub:'Merge topology'};
  if(k.kind==='isobar'){
    const n=k.name.toLowerCase();
    if(n.includes('condensation'))return {type:'cooler',title:'Condenser',sub:k.name};
    if(n.includes('evaporation'))return {type:'heater',title:'Evaporator',sub:k.name};
    if(n.includes('gas cooling'))return {type:'cooler',title:'Gas cooler',sub:k.name};
    return {type:dh<0?'cooler':'heater',title:dh<0?'Heat rejection':'Heat addition',sub:k.name};
  }
  return {type:'unknown',title:k.name,sub:k.sub||'Device unspecified'};
}
function systemSymbol(g,type,x,y){
  const d={compressor:'M-12 -12L12 -6V6L-12 12Z M-17 0H-12 M12 0H17',valve:'M-13 -10L13 10V-10L-13 10Z',cooler:'M-16 0H-12L-7 -10L0 10L7 -10L12 0H16',heater:'M-16 0H-12L-7 -10L0 10L7 -10L12 0H16',branch:'M-13 0H0M0 0L13 -10M0 0L13 10',unknown:'M-9 0H9M0 -9V9'}[type];
  const icon=E('g',{transform:`translate(${x} ${y})`,class:'sys-symbol'});icon.append(E('path',{d}));if(type==='compressor')icon.append(E('circle',{cx:0,cy:0,r:19}));g.append(icon);
}
function renderSystemSchematic(){
  const box=$('systemSchematic'),svg=$('systemSvg');if(!box||!svg)return;
  box.dataset.flow=String(showFlow&&!motion.matches);
  const sig=JSON.stringify([S.states.map(q=>[q.id,q.label,q.status,q.p,q.h,q.T,q.x,q.s]),S.conns.map(c=>[c.a,c.b]),S.unit,S.fluid,engine]);
  if(sig===systemSignature)return;systemSignature=sig;svg.replaceChildren();
  const stateMap=new Map(S.states.map(st=>[st.id,st])),edges=S.conns.map((c,i)=>({c,i})).filter(({c})=>stateMap.has(c.a)&&stateMap.has(c.b));
  const ins=new Map(),outs=new Map();for(const {c} of edges){ins.set(c.b,(ins.get(c.b)||0)+1);outs.set(c.a,(outs.get(c.a)||0)+1)}
  const linked=S.states.filter(st=>ins.has(st.id)||outs.has(st.id)),refs=S.states.filter(st=>!ins.has(st.id)&&!outs.has(st.id));
  $('systemCounts').textContent=`${linked.length} CONNECTED · ${edges.length} PROCESSES · ${refs.length} UNCONNECTED`;
  const W=Math.max(1000,linked.length*92),H=Math.max(620,linked.length*45),cx=W/2,cy=(H-70)/2,rx=W/2-135,ry=(H-70)/2-72;
  const refRows=Math.ceil(refs.length/Math.max(1,Math.floor((W-40)/120))),extra=refRows?refRows*62+22:0;
  svg.setAttribute('viewBox',`0 0 ${W} ${H+extra}`);svg.style.aspectRatio=`${W}/${H+extra}`;
  const defs=E('defs'),pat=E('pattern',{id:'sysGrid',width:20,height:20,patternUnits:'userSpaceOnUse'});pat.append(E('circle',{cx:2,cy:2,r:.8,fill:'var(--line)'}));defs.append(pat);svg.append(defs,E('rect',{width:W,height:H+extra,fill:'url(#sysGrid)'}));
  if(!S.states.length){svg.append(E('text',{x:W/2,y:H/2-12,'text-anchor':'middle',fill:'var(--ink)','font-size':20},'No thermodynamic states'),E('text',{x:W/2,y:H/2+16,'text-anchor':'middle',fill:'var(--muted)','font-size':12},'Add states and connect them to derive a system schematic.'));return;}
  // Order follows directed connectivity, with the first unvisited branch continued afterwards.
  const order=[],seen=new Set();for(const st of linked){let id=st.id;while(id!=null&&!seen.has(id)){seen.add(id);order.push(stateMap.get(id));id=edges.find(e=>e.c.a===id&&!seen.has(e.c.b))?.c.b;}}
  const pos=new Map();order.forEach((st,i)=>{const ang=(i/order.length)*Math.PI*2+Math.PI*.75;pos.set(st.id,{x:cx+rx*Math.cos(ang),y:cy+ry*Math.sin(ang),i})});
  // Four-state loops use a clean rectangular routing; additional states use ring ordering.
  if(order.length===4){[[cx-rx*.86,cy+ry*.77],[cx-rx*.86,cy-ry*.77],[cx+rx*.86,cy-ry*.77],[cx+rx*.86,cy+ry*.77]].forEach(([x,y],i)=>pos.set(order[i].id,{x,y,i}));}
  svg.append(E('text',{x:18,y:24,fill:'var(--muted)','font-size':10},'FLOW NETWORK / '+S.fluid),E('text',{x:W-18,y:24,'text-anchor':'end',fill:'var(--muted)','font-size':10},'INFERRED TOPOLOGY · NOT TO SCALE'));
  const pipes=E('g'),devices=E('g'),nodes=E('g');svg.append(pipes,devices,nodes);
  edges.forEach(({c,i})=>{
    const a=stateMap.get(c.a),b=stateMap.get(c.b),A=pos.get(c.a),B=pos.get(c.b);if(!A||!B)return;
    const k=schematicKind(a,b,(outs.get(c.a)||0)>1,(ins.get(c.b)||0)>1),g=E('g',{class:'sys-edge','data-system-process':i,tabindex:0,role:'button','aria-label':`${a.label} to ${b.label}: ${k.title}`});
    const dx=B.x-A.x,dy=B.y-A.y,L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,adj=Math.abs(A.i-B.i)===1||Math.abs(A.i-B.i)===order.length-1;
    let mx=(A.x+B.x)/2,my=(A.y+B.y)/2;
    if(adj&&order.length!==4){const ox=mx-cx,oy=my-cy,n=Math.hypot(ox,oy)||1;mx+=ox/n*21;my+=oy/n*21;}
    if(A===B){mx=A.x+65;my=A.y-55;}
    const x1=A.x+ux*15,y1=A.y+uy*15,x2=B.x-ux*15,y2=B.y-uy*15;
    const d=A===B?`M${A.x+12} ${A.y} Q${mx+50} ${my-60} ${mx} ${my} Q${mx-20} ${my+35} ${A.x} ${A.y-13}`:`M${x1} ${y1} L${mx} ${my} L${x2} ${y2}`;
    const pipe=E('path',{d,class:'sys-pipe'});g.append(pipe,E('path',{d,class:'sys-flow'}),E('path',{d,class:'sys-hit'}));
    // Flow arrow on the exit leg, away from the symbol.
    const ax=mx+(x2-mx)*.72,ay=my+(y2-my)*.72,tx=x2-mx,ty=y2-my,tL=Math.hypot(tx,ty)||1,ex=tx/tL,ey=ty/tL;g.append(E('path',{d:`M${ax+6*ex} ${ay+6*ey}L${ax-5*ex-4*ey} ${ay-5*ey+4*ex}L${ax-5*ex+4*ey} ${ay-5*ey-4*ex}Z`,fill:'var(--isoink)'}));
    // A single process represents a possible device, not a confirmed hardware instance.
    const bw=142,bh=52,card=E('rect',{x:mx-bw/2,y:my-bh/2,width:bw,height:bh,rx:3,class:'sys-device'});g.append(card);systemSymbol(g,k.type,mx-bw/2+23,my);
    const label=k.title.length>17?k.title.slice(0,16)+'…':k.title;g.append(E('text',{x:mx-bw/2+47,y:my-4,class:'sys-title'},label),E('text',{x:mx-bw/2+47,y:my+12,class:'sys-sub'},`${a.label} → ${b.label}`));g.append(E('title',{},`${a.label} → ${b.label} · ${k.title} · ${k.sub}`));devices.append(g);
  });
  function drawNode(st,P,reference=false){const g=E('g',{class:'sys-node','data-system-state':st.id,tabindex:0,role:'button','aria-label':`State ${st.label}${reference?' (unconnected)':''}`});const junction=(ins.get(st.id)||0)>1||(outs.get(st.id)||0)>1;g.append(E('circle',{cx:P.x,cy:P.y,r:15,class:'sys-node-ring'}),E('circle',{cx:P.x,cy:P.y,r:10,fill:colorOf(st.id)}),E('text',{x:P.x,y:P.y+3.5,'text-anchor':'middle',fill:'#fff','font-size':9,'font-weight':700},String(st.label).slice(0,5)));if(junction){g.append(E('circle',{cx:P.x,cy:P.y,r:19,fill:'none',stroke:'var(--accent)','stroke-dasharray':'3 3','stroke-width':1.2}));}if(reference){g.append(E('text',{x:P.x,y:P.y+29,'text-anchor':'middle',class:'sys-state-label'},'State '+st.label));}g.append(E('title',{},`State ${st.label}${junction?' · branch/merge junction':''}${reference?' · no connection':''}`));nodes.append(g);}
  order.forEach(st=>drawNode(st,pos.get(st.id)));
  if(refs.length){svg.append(E('path',{d:`M20 ${H-12}H${W-20}`,stroke:'var(--line)'}),E('text',{x:20,y:H+5,fill:'var(--muted)','font-size':10},'UNCONNECTED / REFERENCE STATES'));const per=Math.max(1,Math.floor((W-40)/120));refs.forEach((st,i)=>drawNode(st,{x:75+i%per*120,y:H+30+Math.floor(i/per)*62},true));}
  updateSystemFocus();
}
function updateSystemFocus(){const svg=$('systemSvg');if(!svg)return;const f=activeFocus(),c=f?.type==='process'?f.id:null,ids=f?.type==='state'?[f.id]:c?[c.a,c.b]:[];svg.querySelectorAll('[data-system-state]').forEach(el=>{const id=Number(el.dataset.systemState);el.classList.toggle('focused',ids.includes(id));el.classList.toggle('selected',sameFocus(pinnedFocus,stateFocus(id)))});svg.querySelectorAll('[data-system-process]').forEach(el=>{const p=processFocus(el.dataset.systemProcess);el.classList.toggle('focused',sameFocus(f,p));el.classList.toggle('selected',sameFocus(pinnedFocus,p))});}
function systemTarget(el){const g=el?.closest?.('[data-system-state],[data-system-process]');if(!g)return null;return g.hasAttribute('data-system-state')?stateFocus(g.dataset.systemState):processFocus(g.dataset.systemProcess)}
$('systemSvg').addEventListener('pointerover',e=>{const f=systemTarget(e.target);if(!sameFocus(f,systemTarget(e.relatedTarget)))setHover(f)});
$('systemSvg').addEventListener('pointerout',e=>{const f=systemTarget(e.relatedTarget);if(!sameFocus(f,systemTarget(e.target)))setHover(f)});
$('systemSvg').addEventListener('focusin',e=>setHover(systemTarget(e.target)));
$('systemSvg').addEventListener('focusout',e=>setHover(systemTarget(e.relatedTarget)));
$('systemSvg').addEventListener('click',e=>{const f=systemTarget(e.target);if(f)pinFocus(f)});
$('systemSvg').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){const f=systemTarget(e.target);if(f){e.preventDefault();pinFocus(f)}}});
