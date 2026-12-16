'use strict';

// PDF: both diagrams, as they are zoomed now, on one A4 page
async function svgImage(kind){
  const svg=document.createElementNS(NS,'svg');svg.setAttribute('xmlns',NS);svg.setAttribute('font-family','Inter, Arial, Helvetica, sans-serif');
  drawChart(svg,kind,{print:true,W:820,H:500});
  const src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
  const img=new Image();await new Promise((ok,no)=>{img.onload=ok;img.onerror=()=>no(new Error('a diagram could not be rasterized'));img.src=src});return img;
}
function buildPdf(jpeg,iw,ih,pw,ph,title){
  const enc=new TextEncoder(),parts=[],offs=[];let len=0;
  const add=b=>{const u=typeof b==='string'?enc.encode(b):b;parts.push(u);len+=u.length};
  const obj=(n,body)=>{offs[n]=len;add(`${n} 0 obj\n${body}\nendobj\n`)};
  const pdfStr=s=>'('+s.replace(/[^\x20-\x7e]/g,'').replace(/[\\()]/g,'\\$&')+')';
  add('%PDF-1.4\n');
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  offs[4]=len;add(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);add(jpeg);add('\nendstream\nendobj\n');
  const content=`q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
  obj(5,`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  obj(6,`<< /Title ${pdfStr(title)} /Producer (Phaseform) >>`);
  const xref=len;let x='xref\n0 7\n0000000000 65535 f \n';for(let n=1;n<=6;n++)x+=String(offs[n]).padStart(10,'0')+' 00000 n \n';
  add(x+`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts,{type:'application/pdf'});
}
$('pdfBtn').addEventListener('click',async()=>{
  const win=window.open('','_blank');
  try{win&&win.document.write('<p style="font:16px sans-serif;padding:24px;color:#596080">Preparing PDF…</p>')}catch(_){}
  const btn=$('pdfBtn');btn.disabled=true;
  try{
    const PW=595.28,PH=841.89,M=36,k=4,cv=document.createElement('canvas');cv.width=Math.round(PW*k);cv.height=Math.round(PH*k);
    const c=cv.getContext('2d');c.scale(k,k);c.fillStyle='#fff';c.fillRect(0,0,PW,PH);
    c.fillStyle='#1240e0';c.fillRect(0,0,PW,6);
    c.fillStyle='#0b0d14';c.font='600 15px "Space Grotesk", Inter, Arial, sans-serif';c.fillText(S.title||'Refrigeration cycle',M,M+8);
    c.fillStyle='#596080';c.font='9px Inter, Arial, sans-serif';
    c.fillText(`${fluidInfo(S.fluid)[1]} · reference state ${REFS[S.ref].label} · ${new Date().toLocaleDateString('en-GB')} · Phaseform`,M,M+22);
    let y=M+40;const cw=PW-2*M,chh=cw*500/820;
    for(const [kind,t] of [['ph','log p–h diagram'],['ts','T–s diagram']]){
      c.fillStyle='#0b0d14';c.font='600 11.5px "Space Grotesk", Inter, Arial, sans-serif';c.fillText(t,M,y);
      c.drawImage(await svgImage(kind),M,y+6,cw,chh);y+=chh+30;
    }
    let lx=M;c.font='8px Inter, Arial, sans-serif';c.textBaseline='middle';
    [['#1240e0','Saturated liquid (x = 0)'],['#e0243b','Saturated vapor (x = 1)'],['#0b0d14','Processes'],['#c9cee4','Isolines'],['#0f9d76','Pressure lines']].forEach(([col,t])=>{
      c.strokeStyle=col;c.lineWidth=1.8;c.beginPath();c.moveTo(lx,y-14);c.lineTo(lx+14,y-14);c.stroke();c.fillStyle='#596080';c.fillText(t,lx+18,y-14);lx+=30+c.measureText(t).width;
    });
    const jpg=await new Promise(r=>cv.toBlob(r,'image/jpeg',.93));if(!jpg)throw new Error('the page image could not be created');
    const pdf=buildPdf(new Uint8Array(await jpg.arrayBuffer()),cv.width,cv.height,PW,PH,S.title||'Phaseform diagrams'),u=URL.createObjectURL(pdf);
    if(win&&!win.closed){win.location.href=u;toast('PDF opened in a new tab')}else{download(pdf,slug()+'.pdf');toast('PDF downloaded')}
    setTimeout(()=>URL.revokeObjectURL(u),600000);
  }catch(err){try{win&&win.close()}catch(_){}toast('PDF failed: '+errText(err),'err')}
  finally{btn.disabled=false}
});
