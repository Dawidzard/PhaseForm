'use strict';

/* =========================================================================
   Solving
   ========================================================================= */
const {scheduleSolve, solveStateInputs, solveAll, cancelSolve, solveRevision} = (() => {
  let solveTok=0,solveTimer=0;
  function scheduleSolve(ms=320){clearTimeout(solveTimer);solveTimer=setTimeout(()=>solveAll(),ms)}
  function solveStateInputs(){
    S.states.forEach(st=>{st.status='pending';st.msg=''});
    let moved=true;
    while(moved){
      moved=false;
      for(const st of S.states){
        if(st.status!=='pending')continue;
        try{
          if(!Object.hasOwn(PAIRS,st.pair))throw new StateError('Unknown input pair '+st.pair);
          if(!Object.hasOwn(PU,S.unit))throw new StateError('Unknown pressure unit '+S.unit);
          const [qa,qb]=PAIRS[st.pair];
          let A=evalExpr(st.a),B=evalExpr(st.b);
          if(qa==='p'){if(A<=0)throw new Error('pressure must be positive (absolute)');A*=PU[S.unit]}
          if(qb==='x'&&(B<0||B>1))throw new Error('quality x must be between 0 and 1');
          Object.assign(st,flash(st.pair,A,B));st.status='ok';moved=true;
        }catch(e){checkEngine(e);if(e instanceof Pending)continue;st.status='error';st.msg=errText(e);moved=true}
      }
    }
    S.states.forEach(st=>{
      if(st.status==='pending'){st.status='error';st.msg='waits for a state without a result (missing, failed or circular reference)'}
      if(st.status==='error')Object.assign(st,{p:null,T:null,h:null,s:null,v:null,x:null});
    });
  }
  function clearSolved(message){
    for(const st of S.states)Object.assign(st,{status:'error',msg:message,p:null,T:null,h:null,s:null,v:null,x:null});
    S.conns.forEach(c=>c.path=null);S.isobars.forEach(i=>i.pts=null);
    S.results.forEach(r=>{r.val=null;r.err=message});
  }
  async function solveAll({full=false}={}){
    const tok=++solveTok;
    for(let attempt=0;attempt<2;attempt++){
      try{
        if(!properties.ready){await loadCP();full=true}
        if(tok!==solveTok)return;
        if(full||!sat){
          setOffsets();
          try{sat=computeSat()}catch(e){checkEngine(e);sat=null;toast('Saturation curves: '+errText(e),'err')}
          invalidateGrid();
        }
        solveStateInputs();
        S.conns.forEach(c=>{c.path=processPath(c)});
        S.isobars.forEach(i=>{i.pts=tsIsobar(i.p)});
        if(!properties.ready)throw properties.failure;
        showVeils(false);renderOutputs();
        if(!properties.ready)throw properties.failure;
        if(attempt)toast("CoolProp restarted · calculation completed");
        drawSoon();save();
        if(showGrid&&!grid)buildGrid();
        return {ok:true};
      }catch(e){
        if(tok!==solveTok)return;
        if(e instanceof EngineFailure&&!attempt){full=true;continue}
        if(!properties.ready)setEngine('offline','Offline');
        const error=errText(e);
        if(properties.ready||properties.failure){sat=null;invalidateGrid();clearSolved(error)}
        showVeils(false);renderOutputs();drawCharts();toast(error,'err');
        return {ok:false,error};
      }
    }
  }

  function cancelSolve(){
    clearTimeout(solveTimer);
    ++solveTok;
  }
  return {scheduleSolve, solveStateInputs, solveAll, cancelSolve, solveRevision:()=>solveTok};
})();
