'use strict';

/* =========================================================================
   Reference data
   ========================================================================= */
// [CoolProp name, label, group, ISO 817 / ASHRAE 34 safety class]
const FLUIDS=[
  ['R717','R717 · ammonia','Natural','B2L'],['R744','R744 · carbon dioxide','Natural','A1'],['R290','R290 · propane','Natural','A3'],
  ['R600a','R600a · isobutane','Natural','A3'],['R600','R600 · n-butane','Natural','A3'],['R1270','R1270 · propylene','Natural','A3'],['Water','R718 · water','Natural','A1'],
  ['R134a','R134a','HFC','A1'],['R32','R32','HFC','A2L'],['R125','R125','HFC','A1'],['R143a','R143a','HFC','A2L'],['R152A','R152a','HFC','A2'],
  ['R23','R23','HFC','A1'],['R227EA','R227ea','HFC','A1'],['R245fa','R245fa','HFC','B1'],
  ['R404A','R404A','HFC blend (pseudo-pure)','A1'],['R407C','R407C','HFC blend (pseudo-pure)','A1'],['R410A','R410A','HFC blend (pseudo-pure)','A1'],['R507A','R507A','HFC blend (pseudo-pure)','A1'],
  ['R1234yf','R1234yf','HFO / HCFO','A2L'],['R1234ze(E)','R1234ze(E)','HFO / HCFO','A2L'],['R1233zd(E)','R1233zd(E)','HFO / HCFO','A1'],
  ['R22','R22','HCFC','A1'],['R123','R123','HCFC','B1']
];
const fluidInfo=n=>FLUIDS.find(f=>f[0]===n)||[n,n,'',''];
// Reference states: h, s of the saturated liquid at a reference point.
const REFS={
  IIR:{label:'IIR (h = 200, s = 1 at 0 °C)',T:0,h:200,s:1},
  ASHRAE:{label:'ASHRAE (h = s = 0 at −40 °C)',T:-40,h:0,s:0},
  NBP:{label:'NBP (h = s = 0 at 1 atm)',p:101.325,h:0,s:0},
  DEF:{label:'CoolProp default'}
};
const PU={bar:100,kPa:1,MPa:1000};             // kPa per display unit
const PAIRS={PT:['p','T'],PH:['p','h'],PS:['p','s'],PQ:['p','x'],TQ:['T','x'],TS:['T','s'],TH:['T','h'],HS:['h','s']};
const QN={p:'p',T:'t',h:'h',s:'s',x:'x'};
const COLORS=['#2f5bff','#ef3a4f','#10b981','#f59e0b','#8b5cf6','#06b6d4','#d946ef','#84cc16','#f97316','#64748b','#0ea5e9','#e11d48'];
const STORE='ciklon.project.v1';

const EXAMPLES=[
  {title:'Single-stage ammonia cycle',desc:'Dry suction, t₀ = −10 °C, t_c = 30 °C, ideal compression',fluid:'R717',unit:'bar',
   states:[['1','TQ','-10','1'],['2','PS','p3','s1'],['3','TQ','30','0'],['4','PH','p1','h3']],
   conns:[['1','2'],['2','3'],['3','4'],['4','1']],
   results:[['q0','h1 - h4','kJ/kg'],['w','h2 - h1','kJ/kg'],['qc','h2 - h3','kJ/kg'],['COP','q0 / w',''],['t2','t2','°C']],
   note:'Ideal single-stage vapor-compression cycle with a throttling valve.\n1→2 isentropic compression · 2→3 desuperheating and condensation · 3→4 throttling (h₄ = h₃) · 4→1 evaporation.'},
  {title:'Two-stage ammonia plant with flash intercooler',desc:'Two-stage compression and throttling, t₀ = −40 °C, t_c = 30 °C, external cooling to 26 °C',fluid:'R717',unit:'bar',
   states:[['1','TQ','-40','1'],['2','PS','sqrt(p1*p6)','s1'],['3','PT','p2','26'],['4','PQ','p2','1'],['5','PS','p6','s4'],
           ['6','TQ','30','0'],['7','PT','p6','26'],['8','PH','p2','h7'],['9','PQ','p2','0'],['10','PH','p1','h9']],
   conns:[['1','2'],['2','3'],['3','4'],['4','5'],['5','6'],['6','7'],['7','8'],['8','4'],['8','9'],['9','10'],['10','1']],
   results:[['x8','x8','–'],['g','(h3 - h4)/(h3 - h9)*(1 - x8)','kg/s'],['a','1 - x8 - g','kg/s'],['q0','a*(h1 - h10)','kJ/kg'],['qc','h5 - h6','kJ/kg'],
            ['w','a*(h2 - h1) + (h5 - h4)','kJ/kg'],['COP','q0 / w',''],['t5','t5','°C']],
   note:'Basis: 1 kg/s through the high-stage compressor (state 4).\nThe low-stage vapor is cooled to 26 °C in an external intercooler and then to saturation in the flash tank, where part of the liquid (g) evaporates. The condensate is subcooled to 26 °C before the first valve.\nIntermediate pressure: geometric mean p_m = √(p₀·p_c).'},
  {title:'R134a cycle with real compression',desc:'5 K superheat, 5 K subcooling, η_is = 0.75',fluid:'R134a',unit:'bar',
   states:[['1','PT','psat(-10, 1)','-5'],['2s','PS','psat(40)','s1'],['2','PH','p2s','h1 + (h2s - h1)/0.75'],['3','PT','p2s','35'],['4','PH','p1','h3']],
   conns:[['1','2'],['2','3'],['3','4'],['4','1']],
   results:[['q0','h1 - h4','kJ/kg'],['w','h2 - h1','kJ/kg'],['COP','q0 / w',''],['eta','(h2s - h1)/(h2 - h1)','–'],['t2','t2','°C']],
   note:'State 2s is the isentropic end of compression and is kept only as a reference point. The real compression 1→2 is drawn with entropy rising along the way.'},
  {title:'Transcritical CO₂ cycle',desc:'Evaporation at −5 °C, gas cooler at 90 bar, outlet 35 °C',fluid:'R744',unit:'bar',
   states:[['1','TQ','-5','1'],['2','PS','90','s1'],['3','PT','p2','35'],['4','PH','p1','h3']],
   conns:[['1','2'],['2','3'],['3','4'],['4','1']],
   results:[['q0','h1 - h4','kJ/kg'],['w','h2 - h1','kJ/kg'],['qgc','h2 - h3','kJ/kg'],['COP','q0 / w',''],['t2','t2','°C']],
   note:'Heat is rejected above the critical point (73.8 bar), so 2→3 is gas cooling without condensation.'}
];
