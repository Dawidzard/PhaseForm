'use strict';

/* Engineering workspace controls — view state only. */
const workMain=document.querySelector('main'),dockTabs=[...document.querySelectorAll('.work-dock [role=tab]')];
function setDock(tab){if(!dockTabs.some(b=>b.dataset.dock===tab))return;workMain.dataset.dock=tab;dockTabs.forEach(b=>{const active=b.dataset.dock===tab;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1})}
dockTabs.forEach(b=>{b.addEventListener('click',()=>setDock(b.dataset.dock));b.addEventListener('keydown',e=>{let i=dockTabs.indexOf(b);if(e.key==='ArrowRight')i=(i+1)%dockTabs.length;else if(e.key==='ArrowLeft')i=(i+dockTabs.length-1)%dockTabs.length;else if(e.key==='Home')i=0;else if(e.key==='End')i=dockTabs.length-1;else return;e.preventDefault();setDock(dockTabs[i].dataset.dock);dockTabs[i].focus()})});
function setInspector(open){workMain.dataset.inspector=open?'open':'closed';$('inspectorToggle').setAttribute('aria-expanded',String(open));$('inspectorToggle').textContent=open?'Inspector':'Show inspector';requestAnimationFrame(drawCharts)}
$('inspectorToggle').addEventListener('click',()=>setInspector(workMain.dataset.inspector!=='open'));
$('inspectClose').addEventListener('click',()=>{setInspector(false);$('inspectorToggle').focus()});
$('inspectBody').addEventListener('click',e=>{const p=e.target.closest('[data-inspect-pin]'),edit=e.target.closest('[data-inspect-edit]');const id=Number((p?.dataset.inspectPin||edit?.dataset.inspectEdit));if(!stById(id))return;pinnedFocus=stateFocus(id);hoverFocus=null;liveProbe=null;updateFocus();if(edit){setDock('states');$('a-'+id)?.scrollIntoView({block:'center',behavior:'auto'});$('a-'+id)?.focus({preventScroll:true})}});
$('newBtn').addEventListener('click',()=>{if(!S.states.length)setDock('states')});

/* Workspace display controls (independent of the thermodynamic solver). */
for(const b of document.querySelectorAll('[data-view].view-modes button, .view-modes button')) b.addEventListener('click',()=>{
  const mode=b.dataset.view,system=mode==='system'||mode==='combined',phase=mode==='phase';
  document.querySelector('.viewport').dataset.systemView=phase?'phase':system?mode:'charts';$('systemSchematic').hidden=!system;$('phaseLandscape').hidden=!phase;
  document.querySelector('.charts').dataset.view=system||phase?'dual':mode;
  document.querySelectorAll('.view-modes button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  requestAnimationFrame(drawCharts);
});
try{const t=localStorage.getItem('phaseform.theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(_){}
$('themeBtn').addEventListener('click',()=>{const root=document.documentElement;root.dataset.theme=getComputedStyle(root).colorScheme==='light'?'dark':'light';try{localStorage.setItem('phaseform.theme',root.dataset.theme)}catch(_){} schedulePhase(); });
