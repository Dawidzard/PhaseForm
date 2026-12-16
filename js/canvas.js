'use strict';

// Camera coordinates are CSS pixels. Equipment, ports and routing stay in graph units.
const sbCamera = {x:0,y:0};
function sbView(zoom,x,y){
  const cv=sb('sbCanvas');
  gZoom=zoom;
  // Keep part of the work surface within reach, even on a small viewport.
  const limit=(v,size,world)=>{
    const margin=Math.min(80,size/3,world*zoom/2);
    return gClamp(v,margin-world*zoom,size-margin);
  };
  sbCamera.x=limit(x,cv.clientWidth,GW);
  sbCamera.y=limit(y,cv.clientHeight,GH);
  sb('sbStage').style.transform='translate('+sbCamera.x+'px,'+sbCamera.y+'px) scale('+gZoom+')';
  sb('sbZoomRead').textContent=Math.round(gZoom*100)+'%';
}
function sbLocal(e){
  const rect=sb('sbCanvas').getBoundingClientRect();
  return {x:e.clientX-rect.left,y:e.clientY-rect.top};
}
function sbWorld(p){
  return {x:(p.x-sbCamera.x)/gZoom,y:(p.y-sbCamera.y)/gZoom};
}
function sbPoint(e){return sbWorld(sbLocal(e))}
function sbCenter(){
  const cv=sb('sbCanvas');
  return {x:cv.clientWidth/2,y:cv.clientHeight/2};
}
function sbCanvasCenter(){return sbWorld(sbCenter())}
function sbZoomSet(z,at=sbCenter(),anchor=sbWorld(at)){
  const zoom=gClamp(z,.1,4);
  sbView(zoom,at.x-anchor.x*zoom,at.y-anchor.y*zoom);
}
function sbFocus(id){
  const n=sbNode(id);if(!n)return;
  sbSelect('node',id);
  sbZoomSet(gZoom,sbCenter(),{x:n.x+NW/2,y:n.y+NH/2});
}
function sbReveal(n){
  const cv=sb('sbCanvas'),x=sbCamera.x+n.x*gZoom,y=sbCamera.y+n.y*gZoom;
  if(x<0||y<0||x+NW*gZoom>cv.clientWidth||y+NH*gZoom>cv.clientHeight)sbFocus(n.id);
}
function sbFit(){
  const cv=sb('sbCanvas');
  if(!cv.clientWidth||!cv.clientHeight)return;
  let left=0,top=0,right=GW,bottom=GH;
  if(G.nodes.length){
    const points=[...gRouteAll(G).values()].flat();
    left=Math.min(...G.nodes.map(n=>n.x),...points.map(p=>p.x))-40;
    top=Math.min(...G.nodes.map(n=>n.y),...points.map(p=>p.y))-40;
    right=Math.max(...G.nodes.map(n=>n.x+NW),...points.map(p=>p.x))+40;
    bottom=Math.max(...G.nodes.map(n=>n.y+NH),...points.map(p=>p.y))+40;
  }
  const zoom=Math.min(1.5,cv.clientWidth/(right-left),cv.clientHeight/(bottom-top));
  sbZoomSet(zoom,sbCenter(),{x:(left+right)/2,y:(top+bottom)/2});
}

{
  const canvas=sb('sbCanvas'),pointers=new Map();
  let start=null,moved=false;
  function gesture(){
    const [a,b]=pointers.values();
    if(!b)return {at:a,distance:0};
    return {at:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},distance:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  function begin(){
    const {at,distance}=gesture();
    start={at,distance,anchor:sbWorld(at),zoom:gZoom};
  }
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    if(gDrag||pointers.size)return;
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
    sbZoomSet(gZoom*Math.exp(-gClamp(delta,-300,300)*.002),sbLocal(e));
  },{passive:false});
  canvas.addEventListener('pointerdown',e=>{
    if(gDrag||pointers.size>=2||![0,1].includes(e.button))return;
    if(e.button===0&&e.target.closest('[data-node-box],[data-link],[data-port]'))return;
    e.preventDefault();
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,sbLocal(e));
    moved=pointers.size>1||e.button===1;
    begin();
    canvas.classList.add('panning');
  });
  canvas.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    pointers.set(e.pointerId,sbLocal(e));
    const {at,distance}=gesture();
    if(!moved&&Math.hypot(at.x-start.at.x,at.y-start.at.y)<4)return;
    moved=true;
    sbZoomSet(start.zoom*(start.distance?distance/start.distance:1),at,start.anchor);
  });
  function end(e){
    if(!pointers.delete(e.pointerId))return;
    if(pointers.size){begin();return}
    canvas.classList.remove('panning');
    if(!moved&&e.type==='pointerup'){
      gSelection=gPending=null;
      sbRender();sbHint('Connect outlet ◇ → inlet ○');
    }
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,end);
  canvas.addEventListener('dblclick',e=>{
    if(!e.target.closest('[data-node-box],[data-link],[data-port]'))sbFit();
  });
  sb('sbZoomOut').onclick=()=>sbZoomSet(gZoom/1.18);
  sb('sbZoomIn').onclick=()=>sbZoomSet(gZoom*1.18);
  sb('sbFit').onclick=sbFit;
}
