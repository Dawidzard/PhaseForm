'use strict';

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const motion=matchMedia('(prefers-reduced-motion: reduce)');

/* =========================================================================
   App state
   ========================================================================= */
const S={title:'',fluid:'R717',ref:'IIR',unit:'bar',states:[],conns:[],isobars:[],results:[],note:''};
let animUntil=0,drawT=0;
let isoDensity='standard';
try{const d=localStorage.getItem('phaseform.isoDensity');if(['subtle','standard','dense'].includes(d))isoDensity=d}catch(_){}
let sat=null,grid=null,nextId=1,chain=[],connecting=false,showGrid=true,showFlow=true,animateNext=true,engine='loading';
const hist=[],future=[];
const views={ph:null,ts:null};

const pOut=kPa=>kPa/PU[S.unit];
const colorOf=id=>COLORS[Math.max(0,S.states.findIndex(s=>s.id===id))%COLORS.length];
const stById=id=>S.states.find(s=>s.id===id);
const fx=(v,d)=>v==null||!Number.isFinite(v)?'—':(Math.abs(v)<.5*10**-d?0:v).toFixed(d).replace(/^-/,'−');
const fp=(v,n=4)=>v==null||!Number.isFinite(v)?'—':String(Number(v.toPrecision(n))).replace(/^-/,'−');
const fmtQ=(q,v)=>q==='p'?fp(v==null?null:pOut(v),5):q==='T'?fx(v,2):q==='h'?fx(v,2):q==='s'?fx(v,4):q==='x'?fx(v,4):fp(v,4);
const unitOf=q=>({p:S.unit,T:'°C',h:'kJ/kg',s:'kJ/(kg·K)',x:'–'})[q];
const isPlain=s=>/^\s*[-+]?(\d+([.,]\d*)?|[.,]\d+)([eE][-+]?\d+)?\s*$/.test(String(s));
const toNum=s=>Number(String(s).trim().replace(',','.'));

let toastT=0;
function toast(msg,kind=''){const t=$('toast');t.textContent=msg;t.className='toast on '+kind;clearTimeout(toastT);toastT=setTimeout(()=>t.className='toast '+kind,kind==='err'?6000:3600)}
function errText(e){let m=e&&e.message?e.message:String(e);m=m.replace(/^Error:\s*/,'');return m.length>180?m.slice(0,180)+'…':m}

function setEngine(s,text){engine=s;$('engine').dataset.s=s;$('engineText').textContent=text;if(s==='offline'&&$('copDetail').textContent==='Live formula result')$('copDetail').textContent='From available state values'}
