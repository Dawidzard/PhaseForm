import json, math, pathlib
from copy import deepcopy
P=pathlib.Path(__file__).parent
D=json.loads((P/'properties.json').read_text())
def interp(x,xs,ys):
    if x<xs[0]-1e-8 or x>xs[-1]+1e-8: raise ValueError((x,xs[0],xs[-1]))
    for a,b,u,v in zip(xs,xs[1:],ys,ys[1:]):
        if x<=b+1e-8:return u+(v-u)*(x-a)/(b-a)
    return ys[-1]
class Fluid:
    def __init__(self,f): self.d=D[f]; self.f=f
    def row(self,t):
        ts=sorted(map(float,self.d['sat']))
        rows=[self.d['sat'][str(int(k))] for k in ts]
        r=[interp(t,ts,[a[i] for a in rows]) for i in range(12)]
        r[0]=math.exp(interp(t,ts,[math.log(a[0]) for a in rows]));return r
    def tsat(self,p):
        ts=sorted(map(float,self.d['sat']))
        return interp(math.log(p),[math.log(self.row(t)[0]) for t in ts],ts)
    def tq(self,t,x):
        r=self.row(t);return dict(p=r[0],T=t,h=r[4]+x*(r[9]-r[4]),s=r[5]+x*(r[10]-r[5]),v=(1-x)*r[2]/1000+x*(1/r[8]),x=x)
    def pq(self,p,x):return self.tq(self.tsat(p),x)|{'p':p}
    def shrow(self,p,k):
        t=self.tsat(p);ts=sorted(map(float,self.d[k]));rows=[self.d[k][str(int(t))] for t in ts]
        return [interp(t,ts,[r[i] for r in rows]) for i in range(21)]
    def pt(self,p,t):
        tm=self.tsat(p)
        if t<tm-1e-8:
            # Compressed-liquid approximation: saturated liquid at same temperature.
            return self.tq(t,0)|{'p':p,'x':None}
        d=t-tm
        return dict(p=p,T=t,h=interp(d,range(0,101,5),self.shrow(p,'h')),s=interp(d,range(0,101,5),self.shrow(p,'s')),v=interp(d,range(0,101,5),self.shrow(p,'v'))/1000,x=None)
    def ph(self,p,h):
        a,b=self.pq(p,0),self.pq(p,1)
        if a['h']<=h<=b['h']:return self.pq(p,(h-a['h'])/(b['h']-a['h']))|{'h':h}
        return self.pt(p,self.tsat(p)+interp(h,self.shrow(p,'h'),range(0,101,5)))|{'h':h}
    def ps(self,p,s):
        return self.pt(p,self.tsat(p)+interp(s,self.shrow(p,'s'),range(0,101,5)))|{'s':s}
R=Fluid('R717');F=Fluid('R134a')
cases=[]
def project(id,title,fluid,note,spec,edges,formula,states,values,primary):
    proj=dict(app='Ciklon',format=1,title=title,fluid=fluid,ref='IIR',unit='bar',workspace='cycle',note=note,states=[dict(id=i,label=str(i),pair=pair,a=str(a),b=str(b)) for i,(pair,a,b) in enumerate(spec,1)],conns=[dict(a=a,b=b,**({'accounting':True} if acc else {})) for a,b,*rest in edges for acc in [bool(rest and rest[0])]],isobars=[],results=[dict(name=n,expr=e,unit=u) for n,e,u in formula])
    assert set(values)==set(n for n,e,u in formula),(id,values,formula)
    cases.append(dict(id=id,project=proj,reference=values,states=states,primary=primary))
def parallel(id,t1,t2,Q1,Q2,tc,tcoil):
    A,C,E,G=R.tq(t1,1),R.tq(t2,1),R.tq(-10,1),R.tq(tc,0)
    B,DD,H=R.ps(E['p'],A['s']),R.ps(E['p'],C['s']),R.ps(G['p'],E['s'])
    I=R.pt(G['p'],tcoil)
    J,K,L=R.ph(A['p'],I['h']),R.ph(C['p'],I['h']),R.ph(E['p'],G['h'])
    m1=Q1/(A['h']-I['h']);m2=Q2/(C['h']-I['h'])
    mH=(m1*(B['h']-I['h'])+m2*(DD['h']-I['h']))/(E['h']-G['h'])
    w1=m1*(B['h']-A['h']);w2=m2*(DD['h']-C['h']);wh=mH*(H['h']-E['h']);w=w1+w2+wh
    qc=mH*(H['h']-G['h']);conv=1 if id=='01' else 3600; vu='m³/s' if id=='01' else 'm³/h'
    v=dict(Q1=Q1,Q2=Q2,m1=m1,m2=m2,mH=mH,mflash=mH-m1-m2,W1=w1,W2=w2,WH=wh,W=w,Qc=qc,COP=(Q1+Q2)/w,V1=conv*m1*A['v'],V2=conv*m2*C['v'],VH=conv*mH*E['v'],T_out=H['T'],balance=qc-Q1-Q2-w)
    spec=[('TQ',t1,1),('PS','p5','s1'),('TQ',t2,1),('PS','p5','s3'),('TQ',-10,1),('PS','p7','s5'),('TQ',tc,0),('PT','p7',tcoil),('PH','p1','h8'),('PH','p3','h8'),('PH','p5','h7')]
    form=[('Q1',str(Q1),'kW'),('Q2',str(Q2),'kW'),('m1','Q1/(h1-h8)','kg/s'),('m2','Q2/(h3-h8)','kg/s'),('mH','(m1*(h2-h8)+m2*(h4-h8))/(h5-h7)','kg/s'),('mflash','mH-m1-m2','kg/s'),('W1','m1*(h2-h1)','kW'),('W2','m2*(h4-h3)','kW'),('WH','mH*(h6-h5)','kW'),('W','W1+W2+WH','kW'),('Qc','mH*(h6-h7)','kW'),('COP','(Q1+Q2)/W','–'),('V1',f'{conv}*m1*v1',vu),('V2',f'{conv}*m2*v3',vu),('VH',f'{conv}*mH*v5',vu),('T_out','T6','°C'),('balance','Qc-Q1-Q2-W','kW')]
    project(id,f'Advanced {id} · Parallel evaporators / coil intercooling','R717','Ideal saturated compressor suction, isentropic compression, no pressure drops. Central flash-intercooler with high-pressure liquid coil; dashed links denote vessel accounting, not a single-stream trajectory. Local flooded recirculation is not specified; calculated flows are net refrigerant flow. State 5 = HP suction; 6 = HP discharge; 8 = liquid coil outlet.',spec,[(1,2),(3,4),(2,5,1),(4,5,1),(5,6),(6,7),(7,8),(8,9),(8,10),(9,1),(10,3),(7,11),(11,5,1)],form,[A,B,C,DD,E,H,G,I,J,K,L],v,['T_out','V1','V2','VH','COP'])
parallel('01',-40,-40,85,100,40,5)
parallel('02',-40,-30,85,100,30,2)
def three(with_ic):
    a,b=R.tq(-30,1),R.tq(40,0)
    pm=math.sqrt(a['p']*b['p']);s2=R.ps(pm,a['s']);s3=R.pt(pm,34) if with_ic else s2
    s4=R.pq(pm,1);s5=R.ps(b['p'],s4['s']);s7=R.pt(b['p'],34);s8=R.ph(pm,s7['h']);s9=R.pq(pm,0);s10=R.ph(a['p'],s9['h'])
    mH=300/(3600*s4['v']);frac=(s4['h']-s8['h'])/(s3['h']-s9['h']);mL=mH*frac
    q=mL*(a['h']-s10['h']);wl=mL*(s2['h']-a['h']);wh=mH*(s5['h']-s4['h']);qc=mH*(s5['h']-b['h']);qsub=mH*(b['h']-s7['h']);qic=mL*(s2['h']-s3['h'])
    spec=[('TQ',-30,1),('PS','sqrt(p1*p6)','s1'),('PT','p2',34) if with_ic else ('PS','p2','s1'),('PQ','p2',1),('PS','p6','s4'),('TQ',40,0),('PT','p6',34),('PH','p2','h7'),('PQ','p2',0),('PH','p1','h9')]
    form=[('mH','300/(3600*v4)','kg/s'),('a','(h4-h8)/(h3-h9)','–'),('mL','mH*a','kg/s'),('Q0','mL*(h1-h10)','kW'),('WLP','mL*(h2-h1)','kW'),('WHP','mH*(h5-h4)','kW'),('Qc','mH*(h5-h6)','kW'),('Qsub','mH*(h6-h7)','kW'),('Qic','mL*(h2-h3)','kW'),('COP','Q0/(WLP+WHP)','–'),('T_out','T5','°C'),('p_mid','p4','bar'),('balance','Qc+Qsub+Qic-Q0-WLP-WHP','kW')]
    edges=[(1,2)]+([(2,3),(3,4,1)] if with_ic else [(2,4,1)])+[(4,5),(5,6),(6,7),(7,8),(8,4,1),(8,9,1),(9,10),(10,1)]
    vals=dict(mH=mH,a=frac,mL=mL,Q0=q,WLP=wl,WHP=wh,Qc=qc,Qsub=qsub,Qic=qic,COP=q/(wl+wh),T_out=s5['T'],p_mid=pm,balance=qc+qsub+qic-q-wl-wh)
    project('03' if with_ic else '03b','Advanced 03 · '+('External intercooling' if with_ic else 'Without external intercooling'),'R717','Intermediate pressure is not specified in the problem: conditional solution assumes geometric mean of absolute evaporation and condensation pressures, identical in both variants. HP theoretical swept volume 300 m³/h; ideal compressors, saturated suction. Dashed links = vessel accounting. External liquid subcooling to 34°C retained in both variants.',spec,edges,form,[a,s2,s3,s4,s5,b,s7,s8,s9,s10],vals,['T_out','Q0','WLP','WHP','COP','p_mid'])
three(True);three(False)
def four():
    A,B,FV,I=F.tq(-20,1),F.tq(-30,1),F.tq(0,1),F.tq(30,0)
    J=F.pt(I['p'],24);K=F.ph(FV['p'],J['h']);L=F.pq(FV['p'],0)
    C=F.ph(B['p'],A['h']);m1=50/(A['h']-L['h']);m2=105/(B['h']-L['h']);mL=m1+m2
    DD=F.ph(B['p'],(m1*A['h']+m2*B['h'])/mL);E=F.ps(FV['p'],DD['s'])
    mH=mL/(1-K['x']);G=F.ph(FV['p'],(mL*E['h']+(mH-mL)*FV['h'])/mH);H=F.ps(I['p'],G['s'])
    M,N=F.ph(A['p'],L['h']),F.ph(B['p'],L['h'])
    wl=mL*(E['h']-DD['h']);wh=mH*(H['h']-G['h']);qc=mH*(H['h']-I['h']);qsub=mH*(I['h']-J['h'])
    spec=[('TQ',-20,1),('TQ',-30,1),('PH','p2','h1'),('PH','p2','(50*h3/(h1-h12)+105*h2/(h2-h12))/(50/(h1-h12)+105/(h2-h12))'),('PS','p6','s4'),('TQ',0,1),('PH','p6','(1-x11)*h5+x11*h6'),('PS','p9','s7'),('TQ',30,0),('PT','p9',24),('PH','p6','h10'),('PQ','p6',0),('PH','p1','h12'),('PH','p2','h12')]
    form=[('m1','50/(h1-h12)','kg/s'),('m2','105/(h2-h12)','kg/s'),('mL','m1+m2','kg/s'),('mH','mL/(1-x11)','kg/s'),('WLP','mL*(h5-h4)','kW'),('WHP','mH*(h8-h7)','kW'),('Qc','mH*(h8-h9)','kW'),('Qsub','mH*(h9-h10)','kW'),('COP','155/(WLP+WHP)','–'),('VLP','3600*mL*v4','m³/h'),('VHP','3600*mH*v7','m³/h'),('T_out','T5','°C'),('balance','Qc+Qsub-155-WLP-WHP','kW')]
    vals=dict(m1=m1,m2=m2,mL=mL,mH=mH,WLP=wl,WHP=wh,Qc=qc,Qsub=qsub,COP=155/(wl+wh),VLP=3600*mL*DD['v'],VHP=3600*mH*G['v'],T_out=E['T'],balance=qc+qsub-155-wl-wh)
    project('04','Advanced 04 · Two evaporating pressures / vapor regulator','R134a','Ideal compressors; two evaporators have dry saturated vapor outlets. R1 vapor throttles isenthalpically to R2 pressure and mixes before LP compressor. Separator and HP mixing links dashed, not single-stream trajectories. External subcooler to 24°C. The LP suction is mixed superheated vapor, not saturated.',spec,[(1,3),(3,4,1),(2,4,1),(4,5),(5,7,1),(6,7,1),(7,8),(8,9),(9,10),(10,11),(11,6,1),(11,12,1),(12,13),(12,14),(13,1),(14,2)],form,[A,B,C,DD,E,FV,G,H,I,J,K,L,M,N],vals,['T_out','VLP','VHP','COP'])
four()
parallel('05',-40,-20,75,120,40,12)
for c in cases:
    assert abs(c['reference']['balance'])<1e-8
    print(c['id'],{k:round(c['reference'][k],5) for k in c['primary']},'balance',c['reference']['balance'])
print('COP delta',cases[2]['reference']['COP']-cases[3]['reference']['COP'])
(P/'cases.json').write_text(json.dumps(cases,ensure_ascii=False,indent=2))
