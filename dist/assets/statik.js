/* Statik-Seite: Trägerlabor, Schneelast nach DIN EN 1991-1-3/NA, 3D-Aussteifung und 3D-Schneesack.
   Lernwerkzeuge nach DIN EN 1995-1-1 mit deutschem NA (γM = 1,3). Kein Standsicherheitsnachweis. */
(function(){
'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const de=(x,d=1)=>Number(x).toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});
const reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Werkstoffe (DIN EN 338:2016, DIN EN 14080) ---------- */
const HOLZ={
  C24:{label:'C24 (KVH, Bauholz S10)',fm:24,E:11000,fv:2.0,gl:false},
  C30:{label:'C30 (S13)',fm:30,E:12000,fv:2.0,gl:false},
  GL24h:{label:'GL24h (Brettschichtholz)',fm:24,E:11500,fv:2.5,gl:true},
  GL28h:{label:'GL28h (Brettschichtholz)',fm:28,E:12600,fv:2.5,gl:true}
};
const KMOD={kurz:{1:.9,2:.9,3:.7},mittel:{1:.8,2:.8,3:.65}}, PSI2={kurz:0,mittel:.3}, KDEF={1:.6,2:.8,3:2.0}, GM=1.3;
/* Systeme: Momenten-, Querkraft- und Durchbiegungsbeiwerte für Gleichlast */
const SYS={
  einfeld:{label:'Einfeldträger',cM:1/8,cV:.5,cW:5/384,lim:[300,200],felder:1},
  zweifeld:{label:'Zweifeldträger',cM:1/8,cV:.625,cW:1/185,lim:[300,200],felder:2},
  krag:{label:'Kragarm',cM:1/2,cV:1,cW:1/8,lim:[150,100],felder:1}
};
const PRESETS={
  sparren:{sys:'einfeld',l:3.5,b:60,h:160,holz:'C24',nkl:2,g:.20,s:.57,art:'kurz',txt:'Sparren einer Terrassenüberdachung, 80 cm Abstand, Schneelastzone 2 auf 300 m'},
  pfette:{sys:'zweifeld',l:2.5,b:120,h:200,holz:'C24',nkl:2,g:.45,s:1.07,art:'kurz',txt:'Pfette eines Carports 3 × 5 m auf drei Pfosten, halbe Dachtiefe als Einzugsbreite'},
  krag:{sys:'krag',l:1.0,b:60,h:160,holz:'C24',nkl:2,g:.20,s:.57,art:'kurz',txt:'Sparren, der 1 m als Vordach übersteht'},
  lager:{sys:'einfeld',l:.6,b:70,h:45,holz:'C24',nkl:3,g:.05,s:2.0,art:'mittel',txt:'Terrassen-Lagerholz 45 × 70 flach verlegt, Auflager alle 60 cm, 4 kN/m² Nutzlast, Balken alle 50 cm'}
};

function traeger(root){
  const s={...PRESETS.sparren};
  root.innerHTML=`<div class="tool st-tool">
    <section aria-label="Eingaben">
      <h3 class="st-h">System und Querschnitt</h3>
      <div class="st-presets" role="group" aria-label="Beispiele">
        <button type="button" data-p="sparren">Sparren</button><button type="button" data-p="pfette">Carport-Pfette</button><button type="button" data-p="krag">Vordach</button><button type="button" data-p="lager">Lagerholz flach</button>
      </div>
      <p class="st-ptxt"></p>
      <div class="fields">
        <div class="field wide"><label for="st-sys">Statisches System</label><div class="inputbox"><select id="st-sys">${Object.entries(SYS).map(([k,v])=>`<option value="${k}">${v.label}</option>`).join('')}</select></div></div>
        <div class="field"><label for="st-l">Spannweite <span class="st-lhint"></span></label><div class="inputbox"><input id="st-l" type="number" inputmode="decimal" min=".2" max="8" step=".05"><span class="unit">m</span></div></div>
        <div class="field"><label for="st-holz">Holz</label><div class="inputbox"><select id="st-holz">${Object.entries(HOLZ).map(([k,v])=>`<option value="${k}">${v.label}</option>`).join('')}</select></div></div>
        <div class="field"><label for="st-b">Breite b</label><div class="inputbox"><input id="st-b" type="number" inputmode="numeric" min="18" max="300" step="1"><span class="unit">mm</span></div></div>
        <div class="field"><label for="st-h">Höhe h</label><div class="inputbox"><input id="st-h" type="number" inputmode="numeric" min="18" max="400" step="1"><span class="unit">mm</span></div></div>
        <div class="field wide"><button type="button" class="st-flip">Querschnitt drehen: hochkant ↔ flach</button></div>
        <div class="field"><label for="st-g">Eigengewicht g<sub>k</sub></label><div class="inputbox"><input id="st-g" type="number" inputmode="decimal" min="0" max="10" step=".01"><span class="unit">kN/m</span></div></div>
        <div class="field"><label for="st-s">Schnee/Nutzlast q<sub>k</sub></label><div class="inputbox"><input id="st-s" type="number" inputmode="decimal" min="0" max="20" step=".01"><span class="unit">kN/m</span></div></div>
        <div class="field"><label for="st-art">Art der veränderlichen Last</label><div class="inputbox"><select id="st-art"><option value="kurz">Schnee (kurz)</option><option value="mittel">Nutzlast (mittel)</option></select></div></div>
        <div class="field"><label for="st-nkl">Nutzungsklasse</label><div class="inputbox"><select id="st-nkl"><option value="1">1: innen, beheizt</option><option value="2">2: überdacht, offen</option><option value="3">3: frei bewittert</option></select></div></div>
      </div>
      <p class="st-fine">Lasten pro laufendem Meter Balken: Flächenlast mal Balkenabstand. Schnee zählt als kurze Last, Nutzlast auf Terrassen und Balkonen als mittellange.</p>
    </section>
    <section aria-label="Ergebnis" aria-live="polite">
      <h3 class="st-h">Was im Balken passiert</h3>
      <div class="st-svg"></div>
      <div class="st-res"></div>
    </section></div>`;
  const el=id=>$('#st-'+id,root);
  const fill=()=>{['l','b','h','g','s'].forEach(k=>el(k).value=s[k]); el('sys').value=s.sys; el('holz').value=s.holz; el('nkl').value=s.nkl; el('art').value=s.art;
    $$('.st-presets button',root).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.p===s.preset)));
    $('.st-ptxt',root).textContent=s.preset?PRESETS[s.preset].txt:'Eigene Eingabe';};
  s.preset='sparren';
  $$('.st-presets button',root).forEach(b=>b.addEventListener('click',()=>{Object.assign(s,PRESETS[b.dataset.p]); s.preset=b.dataset.p; fill(); calc();}));
  ['l','b','h','g','s'].forEach(k=>el(k).addEventListener('input',()=>{const v=parseFloat(el(k).value); if(v>0||(v===0&&(k==='g'||k==='s'))){s[k]=v; s.preset=null; $('.st-ptxt',root).textContent='Eigene Eingabe'; $$('.st-presets button',root).forEach(b=>b.setAttribute('aria-pressed','false')); calc();}}));
  ['sys','holz','nkl','art'].forEach(k=>el(k).addEventListener('change',()=>{s[k]=k==='nkl'?+el(k).value:el(k).value; calc();}));
  $('.st-flip',root).addEventListener('click',()=>{[s.b,s.h]=[s.h,s.b]; el('b').value=s.b; el('h').value=s.h; calc();});
  fill(); calc();

  function calc(){
    const sy=SYS[s.sys], H=HOLZ[s.holz], l=s.l*1000, b=s.b, h=s.h;
    $('.st-lhint',root).textContent=sy.felder===2?'je Feld':(s.sys==='krag'?'Kraglänge':'');
    const W=b*h*h/6, I=b*h**3/12, qd=1.35*s.g+1.5*s.s; /* kN/m = N/mm */
    const Md=sy.cM*qd*l*l, Vd=sy.cV*qd*l;           /* Nmm, N */
    const kh=H.gl?Math.min(Math.pow(600/h,.1),1.1):Math.min(Math.pow(150/h,.2),1.3);
    const kmod=KMOD[s.art][s.nkl], fmd=kmod*Math.max(1,kh)*H.fm/GM, sig=Md/W, eta=sig/fmd;
    const fvd=kmod*H.fv/GM, tau=1.5*Vd/(b*h), etaV=tau/fvd;
    const wg=sy.cW*s.g*l**4/(H.E*I), ws=sy.cW*s.s*l**4/(H.E*I), winst=wg+ws, wfin=wg*(1+KDEF[s.nkl])+ws*(1+PSI2[s.art]*KDEF[s.nkl]); /* ψ2: Schnee 0, Nutzlast Balkon 0,3 */
    const ref=s.sys==='krag'?l:l, lim1=ref/sy.lim[0], lim2=ref/sy.lim[1];
    const ok=x=>x<=1;
    const bar=(x,t)=>`<div class="st-bar ${x>1?'warn':x>.85?'tight':'ok'}"><span style="width:${Math.min(100,x*100).toFixed(1)}%"></span></div><p class="st-bt">${t}</p>`;
    const flach=b>h;
    $('.st-res',root).innerHTML=`
      <div class="st-kpi">
        <div><span>Biegung</span><strong>${Math.round(eta*100)} %</strong></div>
        <div><span>Schub am Auflager</span><strong>${Math.round(etaV*100)} %</strong></div>
        <div><span>Durchbiegung</span><strong>${Math.round(Math.max(winst/lim1,wfin/lim2)*100)} %</strong></div>
      </div>
      <h4>Biegung</h4>${bar(eta,`M<sub>d</sub> = ${sy.cM===1/8?'q·l²/8':sy.cM===.5?'q·l²/2':''} = ${de(Md/1e6,2)} kNm · σ = M/W = ${de(sig,1)} N/mm² · aufnehmbar f<sub>m,d</sub> = k<sub>mod</sub>·k<sub>h</sub>·f<sub>m,k</sub>/γ<sub>M</sub> = ${de(kmod,2)}·${de(Math.max(1,kh),2)}·${H.fm}/1,3 = ${de(fmd,1)} N/mm²`)}
      <h4>Schub</h4>${bar(etaV,`V<sub>d</sub> = ${de(Vd/1000,2)} kN · τ = 1,5·V/(b·h) = ${de(tau,2)} N/mm² · aufnehmbar ${de(fvd,2)} N/mm² (k<sub>cr</sub> nach deutschem NA eingerechnet)`)}
      <h4>Durchbiegung</h4>${bar(winst/lim1,`sofort w<sub>inst</sub> = ${de(winst,1)} mm · Grenze l/${sy.lim[0]} = ${de(lim1,1)} mm`)}${bar(wfin/lim2,`mit Kriechen w<sub>fin</sub> = ${de(wfin,1)} mm (k<sub>def</sub> = ${de(KDEF[s.nkl],1)}) · Grenze l/${sy.lim[1]} = ${de(lim2,1)} mm`)}
      <p class="st-verdict ${ok(eta)&&ok(etaV)&&winst<=lim1&&wfin<=lim2?'ok':'warn'}">${verdict()}</p>`;
    function verdict(){
      const v=[];
      if(eta>1) v.push('Die Biegespannung ist zu hoch.');
      if(etaV>1) v.push('Der Schub am Auflager ist zu hoch.');
      if(winst>lim1||wfin>lim2) v.push('Der Balken biegt sich stärker durch als empfohlen.');
      if(flach) v.push(`Flach verlegt: Hochkant wäre der Balken ${de((h>b?1:(b/h)),1)}-mal tragfähiger und ${de((b/h)**2,1)}-mal steifer.`);
      if(s.sys==='zweifeld') v.push('Achtung: Die Mittelstütze trägt 25 % mehr als bei zwei Einfeldträgern.');
      if(s.sys==='krag') v.push('Das Einspannmoment muss über eine Rückverankerung oder einen Gegenarm von mindestens der 2- bis 3-fachen Kraglänge abgetragen werden.');
      if(!v.length) v.push('Dieser Querschnitt hat für diese Lasten Reserven. Maßgebend werden nun Auflager, Verbindungen und Aussteifung.');
      return v.join(' ');
    }
    draw(sy,l,qd,Md,winst);
  }

  function draw(sy,l,qd,Md,w){
    const Wd=720,x0=50,x1=670, yb=128, n=sy.felder, L=x1-x0, isK=s.sys==='krag';
    const xs=t=>x0+t*L; /* t: 0..1 über Gesamtlänge */
    /* Momentenverlauf und Biegelinie normiert */
    const pts=120, Mx=[], Wx=[];
    for(let i=0;i<=pts;i++){const t=i/pts; let m,wv;
      if(isK){const x=t; m=-((1-x)**2)/2; wv=x*x*(6-4*x+x*x)/24;}
      else if(n===1){const x=t; m=x*(1-x)/2; wv=x*(1-2*x*x+x**3)/24;}
      else {const x=t<.5?t*2:(1-t)*2; m=.375*x-x*x/2; wv=x*(1-3*x*x+2*x**3)/48;}
      Mx.push(m); Wx.push(wv);}
    const mMax=Math.max(...Mx.map(Math.abs)), wMax=Math.max(...Wx);
    const mScale=58/mMax, wScale=38/wMax, ex=w>0?38/w:0;
    const beam=`<rect x="${x0}" y="${yb-7}" width="${L}" height="14" rx="2" class="st-beam"/>`;
    const defl=`<path class="st-defl" d="M${Wx.map((v,i)=>`${xs(i/pts).toFixed(1)},${(yb+v*wScale).toFixed(1)}`).join(' L')}"/>`;
    let sup='';
    const tri=x=>`<path class="st-sup" d="M${x},${yb+8} l-10,16 h20z"/><line class="st-gnd" x1="${x-16}" y1="${yb+27}" x2="${x+16}" y2="${yb+27}"/>`;
    if(isK) sup=`<rect x="${x0-22}" y="${yb-40}" width="16" height="80" class="st-wall"/><path class="st-hatch" d="${Array.from({length:9},(_,i)=>`M${x0-22},${yb-36+i*9} l-8,8`).join(' ')}"/>`;
    else if(n===1) sup=tri(x0)+tri(x1);
    else sup=tri(x0)+tri((x0+x1)/2)+tri(x1);
    const arrows=Array.from({length:13},(_,i)=>{const x=x0+i*L/12; return `<line class="st-q" x1="${x}" y1="${yb-44}" x2="${x}" y2="${yb-12}"/><path class="st-qh" d="M${x},${yb-9} l-4,-8 h8z"/>`;}).join('')+`<line class="st-q" x1="${x0}" y1="${yb-44}" x2="${x1}" y2="${yb-44}"/>`;
    const ym=262;
    const mPath=`M${x0},${ym} `+Mx.map((m,i)=>`L${xs(i/pts).toFixed(1)},${(ym+m*mScale).toFixed(1)}`).join(' ')+` L${x1},${ym} Z`;
    const iMax=Mx.reduce((a,m,i)=>Math.abs(m)>Math.abs(Mx[a])?i:a,0);
    const lbl=(x,y,t,c='')=>`<text x="${x}" y="${y}" class="st-t ${c}" text-anchor="middle">${t}</text>`;
    const mLbl=lbl(xs(iMax/pts),ym+Mx[iMax]*mScale+(Mx[iMax]>0?16:-8),`${de(Md/1e6,2)} kNm`,'st-tm');
    let extra='';
    if(n===2){const iF=Math.round(pts*.2109); extra=lbl(xs(iF/pts),ym+Mx[iF]*mScale+16,`Feld ${de(Md/1e6*.07/.125,2)} kNm`,'st-tm');}
    const span=n===2?`${lbl((x0+(x0+x1)/2)/2,yb+50,`l = ${de(s.l,2)} m`)}${lbl(((x0+x1)/2+x1)/2,yb+50,`l = ${de(s.l,2)} m`)}`:lbl((x0+x1)/2,yb+50,`l = ${de(s.l,2)} m`);
    $('.st-svg',root).innerHTML=`<svg viewBox="0 0 ${Wd} 340" role="img" aria-label="${sy.label} mit Gleichlast, Biegelinie und Momentenverlauf">
      ${lbl((x0+x1)/2,yb-52,`q<tspan baseline-shift="sub" font-size="70%">d</tspan> = ${de(qd,2)} kN/m`,'st-tq')}
      ${arrows}${beam}${sup}${defl}${span}
      <text x="${x1}" y="${yb+(isK?Wx[pts]*wScale+20:76)}" class="st-t st-td" text-anchor="end">Biegelinie ${ex>1?Math.round(ex)+'-fach überhöht':''}</text>
      <line x1="${x0}" y1="${ym}" x2="${x1}" y2="${ym}" class="st-axis"/>
      <path d="${mPath}" class="st-m"/>${mLbl}${extra}
      ${lbl(x0-28,ym+4,'M','st-tb')}
      ${crossSection(40,40)}
    </svg>`;
  }
  function crossSection(cx,cy){
    const k=Math.min(56/Math.max(s.b,s.h),.3), bw=s.b*k, hh=s.h*k;
    return `<g transform="translate(${cx},${cy})"><rect x="0" y="${-hh/2}" width="${bw}" height="${hh}" class="st-cs"/>
      <text x="${bw+8}" y="5" class="st-t st-ts">${s.b} × ${s.h} mm</text></g>`;
  }
}

/* ---------- Schneelast DE (DIN EN 1991-1-3/NA) ---------- */
function schnee(root){
  const Z={'1':[.19,.91,.65,1],'1a':[.19,.91,.81,1.25],'2':[.25,1.91,.85,1],'2a':[.25,1.91,1.06,1.25],'3':[.31,2.91,1.10,1]};
  root.innerHTML=`<div class="st-snow">
    <div class="fields">
      <div class="field"><label for="sn-z">Schneelastzone</label><div class="inputbox"><select id="sn-z">${Object.keys(Z).map(k=>`<option value="${k}"${k==='2'?' selected':''}>Zone ${k}</option>`).join('')}</select></div></div>
      <div class="field"><label for="sn-a">Geländehöhe</label><div class="inputbox"><input id="sn-a" type="number" inputmode="numeric" min="0" max="1500" step="10" value="300"><span class="unit">m ü. NN</span></div></div>
      <div class="field wide"><label for="sn-f">Dachfläche</label><div class="inputbox"><input id="sn-f" type="number" inputmode="decimal" min="1" max="200" step="1" value="15"><span class="unit">m²</span></div></div>
    </div>
    <div class="st-snowres" aria-live="polite"></div></div>`;
  const f=()=>{
    const z=Z[$('#sn-z',root).value], A=Math.min(1500,Math.max(0,+$('#sn-a',root).value||0)), F=+$('#sn-f',root).value||0;
    const formel=z[3]*(z[0]+z[1]*((A+140)/760)**2), sk=Math.max(z[2],formel), sd=.8*sk;
    $('.st-snowres',root).innerHTML=`<dl class="st-snowdl">
      <div><dt>am Boden s<sub>k</sub></dt><dd>${de(sk,2)} kN/m²</dd></div>
      <div><dt>auf dem Dach (μ₁ = 0,8)</dt><dd>${de(sd,2)} kN/m²</dd></div>
      <div><dt>entspricht</dt><dd>${Math.round(sd*1000/9.81)} kg/m²</dd></div>
      <div><dt>auf ${de(F,0)} m² Dach</dt><dd>${de(sd*F*1000/9.81/1000,2)} t</dd></div></dl>
      <p class="st-fine">${formel<z[2]?`Unter ${'rund '+Math.round(760*Math.sqrt((z[2]/z[3]-z[0])/z[1])-140)} m gilt der Mindestwert der Zone.`:'Hier ist die Höhenformel maßgebend, nicht der Mindestwert.'} Dachneigung bis 30°, ohne Schneesack. An einer höheren Hauswand kann die Last lokal ein Mehrfaches betragen.</p>`;
  };
  $$('select,input',root).forEach(e=>e.addEventListener('input',f)); f();
}

/* ---------- 3D-Modelle ---------- */
const deg=Math.PI/180;
const rot=([x,z],[px,pz],a)=>{const c=Math.cos(a),s=Math.sin(a),dx=x-px,dz=z-pz;return [px+dx*c-dz*s,pz+dx*s+dz*c];};
const rectXZ=(x0,z0,x1,z1)=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
const bar2=(a,b,w)=>{const dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz),nx=-dz/L*w/2,nz=dx/L*w/2;return [[a[0]+nx,a[1]+nz],[b[0]+nx,b[1]+nz],[b[0]-nx,b[1]-nz],[a[0]-nx,a[1]-nz]];};
const pr=(n,c,pts,at,t,o={})=>({n,c,prism:{plane:'xz',pts,at,t},...o});
const bx=(n,c,b,o={})=>({n,c,box:b,...o});

/* Carport 5 × 3 m, Wind in Längsrichtung (x). mode: 0 ohne, 1 Kopfbänder, 2 Windrispen. k: 0..1 Windstärke */
function carport(mode,k){
  const H=2.3, Lx=5, By=3, px=[.06,2.5,4.94], yy=[.12,By-.24], P=[];
  const phi=mode===0?-k*24*deg:-k*.9*deg; /* Verdrehung der Pfosten um den Fußpunkt (überhöht) */
  const top=x=>rot([x,H],[x,0],phi);
  const dx=H*Math.sin(-phi), dz=H*(Math.cos(phi)-1);
  P.push(bx('Boden','paving',[-1.2,-1,-.06,6.6,4.2,0],{env:1}));
  px.forEach(x=>yy.forEach(y=>{
    P.push(pr('Pfosten 12 × 12','post',[rot([x-.06,0],[x,0],phi),rot([x+.06,0],[x,0],phi),rot([x+.06,H],[x,0],phi),rot([x-.06,H],[x,0],phi)],y,.12));
    P.push(bx('Pfostenträger','metal',[x-.07,y-.01,-.02,x+.07,y+.13,.02]));
  }));
  yy.forEach(y=>P.push(bx('Pfette 12 × 20','purlin',[-.35+dx,y,H+dz,Lx+.35+dx,y+.12,H+.2+dz])));
  for(let i=0;i<8;i++){const x=-.3+i*(Lx+.6-.08)/7; P.push(bx('Sparren 8 × 16','rafter',[x+dx,-.4,H+.2+dz,x+.08+dx,By+.4,H+.36+dz]));}
  if(mode===1) px.forEach((x,i)=>yy.forEach(y=>{
    [-1,1].forEach(sg=>{ if((i===0&&sg<0)||(i===2&&sg>0)) return;
      const a=rot([x+sg*.06,H-.7],[x,0],phi), b=[x+sg*.76+dx,H+dz];
      P.push(pr('Kopfband 10 × 10','brace',bar2(a,b,.1),y+.01,.1));});
  }));
  if(mode===2) yy.forEach(y=>[[0,1],[1,2]].forEach(([a,b])=>{
    const p1=[px[a],0.08], p2=rot([px[b],H-.05],[px[b],0],phi), p3=[px[b],0.08], p4=rot([px[a],H-.05],[px[a],0],phi);
    const yo=y<1?y-.004:y+.124;
    P.push(pr('Windrispenband','metal',bar2(p1,p2,.05),yo,.004));
    P.push(pr('Windrispenband','metal',bar2(p3,p4,.05),yo,.004));
  }));
  /* Windpfeile vor der Giebelseite */
  if(k>.02) [.5,1.3,2.1].forEach(z=>[.6,1.5,2.4].forEach(y=>{
    const L=.35+k*.8, x1=-.45, x0=x1-L;
    P.push(pr('Wind','force',[[x0,z-.03],[x1-.16,z-.03],[x1-.16,z-.09],[x1,z],[x1-.16,z+.09],[x1-.16,z+.03],[x0,z+.03]],y,.06));
  }));
  return {parts:P,person:[6.1,1.5],bounds:[-1.7,-.5,0,6.1,3.5,2.8]};
}

/* Terrassenüberdachung am Haus mit Regelschnee oder Schneesack */
function schneesack(drift){
  const P=[], W=4, D=3.5, zH=2.9, zL=2.5, zr=y=>zH-(zH-zL)*y/D;
  P.push(bx('Boden','paving',[-1,-.3,-.06,W+1,D+1.2,0],{env:1}));
  P.push(bx('Hauswand','house',[-1,-.4,0,W+1,0,5.6],{env:1}));
  P.push({n:'Hausdach',c:'tile',prism:{plane:'yz',pts:[[.55,5.35],[.55,5.5],[-3,7.3],[-3,7.15]],at:-1.3,t:W+2.6},env:1});
  /* Dachfläche des Hauses (vereinfacht als Traufe, die nach vorne steht) */
  [0,W/2,W].forEach(x=>{P.push(bx('Pfosten 12 × 12','post',[x-.06,D-.12,0,x+.06,D,zL-.2]));});
  P.push(bx('Pfette 12 × 20','purlin',[-.25,D-.14,zL-.2,W+.25,D-.02,zL]));
  P.push(bx('Wandlatte','purlin',[-.25,0,zH-.2,W+.25,.08,zH]));
  for(let i=0;i<6;i++){const x=-.2+i*(W+.4-.06)/5; P.push({n:'Sparren 6 × 16',c:'rafter',prism:{plane:'yz',pts:[[0,zH],[D+.3,zr(D+.3)],[D+.3,zr(D+.3)-.16],[0,zH-.16]],at:x,t:.06}});}
  P.push({n:'Eindeckung',c:'glass',prism:{plane:'yz',pts:[[0,zH+.02],[D+.3,zr(D+.3)+.02],[D+.3,zr(D+.3)+.03],[0,zH+.03]],at:-.2,t:W+.4},hull:1});
  /* Schnee: Regel 0,3 m Schicht, Schneesack Keil an der Wand */
  const t0=.22, n=24, top=[], bot=[];
  for(let i=0;i<=n;i++){const y=i/n*(D+.3); const extra=drift?Math.pow(Math.max(0,1-y/2.4),1.3)*.75:0; bot.push([y,zr(y)+.03]); top.push([y,zr(y)+.03+t0+extra]);}
  P.push({n:drift?'Schnee mit Schneesack':'Schnee, gleichmäßig',c:'snow',prism:{plane:'yz',pts:[...bot,...top.reverse()],at:-.2,t:W+.4}});
  return {parts:P,person:[W+.9,2.4],bounds:[-1,-.4,0,W+1,D+.6,5.6]};
}

function viewer(root,{label,controls,model}){
  root.innerHTML=`<div class="v3d st-3d"><div class="st-3dctl">${controls}</div>
    <div class="v3d-host"><div class="v3d-stage"><p class="v3d-msg">3D-Ansicht wird geladen …</p></div></div><p class="st-3dnote" aria-live="polite"></p></div>`;
  let v3=null;
  const api={set:md=>{api.md=md; if(v3) v3.update(md);}, md:null};
  const fail=t=>{const m=$('.v3d-msg',root); if(m) m.textContent=t;};
  const load=()=>{let imp; try{imp=new Function('u','return import(u)');}catch(e){fail('Dein Browser kann die 3D-Ansicht nicht darstellen.');return;}
    imp(window.ANSICHT3D||'/assets/ansicht3d.js').then(m=>{v3=m.create($('.v3d-host',root),{label}); if(api.md) v3.update(api.md);})
      .catch(()=>fail('Die 3D-Ansicht konnte nicht geladen werden.'));};
  if('IntersectionObserver' in window){const io=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting)){io.disconnect();load();}},{rootMargin:'300px'}); io.observe(root);} else load();
  return api;
}

function aussteifung(root){
  const st={mode:0,k:.6};
  const TXT=[
    'Ohne Aussteifung: Pfosten auf Pfostenträgern sind Gelenke. Das Rechteck aus Pfosten und Pfette ist ein Mechanismus und hat keinen Widerstand gegen die Windkraft. Es kippt wie ein Parallelogramm.',
    'Mit Kopfbändern: Jedes Kopfband bildet mit Pfosten und Pfette ein kleines Dreieck. Dreiecke können sich nicht verformen, ohne dass ein Stab länger oder kürzer wird. Die Verformung bleibt klein (hier stark überhöht). Die Anschlüsse der Kopfbänder müssen die Kräfte übertragen.',
    'Mit Windrispenbändern: Diagonale Stahlbänder bilden ebenfalls Dreiecke. Ein Band wirkt nur auf Zug, deshalb immer zwei gekreuzt. Die Bänder brauchen eine feste Verbindung an jedem Ende, sonst wirken sie nicht.'];
  const v=viewer(root,{label:'Carport-Aussteifung',controls:`
    <div class="gp-seg" role="group" aria-label="Aussteifung">${['Ohne','Kopfbänder','Windrispen'].map((t,i)=>`<button type="button" data-m="${i}">${t}</button>`).join('')}</div>
    <label class="mb-range">Windkraft <input type="range" min="0" max="100" value="60" aria-label="Windkraft"></label>
    <button type="button" class="btn st-play">Wind abspielen</button>`});
  const upd=()=>{$$('[data-m]',root).forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.m===st.mode))); $('.st-3dnote',root).textContent=TXT[st.mode]; v.set(carport(st.mode,st.k)); $('input[type=range]',root).value=Math.round(st.k*100);};
  $$('[data-m]',root).forEach(b=>b.addEventListener('click',()=>{st.mode=+b.dataset.m; upd();}));
  $('input[type=range]',root).addEventListener('input',e=>{st.k=e.target.value/100; upd();});
  let an=0; $('.st-play',root).addEventListener('click',()=>{cancelAnimationFrame(an); const t0=performance.now(), dur=reduce?1:2600;
    const step=now=>{const f=Math.min(1,(now-t0)/dur); st.k=Math.sin(f*Math.PI); upd(); if(f<1) an=requestAnimationFrame(step);}; an=requestAnimationFrame(step);});
  upd();
}
function sack(root){
  let d=1;
  const v=viewer(root,{label:'Schneesack an der Hauswand',controls:`<div class="gp-seg" role="group" aria-label="Schneelast">${['Regelschnee','Mit Schneesack'].map((t,i)=>`<button type="button" data-d="${i}">${t}</button>`).join('')}</div>`});
  const TXT=['Regelschnee: gleichmäßige Schicht. Auf dem Dach wirken bis 30° Neigung 80 % der Bodenschneelast.','Schneesack: Im Windschatten der höheren Hauswand lagert sich Schnee ab, dazu rutscht Schnee vom Hausdach. Direkt an der Wand kann die Last ein Mehrfaches der Regelschneelast erreichen. Hier versagen Terrassenüberdachungen zuerst.'];
  const upd=()=>{$$('[data-d]',root).forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.d===d))); $('.st-3dnote',root).textContent=TXT[d]; v.set(schneesack(!!d));};
  $$('[data-d]',root).forEach(b=>b.addEventListener('click',()=>{d=+b.dataset.d; upd();}));
  upd();
}

const MOUNT={traeger,schnee,aussteifung,schneesack:sack};
$$('[data-statik]').forEach(r=>{const f=MOUNT[r.dataset.statik]; if(f) f(r);});
})();
