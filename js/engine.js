'use strict';

/* =========================================================================
   CoolProp engine (WebAssembly, loaded on demand from a CDN)
   ========================================================================= */
const properties = (() => {
  let CP=null,cpPromise=null,AS=null,asFluid='';
  const off={dh:0,ds:0};   // reference-state offsets in J/kg and J/(kg·K)
  let lastFailure=null;
  function failEngine(e){
    if(e instanceof EngineFailure)throw e;
    // A trapped module cannot safely run even its C++ destructors.
    CP=cpPromise=AS=null;asFluid='';invalidateGrid();
    lastFailure=new EngineFailure('CoolProp engine failed: '+errText(e));
    setEngine('offline','Engine error');
    toast(lastFailure.message+' · Recalculate to reload.','err');
    throw lastFailure;
  }
  function checkEngine(e){
    if(e instanceof EngineFailure)throw e;
    if(e instanceof WebAssembly.RuntimeError)failEngine(e);
  }
  let engineSource;
  async function loadCP(){
    if(CP)return CP;
    if(!cpPromise)cpPromise=(async()=>{
      const roots=['https://cdn.jsdelivr.net/npm/coolprop-wasm@6.6.0/','https://unpkg.com/coolprop-wasm@6.6.0/'],errs=[];
      for(const root of roots){
        try{
          // Reuse immutable compiled code only. Each retry has fresh memory and imports.
          const source=engineSource||await fetchEngine(root);
          const inst=await instantiateCP(...source,failEngine);
          if(!inst||typeof inst.factory!=='function'||!inst.input_pairs)throw new Error('AbstractState API missing');
          // Exercise creation, an independent flash, readback and disposal before publication.
          const probe=inst.nativeCall(()=>inst.factory('HEOS','R134a'));
          inst.nativeCall(()=>probe.update(inst.input_pairs.PT_INPUTS,101325,300));
          const h=inst.nativeCall(()=>probe.hmass()),rho=inst.nativeCall(()=>probe.rhomass());
          inst.nativeCall(()=>probe.delete());
          if(!Number.isFinite(h)||!Number.isFinite(rho)||rho<=0)throw new Error('CoolProp startup self-test failed');
          engineSource=source;CP=inst;lastFailure=null;setEngine('ready','CoolProp 6.6');return inst;
        }catch(e){engineSource=null;errs.push(root+': '+errText(e))}
      }
      throw new Error('CoolProp initialization failed. '+errs.join(' | '));
    })().catch(e=>{cpPromise=null;throw e});
    return cpPromise;
  }
  function pair(n){
    const v=CP?.input_pairs[n];
    if(v==null)failEngine(new Error('Missing input pair '+n));
    return v;
  }
  function as(){
    if(!CP)throw lastFailure||new EngineFailure('CoolProp is not ready');
    if(AS&&asFluid===S.fluid)return AS;
    const owner=CP,fluid=S.fluid;
    if(AS){
      const old=AS;AS=null;asFluid='';
      old.delete();
    }
    let raw;
    try{raw=owner.nativeCall(()=>owner.factory('HEOS',fluid))}
    catch(e){checkEngine(e);throw new Error('Cannot initialize refrigerant '+fluid+' in HEOS: '+errText(e))}
    if(!raw)failEngine(new Error('No AbstractState for '+fluid));
    // Guard every native call, including optional diagram probes and disposal.
    const state={};
    for(const name of ['delete','update','p','T','hmass','smass','rhomass','Q','p_critical','p_triple','T_critical','Ttriple']){
      if(name==='Ttriple'&&typeof raw[name]!=='function')continue;
      state[name]=(...args)=>{
        if(owner!==CP||state!==AS&&name!=='delete')throw lastFailure||new EngineFailure('Expired CoolProp state');
        if(name==='update'&&!args.slice(1).every(Number.isFinite))throw new StateError('Input overflow after SI conversion');
        try{return owner.nativeCall(()=>raw[name](...args))}
        catch(e){
          checkEngine(e);
          if(name!=='delete'&&e instanceof StateError)throw new StateError('HEOS rejected '+fluid+' state: '+e.message);
          failEngine(e);
        }
      };
    }
    AS=state;asFluid=fluid;
    return AS;
  }
  function rawLimits(a){
    const lo=a.Ttriple?.(),hi=a.T_critical();
    return {lo,hi};
  }
  function rawTQ(a,x,T){
    try{a.update(pair('QT_INPUTS'),x,T)}
    catch(e){ // pseudo-pure blends: interior qualities via the mean saturation pressure
      if(!(e instanceof StateError&&x>0&&x<1))throw e;
      a.update(pair('QT_INPUTS'),0,T);const pL=a.p();a.update(pair('QT_INPUTS'),1,T);const pV=a.p();
      a.update(pair('PQ_INPUTS'),(pL+pV)/2,x);
    }
  }
  function solveTH(a,T,h){ // HEOS has no (T,h) flash: bracket the pressure and bisect
    const Tc=a.T_critical();
    let lo,hi;
    if(T<Tc){
      rawTQ(a,0,T);const hL=a.hmass(),pL=a.p();rawTQ(a,1,T);const hV=a.hmass(),pV=a.p();
      if(h>=hL&&h<=hV){rawTQ(a,(h-hL)/(hV-hL),T);return}
      if(h>hV){lo=Math.min(pL,pV)*1e-4;hi=Math.min(pL,pV)*.9995}else{lo=Math.max(pL,pV)*1.0005;hi=1e8}
    }else{lo=1e3;hi=1e8}
    const g=p=>{try{a.update(pair('PT_INPUTS'),p,T);return a.hmass()-h}catch(e){checkEngine(e);return NaN}};
    let A=lo,gA=g(lo),B=null;
    for(let k=1;k<=120&&B===null;k++){const pk=lo*(hi/lo)**(k/120),gk=g(pk);if(Number.isFinite(gA)&&Number.isFinite(gk)&&gA*gk<=0)B=pk;else{A=pk;gA=gk}}
    if(B===null)throw new Error('no state with this t and h in the fluid range');
    for(let i=0;i<100;i++){const m=Math.sqrt(A*B),gm=g(m);if(!Number.isFinite(gm))throw new StateError('Cannot bracket a valid temperature–enthalpy state');if(Math.abs(gm)<1e-3)break;if(gA*gm<=0)B=m;else{A=m;gA=gm}}
    a.update(pair('PT_INPUTS'),Math.sqrt(A*B),T);
    if(Math.abs(a.hmass()-h)>0.01)throw new StateError('Temperature–enthalpy flash did not converge');
  }
  function read(a){
    const r=a.rhomass();let x=null;
    try{const q=a.Q();if(q>=-1e-9&&q<=1+1e-9)x=Math.min(1,Math.max(0,q))}catch(e){checkEngine(e)}
    return {p:a.p()/1e3,T:a.T()-273.15,h:(a.hmass()+off.dh)/1e3,s:(a.smass()+off.ds)/1e3,v:r>0?1/r:null,x};
  }
  // Flash in display units: p [kPa], T [°C], h [kJ/kg], s [kJ/(kg·K)], x [–], in the chosen reference state.
  function flash(pr,A,B){
    if(!Object.hasOwn(PAIRS,pr))throw new StateError('Unknown input pair '+pr);
    const [first,second]=PAIRS[pr];
    if(!Number.isFinite(A)||!Number.isFinite(B))throw new StateError('Both inputs must be finite');
    if(first==='p'&&A<=0)throw new StateError('Absolute pressure must be positive');
    if((first==='T'&&A<=-273.15)||(second==='T'&&B<=-273.15))throw new StateError('Temperature must exceed absolute zero (−273.15 °C)');
    if(second==='x'&&(B<0||B>1))throw new StateError('Quality must be between 0 and 1');
    const a=as(),K=t=>t+273.15,H=h=>h*1e3-off.dh,Sx=s=>s*1e3-off.ds,P=p=>p*1e3;
    if(pr==='PQ'&&(P(A)<a.p_triple()||P(A)>=a.p_critical()))throw new StateError('Saturation pressure outside triple-to-critical range for '+S.fluid);
    if(pr==='TQ'){
      const {lo,hi}=rawLimits(a);
      if(K(A)<lo||K(A)>=hi)throw new StateError('Saturation temperature outside triple-to-critical range for '+S.fluid);
    }
    switch(pr){
      case 'PT':a.update(pair('PT_INPUTS'),P(A),K(B));break;
      case 'PH':a.update(pair('HmassP_INPUTS'),H(B),P(A));break;
      case 'PS':a.update(pair('PSmass_INPUTS'),P(A),Sx(B));break;
      case 'PQ':a.update(pair('PQ_INPUTS'),P(A),B);break;
      case 'TQ':rawTQ(a,B,K(A));break;
      case 'TS':a.update(pair('SmassT_INPUTS'),Sx(B),K(A));break;
      case 'TH':solveTH(a,K(A),H(B));break;
      case 'HS':a.update(pair('HmassSmass_INPUTS'),H(A),Sx(B));break;
      default:throw new Error('unknown input pair');
    }
    const result=read(a);
    if(![result.p,result.T,result.h,result.s,result.v].every(Number.isFinite)||result.p<=0||result.T<=-273.15||result.v<=0)
      throw new StateError('No finite physical result for '+S.fluid+' '+pr+'. Check inputs and units.');
    return result;
  }
  function offsetsFor(ref){
    const r=REFS[ref];
    if(!Object.hasOwn(REFS,ref))throw new Error('Unknown reference '+ref);
    if(ref==='DEF')return {dh:0,ds:0};
    const a=as();
    try{
      if(r.p){
        if(r.p*1e3<a.p_triple()||r.p*1e3>=a.p_critical())throw new StateError('Pressure outside saturation range');
        a.update(pair('PQ_INPUTS'),r.p*1e3,0);
      }else{
        const {lo,hi}=rawLimits(a),T=r.T+273.15;
        if(T<lo||T>=hi)throw new StateError('Temperature outside saturation range');
        rawTQ(a,0,T);
      }
      const dh=r.h*1e3-a.hmass(),ds=r.s*1e3-a.smass();
      if(!Number.isFinite(dh)||!Number.isFinite(ds))failEngine(new Error('Nonfinite reference properties'));
      return {dh,ds};
    }catch(e){
      if(!(e instanceof StateError))throw e;
      throw new StateError(ref+' saturated liquid reference failed for '+S.fluid+'. '+e.message+' Try CoolProp default.');
    }
  }
  function setOffsets(){Object.assign(off,offsetsFor(S.ref))}

  /* ---------- saturation dome and isolines ---------- */
  function computeSat(){
    const a=as(),pc=a.p_critical(),ptr=a.p_triple();
    if(!(ptr>0&&ptr<pc))throw new Error('no valid triple-point pressure for this fluid');
    const pts=[],n=170,lo=Math.log(ptr*1.0005),hi=Math.log(pc*.9995);
    for(let i=0;i<n;i++){
      const p=Math.exp(lo+(hi-lo)*i/(n-1));
      try{a.update(pair('PQ_INPUTS'),p,0);const L=read(a);a.update(pair('PQ_INPUTS'),p,1);const V=read(a);
        if([L.h,L.s,V.h,V.s].every(Number.isFinite))pts.push({p:p/1e3,TL:L.T,hL:L.h,sL:L.s,TV:V.T,hV:V.h,sV:V.s})}catch(e){checkEngine(e)}
    }
    if(pts.length<20)throw new Error('the curve could not be traced for this fluid');
    const t=pts[pts.length-1];
    return {pts,pc:pc/1e3,cp:{p:pc/1e3,T:(t.TL+t.TV)/2,h:(t.hL+t.hV)/2,s:(t.sL+t.sV)/2}};
  }
  return {
    get ready(){return CP!==null},
    get failure(){return lastFailure},
    loadCP, flash, computeSat, offsetsFor, setOffsets, off, checkEngine,
    state: as, pair
  };
})();
const {loadCP, flash, computeSat, offsetsFor, setOffsets, off, checkEngine} = properties;
