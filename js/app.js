'use strict';

(function start(){
  let saved=null;try{saved=JSON.parse(localStorage.getItem(STORE)||'null')}catch(_){}
  if(saved&&saved.project&&Array.isArray(saved.project.states))applyProject(saved.project,saved.cache);
  else{
    let snap=null;try{snap=JSON.parse($('snapshot').textContent)}catch(_){}
    applyProject(exampleProject(EXAMPLES[1]),snap);
  }
  renderAll();
  if(!S.states.some(s=>s.status==='ok'))showVeils(true);
  solveAll({full:true});
})();
