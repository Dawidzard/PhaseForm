'use strict';

/* Iteration 08: visual editor. Graph is independent from the cycle-first solver. */
let workspaceMode='cycle',G=gBlank(),gSelection=null,gPending=null,gZoom=1,gDrag=null,gHistory=[],gFuture=[];
const sb=$;const sbNode=id=>G.nodes.find(n=>n.id===id),sbLink=id=>G.links.find(l=>l.id===id);
function gSymbol(type){const common='fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"';let path={
 compressor:'<path d="M4 17h9m24 0h9M13 6l24 5v12l-24 5z"/><path d="M20 17h10m-4-4 4 4-4 4"/>',
 condenser:'<path d="M3 17h7l5-9 6 18 6-18 6 18 5-9h9"/><path d="M17 4V0m-3 3 3-3 3 3M30 4V0m-3 3 3-3 3 3"/>',
 evaporator:'<path d="M3 17h7l5-9 6 18 6-18 6 18 5-9h9"/><path d="M17 0v5m-3-3 3 3 3-3M30 0v5m-3-3 3 3 3-3"/>',
 valve:'<path d="M3 17h10m24 0h10M13 8l24 18V8L13 26z"/><path d="M25 17V4m-6 0h12"/>',
 intercooler:'<rect x="10" y="7" width="30" height="20" rx="2"/><path d="M3 17h44M17 7v20m8-20v20m8-20v20M17 3h16"/>',
 subcooler:'<rect x="10" y="8" width="30" height="18" rx="2"/><path d="M3 17h7m30 0h7M14 17l5-6 6 12 6-12 5 6M25 2v4m-3-2 3 2 3-2"/>',
 exchanger:'<rect x="9" y="5" width="32" height="24" rx="3"/><path d="M2 11h37m-8-4 5 4-5 4M48 23H11m8 4-5-4 5-4M10 17h30" stroke-dasharray="0"/>',
 flash_intercooler:'<rect x="13" y="3" width="24" height="28" rx="8"/><path d="M3 8h10M3 26h10M37 8h10M37 26h10M14 21h22M25 7v12m-5-5 5 5 5-5"/>',
 separator:'<rect x="13" y="3" width="24" height="28" rx="8"/><path d="M3 17h10m24-8h10m-10 16h10M14 21h22m-11-2v-7m-3 3 3-3 3 3"/><path d="M15 24h20" stroke-dasharray="2 2"/>',
 mixer:'<path d="M3 8h8l14 9h22M3 26h8l14-9"/><circle cx="25" cy="17" r="3" fill="currentColor"/>',
 splitter:'<path d="M3 17h22l14-9h8m-22 9 14 9h8"/><circle cx="25" cy="17" r="3" fill="currentColor"/>',
 coil_intercooler:'<rect x="10" y="2" width="30" height="30" rx="7"/><path d="M2 5h8M2 12h8M2 20h8M2 27h8M40 8h8M40 25h8M11 17h28M16 6v7m18 7v7M16 21l5 4 5-4 5 4 4-4"/><path d="M17 9h15" stroke-dasharray="2 2"/>',
 flooded_evaporator:'<rect x="3" y="4" width="13" height="24" rx="3"/><path d="M4 18h11M16 8h27v20H16M18 21l4-7 5 12 5-12 4 7h7M16 8h-3M3 11H0M43 8h6"/>',
 pressure_regulator:'<path d="M3 17h10m24 0h10M13 8l24 18V8L13 26zM25 17V4h9m-4-4 4 4-4 4"/>',
 receiver:'<rect x="13" y="3" width="24" height="28" rx="8"/><path d="M3 17h10m24 6h10M14 19h22M16 23h18m-17 3h16"/>'
 }[type]||'';return '<svg viewBox="0 0 50 34" aria-hidden="true" '+common+'>'+path+'</svg>'}
function sbSwitch(mode,{saveMode=true}={}){
 workspaceMode=mode==='system'?'system':'cycle';sb('cycleWorkspace').hidden=workspaceMode==='system';sb('cycleFooter').hidden=workspaceMode==='system';sb('systemBuilder').hidden=workspaceMode!=='system';
 sb('workspaceCycle').setAttribute('aria-pressed',String(workspaceMode==='cycle'));sb('workspaceSystem').setAttribute('aria-pressed',String(workspaceMode==='system'));
 sb('pdfBtn').disabled=workspaceMode==='system';sb('pdfBtn').title=workspaceMode==='system'?'Cycle chart PDF is available in Cycle analysis':'Export cycle diagrams';
 if(workspaceMode==='system'){sbRender();requestAnimationFrame(()=>{if(!sb('systemBuilder').hidden)sbFit()})}else{requestAnimationFrame(()=>drawCharts())}
 if(saveMode)save();
}
function sbLoadGraph(raw,mode){
 G=gNormalize(raw);gSelection=gPending=null;gDrag=null;gHistory=[];gFuture=[];
 sbSwitch(mode==='system'?'system':'cycle',{saveMode:false});
}
function sbCommit(){gHistory.push(gClone(G));if(gHistory.length>120)gHistory.shift();gFuture=[]}
function sbChanged(){sbRender();save()}
function sbUndo(){if(!gHistory.length)return;gFuture.push(gClone(G));G=gHistory.pop();gSelection=gPending=null;sbChanged()}
function sbRedo(){if(!gFuture.length)return;gHistory.push(gClone(G));G=gFuture.pop();gSelection=gPending=null;sbChanged()}
function sbHint(t){sb('sbHint').textContent=t}
function sbSelect(kind,id){gSelection={kind,id};sbRender()}
function sbFocus(id){const n=sbNode(id);if(!n)return;sbSelect('node',id);const cv=sb('sbCanvas');cv.scrollLeft=Math.max(0,(n.x+NW/2)*gZoom-cv.clientWidth/2);cv.scrollTop=Math.max(0,(n.y+NH/2)*gZoom-cv.clientHeight/2)}
function sbZoomSet(z){gZoom=gClamp(z,.35,1.65);sb('sbStage').style.transform='scale('+gZoom+')';sb('sbStageSize').style.width=(GW*gZoom)+'px';sb('sbStageSize').style.height=(GH*gZoom)+'px';sb('sbZoomRead').textContent=Math.round(gZoom*100)+'%'}
function sbFit(){const cv=sb('sbCanvas');if(cv.clientWidth===0)return;let xmax=GW,ymax=GH;if(G.nodes.length){const pts=[...gRouteAll(G).values()].flat();xmax=Math.max(...G.nodes.map(n=>n.x+NW),...pts.map(p=>p.x))+35;ymax=Math.max(...G.nodes.map(n=>n.y+NH),...pts.map(p=>p.y))+35}sbZoomSet(Math.min(1.15,(cv.clientWidth-10)/xmax,(cv.clientHeight-10)/ymax));cv.scrollTop=cv.scrollLeft=0}
function sbPoint(e){const r=sb('sbStage').getBoundingClientRect();return{x:(e.clientX-r.left)/gZoom,y:(e.clientY-r.top)/gZoom}}
function sbAdd(type,x,y){
 if(!Object.hasOwn(GD,type)||G.nodes.length>=60)return sbHint('Equipment limit reached.');
 const cv=sb('sbCanvas');const pos=gSlot(G,x??cv.scrollLeft/gZoom+cv.clientWidth/(gZoom*2)-NW/2,y??cv.scrollTop/gZoom+cv.clientHeight/(gZoom*2)-NH/2);
 if(!pos)return sbHint('No free position on the canvas.');
 sbCommit();const id=gId('C',G.nodes);const spec=GD[type],same=G.nodes.filter(n=>n.type===type).length;
 G.nodes.push({id,type,name:spec.name+(same?' '+(same+1):''),...pos,flip:false,params:{}});
 gSelection={kind:'node',id};gPending=null;sbChanged();sbHint('Equipment added · select a port to connect.');sbFocus(id);
}
function sbDelete(){if(!gSelection)return;const {kind,id}=gSelection;sbCommit();if(kind==='node'){G.nodes=G.nodes.filter(n=>n.id!==id);G.links=G.links.filter(l=>l.from.node!==id&&l.to.node!==id)}else G.links=G.links.filter(l=>l.id!==id);gSelection=gPending=null;sbChanged();sbHint('Selection removed.')}
function sbConnected(end,dir){return G.links.find(l=>gEndEq(dir==='out'?l.from:l.to,end))}
function sbPortClick(node,port,dir){
 const ep={node,port,dir};
 if(!gPending){const link=sbConnected(ep,dir);if(link){sbSelect('link',link.id);sbHint('Existing stream selected; delete it before reconnecting.');return}gPending=ep;sbRender();sbHint('Select a free '+(dir==='out'?'inlet ○':'outlet ◇')+' to connect. Esc cancels.');return}
 if(gEndEq(ep,gPending)&&dir===gPending.dir){gPending=null;sbRender();sbHint('Connection canceled.');return}
 if(dir===gPending.dir){if(sbConnected(ep,dir)){sbHint('Port already connected.');return}gPending=ep;sbRender();sbHint('Pick the opposite port direction.');return}
 const from=dir==='out'?ep:gPending,to=dir==='in'?ep:gPending,err=gLinkError(G,from,to);
 if(err){sbHint(err);return}
 sbCommit();const id=gId('L',G.links);G.links.push({id,name:'S'+id.slice(1),from:{node:from.node,port:from.port},to:{node:to.node,port:to.port},params:{}});
 gPending=null;gSelection={kind:'link',id};sbChanged();sbHint('Stream connected.');
}
function sbRenderWires(){
 const svg=sb('sbWires');svg.innerHTML='<defs><marker id="sbArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--accent)"/></marker></defs>';
 const routes=gRouteAll(G);for(const l of G.links){const pts=routes.get(l.id);if(pts.length<2)continue;const d=pts.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');const group=E('g',{class:'sb-edge'+(gSelection?.kind==='link'&&gSelection.id===l.id?' selected':''),'data-link':l.id,role:'button',tabindex:0,'aria-label':l.name+' '+sbNode(l.from.node)?.name+' to '+sbNode(l.to.node)?.name});group.append(E('title',{},l.name+' · '+l.from.port+' → '+l.to.port),E('path',{d,class:'sb-pipe','marker-end':'url(#sbArrow)'}),E('path',{d,class:'sb-wire-hit'}));let best=0,idx=1;for(let i=1;i<pts.length;i++){const dist=Math.abs(pts[i].x-pts[i-1].x)+Math.abs(pts[i].y-pts[i-1].y);if(dist>best){best=dist;idx=i}}if(best>44){const a=pts[idx-1],b=pts[idx];group.append(E('text',{x:(a.x+b.x)/2+(a.x===b.x?8:0),y:(a.y+b.y)/2-(a.y===b.y?7:0),'text-anchor':a.x===b.x?'start':'middle'},ccMappedLabel(l).slice(0,28)))}svg.append(group)}
}
function sbRenderNodes(){
 sb('sbNodes').innerHTML=G.nodes.map(n=>{
 const spec=GD[n.type],sel=gSelection?.kind==='node'&&gSelection.id===n.id;
 const ports=['in','out'].flatMap(dir=>{let ps=dir==='in'?spec.ins:spec.outs;return ps.map((p,i)=>{
 const end={node:n.id,port:p},link=sbConnected(end,dir),pending=gPending&&gPending.dir===dir&&gEndEq(end,gPending),compatible=gPending&&gPending.dir!==dir&&!link&&gPending.node!==n.id;const right=(dir==='out')!==!!n.flip;let x=right?NW:0,y=gPortY(ps.length,i);
 return '<button class="sb-port'+(link?' connected':'')+(pending?' pending':'')+(compatible?' compatible':'')+'" data-node="'+esc(n.id)+'" data-port="'+esc(p)+'" data-dir="'+dir+'" style="left:'+x+'px;top:'+y+'px" title="'+esc(n.name+' · '+p+(link?' · '+link.name:''))+'" aria-label="'+esc(n.name+' '+p+(link?' connected':''))+'"></button>'+(ps.length>1?'<span class="sb-port-label" style="top:'+(y-14)+'px;'+(!right?'right:100%;margin-right:10px':'left:100%;margin-left:10px')+'">'+esc(p.replace('_',' '))+'</span>':'')
 })}).join('');
 const paramText=Object.entries(n.params).map(([k,v])=>k.replace('_',' ')+' '+v).join(' · ');
 return '<div class="sb-node'+(sel?' selected':'')+(n.flip?' flipped':'')+'" data-node-box="'+esc(n.id)+'" tabindex="0" aria-label="'+esc(n.name)+'" style="left:'+n.x+'px;top:'+n.y+'px"><div class="sb-node-header"><b>'+esc(spec.short)+' / '+esc(n.id)+'</b><span>'+spec.ins.length+' IN · '+spec.outs.length+' OUT</span></div><div class="sb-node-core">'+gSymbol(n.type)+'<div><strong>'+esc(n.name)+'</strong><small>'+esc(spec.group.toUpperCase())+'</small></div></div><div class="sb-node-foot">'+esc(paramText||'SPECIFY INPUTS →')+'</div>'+ports+'</div>'
 }).join('');
 sb('sbEmpty').hidden=!!G.nodes.length;
}
function sbFields(params,spec){return Object.entries(spec).map(([k,v])=>'<label class="sb-field">'+esc(v[0])+' <span class="sb-unit">'+esc(v[1])+'</span><input type="number" inputmode="decimal" step="any" min="'+v[2]+'" '+(Number.isFinite(v[3])?'max="'+v[3]+'"':'')+' data-param="'+k+'" value="'+(params[k]??'')+'" placeholder="Unspecified"></label>').join('')}
function sbRenderInspector(){
 const body=sb('sbInspector'),kind=gSelection?.kind,id=gSelection?.id,obj=kind==='node'?sbNode(id):kind==='link'?sbLink(id):null;
 if(!obj){gSelection=null;sb('sbInspectCode').textContent='SYSTEM';const v=gValidate(G);body.innerHTML='<h3>System overview</h3><p>Select equipment or a stream to edit its specifications.</p><div class="sb-numerics"><div><strong>'+G.nodes.length+'</strong><small>Equipment</small></div><div><strong>'+G.links.length+'</strong><small>Streams</small></div><div><strong>'+v.missing.length+'</strong><small>Open ports</small></div><div><strong>'+(v.closed?'Yes':'No')+'</strong><small>Closed topology</small></div></div><p>Specify operating conditions, then Compile &amp; solve. A closed graph is not proof of a physically solvable cycle.</p>';return}
 sb('sbInspectCode').textContent=kind==='node'?GD[obj.type].short+' / '+id:'STREAM / '+id;
 let html='<label class="sb-field">Name<input data-sb-name maxlength="70" value="'+esc(obj.name)+'"></label>';
 if(kind==='node'){
 const spec=GD[obj.type];html='<div class="sb-micro">'+esc(spec.group)+'</div><h3>'+esc(spec.name)+'</h3><p>'+esc(spec.desc)+'</p>'+html;
 html+='<div class="sb-i-section"><h4>Design specifications</h4>'+(sbFields(obj.params,spec.params)||'<p>No component-specific inputs.</p>')+'</div>';
 html+='<div class="sb-i-section"><h4>Ports</h4>'+['in','out'].flatMap(dir=>(dir==='in'?spec.ins:spec.outs).map(p=>{const link=sbConnected({node:id,port:p},dir);return '<div class="sb-port-row"><span>'+dir.toUpperCase()+' · '+esc(p)+'</span>'+(link?'<button data-sb-link="'+esc(link.id)+'">'+esc(link.name)+'</button>':'<button class="open" data-sb-connect="'+esc(p)+'" data-dir="'+dir+'">Connect</button>')+'</div>'})).join('')+'</div>';
 }else{html='<div class="sb-micro">REFRIGERANT STREAM</div><h3>'+esc(obj.name)+'</h3><p>'+esc(sbNode(obj.from.node)?.name)+' / '+esc(obj.from.port)+' → '+esc(sbNode(obj.to.node)?.name)+' / '+esc(obj.to.port)+'</p>'+html+'<div class="sb-i-section"><h4>Optional known properties</h4>'+sbFields(obj.params,GP)+'</div>'}
 body.innerHTML=html+ccInspectorHtml(kind,obj)+'<div class="sb-inspector-actions">'+(kind==='node'?'<button class="sb-btn" data-sb-flip>Flip ports</button>':'')+'<button class="sb-btn danger" data-sb-delete>Delete '+(kind==='node'?'equipment':'stream')+'</button></div>';
}
function sbRenderStatus(){
 const v=gValidate(G);sb('sbStatus').dataset.closed=String(v.closed);sb('sbStatus').textContent=!G.nodes.length?'Blank system':v.closed?'Closed topology · not solved':v.missing.length?v.missing.length+' open ports':'Disconnected flow networks';
 sb('sbCounts').textContent=G.nodes.length+' equipment · '+G.links.length+' streams';
 sb('sbIssues').innerHTML='<b>TOPOLOGY CHECK</b>'+(!G.nodes.length?'Add equipment to start.':v.closed?'<span class="sb-current">All ports connected in one directed network.</span>':v.missing.length?v.missing.map(p=>'<button data-node-issue="'+esc(p.node)+'">'+esc(sbNode(p.node)?.name)+' / '+esc(p.port)+' · unconnected</button>').join(''):'All ports connected, but the system contains separate directed networks.');
 sb('sbUndo').disabled=!gHistory.length;sb('sbRedo').disabled=!gFuture.length;sb('sbDelete').disabled=!gSelection;
 sb('sbClear').disabled=!G.nodes.length;
 ccRender();
}
function sbRender(){if(document.activeElement!==sb('sbTitle'))sb('sbTitle').value=S.title;sbRenderNodes();sbRenderWires();sbRenderInspector();sbRenderStatus()}
sb('sbLibrary').innerHTML=['Pressure','Heat transfer','Flow topology'].map(cat=>'<div class="sb-cat">'+cat+'</div>'+Object.entries(GD).filter(([_,v])=>v.group===cat).map(([type,v])=>'<button class="sb-device" draggable="true" data-add-type="'+type+'" title="Add '+esc(v.name)+'">'+gSymbol(type)+'<span>'+esc(v.name)+'<small>'+v.short+' · '+v.ins.length+'→'+v.outs.length+'</small></span></button>').join('')).join('');
sb('workspaceCycle').onclick=()=>sbSwitch('cycle');sb('workspaceSystem').onclick=()=>sbSwitch('system');
sb('sbLibrary').addEventListener('click',e=>{const b=e.target.closest('[data-add-type]');if(b)sbAdd(b.dataset.addType)});
sb('sbLibrary').addEventListener('dragstart',e=>{const b=e.target.closest('[data-add-type]');if(b){e.dataTransfer.setData('application/x-phaseform-component',b.dataset.addType);e.dataTransfer.effectAllowed='copy'}});
sb('sbCanvas').addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('application/x-phaseform-component')){e.preventDefault();e.dataTransfer.dropEffect='copy'}});
sb('sbCanvas').addEventListener('drop',e=>{const type=e.dataTransfer.getData('application/x-phaseform-component');if(Object.hasOwn(GD,type)){e.preventDefault();const p=sbPoint(e);sbAdd(type,p.x-NW/2,p.y-NH/2)}});
function sbLoadExample(name){
 const p=sbExampleProject(name);if(!p)return false;
 if((G.nodes.length||S.states.length||S.conns.length||S.results.length||S.isobars.length||S.note)&&!window.confirm('Load this example as a new project? Its refrigerant and graph replace the current project and cycle analysis. Save JSON first to keep your work.'))return false;
 commit();applyProject(p,null);renderAll();showVeils(false);sbFit();save();
 sbHint('Example loaded · '+p.fluid+' · '+p.ref+' · '+p.unit+' · ready to compile.');
 return true;
}
sb('sbTemplate').onchange=e=>{const v=e.target.value;e.target.value='';if(v)sbLoadExample(v);};
sb('sbClear').onclick=()=>{if(G.nodes.length&&confirm('Clear the system graph? Existing cycle analysis is kept.')){sbCommit();G=gBlank();gSelection=gPending=null;sbChanged();sbHint('Blank system.')}};
sb('sbUndo').onclick=sbUndo;sb('sbRedo').onclick=sbRedo;sb('sbDelete').onclick=sbDelete;
sb('sbZoomOut').onclick=()=>sbZoomSet(gZoom/1.18);sb('sbZoomIn').onclick=()=>sbZoomSet(gZoom*1.18);sb('sbFit').onclick=sbFit;
sb('sbTitle').addEventListener('input',e=>{S.title=e.target.value;renderHeader();save()});
sb('sbNodes').addEventListener('click',e=>{const p=e.target.closest('[data-port]');if(p){sbPortClick(p.dataset.node,p.dataset.port,p.dataset.dir);return}const n=e.target.closest('[data-node-box]');if(n&&!gDrag&&gSelection?.id!==n.dataset.nodeBox)sbSelect('node',n.dataset.nodeBox)});
sb('sbNodes').addEventListener('pointerdown',e=>{
 if(e.button!==0||e.target.closest('[data-port]'))return;const box=e.target.closest('[data-node-box]');if(!box)return;
 const n=sbNode(box.dataset.nodeBox);if(!n)return;e.preventDefault();const p=sbPoint(e);
 gSelection={kind:'node',id:n.id};gDrag={id:n.id,pid:e.pointerId,x:n.x,y:n.y,px:p.x,py:p.y,before:gClone(G),box,moved:false};sb('sbNodes').setPointerCapture(e.pointerId);
 sb('sbNodes').querySelectorAll('.sb-node').forEach(x=>x.classList.toggle('selected',x===box));sbRenderWires();sbRenderInspector();sbRenderStatus();
});
sb('sbNodes').addEventListener('pointermove',e=>{
 if(!gDrag||e.pointerId!==gDrag.pid)return;const d=gDrag,n=sbNode(d.id);if(!n)return;const p=sbPoint(e);
 if(!d.moved&&Math.hypot(p.x-d.px,p.y-d.py)<4)return;d.moved=true;const pos=gPos(d.x+p.x-d.px,d.y+p.y-d.py);Object.assign(n,pos);d.box.style.left=n.x+'px';d.box.style.top=n.y+'px';d.box.classList.add('dragging');sbRenderWires();
});
function sbEndDrag(e,cancel=false){if(!gDrag||e.pointerId!==gDrag.pid)return;const d=gDrag,n=sbNode(d.id);gDrag=null;if(n&&d.moved){if(cancel||!gRectFree(G,n.x,n.y,n.id)){Object.assign(n,{x:d.x,y:d.y});sbHint(cancel?'Move canceled.':'Equipment overlap prevented.')}else if(n.x!==d.x||n.y!==d.y){gHistory.push(d.before);if(gHistory.length>120)gHistory.shift();gFuture=[];save()}}sbRender()}
sb('sbNodes').addEventListener('pointerup',e=>sbEndDrag(e));sb('sbNodes').addEventListener('pointercancel',e=>sbEndDrag(e,true));sb('sbNodes').addEventListener('lostpointercapture',e=>sbEndDrag(e,true));
sb('sbWires').addEventListener('click',e=>{const l=e.target.closest('[data-link]');if(l){gPending=null;sbSelect('link',l.dataset.link)}});
sb('sbWires').addEventListener('keydown',e=>{const l=e.target.closest('[data-link]');if(l&&['Enter',' '].includes(e.key)){e.preventDefault();sbSelect('link',l.dataset.link)}});
sb('sbStage').addEventListener('click',e=>{if(e.target===sb('sbStage')){gSelection=gPending=null;sbRender();sbHint('Connect outlet ◇ → inlet ○')}});
sb('sbNodes').addEventListener('keydown',e=>{const n=e.target.closest('[data-node-box]');if(n&&!e.target.closest('[data-port]')&&['Enter',' '].includes(e.key)){e.preventDefault();sbSelect('node',n.dataset.nodeBox)}});
sb('sbInspector').addEventListener('change',e=>{
 const obj=gSelection?.kind==='node'?sbNode(gSelection.id):sbLink(gSelection?.id);if(!obj)return;
 if(e.target.hasAttribute('data-sb-name')){const v=e.target.value.trim().slice(0,70);if(!v){e.target.value=obj.name;return}if(v!==obj.name){sbCommit();obj.name=v;sbChanged()}}
 const k=e.target.dataset.param;if(k){if(!e.target.checkValidity()){e.target.reportValidity();return}const v=e.target.value===''?null:e.target.valueAsNumber;if(v!==null&&!Number.isFinite(v))return;sbCommit();if(v===null)delete obj.params[k];else obj.params[k]=v;sbChanged()}
});
sb('sbInspector').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-sb-delete'))sbDelete();else if(b.hasAttribute('data-sb-flip')&&gSelection?.kind==='node'){sbCommit();const n=sbNode(gSelection.id);n.flip=!n.flip;gPending=null;sbChanged()}else if(b.dataset.sbLink)sbSelect('link',b.dataset.sbLink);else if(b.dataset.sbConnect&&gSelection?.kind==='node')sbPortClick(gSelection.id,b.dataset.sbConnect,b.dataset.dir)});
sb('sbIssues').addEventListener('click',e=>{const b=e.target.closest('[data-node-issue]');if(b)sbFocus(b.dataset.nodeIssue)});
document.addEventListener('keydown',e=>{
 if(workspaceMode!=='system')return;const typing=e.target.matches?.('input,textarea,select');
 if(e.key==='Escape'&&!typing){gPending=gSelection=null;sbRender();sbHint('Selection cleared.');e.preventDefault()}
 if(!typing&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?sbRedo():sbUndo()}
 if(!typing&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();sbRedo()}
 if(!typing&&(e.key==='Delete'||e.key==='Backspace')&&gSelection){e.preventDefault();sbDelete()}
});
