'use strict';

/* ---------- process paths ---------- */
function procKind(A,B){
  const sameP=Math.abs(B.p-A.p)<=1e-4*Math.max(A.p,B.p),sameH=Math.abs(B.h-A.h)<=Math.max(.02,1e-5*Math.abs(A.h));
  return {sameP,sameH};
}
function processPath(c){
  if(ccAccounting(c))return null;
  const A=stById(c.a),B=stById(c.b);
  if(!properties.ready||!A||!B||A.status!=='ok'||B.status!=='ok')return null;
  const {sameP,sameH}=procKind(A,B),pts=[],N=48;
  if(sameP&&sameH)return null;
  const push=(pr,x,y)=>{try{pts.push(flash(pr,x,y))}catch(_){}};
  if(sameP){
    const hs=[];for(let i=0;i<=N;i++)hs.push(A.h+(B.h-A.h)*i/N);
    try{const L=flash('PQ',A.p,0),V=flash('PQ',A.p,1);[L.h,V.h].forEach(h=>{if((h-A.h)*(h-B.h)<0)hs.push(h)})}catch(_){}
    hs.sort((x,y)=>B.h>=A.h?x-y:y-x).forEach(h=>push('PH',A.p,h));
  }else{
    const l1=Math.log(A.p),l2=Math.log(B.p);
    for(let i=0;i<=N;i++){const f=i/N,p=Math.exp(l1+(l2-l1)*f);if(sameH)push('PH',p,A.h);else push('PS',p,A.s+(B.s-A.s)*f)}
  }
  return pts.length>2?pts.map(q=>({p:q.p,h:q.h,s:q.s,T:q.T})):null;
}
// Saturated-liquid and -vapor enthalpy at pressure p [kPa], interpolated in ln p from the dome data.
function satH(p){
  const q=sat?.pts;if(!q||p<q[0].p||p>q[q.length-1].p)return null;
  let i=1;while(i<q.length-1&&q[i].p<p)i++;
  const a=q[i-1],b=q[i],f=(Math.log(p)-Math.log(a.p))/(Math.log(b.p)-Math.log(a.p));
  return {hL:a.hL+f*(b.hL-a.hL),hV:a.hV+f*(b.hV-a.hV)};
}
function classify(A,B){
  const {sameP,sameH}=procKind(A,B),dh=B.h-A.h,dp=B.p-A.p;
  if(sameP&&sameH)return {name:'Same state',kind:''};
  if(sameP){
    let seg=[];
    if(sat&&A.p<sat.pc*.9999){
      try{
        let hL,hV;if(properties.ready){hL=flash('PQ',A.p,0).h;hV=flash('PQ',A.p,1).h}else{const r=satH(A.p);if(!r)throw 0;hL=r.hL;hV=r.hV}
        const L={h:hL},V={h:hV},lo=Math.min(A.h,B.h),hi=Math.max(A.h,B.h),e=.05;
        if(dh<0){if(hi>V.h+e)seg.push('desuperheating');if(Math.min(hi,V.h)-Math.max(lo,L.h)>e)seg.push('condensation');if(lo<L.h-e)seg.push('subcooling')}
        else{if(lo<L.h-e)seg.push('liquid heating');if(Math.min(hi,V.h)-Math.max(lo,L.h)>e)seg.push('evaporation');if(hi>V.h+e)seg.push('superheating')}
      }catch(_){}
    }else if(sat&&A.p>=sat.pc)seg.push(dh<0?'gas cooling':'gas heating');
    const name=seg.length?seg.join(' + '):(dh<0?'isobaric cooling':'isobaric heating');
    return {name:name[0].toUpperCase()+name.slice(1),sub:'isobaric',kind:'isobar'};
  }
  if(sameH)return {name:dp<0?'Throttling':'Isenthalpic process',sub:'h = const',kind:'throttle'};
  if(dp>0){
    const isen=Math.abs(B.s-A.s)<=2e-4*Math.max(1,Math.abs(A.s));
    if(isen)return {name:'Isentropic compression',sub:'s = const',kind:'comp'};
    let sub='s increases';
    if(properties.ready){try{const h2s=flash('PS',B.p,A.s).h;sub=`η_is = ${fx((h2s-A.h)/dh,3)}`}catch(_){}}
    return {name:'Compression',sub,kind:'comp'};
  }
  return {name:'Expansion',sub:Math.abs(B.s-A.s)<2e-4*Math.max(1,Math.abs(A.s))?'s = const':'',kind:'exp'};
}

function niceStep(raw){const p=10**Math.floor(Math.log10(raw)),c=[1,2,2.5,5,10].map(k=>k*p);return c.reduce((b,v)=>Math.abs(Math.log(v/raw))<Math.abs(Math.log(b/raw))?v:b)}
function steps(a,b,n){const st=niceStep((b-a)/n),r=[];for(let v=Math.ceil(a/st)*st;v<=b+1e-9;v+=st)r.push(Number(v.toPrecision(10)));return r}
const logs=(a,b,n)=>Array.from({length:n+1},(_,i)=>Math.exp(Math.log(a)+(Math.log(b)-Math.log(a))*i/n));
function tsIsobar(pk){
  if(!properties.ready)return null;
  const pts=[],add=(pr,A,B)=>{try{const r=flash(pr,A,B);pts.push({p:r.p,T:r.T,s:r.s,h:r.h})}catch(_){}};
  const Tmin=sat?sat.pts[0].TL:-100;
  if(sat&&pk<sat.pc*.999){
    let L,V;try{L=flash('PQ',pk,0);V=flash('PQ',pk,1)}catch(_){return null}
    for(let i=0;i<=30;i++)add('PT',pk,Math.max(Tmin+.5,L.T-90)+(L.T-.15-Math.max(Tmin+.5,L.T-90))*i/30);
    for(let i=0;i<=8;i++)add('PQ',pk,i/8);
    for(let i=1;i<=40;i++)add('PT',pk,V.T+.15+170*i/40);
  }else{const Tc=sat?sat.cp.T:100;for(let i=0;i<=80;i++)add('PT',pk,Math.max(Tmin+.5,Tc-110)+290*i/80)}
  return pts.length>3?pts:null;
}
let gridTok=0,gridBuilding=false;
function qualityGrid(){
  const g={T:[],s:[],x:[],p:[],h:[]};if(!sat?.pts?.length)return g;
  for(let k=1;k<20;k++){const x=k/20;g.x.push({v:x,pts:sat.pts.map(q=>({p:q.p,h:q.hL+x*(q.hV-q.hL),s:q.sL+x*(q.sV-q.sL),T:q.TL+x*(q.TV-q.TL)}))})}return g;
}
function fieldStatus(){
  const e=$('isoStatus');if(!e)return;
  $('isoDensity').disabled=!showGrid;
  e.dataset.state=!showGrid?'off':grid?'ready':gridBuilding?'loading':'partial';
  e.textContent=!showGrid?'Field hidden':grid?(engine==='ready'?'Full field':'Cached full field'):gridBuilding?'Computing field…':sat?'Quality only · full field needs CoolProp':'Waiting for CoolProp';
}
function fieldLines(g,k){
  const a=g[k]||[];if(isoDensity==='dense')return a;
  if(k==='x')return a.filter(l=>Math.round(l.v*20)%(isoDensity==='standard'?2:4)===0);
  const stride=isoDensity==='standard'?2:4;
  return a.filter((_,i)=>i%stride===0);
}
function invalidateGrid(){++gridTok;gridBuilding=false;grid=null;fieldStatus()}

const tick=()=>new Promise(r=>setTimeout(r,0));
async function buildGrid(){
  if(!properties.ready||!sat||gridBuilding)return;
  gridBuilding=true;fieldStatus();
  const tok=++gridTok,sp=sat.pts,pmin=sp[0].p,pc=sat.pc,pmax=pc*4,Tmin=sp[0].TL,Tc=sat.cp.T;
  const g=qualityGrid(),tf=(pr,A,B)=>{try{return flash(pr,A,B)}catch(_){return null}};
  // quality lines from the saturation data
  // The same saturation-based quality lines are also available offline.
  // isotherms (p–h)
  for(const T of steps(Tmin,Tc+.7*(Tc-Tmin),26)){
    const line=[];
    if(T<Tc-.3){
      const V=tf('TQ',T,1),L=tf('TQ',T,0);if(!V||!L)continue;
      for(const p of logs(pmin,V.p*.997,26)){const r=tf('PT',p,T);if(r)line.push(r)}
      line.push(V,L);
      for(const p of logs(L.p*1.003,pmax,18)){const r=tf('PT',p,T);if(r)line.push(r)}
    }else for(const p of logs(pmin,pmax,46)){const r=tf('PT',p,T);if(r)line.push(r)}
    if(line.length>3)g.T.push({v:T,pts:line});
    await tick();if(tok!==gridTok)return;
  }
  // isentropes (p–h), vapor side of the critical point
  const sC=sat.cp.s,sMax=Math.max(...sp.map(q=>q.sV));
  for(const s of steps(sC,sMax+.4*(sMax-sp[0].sL),18)){
    if(s<sC)continue;const line=[];
    for(const p of logs(pmin,pmax,50)){const r=tf('PS',p,s);if(r&&r.x==null)line.push(r)}
    if(line.length>3)g.s.push({v:s,pts:line});
    await tick();if(tok!==gridTok)return;
  }
  // isobars (T–s)
  let ps=[];for(let e=Math.floor(Math.log10(pmin));e<=Math.ceil(Math.log10(pc*2));e++)[1,2,5].forEach(k=>{const v=k*10**e;if(v>=pmin*1.5&&v<=pc*2)ps.push(v)});
  // Keep the full 1–2–5 pressure sequence; display density is independent.
  for(const p of ps){const pts=tsIsobar(p);if(pts)g.p.push({v:p,pts});await tick();if(tok!==gridTok)return}
  // isenthalps (T–s)
  const hMax=Math.max(...sp.map(q=>q.hV));
  for(const h of steps(sp[0].hL,hMax+.15*(hMax-sp[0].hL),18)){
    const line=[];for(const p of logs(pmin,pmax,50)){const r=tf('PH',p,h);if(r)line.push(r)}
    if(line.length>3)g.h.push({v:h,pts:line});
    await tick();if(tok!==gridTok)return;
  }
  if(tok!==gridTok)return;grid=g;gridBuilding=false;fieldStatus();drawSoon();save();
}
