'use strict';

/* =========================================================================
   Rendering: header, states, processes, results, pressure lines
   ========================================================================= */
function renderHeader(){
  const f=fluidInfo(S.fluid);
  if(![...$('fluid').options].some(o=>o.value===S.fluid))$('fluid').add(new Option(S.fluid,S.fluid));
  $('fluid').value=S.fluid;$('ref').value=S.ref;$('unit').value=S.unit;
  $('safety').textContent=f[3]||'—';$('safety').dataset.c=f[3]||'';
  $('title').textContent=S.title||'Untitled cycle';
  if(document.activeElement!==$('sbTitle'))$('sbTitle').value=S.title;
  if(document.activeElement!==$('titleIn'))$('titleIn').value=S.title;
  if(document.activeElement!==$('note'))$('note').value=S.note;
  const ok=S.states.filter(s=>s.status==='ok').length;
  $('meta').innerHTML=`<span><b>${esc(f[1])}</b></span><span>${esc(REFS[S.ref].label)}</span><span>${ok} of ${S.states.length} states solved</span><span>${S.conns.length} processes</span>`;
  $('thP').textContent=`p [${S.unit}]`;
  document.title='PhaseForm – Refrigeration Cycle Simulator'+(S.title?' · '+S.title:'');
  ccRender();
}
const OUT=['p','T','h','s','x','v'];
const OUTL={p:()=>`p [${S.unit}]`,T:()=>'t [°C]',h:()=>'h [kJ/kg]',s:()=>'s [kJ/(kg·K)]',x:()=>'x [–]',v:()=>'v [m³/kg]'};
function renderTable(){
  $('stBody').innerHTML=S.states.map(st=>{
    const [qa,qb]=PAIRS[st.pair];
    return `<tr data-id="${st.id}" class="${st._new?'new ':''}${st.status==='error'?'bad':''}">
      <td data-l="State"><span class="sw" style="--c:${colorOf(st.id)}"></span></td>
      <td data-l="Label"><input class="in lab" id="lab-${st.id}" data-f="label" value="${esc(st.label)}" aria-label="Label" autocomplete="off"></td>
      <td data-l="Inputs"><select class="in" id="pair-${st.id}" data-f="pair" aria-label="Input pair">${Object.entries(PAIRS).map(([k,v])=>`<option value="${k}"${k===st.pair?' selected':''}>${QN[v[0]]}, ${QN[v[1]]}</option>`).join('')}</select></td>
      <td data-l="${QN[qa]} [${esc(unitOf(qa))}]" class="w"><input class="in ex" id="a-${st.id}" data-f="a" value="${esc(st.a)}" placeholder="${QN[qa]} [${esc(unitOf(qa))}]" spellcheck="false" autocomplete="off" autocapitalize="off"></td>
      <td data-l="${QN[qb]} [${esc(unitOf(qb))}]" class="w"><input class="in ex" id="b-${st.id}" data-f="b" value="${esc(st.b)}" placeholder="${QN[qb]} [${esc(unitOf(qb))}]" spellcheck="false" autocomplete="off" autocapitalize="off"></td>
      ${OUT.map(q=>`<td class="o" data-l="${esc(OUTL[q]())}" data-o="${q}"></td>`).join('')}
      <td data-l="Status" class="stc"><span class="stat"></span></td>
      <td class="tools"><button class="icon del" data-del="${st.id}" aria-label="Delete state ${esc(st.label)}" title="Delete state"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></td>
    </tr>`}).join('')||`<tr><td colspan="13"><div class="empty">No states yet. Add one, or load an example.</div></td></tr>`;
  S.states.forEach(s=>delete s._new);
  renderOutputs();
}
function renderOutputs(){
  for(const tr of $('stBody').querySelectorAll('tr[data-id]')){
    const st=stById(Number(tr.dataset.id));if(!st)continue;
    tr.classList.toggle('bad',st.status==='error');
    tr.querySelectorAll('td.o').forEach(td=>{const q=td.dataset.o;td.textContent=st.status==='error'?'—':fmtQ(q,st[q]);td.classList.toggle('dim',st.status!=='ok')});
    const d=tr.querySelector('.stat');d.className='stat '+(st.status||'');d.title=st.status==='error'?st.msg:st.status==='ok'?'Solved':'Waiting';
  }
  $('errs').innerHTML=S.states.filter(s=>s.status==='error').map(s=>`<li><b>State ${esc(s.label)}:</b> ${esc(s.msg)}</li>`).join('');
  renderHeader();renderProcesses();renderResults(false);renderIsobars();
}
function renderProcesses(){
  $('stChips').innerHTML=S.states.map(st=>`<button class="chip${chain.includes(st.id)?' on':''}" data-pick="${st.id}"><span class="sw" style="--c:${colorOf(st.id)}"></span>${esc(st.label)}</button>`).join('');
  const names=chain.map(id=>esc(stById(id)?.label??'?'));
  $('chain').innerHTML=connecting||chain.length
    ?(chain.length?`Path: <b>${names.join(' → ')}</b> · pick the next state, or press Esc to finish`:'Pick the first state on a diagram or here')
    :'Turn on <b>Connect</b>, then pick states in the order the refrigerant flows. Lines follow the real process: isobars, throttling, compression.';
  $('connBtn').setAttribute('aria-pressed',String(connecting));
  const arrow='<svg width="14" height="10" viewBox="0 0 14 10"><path d="M1 5h11M8 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
  $('plist').innerHTML=S.conns.map((c,i)=>{
    const A=stById(c.a),B=stById(c.b);if(!A||!B)return '';
    const ok=A.status==='ok'&&B.status==='ok',k=ccAccounting(c)?{name:'Vessel accounting',kind:'',sub:'Not a single-stream path'}:ok?classify(A,B):{name:'Waiting for both states',kind:''},dh=ok?B.h-A.h:null;
    return `<li data-c="${i}" tabindex="0" role="button" aria-pressed="false" style="--i:${i}"><span class="pair"><span class="sw" style="--c:${colorOf(A.id)}"></span>${esc(A.label)} ${arrow} <span class="sw" style="--c:${colorOf(B.id)}"></span>${esc(B.label)}</span>
      <span class="pname"><span class="tag ${k.kind}"></span>${esc(k.name)}${k.sub?`<small>${esc(k.sub)}</small>`:''}</span>
      <span class="dh">${dh==null?'':Math.abs(dh)<.05?'Δh 0':`Δh ${dh>0?'+':'−'}${fx(Math.abs(dh),1)}`}</span>
      <button class="icon del" data-delc="${i}" aria-label="Remove process ${esc(A.label)} to ${esc(B.label)}" title="Remove"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>`}).join('')
    ||`<li class="empty" style="display:block;border-style:dashed">No processes yet.</li>`;
}
function renderResults(full=true){
  evalResults();
  $('dockResultCount').textContent=S.results.length;
  const cop=S.results.find(r=>String(r.name).trim().toUpperCase()==='COP');
  $('copReadout').textContent=cop&&!cop.err&&Number.isFinite(cop.val)?fp(cop.val,4):'—';
  $('copDetail').textContent=cop?(cop.err?'Awaiting valid inputs':(engine==='ready'?'Live formula result':'From available state values')):'No COP formula';
  ccRender();
  if(full||$('resList').children.length!==S.results.length){
    $('resList').innerHTML=S.results.map((r,i)=>`<li data-r="${i}">
      <input class="in" id="rn-${i}" data-rf="name" value="${esc(r.name)}" aria-label="Result name" autocomplete="off" spellcheck="false">
      <input class="in ex" id="re-${i}" data-rf="expr" value="${esc(r.expr)}" aria-label="Formula" autocomplete="off" spellcheck="false" autocapitalize="off">
      <input class="in u" id="ru-${i}" data-rf="unit" value="${esc(r.unit)}" aria-label="Unit" autocomplete="off" placeholder="unit">
      <output class="val" for="re-${i}"></output>
      <button class="icon del" data-delr="${i}" aria-label="Remove result" title="Remove"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>`).join('')||'<li class="empty" style="display:block">No formulas yet.</li>';
  }
  S.results.forEach((r,i)=>{
    const el=$('resList').querySelector(`li[data-r="${i}"] .val`);if(!el)return;
    el.className='val'+(r.err?' err':'');
    el.textContent=r.err?r.err:fp(r.val,Math.abs(r.val)>=1000?6:5);
    el.title=r.err?r.err:`${r.name} = ${fp(r.val,8)}${r.unit&&r.unit!=='–'?' '+r.unit:''}`;
  });
}
function renderIsobars(){
  $('isoChips').innerHTML=S.isobars.map((b,i)=>`<button class="chip" data-deliso="${i}" title="Remove">${fp(pOut(b.p),4)} ${esc(S.unit)} <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`).join('');
}
function renderAll(){renderTable();renderResults(true);drawCharts()}
function showVeils(on){['ph','ts'].forEach(k=>$('veil-'+k).hidden=!on)}
