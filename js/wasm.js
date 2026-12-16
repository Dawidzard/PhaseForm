'use strict';

class EngineFailure extends Error {}
class StateError extends Error {}
// coolprop-wasm 6.6.0 lets C++ exceptions escape through Embind without
// unwinding the WASM stack. Match the generated catch ABI at the JS boundary.
// Only handle exceptions actually thrown by this instance's __cxa_throw.
async function instantiateCP(factory,module,failEngine){
  let wasm,env;
  const pointers=new WeakMap();
  const cp=await factory({instantiateWasm(imports,receive){
    env=imports.env;

    if(!env.__cxa_throw||!env.__resumeException||!env.__cxa_begin_catch||!env.__cxa_end_catch)throw new Error('Missing C++ exception API');
    // Emscripten can replace the JS error while resuming a native throw.
    for(const key of ['__cxa_throw','__resumeException']){
      const raise=env[key];
      env[key]=(ptr,...args)=>{
        try{return raise(ptr,...args)}
        catch(e){
          if(e instanceof Error&&!(e instanceof WebAssembly.RuntimeError))pointers.set(e,ptr);
          throw e;
        }
      };
    }
    const instance=new WebAssembly.Instance(module,imports);
    wasm=instance.exports;
    if(!wasm.emscripten_stack_get_current||!wasm._emscripten_stack_restore)throw new Error('Missing WASM stack API');
    receive(instance,module);
    return wasm;
  }});
  cp.nativeCall=fn=>{
    const top=wasm.emscripten_stack_get_current();
    try{return fn()}
    catch(e){
      const ptr=pointers.get(e);
      if(!ptr)failEngine(e);
      try{
        wasm._emscripten_stack_restore(top);
        env.__cxa_begin_catch(ptr);
        env.__cxa_end_catch();
      }catch(cleanup){failEngine(cleanup)}
      throw new StateError(errText(e));
    }
  };
  return cp;
}
async function fetchEngine(root){
  const mod=await import(root+'coolprop.js');
  const response=await fetch(root+'coolprop.wasm');
  if(!response.ok)throw new Error('WASM download HTTP '+response.status);
  return [mod.default||mod.CoolPropModuleFactory,await WebAssembly.compile(await response.arrayBuffer())];
}
