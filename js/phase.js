'use strict';

/* Iteration 07: an orthographic 3D view of measured/calculated thermodynamic data.
   The ruled two-phase surface uses h=(1-x)hL+xhV and s=(1-x)sL+xsV.
   No single-phase surface is extrapolated. Cached process paths are used unchanged. */
const phaseCanvas=$('phaseCanvas'),phaseCtx=phaseCanvas.getContext('2d');
const phaseCamera={yaw:-.42,pitch:.55,zoom:1,dx:0,dy:0};
let phaseRAF=0,phaseHits=[],phaseSurface=true,phaseWire=true,phaseContext=false;
function resetPhaseCamera(){Object.assign(phaseCamera,{yaw:-.42,pitch:.55,zoom:1,dx:0,dy:0});schedulePhase()}
function schedulePhase(){if(!$('phaseLandscape').hidden&&!phaseRAF)phaseRAF=requestAnimationFrame(()=>{phaseRAF=0;drawPhase()})}
function phaseValid(q){return q&&Number.isFinite(q.h)&&Number.isFinite(q.s)&&Number.isFinite(q.p)&&q.p>0}
function phaseMix(q,x){return {h:q.hL+(q.hV-q.hL)*x,s:q.sL+(q.sV-q.sL)*x,p:q.p}}
function drawPhase(){
  if($('phaseLandscape').hidden||!phaseCtx)return;
  const rect=phaseCanvas.getBoundingClientRect(),w=Math.round(rect.width),h=Math.round(rect.height);if(w<10||h<10)return;
  const dpr=Math.min(2,window.devicePixelRatio||1);if(phaseCanvas.width!==Math.round(w*dpr)||phaseCanvas.height!==Math.round(h*dpr)){phaseCanvas.width=Math.round(w*dpr);phaseCanvas.height=Math.round(h*dpr)}
  const ctx=phaseCtx;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);phaseHits=[];
  const css=getComputedStyle(document.documentElement),col=n=>css.getPropertyValue(n).trim();
  const C={bg:col('--plot'),ink:col('--ink'),muted:col('--muted'),line:col('--line'),grid:col('--grid'),accent:col('--accent'),liq:col('--liq'),vap:col('--vap'),iso:col('--isoink'),cycle:col('--cycle')};
  ctx.fillStyle=C.bg;ctx.fillRect(0,0,w,h);
  const rows=(sat?.pts||[]).filter(q=>phaseValid(phaseMix(q,0))&&phaseValid(phaseMix(q,1)));
  const states=S.states.filter(q=>q.status==='ok'&&phaseValid(q));
  const paths=S.conns.map((c,i)=>{const a=stById(c.a),b=stById(c.b);return {c,i,pts:ccAccounting(c)?[]:(c.path||[]).filter(phaseValid),ends:[a,b].filter(q=>q?.status==='ok'&&phaseValid(q))}});
  const data=[...states,...paths.flatMap(q=>q.pts),...rows.flatMap(q=>[phaseMix(q,0),phaseMix(q,1)])];
  const iso=(grid?.p||[]).map(q=>q.pts.filter(phaseValid));
  $('phaseStatus').textContent=rows.length?'TWO-PHASE MANIFOLD / '+S.fluid:'CYCLE SPACE / '+S.fluid;
  $('phaseData').textContent=`${rows.length} saturation samples · ${states.length} solved states · ${paths.filter(q=>q.pts.length>1).length} computed paths`;
  $('phaseContext').disabled=!iso.some(a=>a.length>1);$('phaseContext').title=$('phaseContext').disabled?'Computed isobars require a full CoolProp field or saved field cache':'Show computed isobars';
  $('phaseNote').textContent=rows.length?'Surface: linear mass-quality interpolation of saturated h and s at each pressure; pseudo-pure blends approximate. Single-phase regions are not meshed. Dashed paths indicate endpoints only.':'Saturation data unavailable. Only available solved states and paths are shown; load CoolProp for the surface.';
  if(!data.length){ctx.fillStyle=C.muted;ctx.font='13px system-ui';ctx.textAlign='center';ctx.fillText('No thermodynamic data · load CoolProp or add solved states',w/2,h/2);return}
  const vals=[data.map(q=>q.h),data.map(q=>q.s),data.map(q=>Math.log10(q.p))];
  const ranges=vals.map(a=>{let lo=Math.min(...a),hi=Math.max(...a);if(hi-lo<1e-8){lo-=.5;hi+=.5}const pad=(hi-lo)*.055;return [lo-pad,hi+pad]});
  // Normalized, independently scaled axes, with a true log-pressure coordinate.
  const norm=(v,i)=>2*(v-ranges[i][0])/(ranges[i][1]-ranges[i][0])-1;
  const cy=Math.cos(phaseCamera.yaw),sy=Math.sin(phaseCamera.yaw),cp=Math.cos(phaseCamera.pitch),sp=Math.sin(phaseCamera.pitch);
  const scale=Math.min(w*.29,h*.255)*phaseCamera.zoom;
  function proj(x,y,z){const a=cy*x-sy*y,b=sy*x+cy*y;return {x:w*.5+phaseCamera.dx+scale*a,y:h*.49+phaseCamera.dy-scale*(z*cp-b*sp),d:b*cp+z*sp}}
  const P=q=>proj(norm(q.h,0),norm(q.s,1),norm(Math.log10(q.p),2));
  function line(a,b,color,width=1,dash=[]){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([])}
  function poly(pts,color,width=1,dash=[]){if(pts.length<2)return;ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([])}
  function label(p,t,color=C.muted,align='center'){ctx.font='10px ui-monospace, Consolas, monospace';ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(t,p.x,p.y)}
  // Reference box and actual axis values.
  for(let i=0;i<=4;i++){const v=-1+i*.5;line(proj(v,-1,-1),proj(v,1,-1),C.grid);line(proj(-1,v,-1),proj(1,v,-1),C.grid);line(proj(-1,1,v),proj(1,1,v),C.grid);line(proj(-1,-1,v),proj(-1,1,v),C.grid)}
  for(const axis of [0,1,2]){const a=[-1,-1,-1],b=a.slice();b[axis]=1;line(proj(...a),proj(...b),C.muted,1.2);for(let i=0;i<=4;i++){if(axis===1&&i===0)continue;const v=-1+i*.5,pos=a.slice();pos[axis]=v;const q=proj(...pos);const value=ranges[axis][0]+i/4*(ranges[axis][1]-ranges[axis][0]);label({x:q.x+(axis===2?-9:0),y:q.y+(axis===2?3:15)},axis===2?fp(pOut(10**value),3):fp(value,3),C.muted,axis===2?'right':'center')}const end=proj(...b);label({x:end.x+(axis===2?-9:0),y:end.y+(axis===2?-12:31)},['h · kJ/kg','s · kJ/(kg·K)',`p · ${S.unit} (log)`][axis],C.ink,axis===2?'right':'center')}
  // Surface tiles are sorted by depth, then the quality mesh and boundaries are drawn.
  const mesh=rows.filter((q,i)=>i%Math.max(1,Math.floor(rows.length/64))===0||i===rows.length-1).map(q=>Array.from({length:17},(_,i)=>P(phaseMix(q,i/16))));
  if(phaseSurface&&mesh.length>1){const tiles=[];for(let j=0;j<mesh.length-1;j++)for(let i=0;i<16;i++){const a=[mesh[j][i],mesh[j][i+1],mesh[j+1][i+1],mesh[j+1][i]];tiles.push({a,d:a.reduce((n,p)=>n+p.d,0)/4,i,j})}tiles.sort((a,b)=>a.d-b.d);for(const t of tiles){ctx.beginPath();ctx.moveTo(t.a[0].x,t.a[0].y);t.a.slice(1).forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath();const f=t.i/15;ctx.fillStyle=`rgba(${Math.round(55+135*f)},${Math.round(144-31*f)},${Math.round(177-100*f)},${.20+.10*t.j/mesh.length})`;ctx.fill()}}
  if(phaseWire&&mesh.length){ctx.globalAlpha=.55;for(let i=0;i<=16;i+=2)poly(mesh.map(row=>row[i]),C.iso,.75);for(let j=0;j<mesh.length;j+=Math.max(1,Math.floor(mesh.length/14)))poly(mesh[j],C.iso,.65);ctx.globalAlpha=1}
  if(mesh.length){poly(mesh.map(r=>r[0]),C.liq,2);poly(mesh.map(r=>r[16]),C.vap,2);if(sat?.cp&&phaseValid(sat.cp)){const p=P(sat.cp);ctx.fillStyle=C.ink;ctx.beginPath();ctx.arc(p.x,p.y,3.5,0,Math.PI*2);ctx.fill();label({x:p.x+7,y:p.y-9},'Critical point',C.muted,'left')}}
  if(phaseContext&&iso.length){ctx.globalAlpha=.45;for(const pts of iso){const runs=[];let run=[];for(const q of pts){const a=[norm(q.h,0),norm(q.s,1),norm(Math.log10(q.p),2)];if(a.every(x=>Math.abs(x)<1.05))run.push(P(q));else{if(run.length>1)runs.push(run);run=[]}}if(run.length>1)runs.push(run);runs.forEach(r=>poly(r,C.iso,1,[4,3]))}ctx.globalAlpha=1}
  const f=activeFocus(),focusedIds=f?.type==='state'?[f.id]:f?.type==='process'?[f.id.a,f.id.b]:[];
  // Keep analysis overlay readable; no surface occlusion hides the modeled cycle.
  for(const q of paths){const real=q.pts.length>1,pts=(real?q.pts:q.ends).map(P);if(pts.length<2)continue;const selected=f?.type==='process'&&f.id===q.c;ctx.globalAlpha=f&&!selected ? .58 : 1;poly(pts,C.bg,selected?6:4);poly(pts,selected?C.accent:C.cycle,selected?3:1.8,real?[]:[5,4]);ctx.globalAlpha=1;for(let j=1;j<pts.length;j++)phaseHits.push({type:'process',id:q.i,a:pts[j-1],b:pts[j]})}
  const dots=states.map(q=>({q,p:P(q)})).sort((a,b)=>a.p.d-b.p.d);
  for(const {q,p} of dots){const sel=focusedIds.includes(q.id);if(sel){ctx.beginPath();ctx.arc(p.x,p.y,10,0,Math.PI*2);ctx.strokeStyle=C.accent;ctx.lineWidth=2;ctx.stroke()}ctx.beginPath();ctx.arc(p.x,p.y,sel?5.5:4.5,0,Math.PI*2);ctx.fillStyle=colorOf(q.id);ctx.fill();ctx.strokeStyle=C.bg;ctx.lineWidth=1.5;ctx.stroke();ctx.font='bold 11px ui-monospace,monospace';ctx.textAlign='left';ctx.lineWidth=3;ctx.strokeStyle=C.bg;ctx.strokeText(q.label,p.x+8,p.y-6);ctx.fillStyle=sel?C.accent:C.ink;ctx.fillText(q.label,p.x+8,p.y-6);phaseHits.push({type:'state',id:q.id,p})}
}
function phasePick(e){const r=phaseCanvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let best=null,dist=12;for(const q of phaseHits){if(q.type!=='state')continue;const d=Math.hypot(x-q.p.x,y-q.p.y);if(d<dist){dist=d;best=stateFocus(q.id)}}if(best)return best;dist=7;for(const q of phaseHits){if(q.type!=='process')continue;const dx=q.b.x-q.a.x,dy=q.b.y-q.a.y,t=Math.max(0,Math.min(1,((x-q.a.x)*dx+(y-q.a.y)*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(x-q.a.x-t*dx,y-q.a.y-t*dy);if(d<dist){dist=d;best=processFocus(q.id)}}return best}
const phasePointers=new Map();let phaseGesture=null,phaseMoved=false;
function phaseStart(){const a=[...phasePointers.values()];if(a.length===2){phaseGesture={kind:'pinch',distance:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y),zoom:phaseCamera.zoom};phaseMoved=true}else if(a.length===1)phaseGesture={kind:'drag',x:a[0].x,y:a[0].y,pan:a[0].pan,yaw:phaseCamera.yaw,pitch:phaseCamera.pitch,dx:phaseCamera.dx,dy:phaseCamera.dy};else phaseGesture=null}
const phaseZoom=z=>phaseCamera.zoom=Math.max(.35,Math.min(5,z));
phaseCanvas.addEventListener('pointerdown',e=>{if(!phasePointers.size)phaseMoved=false;phaseCanvas.setPointerCapture(e.pointerId);phasePointers.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:e.shiftKey||e.button===1});phaseStart();phaseCanvas.classList.add('dragging')});
phaseCanvas.addEventListener('pointermove',e=>{if(!phasePointers.has(e.pointerId)){setHover(phasePick(e));return}phasePointers.set(e.pointerId,{...phasePointers.get(e.pointerId),x:e.clientX,y:e.clientY});const g=phaseGesture;if(!g)return;const a=[...phasePointers.values()];if(g.kind==='pinch'&&a.length===2){phaseZoom(g.zoom*Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)/Math.max(1,g.distance));schedulePhase();return}if(g.kind==='drag'&&a.length===1){const dx=a[0].x-g.x,dy=a[0].y-g.y;if(Math.hypot(dx,dy)>4)phaseMoved=true;if(!phaseMoved)return;if(g.pan){phaseCamera.dx=g.dx+dx;phaseCamera.dy=g.dy+dy}else{phaseCamera.yaw=g.yaw+dx*.009;phaseCamera.pitch=Math.max(-1.45,Math.min(1.45,g.pitch+dy*.009))}setHover(null);schedulePhase()}});
function phaseEnd(e){const was=phasePointers.has(e.pointerId);phasePointers.delete(e.pointerId);if(!phasePointers.size){phaseCanvas.classList.remove('dragging');if(was&&!phaseMoved&&e.type==='pointerup'){const f=phasePick(e);if(f)pinFocus(f)}phaseGesture=null}else phaseStart()}
phaseCanvas.addEventListener('pointerup',phaseEnd);phaseCanvas.addEventListener('pointercancel',phaseEnd);phaseCanvas.addEventListener('pointerleave',()=>{if(!phasePointers.size)setHover(null)});
phaseCanvas.addEventListener('wheel',e=>{e.preventDefault();phaseZoom(phaseCamera.zoom*Math.exp(-e.deltaY*.0013));schedulePhase()},{passive:false});
phaseCanvas.addEventListener('dblclick',resetPhaseCamera);$('phaseReset').addEventListener('click',resetPhaseCamera);
phaseCanvas.addEventListener('keydown',e=>{const k=e.key;if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'].includes(k))return;e.preventDefault();if(k==='Home')resetPhaseCamera();else if(k==='+'||k==='=')phaseZoom(phaseCamera.zoom*1.15);else if(k==='-')phaseZoom(phaseCamera.zoom/1.15);else if(k==='ArrowLeft')phaseCamera.yaw-=.12;else if(k==='ArrowRight')phaseCamera.yaw+=.12;else phaseCamera.pitch=Math.max(-1.45,Math.min(1.45,phaseCamera.pitch+(k==='ArrowUp'?.1:-.1)));schedulePhase()});
for(const [id,action] of [['phaseMesh',()=>phaseSurface=!phaseSurface],['phaseWire',()=>phaseWire=!phaseWire],['phaseContext',()=>phaseContext=!phaseContext]])$(id).addEventListener('click',e=>{e.currentTarget.setAttribute('aria-pressed',String(action()));schedulePhase()});
new ResizeObserver(schedulePhase).observe(phaseCanvas);
