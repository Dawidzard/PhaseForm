'use strict';

const { Pending, evalExpr, evalResults } = (() => {
  /* =========================================================================
     Expressions: numbers, state references (p1, h3, s2s…), results, functions
     ========================================================================= */
  class Pending extends Error{}
  const FN={
    sqrt:Math.sqrt,abs:Math.abs,min:Math.min,max:Math.max,exp:Math.exp,ln:Math.log,log10:Math.log10,
    psat:(t,x=0)=>{if(!properties.ready)throw new Pending();return pOut(flash('TQ',t,x).p)},
    tsat:(p,x=0)=>{if(!properties.ready)throw new Pending();return flash('PQ',p*PU[S.unit],x).T}
  };
  function resolveRef(q,label){
    const st=S.states.find(s=>String(s.label)===label);
    if(!st)throw new Error(`no state “${label}”`);
    if(st.status==='pending')throw new Pending();
    if(st.status!=='ok')throw new Error(`state ${label} failed: ${st.msg||"check its inputs"}`);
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

  function evalResults(){
    const names={};
    for(const r of S.results){
      try{r.val=evalExpr(r.expr,names);r.err='';if(/^[A-Za-z_]\w*$/.test(r.name))names[r.name]=r.val}
      catch(e){r.val=null;r.err=e instanceof Pending?'waiting for states':errText(e);if(/^[A-Za-z_]\w*$/.test(r.name))names[r.name]=null}
    }
  }

  return { Pending, evalExpr, evalResults };
})();
