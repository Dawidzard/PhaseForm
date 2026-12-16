'use strict';

/* =========================================================================
   Charts
   ========================================================================= */
const SCREEN={plot:'var(--plot)',frame:'var(--line)',grid:'var(--grid-major)',minor:'var(--grid-minor)',tick:'var(--axis-tick)',axis:'var(--ink)',dome:'var(--dome)',liq:'var(--liq)',vap:'var(--vap)',
  iso:'var(--iso)',isoSecondary:'var(--iso-secondary)',isoQuality:'var(--iso-quality)',isoInk:'var(--isoink)',cycle:'var(--cycle)',flow:'var(--flow)',press:'var(--press)',halo:'var(--plot)',ink:'var(--ink)'};
const PRINT={plot:'#ffffff',frame:'#cfd5ea',grid:'#dce2e8',minor:'#edf0f4',tick:'#455164',axis:'#0b0d14',dome:'#f1f4ff',liq:'#1240e0',vap:'#e0243b',
  iso:'#9ba9c1',isoSecondary:'#8ca1ae',isoQuality:'#91a59a',isoInk:'#536079',cycle:'#0b0d14',flow:'#4d7cff',press:'#0f9d76',halo:'#ffffff',ink:'#0b0d14'};
const NS='http://www.w3.org/2000/svg';
function E(tag,attrs={},text){const e=document.createElementNS(NS,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);if(text!==undefined)e.textContent=text;return e}
function niceTicks(a,b,n){const st=niceStep((b-a)/n),r=[];for(let v=Math.ceil(a/st)*st;v<=b+st*1e-9;v+=st)r.push(Number(v.toPrecision(10)));return r}
function logTicks(a,b){
  let r=[];for(let e=Math.floor(Math.log10(a));e<=Math.ceil(Math.log10(b));e++)[1,2,5].forEach(k=>{const v=k*10**e;if(v>=a&&v<=b)r.push(v)});
  if(r.length>11)r=r.filter(v=>/^1|^5/.test(v.toExponential()));
  if(r.length<3){r=[];const st=niceStep((b-a)/5);for(let v=Math.ceil(a/st)*st;v<=b;v+=st)r.push(Number(v.toPrecision(10)))}
  return r;
}
const coords=(kind,q)=>kind==='ph'?{x:q.h,y:pOut(q.p)}:{x:q.s,y:q.T};
function autoRange(kind){
  const pts=[];
  S.states.forEach(s=>{if(s.status==='ok'||(s.h!=null&&s.p!=null))pts.push(coords(kind,s))});
  if(sat)sat.pts.forEach(q=>{pts.push(coords(kind,{p:q.p,h:q.hL,s:q.sL,T:q.TL}),coords(kind,{p:q.p,h:q.hV,s:q.sV,T:q.TV}))});
  S.isobars.forEach(b=>{if(kind==='ph')pts.push({x:NaN,y:pOut(b.p)})});
  const xs=pts.map(p=>p.x).filter(Number.isFinite),ys=pts.map(p=>p.y).filter(v=>Number.isFinite(v)&&(kind!=='ph'||v>0));
  if(!xs.length||!ys.length)return kind==='ph'?{xmin:0,xmax:1800,ymin:.1*100/PU[S.unit],ymax:100*100/PU[S.unit]}:{xmin:0,xmax:8,ymin:-60,ymax:160};
  let x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  if(x0===x1){x0-=1;x1+=1}
  const pad=.06,dx=(x1-x0)*pad;x0-=dx;x1+=dx;
  if(kind==='ph'){if(y0===y1){y0/=1.5;y1*=1.5}const a=Math.log10(y0),b=Math.log10(y1),d=(b-a)*pad;y0=10**(a-d);y1=10**(b+d)}
  else{if(y0===y1){y0-=1;y1+=1}const d=(y1-y0)*pad;y0-=d;y1+=d}
  return {xmin:x0,xmax:x1,ymin:y0,ymax:y1};
}
// Focus is transient view state, never part of thermodynamic inputs or undo history.
let pinnedFocus=null,hoverFocus=null,liveProbe=null;
const sameFocus=(a,b)=>a===b||!!(a&&b&&a.type===b.type&&a.id===b.id);
const stateFocus=id=>({type:'state',id:Number(id)});
const processFocus=i=>S.conns[Number(i)]?{type:'process',id:S.conns[Number(i)]}:null;
function validFocus(f){return f&&(f.type==='state'?stById(f.id):S.conns.includes(f.id))?f:null}
function activeFocus(){pinnedFocus=validFocus(pinnedFocus);hoverFocus=validFocus(hoverFocus);return hoverFocus||pinnedFocus}
function updateFocus(){
  const f=activeFocus(),c=f?.type==='process'?f.id:null,i=c?S.conns.indexOf(c):-1;
  const ids=f?.type==='state'?[f.id]:c?[c.a,c.b]:[];
  for(const svg of [$('ph'),$('ts')]){
    const g=svg.querySelector('[data-layer=focus] .focus-content');if(!g)continue;g.replaceChildren();
    if(c){const p=svg.querySelector(`[data-layer=analysis] path[data-c="${i}"]`);if(p){const d=p.getAttribute('d');g.append(E('path',{d,class:'focus-underlay'}),E('path',{d,class:'focus-path'}))}}
    for(const id of ids){const pt=svg.querySelector(`[data-layer=analysis] .pt[data-sid="${id}"]`),dot=pt?.querySelector('.d');if(!dot)continue;const cx=dot.getAttribute('cx'),cy=dot.getAttribute('cy');g.append(E('circle',{cx,cy,r:10,class:'focus-ring'}),E('circle',{cx,cy,r:4.8,fill:colorOf(id),stroke:'var(--plot)','stroke-width':1.2}));const text=pt.querySelector('text');if(text){const t=text.cloneNode(true);t.setAttribute('class','focus-label');g.append(t)}}
  }
  $('plist').querySelectorAll('li[data-c]').forEach(el=>{const x=processFocus(el.dataset.c);el.classList.toggle('focused',sameFocus(f,x));el.classList.toggle('selected',sameFocus(pinnedFocus,x));el.setAttribute('aria-pressed',String(sameFocus(pinnedFocus,x)))});
  $('stBody').querySelectorAll('tr[data-id]').forEach(el=>el.classList.toggle('focused',ids.includes(Number(el.dataset.id))));
  $('stChips').querySelectorAll('[data-pick]').forEach(el=>el.classList.toggle('focused',ids.includes(Number(el.dataset.pick))));
  const mode=hoverFocus?'PREVIEW':'PINNED';let msg='FOCUS / Hover to inspect · click to pin · Esc to clear';
  if(f?.type==='state'){const st=stById(f.id);msg=`${mode} / STATE ${st.label}`+(st.status==='ok'?` · p ${fmtQ('p',st.p)} ${S.unit} · t ${fx(st.T,2)} °C · h ${fx(st.h,1)} kJ/kg · s ${fx(st.s,4)} kJ/(kg·K)`:' · '+(st.status||'pending'))}
  if(c){const a=stById(c.a),b=stById(c.b);if(a&&b){msg=`${mode} / ${a.label} → ${b.label}`;if(a.status==='ok'&&b.status==='ok')msg+=` · ${ccAccounting(c)?'Vessel accounting':classify(a,b).name} · Δh ${fx(b.h-a.h,1)} kJ/kg`}}
  $('focusReadout').textContent=msg;$('focusReadout').title=msg;$('focusStrip').dataset.active=String(!!f);$('clearFocus').disabled=!pinnedFocus&&!hoverFocus;renderInspector(f);const sbTarget=ccFocusTarget(pinnedFocus);$('ccFocusSystem').hidden=!compiledMeta;$('ccFocusSystem').disabled=!sbTarget;updateSystemFocus();schedulePhase();
}
function inspectRows(rows){return '<dl class="inspect-kv">'+rows.map(([label,value,unit])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}${unit?`<small>${esc(unit)}</small>`:''}</dd></div>`).join('')+'</dl>'}
const inspectUnits={p:()=>S.unit,T:()=>'°C',h:()=>'kJ/kg',s:()=>'kJ/(kg·K)',x:()=>'fraction',v:()=>'m³/kg'};
const inspectNames={p:'Pressure · p',T:'Temperature · t',h:'Enthalpy · h',s:'Entropy · s',x:'Vapor quality · x',v:'Specific volume · v'};
function propertyRows(r){return OUT.map(q=>[inspectNames[q],r[q]==null||!Number.isFinite(r[q])?'—':fmtQ(q,r[q]),inspectUnits[q]()])}
function renderInspector(f=activeFocus()){
  const body=$('inspectBody');if(!body)return;
  $('dockStateCount').textContent=S.states.length;$('dockResultCount').textContent=S.results.length;
  let html='',foot='SELECT OR HOVER · ESC TO CLEAR';
  const mode=hoverFocus?'HOVER PREVIEW':'PINNED SELECTION';
  if(f?.type==='state'){
    const st=stById(f.id),ok=st.status==='ok',pair=PAIRS[st.pair];
    html=`<div class="inspect-kicker">${mode} / STATE</div><div class="inspect-title"><span class="inspect-state-dot" style="background:${colorOf(st.id)}"></span>State ${esc(st.label)}</div><p class="inspect-sub">${ok?'Solved properties':esc(st.status||'pending')} · ${esc(fluidInfo(S.fluid)[1])}</p>`;
    html+=ok?inspectRows(propertyRows(st)):`<p class="inspect-warn">${esc(st.msg||'Define both independent properties and wait for the solver.')}</p>`;
    if(pair)html+=`<p class="inspect-note">INPUT CONSTRAINTS</p><div class="inspect-expr">${esc(QN[pair[0]])} = ${esc(st.a||'—')}<br>${esc(QN[pair[1]])} = ${esc(st.b||'—')}</div>`;
    html+=`<div class="inspect-actions"><button class="btn sm" data-inspect-edit="${st.id}">Edit state</button><button class="btn sm" data-inspect-pin="${st.id}">Pin state</button></div>`;
    foot=ok?(engine==='ready'?'SOLVED STATE · COOLPROP':'SOLVED STATE · CACHED VALUES'):'AWAITING VALID INPUTS';
  }else if(f?.type==='process'){
    const c=f.id,a=stById(c.a),b=stById(c.b),ok=a?.status==='ok'&&b?.status==='ok',k=ccAccounting(c)?{name:'Vessel accounting connection',sub:'Not a single-stream path'}:ok?classify(a,b):{name:'Unsolved process',sub:''};
    if(a&&b){html=`<div class="inspect-kicker">${mode} / PROCESS</div><div class="inspect-title">${esc(a.label)} → ${esc(b.label)}</div><p class="inspect-sub">${esc(k.name)}${k.sub?' · '+esc(k.sub):''}</p>`;
    if(ok){const delta=(v,d=2)=>Number.isFinite(v)?(v>0?'+':'')+fx(v,d):'—';html+=inspectRows([['Δh',delta(b.h-a.h),'kJ/kg'],['Δs',delta(b.s-a.s,4),'kJ/(kg·K)'],['Δt',delta(b.T-a.T),'K'],['Δp',delta(pOut(b.p-a.p),4),S.unit],['Pressure ratio',a.p>0?fp(b.p/a.p,4):'—','out / in']]);
    html+=`<table class="inspect-cmp"><thead><tr><th>Property</th><th>${esc(a.label)} in</th><th>${esc(b.label)} out</th></tr></thead><tbody>${['p','T','h','s','x','v'].map(q=>`<tr><td>${esc(QN[q]||q)}</td><td>${esc(fmtQ(q,a[q]))}</td><td>${esc(fmtQ(q,b[q]))}</td></tr>`).join('')}</tbody></table>`;}
    else html+='<p class="inspect-warn">Both endpoint states must be solved.</p>';
    html+=`<div class="inspect-actions"><button class="btn sm" data-inspect-pin="${a.id}">State ${esc(a.label)}</button><button class="btn sm" data-inspect-pin="${b.id}">State ${esc(b.label)}</button></div>`;
    foot=ccAccounting(c)?'ACCOUNTING CONNECTION · NOT A SINGLE-STREAM PATH':'SPECIFIC PROPERTY DIFFERENCES · OUT − IN';if(ccAccounting(c))html+='<p class="inspect-warn">Dashed connection: mass/energy accounting through a mixing or flash vessel, not a single-stream thermodynamic trajectory.</p>';}
  }else if(liveProbe){const {kind,r,d}=liveProbe;html=`<div class="inspect-kicker">LIVE PROBE / ${kind==='ph'?'P–H':'T–S'}</div><div class="inspect-title">Field coordinates</div><p class="inspect-sub">${r?'CoolProp property query':'Diagram coordinates only'}</p>`+inspectRows(r?propertyRows(r):kind==='ph'?[['Pressure · p',fp(d.y,5),S.unit],['Enthalpy · h',fx(d.x,2),'kJ/kg']]:[['Temperature · t',fx(d.y,2),'°C'],['Entropy · s',fx(d.x,4),'kJ/(kg·K)']]);foot=r?'LIVE PROPERTY QUERY':'NO SOLVED PROPERTY DATA AT CURSOR';
  }else{const n=S.states.filter(st=>st.status==='ok').length;html=`<div class="inspect-empty"><div class="inspect-index">MODEL OVERVIEW</div><div class="inspect-title">Explore the cycle.</div><p>Hover over the field to inspect properties. Select a state or process to compare values and pin the selection across both diagrams.</p><div class="inspect-summary"><div><b>${n}/${S.states.length}</b><span>STATES SOLVED</span></div><div><b>${S.conns.length}</b><span>PROCESSES</span></div></div><p>${esc(fluidInfo(S.fluid)[1])} · ${esc(S.unit)} · ${esc(S.ref)}</p></div>`;}
  // Avoid replacing buttons while the pointer moves across equivalent data.
  const scrollKey=f?.type==='state'?'state:'+f.id:f?.type==='process'?'process:'+f.id.a+':'+f.id.b:liveProbe?'probe':'overview';
  if(sameFocus(f,pinnedFocus)&&ccFocusTarget(f))html+='<div class="inspect-actions"><button class="btn sm" data-cc-system>Show in system ↗</button></div>';
  if(body._lastHTML!==html){body.innerHTML=html;body._lastHTML=html}
  if(body._scrollKey!==scrollKey){body.scrollTop=0;body._scrollKey=scrollKey}
  $('inspectFoot').textContent=foot;$('inspectFoot').title=foot;
}
function setHover(f){if(!sameFocus(hoverFocus,f)){hoverFocus=f;updateFocus()}}
function pinFocus(f){pinnedFocus=sameFocus(pinnedFocus,f)?null:f;hoverFocus=null;updateFocus()}
function resetFocus(){pinnedFocus=hoverFocus=liveProbe=null;updateFocus()}
function drawChart(svg,kind,o={}){
  const P=o.print?PRINT:SCREEN,live=!o.print;
  const W=o.W||Math.max(300,Math.round(svg.clientWidth||svg.parentNode.clientWidth||820)),H=o.H||Math.round(Math.min(620,Math.max(270,W*.66)));
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.replaceChildren();
  if(o.print){svg.setAttribute('width',W);svg.setAttribute('height',H)}
  const small=W<540,m={l:small?56:70,r:small?14:22,t:18,b:small?46:50},pw=W-m.l-m.r,ph=H-m.t-m.b;
  const R=views[kind]||autoRange(kind);
  if(!R){svg._v=null;svg.append(E('text',{x:W/2,y:H/2,'text-anchor':'middle',fill:P.tick,'font-size':15},'Add states to draw the cycle'));return}
  const {xmin,xmax,ymin,ymax}=R,lg=kind==='ph';
  svg._v={kind,xmin,xmax,ymin,ymax,m,pw,ph,W,H};
  const X=x=>m.l+(x-xmin)/(xmax-xmin)*pw;
  const Y=lg?y=>m.t+(Math.log10(ymax)-Math.log10(y))/(Math.log10(ymax)-Math.log10(ymin))*ph:y=>m.t+(ymax-y)/(ymax-ymin)*ph;
  const D=pts=>{let s='';for(const p of pts){if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||(lg&&p.y<=0))continue;s+=(s?'L':'M')+X(p.x).toFixed(1)+','+Y(p.y).toFixed(1)}return s};
  const C=q=>coords(kind,q),cid=`clip-${kind}-${o.print?'p':'s'}`,anim=live&&animateNext&&!motion.matches;
  const defs=E('defs'),clip=E('clipPath',{id:cid});clip.append(E('rect',{x:m.l,y:m.t,width:pw,height:ph}));defs.append(clip);svg.append(defs);
  const fieldLayer=E('g',{'data-layer':'field'}),analysisLayer=E('g',{'data-layer':'analysis'});svg.append(fieldLayer,analysisLayer);
  fieldLayer.append(E('rect',{x:m.l,y:m.t,width:pw,height:ph,fill:P.plot,stroke:P.frame}));
  const fs=small?10:11;
  const fmtTick=(v)=>fp(v,5);
  const xt=niceTicks(xmin,xmax,Math.max(3,Math.floor(pw/85))),yt=lg?logTicks(ymin,ymax):niceTicks(ymin,ymax,Math.max(4,Math.floor(ph/42)));
  const xstep=xt.length>1?xt[1]-xt[0]:0,ystep=yt.length>1?yt[1]-yt[0]:0;
  const minorGrid=(x,y,vertical)=>fieldLayer.append(E('line',vertical?{x1:x,y1:m.t,x2:x,y2:m.t+ph,stroke:P.minor,'stroke-width':.65,'data-grid':'minor'}:{x1:m.l,y1:y,x2:m.l+pw,y2:y,stroke:P.minor,'stroke-width':.65,'data-grid':'minor'}));
  if(xstep>0&&X(xmin+xstep/2)-X(xmin)>12)for(let v=xt[0]-xstep/2;v<xmax;v+=xstep){if(v>xmin)minorGrid(X(v),0,true)}
  if(!lg&&ystep>0&&Math.abs(Y(ymin+ystep/2)-Y(ymin))>12)for(let v=yt[0]-ystep/2;v<ymax;v+=ystep){if(v>ymin)minorGrid(0,Y(v),false)}
  if(lg&&ph/(Math.log10(ymax)-Math.log10(ymin))>55)for(let e=Math.floor(Math.log10(ymin));e<=Math.ceil(Math.log10(ymax));e++)for(const k of [2,3,4,5,6,7,8,9]){const v=k*10**e;if(v>ymin&&v<ymax&&!yt.some(t=>Math.abs(t-v)<v*1e-8))minorGrid(0,Y(v),false)}
  let lastX=-Infinity;
  xt.forEach(v=>{const x=X(v),txt=fmtTick(v),w=txt.length*fs*.62;if(x-w/2<lastX+9)return;lastX=x+w/2;fieldLayer.append(E('line',{x1:x,y1:m.t,x2:x,y2:m.t+ph,stroke:P.grid,'stroke-width':.8,'data-grid':'major'}),E('line',{x1:x,y1:m.t+ph,x2:x,y2:m.t+ph+5,stroke:P.tick,'stroke-width':.8,'data-axis':'tick'}),E('text',{x,y:m.t+ph+18,'text-anchor':'middle',fill:P.tick,'font-size':fs,class:'axis-number'},txt))});
  let lastY=Infinity;
  yt.sort((a,b)=>a-b).forEach(v=>{const y=Y(v);if(y<m.t-1||y>m.t+ph+1||lastY-y<fs+6)return;lastY=y;fieldLayer.append(E('line',{x1:m.l,y1:y,x2:m.l+pw,y2:y,stroke:P.grid,'stroke-width':.8,'data-grid':'major'}),E('line',{x1:m.l-5,y1:y,x2:m.l,y2:y,stroke:P.tick,'stroke-width':.8,'data-axis':'tick'}),E('text',{x:m.l-9,y:y+3.5,'text-anchor':'end',fill:P.tick,'font-size':fs,class:'axis-number'},fmtTick(v)))});
  fieldLayer.append(E('path',{d:`M${m.l} ${m.t}V${m.t+ph}H${m.l+pw}`,stroke:P.tick,'stroke-width':.9,fill:'none'}));
  fieldLayer.append(E('text',{x:m.l+pw/2,y:H-8,'text-anchor':'middle',fill:P.axis,'font-size':12,'font-weight':600,class:'axis-title'},lg?'h  [kJ/kg]':'s  [kJ/(kg·K)]'));
  fieldLayer.append(E('text',{x:13,y:m.t+ph/2,transform:`rotate(-90 13 ${m.t+ph/2})`,'text-anchor':'middle',fill:P.axis,'font-size':12,'font-weight':600,class:'axis-title'},lg?`p  [${S.unit}]`:'T  [°C]'));
  const plot=E('g',{'clip-path':`url(#${cid})`});fieldLayer.append(plot);
  const labels=[],taken=[];
  // Reserve space around state points and their labels before placing field annotations.
  S.states.forEach(st=>{if(st.h==null||st.p==null)return;const c=C(st),x=X(c.x),y=Y(c.y);if(Number.isFinite(x)&&Number.isFinite(y))taken.push({x0:x-13-String(st.label).length*5,x1:x+13+String(st.label).length*5,y0:y-19,y1:y+18})});
  const inView=(x,y)=>x>=m.l+4&&x<=m.l+pw-4&&y>=m.t+10&&y<=m.t+ph-4;
  const hit=b=>taken.some(o=>b.x0<o.x1+3&&b.x1>o.x0-3&&b.y0<o.y1+2&&b.y1>o.y0-2);
  // Isoline labels: walk along the line from one end and take the first free spot inside the view.
  const label=(pts,txt,first,color)=>{
    const seq=first?pts:pts.slice().reverse(),w=6.1*txt.length+9;
    for(const q of seq){
      const c=C(q),x=X(c.x),y=Y(c.y);if(!(Number.isFinite(x)&&Number.isFinite(y)&&inView(x,y)))continue;
      const right=x>m.l+pw-w-8,x0=right?x-4-w:x+4,b={x0,x1:x0+w,y0:y-16,y1:y+1};
      if(b.x0<m.l+2||b.x1>m.l+pw-2||b.y0<m.t+1||hit(b))continue;
      taken.push(b);labels.push({x,y,txt,color,right});return;
    }
  };
  // dome
  if(sat){
    const L=sat.pts.map(q=>C({p:q.p,h:q.hL,s:q.sL,T:q.TL})),V=sat.pts.map(q=>C({p:q.p,h:q.hV,s:q.sV,T:q.TV}));
    plot.append(E('path',{d:D([...L,...V.slice().reverse()])+'Z',fill:P.dome,stroke:'none'}));
    // isolines
    if(showGrid){
      const field=grid||qualityGrid();
      const fam=lg?[['T',[],t=>`${fx(t,0)} °C`,true],['s',[4,4],s=>`s ${fp(s,3)}`,false],['x',[1.5,3.5],x=>`x ${fp(x,2)}`,true]]
                 :[['p',[],p=>`${fp(pOut(p),3)} ${S.unit}`,false],['h',[4,4],h=>`h ${fp(h,4)}`,true],['x',[1.5,3.5],x=>`x ${fp(x,2)}`,true]];
      for(const [k,dash,fmt,first] of fam){
        const lines=fieldLines(field,k), color=k==='x'?P.isoQuality:k==='s'||k==='h'?P.isoSecondary:P.iso;
        lines.forEach((line,i)=>{
          const pts=line.pts.map(C),d=D(pts);if(!d)return;
          const minor=isoDensity==='dense'&&(k==='x'?Math.round(line.v*20)%2!==0:i%2!==0);
          plot.append(E('path',{d,fill:'none',stroke:color,'stroke-width':minor?.65:1.05,'stroke-opacity':minor?.57:isoDensity==='subtle'?.7:1,'stroke-dasharray':dash.join(' '),'data-isoline':k,'data-value':line.v}));
          if(!minor)label(line.pts,fmt(line.v),first,P.isoInk);
        });
      }
    }
    const lAttr={fill:'none','stroke-width':2.6,'stroke-linejoin':'round','stroke-linecap':'round'};
    const lp=E('path',{...lAttr,d:D(L),stroke:P.liq}),vp=E('path',{...lAttr,d:D(V),stroke:P.vap});
    if(anim){[lp,vp].forEach(p=>{p.setAttribute('pathLength','1');p.setAttribute('class','draw')})}
    plot.append(lp,vp);
    const cx=X(C(sat.cp).x),cy=Y(C(sat.cp).y);
    if(inView(cx,cy+10))plot.append(E('circle',{cx,cy,r:3.2,fill:P.ink}));
  }
  // user pressure lines
  S.isobars.forEach(b=>{
    if(lg){const y=Y(pOut(b.p));if(y<m.t||y>m.t+ph)return;plot.append(E('line',{x1:m.l,y1:y,x2:m.l+pw,y2:y,stroke:P.press,'stroke-width':1.5}));
      const txt=`${fp(pOut(b.p),4)} ${S.unit}`;taken.push({x0:m.l+2,x1:m.l+10+6.2*txt.length,y0:y-17,y1:y-3});labels.push({x:m.l+2,y,txt,color:P.press,right:false})}
    else if(b.pts){plot.append(E('path',{d:D(b.pts.map(C)),fill:'none',stroke:P.press,'stroke-width':1.5}));label(b.pts,`${fp(pOut(b.p),4)} ${S.unit}`,false,P.press)}
  });
  labels.forEach(l=>{
    const right=l.right;
    fieldLayer.append(E('text',{x:right?l.x-4:l.x+4,y:l.y-4,'text-anchor':right?'end':'start',fill:l.color,'font-size':small?9.5:10.5,'font-weight':500,stroke:P.halo,'stroke-width':3.8,'paint-order':'stroke','stroke-linejoin':'round'},l.txt));
  });
  const analysisPlot=E('g',{'clip-path':`url(#${cid})`});analysisLayer.append(analysisPlot);
  // processes
  S.conns.forEach((c,i)=>{
    const A=stById(c.a),B=stById(c.b);if(!A||!B||A.h==null||B.h==null)return;
    let pts=c.path?c.path.map(C):[];const a=C(A),b=C(B);
    pts=!ccAccounting(c)&&pts.length>2?[a,...pts.slice(1,-1),b]:[a,b];
    const d=D(pts);if(!d)return;
    const p=E('path',{d,fill:'none',stroke:P.cycle,'stroke-dasharray':ccAccounting(c)?'5 4':'none','stroke-width':2.3,'stroke-linecap':'round','stroke-linejoin':'round','data-c':i});
    if(anim&&!ccAccounting(c)){p.setAttribute('pathLength','1');p.setAttribute('class','draw');p.style.setProperty('--i',i+3)}
    analysisPlot.append(p);
    if(live&&showFlow&&!motion.matches&&!ccAccounting(c))analysisPlot.append(E('path',{d,fill:'none',stroke:P.flow,'stroke-width':5,'stroke-linecap':'round',class:'flow'+(anim?' late':'')}));
    if(live)analysisPlot.append(E('path',{d,fill:'none',stroke:'transparent','stroke-width':12,class:'process-hit','data-process':i,tabindex:0,role:'button','aria-label':`Focus process ${A.label} to ${B.label}`}));
  });
  // states
  const last=chain[chain.length-1],boxes=[];
  const place=(x,y,txt)=>{const w=8*txt.length+4,h=14;
    for(const [dx,dy,anc] of [[7,-7,'start'],[-7,-7,'end'],[7,17,'start'],[-7,17,'end'],[9,5,'start'],[-9,5,'end']]){
      const x0=anc==='start'?x+dx:x+dx-w,b={x0,x1:x0+w,y0:y+dy-h+3,y1:y+dy+3};
      if(!boxes.some(o=>b.x0<o.x1&&b.x1>o.x0&&b.y0<o.y1&&b.y1>o.y0)){boxes.push(b);return {x:x+dx,y:y+dy,anc}}}
    return {x:x+7,y:y-7,anc:'start'}};
  S.states.forEach((st,i)=>{
    if(st.h==null||st.p==null)return;
    const c=C(st),x=X(c.x),y=Y(c.y);if(!(x>=m.l-1&&x<=m.l+pw+1&&y>=m.t-1&&y<=m.t+ph+1))return;
    const col=colorOf(st.id),g=E('g',{class:'pt','data-sid':st.id});
    if(live){g.append(E('title',{},`State ${st.label}: p = ${fmtQ('p',st.p)} ${S.unit}, t = ${fx(st.T,2)} °C, h = ${fx(st.h,2)} kJ/kg, s = ${fx(st.s,4)} kJ/(kg·K)${st.x!=null?`, x = ${fx(st.x,4)}`:''}`))}
    if(live){g.setAttribute('tabindex','0');g.setAttribute('role','button');g.setAttribute('aria-label',`Focus state ${st.label}`);g.append(E('circle',{cx:x,cy:y,r:connecting?16:10,fill:'transparent'}))}
    if(live&&st.id===last)g.append(E('circle',{cx:x,cy:y,r:10,fill:'none',stroke:'var(--accent)','stroke-width':2}));
    const dot=E('circle',{class:'d'+(anim?' pop':''),cx:x,cy:y,r:5,fill:col,stroke:P.halo,'stroke-width':2});
    if(anim)dot.style.setProperty('--i',i);
    const lp=place(x,y,String(st.label));
    g.append(dot,E('text',{x:lp.x,y:lp.y,'text-anchor':lp.anc,fill:col,'font-size':13,'font-weight':700,stroke:P.halo,'stroke-width':3.5,'paint-order':'stroke','stroke-linejoin':'round'},st.label));
    analysisLayer.append(g);
  });
  if(!S.states.length){const g=E('g',{class:'empty-chart'}),cx=m.l+pw/2,cy=m.t+ph/2;g.append(E('rect',{x:cx-Math.min(132,pw/2-4),y:cy-24,width:Math.min(264,pw-8),height:48,fill:P.plot,stroke:P.frame,'fill-opacity':.94}),E('text',{x:cx,y:cy-4,'text-anchor':'middle',fill:P.axis,'font-size':12,'font-weight':600},'NO STATES'),E('text',{x:cx,y:cy+12,'text-anchor':'middle',fill:P.tick,'font-size':10},'Add a state to begin'));analysisLayer.append(g)}
  if(live){const f=E('g',{'data-layer':'focus'}),h=E('g',{class:'hair',visibility:'hidden'});h.append(E('line',{class:'hx'}),E('line',{class:'hy'}));f.append(h,E('g',{class:'focus-content','clip-path':`url(#${cid})`}));svg.append(f);updateFocus()}
}
function drawCharts(){
  fieldStatus();clearTimeout(drawT);renderSystemSchematic();schedulePhase();
  const anim=animateNext&&S.states.some(s=>s.h!=null)&&!motion.matches;
  drawChart($('ph'),'ph');drawChart($('ts'),'ts');
  if(anim){animateNext=false;animUntil=performance.now()+2000}
  $('ph').classList.toggle('pick',connecting);$('ts').classList.toggle('pick',connecting);
}

// Redraw after a running draw-in animation has finished (used by background work).
function drawSoon(){clearTimeout(drawT);const w=animUntil-performance.now();if(w>0)drawT=setTimeout(drawCharts,w);else drawCharts()}

/* ---------- zoom, pan, pinch, hover readout ---------- */
const toT=(k,y)=>k==='ph'?Math.log10(y):y,fromT=(k,t)=>k==='ph'?10**t:t;
function svgPt(svg,cx,cy){const p=svg.createSVGPoint();p.x=cx;p.y=cy;return p.matrixTransform(svg.getScreenCTM().inverse())}
function dataAt(v,pt){const x=v.xmin+(pt.x-v.m.l)/v.pw*(v.xmax-v.xmin),t1=toT(v.kind,v.ymin),t2=toT(v.kind,v.ymax);return {x,y:fromT(v.kind,t2-(pt.y-v.m.t)/v.ph*(t2-t1))}}
['ph','ts'].forEach(kind=>{
  const svg=$(kind),tip=$('tip-'+kind),ptrs=new Map();let gest=null,raf=0,last=null;
  const inside=(v,p)=>p.x>=v.m.l&&p.x<=v.m.l+v.pw&&p.y>=v.m.t&&p.y<=v.m.t+v.ph;
  svg.addEventListener('wheel',e=>{
    const v=svg._v;if(!v)return;const p=svgPt(svg,e.clientX,e.clientY);if(!inside(v,p))return;
    e.preventDefault();
    const f=Math.min(2,Math.max(.5,1.0015**e.deltaY)),fx_=(p.x-v.m.l)/v.pw,fy=(p.y-v.m.t)/v.ph;
    const x0=v.xmin+fx_*(v.xmax-v.xmin),t1=toT(kind,v.ymin),t2=toT(kind,v.ymax),t0=t2-fy*(t2-t1);
    views[kind]={xmin:x0-(x0-v.xmin)*f,xmax:x0+(v.xmax-x0)*f,ymin:fromT(kind,t0-(t0-t1)*f),ymax:fromT(kind,t0+(t2-t0)*f)};
    drawChart(svg,kind);hideTip();
  },{passive:false});
  const startG=()=>{const moved=gest?.moved||false;gest=svg._v&&ptrs.size?{v:{...svg._v},P:[...ptrs.values()].slice(0,2).map(p=>({...p})),moved}:null};
  const cen=P=>({x:P.reduce((a,p)=>a+p.x,0)/P.length,y:P.reduce((a,p)=>a+p.y,0)/P.length});
  const spr=P=>P.length<2?0:Math.hypot(P[0].x-P[1].x,P[0].y-P[1].y);
  svg.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});startG()});
  svg.addEventListener('pointermove',e=>{
    if(ptrs.has(e.pointerId)&&gest){
      ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
      const P=[...ptrs.values()].slice(0,2);if(P.length!==gest.P.length)return;
      const c0=cen(gest.P),c1=cen(P),d0=spr(gest.P),d1=spr(P);
      if(!gest.moved){if(Math.hypot(c1.x-c0.x,c1.y-c0.y)<5&&Math.abs(d1-d0)<5)return;gest.moved=true;try{svg.setPointerCapture(e.pointerId)}catch(_){}svg.classList.add('drag');hideTip()}
      const f=P.length>=2&&d0>10&&d1>10?d0/d1:1,v=gest.v,s0=svgPt(svg,c0.x,c0.y),s1=svgPt(svg,c1.x,c1.y);
      const sx=v.xmax-v.xmin,t1=toT(kind,v.ymin),t2=toT(kind,v.ymax),st=t2-t1;
      const x0=v.xmin+(s0.x-v.m.l)/v.pw*sx,tt0=t2-(s0.y-v.m.t)/v.ph*st,nx=sx*f,nt=st*f;
      const xmin=x0-(s1.x-v.m.l)/v.pw*nx,tmax=tt0+(s1.y-v.m.t)/v.ph*nt;
      views[kind]={xmin,xmax:xmin+nx,ymin:fromT(kind,tmax-nt),ymax:fromT(kind,tmax)};
      drawChart(svg,kind);return;
    }
    if(e.pointerType==='touch')return;
    last=e;if(!raf)raf=requestAnimationFrame(()=>{raf=0;hover(last)});
  });
  const end=e=>{if(!ptrs.has(e.pointerId))return;ptrs.delete(e.pointerId);const moved=gest?.moved;if(ptrs.size){startG();return}
    if(moved){svg._noClick=true;setTimeout(()=>svg._noClick=false,60)}svg.classList.remove('drag');gest=null};
  svg.addEventListener('pointerup',end);svg.addEventListener('pointercancel',end);
  svg.addEventListener('pointerleave',()=>hideTip());
  svg.addEventListener('dblclick',e=>{if(!e.target.closest('[data-sid]')){views[kind]=null;drawChart(svg,kind)}});
  const fromTarget=t=>{const g=t.closest('[data-sid]'),p=t.closest('[data-process]');return g?stateFocus(g.dataset.sid):p?processFocus(p.dataset.process):null};
  svg.addEventListener('click',e=>{if(svg._noClick)return;const f=fromTarget(e.target);if(connecting){if(f?.type==='state')pickState(f.id);return}if(f)pinFocus(f)});
  svg.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const f=fromTarget(e.target);if(!f)return;e.preventDefault();if(connecting){if(f.type==='state')pickState(f.id)}else pinFocus(f)});
  svg.addEventListener('pointerover',e=>{if(!gest?.moved)setHover(fromTarget(e.target))});
  svg.addEventListener('pointerout',e=>{if(!e.relatedTarget||!svg.contains(e.relatedTarget))setHover(null);else if(!gest?.moved)setHover(fromTarget(e.relatedTarget))});
  svg.addEventListener('focusin',e=>setHover(fromTarget(e.target)));
  svg.addEventListener('focusout',e=>{if(!svg.contains(e.relatedTarget))setHover(null)});
  function hideTip(){tip.classList.remove('on');svg.querySelector('.hair')?.setAttribute('visibility','hidden');liveProbe=null;setHover(null);renderInspector()}
  function hover(e){
    const v=svg._v;if(!v||gest?.moved){hideTip();return}
    const p=svgPt(svg,e.clientX,e.clientY);if(!inside(v,p)){hideTip();return}
    const h=svg.querySelector('.hair');
    if(h){h.setAttribute('visibility','visible');const [lx,ly]=h.children;
      Object.entries({x1:p.x,x2:p.x,y1:v.m.t,y2:v.m.t+v.ph}).forEach(([k,val])=>lx.setAttribute(k,val));
      Object.entries({x1:v.m.l,x2:v.m.l+v.pw,y1:p.y,y2:p.y}).forEach(([k,val])=>ly.setAttribute(k,val))}
    const d=dataAt(v,p),target=fromTarget(e.target);let r=target?.type==='state'?stById(target.id):null;if(r?.status!=='ok')r=null;
    if(!r&&properties.ready){try{r=kind==='ph'?flash('PH',d.y*PU[S.unit],d.x):flash('TS',d.y,d.x)}catch(_){r=null}}
    const rows=r?[['p',`${fmtQ('p',r.p)} ${S.unit}`],['t',`${fx(r.T,2)} °C`],['h',`${fx(r.h,1)} kJ/kg`],['s',`${fx(r.s,4)}`],...(r.x!=null?[['x',fx(r.x,3)]]:[]),['v',`${fp(r.v,4)} m³/kg`]]
      :kind==='ph'?[['p',`${fp(d.y,4)} ${S.unit}`],['h',`${fx(d.x,1)} kJ/kg`]]:[['t',`${fx(d.y,2)} °C`],['s',fx(d.x,4)]];
    liveProbe={kind,r,d};renderInspector();
    tip.innerHTML='<dl>'+rows.map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')+'</dl>';
    const box=svg.parentNode.getBoundingClientRect();let lx=e.clientX-box.left+16,ly=e.clientY-box.top+16;
    if(lx+tip.offsetWidth>box.width-4)lx=e.clientX-box.left-tip.offsetWidth-16;
    if(ly+tip.offsetHeight>box.height-4)ly=e.clientY-box.top-tip.offsetHeight-16;
    tip.style.left=lx+'px';tip.style.top=ly+'px';tip.classList.add('on');
  }
});
const widths={};
const ro=new ResizeObserver(es=>{let ch=false;for(const e of es){const w=Math.round(e.contentRect.width);if(widths[e.target.id]!==w){if(widths[e.target.id]!==undefined)ch=true;widths[e.target.id]=w}}
  if(ch){cancelAnimationFrame(ro._f);ro._f=requestAnimationFrame(()=>{if(performance.now()<animUntil)drawSoon();else drawCharts()})}});
ro.observe($('wrap-ph'));ro.observe($('wrap-ts'));
