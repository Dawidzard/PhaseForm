'use strict';

// Runs against the actual editor and event handlers in the headless workstation.
{
  const cv=sb('sbCanvas');
  Object.assign(cv,{
    clientWidth:980,clientHeight:580,
    getBoundingClientRect:()=>({left:100,top:70}),
    setPointerCapture:noop,classList:{add:noop,remove:noop}
  });
  const pointer=(x,y,pointerId=1)=>({
    clientX:x+100,clientY:y+70,pointerId,button:0,preventDefault:noop,
    target:{closest:()=>null}
  });
  const close=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' != '+b);
  const samePoint=(a,b)=>{close(a.x,b.x);close(a.y,b.y)};
  sbLoadGraph(example.system,'system');
  const first=G.nodes[0].id;
  sbSelect('node',first);
  const before=JSON.stringify(G);
  sb('sbFit').onclick();
  const mouse=pointer(345,210),anchor=sbPoint(mouse),initial=gZoom;
  cv.wheel({...mouse,deltaY:-120,deltaMode:0});
  assert(gZoom>initial);
  samePoint(sbPoint(mouse),anchor);
  cv.pointerdown(mouse);
  cv.pointermove(pointer(435,240));
  cv.pointerup(pointer(435,240));
  samePoint(sbPoint(pointer(435,240)),anchor);
  assert.equal(gSelection.id,first);
  const mid=sbPoint(pointer(400,250)),previous=gZoom;
  cv.pointerdown(pointer(300,250));cv.pointerdown(pointer(500,250,2));
  cv.pointermove(pointer(600,250,2));
  close(gZoom,previous*1.5);samePoint(sbPoint(pointer(450,250)),mid);
  cv.pointerup(pointer(600,250,2));cv.pointercancel(pointer(300,250));
  const center=sbCanvasCenter();
  sb('sbZoomOut').onclick();samePoint(sbCanvasCenter(),center);
  assert.equal(JSON.stringify(G),before);
  assert.equal(gHistory.length,0);
  sb('sbRotateRight').onclick();
  assert.equal(sbNode(first).rotation,90);
  sbRenderNodes();
  assert(sb('sbNodes').innerHTML.includes('--rotation:90deg'));
  sbUndo();assert.equal(sbNode(first).rotation,0);
  sbRedo();assert.equal(sbNode(first).rotation,90);
  const snapshot=JSON.parse(JSON.stringify(inputsJSON()));
  applyProject(snapshot);
  assert.equal(sbNode(first).rotation,90);
  sbSelect('node',first);sb('sbRotateLeft').onclick();
  assert.equal(JSON.stringify(G),before);
  assert.equal(gNormalize({...G,nodes:[{...G.nodes[0],rotation:17}]}).nodes[0].rotation,0);
  for(const c of FULL_CASES){
    const project=sbExampleProject(c.template);
    assert(project.title.startsWith(c.label+' · '),project.title);
    assert(sb('sbTemplate').innerHTML.includes(`<option value="${c.template}">${esc(project.title)}</option>`));
    const graph=gNormalize(project.system);
    const signature=ccGraphSignature(graph,ccSettings());
    for(const angle of [0,90,180,270]){
      for(const n of graph.nodes)n.rotation=angle;
      const routes=gRouteAll(graph);
      assert.equal(ccGraphSignature(graph,ccSettings()),signature);
      for(const l of graph.links){
        const path=routes.get(l.id);
        assert(path.length>=2);
        for(let i=1;i<path.length;i++){
          assert(path[i-1].x===path[i].x||path[i-1].y===path[i].y);
        }
        for(const [dir,end,point] of [['out',l.from,path[0]],['in',l.to,path.at(-1)]]){
          const n=graph.nodes.find(n=>n.id===end.node);
          const ports=dir==='out'?GD[n.type].outs:GD[n.type].ins;
          const p=gPortPosition(n,dir,ports.indexOf(end.port));
          samePoint(point,{x:n.x+p.x,y:n.y+p.y});
          const sign=(dir==='out')!==!!n.flip?1:-1;
          const [dx,dy]=[[1,0],[0,1],[-1,0],[0,-1]][angle/90];
          assert(p.dx===dx*sign&&p.dy===dy*sign);
        }
      }
    }
  }
  console.log('Editor zoom, pan, pinch, rotation, undo, JSON and routing across 12 systems PASS');
}
