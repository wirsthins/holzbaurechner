/* Wandmesser: Wandfläche mit der Handykamera messen und als Anfrage an Formbau schicken.
   Zwei Wege, je nach Gerät:
   1. Foto-Messung (jedes Handy mit Kamera, auch iPhone): Kamerabild live, Wandkanten werden gesucht, danach vier Ecken prüfen.
      Aus den vier Ecken folgt das Verhältnis Breite zu Höhe, den Maßstab liefert ein bekanntes Maß (Raumhöhe oder Wandbreite).
   2. AR-Messung (Android mit Chrome und ARCore, WebXR): misst ohne bekanntes Maß. Erkannte Wände werden markiert
      (plane-detection, ab Chrome 147), sonst setzt man zwei Punkte am Boden und einen an der Decke.
   Bilder bleiben auf dem Gerät, es wird nichts hochgeladen. Rechenteil (WM) ist ohne Browser testbar: node werkzeuge/wandmesser-test.js */
(function(){
'use strict';
/* ---------- Rechenteil: Foto ---------- */
const DIAG35=43.27;                       // Diagonale Kleinbild in mm
const F_FOTO=26/DIAG35, F_VIDEO=28/DIAG35; // übliche Hauptkamera, wenn das Foto keine Brennweite nennt (Anteil der Bilddiagonale)

/* Homographie Einheitsquadrat -> Viereck [oben links, oben rechts, unten rechts, unten links] */
function homographie(q){
  const [a,b,c,d]=q, sx=a.x-b.x+c.x-d.x, sy=a.y-b.y+c.y-d.y, x1=b.x-c.x, x2=d.x-c.x, y1=b.y-c.y, y2=d.y-c.y, D=x1*y2-x2*y1;
  if(Math.abs(D)<1e-9) return null;
  const g=(sx*y2-x2*sy)/D, h=(x1*sy-sx*y1)/D;
  return [b.x-a.x+g*b.x, d.x-a.x+h*d.x, a.x, b.y-a.y+g*b.y, d.y-a.y+h*d.y, a.y, g, h, 1];
}
function invers(m){
  const [a,b,c,d,e,f,g,h,i]=m, A=e*i-f*h, B=f*g-d*i, C=d*h-e*g, D=a*A+b*B+c*C;
  if(Math.abs(D)<1e-12) return null;
  return [A,c*h-b*i,b*f-c*e,B,a*i-c*g,c*d-a*f,C,b*g-a*h,a*e-b*d].map(x=>x/D);
}
const abbilden=(m,p)=>{const w=m[6]*p.x+m[7]*p.y+m[8]; return {x:(m[0]*p.x+m[1]*p.y+m[2])/w,y:(m[3]*p.x+m[4]*p.y+m[5])/w};};
const flaeche=ps=>Math.abs(ps.reduce((s,p,i)=>{const n=ps[(i+1)%ps.length];return s+p.x*n.y-n.x*p.y;},0))/2;
function konvex(q){
  let v=0;
  for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4],c=q[(i+2)%4],k=(b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x);
    if(Math.abs(k)<1e-9||(v&&Math.sign(k)!==v)) return false; v=Math.sign(k);}
  return true;
}
/* Wandmaße aus vier Ecken. f = Brennweite in Pixeln, bekannt = {art:'h'|'b', m: Meter} */
function wandAusEcken(q,bw,bh,f,bekannt){
  if(!konvex(q)) return null;
  const H=homographie(q); if(!H) return null;
  const cx=bw/2, cy=bh/2, sp=i=>[(H[i]-cx*H[6+i])/f,(H[3+i]-cy*H[6+i])/f,H[6+i]];
  const u=sp(0), v=sp(1), lu=Math.hypot(...u), lv=Math.hypot(...v); if(!(lu&&lv)) return null;
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  const verh=lu/lv, h=bekannt.art==='h'?bekannt.m:bekannt.m/verh, b=bekannt.art==='h'?bekannt.m*verh:bekannt.m;
  return {b,h,m2:b*h, schief:Math.abs(u[0]*v[0]+u[1]*v[1]+u[2]*v[2])/(lu*lv),
    winkel:Math.acos(Math.min(1,Math.abs(n[2])/Math.hypot(...n)))*180/Math.PI, inv:invers(H)};
}
/* Fläche eines Fensters oder einer Tür auf derselben Wand, auf die Wand begrenzt */
function oeffnung(w,q){
  let ps=q.map(p=>abbilden(w.inv,p));
  for(const [k,g,s] of [['x',0,1],['x',1,-1],['y',0,1],['y',1,-1]]){
    const aus=[]; ps.forEach((p,i)=>{const n=ps[(i+1)%ps.length], dp=(p[k]-g)*s, dn=(n[k]-g)*s;
      if(dp>=0) aus.push(p);
      if(dp*dn<0){const t=dp/(dp-dn); aus.push({x:p.x+(n.x-p.x)*t,y:p.y+(n.y-p.y)*t});}}); ps=aus;}
  return ps.length>2?flaeche(ps)*w.m2:0;
}

/* Wandkanten suchen: grau = Graustufen (Länge b*h). Ergebnis: {ecken, guete} oder null */
function wandSuchen(grau,b,h){
  const N=b*h, gx=new Float32Array(N), gy=new Float32Array(N), s=new Float32Array(N);
  for(let y=1;y<h-1;y++) for(let x=1;x<b-1;x++){const i=y*b+x; s[i]=(4*grau[i]+2*(grau[i-1]+grau[i+1]+grau[i-b]+grau[i+b])+grau[i-b-1]+grau[i-b+1]+grau[i+b-1]+grau[i+b+1])/16;}
  const werte=[];
  for(let y=2;y<h-2;y++) for(let x=2;x<b-2;x++){const i=y*b+x;
    gx[i]=(s[i-b+1]+2*s[i+1]+s[i+b+1]-s[i-b-1]-2*s[i-1]-s[i+b-1])/8; gy[i]=(s[i+b-1]+2*s[i+b]+s[i+b+1]-s[i-b-1]-2*s[i-b]-s[i-b+1])/8;
    if((i&7)===0) werte.push(Math.hypot(gx[i],gy[i]));}
  werte.sort((p,q)=>p-q);
  const grenze=Math.max(1.6,werte[Math.floor(werte.length*.8)]||0), kappe=grenze*2.5;
  /* Hough getrennt nach Richtung: t = Neigung gegen senkrecht bzw. waagerecht in Grad */
  const suche=(senk)=>{
    const maxG=senk?14:38, nT=maxG+1, L=senk?b:h, Q=senk?h:b, off=Math.ceil(Math.tan(maxG*Math.PI/180)*Q/2)+2, nR=L+2*off, A=new Float32Array(nT*nR);
    const tan=[]; for(let t=0;t<nT;t++) tan.push(Math.tan((-maxG+2*t)*Math.PI/180));
    for(let y=2;y<h-2;y++) for(let x=2;x<b-2;x++){const i=y*b+x, X=gx[i], Y=gy[i], m=Math.hypot(X,Y); if(m<grenze) continue;
      const haupt=senk?X:Y, quer=senk?Y:X; if(Math.abs(quer)>Math.abs(haupt)*(senk?.45:1)) continue;
      const pos=senk?x:y, lauf=(senk?y:x)-Q/2, steig=-quer/haupt, g=Math.atan(steig)*180/Math.PI, t0=Math.round((g+maxG)/2);
      for(let t=Math.max(0,t0-4);t<=Math.min(nT-1,t0+4);t++){const r=Math.round(pos-tan[t]*lauf)+off; if(r>=0&&r<nR) A[t*nR+r]+=Math.min(m,kappe)/kappe;}}
    const aus=[];
    for(let k=0;k<9;k++){let best=0,bi=-1; for(let i=0;i<A.length;i++) if(A[i]>best){best=A[i];bi=i;}
      if(best<Q*.12) break;
      const t=Math.floor(bi/nR), r=bi%nR; aus.push({m:tan[t],c:r-off});
      for(let dt=-6;dt<=6;dt++) for(let dr=-5;dr<=5;dr++){const T=t+dt,R=r+dr; if(T>=0&&T<nT&&R>=0&&R<nR) A[T*nR+R]=0;}}
    return aus;};
  const S=suche(true), W=suche(false);
  const schnitt=(v,w)=>{ // x = v.c+v.m*(y-h/2), y = w.c+w.m*(x-b/2)
    const x=(v.c+v.m*(w.c-w.m*b/2-h/2))/(1-v.m*w.m); return {x,y:w.c+w.m*(x-b/2)};};
  /* Anteil einer Seite, auf dem wirklich eine Kante in dieser Richtung liegt */
  const stuetze=(p,q,senk)=>{const n=36; let z=0;
    for(let k=1;k<n;k++){const x=p.x+(q.x-p.x)*k/n,y=p.y+(q.y-p.y)*k/n; let m=0;
      for(let d=-2;d<=2;d++){const X=Math.round(x+(senk?d:0)),Y=Math.round(y+(senk?0:d)); if(X<2||Y<2||X>b-3||Y>h-3) continue; const i=Y*b+X, g=Math.abs(senk?gx[i]:gy[i]); if(g>m) m=g;}
      if(m>=grenze*.8) z++;}
    return z/(n-1);};
  let best=null;
  S.sort((p,q)=>p.c-q.c); W.sort((p,q)=>p.c-q.c);
  for(let i=0;i<S.length;i++) for(let j=i+1;j<S.length;j++){ if(S[j].c-S[i].c<b*.2) continue;
    for(let k=0;k<W.length;k++) for(let l=k+1;l<W.length;l++){
      const q=[schnitt(S[i],W[k]),schnitt(S[j],W[k]),schnitt(S[j],W[l]),schnitt(S[i],W[l])];
      if(q.some(p=>p.x<-1||p.y<-1||p.x>b||p.y>h)||q[3].y-q[0].y<h*.15||q[2].y-q[1].y<h*.15||!konvex(q)) continue;
      const a=flaeche(q)/N; if(a<.1) continue;
      const st=[stuetze(q[0],q[1],false),stuetze(q[1],q[2],true),stuetze(q[3],q[2],false),stuetze(q[0],q[3],true)];
      const min=Math.min(...st), mit=(st[0]+st[1]+st[2]+st[3])/4; if(min<.4||mit<.62) continue;
      const guete=(mit*.6+min*.4)*(.55+.45*Math.min(1,a/.45)); if(!best||guete>best.guete) best={ecken:q,guete};}}
  return best;
}
/* Brennweite (Kleinbild) aus den EXIF-Daten eines JPEG, 0 wenn nicht vorhanden */
function exifBrennweite(buf){
  try{const d=new DataView(buf); if(d.getUint16(0)!==0xFFD8) return 0;
    let o=2; while(o+4<d.byteLength){const m=d.getUint16(o), l=d.getUint16(o+2);
      if(m===0xFFE1&&d.getUint32(o+4)===0x45786966){const t=o+10, le=d.getUint16(t)===0x4949;
        const such=(p,tag)=>{const n=d.getUint16(p,le); for(let i=0;i<n;i++){const e=p+2+i*12; if(d.getUint16(e,le)===tag) return e;} return 0;};
        const e=such(t+d.getUint32(t+4,le),0x8769); if(!e) return 0;
        const f=such(t+d.getUint32(e+8,le),0xA405); return f?d.getUint16(f+8,le):0;}
      if((m&0xFF00)!==0xFF00||m===0xFFDA) return 0; o+=2+l;}}catch(e){}
  return 0;
}

/* ---------- Rechenteil: AR (Meter, y zeigt nach oben) ---------- */
const V={sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add:(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]};
const strahl=(o,r,p,n)=>{const k=V.dot(r,n); if(Math.abs(k)<1e-4) return null; const t=V.dot(V.sub(p,o),n)/k; return t>.05&&t<30?V.add(o,r,t):null;};
/* Wand über zwei Bodenpunkten: Grundlinie, Normale, Breite */
function wandEbene(a,b){const d=[b[0]-a[0],0,b[2]-a[2]], l=Math.hypot(d[0],d[2]); if(l<.05) return null; const u=[d[0]/l,0,d[2]/l]; return {a,u,n:[u[2],0,-u[0]],b:l};}
const wandEckenAR=(w,h)=>{const r=V.add(w.a,w.u,w.b); return [[w.a[0],w.a[1]+h,w.a[2]],[r[0],w.a[1]+h,r[2]],[r[0],w.a[1],r[2]],w.a];};
/* Erkannte senkrechte Ebene (Weltpunkte ihres Umrisses) auf Breite und Höhe bringen; unten bis zum Boden, wenn er bekannt ist */
function wandAusEbene(ps,n,boden){
  const l=Math.hypot(n[0],n[2])||1, u=[n[2]/l,0,-n[0]/l], p0=ps[0], us=ps.map(p=>V.dot(V.sub(p,p0),u)), ys=ps.map(p=>p[1]);
  const lo=Math.min(...us), hi=Math.max(...us), oben=Math.max(...ys), tief=Math.min(...ys), unten=boden!=null&&boden<tief&&tief-boden<1.5?boden:tief;
  const a=V.add(p0,u,lo); a[1]=unten; return {w:{a,u,n:[u[2],0,-u[0]],b:hi-lo},h:oben-unten};
}

const WM={homographie,invers,abbilden,flaeche,konvex,wandAusEcken,oeffnung,wandSuchen,exifBrennweite,strahl,wandEbene,wandEckenAR,wandAusEbene,F_FOTO,F_VIDEO,DIAG35};
if(typeof module!=='undefined'&&module.exports){module.exports=WM; return;}

/* ---------- Oberfläche ---------- */
const box=document.getElementById('wandmesser'); if(!box) return;
const fmt=(n,d=1)=>n.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});
const zahl=s=>{const x=parseFloat(String(s).replace(',','.'));return isFinite(x)&&x>0?x:0;};
const ereignis=n=>{try{window.umami&&window.umami.track(n);}catch(e){}};
const MAIL='moin@formbau-lippe.de';
const waende=[];              // {b,h,ab,wie}
let bekannt={art:'h',m:2.5};

box.innerHTML=`<div class="wm">
  <section class="wm-start" aria-label="Messen">
    <h2>Wand messen</h2>
    <div class="fields">
      <div class="field"><label for="wm-art">Bekanntes Maß</label><div class="inputbox"><select id="wm-art"><option value="h">Raumhöhe</option><option value="b">Wandbreite</option></select></div></div>
      <div class="field"><label for="wm-mass">Länge</label><div class="inputbox"><input id="wm-mass" type="text" inputmode="decimal" value="2,50"><span class="unit">m</span></div></div>
    </div>
    <p class="wm-hilfe">Dieses eine Maß gibt den Maßstab vor. Miss es mit dem Zollstock nach, ein Fehler hier geht doppelt in die Fläche ein.</p>
    <p class="actions"><button type="button" class="btn wm-kamera">Kamera starten</button> <label class="btn ghost wm-datei">Foto auswählen<input type="file" accept="image/*"></label></p>
    <p class="wm-ar-zeile" hidden><button type="button" class="btn ghost wm-ar">Ohne bekanntes Maß messen (AR)</button></p>
    <p class="wm-meldung" role="status"></p>
    <p class="wm-hilfe">Kamerabild und Fotos bleiben auf deinem Gerät. Es wird nichts hochgeladen.</p>
  </section>
  <section class="wm-ergebnis" aria-label="Ergebnis" hidden>
    <h2>Deine Wandfläche</h2>
    <p class="total" aria-live="polite"></p>
    <p class="sub"></p>
    <div class="wm-liste"></div>
    <p class="wm-mehr"><button type="button" class="btn ghost wm-weiter">Weitere Wand messen</button> <a class="btn ghost wm-rechner" href="/lehmputz-rechner/">Material berechnen</a></p>
    <div class="wm-angebot">
      <p class="formbau-eigen">Anzeige</p>
      <h3>Angebot von Formbau einholen</h3>
      <div class="fields">
        <div class="field"><label for="wm-was">Was soll gemacht werden?</label><div class="inputbox"><select id="wm-was"><option>Lehmputz</option><option>Lehmbauplatten oder Innendämmung</option><option>Etwas anderes</option></select></div></div>
        <div class="field"><label for="wm-plz">Postleitzahl</label><div class="inputbox"><input id="wm-plz" type="text" inputmode="numeric" autocomplete="postal-code" maxlength="5"></div></div>
      </div>
      <p class="actions"><a class="btn wm-anfrage" href="#" data-umami-event="formbau-anfrage-wandmesser">Angebot bei Formbau anfragen</a> <button type="button" class="btn ghost wm-kopie">Anfrage kopieren</button></p>
      <p class="wm-hilfe wm-kopie-info">Der Knopf öffnet dein E-Mail-Programm mit allen Maßen. Häng am besten noch ein Foto oder kurzes Video der Wände an. Abgeschickt wird erst, wenn du auf Senden tippst.</p>
    </div>
  </section>
</div>`;
const $=s=>box.querySelector(s);

/* Fenster für Kamera und Ecken */
const dlg=document.createElement('dialog'); dlg.className='wm-dialog'; dlg.setAttribute('aria-label','Wand messen');
dlg.innerHTML=`<div class="wm-kopf"><p class="wm-tipp" role="status"></p><button type="button" class="wm-zu" aria-label="Schließen">×</button></div>
<div class="wm-buehne"><div class="wm-bild"><video playsinline muted></video><canvas></canvas><svg aria-hidden="true"></svg><div class="wm-griffe"></div></div><canvas class="wm-lupe" width="132" height="132" hidden></canvas></div>
<div class="wm-fuss"><p class="wm-wert"><strong></strong><span></span></p><div class="wm-knoepfe"></div></div>`;
document.body.appendChild(dlg);
const d$=s=>dlg.querySelector(s), video=d$('video'), bild=d$('.wm-bild canvas'), svg=d$('svg'), griffe=d$('.wm-griffe'), lupe=d$('.wm-lupe'), rahmen=d$('.wm-bild');
let strom=null, takt=0, live=null, treffer=0, foto=null, lauf=0;

const tipp=t=>{if(d$('.wm-tipp').textContent!==t) d$('.wm-tipp').textContent=t;};
const wert=(a,b)=>{d$('.wm-wert strong').textContent=a; d$('.wm-wert span').textContent=b;};
function knoepfe(liste){const k=d$('.wm-knoepfe'); k.textContent=''; liste.forEach(([t,fn,neben])=>{const b=document.createElement('button'); b.type='button'; b.className='btn'+(neben?' ghost':''); b.textContent=t; b.addEventListener('click',fn); k.appendChild(b);});}
function kameraAus(){lauf++; clearTimeout(takt); if(strom) strom.getTracks().forEach(t=>t.stop()); strom=null; video.srcObject=null;}
function passend(b,h){ // Bild einpassen, Rand lassen für Ecken knapp außerhalb
  const B=d$('.wm-buehne'), r=Math.min((B.clientWidth*.9)/b,(B.clientHeight*.92)/h); rahmen.style.width=Math.round(b*r)+'px'; rahmen.style.height=Math.round(h*r)+'px'; svg.setAttribute('viewBox',`0 0 ${b} ${h}`);}
const punkte=q=>q.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ');
const massText=w=>`${fmt(w.b,2)} m breit, ${fmt(w.h,2)} m hoch`;
function massLesen(){const m=zahl($('#wm-mass').value); if(!(m>=.3&&m<=30)){$('.wm-meldung').textContent='Bitte trag zuerst ein bekanntes Maß zwischen 0,3 und 30 m ein, zum Beispiel die Raumhöhe.'; $('#wm-mass').focus(); return false;} bekannt={art:$('#wm-art').value,m}; $('.wm-meldung').textContent=''; return true;}

const klein=document.createElement('canvas');
function suchen(quelle,b,h){
  const r=240/Math.max(b,h); klein.width=Math.round(b*r); klein.height=Math.round(h*r);
  const c=klein.getContext('2d',{willReadFrequently:true}); c.drawImage(quelle,0,0,klein.width,klein.height);
  const p=c.getImageData(0,0,klein.width,klein.height).data, g=new Float32Array(klein.width*klein.height);
  for(let i=0;i<g.length;i++) g[i]=.299*p[i*4]+.587*p[i*4+1]+.114*p[i*4+2];
  const w=wandSuchen(g,klein.width,klein.height);
  return w&&w.ecken.map(e=>({x:(e.x+.5)/r,y:(e.y+.5)/r}));
}

async function kameraAn(){
  if(!massLesen()) return;
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){$('.wm-meldung').textContent='Dieser Browser gibt die Kamera hier nicht frei. Mach ein Foto und wähle es über „Foto auswählen“ aus.'; return;}
  const nr=++lauf; let s;
  try{s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1440}}});}
  catch(e){$('.wm-meldung').textContent=e&&e.name==='NotAllowedError'?'Die Kamera ist für diese Seite gesperrt. Erlaube sie in den Browser-Einstellungen oder nimm „Foto auswählen“.':'Es wurde keine Kamera gefunden. Du kannst stattdessen ein Foto auswählen.'; return;}
  if(nr!==lauf){s.getTracks().forEach(t=>t.stop()); return;}
  strom=s; live=null; treffer=0; foto=null; ereignis('wandmesser-kamera');
  dlg.classList.add('live'); if(!dlg.open) dlg.showModal();
  griffe.textContent=''; svg.innerHTML=''; wert('','');
  tipp('Stell dich gerade vor die Wand. Alle vier Ecken sollen im Bild sein, am besten im Querformat.');
  knoepfe([['Aufnehmen',aufnehmen]]);
  video.srcObject=s; try{await video.play();}catch(e){}
  const schritt=()=>{ if(!strom) return; const b=video.videoWidth,h=video.videoHeight;
    if(b){passend(b,h); const q=suchen(video,b,h);
      if(q){ const nah=live&&q.every((p,i)=>Math.hypot(p.x-live[i].x,p.y-live[i].y)<b*.06);
        live=nah?live.map((p,i)=>({x:p.x*.5+q[i].x*.5,y:p.y*.5+q[i].y*.5})):q; treffer=nah?Math.min(6,treffer+1):1; }
      else if(treffer>0) treffer--; else live=null;
      if(live&&treffer>1){const w=wandAusEcken(live,b,h,F_VIDEO*Math.hypot(b,h),bekannt); svg.innerHTML=`<polygon class="wm-wand" points="${punkte(live)}"/>`;
        if(w) wert('ca. '+fmt(w.m2)+' m²','Wand erkannt, '+massText(w));}
      else {svg.innerHTML=''; wert('','Suche die Wandkanten …');}}
    takt=setTimeout(schritt,220);};
  schritt();
}
function aufnehmen(){
  const b=video.videoWidth,h=video.videoHeight; if(!b) return;
  const q=treffer>1?live:null; bild.width=b; bild.height=h; bild.getContext('2d').drawImage(video,0,0); kameraAus(); pruefen(b,h,F_VIDEO*Math.hypot(b,h),q||suchen(bild,b,h));
}
async function ausDatei(datei){
  if(!datei||!massLesen()) return;
  const f35=exifBrennweite(await datei.slice(0,262144).arrayBuffer()), url=URL.createObjectURL(datei), im=new Image();
  im.onload=()=>{const r=Math.min(1,1800/Math.max(im.naturalWidth,im.naturalHeight)), b=Math.round(im.naturalWidth*r), h=Math.round(im.naturalHeight*r);
    bild.width=b; bild.height=h; bild.getContext('2d').drawImage(im,0,0,b,h); URL.revokeObjectURL(url); ereignis('wandmesser-foto');
    if(!dlg.open) dlg.showModal(); pruefen(b,h,(f35>=10&&f35<=300?f35/DIAG35:F_FOTO)*Math.hypot(b,h),suchen(bild,b,h));};
  im.onerror=()=>{URL.revokeObjectURL(url); $('.wm-meldung').textContent='Das Bild lässt sich nicht öffnen. Bitte nimm ein JPG oder PNG.';};
  im.src=url;
}

/* Ecken prüfen, Fenster und Türen markieren */
function pruefen(b,h,f,q){
  dlg.classList.remove('live');
  foto={b,h,f,erkannt:!!q,formen:[q||[{x:b*.15,y:h*.15},{x:b*.85,y:h*.15},{x:b*.85,y:h*.85},{x:b*.15,y:h*.85}]]};
  passend(b,h); zeichnen(true);
  knoepfe([['Fläche übernehmen',uebernehmen],['Fenster oder Tür abziehen',()=>{ // neues Viereck in die Mitte der Wand
      const H=homographie(foto.formen[0]); if(!H) return; foto.formen.push([[.4,.35],[.6,.35],[.6,.7],[.4,.7]].map(([x,y])=>abbilden(H,{x,y}))); zeichnen(true);},1],
    ['Neues Bild',()=>{dlg.close();$('.wm-kamera').focus();},1]]);
}
function messen(){const w=wandAusEcken(foto.formen[0],foto.b,foto.h,foto.f,bekannt); if(!w) return null; const ab=foto.formen.slice(1).reduce((s,q)=>s+(konvex(q)?oeffnung(w,q):0),0); return {...w,ab:Math.min(ab,w.m2)};}
const NAMEN=['oben links','oben rechts','unten rechts','unten links'];
function zeichnen(neu){
  svg.innerHTML=foto.formen.map((q,i)=>`<polygon class="${i?'wm-loch':'wm-wand'}" points="${punkte(q)}"/>`).join('');
  if(neu){griffe.textContent='';
    foto.formen.forEach((q,i)=>{q.forEach((p,k)=>{const g=document.createElement('button'); g.type='button'; g.className='wm-griff'+(i?' loch':''); g.setAttribute('aria-label',(i?`Öffnung ${i}, `:'Wandecke ')+NAMEN[k]); ziehen(g,q,k); griffe.appendChild(g);});
      if(i){const x=document.createElement('button'); x.type='button'; x.className='wm-weg'; x.textContent='×'; x.setAttribute('aria-label',`Öffnung ${i} entfernen`); x.addEventListener('click',()=>{foto.formen.splice(i,1);zeichnen(true);}); griffe.appendChild(x);}});}
  let n=0; const el=griffe.children; const setz=(e,x,y)=>{e.style.left=x/foto.b*100+'%'; e.style.top=y/foto.h*100+'%';};
  foto.formen.forEach((q,i)=>{q.forEach(p=>setz(el[n++],p.x,p.y)); if(i) setz(el[n++],q.reduce((s,p)=>s+p.x,0)/4,q.reduce((s,p)=>s+p.y,0)/4);});
  const w=messen();
  if(!w){wert('–','Die Ecken überkreuzen sich.'); tipp('Zieh die Punkte auf die vier Ecken der Wand.'); return;}
  wert(fmt(w.m2-w.ab)+' m²',massText(w)+(w.ab?`, ${fmt(w.ab)} m² abgezogen`:''));
  tipp(w.schief>.2?'Die vier Punkte passen nicht gut zu einem Rechteck. Prüfe die Ecken noch einmal.'
    :w.winkel>45?'Das Bild ist sehr schräg aufgenommen, die Messung wird dadurch ungenau. Besser gerade vor der Wand fotografieren.'
    :foto.erkannt?'Wand erkannt. Sitzen die Punkte genau in den Ecken? Sonst zieh sie zurecht.':'Zieh die vier Punkte auf die Ecken der Wand.');
}
function ziehen(g,q,k){
  const grenz=(v,m)=>Math.max(-.045*m,Math.min(1.045*m,v)); let start=null;
  g.addEventListener('pointerdown',e=>{e.preventDefault(); g.focus({preventScroll:true}); g.setPointerCapture(e.pointerId); start={x:e.clientX,y:e.clientY,p:{...q[k]}}; lupeZeigen(q[k]);});
  g.addEventListener('pointermove',e=>{if(!start) return; const r=rahmen.getBoundingClientRect();
    q[k].x=grenz(start.p.x+(e.clientX-start.x)/r.width*foto.b,foto.b); q[k].y=grenz(start.p.y+(e.clientY-start.y)/r.height*foto.h,foto.h); lupeZeigen(q[k]); zeichnen();});
  const ende=()=>{start=null; lupe.hidden=true;}; g.addEventListener('pointerup',ende); g.addEventListener('pointercancel',ende);
  g.addEventListener('keydown',e=>{const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]; if(!d) return; e.preventDefault(); const s=(e.shiftKey?10:2)*foto.b/800; q[k].x=grenz(q[k].x+d[0]*s,foto.b); q[k].y=grenz(q[k].y+d[1]*s,foto.h); zeichnen();});
}
function lupeZeigen(p){
  lupe.hidden=false; lupe.classList.toggle('rechts',p.x<foto.b/2); const c=lupe.getContext('2d'), n=132, a=foto.b*.09;
  c.fillStyle='#111'; c.fillRect(0,0,n,n); c.drawImage(bild,p.x-a/2,p.y-a/2,a,a,0,0,n,n);
  c.strokeStyle='#fff'; c.lineWidth=3; const kreuz=()=>{c.beginPath(); c.moveTo(n/2,n/2-22);c.lineTo(n/2,n/2+22);c.moveTo(n/2-22,n/2);c.lineTo(n/2+22,n/2);c.stroke();}; kreuz(); c.strokeStyle='#005F2D'; c.lineWidth=1.2; kreuz();
}
function uebernehmen(){const w=messen(); if(!w) return; wandDazu({b:w.b,h:w.h,ab:w.ab,wie:'Foto'}); dlg.close();}
dlg.addEventListener('close',()=>{kameraAus(); foto=null; lupe.hidden=true;});
d$('.wm-zu').addEventListener('click',()=>dlg.close());
window.addEventListener('resize',()=>{if(foto) passend(foto.b,foto.h);});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&strom) dlg.close();});

/* ---------- Ergebnis und Anfrage ---------- */
function wandDazu(w){waende.push({b:Math.round(w.b*100)/100,h:Math.round(w.h*100)/100,ab:Math.round((w.ab||0)*10)/10,wie:w.wie}); ereignis('wandmesser-ergebnis'); liste(); const e=$('.wm-ergebnis'); e.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});}
const netto=w=>Math.max(0,w.b*w.h-w.ab);
function liste(){
  const L=$('.wm-liste'); $('.wm-ergebnis').hidden=!waende.length; L.textContent='';
  waende.forEach((w,i)=>{const z=document.createElement('div'); z.className='wm-zeile'; z.setAttribute('role','group'); z.setAttribute('aria-label',`Wand ${i+1}`);
    z.innerHTML=`<strong>Wand ${i+1}</strong>`+[['b','Breite','m',2],['h','Höhe','m',2],['ab','Fenster, Türen','m²',1]].map(([k,t,u,d])=>`<label>${t}<span class="inputbox"><input type="text" inputmode="decimal" data-k="${k}" value="${w[k].toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d,useGrouping:false})}"><span class="unit">${u}</span></span></label>`).join('')+`<output></output><button type="button" class="wm-raus" aria-label="Wand ${i+1} entfernen">×</button>`;
    z.querySelectorAll('input').forEach(f=>f.addEventListener('input',()=>{w[f.dataset.k]=zahl(f.value); summe();}));
    z.querySelector('.wm-raus').addEventListener('click',()=>{waende.splice(i,1);liste();}); L.appendChild(z);});
  summe();
}
function anfrage(){
  const m2=waende.reduce((s,w)=>s+netto(w),0), was=$('#wm-was').value, plz=$('#wm-plz').value.trim();
  const zeilen=waende.map((w,i)=>`Wand ${i+1}: ${fmt(w.b,2)} × ${fmt(w.h,2)} m${w.ab?`, abzüglich ${fmt(w.ab)} m² Fenster und Türen`:''} = ${fmt(netto(w))} m²`);
  return {m2,betreff:`Anfrage über holzbaurechner.de: ${was}, ca. ${fmt(m2,0)} m² Wand`,
    text:`Hallo Formbau-Team,\n\nich hätte gern ein Angebot.\n\nLeistung: ${was}\nWandfläche: ca. ${fmt(m2)} m² (mit der Handykamera gemessen)\n${zeilen.join('\n')}\n\nPLZ: ${plz}\nUntergrund (alter Putz, Mauerwerk, Trockenbau …): \nGewünschter Zeitraum: \n\nViele Grüße\n`};
}
function summe(){
  const a=anfrage(), W=waende.reduce((s,w)=>s+w.b,0), F=waende.reduce((s,w)=>s+w.b*w.h,0), AB=F-a.m2;
  $('.total').textContent=fmt(a.m2)+' m²';
  $('.wm-ergebnis .sub').textContent=`${waende.length===1?'Eine Wand':waende.length+' Wände'}${AB>.05?`, ${fmt(AB)} m² für Fenster und Türen abgezogen`:''}. Näherung für ein erstes Angebot, du kannst jedes Maß korrigieren.`;
  waende.forEach((w,i)=>{const o=$('.wm-liste').children[i]; if(o) o.querySelector('output').textContent=fmt(netto(w))+' m²';});
  $('.wm-anfrage').href=`mailto:${MAIL}?subject=${encodeURIComponent(a.betreff)}&body=${encodeURIComponent(a.text)}`;
  $('.wm-rechner').href='/lehmputz-rechner/?'+new URLSearchParams({WL:W.toFixed(2),WH:(W?F/W:0).toFixed(3),OF:AB.toFixed(2)});
}
['input','change'].forEach(e=>$('.wm-angebot').addEventListener(e,summe));
$('.wm-kopie').addEventListener('click',async()=>{const a=anfrage(), i=$('.wm-kopie-info'); try{await navigator.clipboard.writeText(`An: ${MAIL}\nBetreff: ${a.betreff}\n\n${a.text}`); i.textContent=`Kopiert. Füge den Text in eine E-Mail an ${MAIL} ein.`;}catch(e){i.textContent=`Kopieren ging hier nicht. Schreib an ${MAIL} und nenne ${fmt(a.m2)} m².`;}});
$('.wm-kamera').addEventListener('click',kameraAn);
$('.wm-datei input').addEventListener('change',e=>{const d=e.target.files[0]; e.target.value=''; ausDatei(d);});
$('.wm-weiter').addEventListener('click',()=>{$('.wm-start').scrollIntoView({block:'start'}); $('.wm-kamera').focus({preventScroll:true});});

/* ---------- AR (WebXR) ---------- */
if(navigator.xr&&navigator.xr.isSessionSupported) navigator.xr.isSessionSupported('immersive-ar').then(ja=>{$('.wm-ar-zeile').hidden=!ja;}).catch(()=>{});
$('.wm-ar').addEventListener('click',arStart);
const mal=(m,p)=>[0,1,2,3].map(i=>m[i]*p[0]+m[4+i]*p[1]+m[8+i]*p[2]+m[12+i]*(p.length>3?p[3]:1));
async function arStart(){
  const ui=document.createElement('div'); ui.className='wm-ar-ui';
  ui.innerHTML=`<div class="wm-kopf"><p class="wm-tipp" role="status"></p><button type="button" class="wm-zu" aria-label="Schließen">×</button></div><div class="wm-kreuz" aria-hidden="true"></div><div class="wm-fuss"><p class="wm-wert"><strong></strong><span></span></p><div class="wm-knoepfe"><button type="button" class="btn" data-a="punkt">Punkt setzen</button><button type="button" class="btn ghost" data-a="wand" hidden>Erkannte Wand übernehmen</button><button type="button" class="btn ghost" data-a="loch" hidden>Fenster oder Tür abziehen</button><button type="button" class="btn" data-a="fertig" hidden>Fläche übernehmen</button><button type="button" class="btn ghost" data-a="zurueck" hidden>Schritt zurück</button></div></div>`;
  document.body.appendChild(ui);
  const u$=s=>ui.querySelector(s), knopf=a=>u$(`[data-a="${a}"]`), text=(e,t)=>{e=u$(e); if(e.textContent!==t) e.textContent=t;};
  let ses;
  try{ses=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['hit-test'],optionalFeatures:['dom-overlay','plane-detection'],domOverlay:{root:ui}});}
  catch(e){console.warn('AR:',e); ui.remove(); $('.wm-meldung').textContent='Die AR-Messung ließ sich nicht starten. Miss stattdessen über „Kamera starten“.'; return;}
  ereignis('wandmesser-ar');
  const cv=document.createElement('canvas'); let gl, raum, quelle;
  try{
    gl=cv.getContext('webgl',{xrCompatible:true,alpha:true}); await gl.makeXRCompatible();
    ses.updateRenderState({baseLayer:new XRWebGLLayer(ses,gl)});
    raum=await ses.requestReferenceSpace('local');
    quelle=await ses.requestHitTestSource({space:await ses.requestReferenceSpace('viewer')});
  }catch(e){console.warn('AR:',e); ses.end().catch(()=>{}); ui.remove(); $('.wm-meldung').textContent='Dein Handy unterstützt die AR-Messung nicht vollständig. Miss stattdessen über „Kamera starten“.'; return;}
  const sh=(t,s)=>{const x=gl.createShader(t); gl.shaderSource(x,s); gl.compileShader(x); return x;}, pr=gl.createProgram();
  gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec4 p;void main(){gl_Position=p;}')); gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,'precision mediump float;uniform vec4 f;void main(){gl_FragColor=f;}')); gl.linkProgram(pr); gl.useProgram(pr);
  const buf=gl.createBuffer(), ort=gl.getAttribLocation(pr,'p'), farbe=gl.getUniformLocation(pr,'f');
  gl.bindBuffer(gl.ARRAY_BUFFER,buf); gl.enableVertexAttribArray(ort); gl.vertexAttribPointer(ort,4,gl.FLOAT,false,0,0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const mal3=(d,f)=>{if(!d.length) return; gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(d),gl.STREAM_DRAW); gl.uniform4f(farbe,f[0]*f[3],f[1]*f[3],f[2]*f[3],f[3]); gl.drawArrays(gl.TRIANGLES,0,d.length/4);};
  const NAH=.02, schneiden=ps=>{const a=[]; ps.forEach((p,i)=>{const n=ps[(i+1)%ps.length]; if(p[3]>NAH) a.push(p); if((p[3]-NAH)*(n[3]-NAH)<0){const t=(NAH-p[3])/(n[3]-p[3]); a.push(p.map((x,k)=>x+(n[k]-x)*t));}}); return a;};
  /* Zustand: schritt 0 = erste Ecke am Boden, 1 = zweite Ecke, 2 = Deckenhöhe, 3 = fertig (Öffnungen möglich) */
  let schritt=0, a=null, ebene=null, hoehe=0, loecher=[], lochStart=null, lochModus=false, ziel=null, vorschlag=null, fertig=null;
  const inWand=p=>({x:V.dot(V.sub(p,ebene.a),ebene.u),y:p[1]-ebene.a[1]});
  const klemm=p=>({x:Math.max(0,Math.min(ebene.b,p.x)),y:Math.max(0,Math.min(hoehe,p.y))});
  const ausWand=p=>{const r=V.add(ebene.a,ebene.u,p.x); return [r[0],ebene.a[1]+p.y,r[2]];};
  const rechteck=(p,q)=>[{x:p.x,y:p.y},{x:q.x,y:p.y},{x:q.x,y:q.y},{x:p.x,y:q.y}].map(ausWand);
  const lochM2=()=>loecher.reduce((s,[p,q])=>s+Math.abs((p.x-q.x)*(p.y-q.y)),0);
  const aktion={
    punkt(){ if(!ziel) return;
      if(schritt===0){a=ziel; schritt=1;}
      else if(schritt===1){const e=wandEbene(a,ziel); if(e&&e.b>.2){ebene=e; schritt=2;}}
      else if(schritt===2){const h=ziel[1]-ebene.a[1]; if(h>.2){hoehe=h; schritt=3;}}
      else if(lochModus){const p=klemm(inWand(ziel)); if(!lochStart) lochStart=p; else {if(Math.abs((p.x-lochStart.x)*(p.y-lochStart.y))>.02) loecher.push([lochStart,p]); lochStart=null; lochModus=false;}} },
    wand(){ if(vorschlag){ebene=vorschlag.w; hoehe=vorschlag.h; schritt=3;} },
    loch(){lochModus=true; lochStart=null;},
    fertig(){fertig={b:ebene.b,h:hoehe,ab:Math.min(lochM2(),ebene.b*hoehe),wie:'AR'}; ses.end();},
    zurueck(){ if(lochModus){lochModus=false; lochStart=null;} else if(loecher.length) loecher.pop(); else if(schritt===3&&!a){schritt=0; ebene=null; hoehe=0;} else if(schritt>0){schritt--; if(schritt<2) ebene=null; if(schritt===0) a=null;} }
  };
  ui.addEventListener('click',e=>{const k=e.target.closest('[data-a]'); if(k) aktion[k.dataset.a](); else if(e.target.closest('.wm-zu')) ses.end();});
  ui.addEventListener('beforexrselect',e=>e.preventDefault());
  ses.addEventListener('end',()=>{ui.remove(); const v=gl.getExtension('WEBGL_lose_context'); if(v) v.loseContext(); if(fertig) wandDazu(fertig);});

  const bild3=(zeit,fr)=>{
    ses.requestAnimationFrame(bild3); const lage=fr.getViewerPose(raum), ebn=ses.renderState.baseLayer;
    gl.bindFramebuffer(gl.FRAMEBUFFER,ebn.framebuffer); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    if(!lage){ziel=null; text('.wm-tipp','Beweg das Handy langsam, damit es den Raum erkennt.'); knopf('punkt').disabled=true; return;}
    const T=lage.transform.matrix, o=[T[12],T[13],T[14]], r=[-T[8],-T[9],-T[10]];
    /* Ziel im Fadenkreuz */
    ziel=null; vorschlag=null;
    if(schritt===0){
      for(const t of fr.getHitTestResults(quelle)){const p=t.getPose(raum); if(!p) continue; const m=p.transform.matrix; if(m[5]>.9&&m[13]<o[1]-.4){ziel=[m[12],m[13],m[14]]; break;}}
      const E=fr.detectedPlanes; if(E&&E.size){ let boden=null, nah=1e9;
        const welt=[...E].map(p=>{const l=fr.getPose(p.planeSpace,raum); return l&&{p,m:l.transform.matrix};}).filter(Boolean);
        welt.forEach(({p,m})=>{if(p.orientation==='horizontal'&&m[13]<o[1]-.4&&(boden===null||m[13]<boden)) boden=m[13];});
        welt.forEach(({p,m})=>{ if(p.orientation!=='vertical') return; const n=[m[4],m[5],m[6]], s=strahl(o,r,[m[12],m[13],m[14]],n); if(!s) return;
          const ps=p.polygon.map(q=>mal(m,[q.x,q.y,q.z]).slice(0,3)), v=wandAusEbene(ps,n,boden), x=V.dot(V.sub(s,v.w.a),v.w.u), y=s[1]-v.w.a[1], d=V.dot(V.sub(s,o),r);
          if(x>-.3&&x<v.w.b+.3&&y>-.3&&y<v.h+.3&&v.w.b>.6&&v.h>.6&&d<nah){nah=d; vorschlag=v;}});}}
    else if(schritt===1) ziel=strahl(o,r,a,[0,1,0]);
    else if(schritt===2||lochModus) ziel=strahl(o,r,ebene.a,ebene.n);
    /* Anzeige */
    let eb=ebene, h=hoehe;
    if(schritt===1&&ziel) eb=wandEbene(a,ziel);
    if(schritt===2) h=ziel?Math.max(0,ziel[1]-ebene.a[1]):0;
    text('.wm-tipp',lochModus?(lochStart?'Ziel auf die gegenüberliegende Ecke und setz den zweiten Punkt.':'Ziel auf eine Ecke von Fenster oder Tür und setz den Punkt.')
      :schritt===3?'Stimmt die markierte Fläche? Zieh noch Fenster und Türen ab oder übernimm sie.'
      :schritt===2?'Kipp das Handy nach oben, bis das Kreuz auf der Deckenkante liegt.'
      :schritt===1?'Geh oder schwenk zur anderen Ecke, unten am Boden.'
      :vorschlag?'Wand erkannt. Schwenk über die ganze Wand, bis sie vollständig markiert ist, oder setz die Ecken selbst.'
      :ziel?'Ziel auf eine untere Ecke, wo Wand und Boden sich treffen.':'Ziel auf den Boden vor der Wand und beweg das Handy langsam.');
    const lm=lochM2();
    if(schritt===0&&vorschlag){text('.wm-wert strong','ca. '+fmt(vorschlag.w.b*vorschlag.h)+' m²'); text('.wm-wert span',massText({b:vorschlag.w.b,h:vorschlag.h}));}
    else if(eb&&schritt>=2){text('.wm-wert strong',fmt(Math.max(0,eb.b*h-lm))+' m²'); text('.wm-wert span',massText({b:eb.b,h})+(lm?`, ${fmt(lm)} m² abgezogen`:''));}
    else if(eb){text('.wm-wert strong',fmt(eb.b,2)+' m'); text('.wm-wert span','Breite');}
    else {text('.wm-wert strong',''); text('.wm-wert span','');}
    knopf('punkt').hidden=schritt===3&&!lochModus; knopf('punkt').disabled=!ziel; knopf('wand').hidden=!(schritt===0&&vorschlag);
    knopf('fertig').hidden=knopf('loch').hidden=!(schritt===3&&!lochModus); knopf('zurueck').hidden=schritt===0;
    /* Zeichnen */
    for(const sicht of lage.views){const vp=ebn.getViewport(sicht); gl.viewport(vp.x,vp.y,vp.width,vp.height);
      const P=sicht.projectionMatrix, M=sicht.transform.inverse.matrix, cl=p=>mal(P,mal(M,p));
      const fl=(ps,f)=>{const c=schneiden(ps.map(cl)), d=[]; for(let i=2;i<c.length;i++) d.push(...c[0],...c[i-1],...c[i]); mal3(d,f);};
      const li=(p,q,f,px=5)=>{const c=schneiden([cl(p),cl(q)]).slice(0,2); if(c.length<2) return; const [A,B]=c, ax=A[0]/A[3],ay=A[1]/A[3],bx=B[0]/B[3],by=B[1]/B[3], dx=(bx-ax)*vp.width,dy=(by-ay)*vp.height,l=Math.hypot(dx,dy)||1, nx=-dy/l*px/vp.width*1.5, ny=dx/l*px/vp.height*1.5;
        const e=(x,y)=>[x,y,0,1]; mal3([...e(ax+nx,ay+ny),...e(ax-nx,ay-ny),...e(bx+nx,by+ny),...e(bx+nx,by+ny),...e(ax-nx,ay-ny),...e(bx-nx,by-ny)],f);};
      const um=(ps,f)=>ps.forEach((p,i)=>li(p,ps[(i+1)%ps.length],f));
      const GR=[.2,.78,.42,.28], GL=[.75,1,.83,1], WS=[1,1,1,1], OR=[1,.62,.25,.4], OL=[1,.75,.45,1];
      if(schritt===0&&vorschlag){const e=wandEckenAR(vorschlag.w,vorschlag.h); fl(e,GR); um(e,GL);}
      if(schritt===1&&eb) li(eb.a,V.add(eb.a,eb.u,eb.b),WS);
      if(schritt>=2){const e=wandEckenAR(ebene,Math.max(h,.01)); fl(e,GR); um(e,GL);}
      loecher.forEach(([p,q])=>{const e=rechteck(p,q); fl(e,OR); um(e,OL);});
      if(lochStart&&ziel){const e=rechteck(lochStart,klemm(inWand(ziel))); fl(e,OR); um(e,OL);}}
  };
  ses.requestAnimationFrame(bild3);
}
})();
