/* Holzbaurechner – Klappmöbel-Rechner (Wandklapptisch, Schrankbett, Klappbank).
   Rechnet millimetergenau: Zuschnittliste, Plattenzuschnitt, Beschläge, Montage- und Bohrmaße,
   Prüfungen der Klappgeometrie, Zeichnungen mit Maßketten und eine 3D-Ansicht, die auf- und zuklappt.
   Hängt sich an [data-moebel="wandklapptisch|schrankbett|klappbank"]. Alle Maße intern in mm. */
(function(){
'use strict';
const PREISE=((typeof window!=='undefined'&&window.HOLZPREISE)||{}).hoelzer||{};
const DEG=Math.PI/180;
const n0=x=>Math.round(x).toLocaleString('de-DE');
const n1=x=>(Math.round(x*10)/10).toLocaleString('de-DE');
const cmS=x=>n1(x/10)+' cm';
const eur=x=>(Math.round(x/5)*5).toLocaleString('de-DE')+' €';
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

/* Plattenwerkstoffe: Preise pro m² aus Baumarkt-Angeboten, Dezember 2026 (ganze Platte, ohne Zuschnitt) */
const MAT={
  mpx18:{label:'Multiplex Birke 18 mm',t:18,preis:45,sheet:[2500,1220],dreh:true},
  mpx21:{label:'Multiplex Birke 21 mm',t:21,preis:48,sheet:[2500,1220],dreh:true},
  tp18:{label:'Tischlerplatte 18 mm',t:18,preis:35,sheet:[2500,1250],dreh:true},
  lh18:{label:'Leimholz Buche 18 mm',t:18,preis:40,sheet:[2000,600],dreh:false},
  lh27:{label:'Leimholz Buche 27 mm',t:27,preis:56,sheet:[2500,1210],dreh:false},
  hdf6:{label:'Sperrholz/HDF 6 mm',t:6,preis:9,sheet:[2500,1220],dreh:true}
};

/* ---------- Geometrie ---------- */
const rot=([x,z],[px,pz],a)=>{const c=Math.cos(a*DEG),s=Math.sin(a*DEG),dx=x-px,dz=z-pz;return [px+dx*c-dz*s,pz+dx*s+dz*c];};
const rectPts=(x0,z0,x1,z1)=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
/* 3D-Teile in mm angeben, Ausgabe in m für ansicht3d.js (x zur Raummitte, y entlang der Wand, z nach oben) */
const box=(n,c,x0,y0,z0,x1,y1,z1,extra)=>Object.assign({n,c,box:[x0/1e3,y0/1e3,z0/1e3,x1/1e3,y1/1e3,z1/1e3]},extra||{});
const prism=(n,c,pts,y0,y1,extra)=>Object.assign({n,c,prism:{plane:'xz',pts:pts.map(([x,z])=>[x/1e3,z/1e3]),at:y0/1e3,t:(y1-y0)/1e3}},extra||{});
/* Quader im Bauteil-Koordinatensystem (u,v in der Drehebene, w quer dazu), gedreht und verschoben */
function rotBox(n,c,u0,v0,u1,v1,w0,w1,map){return prism(n,c,rectPts(u0,v0,u1,v1).map(map),w0,w1);}

/* ---------- Plattenzuschnitt (Streifenverfahren, größte Teile zuerst) ---------- */
function zuschnitt(teile,mat,kerf=4,rand=10){
  const [SL,SB]=mat.sheet, L=SL-2*rand, B=SB-2*rand, list=[];
  teile.forEach(p=>{for(let i=0;i<p.n;i++){
    let l=p.l,b=p.b;
    if(mat.dreh&&b>l){const x=l;l=b;b=x;}
    const passt=(l<=L&&b<=B)||(mat.dreh&&b<=L&&l<=B);
    list.push({pos:p.pos,name:p.name,l,b,passt});}});
  const zuGross=list.filter(x=>!x.passt), rest=list.filter(x=>x.passt).sort((a,b)=>b.b-a.b||b.l-a.l);
  const sheets=[];
  for(const p of rest){
    let ok=false;
    for(const s of sheets){
      for(const st of s.strips){ if(p.b<=st.h&&st.x+p.l<=L){p.x=st.x;p.y=st.y;st.x+=p.l+kerf;s.parts.push(p);ok=true;break;} }
      if(ok) break;
      if(s.y+p.b<=B){const st={y:s.y,h:p.b,x:p.l+kerf}; p.x=0;p.y=s.y; s.y+=p.b+kerf; s.strips.push(st); s.parts.push(p); ok=true; break;}
    }
    if(!ok){const s={strips:[{y:0,h:p.b,x:p.l+kerf}],y:p.b+kerf,parts:[]}; p.x=0;p.y=0; s.parts.push(p); sheets.push(s);}
  }
  const flaeche=list.reduce((a,p)=>a+p.l*p.b,0)/1e6;
  return {sheets,zuGross,flaeche,nutz:sheets.length?flaeche/(sheets.length*SL*SB/1e6):0,SL,SB,rand};
}
function sheetSvg(z,label){
  const W=330, s=W/z.SL, H=z.SB*s;
  return z.sheets.map((sh,i)=>{
    let g=`<rect x="0" y="0" width="${W}" height="${H.toFixed(1)}" fill="var(--surface)" stroke="var(--muted)"/>`;
    sh.parts.forEach(p=>{const x=(z.rand+p.x)*s, y=(z.rand+p.y)*s, w=p.l*s, h=p.b*s;
      g+=`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="var(--timber-soft)" stroke="var(--timber)" stroke-width=".8"/>`;
      if(w>18&&h>11) g+=`<text x="${(x+w/2).toFixed(1)}" y="${(y+h/2).toFixed(1)}" font-size="${Math.min(11,h*.7).toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="var(--ink)" font-family="Barlow, system-ui, sans-serif">${p.pos}</text>`;});
    return `<figure class="mb-sheet"><svg viewBox="-1 -1 ${W+2} ${(H+2).toFixed(1)}" role="img" aria-label="Zuschnittplan ${label}, Platte ${i+1}">${g}</svg><figcaption>Platte ${i+1} von ${z.sheets.length}, ${n0(z.SL)} × ${n0(z.SB)} mm</figcaption></figure>`;}).join('');
}

/* ---------- Technische Zeichnung mit Maßketten ---------- */
function zeichnung({x0,z0,x1,z1,items,dims,title,maxW=340,maxH=300}){
  const pad=34, s=Math.min(maxW/(x1-x0),maxH/(z1-z0));
  const W=(x1-x0)*s+2*pad, H=(z1-z0)*s+2*pad, X=x=>pad+(x-x0)*s, Y=z=>pad+(z1-z)*s, r=v=>v.toFixed(1);
  const st={wood:'fill="var(--timber-soft)" stroke="var(--timber)" stroke-width=".9"',plate:'fill="var(--timber-soft)" stroke="var(--timber)" stroke-width=".9"',
    ghost:'fill="none" stroke="var(--muted)" stroke-dasharray="4 3"',metal:'fill="var(--muted)"',wall:'fill="var(--rule)"',
    mattress:'fill="var(--plan)" fill-opacity=".14" stroke="var(--plan)" stroke-width="1" stroke-dasharray="5 3"',
    line:'fill="none" stroke="var(--muted)"',hole:'fill="var(--bg)" stroke="var(--ink)" stroke-width="1"',pivot:'fill="var(--plan)"'};
  let g='';
  for(const it of items){
    if(it.k==='floor'){let h='';for(let x=X(x0);x<=X(x1);x+=8) h+=`M${r(x)} ${r(Y(0))}l-5 6`;
      g+=`<path d="M${r(X(x0))} ${r(Y(0))}H${r(X(x1))}" stroke="var(--muted)" stroke-width="1.4"/><path d="${h}" stroke="var(--muted)" stroke-width=".6"/>`;continue;}
    if(it.k==='hole'||it.k==='pivot'){g+=`<circle cx="${r(X(it.x))}" cy="${r(Y(it.z))}" r="${it.r||3.2}" ${st[it.k]}/>`;continue;}
    if(it.k==='text'){g+=`<text x="${r(X(it.x))}" y="${r(Y(it.z))}" font-size="${it.size||10}" text-anchor="${it.a||'middle'}" fill="var(--muted)" font-family="Barlow, system-ui, sans-serif">${esc(it.t)}</text>`;continue;}
    const pts=it.pts||rectPts(it.x0,it.z0,it.x1,it.z1);
    g+=`<polygon points="${pts.map(([x,z])=>r(X(x))+','+r(Y(z))).join(' ')}" ${st[it.k]||st.wood} stroke-linejoin="round"/>`;
  }
  /* Maße: {x0,x1,z,txt} waagerecht bei Höhe z (Linie), {z0,z1,x,txt} senkrecht bei x */
  const T='font-size="10.5" fill="var(--ink)" font-family="Barlow, system-ui, sans-serif"';
  for(const d of dims||[]){
    if(d.z!=null){const a=X(d.x0),b=X(d.x1),y=Y(d.z)+(d.off||0);
      g+=`<path d="M${r(a)} ${r(y)}H${r(b)}M${r(a)} ${r(y-4)}V${r(y+4)}M${r(b)} ${r(y-4)}V${r(y+4)}M${r(a-3)} ${r(y+3)}l6 -6M${r(b-3)} ${r(y+3)}l6 -6" stroke="var(--ink)" stroke-width=".7"/>`;
      g+=`<text x="${r((a+b)/2)}" y="${r(y-4)}" text-anchor="middle" ${T}>${d.txt}</text>`;}
    else {const a=Y(d.z0),b=Y(d.z1),x=X(d.x)+(d.off||0);
      g+=`<path d="M${r(x)} ${r(a)}V${r(b)}M${r(x-4)} ${r(a)}H${r(x+4)}M${r(x-4)} ${r(b)}H${r(x+4)}M${r(x-3)} ${r(a+3)}l6 -6M${r(x-3)} ${r(b+3)}l6 -6" stroke="var(--ink)" stroke-width=".7"/>`;
      const ym=(a+b)/2; g+=`<text x="${r(x-5)}" y="${r(ym)}" text-anchor="middle" ${T} transform="rotate(-90 ${r(x-5)} ${r(ym)})">${d.txt}</text>`;}
  }
  return `<figure class="mb-draw"><svg viewBox="0 0 ${r(W)} ${r(H)}" role="img" aria-label="${esc(title)}">${g}</svg><figcaption>${esc(title)}</figcaption></figure>`;
}

/* ---------- Projekte ---------- */
const KONSOLEN=[[200,115],[250,115],[300,170],[350,170],[400,175],[500,175]];
const PROJECTS={};

/* ===== 1. Wandklapptisch ===== */
PROJECTS.wandklapptisch={
  label:'Wandklapptisch',
  klapp:['zugeklappt','aufgeklappt'],
  fields:[
    {id:'var',label:'Bauart',options:[[1,'Klapptisch an der Wand'],[2,'Klappschreibtisch mit Wandschrank']],value:1},
    {id:'nutz',label:'Nutzung',options:[[1,'Esstisch'],[2,'Schreibtisch'],[3,'Bartheke']],value:1,preset:{1:{H:75},2:{H:74},3:{H:105}}},
    {id:'H',label:'Höhe Oberkante',unit:'cm',min:60,max:115,step:.5,value:75},
    {id:'B',label:'Breite',unit:'cm',min:50,max:200,step:1,value:100},
    {id:'D',label:'Tiefe aufgeklappt',unit:'cm',min:30,max:80,step:1,value:50},
    {id:'mat',label:'Platte',options:[[1,'Leimholz Buche 27 mm'],[2,'Leimholz Buche 18 mm'],[3,'Multiplex Birke 18 mm'],[4,'Multiplex Birke 21 mm']],value:1},
    {id:'Tk',label:'Tiefe Wandschrank',unit:'cm',min:12,max:30,step:.5,value:18,show:v=>v.var===2},
    {id:'nf',label:'Fachböden im Schrank',options:[[0,'keine'],[1,'1'],[2,'2'],[3,'3']],value:1,show:v=>v.var===2}
  ],
  calc(v){
    const matKey=['','lh27','lh18','mpx18','mpx21'][v.mat], M=MAT[matKey], t=M.t;
    const H=v.H*10, B=v.B*10, D=v.D*10, sek=v.var===2, Tk=sek?v.Tk*10:0;
    const checks=[], notes=[], parts=[], hw=[], montage=[];
    /* Klappkonsolen: längste Standardgröße, die mindestens 4 cm hinter der Vorderkante endet */
    const reach=D-40, kons=[...KONSOLEN].reverse().find(k=>k[0]<=reach)||KONSOLEN[0], la=kons[0], hv=kons[1];
    const maxSpan=t>=27?800:650, ue=Math.round(Math.min(200,B*.15));
    const nk=Math.max(2,Math.ceil((B-2*ue)/maxSpan-1e-9)+1), sp=(B-2*ue)/(nk-1), kx=[...Array(nk)].map((_,i)=>ue+i*sp);
    const pz=H-t, pkx=30;   // Drehpunkt der Konsolen: Oberkante Arm, 30 mm vor der Wand (Konsolenprofil)
    let Df=D, Hk=0;
    if(sek){
      Df=D-Tk; Hk=Df+t;
      if(Df<200) checks.push([false,`Die Klappe wird nur ${cmS(Df)} tief. Für einen Schreibtisch sollte die Tiefe aufgeklappt mindestens ${cmS(Tk+300)} betragen.`]);
    }
    /* Prüfungen */
    const cover=la/(sek?D:D);
    checks.push(cover>=.6?[true,`Die Konsolen (${la} mm) tragen ${Math.round(cover*100)} % der Tiefe.`]:[false,`Die Konsolen tragen nur ${Math.round(cover*100)} % der Tiefe. Die Vorderkante gibt unter Last nach; wähle die Tiefe so, dass eine längere Konsole passt.`]);
    if(!sek){
      const unten=pz-D;
      checks.push(unten>=20?[true,`Zugeklappt hängt die Platte bis ${cmS(unten)} über dem Boden.`]:[false,`Zugeklappt würde die Platte auf dem Boden aufstehen. Bei ${cmS(H)} Höhe darf die Platte höchstens ${cmS(pz-20)} tief sein.`]);
    } else {
      const unten=pz-la;
      checks.push(unten>=20?[true,`Zugeklappt hängen die Konsolen bis ${cmS(unten)} über dem Boden.`]:[false,'Die Konsolen schlagen zugeklappt am Boden an. Wähle eine geringere Tiefe.']);
    }
    checks.push(sp<=maxSpan+1?[true,`${nk} Konsolen mit ${n0(sp)} mm Abstand, seitlicher Überstand ${n0(ue)} mm.`]:[false,'Konsolenabstand zu groß.']);
    const sitz=v.nutz===3?[H-350,H-300]:[H-320,H-280];
    notes.push(v.nutz===3?`Passende Barhocker haben ${cmS(sitz[0])} bis ${cmS(sitz[1])} Sitzhöhe.`:`Passende Stühle haben ${cmS(sitz[0])} bis ${cmS(sitz[1])} Sitzhöhe (28 bis 32 cm unter der Tischplatte).`);
    const pers=Math.max(1,Math.floor(B/600));
    notes.push(`Pro Person rechnet man 60 cm Tischkante: ${pers===1?'Eine Person sitzt bequem an der Längsseite, für zwei braucht es 1,20 m Breite.':'An der Längsseite sitzen '+pers+' Personen nebeneinander.'}`);
    /* Teile */
    if(!sek){
      parts.push({pos:1,name:'Tischplatte',mat:matKey,n:1,l:B,b:D,d:t,hint:'Kanten vorne und seitlich mit 3 mm Radius brechen'});
    } else {
      const ti=Tk-6;
      parts.push({pos:1,name:'Seitenwand',mat:matKey,n:2,l:Hk,b:ti,d:t,hint:'Lochreihe Ø 5 mm, 32-mm-Raster, 37 mm von vorne und hinten'});
      parts.push({pos:2,name:'Boden',mat:matKey,n:1,l:B-2*t,b:ti,d:t,hint:'zwischen den Seiten, Oberkante = Schreibhöhe'});
      parts.push({pos:3,name:'Deckel',mat:matKey,n:1,l:B-2*t,b:ti,d:t,hint:'zwischen den Seiten'});
      if(v.nf) parts.push({pos:4,name:'Fachboden',mat:matKey,n:v.nf,l:B-2*t-2,b:ti-10,d:t,hint:'auf Bodenträgern, 10 mm hinter der Vorderkante'});
      parts.push({pos:5,name:'Rückwand',mat:'hdf6',n:1,l:Hk,b:B,d:6,hint:'aufgesetzt, alle 15 cm verschraubt'});
      parts.push({pos:6,name:'Klappe (Schreibfläche)',mat:matKey,n:1,l:B-4,b:Df-2,d:t,hint:'2 mm Luft rundum'});
      parts.push({pos:7,name:'Hängeleiste',mat:matKey,n:1,l:B-2*t,b:80,d:t,hint:'innen unter dem Deckel an die Rückwand, trägt den Schrank an der Wand'});
    }
    /* Beschläge */
    const schr=t>=27?'4 × 25':'4 × 16';
    hw.push({name:`Klappkonsole ${la} × ${hv} mm, rastend`,n:nk,spec:`Tragkraft mindestens ${v.nutz===2?100:120} kg pro Paar`,preis:15});
    hw.push({name:`Spanplattenschraube ${schr} mm (Platte an Konsole)`,n:nk*4,spec:'nicht länger als Plattenstärke minus 3 mm',preis:.1});
    hw.push({name:'Schraube 6 × 60 mm mit Dübel Ø 8 mm (Wand)',n:nk*3,spec:'Beton, Kalksandstein, Vollziegel',preis:.4});
    if(sek){
      hw.push({name:`Klavierband (Stangenscharnier) 32 mm, ${n0(B-60)} mm lang`,n:1,spec:'mit Senkkopfschrauben 3 × 12 mm',preis:12});
      hw.push({name:'Magnetschnäpper',n:2,spec:'oben in die Seitenwände, hält die Klappe zu',preis:3});
      hw.push({name:'Möbelknopf oder Griffmulde',n:1,spec:'mittig oben an der Klappe',preis:5});
      hw.push({name:'Schraube 6 × 70 mm mit Dübel Ø 8 mm',n:3,spec:'durch Hängeleiste und Rückwand in die Wand',preis:.5});
      if(v.nf) hw.push({name:'Bodenträger Ø 5 mm',n:4*v.nf,spec:'',preis:.2});
      hw.push({name:'Holzdübel 8 × 35 mm + Leim',n:16,spec:'Korpusverbindungen, alternativ Spax 4 × 40',preis:.1});
      hw.push({name:'Spax 3,5 × 16 mm (Rückwand)',n:Math.ceil(2*(B+Hk)/150),spec:'',preis:.05});
    }
    /* Montage */
    if(!sek){
      montage.push(`Oberkante der Konsolen (Drehpunkt) auf ${n0(pz)} mm über dem fertigen Fußboden anreißen: Tischhöhe ${n0(H)} mm minus ${t} mm Platte.`);
      montage.push(`Konsolen bei ${kx.map(x=>n0(x)).join(' / ')} mm ab linker Plattenkante setzen (Mitte Konsole).`);
    } else {
      montage.push(`Schrank so hängen, dass die Oberkante des Bodens auf ${n0(H)} mm über dem Fußboden liegt. Der Schrank ist ${n0(Hk)} mm hoch, seine Oberkante liegt dann bei ${n0(H-t+Hk)} mm.`);
      montage.push(`Konsolen direkt unter dem Schrank, Oberkante ${n0(pz)} mm über dem Boden, bei ${kx.map(x=>n0(x)).join(' / ')} mm ab linker Schrankkante.`);
      montage.push(`Klavierband an der Vorderkante des Bodens anschlagen, Klappe mit 2 mm Luft zu den Seiten ausrichten.`);
      montage.push('Schrank auf die Konsolenarme stellen, an die Wand schieben und durch Hängeleiste und Rückwand mit drei Schrauben 6 × 70 mm befestigen. Die Konsolen tragen die Klappe, die Hängeleiste hält den Schrank an der Wand.');
    }
    montage.push('Alle Konsolen mit Laser oder Schlauchwaage auf eine Höhe bringen (±1 mm). Schon 2 mm Höhenunterschied lassen die Platte beim Klappen klemmen.');
    if(!sek) montage.push('Die Platte liegt hinten 30 mm vor der Wand, sonst schleift sie beim Klappen. Die Hinterkante bündig mit dem Drehpunkt der Konsolen setzen.');
    montage.push('In Gipskarton nur in die Ständer schrauben oder vorher eine 18-mm-Montageplatte über zwei Ständer setzen. Hohlraumdübel allein reichen für einen Esstisch nicht.');
    /* 3D */
    const model=k=>{
      const P=[], ang=(1-k)*90, piv=[pkx,pz];
      P.push(box('Wand','wall',-120,-300,0,0,B+300,Math.max(H+500,2000),{env:1}));
      if(!sek){
        const pts=rectPts(pkx,pz,pkx+D,pz+t).map(q=>rot(q,piv,-ang));
        P.push(prism('Tischplatte','board',pts,0,B));
      } else {
        const zb=pz, ti=Tk-6;
        P.push(box('Rückwand','plate',0,0,zb,6,B,zb+Hk));
        P.push(box('Seitenwand','board',6,0,zb,Tk,t,zb+Hk)); P.push(box('Seitenwand','board',6,B-t,zb,Tk,B,zb+Hk));
        P.push(box('Boden','board',6,t,zb,Tk,B-t,zb+t)); P.push(box('Deckel','board',6,t,zb+Hk-t,Tk,B-t,zb+Hk));
        P.push(box('Hängeleiste','board',6,t,zb+Hk-t-80,6+t,B-t,zb+Hk-t));
        for(let i=1;i<=v.nf;i++){const z=zb+t+i*(Hk-2*t)/(v.nf+1)-t/2; P.push(box('Fachboden','board',6,t+1,z,6+ti-10,B-t-1,z+t));}
        const hp=[Tk,H], pts=rectPts(Tk,H-t,Tk+Df-2,H).map(q=>rot(q,hp,(1-k)*90));
        P.push(prism('Klappe (Schreibfläche)','board',pts,2,B-2));
      }
      /* Konsolen: Wandschiene fest, Arm klappt mit, Strebe verbindet Wandschiene und Arm */
      const armA=sek?(1-k)*90:ang;
      kx.forEach(x=>{
        const y0=x-12, y1=x+12;
        P.push(box('Klappkonsole','metal',0,y0,pz-hv,pkx,y1,pz));
        const arm=rectPts(pkx,pz-22,pkx+la,pz).map(q=>rot(q,piv,-armA));
        P.push(prism('Klappkonsole','metal',arm,y0,y1));
        const a=rot([la*.55,pz-12],piv,-armA), w=[12,pz-hv+14], dx=a[0]-w[0], dz=a[1]-w[1], L=Math.hypot(dx,dz)||1, nx=-dz/L*6, nz=dx/L*6;
        P.push(prism('Klappkonsole','metal',[[w[0]+nx,w[1]+nz],[a[0]+nx,a[1]+nz],[a[0]-nx,a[1]-nz],[w[0]-nx,w[1]-nz]],y0+6,y1-6));
      });
      return {parts:P,person:[(Math.max(D,400)+250)/1e3,-.45],bounds:[-.05,-.15,0,(Math.max(D,(sek?Tk+Df:D))+80)/1e3,(B+150)/1e3,(sek?H-t+Hk:H)/1e3+.15]};
    };
    /* Zeichnungen */
    const draws=[];
    if(!sek){
      const items=[{k:'wall',x0:-60,z0:0,x1:0,z1:H+150},{k:'floor'}];
      items.push({k:'plate',x0:pkx,z0:pz,x1:pkx+D,z1:H});
      items.push({k:'ghost',pts:rectPts(pkx,pz,pkx+D,pz+t).map(q=>rot(q,[pkx,pz],-90))});
      items.push({k:'metal',x0:0,z0:pz-hv,x1:pkx,z1:pz},{k:'metal',x0:pkx,z0:pz-20,x1:pkx+la,z1:pz});
      items.push({k:'metal',pts:[[pkx,pz-hv+10],[pkx+la*.55,pz-20],[pkx+la*.55,pz-34],[pkx,pz-hv+28]]});
      items.push({k:'pivot',x:pkx,z:pz});
      draws.push(zeichnung({title:'Seitenansicht: aufgeklappt, gestrichelt zugeklappt',x0:-60,z0:0,x1:pkx+D+40,z1:H+120,items,
        dims:[{x0:pkx,x1:pkx+D,z:H+60,txt:`${n0(D)}`},{z0:0,z1:H,x:pkx+D+20,off:8,txt:`${n0(H)}`},{z0:0,z1:pz-D,x:pkx+t+20,txt:`${n0(pz-D)}`},{x0:pkx,x1:pkx+la,z:pz-hv-40,txt:`Konsole ${la}`}]}));
    } else {
      const zb=pz, items=[{k:'wall',x0:-60,z0:0,x1:0,z1:zb+Hk+150},{k:'floor'}];
      items.push({k:'plate',x0:0,z0:zb,x1:6,z1:zb+Hk},{k:'wood',x0:6,z0:zb,x1:Tk,z1:zb+t},{k:'wood',x0:6,z0:zb+Hk-t,x1:Tk,z1:zb+Hk});
      items.push({k:'line',pts:rectPts(6,zb,Tk,zb+Hk)});
      items.push({k:'plate',x0:Tk,z0:H-t,x1:Tk+Df-2,z1:H});
      items.push({k:'ghost',pts:rectPts(Tk,H-t,Tk+Df-2,H).map(q=>rot(q,[Tk,H],90))});
      items.push({k:'metal',x0:0,z0:pz-hv,x1:pkx,z1:pz},{k:'metal',x0:pkx,z0:pz-20,x1:pkx+la,z1:pz});
      items.push({k:'pivot',x:Tk,z:H});
      draws.push(zeichnung({title:'Seitenschnitt: Klappe offen, gestrichelt geschlossen',x0:-60,z0:0,x1:D+40,z1:zb+Hk+100,items,
        dims:[{x0:0,x1:Tk,z:zb+Hk+50,txt:`${n0(Tk)}`},{x0:0,x1:D,z:zb-hv-60,txt:`${n0(D)}`},{z0:0,z1:H,x:D+20,off:8,txt:`${n0(H)}`},{z0:zb,z1:zb+Hk,x:-20,txt:`${n0(Hk)}`}]}));
    }
    /* Vorderansicht mit Konsolenmaßkette */
    {
      const top=sek?pz+Hk:H, items=[{k:'floor'},{k:'plate',x0:0,z0:sek?pz:pz,x1:B,z1:sek?pz+Hk:H}];
      kx.forEach(x=>items.push({k:'metal',x0:x-12,z0:pz-hv,x1:x+12,z1:pz}));
      const ch=[0,...kx,B], g=Math.max(50,Math.max(top,B*.45)*.08);
      draws.push(zeichnung({title:'Vorderansicht mit Konsolenabständen',x0:-40,z0:0,x1:B+40,z1:top+3.3*g,maxH:240,items,
        dims:ch.slice(1).map((x,i)=>({x0:ch[i],x1:x,z:top+g,txt:n0(x-ch[i])})).concat([{x0:0,x1:B,z:top+2.5*g,txt:n0(B)},{z0:0,z1:pz,x:-20,txt:n0(pz)}])}));
    }
    const summary=sek?[[`${cmS(B)} × ${cmS(D)}`,'Schreibfläche'],[cmS(Tk+t),'Tiefe zugeklappt'],[cmS(Hk),'Schrankhöhe'],[`${nk} × ${la} mm`,'Klappkonsolen']]
      :[[`${cmS(B)} × ${cmS(D)}`,'Tischplatte'],[cmS(pkx+t+5),'Tiefe zugeklappt'],[cmS(H),'Höhe'],[`${nk} × ${la} mm`,'Klappkonsolen']];
    if(!sek) notes.push(`Zugeklappt steht der Tisch ${cmS(pkx+t+5)} vor der Wand: Konsolenprofil, Plattenstärke und 5 mm Luft.`);
    notes.push('Die Konsolen stehen unter der Platte. Ganz an der Wand ist deshalb weniger Kniefreiheit, zum Sitzen bleibt vorne genug Platz.');
    return {summary,checks,parts,hw,montage,notes,model,draws};
  }
};

/* ===== 2. Schrankbett ===== */
PROJECTS.schrankbett={
  label:'Schrankbett',
  klapp:['hochgeklappt','heruntergeklappt'],
  fields:[
    {id:'mb',label:'Matratzenbreite',options:[[900,'90 cm'],[1000,'100 cm'],[1200,'120 cm'],[1400,'140 cm'],[1600,'160 cm'],[1800,'180 cm']],value:1400},
    {id:'ml',label:'Matratzenlänge',options:[[1900,'190 cm'],[2000,'200 cm'],[2100,'210 cm']],value:2000},
    {id:'mh',label:'Matratzenhöhe',unit:'cm',min:10,max:25,step:.5,value:20},
    {id:'dir',label:'Klapprichtung',options:[[1,'senkrecht (Längsbett)'],[2,'waagerecht (Querbett)']],value:1},
    {id:'mat',label:'Platte',options:[[1,'Multiplex Birke 18 mm'],[2,'Tischlerplatte 18 mm'],[3,'Multiplex Birke 21 mm']],value:1},
    {id:'RH',label:'Raumhöhe',unit:'cm',min:200,max:400,step:1,value:250}
  ],
  calc(v){
    const matKey=['','mpx18','tp18','mpx21'][v.mat], M=MAT[matKey], t=M.t;
    const mb=v.mb, ml=v.ml, mh=v.mh*10, RH=v.RH*10;
    const Bf=mb+2*t+10, Lf=ml+2*t+10;
    const S=v.dir===1?Lf:Bf, W=v.dir===1?Bf:Lf;
    const leiste=44, latte=18, zl=t+leiste+latte;            // Oberkante Lattenrost über Rahmenunterkante
    const hr=Math.max(160,Math.ceil((zl+mh*.5)/10)*10);       // Rahmenhöhe: deckt mindestens die halbe Matratze
    const zb=150, plinth=60, zBoden=plinth+t, gs=25, rueck=t+12;
    /* Eckpunkte von Rahmen und Matratze (aufgeklappt, Ursprung Rahmenunterkante am Kopfende) */
    const pts=[[0,0],[S,0],[0,hr],[S,hr],[t+5,zl+mh],[S-t-5,zl+mh]];
    let best=null;
    for(let c=60;c<=hr-30;c+=5) for(let a=40;a<=260;a+=5){
      let xmin=1e9,zmin=1e9,zmax=-1e9;
      for(let b=0;b<=90;b+=2) for(const q of pts){const [x,z]=rot([q[0]-a,q[1]-c],[0,0],b); xmin=Math.min(xmin,x); zmin=Math.min(zmin,z); zmax=Math.max(zmax,z);}
      const Pz=zb+c;
      if(Pz+zmin<zBoden+5) continue;
      const front=c+28, Dk=Math.ceil((front-(xmin-rueck))/5)*5, Hk=Math.ceil((Pz+zmax+12+t)/5)*5;
      const score=Dk*3+Hk;
      if(!best||score<best.score) best={a,c,Dk,Hk,xmin,zmin,score,Pz};
    }
    const {a,c,Dk,Hk,Pz}=best, Px=Dk-c-28;                 // Drehpunkt absolut (x ab Wand)
    const xh=Px-a;                                            // Kopfende aufgeklappt
    const Wi=W+2*gs, Wk=Wi+2*t;
    const closedTop=Pz+S-a, gap=Hk-t-closedTop;
    const tiefeOffen=xh+S, kipp=Math.hypot(Hk,Dk);
    const checks=[], notes=[], parts=[], hw=[], montage=[];
    checks.push(Hk+20<=RH?[true,`Der Schrank ist ${cmS(Hk)} hoch und passt unter ${cmS(RH)} Raumhöhe.`]:[false,`Der Schrank ist ${cmS(Hk)} hoch und passt nicht unter ${cmS(RH)} Raumhöhe.`]);
    checks.push(kipp+10<=RH?[true,`Liegend montiert lässt er sich aufrichten: Kippmaß ${cmS(kipp)}.`]:[false,`Kippmaß ${cmS(kipp)}: Liegend zusammengebaut lässt sich der Schrank nicht aufrichten. Seiten erst stehend mit Deckel und Boden verbinden.`]);
    checks.push(mh<=220?[true,`Matratze ${cmS(mh)} hoch: passt zu den meisten Beschlagsätzen (meist bis 22 cm).`]:[false,`${cmS(mh)} Matratzenhöhe: Viele Beschlagsätze erlauben nur bis 22 cm. Vor dem Kauf prüfen.`]);
    checks.push([true,`Beim Klappen bleibt das Bett mindestens ${n0(Pz+best.zmin-zBoden)} mm über dem Schrankboden und ${n0(rueck)} mm vor der Wand.`]);
    notes.push(`Aufgeklappt braucht das Bett ${cmS(tiefeOffen)} ab Wand${v.dir===1?'':' (Querbett)'}. Davor mindestens 60 cm zum Ein- und Aussteigen einplanen.`);
    notes.push(`Liegefläche (Oberkante Matratze) aufgeklappt auf ${cmS(zb+zl+mh)} Höhe.`);
    notes.push('Die Drehpunktlage ist für einen Federbeschlag mit Drehpunkt in der Bettseite gerechnet. Jeder Beschlagsatz hat eigene Einbaumaße: Lege die Anleitung deines Satzes neben diese Liste und passe Schranktiefe und Drehpunkt an, bevor du sägst.');
    /* Teile Korpus */
    let pos=1;
    parts.push({pos:pos++,name:'Korpus-Seite',mat:matKey,n:2,l:Hk,b:Dk,d:t,hint:'steht auf dem Boden, Beschlagplatte innen'});
    parts.push({pos:pos++,name:'Deckel',mat:matKey,n:1,l:Wi,b:Dk,d:t,hint:'zwischen den Seiten'});
    parts.push({pos:pos++,name:'Boden',mat:matKey,n:1,l:Wi,b:Dk-20,d:t,hint:`auf ${plinth} mm Höhe, hinten bündig`});
    parts.push({pos:pos++,name:'Sockelblende',mat:matKey,n:1,l:Wi,b:plinth,d:t,hint:'20 mm zurückgesetzt'});
    parts.push({pos:pos++,name:'Wandleiste',mat:matKey,n:2,l:Wi,b:100,d:t,hint:'oben und unten hinten, zum Anschrauben an die Wand'});
    if(gap>30) parts.push({pos:pos++,name:'Blende oben',mat:matKey,n:1,l:Wi,b:Math.round(gap),d:t,hint:'vorne unter den Deckel, deckt den Spalt über dem Bett'});
    /* Teile Bett */
    parts.push({pos:pos++,name:'Bettrahmen lang',mat:matKey,n:2,l:Lf,b:hr-t,d:t,hint:'steht auf dem Bettboden, Drehpunkt nach Beschlag'});
    parts.push({pos:pos++,name:'Bettrahmen Kopf/Fuß',mat:matKey,n:2,l:Bf-2*t,b:hr-t,d:t,hint:'zwischen die langen Rahmen, auf dem Bettboden'});
    const fl=Math.max(Bf,Lf), fw=Math.min(Bf,Lf), nf=Math.max(1,Math.ceil(fw/(Math.min(...M.sheet)-20)-1e-9)), fb=fw/nf;
    parts.push({pos:pos++,name:'Bettboden (Front)',mat:matKey,n:nf,l:fl,b:Math.round(fb-(nf>1?1:0)),d:t,hint:nf>1?`${nf} Teile, Stoß über der Mittelleiste`:'zugeklappt die sichtbare Front'});
    const nl=Math.ceil((Lf-2*t-10+40)/(70+40));
    parts.push({pos:pos++,name:'Auflageleiste Fichte',mat:'leiste',n:Bf>=1200?3:2,l:Lf-2*t,b:leiste,d:24,hint:Bf>=1200?'2 innen an den langen Rahmen, 1 in der Mitte auf dem Bettboden':'innen an die langen Rahmen'});
    parts.push({pos:pos++,name:'Querlatte Fichte',mat:'leiste',n:nl,l:Bf-2*t-4,b:70,d:latte,hint:`höchstens ${n0((Lf-2*t-nl*70)/(nl-1))} mm Abstand`});
    /* Beschläge */
    hw.push({name:`Schrankbett-Beschlagsatz für ${mb/10} × ${ml/10} cm, ${v.dir===1?'senkrecht':'waagerecht'}`,n:1,spec:'Feder- oder Gasdruckmechanik, Matratzengewicht bis ca. 30 kg',preis:110});
    hw.push({name:'Klappfuß aus Metall',n:2,spec:'oft im Beschlagsatz enthalten',preis:12});
    hw.push({name:'Matratzenhalteband',n:2,spec:'hält die Matratze beim Hochklappen',preis:6});
    hw.push({name:'Möbelgriff oder Griffleiste',n:2,spec:'an der Front, Höhe ca. 1,20 m',preis:6});
    hw.push({name:'Schraube 6 × 80 mm mit Dübel Ø 10 mm',n:6,spec:'durch die Wandleisten in die Wand, Pflicht',preis:.6});
    hw.push({name:'Spax 4 × 50 mm',n:60,spec:'Korpus und Bettrahmen, zusätzlich verleimt',preis:.08});
    hw.push({name:'Spax 3,5 × 30 mm',n:nl*4+40,spec:'Lattenrost und Bettboden',preis:.05});
    /* Montage */
    montage.push(`Drehpunkt des Bettes: ${n0(a)} mm vom ${v.dir===1?'Kopfende':'unteren Bettrand'} und ${n0(c)} mm über der Unterkante des Bettbodens (am Rahmenbrett gemessen ${n0(c-t)} mm von unten), ${v.dir===1?'in beiden langen Rahmen':'im Kopf- und im Fußbrett'} auf gleicher Höhe.`);
    montage.push(`Gegenstück in den Korpusseiten: ${n0(Px)} mm von der Wand (Hinterkante der Seite) und ${n0(Pz)} mm über dem Fußboden.`);
    montage.push(`Zwischen Bettrahmen und Korpusseite bleiben je ${gs} mm für den Beschlag. Innenmaß des Schranks: ${n0(Wi)} mm.`);
    montage.push(`Hochgeklappt steht die Bettfront 28 mm hinter der Vorderkante des Schranks, Platz für die Klappfüße.`);
    montage.push('Schrank zuerst ohne Bett an die Wand schrauben: oben und unten je drei Schrauben 6 × 80 mm durch die Wandleisten in die Wand. Ein Schrankbett ohne Wandbefestigung kann beim Aufklappen umfallen.');
    montage.push('Feder- oder Gasdruckkraft erst mit Matratze einstellen. Das Bett soll in jeder Stellung leicht stehen bleiben und sich mit einer Hand führen lassen.');
    /* 3D */
    const yOf=w=>t+gs+w;
    const bedParts=(map)=>{
      const B=[], tw=W;
      /* Bauteile im Bettsystem: u entlang der Drehebene, w quer, h hoch */
      const add=(n,c,u0,u1,w0,w1,h0,h1)=>B.push(rotBox(n,c,u0,h0,u1,h1,yOf(w0),yOf(w1),map));
      const L=v.dir===1;
      /* Bettboden */
      add('Bettboden (Front)','plate',0,S,0,tw,0,t);
      /* Rahmen: lange Seiten entlang L */
      if(L){ add('Bettrahmen lang','board',0,S,0,t,t,hr); add('Bettrahmen lang','board',0,S,tw-t,tw,t,hr);
             add('Bettrahmen Kopf/Fuß','board',0,t,t,tw-t,t,hr); add('Bettrahmen Kopf/Fuß','board',S-t,S,t,tw-t,t,hr);
             for(let i=0;i<nl;i++){const u=t+5+i*(S-2*t-10-70)/(nl-1); add('Querlatte Fichte','brace',u,u+70,t+2,tw-t-2,t+leiste,zl);}
             add('Matratze','mattress',t+5,S-t-5,t+5,tw-t-5,zl,zl+mh);
      } else { add('Bettrahmen lang','board',0,t,0,tw,t,hr); add('Bettrahmen lang','board',S-t,S,0,tw,t,hr);
             add('Bettrahmen Kopf/Fuß','board',t,S-t,0,t,t,hr); add('Bettrahmen Kopf/Fuß','board',t,S-t,tw-t,tw,t,hr);
             for(let i=0;i<nl;i++){const w=t+5+i*(tw-2*t-10-70)/(nl-1); add('Querlatte Fichte','brace',t+2,S-t-2,w,w+70,t+leiste,zl);}
             add('Matratze','mattress',t+5,S-t-5,t+5,tw-t-5,zl,zl+mh); }
      return B;
    };
    const model=k=>{
      const P=[], beta=(1-k)*90, piv=[Px,Pz], map=([u,h])=>rot([xh+u,zb+h],piv,beta);
      P.push(box('Wand','wall',-120,-300,0,0,Wk+300,Math.max(Hk+300,RH),{env:1}));
      P.push(box('Korpus-Seite','board',0,0,0,Dk,t,Hk),box('Korpus-Seite','board',0,Wk-t,0,Dk,Wk,Hk));
      P.push(box('Deckel','board',0,t,Hk-t,Dk,Wk-t,Hk),box('Boden','board',0,t,plinth,Dk-20,Wk-t,plinth+t));
      P.push(box('Sockelblende','board',Dk-20-t,t,0,Dk-20,Wk-t,plinth));
      P.push(box('Wandleiste','board',0,t,Hk-t-100,t,Wk-t,Hk-t),box('Wandleiste','board',0,t,plinth+t,t,Wk-t,plinth+t+100));
      if(gap>30) P.push(box('Blende oben','board',Dk-t,t,Hk-t-gap,Dk,Wk-t,Hk-t));
      P.push(...bedParts(map));
      /* Klappfüße: am Fußende, klappen beim Hochklappen an die Front */
      const legA=k>.85?0:90, foot=[S-60,0];
      [[60,100],[W-100,W-60]].forEach(([w0,w1])=>{
        const pts=(legA?rectPts(foot[0]-zb,-25,foot[0],0):rectPts(foot[0]-25,-zb,foot[0],0)).map(map);   // eingeklappt flach vor der Bettfront
        P.push(prism('Klappfuß aus Metall','metal',pts,yOf(w0),yOf(w1)));});
      return {parts:P,person:[.75,-.5],bounds:[-.05,-.1,0,(Math.max(tiefeOffen,Dk)+150)/1e3,(Wk+100)/1e3,(Hk+100)/1e3]};
    };
    /* Zeichnungen */
    const draws=[];
    {
      const sec=(beta,k)=>{const m=([u,h])=>rot([xh+u,zb+h],[Px,Pz],beta), o=[];
        o.push({k,pts:rectPts(0,0,S,t).map(m)}); o.push({k,pts:rectPts(0,0,t,hr).map(m)}); o.push({k,pts:rectPts(S-t,0,S,hr).map(m)});
        o.push({k:k==='ghost'?'ghost':'mattress',pts:rectPts(t+5,zl,S-t-5,zl+mh).map(m)}); return o;};
      const items=[{k:'wall',x0:-60,z0:0,x1:0,z1:Hk+120},{k:'floor'},
        {k:'line',pts:rectPts(0,0,Dk,Hk)},{k:'wood',x0:0,z0:Hk-t,x1:Dk,z1:Hk},{k:'wood',x0:0,z0:plinth,x1:Dk-20,z1:plinth+t},{k:'wood',x0:Dk-20-t,z0:0,x1:Dk-20,z1:plinth},
        ...sec(90,'wood'),...sec(0,'ghost'),{k:'pivot',x:Px,z:Pz}];
      draws.push(zeichnung({title:'Seitenschnitt: hochgeklappt, gestrichelt heruntergeklappt',x0:-60,z0:0,x1:tiefeOffen+80,z1:Hk+120,maxH:330,items,
        dims:[{x0:0,x1:Dk,z:Hk+60,txt:n0(Dk)},{z0:0,z1:Hk,x:Dk+40,off:6,txt:n0(Hk)},{x0:0,x1:tiefeOffen,z:zb+hr+mh+260,txt:n0(tiefeOffen)},{x0:0,x1:Px,z:Pz,off:-14,txt:n0(Px)},{z0:0,z1:Pz,x:Px,off:-16,txt:n0(Pz)}]}));
      const it2=[{k:'floor'},{k:'wood',x0:0,z0:0,x1:t,z1:Hk},{k:'wood',x0:Wk-t,z0:0,x1:Wk,z1:Hk},{k:'wood',x0:t,z0:Hk-t,x1:Wk-t,z1:Hk},{k:'wood',x0:t,z0:0,x1:Wk-t,z1:plinth},
        {k:'plate',x0:t+gs,z0:Pz-a,x1:t+gs+W,z1:closedTop}];
      if(gap>30) it2.push({k:'wood',x0:t,z0:Hk-t-gap,x1:Wk-t,z1:Hk-t});
      draws.push(zeichnung({title:'Vorderansicht hochgeklappt',x0:-40,z0:0,x1:Wk+40,z1:Hk+230,maxH:300,items:it2,
        dims:[{x0:0,x1:Wk,z:Hk+190,txt:n0(Wk)},{x0:t,x1:Wk-t,z:Hk+50,txt:`innen ${n0(Wi)}`},{z0:0,z1:Hk,x:-20,txt:n0(Hk)}]}));
    }
    const summary=[[`${cmS(Wk)} × ${cmS(Dk)}`,'Schrank Breite × Tiefe'],[cmS(Hk),'Schrankhöhe'],[cmS(tiefeOffen),'Tiefe aufgeklappt'],[cmS(zb+zl+mh),'Liegehöhe']];
    return {summary,checks,parts,hw,montage,notes,model,draws};
  }
};

/* ===== 3. Klappbank: Gartenbank, deren Lehne zur Tischplatte wird ===== */
PROJECTS.klappbank={
  label:'Klappbank',
  klapp:['Bank','Tisch'],
  woods:['laerche','douglasie','kdi'],
  fields:[
    {id:'L',label:'Länge',unit:'cm',min:100,max:180,step:1,value:150},
    {id:'n',label:'Anzahl',options:[[2,'2 Bänke = 1 Picknicktisch'],[1,'1 Bank mit Tischplatte']],value:2},
    {id:'bw',label:'Bretter',options:[[145,'145 × 28 mm'],[120,'120 × 28 mm'],[95,'95 × 28 mm']],value:120},
    {id:'Tb',label:'Tischbreite gesamt',unit:'cm',min:50,max:100,step:1,value:80},
    {id:'hs',label:'Sitzhöhe',unit:'cm',min:40,max:50,step:.5,value:45},
    {id:'ht',label:'Tischhöhe',unit:'cm',min:70,max:80,step:.5,value:75},
    {id:'al',label:'Lehnenneigung',unit:'°',min:12,max:24,step:1,value:18}
  ],
  calc(v,s){
    const t=28, gap=7, bw=v.bw, L=v.L*10, hs=v.hs*10, ht=v.ht*10, al=v.al, two=v.n===2;
    const sa=Math.sin(al*DEG), ca=Math.cos(al*DEG), th=90-al;
    let ns=2, best=1e9; for(let k=2;k<=5;k++){const sd=k*bw+(k-1)*gap; if(Math.abs(sd-370)<best){best=Math.abs(sd-370); ns=k;}}
    const sd=ns*bw+(ns-1)*gap;
    const Wt=two?v.Tb*5:v.Tb*10;
    const nt=Math.max(2,Math.round((Wt+gap)/(bw+gap))), W=nt*bw+(nt-1)*gap;
    const xt0=sd-50;
    /* Lehne in Bankstellung: Unterkante 8 bis 14 cm über dem Sitz, so dass der Drehpunkt sinnvoll im Arm liegt */
    let sol=null;
    for(let zo=80;zo<=160&&!sol;zo+=5){
      const xb=sd-15, zbk=hs+zo, r1=xb-xt0, r2=zbk-ht, a11=1-sa, a12=-ca, a21=-ca, a22=-(1-sa), det=a11*a22-a12*a21;
      const sP=(r1*a22-a12*r2)/det, e=(a11*r2-a21*r1)/det, d=e-t;
      if(d>=40&&d<=110&&sP>=60&&sP<=W-60) sol={sP,e,d,xb,zbk};
    }
    const checks=[], notes=[], parts=[], hw=[], montage=[];
    if(!sol){checks.push([false,'Mit diesen Maßen lässt sich kein sinnvoller Drehpunkt finden. Ändere Tischhöhe, Neigung oder Tischbreite.']); return {summary:[],checks,parts,hw,montage,notes,draws:[]};}
    const {sP,e,d}=sol, Px=xt0+sP, Pz=ht-e;
    const Ah=[95,115,145].find(h=>h>=d+45)||145;
    const postW=145, postX0=Px-postW/2, postTop=Pz+60, legX0=30, legW=95;
    const lx=Math.max(legX0+legW+15,Math.min(175,postX0-60));   // Längsriegel unter dem Sitz, zwischen Bein und Pfosten
    /* Steckbolzen: Loch im Arm, das in beiden Stellungen in den Pfosten trifft */
    let lock=null;
    for(let u=-50;u<=50;u+=1) for(let vv=-(Ah-d)+25;vv<=d-25;vv+=1){
      const r=Math.hypot(u,vv); if(r<40) continue;
      const [bx,bz]=rot([u,vv],[0,0],th);
      if(Math.abs(bx)>postW/2-30||Math.abs(u)>postW/2-30||bz>postTop-Pz-30) continue;
      if(Math.hypot(bx-u,bz-vv)<35) continue;
      if(!lock||r>lock.r) lock={u,v:vv,bx,bz,r};
    }
    const poseT=q=>q, poseB=q=>rot(q,[Px,Pz],th);
    /* Kollisionsprüfung: Lehne und Arm über dem Sitz */
    let minZ=1e9; const pan=[[xt0,ht],[xt0,ht-t],[xt0+W,ht],[xt0+W,ht-t]];
    for(let b=0;b<=th;b+=2) pan.forEach(q=>{const [x,z]=rot(q,[Px,Pz],b); if(x>-20&&x<sd+20) minZ=Math.min(minZ,z);});
    checks.push(minZ>hs+15?[true,`Beim Umklappen bleibt die Platte mindestens ${n0(minZ-hs)} mm über dem Sitz.`]:[false,'Die Platte streift beim Umklappen den Sitz. Lehnenneigung oder Tischhöhe ändern.']);
    checks.push(ht-hs>=270&&ht-hs<=320?[true,`${n0(ht-hs)} mm zwischen Sitz und Tischplatte: bequem für Erwachsene.`]:[false,`${n0(ht-hs)} mm zwischen Sitz und Tischplatte. Üblich sind 270 bis 320 mm.`]);
    const bTop=rot([xt0,ht],[Px,Pz],th), bTop2=rot([xt0+W,ht],[Px,Pz],th);
    checks.push(lock?[true,`Steckbolzen ${n0(lock.r)} mm neben dem Drehpunkt: hält Bank- und Tischstellung.`]:[false,'Für den Steckbolzen ist im Pfosten zu wenig Platz.']);
    const spanOK=L-2*45<=1500;
    checks.push(spanOK?[true,`Bretter spannen ${n0(L-90)} mm frei zwischen den Seitenteilen.`]:[false,'Über 1,50 m Spannweite biegen sich 28-mm-Bretter spürbar durch. Kürzer bauen oder in der Mitte eine Stütze ergänzen.']);
    const tiefeBank=Math.max(postX0+postW,bTop2[0])+20, tiefeTisch=two?2*(xt0+W)+10:xt0+W;
    notes.push(`Als Tisch: Platte ${cmS(two?2*W+10:W)} breit und ${cmS(L-94)} lang, ${two?'4 bis 6':'2 bis 3'} Plätze.`);
    notes.push(`Als Bank: Sitztiefe ${cmS(sd)}, Lehne oben ${cmS(bTop2[1])} hoch.`);
    if(two) notes.push('Für den Picknicktisch werden beide Bänke Rücken an Rücken gestellt, die Tischhälften treffen sich in der Mitte mit 10 mm Fuge.');
    notes.push('Für draußen Edelstahlschrauben und feuerverzinkte oder Edelstahl-Schlossschrauben verwenden.');
    const nb=two?2:1;
    /* Teile */
    const P=(pos,name,b,h,l,n,hint)=>parts.push({pos,name,mat:'holz',b,d:h,l,n:n*nb,hint});
    P(1,'Sitzbrett',bw,t,L,ns,'auf den Sitzträgern, 7 mm Fuge');
    P(2,'Tischbrett (Lehne)',bw,t,L-94,nt,'auf den Armen, 7 mm Fuge');
    P(3,'Arm',Ah,45,W-10,2,`Drehloch ${n0(sP-5)} mm vom vorderen Ende, ${n0(d)} mm unter der Oberkante`);
    P(4,'Pfosten',postW,45,Math.round(postTop),2,'breite Seite in Banktiefe');
    P(5,'Vorderbein',legW,45,hs-t,2,'');
    P(6,'Sitzträger',95,45,Math.round(postX0+postW-legX0),2,'innen an Bein und Pfosten');
    P(7,'Fußriegel',70,45,Math.round(postX0+postW-legX0),2,'150 mm über dem Boden');
    P(8,'Längsriegel',95,45,L-180,1,`unter dem Sitz zwischen den Fußriegeln, ${n0(lx)} mm hinter der Sitzvorderkante`);
    /* Beschläge */
    hw.push({name:'Schlossschraube M12 × 120 mm, Mutter, 2 Scheiben',n:2*nb,spec:'Drehpunkt, Edelstahl oder feuerverzinkt',preis:3});
    hw.push({name:'Steckbolzen Ø 12 × 120 mm mit Federstecker',n:2*nb,spec:'mit Kette am Pfosten sichern',preis:5});
    hw.push({name:'Edelstahl-Terrassenschraube 5 × 60 mm',n:nb*(ns*2*2+nt*2*2+4),spec:'2 Schrauben je Brett und Auflage, vorbohren',preis:.15});
    hw.push({name:'Konstruktionsschraube 6 × 100 mm',n:nb*20,spec:'Seitenteile und Längsriegel',preis:.3});
    /* Montage und Bohrmaße */
    montage.push(`Drehloch Ø 12 mm im Pfosten: Mitte ${n0(Px-postX0)} mm von der Vorderkante des Pfostens (= Mitte), ${n0(Pz)} mm über dem Boden.`);
    montage.push(`Drehloch im Arm: ${n0(sP-5)} mm vom vorderen Armende (Sitzseite in Tischstellung), ${n0(d)} mm unter der Oberkante des Arms.`);
    if(lock){
      montage.push(`Bolzenloch im Arm: ${n0(sP-5+lock.u)} mm vom vorderen Armende, ${n0(d-lock.v)} mm unter der Oberkante.`);
      montage.push(`Bolzenlöcher im Pfosten: Tischstellung ${n0(Px+lock.u-postX0)} mm von vorne und ${n0(Pz+lock.v)} mm hoch, Bankstellung ${n0(Px+lock.bx-postX0)} mm von vorne und ${n0(Pz+lock.bz)} mm hoch.`);
    }
    montage.push(`Arme so unter die Tischbretter schrauben, dass sie vorne 5 mm hinter der Brettkante enden und ${n0(47)} mm von den Brettenden innen liegen: direkt neben den Pfosten.`);
    montage.push('Erst den Drehbolzen setzen, dann die Platte in Tischstellung waagerecht ausrichten und die Bolzenlöcher durch Arm und Pfosten gemeinsam bohren. So passen sie sicher.');
    /* 3D: x ab Sitzvorderkante, y entlang der Bank, z hoch */
    const benchParts=(mir,k)=>{
      const Bp=[], X=x=>mir?tiefeTisch-x:x, ang=(1-k)*th*(mir?-1:1);
      const bx=(n,c,x0,y0,z0,x1,y1,z1)=>Bp.push(box(n,c,Math.min(X(x0),X(x1)),y0,z0,Math.max(X(x0),X(x1)),y1,z1));
      const piv=[X(Px),Pz];
      for(let i=0;i<ns;i++){const x=i*(bw+gap); bx('Sitzbrett','board',x,0,hs-t,x+bw,L,hs);}
      [0,L-45].forEach(y=>{
        bx('Pfosten','post',postX0,y,0,postX0+postW,y+45,postTop);
        bx('Vorderbein','post',legX0,y,0,legX0+legW,y+45,hs-t);
        const yi=y===0?45:L-90;
        bx('Sitzträger','purlin',legX0,yi,hs-t-95,postX0+postW,yi+45,hs-t);
        bx('Fußriegel','purlin',legX0,yi,150,postX0+postW,yi+45,220);
        const arm=rectPts(xt0+5,ht-t-Ah,xt0+W-5,ht-t).map(q=>[X(q[0]),q[1]]).map(q=>rot(q,piv,ang));
        Bp.push(prism('Arm','rafter',arm,yi,yi+45));
        Bp.push(prism('Drehbolzen','metal',rectPts(X(Px)-8,Pz-8,X(Px)+8,Pz+8),y===0?-8:L-90,y===0?90:L+8));
      });
      bx('Längsriegel','purlin',lx,90,150,lx+45,L-90,245);
      for(let i=0;i<nt;i++){const x=xt0+i*(bw+gap); const pts=rectPts(x,ht-t,x+bw,ht).map(q=>[X(q[0]),q[1]]).map(q=>rot(q,piv,ang)); Bp.push(prism('Tischbrett (Lehne)','board',pts,47,L-47));}
      return Bp;
    };
    const model=k=>{
      const Pm=benchParts(false,k);
      if(two) Pm.push(...benchParts(true,k));
      return {parts:Pm,person:[tiefeTisch/2e3,-.5],bounds:[-.1,-.05,0,(tiefeTisch+100)/1e3,(L+50)/1e3,Math.max(ht,bTop2[1])/1e3+.1]};
    };
    /* Zeichnungen */
    const draws=[];
    const side=(k,title)=>{
      const ang=(1-k)*th, m=q=>rot(q,[Px,Pz],ang), items=[{k:'floor'}];
      for(let i=0;i<ns;i++){const x=i*(bw+gap); items.push({k:'wood',x0:x,z0:hs-t,x1:x+bw,z1:hs});}
      items.push({k:'line',pts:rectPts(postX0,0,postX0+postW,postTop)},{k:'line',pts:rectPts(legX0,0,legX0+legW,hs-t)},{k:'line',pts:rectPts(legX0,hs-t-95,postX0+postW,hs-t)});
      items.push({k:'wood',pts:rectPts(xt0+5,ht-t-Ah,xt0+W-5,ht-t).map(m)});
      for(let i=0;i<nt;i++){const x=xt0+i*(bw+gap); items.push({k:'wood',pts:rectPts(x,ht-t,x+bw,ht).map(m)});}
      items.push({k:'pivot',x:Px,z:Pz,r:3.5});
      if(lock){const q=m([Px+lock.u,Pz+lock.v]); items.push({k:'hole',x:q[0],z:q[1],r:3});}
      const zt=k?ht:bTop2[1];
      const dims=k?[{x0:0,x1:sd,z:hs,off:16,txt:n0(sd)},{x0:xt0,x1:xt0+W,z:ht+60,txt:n0(W)},{z0:0,z1:ht,x:xt0+W+40,txt:n0(ht)},{z0:0,z1:hs,x:-30,txt:n0(hs)},{x0:0,x1:Px,z:Pz,off:-12,txt:n0(Px)}]
        :[{x0:0,x1:tiefeBank,z:-90,txt:n0(tiefeBank)},{z0:0,z1:bTop2[1],x:tiefeBank+40,txt:n0(bTop2[1])},{z0:0,z1:hs,x:-30,txt:n0(hs)},{z0:0,z1:Pz,x:Px,off:-14,txt:n0(Pz)}];
      return zeichnung({title,x0:-60,z0:-140,x1:Math.max(xt0+W,tiefeBank)+80,z1:zt+110,items,dims});
    };
    draws.push(side(1,'Seitenansicht als Tisch'),side(0,'Seitenansicht als Bank'));
    /* Bohrbild Pfosten */
    {
      const items=[{k:'wood',x0:0,z0:0,x1:postW,z1:postTop},{k:'pivot',x:Px-postX0,z:Pz,r:3.5}];
      const dims=[{x0:0,x1:Px-postX0,z:postTop+40,txt:n0(Px-postX0)},{z0:0,z1:Pz,x:-25,txt:n0(Pz)},{z0:0,z1:postTop,x:postW+30,txt:n0(postTop)}];
      if(lock){items.push({k:'hole',x:Px+lock.u-postX0,z:Pz+lock.v},{k:'hole',x:Px+lock.bx-postX0,z:Pz+lock.bz});
        items.push({k:'text',x:Px+lock.u-postX0,z:Pz+lock.v-26,t:'Tisch',size:9},{k:'text',x:Px+lock.bx-postX0,z:Pz+lock.bz-26,t:'Bank',size:9});
        dims.push({z0:0,z1:Pz+lock.v,x:-60,txt:n0(Pz+lock.v)},{z0:0,z1:Pz+lock.bz,x:-95,txt:n0(Pz+lock.bz)});}
      draws.push(zeichnung({title:'Bohrbild Pfosten (Ansicht von innen, oberes Ende)',x0:-120,z0:Pz-220,x1:postW+60,z1:postTop+70,maxH:260,items,dims:dims.map(d=>d.z0===0?Object.assign(d,{z0:Pz-200}):d)}));
    }
    const summary=[[`${cmS(two?2*W+10:W)} × ${cmS(L-94)}`,'Tischplatte'],[cmS(ht),'Tischhöhe'],[cmS(hs),'Sitzhöhe'],[`${nb} × ${cmS(tiefeBank)}`,'Banktiefe']];
    return {summary,checks,parts,hw,montage,notes,model,draws,wood:true};
  }
};

/* ---------- Oberfläche ---------- */
function mount(root){
  const key=root.dataset.moebel, p=PROJECTS[key]; if(!p) return;
  const woods=(p.woods||[]).filter(k=>PREISE[k]);
  const s={vals:Object.fromEntries(p.fields.map(f=>[f.id,f.value])),wood:woods[0],price:woods[0]?PREISE[woods[0]].preis:0,k:1};
  try{const u=new URLSearchParams(location.search); p.fields.forEach(f=>{const x=parseFloat(u.get(f.id)); if(isNaN(x)) return;
    if(f.options){if(f.options.some(o=>o[0]===x)) s.vals[f.id]=x;} else s.vals[f.id]=clamp(x,f.min,f.max);});}catch(e){}
  root.innerHTML=`<div class="tool mb-tool">
    <section aria-label="Eingaben"><h2>Maße eingeben</h2><div class="fields"></div>
      <h2 class="mb-h">Prüfung</h2><ul class="mb-checks"></ul>
      <div class="mb-draws"></div></section>
    <section aria-label="Ergebnis" aria-live="polite"><h2>Material und Kosten</h2>
      <div class="total"></div><p class="sub"></p><dl class="stats"></dl>
      <h3 class="mb-h3">Zuschnittliste</h3>
      <div class="tablebox"><table class="mb-cut"><thead><tr><th>Pos.</th><th>Teil</th><th class="num">Stück</th><th class="num">Länge</th><th class="num">Breite</th><th class="num">Stärke</th></tr></thead><tbody></tbody></table></div>
      <p class="mb-unit">Alle Maße in mm, fertig zugeschnitten.</p>
      <h3 class="mb-h3">Beschläge und Schrauben</h3>
      <div class="tablebox"><table class="mb-hw"><thead><tr><th>Teil</th><th class="num">Stück</th></tr></thead><tbody></tbody></table></div>
      <dl class="costlines"></dl>
      <div class="mb-sheets"></div>
      <h3 class="mb-h3">Montage- und Bohrmaße</h3><ol class="mb-montage"></ol>
      <ul class="notes"></ul>
      <div class="actions"><button class="btn copy" type="button">Zuschnittliste kopieren</button><button class="btn ghost print" type="button">Drucken oder als PDF speichern</button></div>
    </section></div>`;
  const q=x=>root.querySelector(x), F=q('.fields'), ctrls={};
  function field(f){
    const d=document.createElement('div'); d.className='field'; const id=`${key}_${f.id}`;
    if(f.options){
      d.innerHTML=`<label for="${id}">${f.label}</label><div class="inputbox"><select id="${id}">${f.options.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></div>`;
      const el=d.querySelector('select'); el.value=String(s.vals[f.id]);
      el.addEventListener('change',()=>{s.vals[f.id]=parseFloat(el.value);
        if(f.preset&&f.preset[s.vals[f.id]]) Object.entries(f.preset[s.vals[f.id]]).forEach(([k,x])=>{s.vals[k]=x; if(ctrls[k]) ctrls[k].value=x;});
        update();});
      ctrls[f.id]=el;
    } else {
      d.innerHTML=`<label for="${id}">${f.label}</label><div class="inputbox"><input id="${id}" type="number" inputmode="decimal" min="${f.min}" max="${f.max}" step="${f.step}" value="${s.vals[f.id]}"><span class="unit">${f.unit}</span></div>`;
      const el=d.querySelector('input');
      el.addEventListener('input',()=>{const x=parseFloat(el.value); if(!isNaN(x)&&x>=f.min&&x<=f.max){s.vals[f.id]=x; update();}});
      el.addEventListener('change',()=>{let x=parseFloat(el.value); if(isNaN(x)) x=f.value; x=clamp(x,f.min,f.max); el.value=x; s.vals[f.id]=x; update();});
      ctrls[f.id]=el;
    }
    d._f=f; return d;
  }
  const fieldEls=p.fields.map(field); fieldEls.forEach(e=>F.appendChild(e));
  if(woods.length){
    const w=document.createElement('div'); w.className='field';
    w.innerHTML=`<label for="${key}_wood">Holzart</label><div class="inputbox"><select id="${key}_wood">${woods.map(k=>`<option value="${k}">${PREISE[k].label}</option>`).join('')}</select></div>`;
    const pf=document.createElement('div'); pf.className='field';
    pf.innerHTML=`<label for="${key}_price">Holzpreis</label><div class="inputbox"><input id="${key}_price" type="number" inputmode="decimal" min="100" max="10000" step="10" value="${s.price}"><span class="unit">€/m³</span></div>`;
    F.appendChild(w); F.appendChild(pf);
    w.querySelector('select').addEventListener('change',e=>{s.wood=e.target.value; s.price=PREISE[s.wood].preis; pf.querySelector('input').value=s.price; update();});
    pf.querySelector('input').addEventListener('input',e=>{const x=parseFloat(e.target.value); if(x>0){s.price=x; update();}});
  }
  let last=null, v3=null;
  function update(){
    fieldEls.forEach(e=>{e.hidden=!!(e._f.show&&!e._f.show(s.vals));});
    const r=p.calc(s.vals,s); last=r;
    /* Kosten */
    const lines=[]; let total=0;
    const plates={};
    r.parts.forEach(x=>{if(MAT[x.mat]) (plates[x.mat]=plates[x.mat]||[]).push(x);});
    let sheetHtml='';
    Object.entries(plates).forEach(([mk,list])=>{
      const M=MAT[mk], z=zuschnitt(list,M);
      const area=z.flaeche, cost=Math.min(z.sheets.length*M.sheet[0]*M.sheet[1]/1e6*M.preis, area*1.25*M.preis+ (z.sheets.length?8:0));
      if(mk!=='hdf6'&&z.sheets.length) sheetHtml+=`<h3 class="mb-h3">Plattenzuschnitt ${esc(M.label)}</h3><p class="mb-unit">${z.sheets.length} Platte${z.sheets.length>1?'n':''} ${n0(M.sheet[0])} × ${n0(M.sheet[1])} mm, ${Math.round(z.nutz*100)} % genutzt, 4 mm Sägeschnitt. Die Zahlen sind die Positionen der Zuschnittliste.${z.zuGross.length?' Zu große Teile:'+z.zuGross.map(x=>' Pos. '+x.pos).join(','):''}</p><div class="mb-sheetgrid">${sheetSvg(z,M.label)}</div>`;
      lines.push([`${M.label}: ${n1(area)} m² Teile${z.sheets.length?`, ${z.sheets.length} Platte${z.sheets.length>1?'n':''}`:''}`,cost]); total+=cost;
    });
    const leisten=r.parts.filter(x=>x.mat==='leiste');
    if(leisten.length){const vol=leisten.reduce((a,x)=>a+x.l*x.b*x.d*x.n,0)/1e9, pr=(PREISE.fichte&&PREISE.fichte.preis)||800, c=vol*1.15*pr; lines.push([`Fichte Leisten und Latten: ${n1(leisten.reduce((a,x)=>a+x.l*x.n,0)/1000)} lfm`,c]); total+=c;}
    if(r.wood){const vol=r.parts.reduce((a,x)=>a+x.l*x.b*x.d*x.n,0)/1e9, c=vol*1.15*s.price; lines.push([`${PREISE[s.wood]?PREISE[s.wood].label:'Holz'}: ${(Math.round(vol*1.15*1000)/1000).toLocaleString('de-DE')} m³ mit 15 % Verschnitt`,c]); total+=c;}
    const hwc=r.hw.reduce((a,x)=>a+x.n*(x.preis||0),0); if(hwc){lines.push(['Beschläge und Schrauben (Schätzung)',hwc]); total+=hwc;}
    q('.total').textContent=total?`${eur(total*.85)} bis ${eur(total*1.15)}`:'–';
    q('.sub').textContent='Material zu Baumarktpreisen, Dezember 2026. Die Spanne von ±15 % deckt regionale Unterschiede und Zuschnittkosten ab.';
    q('.stats').innerHTML=r.summary.map(([v,l])=>`<div><dt>${l}</dt><dd>${v}</dd></div>`).join('');
    q('.mb-checks').innerHTML=r.checks.map(([ok,t])=>`<li class="${ok?'ok':'warn'}"><span aria-hidden="true">${ok?'✓':'!'}</span>${t}</li>`).join('');
    q('.mb-cut tbody').innerHTML=r.parts.map(x=>`<tr><td>${x.pos}</td><td class="name">${esc(x.name)}<small>${esc(MAT[x.mat]?MAT[x.mat].label:x.mat==='leiste'?'Fichte gehobelt':(PREISE[s.wood]||{}).label||'')}${x.hint?' · '+esc(x.hint):''}</small></td><td class="num">${x.n}</td><td class="num">${n0(x.l)}</td><td class="num">${n0(x.b)}</td><td class="num">${n0(x.d)}</td></tr>`).join('');
    q('.mb-hw tbody').innerHTML=r.hw.map(x=>`<tr><td class="name">${esc(x.name)}${x.spec?`<small>${esc(x.spec)}</small>`:''}</td><td class="num">${x.n}</td></tr>`).join('');
    q('.costlines').innerHTML=lines.map(([l,c])=>`<dt>${l}</dt><dd>${eur(c)}</dd>`).join('');
    q('.mb-sheets').innerHTML=sheetHtml;
    q('.mb-montage').innerHTML=r.montage.map(x=>`<li>${x}</li>`).join('');
    q('.notes').innerHTML=r.notes.map(x=>`<li>${x}</li>`).join('');
    q('.mb-draws').innerHTML=r.draws.join('');
    if(v3&&r.model) v3.update(r.model(s.k));
  }
  /* 3D mit Klappregler */
  const box3=document.createElement('section'); box3.className='v3d'; box3.setAttribute('aria-label','3D-Ansicht');
  box3.innerHTML=`<h2>3D-Ansicht</h2><div class="mb-klapp"><button type="button" class="btn ghost mb-play">${p.klapp[0]===('zugeklappt')?'Zuklappen':'Umklappen'}</button>
    <label class="mb-range"><span>${p.klapp[0]}</span><input type="range" min="0" max="100" step="1" value="100" aria-label="Stellung zwischen ${p.klapp[0]} und ${p.klapp[1]}"><span>${p.klapp[1]}</span></label></div>
    <div class="v3d-host"><div class="v3d-stage"><p class="v3d-msg">3D-Ansicht wird geladen …</p></div></div>`;
  q('.mb-tool').appendChild(box3);
  const rng=box3.querySelector('input[type=range]'), play=box3.querySelector('.mb-play');
  const setK=k=>{s.k=k; rng.value=Math.round(k*100); play.textContent=k>.5?(key==='klappbank'?'Zur Bank umklappen':'Zuklappen'):(key==='klappbank'?'Zum Tisch umklappen':'Aufklappen'); if(v3&&last&&last.model) v3.update(last.model(k));};
  rng.addEventListener('input',()=>setK(rng.value/100));
  let anim=0;
  play.addEventListener('click',()=>{
    cancelAnimationFrame(anim); const k0=s.k, k1=k0>.5?0:1, t0=performance.now(), dur=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches?1:1600;
    const step=now=>{const f=Math.min(1,(now-t0)/dur), e=f<.5?2*f*f:1-Math.pow(-2*f+2,2)/2; setK(k0+(k1-k0)*e); if(f<1) anim=requestAnimationFrame(step);};
    anim=requestAnimationFrame(step);
  });
  setK(1);
  const fail=t=>{const m=box3.querySelector('.v3d-msg'); if(m) m.textContent=t;};
  const load=()=>{let imp; try{imp=new Function('u','return import(u)');}catch(e){fail('Dein Browser kann die 3D-Ansicht nicht darstellen.');return;}
    imp(window.ANSICHT3D||'/assets/ansicht3d.js').then(m=>{v3=m.create(box3.querySelector('.v3d-host'),{label:p.label}); if(last&&last.model) v3.update(last.model(s.k));})
      .catch(()=>fail('Die 3D-Ansicht konnte nicht geladen werden. Die Zeichnungen oben zeigen alle Maße.'));};
  if('IntersectionObserver' in window){const io=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting)){io.disconnect();load();}},{rootMargin:'300px'}); io.observe(box3);} else load();
  q('.copy').addEventListener('click',async e=>{
    const r=last, btn=e.currentTarget;
    const txt=[`Zuschnittliste ${p.label}`,...r.summary.map(([v,l])=>`${l}: ${v}`),'',
      'Pos.\tTeil\tStück\tLänge mm\tBreite mm\tStärke mm\tMaterial',
      ...r.parts.map(x=>`${x.pos}\t${x.name}\t${x.n}\t${Math.round(x.l)}\t${Math.round(x.b)}\t${x.d}\t${MAT[x.mat]?MAT[x.mat].label:x.mat==='leiste'?'Fichte gehobelt':(PREISE[s.wood]||{}).label||''}`),'',
      'Beschläge:',...r.hw.map(x=>`${x.n} × ${x.name}`),'','Montage:',...r.montage.map((x,i)=>`${i+1}. ${x}`)].join('\n');
    try{await navigator.clipboard.writeText(txt); btn.textContent='Kopiert';}catch(_){btn.textContent='Kopieren nicht möglich';}
    setTimeout(()=>btn.textContent='Zuschnittliste kopieren',1800);
  });
  q('.print').addEventListener('click',()=>window.print());
  update();
}
if(typeof document!=='undefined') document.querySelectorAll('[data-moebel]').forEach(mount);
if(typeof module!=='undefined') module.exports={PROJECTS,zuschnitt,MAT};
})();
