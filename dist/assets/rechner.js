/* Holzbaurechner – Rechner-Engine. Jede Seite bindet ihn über <div data-rechner="carport"></div> ein. */
(function(){
const PREISE=((typeof window!=="undefined"&&window.HOLZPREISE)||{}).hoelzer||{};
const fmt=(n,d=2)=>n.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});
const cm=n=>fmt(n,1).replace(',0','');
const eur=(n,st=10)=>(Math.round(n/st)*st).toLocaleString('de-DE')+' €';
const pick=(t,v)=>{for(const [m,d] of t) if(v<=m) return d; return t[t.length-1][1];};
const piece=(name,b,h,len,qty)=>({name,b,h,len,qty,vol:b/100*h/100*len*qty});
const DEG=Math.PI/180;
/* Bauteil mit unterschiedlichen Längen (z. B. Äste eines Latten-Baums): lens = Einzellängen in m */
const pieceVar=(name,b,h,lens)=>{const sum=lens.reduce((a,x)=>a+x,0), mx=Math.max(...lens), mn=Math.min(...lens);
  return {name,b,h,len:sum/lens.length,qty:lens.length,vol:b/100*h/100*sum,lens,
    lenLabel:Math.abs(mx-mn)<.005?null:`${fmt(mn)} bis ${fmt(mx)} m`};};
/* Plattenware und Zubehör, das nicht nach m³ gerechnet wird */
const extra=(label,menge,cost,est=true)=>({label,menge,cost,est});
const PLATTE={b:2.5,h:1.25};
const platten=(m2)=>Math.ceil(m2*1.1/(PLATTE.b*PLATTE.h)-1e-9);
/* Wie viele Handelslängen braucht man für alle Zuschnitte? (einfaches Packen, 5 mm Sägeschnitt) */
function stangen(lens){
  const pack=L=>{const bins=[];
    [...lens].sort((a,b)=>b-a).forEach(l=>{const i=bins.findIndex(r=>r>=l+.005); if(i>=0) bins[i]-=l+.005; else bins.push(L-l-.005);});
    return {n:bins.length,L};};
  const mx=Math.max(...lens), cand=[2,2.5,3].filter(x=>x>=mx+.01);
  if(!cand.length) return pack([4,5,6].find(x=>x>=mx+.01)||Math.ceil(mx+.01));
  return cand.map(pack).sort((a,b)=>a.n*a.L-b.n*b.L||a.L-b.L)[0];
}
/* Rechteck entlang einer Strecke (für schräge Latten in Ansichten) */
function strip(x1,y1,x2,y2,w){const dx=x2-x1,dy=y2-y1,l=Math.hypot(dx,dy),nx=-dy/l*w/2,ny=dx/l*w/2;
  return [[x1+nx,y1+ny],[x2+nx,y2+ny],[x2-nx,y2-ny],[x1-nx,y1-ny]];}

/* Richtwert-Tabellen [max. Spannweite in m, [Breite, Höhe] in cm]. Fachlich prüfen lassen! */
const T_PFETTE=[[2.5,[12,16]],[3.2,[12,20]],[4,[12,24]],[99,[14,28]]];
const T_SPARREN=[[2.4,[8,16]],[3,[8,18]],[3.6,[8,20]],[4.4,[8,24]],[99,[10,24]]];
/* Hinweis zur Option Schneelast: nennt nur, was gegenüber der Rechnung ohne Option größer wird.
   a = Pfostenabstand, span = Sparrenspannweite (m), pf/sp = gewählte Querschnitte mit Option */
function schneeHinweis(a,span,pf,sp){
  const pf0=pick(T_PFETTE,a), sp0=pick(T_SPARREN,span), mehr=(x,y)=>x[0]*x[1]>y[0]*y[1];
  const p=mehr(pf,pf0), s=mehr(sp,sp0), ende=sp0===T_SPARREN[T_SPARREN.length-1][1];
  const t=p&&s?'Größere Querschnitte für hohe Schneelast: Pfosten, Pfette und Sparren.'
    :p?'Größere Querschnitte für hohe Schneelast: Pfosten und Pfette. Die Sparren bleiben gleich.'
    :s?'Größere Querschnitte für hohe Schneelast: Pfosten und Sparren. Die Pfette bleibt gleich.'
    :'Größere Querschnitte für hohe Schneelast: nur die Pfosten. Pfette und Sparren bleiben gleich.';
  return t+(ende?' Bei dieser Sparrenspannweite muss ein Statiker die Querschnitte festlegen.':' Ob das reicht, muss ein Statiker prüfen.');
}

const PROJECTS={
  carport:{
    label:'Carport',
    fields:[
      {id:'L',label:'Dachlänge',unit:'m',min:3,max:10,step:.1,value:5.6},
      {id:'B',label:'Dachbreite',unit:'m',min:2.5,max:6.5,step:.1,value:3.4},
      {id:'H',label:'Pfostenhöhe',unit:'m',min:2,max:3,step:.05,value:2.3},
      {id:'A',label:'Pfostenabstand max.',unit:'m',min:1.5,max:4,step:.1,value:2.5}
    ],
    woods:['kvh','bsh','laerche','douglasie'], option:'Hohe Schneelast (Alpenraum, höhere Lagen)',
    calc(v,snow){
      const f=snow?1.25:1, o=.3;
      const inner=v.L-2*o, n=Math.ceil(inner/v.A-1e-9)+1, a=inner/(n-1), span=v.B-2*o;
      const post=snow?[14,14]:[12,12];
      const pf=pick(T_PFETTE,a*f), sp=pick(T_SPARREN,span*f);
      const ns=Math.ceil(v.L/.7)+1, nk=4*(n-1);
      const pieces=[
        piece('Pfosten',post[0],post[1],v.H,2*n),
        piece('Pfetten',pf[0],pf[1],v.L,2),
        piece('Sparren',sp[0],sp[1],v.B,ns),
        piece('Kopfbänder',10,10,.9,nk)
      ];
      const sGap=(v.L-sp[0]/100)/(ns-1);
      const it=[{k:'outline',x:0,y:0,w:v.L,h:v.B}];
      for(let i=0;i<ns;i++) it.push({k:'beam',x:i*sGap,y:0,w:sp[0]/100,h:v.B});
      const pw=pf[0]/100, pp=post[0]/100;
      it.push({k:'beam',x:0,y:o-pw/2,w:v.L,h:pw},{k:'beam',x:0,y:v.B-o-pw/2,w:v.L,h:pw});
      for(let i=0;i<n;i++){const x=o+i*a-pp/2; it.push({k:'post',x,y:o-pp/2,w:pp,h:pp},{k:'post',x,y:v.B-o-pp/2,w:pp,h:pp});}
      const durchH=v.H+pf[1]/100, durchB=span-pp;
      return {pieces,summary:[[`${fmt(v.L*v.B,1)} m²`,'Dachfläche'],[`${fmt(durchB)} m`,'Durchfahrtsbreite'],[`${fmt(durchH)} m`,'Lichte Höhe'],[String(2*n),'Pfosten']],hw:2*n*30+ns*2*5+nk*3+60,hwLabel:'H-Anker, Sparrenpfettenanker, Schrauben',
        notes:[`${2*n} Pfosten mit ${fmt(a)} m Achsabstand, ${ns} Sparren mit rund ${Math.round(sGap*100)} cm Abstand.`,
          snow?schneeHinweis(a,span,pf,sp):'Im Alpenraum und in höheren Lagen die Option für hohe Schneelast aktivieren.',
          'Dacheindeckung, Fundamente und Regenrinne sind nicht enthalten.'],
        plan:{w:v.L,h:v.B,items:it},
        side:(()=>{
          const pfh=pf[1]/100, sw=sp[0]/100, sh=sp[1]/100, zP=v.H+pfh, bw=.1, d=Math.min(.9/Math.SQRT2-bw*Math.SQRT2,(a-pp)*.35);
          const s2=[];
          for(let i=0;i<n;i++){const cx=o+i*a;
            if(i<n-1) s2.push(kopfband(cx+pp/2,v.H,d,bw,1));
            if(i>0) s2.push(kopfband(cx-pp/2,v.H,d,bw,-1));
            s2.push({k:'post',x:cx-pp/2,z:0,w:pp,h:v.H});}
          s2.push({k:'beam',x:0,z:v.H,w:v.L,h:pfh});
          for(let i=0;i<ns;i++) s2.push({k:'beam',x:i*sGap,z:zP,w:sw,h:sh});
          return {w:v.L,zTop:zP+sh,items:s2,right:v.H};
        })(),
        /* 3D: x = Länge, y = Breite, z = Höhe (m) */
        model:()=>{
          const pfh=pf[1]/100, sw=sp[0]/100, sh=sp[1]/100, zP=v.H+pfh, bw=.1, d=Math.min(.9/Math.SQRT2-bw*Math.SQRT2,(a-pp)*.35), M=[];
          [o,v.B-o].forEach(y=>{
            for(let i=0;i<n;i++){const cx=o+i*a;
              M.push({n:'Pfosten',c:'post',box:[cx-pp/2,y-pp/2,0,cx+pp/2,y+pp/2,v.H]});
              if(i<n-1) M.push({n:'Kopfbänder',c:'brace',prism:{plane:'xz',pts:kopfband(cx+pp/2,v.H,d,bw,1).pts,at:y-bw/2,t:bw}});
              if(i>0) M.push({n:'Kopfbänder',c:'brace',prism:{plane:'xz',pts:kopfband(cx-pp/2,v.H,d,bw,-1).pts,at:y-bw/2,t:bw}});}
            M.push({n:'Pfetten',c:'purlin',box:[0,y-pw/2,v.H,v.L,y+pw/2,zP]});
          });
          for(let i=0;i<ns;i++) M.push({n:'Sparren',c:'rafter',box:[i*sGap,0,zP,i*sGap+sw,v.B,zP+sh]});
          M.push({n:'Dacheindeckung (nicht in der Liste)',c:'glass',hull:1,box:[0,0,zP+sh,v.L,v.B,zP+sh+.02]});
          return {parts:M,hull:'Dacheindeckung zeigen',person:[v.L/2,v.B/2],front:'x'};
        }};
    }
  },
  terrassendach:{
    label:'Terrassenüberdachung',
    fields:[
      {id:'W',label:'Breite an der Hauswand',unit:'m',min:2,max:10,step:.1,value:4},
      {id:'D',label:'Tiefe (Ausladung)',unit:'m',min:1.5,max:5,step:.1,value:3},
      {id:'H',label:'Pfostenhöhe vorne',unit:'m',min:2,max:3,step:.05,value:2.3},
      {id:'A',label:'Pfostenabstand max.',unit:'m',min:1.5,max:4,step:.1,value:3}
    ],
    woods:['bsh','kvh','douglasie','laerche'], option:'Hohe Schneelast (Alpenraum, höhere Lagen)',
    calc(v,snow){
      const f=snow?1.25:1, o=.3;
      const inner=v.W-2*o, n=Math.ceil(inner/v.A-1e-9)+1, a=inner/(n-1);
      const span=v.D-o, slope=1.01; // ca. 8° Neigung
      const post=snow?[14,14]:[12,12];
      const pf=pick(T_PFETTE,a*f), sp=pick(T_SPARREN,span*f);
      const ns=Math.ceil(v.W/.7)+1, nk=2*(n-1);
      const pieces=[
        piece('Pfosten',post[0],post[1],v.H,n),
        piece('Pfette vorne',pf[0],pf[1],v.W,1),
        piece('Wandbalken',8,16,v.W,1),
        piece('Sparren',sp[0],sp[1],v.D*slope,ns),
        piece('Kopfbänder',10,10,.9,nk)
      ];
      const sGap=(v.W-sp[0]/100)/(ns-1);
      const it=[{k:'wall',x:0,y:-.12,w:v.W,h:.12},{k:'outline',x:0,y:0,w:v.W,h:v.D}];
      for(let i=0;i<ns;i++) it.push({k:'beam',x:i*sGap,y:0,w:sp[0]/100,h:v.D});
      const pw=pf[0]/100, pp=post[0]/100;
      it.push({k:'beam',x:0,y:0,w:v.W,h:.08},{k:'beam',x:0,y:v.D-o-pw/2,w:v.W,h:pw});
      for(let i=0;i<n;i++) it.push({k:'post',x:o+i*a-pp/2,y:v.D-o-pp/2,w:pp,h:pp});
      const anker=Math.ceil(v.W/.8)+1;
      const wandH=v.H+pf[1]/100+Math.tan(Math.acos(1/slope))*(v.D-o-.08);
      return {pieces,summary:[[`${fmt(v.W*v.D,1)} m²`,'Dachfläche'],['ca. 8°','Dachneigung'],[`${fmt(wandH)} m`,'Oberkante Wandbalken'],[String(n),'Pfosten']],hw:n*30+ns*2*5+nk*3+anker*8+60,hwLabel:'Pfostenträger, Wandanker, Sparrenpfettenanker, Schrauben',
        notes:[`${n} Pfosten mit ${fmt(a)} m Achsabstand, ${ns} Sparren mit rund ${Math.round(sGap*100)} cm Abstand.`,
          'Sparrenlänge mit etwa 8° Dachneigung gerechnet.',
          snow?schneeHinweis(a,span,pf,sp):'Im Alpenraum und in höheren Lagen die Option für hohe Schneelast aktivieren.',
          'Die Befestigung an der Hauswand hängt vom Mauerwerk ab. Eindeckung und Fundamente sind nicht enthalten.'],
        plan:{w:v.W,h:v.D,items:it,top:-.12},
        side:(()=>{
          const pfh=pf[1]/100, sh=sp[1]/100, tn=Math.tan(Math.acos(1/slope)), xp=v.D-o;
          const zb=x=>v.H+pfh+tn*(xp-x), sv=sh*slope, top=zb(0)+sv;
          return {w:v.D,x0:-.22,zTop:top+.25,right:v.H,left:top,wallLabel:true,items:[
            {k:'wall',x:-.22,z:0,w:.22,h:top+.25},
            {k:'post',x:xp-pp/2,z:0,w:pp,h:v.H},
            {k:'beam',x:xp-pw/2,z:v.H,w:pw,h:pfh},
            {k:'beam',x:0,z:zb(.08)-.16,w:.08,h:.16},
            {k:'beam',pts:[[0,zb(0)],[v.D,zb(v.D)],[v.D,zb(v.D)+sv],[0,zb(0)+sv]]}
          ]};
        })(),
        /* 3D: x = entlang der Hauswand, y = Abstand von der Wand, z = Höhe (m) */
        model:()=>{
          const pfh=pf[1]/100, sw=sp[0]/100, sh=sp[1]/100, tn=Math.tan(Math.acos(1/slope)), xp=v.D-o;
          const zb=y=>v.H+pfh+tn*(xp-y), sv=sh*slope, top=zb(0)+sv, bw=.1, d=Math.min(.9/Math.SQRT2-bw*Math.SQRT2,(a-pp)*.35), M=[];
          M.push({n:'Hauswand',c:'wall',env:1,box:[-.4,-.3,0,v.W+.4,0,top+.4]});
          for(let i=0;i<n;i++){const cx=o+i*a;
            M.push({n:'Pfosten',c:'post',box:[cx-pp/2,xp-pp/2,0,cx+pp/2,xp+pp/2,v.H]});
            if(i<n-1) M.push({n:'Kopfbänder',c:'brace',prism:{plane:'xz',pts:kopfband(cx+pp/2,v.H,d,bw,1).pts,at:xp-bw/2,t:bw}});
            if(i>0) M.push({n:'Kopfbänder',c:'brace',prism:{plane:'xz',pts:kopfband(cx-pp/2,v.H,d,bw,-1).pts,at:xp-bw/2,t:bw}});}
          M.push({n:'Pfette vorne',c:'purlin',box:[0,xp-pw/2,v.H,v.W,xp+pw/2,v.H+pfh]},
            {n:'Wandbalken',c:'plate',box:[0,0,zb(.08)-.16,v.W,.08,zb(.08)]});
          const rp=[[0,zb(0)],[v.D,zb(v.D)],[v.D,zb(v.D)+sv],[0,zb(0)+sv]];
          for(let i=0;i<ns;i++) M.push({n:'Sparren',c:'rafter',prism:{plane:'yz',pts:rp,at:i*sGap,t:sw}});
          M.push({n:'Dacheindeckung (nicht in der Liste)',c:'glass',hull:1,prism:{plane:'yz',pts:[[0,zb(0)+sv],[v.D,zb(v.D)+sv],[v.D,zb(v.D)+sv+.02],[0,zb(0)+sv+.02]],at:0,t:v.W}});
          return {parts:M,hull:'Dacheindeckung zeigen',person:[o+a/2,Math.max(.6,v.D*.3)]};
        }};
    }
  },
  hochbeet:{
    label:'Hochbeet',
    fields:[
      {id:'L',label:'Länge',unit:'m',min:.8,max:4,step:.1,value:2},
      {id:'B',label:'Breite',unit:'m',min:.5,max:1.5,step:.1,value:.8},
      {id:'H',label:'Höhe',unit:'m',min:.3,max:1.2,step:.05,value:.8}
    ],
    woods:['laerche','douglasie','kdi'],
    calc(v){
      const t=2.8, bw=14.5, tm=t/100;
      const rows=Math.ceil(v.H*100/bw-1e-9), hAct=rows*bw/100;
      const mid=v.L>1.6?Math.ceil(v.L/1.5)-1:0;
      const pieces=[
        piece('Bretter Längsseite',t,bw,v.L,rows*2),
        piece('Bretter Stirnseite',t,bw,v.B-2*tm,rows*2),
        piece('Eckpfosten',7,7,hAct,4)
      ];
      if(mid) pieces.push(piece('Mittelpfosten',7,7,hAct,mid*2),piece('Querstreben',4,6,v.B-2*tm,mid));
      const it=[{k:'outline',x:0,y:0,w:v.L,h:v.B},
        {k:'board',x:0,y:0,w:v.L,h:tm},{k:'board',x:0,y:v.B-tm,w:v.L,h:tm},
        {k:'board',x:0,y:tm,w:tm,h:v.B-2*tm},{k:'board',x:v.L-tm,y:tm,w:tm,h:v.B-2*tm}];
      const p=.07;
      [[tm,tm],[v.L-tm-p,tm],[tm,v.B-tm-p],[v.L-tm-p,v.B-tm-p]].forEach(([x,y])=>it.push({k:'post',x,y,w:p,h:p}));
      for(let i=1;i<=mid;i++){const x=i*v.L/(mid+1)-p/2;
        it.push({k:'post',x,y:tm,w:p,h:p},{k:'post',x,y:v.B-tm-p,w:p,h:p},{k:'hidden',x:x+p/2-.02,y:tm+p,w:.04,h:v.B-2*tm-2*p});}
      /* Füllmenge: Innenraum zwischen den Brettern; obenauf 25 cm Hochbeeterde, darunter Äste, Laub und Kompost */
      const fill=Math.round((v.L-2*tm)*(v.B-2*tm)*hAct*1000/10)*10, top=Math.round((v.L-2*tm)*(v.B-2*tm)*Math.min(.25,hAct)*1000/10)*10;
      return {pieces,hw:25+rows*6,hwLabel:'Schrauben und Winkel',
        summary:[[`${fmt(fill,0)} l`,'Füllmenge'],[`${fmt(top,0)} l`,'davon Hochbeeterde (oberste 25 cm)'],[`${Math.ceil(top/40)}`,'Säcke Erde à 40 l']],
        notes:[`${rows} Bretterlagen à 14,5 cm ergeben ${fmt(hAct)} m Höhe.`,'Noppenfolie, Wühlmausgitter und Befüllung sind nicht enthalten.'],
        plan:{w:v.L,h:v.B,items:it},
        side:(()=>{
          const s2=[], b=bw/100;
          for(let r=0;r<rows;r++) s2.push({k:'board',x:0,z:r*b,w:v.L,h:b});
          const xs=[tm,v.L-tm-p];
          for(let i=1;i<=mid;i++) xs.push(i*v.L/(mid+1)-p/2);
          xs.forEach(x=>s2.push({k:'hidden',x,z:0,w:p,h:hAct}));
          return {w:v.L,zTop:hAct,items:s2};
        })(),
        /* 3D: x = Länge, y = Breite, z = Höhe (m) */
        model:()=>{
          const M=[], b=bw/100, B=(n,c,box,more)=>M.push(Object.assign({n,c,box},more||{}));
          for(let r=0;r<rows;r++){const z0=r*b, z1=(r+1)*b-.004;
            B('Bretter Längsseite','board',[0,0,z0,v.L,tm,z1]); B('Bretter Längsseite','board',[0,v.B-tm,z0,v.L,v.B,z1]);
            B('Bretter Stirnseite','plate',[0,tm,z0,tm,v.B-tm,z1]); B('Bretter Stirnseite','plate',[v.L-tm,tm,z0,v.L,v.B-tm,z1]);}
          [[tm,tm],[v.L-tm-p,tm],[tm,v.B-tm-p],[v.L-tm-p,v.B-tm-p]].forEach(([x,y])=>B('Eckpfosten','post',[x,y,0,x+p,y+p,hAct]));
          for(let i=1;i<=mid;i++){const x=i*v.L/(mid+1)-p/2;
            B('Mittelpfosten','post',[x,tm,0,x+p,tm+p,hAct]); B('Mittelpfosten','post',[x,v.B-tm-p,0,x+p,v.B-tm,hAct]);
            B('Querstreben','brace',[x+p/2-.02,tm,hAct-.07,x+p/2+.02,v.B-tm,hAct-.01]);}
          B('Erde (nicht in der Liste)','soil',[tm+.002,tm+.002,0,v.L-tm-.002,v.B-tm-.002,hAct-.08],{hull:1});
          return {parts:M,hull:'Erde zeigen',person:[v.L+.6,v.B/2]};
        }};
    }
  },
  tisch:{
    label:'Tisch',
    fields:[
      {id:'L',label:'Länge',unit:'m',min:.6,max:3,step:.05,value:1.8},
      {id:'B',label:'Breite',unit:'m',min:.5,max:1.2,step:.05,value:.85},
      {id:'H',label:'Höhe',unit:'m',min:.4,max:1.05,step:.01,value:.75}
    ],
    woods:['fichte','eiche','laerche'], postLabel:'Beine',
    calc(v){
      const t=v.L>2?4:2.8, bw=14, n=Math.max(2,Math.round(v.B*100/bw)), bAct=n*bw/100;
      const inset=.1, leg=.08, nq=Math.max(2,Math.ceil(v.L/.6));
      const pieces=[
        piece('Plattenbretter',t,bw,v.L,n),
        piece('Beine',8,8,v.H-t/100,4),
        piece('Zarge lang',4,10,v.L-2*inset-2*leg,2),
        piece('Zarge kurz',4,10,bAct-2*inset-2*leg,2),
        piece('Gratleisten',2.8,6,bAct-.1,nq)
      ];
      const it=[];
      for(let i=0;i<n;i++) it.push({k:'board',x:0,y:i*bw/100,w:v.L,h:bw/100});
      [[inset,inset],[v.L-inset-leg,inset],[inset,bAct-inset-leg],[v.L-inset-leg,bAct-inset-leg]].forEach(([x,y])=>it.push({k:'hidden',x,y,w:leg,h:leg}));
      it.push({k:'hidden',x:inset+leg,y:inset,w:v.L-2*inset-2*leg,h:.04},{k:'hidden',x:inset+leg,y:bAct-inset-.04,w:v.L-2*inset-2*leg,h:.04});
      /* Sitzplätze: 60 cm Tischkante pro Person an den Längsseiten, an den Stirnseiten je 1 Platz ab 80 cm Breite */
      const seats=2*Math.max(1,Math.floor((v.L-.1)/.6))+(bAct>=.8&&v.L>=1.4?2:0);
      return {pieces,hw:20+nq*2,hwLabel:'Schrauben, Dübel, Tischplattenhalter',
        summary:[[`${cm(v.L*100)} × ${cm(Math.round(bAct*100))} cm`,'Tischplatte'],[`ca. ${seats}`,'Sitzplätze'],[`${cm(t*10)} mm`,'Plattenstärke']],
        model:()=>{
          const M=[], tp=t/100, zu=v.H-tp, B=(n,c,box)=>M.push({n,c,box});
          for(let i=0;i<n;i++) B('Plattenbretter','board',[0,i*bw/100,zu,v.L,(i+1)*bw/100-.002,v.H]);
          [[inset,inset],[v.L-inset-leg,inset],[inset,bAct-inset-leg],[v.L-inset-leg,bAct-inset-leg]].forEach(([x,y])=>B('Beine','post',[x,y,0,x+leg,y+leg,zu]));
          B('Zarge lang','purlin',[inset+leg,inset,zu-.1,v.L-inset-leg,inset+.04,zu]); B('Zarge lang','purlin',[inset+leg,bAct-inset-.04,zu-.1,v.L-inset-leg,bAct-inset,zu]);
          B('Zarge kurz','purlin',[inset,inset+leg,zu-.1,inset+.04,bAct-inset-leg,zu]); B('Zarge kurz','purlin',[v.L-inset-.04,inset+leg,zu-.1,v.L-inset,bAct-inset-leg,zu]);
          for(let i=0;i<nq;i++){const x=inset+.04+(i+.5)*(v.L-2*inset-.08)/nq-.03; B('Gratleisten','brace',[x,inset+.04,zu-.028,x+.06,bAct-inset-.04,zu]);}
          return {parts:M,person:[v.L+.55,bAct/2]};
        },
        notes:[`${n} Bretter à 14 cm ergeben ${fmt(bAct)} m Plattenbreite.`, t===4?'Ab 2 m Länge mit 4 cm starker Platte gerechnet.':'Platte mit 2,8 cm Stärke gerechnet.','Öl, Lack und Leim sind nicht enthalten.'],
        plan:{w:v.L,h:bAct,items:it},
        side:(()=>{
          const tp=t/100, zu=v.H-tp;
          return {w:v.L,zTop:v.H,items:[
            {k:'board',x:0,z:zu,w:v.L,h:tp},
            {k:'beam',x:inset+leg,z:zu-.1,w:v.L-2*inset-2*leg,h:.1},
            {k:'post',x:inset,z:0,w:leg,h:zu},
            {k:'post',x:v.L-inset-leg,z:0,w:leg,h:zu}
          ]};
        })()};
    }
  },
  gartenzaun:{
    label:'Gartenzaun',
    fields:[
      {id:'L',label:'Zaunlänge',unit:'m',min:2,max:60,step:.5,value:10},
      {id:'H',label:'Zaunhöhe',unit:'m',min:.6,max:2,step:.05,value:1.2},
      {id:'A',label:'Pfostenabstand max.',unit:'m',min:1.2,max:2.5,step:.1,value:2},
      {id:'S',label:'Abstand zwischen den Latten',unit:'cm',min:1,max:12,step:.5,value:4}
    ],
    woods:['laerche','douglasie','kdi'],
    calc(v){
      const n=Math.ceil(v.L/v.A-1e-9)+1, a=v.L/(n-1), pp=.09, lb=7, lt=2.2, gap=v.S/100;
      const rows=v.H>1.3?3:2, nl=Math.floor((v.L+gap)/(lb/100+gap));
      const lh=v.H-.1;
      const pieces=[
        piece('Pfosten',9,9,v.H,n),
        piece('Querriegel',4.5,7,a,rows*(n-1)),
        piece('Zaunlatten',lt,lb,lh,nl)
      ];
      /* Ansicht: Ausschnitt mit höchstens zwei Feldern */
      const f=Math.min(2,n-1), w=f*a, it=[];
      for(let i=0;i<=f;i++) it.push({k:'post',x:i*a-pp/2,z:0,w:pp,h:v.H});
      const rz=rows===3?[.25,(v.H-.07)/2,v.H-.32]:[.25,v.H-.32];
      rz.forEach(z=>it.push({k:'beam',x:-pp/2,z,w:w+pp,h:.07}));
      for(let x=0;x+lb/100<=w+1e-9;x+=lb/100+gap) it.push({k:'board',x,z:.05,w:lb/100,h:lh});
      return {pieces,summary:[[String(n),'Pfosten'],[String(n-1),'Felder'],[String(nl),'Zaunlatten'],[`${fmt(v.L*v.H,1)} m²`,'Zaunfläche']],hw:n*22+nl*rows*2*.12+20,hwLabel:'H-Anker, Pfostenkappen, Schrauben',
        notes:[`${n} Pfosten mit ${fmt(a)} m Achsabstand, ${nl} Latten à ${lb} cm mit ${cm(v.S)} cm Abstand.`,
          `${rows} Querriegel pro Feld${rows===3?' (ab 1,30 m Höhe)':''}. Die Latten enden 5 cm über dem Boden und 5 cm unter dem Pfostenkopf.`,
          'Pfosten auf H-Anker mit Punktfundament gerechnet. Beton für die Fundamente ist nicht enthalten.'],
        side:{title:'Ansicht',w,x0:-.08,zTop:v.H,items:it,topLabel:f<n-1?`Ausschnitt: ${f} von ${n-1} Feldern à ${fmt(a)} m`:null},
        /* 3D: Zaun entlang x, Pfostenmitte bei y = 0, Latten auf der Seite y > 0 */
        model:()=>{
          const M=[], h=pp/2, B=(n,c,box)=>M.push({n,c,box});
          for(let i=0;i<n;i++){const x=i*a; B('Pfosten','post',[x-h,-h,0,x+h,h,v.H]);}
          rz.forEach(z=>{for(let i=0;i<n-1;i++) B('Querriegel','plate',[i*a+h,h,z,(i+1)*a-h,h+.045,z+.07]);});
          for(let i=0;i<nl;i++){const x=-h+.01+i*(lb/100+gap); if(x+lb/100>v.L+h) break; B('Zaunlatten','board',[x,h+.045,.05,x+lb/100,h+.045+lt/100,.05+lh]);}
          return {parts:M,person:[Math.min(v.L/2,2.5),1]};
        }};
    }
  },
  holzterrasse:{
    label:'Holzterrasse',
    postLabel:'Auflager (Stelzlager)',
    fields:[
      {id:'L',label:'Länge in Dielenrichtung',unit:'m',min:1,max:12,step:.1,value:4},
      {id:'B',label:'Breite quer zu den Dielen',unit:'m',min:1,max:10,step:.1,value:3},
      {id:'D',label:'Dielenbreite',unit:'cm',min:9,max:20,step:.5,value:14.5},
      {id:'U',label:'Abstand der Unterkonstruktion',unit:'cm',min:30,max:60,step:1,value:50}
    ],
    woods:['laerche','douglasie','kdi'],
    calc(v){
      const fuge=.7, td=2.8, nd=Math.ceil(v.B*100/(v.D+fuge)-1e-9);
      const uk=terrassenUK(v.L,v.B,v.U/100,.6,false);
      const pieces=[piece('Terrassendielen',td,v.D,v.L,nd),...uk.pieces];
      const it=[];
      for(let i=0;i<nd;i++){const y=i*(v.D+fuge)/100; it.push({k:'board',x:0,y,w:v.L,h:Math.min(v.D/100,v.B-y)});}
      uk.xs.forEach(x=>it.push({k:'hidden',x:x-.0225,y:0,w:.045,h:v.B}));
      const screws=nd*uk.nu*2;
      return {pieces,summary:[[`${fmt(v.L*v.B,1)} m²`,'Fläche'],[String(nd),'Dielen'],[String(uk.pads),'Stelzlager'],[`ca. ${Math.round(screws/10)*10}`,'Edelstahlschrauben']],hw:screws*.12+uk.pads*3.5+25,hwLabel:'Edelstahlschrauben, Stelzlager, Abstandhalter',
        notes:[`${nd} Dielen mit ${cm(fuge*10)} mm Fuge, ${uk.nu} Hölzer Unterkonstruktion mit ${Math.round(uk.u*100)} cm Achsabstand, ${uk.pads} Stelzlager.`,
          `Rund ${screws} Edelstahlschrauben (2 pro Diele und Auflage).`,
          v.L>4?'Dielen über 4 m Länge werden gestoßen. Unter jedem Stoß eine doppelte Unterkonstruktion einplanen.':'Dielen quer zur Unterkonstruktion verlegen, Gefälle von 1 bis 2 % vom Haus weg.',
          'Terrassendielen werden meist pro Laufmeter oder m² verkauft. Den Preis kannst du oben anpassen oder auf der Holzpreise-Seite umrechnen.'],
        plan:{w:v.L,h:v.B,items:it},
        side:uk.side(td),
        /* 3D: x = Dielenrichtung, y = quer, z = Höhe (m) */
        model:()=>{
          const M=[], z1=.04+.07, B=(n,c,box)=>M.push({n,c,box});
          uk.padPos.forEach(([x,y])=>B('Stelzlager','pad',[x-.05,y-.05,0,x+.05,y+.05,.04]));
          uk.xs.forEach(x=>B('Unterkonstruktion','plate',[x-.0225,0,.04,x+.0225,v.B,z1]));
          for(let i=0;i<nd;i++){const y=i*(v.D+fuge)/100, w=Math.min(v.D/100,v.B-y); B('Terrassendielen','board',[0,y,z1,v.L,y+w,z1+td/100]);}
          return {parts:M,person:[v.L*.6,v.B*.5,z1+td/100]};
        }};
    }
  },
  unterkonstruktion:{
    label:'Unterkonstruktion',
    postLabel:'Auflager (Stelzlager)',
    fields:[
      {id:'L',label:'Länge in Dielenrichtung',unit:'m',min:1,max:12,step:.1,value:4},
      {id:'B',label:'Breite quer zu den Dielen',unit:'m',min:1,max:10,step:.1,value:3},
      {id:'U',label:'Achsabstand der Hölzer',unit:'cm',min:30,max:60,step:1,value:50},
      {id:'A',label:'Abstand der Auflager',unit:'cm',min:40,max:100,step:5,value:60}
    ],
    woods:['laerche','douglasie','kdi'],
    option:'Kreuzlage mit Grundhölzern (für unebenen Untergrund)',
    calc(v,kreuz){
      const uk=terrassenUK(v.L,v.B,v.U/100,v.A/100,kreuz);
      const it=[];
      if(kreuz) uk.ys.forEach(y=>it.push({k:'beam',x:0,y:y-.035,w:v.L,h:.07}));
      uk.xs.forEach(x=>it.push({k:'beam',x:x-.0225,y:0,w:.045,h:v.B}));
      uk.padPos.forEach(([x,y])=>it.push({k:'post',x:x-.05,y:y-.05,w:.1,h:.1}));
      return {pieces:uk.pieces,hw:uk.pads*3.5+(kreuz?uk.nu*uk.ys.length*2*.12:0)+15,hwLabel:kreuz?'Stelzlager, Schrauben':'Stelzlager',
        notes:[`${uk.nu} Hölzer mit ${Math.round(uk.u*100)} cm Achsabstand${kreuz?`, darunter ${uk.ys.length} Grundhölzer`:''}, ${uk.pads} Stelzlager.`,
          'Für Holzdielen mit 2,5 bis 2,8 cm Stärke sind 50 cm Achsabstand üblich. Bei WPC- oder dünnen Dielen gilt meist 40 cm, maßgeblich ist die Herstellerangabe.',
          kreuz?'Die Grundhölzer liegen auf Stelzlagern im Abstand von 1 m, die Hölzer darüber spannen zwischen den Grundhölzern.':'Hölzer nie direkt auf Erde legen. Darunter Unkrautvlies und Splitt, Gefälle von 1 bis 2 % vom Haus weg.'],
        summary:[[`${fmt(v.L*v.B,1)} m²`,'Fläche'],[String(uk.nu),'Hölzer'],[String(uk.pads),'Stelzlager'],[`${Math.round(uk.u*100)} cm`,'Achsabstand']],
        plan:{w:v.L,h:v.B,items:it},
        side:uk.side(0),
        /* 3D: x = Dielenrichtung, y = quer, z = Höhe (m) */
        model:()=>{
          const M=[], gh=kreuz?.07:0, z1=.04+gh, B=(n,c,box)=>M.push({n,c,box});
          uk.padPos.forEach(([x,y])=>B('Stelzlager','pad',[x-.05,y-.05,0,x+.05,y+.05,.04]));
          if(kreuz) uk.ys.forEach(y=>B('Grundhölzer','plate',[0,y-.035,.04,v.L,y+.035,z1]));
          uk.xs.forEach(x=>B('Unterkonstruktion','board',[x-.0225,0,z1,x+.0225,v.B,z1+.07]));
          return {parts:M,person:[v.L+.6,v.B/2]};
        }};
    }
  }
  ,
  /* ---------- Weihnachtsprojekte ---------- */
  weihnachtsbaum:{
    label:'Weihnachtsbaum aus Holz', postLabel:'Stamm und Fuß', round:1,
    fields:[
      {id:'H',label:'Höhe gesamt',unit:'m',min:.5,max:3,step:.05,value:1.6},
      {id:'B',label:'Breite unten',unit:'m',min:.3,max:2,step:.05,value:.9},
      {id:'LB',label:'Lattenbreite',unit:'cm',min:2,max:12,step:.1,value:4.8},
      {id:'S',label:'Abstand zwischen den Latten',unit:'cm',min:0,max:25,step:.5,value:5}
    ],
    woods:['fichte','kdi','laerche','douglasie'],
    option:'Zum Aufhängen an der Wand (ohne Fuß)',
    calc(v,wand){
      const lt=2.4, lb=v.LB/100, gap=v.S/100;
      const st=v.H>1.5?[4.5,7]:[3,5], sw=st[0]/100;
      const fh=wand?0:.045, F=wand?0:Math.max(.4,Math.min(1,.5*v.B+.1));
      const z0=fh+Math.min(.4,Math.max(.1,.12*v.H)), zTop=v.H-.02;
      const n=Math.max(1,Math.floor((zTop-z0+gap)/(lb+gap)+1e-9));
      const lens=[], zs=[];
      for(let i=0;i<n;i++){const zb=z0+i*(lb+gap), frac=(zb+lb/2-z0)/(v.H-z0);
        zs.push(zb); lens.push(Math.max(.06,Math.round(v.B*(1-frac)*200)/200));}
      const pieces=[pieceVar('Querlatten (Äste)',lt,v.LB,lens),piece('Stamm',st[0],st[1],v.H-fh,1)];
      if(!wand) pieces.push(piece('Fuß (Kreuz)',4.5,7,F,2));
      const bars=stangen(lens), lm=lens.reduce((a,x)=>a+x,0);
      const c=Math.max(v.B,F)/2, it=[];
      if(!wand) it.push({k:'post',x:c-F/2,z:0,w:F,h:fh});
      it.push({k:'post',x:c-sw/2,z:fh,w:sw,h:v.H-fh});
      lens.forEach((l,i)=>it.push({k:'board',x:c-l/2,z:zs[i],w:l,h:lb}));
      return {pieces,hw:n*2*.08+(wand?4:12),hwLabel:wand?'Schrauben, Aufhänger':'Schrauben, Winkel für den Fuß',
        notes:[`${n} ${n===1?'Querlatte':'Querlatten'}${v.S?` mit ${cm(v.S)} cm Abstand`:' ohne Abstand'}. Zuschnitt von unten nach oben in cm: ${lens.map(l=>cm(l*100)).join(' / ')}.${v.S?` Ein ${cm(v.S)}-cm-Klotz zwischen den Latten hält den Abstand beim Verschrauben gleich.`:''}`,
          `Zusammen ${fmt(lm,1)} Laufmeter Latte, das ${bars.n===1?'ist 1 Latte':`sind ${bars.n} Latten`} à ${cm(bars.L)} m.`,
          wand?'Der Stamm wird mit zwei Aufhängern an der Wand befestigt.':`Der Fuß ist ein Kreuz aus zwei Hölzern à ${cm(F*100)} cm, in der Mitte überblattet und verleimt. Den Stamm von unten durch die Kreuzung verschrauben und rundum mit 4 Stuhlwinkeln sichern.${v.H>2?' Bei dieser Höhe den Fuß beschweren oder den Baum zusätzlich an der Wand sichern.':''}`,
          `Für Lichter entlang jeder Latte brauchst du rund ${Math.ceil(lm)} m Lichterkette. Lichter und Deko sind nicht enthalten.`],
        side:{title:'Ansicht',w:2*c,zTop:v.H,items:it,noGround:wand}};
    }
  },
  gluehweinhuette:{
    label:'Glühweinhütte',
    fields:[
      {id:'L',label:'Breite (Front)',unit:'m',min:1.5,max:5,step:.1,value:3},
      {id:'T',label:'Tiefe',unit:'m',min:1.2,max:3,step:.1,value:2},
      {id:'H',label:'Wandhöhe',unit:'m',min:1.9,max:2.6,step:.05,value:2.2},
      {id:'N',label:'Dachneigung',unit:'°',min:15,max:45,step:1,value:25}
    ],
    woods:['kvh','douglasie','laerche','kdi'],
    option:'Mit Holzboden (OSB auf Lagerhölzern)',
    calc(v,boden){
      const p=.08, a=Math.tan(v.N*DEG), co=Math.cos(v.N*DEG), ue=.25, ug=.15;
      const nf=Math.ceil((v.L-p)/2.5-1e-9)+1, af=(v.L-p)/(nf-1), hp=v.H-.16;
      const ls=(v.T/2+ue)/co, ns=Math.ceil((v.L+2*ug-.06)/.8-1e-9)+1, sa=(v.L+2*ug-.06)/(ns-1);
      const Lo=v.L-2*p-.2, ho=Math.min(1,hp-1.0-.12), zT=1.0;
      const pf=pick(T_PFETTE,v.L-p), np=2+nf+(v.T>2.5?2:0);
      const pieces=[
        piece('Pfosten',8,8,hp,np),
        piece('Schwellen längs',8,8,v.L,2),
        piece('Schwellen und Rähm quer',8,8,v.T-2*p,4),
        piece('Rähm hinten',8,8,v.L,1),
        piece('Rähm vorne (über der Öffnung)',pf[0],pf[1],v.L,1),
        pieceVar('Riegel',6,8,[v.L-2*p,v.L-2*p,v.T-2*p,v.T-2*p]),
        piece('Sparren',6,10,ls,2*ns),
        piece('Kehlbalken',4,10,v.T/2+.1,ns),
        piece('Thekenbrett',4,30,v.L+.1,1),
        pieceVar('Rahmen Verkaufsklappe',4.5,7,[Lo+.1,Lo+.1,ho,ho])
      ];
      if(boden) pieces.push(piece('Lagerhölzer Boden',6,8,v.T-2*p,Math.ceil((v.L-2*p)/.5-1e-9)+1));
      const wand=2*v.H*(v.L+v.T)+v.T*v.T*a/2, dach=2*(v.L+2*ug)*ls, nd=platten(dach);
      const extras=[extra('Profilbretter 19 mm für Wände und Klappe',`${fmt(wand*1.1,1)} m² à ca. 20 €`,wand*1.1*20),
        extra('OSB-Platten 18 mm fürs Dach',`${nd} Platten 2,50 × 1,25 m à ca. 28 €`,nd*28),
        extra('Dachpappe, besandet',`${fmt(dach*1.15,1)} m² à ca. 5 €`,dach*1.15*5)];
      if(boden){const nb=platten((v.L-2*p)*(v.T-2*p)); extras.push(extra('OSB-Platten 22 mm für den Boden',`${nb} Platten à ca. 35 €`,nb*35));}
      const first=v.H+a*v.T/2;
      /* Draufsicht: Front unten */
      const it=[{k:'outline',x:0,y:0,w:v.L,h:v.T},
        {k:'beam',x:0,y:0,w:v.L,h:p},{k:'beam',x:0,y:v.T-p,w:v.L,h:p},{k:'beam',x:0,y:p,w:p,h:v.T-2*p},{k:'beam',x:v.L-p,y:p,w:p,h:v.T-2*p},
        {k:'hidden',x:.05,y:v.T-.22,w:v.L-.1,h:.3}];
      if(boden){const n2=Math.ceil((v.L-2*p)/.5-1e-9); for(let i=0;i<=n2;i++) it.push({k:'hidden',x:p+i*(v.L-2*p-.06)/n2,y:p,w:.06,h:v.T-2*p});}
      for(let i=0;i<nf;i++) it.push({k:'post',x:i*af,y:0,w:p,h:p});
      it.push({k:'post',x:0,y:v.T-p,w:p,h:p},{k:'post',x:v.L-p,y:v.T-p,w:p,h:p});
      if(v.T>2.5) it.push({k:'post',x:0,y:v.T/2-p/2,w:p,h:p},{k:'post',x:v.L-p,y:v.T/2-p/2,w:p,h:p});
      /* Giebelansicht: Front rechts */
      const sv=.1/co, sp=x=>v.H+a*x;
      const s2=[{k:'beam',x:0,z:0,w:v.T,h:.08},{k:'post',x:0,z:.08,w:p,h:hp},{k:'post',x:v.T-p,z:.08,w:p,h:hp},
        {k:'beam',x:p,z:1.06,w:v.T-2*p,h:.08},{k:'beam',x:0,z:v.H-.08,w:v.T,h:.08},{k:'beam',x:v.T-pf[0]/100,z:v.H-pf[1]/100,w:pf[0]/100,h:pf[1]/100},
        {k:'beam',pts:[[-ue,sp(-ue)],[v.T/2,sp(v.T/2)],[v.T/2,sp(v.T/2)+sv],[-ue,sp(-ue)+sv]]},
        {k:'beam',pts:[[v.T+ue,sp(-ue)],[v.T/2,sp(v.T/2)],[v.T/2,sp(v.T/2)+sv],[v.T+ue,sp(-ue)+sv]]},
        {k:'beam',x:v.T/4-.05,z:v.H+a*v.T/4,w:v.T/2+.1,h:.1},
        {k:'board',x:v.T-.12,z:zT-.04,w:.3,h:.04}];
      return {pieces,extras,hw:np*6+ns*2*3+100+(boden?15:0),hwLabel:'Winkel, Schrauben, Scharniere, Klappenstützen',
        summary:[[`${fmt(v.L*v.T,1)} m²`,'Grundfläche'],[`${fmt(first+sv)} m`,'Firsthöhe außen'],[`${cm(Math.round(Lo*100))} × ${cm(Math.round(ho*100))} cm`,'Verkaufsöffnung'],[String(np),'Pfosten']],
        notes:[`${np} Pfosten, ${ns} Sparrenpaare mit rund ${Math.round(sa*100)} cm Abstand, ${v.N}° Dachneigung. Firsthöhe außen ${fmt(first+sv)} m.`,
          `Verkaufsöffnung ${cm(Math.round(Lo*100))} × ${cm(Math.round(ho*100))} cm ohne Mittelpfosten, Klappe nach oben, Theke auf 1,00 m Höhe. Darüber trägt ein Rähm mit ${pf[0]} × ${pf[1]} cm.`,
          'Eine Tür in der Rückwand baust du aus den Profilbrettern. Fenster, Strom und Beleuchtung sind nicht enthalten.',
          'Auf dem Markt die Hütte mit Gewichten oder Erdankern gegen Wind sichern. Dauerhaft im Garten gehört sie auf Punktfundamente.'],
        plan:{w:v.L,h:v.T,bottom:v.T+.1,items:it},
        side:{title:'Giebelansicht',x0:-ue-.05,w:v.T+ue+.05,dimW:v.T,zTop:first+sv,items:s2,right:v.H},
        /* 3D: x = Breite, y = Tiefe (Front bei y = T), z = Höhe (m) */
        model:()=>{
          const L=v.L, T=v.T, H=v.H, fb=pf[0]/100, fh=pf[1]/100, M=[], sw=.06, ox=(L-Lo)/2, zo=zT+ho;
          const B=(n,c,box,more)=>M.push(Object.assign({n,c,box},more||{}));
          B('Schwellen längs','plate',[0,0,0,L,p,.08]); B('Schwellen längs','plate',[0,T-p,0,L,T,.08]);
          B('Schwellen und Rähm quer','plate',[0,p,0,p,T-p,.08]); B('Schwellen und Rähm quer','plate',[L-p,p,0,L,T-p,.08]);
          for(let i=0;i<nf;i++) B('Pfosten','post',[i*af,0,.08,i*af+p,p,.08+hp]);
          B('Pfosten','post',[0,T-p,.08,p,T,H-fh]); B('Pfosten','post',[L-p,T-p,.08,L,T,H-fh]);
          if(T>2.5){B('Pfosten','post',[0,T/2-p/2,.08,p,T/2+p/2,.08+hp]); B('Pfosten','post',[L-p,T/2-p/2,.08,L,T/2+p/2,.08+hp]);}
          B('Rähm hinten','purlin',[0,0,H-.08,L,p,H]);
          B('Schwellen und Rähm quer','plate',[0,p,H-.08,p,T-fb,H]); B('Schwellen und Rähm quer','plate',[L-p,p,H-.08,L,T-fb,H]);
          B('Rähm vorne (über der Öffnung)','purlin',[0,T-fb,H-fh,L,T,H]);
          B('Riegel','brace',[p,0,1.06,L-p,.06,1.14]); B('Riegel','brace',[p,T-.06,zT-.12,L-p,T,zT-.04]);
          B('Riegel','brace',[0,p,1.06,.06,T-p,1.14]); B('Riegel','brace',[L-.06,p,1.06,L,T-p,1.14]);
          const rl=[[-ue,sp(-ue)],[T/2,sp(T/2)],[T/2,sp(T/2)+sv],[-ue,sp(-ue)+sv]], rr=rl.map(([y,z])=>[T-y,z]);
          for(let i=0;i<ns;i++){const x=-ug+i*sa, kx=i<ns-1?x+sw:x-.04;
            M.push({n:'Sparren',c:'rafter',prism:{plane:'yz',pts:rl,at:x,t:sw}},{n:'Sparren',c:'rafter',prism:{plane:'yz',pts:rr,at:x,t:sw}});
            B('Kehlbalken','brace',[kx,T/4-.05,H+a*T/4,kx+.04,3*T/4+.05,H+a*T/4+.1]);}
          B('Thekenbrett','plate',[-.05,T-.22,zT-.04,L+.05,T+.08,zT]);
          /* Klappe oben angeschlagen, geöffnet als Vordach */
          const hy=T+.04, th=78*DEG, ey=hy+ho*Math.sin(th), ez=zo-ho*Math.cos(th), nx=Math.cos(th)*.04, nz=Math.sin(th)*.04;
          M.push({n:'Verkaufsklappe',c:'board',prism:{plane:'yz',pts:[[hy,zo+.02],[ey,ez+.02],[ey+nx,ez+.02+nz],[hy+nx,zo+.02+nz]],at:ox,t:Lo}});
          if(boden){const n2=Math.ceil((L-2*p)/.5-1e-9);
            for(let i=0;i<=n2;i++){const x=p+i*(L-2*p-.06)/n2; B('Lagerhölzer Boden','brace',[x,p,0,x+.06,T-p,.08]);}
            B('OSB-Boden','osb',[p,p,.08,L-p,T-p,.102]);}
          /* Hülle: Profilbretter und Dach */
          const g=[[0,0],[T,0],[T,H],[T/2,H+a*T/2],[0,H]], wz=H-.002;
          B('Profilbretter','board',[0,-.02,0,L,0,wz],{hull:1});
          M.push({n:'Profilbretter',c:'board',hull:1,prism:{plane:'yz',pts:g,at:-.02,t:.02}},{n:'Profilbretter',c:'board',hull:1,prism:{plane:'yz',pts:g,at:L,t:.02}});
          M.push({n:'Profilbretter',c:'board',hull:1,prism:{plane:'xz',pts:[[0,0],[L,0],[L,wz],[0,wz]],holes:[[[ox,zT-.04],[ox+Lo,zT-.04],[ox+Lo,zo],[ox,zo]]],at:T,t:.02}});
          const dk=.035/co, rf=[[-ue,sp(-ue)+sv],[T/2,sp(T/2)+sv],[T/2,sp(T/2)+sv+dk],[-ue,sp(-ue)+sv+dk]];
          M.push({n:'Dach (OSB, Dachpappe)',c:'roof',hull:1,prism:{plane:'yz',pts:rf,at:-ug,t:L+2*ug}},
            {n:'Dach (OSB, Dachpappe)',c:'roof',hull:1,prism:{plane:'yz',pts:rf.map(([y,z])=>[T-y,z]),at:-ug,t:L+2*ug}});
          return {parts:M,hull:'Verkleidung und Dach zeigen',person:[L*.3,T+1.1]};
        }};
    }
  },
  krippe:{
    label:'Krippenstall', round:1,
    fields:[
      {id:'B',label:'Breite',unit:'cm',min:25,max:150,step:1,value:50},
      {id:'T',label:'Tiefe',unit:'cm',min:15,max:80,step:1,value:30},
      {id:'H',label:'Wandhöhe',unit:'cm',min:15,max:80,step:1,value:25},
      {id:'N',label:'Dachneigung',unit:'°',min:20,max:50,step:1,value:35}
    ],
    woods:['fichte','laerche','eiche'],
    option:'Mit Heuboden (Zwischenboden hinten)',
    calc(v,heu){
      const b=v.B/100, T=v.T/100, h=v.H/100, a=Math.tan(v.N*DEG), co=Math.cos(v.N*DEG);
      const q=.03, t=.012, f=.018, ue=.04, bw=.1;
      let rows=Math.ceil(h/bw-1e-9); const slope=(b/2+ue)/co, rd=Math.ceil(slope/(bw-.02)-1e-9);
      /* oberstes Wandbrett so schmal, dass der Sparren hinten darüber Platz hat */
      let topw=Math.floor((h-(rows-1)*bw-a*t)*200)/200;
      if(topw<.02&&rows>1){rows--; topw=Math.floor((h-(rows-1)*bw-a*t)*200)/200;}
      topw=Math.min(bw,topw); const hw=(rows-1)*bw+topw;
      const dstep=rd>1?Math.floor((slope-bw)/(rd-1)*1000)/10:0;
      const nr=Math.ceil(b/bw-1e-9), rw=[];
      for(let i=0;i<nr;i++){const x=Math.min(b,(i+.5)*b/nr); rw.push(Math.round((h+(b/2-Math.abs(x-b/2))*a)*200)/200);}
      const pieces=[
        piece('Bodenplatte (Bretter)',1.8,12,b+.06,Math.ceil((T+.06)/.12-1e-9)),
        piece('Eckpfosten',3,3,h-q,4),
        piece('Rähm und First',3,3,T,3),
        piece('Giebelbalken vorne',3,4,b,1),
        piece('Sparren',2,4,(b/2+ue)/co,4),
        piece('Bretter Seitenwände',1.2,10,T,2*rows),
        pieceVar('Bretter Rückwand',1.2,10,rw),
        piece('Dachbretter',1.2,10,T+.06,2*rd)
      ];
      const zh=f+h*.62;
      if(heu) pieces.push(piece('Heuboden',1.2,10,b-.005,Math.ceil(T*.5/bw-1e-9)),piece('Auflageleisten',2,2,T*.5,2));
      const first=f+h+a*b/2, sv=.04/co+t;
      /* Ansicht von vorne */
      const s2=[{k:'board',x:-.03,z:0,w:b+.06,h:f},
        {k:'board',pts:[[0,f],[b,f],[b,f+h],[b/2,f+h+a*b/2],[0,f+h]]}];
      s2.push({k:'board',x:-t,z:f,w:t,h:hw},{k:'board',x:b,z:f,w:t,h:hw});
      if(heu) s2.push({k:'board',x:0,z:zh,w:b,h:t});
      s2.push({k:'post',x:0,z:f,w:q,h:h-q},{k:'post',x:b-q,z:f,w:q,h:h-q},{k:'beam',x:0,z:f+h-.04,w:b,h:.04},
        {k:'beam',pts:[[-ue,f+h-a*ue],[b/2,f+h+a*b/2],[b/2,f+h+a*b/2+sv],[-ue,f+h-a*ue+sv]]},
        {k:'beam',pts:[[b+ue,f+h-a*ue],[b/2,f+h+a*b/2],[b/2,f+h+a*b/2+sv],[b+ue,f+h-a*ue+sv]]});
      /* Draufsicht: offene Seite unten */
      /* Wände außen an den Pfosten, Rückwand dazwischen, Giebelbalken vor den vorderen Pfosten */
      const it=[{k:'outline',x:-.03,y:0,w:b+.06,h:T+.06},{k:'board',x:0,y:0,w:b,h:t},{k:'board',x:-t,y:0,w:t,h:T},{k:'board',x:b,y:0,w:t,h:T},{k:'board',x:0,y:t+T,w:b,h:.03}];
      if(heu) it.push({k:'hidden',x:0,y:t+q,w:b,h:T*.5});
      [[0,t],[b-q,t],[0,t+T-q],[b-q,t+T-q]].forEach(([x,y])=>it.push({k:'post',x,y,w:q,h:q}));
      const fig1=Math.round(v.H/2), fig2=Math.round(v.H/1.5);
      return {pieces,hw:6+(heu?1:0),hwLabel:'Holzleim, Nägel, Schrauben',
        notes:[`Gesamthöhe ${cm(Math.round((first+sv)*100))} cm mit Bodenplatte und Dach. Rückwand aus ${nr} senkrechten Brettern zwischen den Seitenwänden, Seitenwände aus je ${rows} waagrechten Brettern außen an den Pfosten${topw<bw-1e-9?`, das oberste davon auf ${cm(topw*100)} cm Breite gesägt, damit der Sparren darüber Platz hat`:''}.`,
          `Der Giebelbalken sitzt vor den vorderen Pfosten, oben bündig mit dem Rähm. Die Sparren liegen hinten auf der Rückwand und vorne auf dem Giebelbalken, der First zwischen den Sparrenpaaren. Dach mit je ${rd} Brettern pro Seite wie Schindeln: Unterkanten alle ${cm(dstep)} cm anzeichnen, dann endet das oberste Brett genau am First.`,
          `Faustregel: Die Wandhöhe ist etwa das 1,5- bis 2-Fache der stehenden Figuren. Dieser Stall passt zu Figuren von rund ${fig1} bis ${fig2} cm.`,
          heu?`Der Heuboden liegt auf ${cm(Math.round(h*62))} cm Höhe über der hinteren Hälfte.`:'Mit der Option Heuboden kommt ein Zwischenboden über der hinteren Hälfte dazu.',
          'Für den Altholz-Look die Bretter mit einer Drahtbürste ausbürsten und dunkel beizen. Moos, Rinde, Beleuchtung und Figuren sind nicht enthalten.'],
        plan:{w:b,h:T,x0:-.03,bottom:T+.06,items:it,unit:'cm',maxH:150},
        side:{title:'Ansicht von vorne',x0:-ue-.03,w:b+ue+.03,dimW:b,zTop:first+sv,items:s2,unit:'cm'}};
    }
  },
  holzstern:{
    label:'Holzstern', postLabel:null, round:1,
    fields:[
      {id:'W',label:'Breite von Spitze zu Spitze',unit:'m',min:.4,max:3,step:.05,value:1},
      {id:'LB',label:'Lattenbreite',unit:'cm',min:2,max:10,step:.1,value:4.8},
      {id:'LT',label:'Lattenstärke',unit:'cm',min:1,max:5,step:.1,value:2.4},
      {id:'N',label:'Anzahl Sterne',unit:'Stück',min:1,max:20,step:1,value:1}
    ],
    woods:['fichte','kdi','laerche','douglasie'],
    option:'Als Umriss aus 10 Latten (auf Gehrung)',
    calc(v,umriss){
      const lb=v.LB/100, d=(lb/2)/Math.sin(18*DEG), Ro=v.W/(2*Math.sin(72*DEG));
      const R=Math.max(Ro-d,2.5*lb), knapp=Ro-d<2.5*lb, Rr=R+d;
      const cx=Rr*Math.sin(72*DEG), cy=Rr;      // Mittelpunkt, Spitze oben bei y=0
      const pt=(r,k,off=0)=>{const w=(-90+72*k+off)*DEG; return [cx+r*Math.cos(w),cy+r*Math.sin(w)];};
      const sub=(A,B)=>[A[0]-B[0],A[1]-B[1]], len=A=>Math.hypot(A[0],A[1]);
      /* Gerade durch Punkt P mit Richtung D, um o seitlich verschoben; Schnitt zweier Geraden */
      const shift=(P,D,o)=>{const l=len(D); return [[P[0]-D[1]/l*o,P[1]+D[0]/l*o],D];};
      const cut=([P,D],[Q,E])=>{const den=D[0]*E[1]-D[1]*E[0], t=((Q[0]-P[0])*E[1]-(Q[1]-P[1])*E[0])/den; return [P[0]+t*D[0],P[1]+t*D[1]];};
      /* [äußere Kante, innere Kante] einer Latte: außen ist die Kante, deren Mitte weiter vom Sternmittelpunkt weg liegt */
      const C=[cx,cy], mid=([Q,D])=>[Q[0]+D[0]/2,Q[1]+D[1]/2];
      const out=(P,D)=>{const a=shift(P,D,lb/2), b=shift(P,D,-lb/2); return len(sub(mid(a),C))>len(sub(mid(b),C))?[a,b]:[b,a];};
      const it=[]; let L, nl, lm, schnitt;
      if(!umriss){
        const P=[0,1,2,3,4].map(k=>pt(R,k)), lines=[0,1,2,3,4].map(k=>{const A=P[k],B=P[(k+2)%5]; return {A,B,D:sub(B,A),e:out(A,sub(B,A))};});
        /* Latte k läuft von Spitze k nach Spitze k+2; an Spitze k trifft sie Latte k-2 (die bei k endet) */
        lines.forEach((l,k)=>{const prev=lines[(k+3)%5], next=lines[(k+2)%5];
          const t1=cut(l.e[0],prev.e[0]), u1=cut(l.e[1],prev.e[0]), t2=cut(l.e[0],next.e[0]), u2=cut(l.e[1],next.e[0]);
          l.poly=[t1,t2,u2,u1]; l.L=len(sub(t1,t2));});
        lines.forEach(l=>it.push({k:'board',pts:l.poly}));
        L=Math.ceil(lines[0].L*200-1e-9)/200; nl=5; lm=5*R*2*Math.sin(72*DEG);
        schnitt=`Die Enden im Winkel von 36° zur Längsachse ablängen (an der Kappsäge 54° einstellen). Gerade Latten können nicht abwechselnd über- und untereinander liegen, deshalb wird jede der 10 Kreuzungen überblattet: beide Latten ${cm(v.LT/2)} cm tief ausklinken, an den Spitzen parallel zum Schrägschnitt, innen im Winkel von 72° (Kappsäge 18°). Die Latten der Reihe nach von oben einlegen, verleimen und von hinten verschrauben. So liegt der Stern flach und ist nur ${cm(v.LT)} cm dick.`;
      } else {
        const r=R*Math.sin(18*DEG)/Math.sin(126*DEG), V=[];
        for(let k=0;k<5;k++){V.push(pt(R,k),pt(r,k,36));}
        const E=V.map((A,j)=>{const B=V[(j+1)%10]; return out(A,sub(B,A));});
        const O=V.map((_,j)=>cut(E[(j+9)%10][0],E[j][0])), I=V.map((_,j)=>cut(E[(j+9)%10][1],E[j][1]));
        let mx=0;
        for(let j=0;j<10;j++){const j2=(j+1)%10; it.push({k:'board',pts:[O[j],O[j2],I[j2],I[j]]});
          mx=Math.max(mx,len(sub(O[j],O[j2])),len(sub(I[j],I[j2])));}
        L=Math.ceil(mx*200-1e-9)/200; nl=10; lm=10*len(sub(O[0],O[1]));
        schnitt='An den Spitzen im Winkel von 18° zur Längsachse schneiden, an den Innenecken 54°. Die Spitzen am besten mit Stich- oder Handsäge, die meisten Kappsägen schaffen so spitze Winkel nicht. Die Ecken leimen und von hinten mit Flachverbindern sichern.';
      }
      const all=Array(nl*v.N).fill(L), bars=stangen(all);
      const H=Rr*(1+Math.cos(36*DEG));
      return {pieces:[piece(umriss?'Latten Umriss':'Latten',v.LT,v.LB,L,nl*v.N)],
        hw:v.N*(umriss?8:4),hwLabel:umriss?'Flachverbinder, Leim, Aufhänger':'Schrauben, Leim, Aufhänger',
        notes:[`${nl} Latten à ${cm(L*100)} cm${v.N>1?` pro Stern, zusammen ${nl*v.N} Stück`:''}. ${bars.n===1?'Das ist 1 Latte':`Das sind ${bars.n} Latten`} à ${cm(bars.L)} m aus dem Handel.`,
          schnitt,
          `Der Stern ist ${fmt(2*cx)} m breit und ${fmt(H)} m hoch. Für eine Lichterkette entlang der Latten brauchst du pro Stern rund ${fmt(Math.ceil(lm*10)/10,1)} m.`,
          knapp?'Die Latten sind für diese Sterngröße sehr breit. Mit schmaleren Latten wirkt der Stern filigraner.':'Für draußen Lärche, Douglasie oder imprägnierte Latten nehmen und die Schnittkanten lasieren.'],
        plan:{title:'Ansicht',w:2*cx,h:H,items:it,maxH:240}};
    }
  },
  adventskalender:{
    label:'Adventskalender', postLabel:null, round:1,
    fields:[
      {id:'C',label:'Fächer pro Reihe',unit:'Stück',min:3,max:8,step:1,value:6},
      {id:'FB',label:'Fachbreite (innen)',unit:'cm',min:5,max:25,step:.5,value:10},
      {id:'FH',label:'Fachhöhe (innen)',unit:'cm',min:5,max:25,step:.5,value:10},
      {id:'FT',label:'Fachtiefe',unit:'cm',min:4,max:20,step:.5,value:8},
      {id:'BS',label:'Brettstärke',unit:'cm',min:.6,max:2,step:.1,value:1.2}
    ],
    woods:['fichte','eiche','laerche'],
    option:'Mit Türchen vor jedem Fach',
    calc(v,tuer){
      const C=Math.round(v.C), rows=Math.ceil(24/C), cells=rows*C, frei=cells-24;
      const t=v.BS/100, fb=v.FB/100, fh=v.FH/100, W=C*fb+(C+1)*t, H=rows*fh+(rows+1)*t;
      const pieces=[
        piece('Boden und Deckel',v.BS,v.FT,W,2),
        piece('Seitenteile',v.BS,v.FT,H-2*t,2)
      ];
      if(rows>1) pieces.push(piece('Zwischenböden',v.BS,v.FT,W-2*t,rows-1));
      pieces.push(piece('Trennwände',v.BS,v.FT,fh,rows*(C-1)));
      const lm=pieces.reduce((a,x)=>a+x.len*x.qty,0);
      const extras=[extra('Rückwand Sperrholz 4 mm',`${cm(Math.round(W*100))} × ${cm(Math.round(H*100))} cm, ca. 12 €/m²`,Math.max(4,W*H*12))];
      if(tuer) extras.push(extra('Türchen Sperrholz 4 mm',`24 Stück à ${cm(v.FB+.6)} × ${cm(v.FH+.6)} cm`,Math.max(4,24*(fb+.006)*(fh+.006)*12*1.2)));
      /* Ansicht mit gemischten Zahlen */
      const NUM=[7,15,2,21,11,18,4,23,9,1,13,20,6,17,24,3,12,8,19,5,22,10,16,14];
      const it=[{k:'board',x:0,y:0,w:W,h:t},{k:'board',x:0,y:H-t,w:W,h:t},{k:'board',x:0,y:t,w:t,h:H-2*t},{k:'board',x:W-t,y:t,w:t,h:H-2*t}];
      let n=0;
      for(let rI=0;rI<rows;rI++){const y=t+rI*(fh+t);
        if(rI>0) it.push({k:'board',x:t,y:y-t,w:W-2*t,h:t});
        for(let c=0;c<C;c++){const x=t+c*(fb+t);
          if(c>0) it.push({k:'board',x:x-t,y,w:t,h:fh});
          if(tuer) it.push({k:'hidden',x:x+.004,y:y+.004,w:fb-.008,h:fh-.008});
          if(n<24) it.push({k:'label',x:x+fb/2,y:y+fh/2,text:NUM[n++],size:Math.max(8,Math.min(13,Math.round(fb*100)))});}}
      return {pieces,extras,hw:5+(tuer?24*1.3:0),hwLabel:tuer?'Leim, Nägel, Scharniere und Knöpfe für die Türchen':'Leim, Nägel',
        notes:[`${rows} Reihen mit je ${C} Fächern ergeben ${cells} Fächer${frei?`, ${frei===1?'1 davon bleibt':`${frei} davon bleiben`} frei für Deko`:''}.`,
          `Außenmaß ${cm(Math.round(W*1000)/10)} × ${cm(Math.round(H*1000)/10)} cm, ${cm(v.FT+.4)} cm tief mit Rückwand.`,
          `Zusammen ${fmt(lm,1)} Laufmeter Brett mit ${cm(v.BS)} × ${cm(v.FT)} cm. Leisten in dieser Breite gibt es im Baumarkt fertig zugeschnitten.`,
          'Zahlen mit Brandmalkolben, Stempel oder aufgeklebten Holzziffern. Füllung und Farbe sind nicht enthalten.'],
        plan:{title:'Ansicht von vorne',w:W,h:H,items:it,unit:'cm',maxH:260}};
    }
  }
  ,
  /* ---------- Möbel aus Paletten ---------- */
  palettenbett:{
    label:'Palettenbett', postLabel:'Palettenklötze', round:1, mattress:true, copyLabel:'Materialliste kopieren',
    fields:[
      {id:'MB',label:'Matratzenbreite',unit:'cm',min:80,max:200,step:10,value:160},
      {id:'ML',label:'Matratzenlänge',unit:'cm',min:190,max:220,step:10,value:200},
      {id:'LG',label:'Lagen übereinander',unit:'Stück',min:1,max:3,step:1,value:2},
      {id:'RD',label:'Rand um die Matratze (mindestens)',unit:'cm',min:0,max:40,step:5,value:0},
      {id:'PP',label:'Preis pro Palette',unit:'€',min:0,max:40,step:1,value:12}
    ],
    option:'Mit Kopfteil aus aufgestellten Paletten',
    calc(v,kopf){
      const W=v.MB/100, L=v.ML/100, r=v.RD/100, PH=.144, lag=Math.round(v.LG);
      const opts=[[.8,1.2,'längs'],[1.2,.8,'quer']].map(([pw,pl,t])=>{const nW=Math.ceil((W+2*r)/pw-1e-9), nL=Math.ceil((L+2*r)/pl-1e-9);
        return {pw,pl,t,nW,nL,n:nW*nL,area:nW*pw*nL*pl};});
      const o=opts.sort((a,b)=>a.n-b.n||a.area-b.area)[0];
      const FW=o.nW*o.pw, FL=o.nL*o.pl, per=o.n, nk=kopf?Math.ceil(FW/.8-1e-9):0, total=per*lag+nk;
      const H=lag*PH, sw=(FW-W)/2, sk=r, sf=FL-L-r; // Matratze liegt am Kopfende, Platz bleibt am Fußende
      const joints=(o.nW-1)*o.nL+o.nW*(o.nL-1);
      const hw=joints*lag*2*.6+(lag-1)*per*4*.25+per*4*.3+nk*2*1.5+6;
      const extras=[extra('Europaletten',`${total} Stück à ${v.PP} €`,total*v.PP,false),
        extra('Schleifpapier und Hartwachsöl',`für ${total} Paletten`,8+total*2.5)];
      /* Draufsicht: Kopfende oben. Deckbretter laufen in Richtung der 1,20 m */
      const DB=[[0,.145],[.18625,.1],[.3275,.145],[.51375,.1],[.655,.145]], it=[];
      for(let i=0;i<o.nW;i++) for(let j=0;j<o.nL;j++){const x0=i*o.pw, y0=j*o.pl;
        DB.forEach(([a,b])=>it.push(o.pl===1.2?{k:'board',x:x0+a,y:y0,w:b,h:1.2}:{k:'board',x:x0,y:y0+a,w:1.2,h:b}));}
      it.push({k:'mattress',x:sw,y:sk,w:W,h:L});
      if(kopf) for(let i=0;i<nk;i++) it.push({k:'beam',x:i*.8,y:-PH,w:.8,h:PH});
      /* Seitenansicht entlang der Matratze, Kopfende links */
      const s2=[], kl=o.pl===1.2?[0,.6-.0725,1.2-.145]:[0,.4-.0725,.8-.145];
      for(let k=0;k<lag;k++){const z=k*PH;
        for(let j=0;j<o.nL;j++){const x=j*o.pl;
          s2.push({k:'board',x:x+.005,z,w:o.pl-.01,h:.022});
          kl.forEach(b=>s2.push({k:'post',x:x+b,z:z+.022,w:.145,h:.078}));
          s2.push({k:'board',x:x+.005,z:z+.1,w:o.pl-.01,h:.022},{k:'board',x:x+.005,z:z+.122,w:o.pl-.01,h:.022});}}
      s2.push({k:'mattress',x:sk,z:H,w:L,h:.2});
      if(kopf) s2.push({k:'beam',x:-PH,z:0,w:PH,h:1.2});
      return {pieces:[],extras,hw,hwLabel:'Flachverbinder, Schrauben, Möbelgleiter'+(kopf?', Winkel':''),
        sub:`${total} Europaletten mit 120 × 80 cm und Pflegematerial.`,
        summary:[[String(total),'Europaletten'],[`${cm(FW*100)} × ${cm(FL*100)} cm`,'Stellfläche'],[`${cm(Math.round(H*1000)/10)} cm`,'Höhe ohne Matratze'],[`ca. ${total*25} kg`,'Gewicht']],
        notes:[`${per} Paletten pro Lage (${o.nW} × ${o.nL}, ${o.t} zum Bett verlegt), ${lag} ${lag===1?'Lage':'Lagen'}${kopf?`, dazu ${nk} hochkant aufgestellte Paletten als Kopfteil (1,20 m hoch)`:''}.`,
          sw<.005&&sf<.005&&sk<.005?'Die Paletten schließen bündig mit der Matratze ab.':'Die Matratze liegt am Kopfende. Freier Rand: '+[sw>=.005?`seitlich je ${Math.round(sw*100)} cm`:'',sk>=.005?`am Kopfende ${Math.round(sk*100)} cm`:'',sf>=.005?`am Fußende ${Math.round(sf*100)} cm`:''].filter(Boolean).join(', ')+'. Der Rand eignet sich als Ablage statt Nachttisch.',
          `Liegehöhe mit einer 20 cm hohen Matratze etwa ${Math.round((H+.2)*100)} cm. Für einen LED-Streifen rund um den Unterbau brauchst du ${fmt(2*(FW+FL),1)} m.`,
          'Nur Paletten mit HT-Stempel (hitzebehandelt) nehmen, keine mit MB. Vor dem Einbau gründlich reinigen, trocknen lassen und abschleifen.'],
        plan:{w:FW,h:FL,top:kopf?-PH-.02:0,items:it},
        /* 3D: x = Bettbreite, y = Bettlänge (Kopfende bei y = 0), z = Höhe (m). Europalette 120 × 80 × 14,4 cm */
        model:()=>{
          const M=[];
          /* Palette in eigenen Koordinaten: a entlang 1,20 m, b entlang 0,80 m, c Höhe; put() legt sie in die Welt */
          const pal=(put)=>{
            [0,.4-.0725,.8-.145].forEach(b=>put('Bodenbretter','plate',0,1.2,b,b+.145,0,.022));
            [0,.4-.0725,.8-.145].forEach(b=>[0,.6-.0725,1.2-.145].forEach(a=>put('Klötze','post',a,a+.145,b,b+.145,.022,.1)));
            [0,.6-.0725,1.2-.145].forEach(a=>put('Querbretter','plate',a,a+.145,0,.8,.1,.122));
            DB.forEach(([b,w])=>put('Deckbretter','board',0,1.2,b,b+w,.122,.144));
          };
          for(let k=0;k<lag;k++) for(let i=0;i<o.nW;i++) for(let j=0;j<o.nL;j++){const x0=i*o.pw, y0=j*o.pl, z0=k*PH;
            pal((n,c,a0,a1,b0,b1,c0,c1)=>M.push({n:'Europaletten',c,box:o.pl===1.2?[x0+b0,y0+a0,z0+c0,x0+b1,y0+a1,z0+c1]:[x0+a0,y0+b0,z0+c0,x0+a1,y0+b1,z0+c1]}));}
          if(kopf) for(let i=0;i<nk;i++){const x0=i*.8;
            pal((n,c,a0,a1,b0,b1,c0,c1)=>M.push({n:'Kopfteil',c,box:[x0+b0,-c1,a0,x0+b1,-c0,a1]}));}
          M.push({n:'Matratze (nicht in der Liste)',c:'mattress',hull:1,box:[sw,sk,H,sw+W,sk+L,H+.2]});
          return {parts:M,hull:'Matratze zeigen',person:[FW+.6,FL/2]};
        },
        side:{w:FL,x0:kopf?-PH-.03:0,dimW:FL,zTop:kopf?1.2:H+.2,items:s2,right:H}};
    }
  }
  ,
  weinkiste:{
    label:'Weinkiste', postLabel:'Kopfstücke', round:1,
    fields:[
      {id:'L',label:'Länge (außen)',unit:'cm',min:20,max:100,step:1,value:50},
      {id:'B',label:'Breite (außen)',unit:'cm',min:15,max:60,step:1,value:33},
      {id:'H',label:'Höhe (außen)',unit:'cm',min:8,max:45,step:1,value:18},
      {id:'BB',label:'Brettbreite',unit:'cm',min:5,max:20,step:.5,value:9},
      {id:'N',label:'Anzahl Kisten',unit:'Stück',min:1,max:20,step:1,value:1}
    ],
    woods:['fichte','eiche','laerche'],
    option:'Mit Trennwand in der Mitte',
    calc(v,trenn){
      const L=v.L/100, B=v.B/100, H=v.H/100, bw=v.BB/100, N=Math.round(v.N);
      const ts=.018, tl=.01, tb=.01, hk=H-tb;
      const rows=Math.ceil(hk/bw-1e-9), ws=hk/rows, nb=Math.ceil(B/bw-1e-9), wb=B/nb; // Bretter gleichmäßig breit sägen
      const pieces=[
        piece('Kopfstücke (Stirnseiten)',1.8,Math.round(hk*1000)/10,B-2*tl,2*N),
        piece('Seitenbretter',1,Math.round(ws*1000)/10,L,2*rows*N),
        piece('Bodenbretter',1,Math.round(wb*1000)/10,L,nb*N)
      ];
      if(trenn) pieces.push(piece('Trennwand',1.2,Math.round(hk*1000)/10,B-2*tl,N));
      const lm=(2*rows+nb)*L*N, Li=L-2*ts, Bi=B-2*tl, Hi=hk;
      const griff=hk>=.1, gw=Math.min(.1,(B-2*tl)*.45), gz=H-.03;
      const fl=Bi>=.305&&Hi>=.08?Math.floor((Li-(trenn?.012:0))/.076):0;
      /* Draufsicht */
      const it=[{k:'outline',x:0,y:0,w:L,h:B},{k:'board',x:0,y:0,w:L,h:tl},{k:'board',x:0,y:B-tl,w:L,h:tl},
        {k:'post',x:0,y:tl,w:ts,h:B-2*tl},{k:'post',x:L-ts,y:tl,w:ts,h:B-2*tl}];
      if(trenn) it.push({k:'board',x:L/2-.006,y:tl,w:.012,h:B-2*tl});
      /* Längsseite */
      const s2=[{k:'board',x:0,z:0,w:L,h:tb}];
      for(let r=0;r<rows;r++) s2.push({k:'board',x:0,z:tb+r*ws,w:L,h:ws});
      s2.push({k:'hidden',x:0,z:tb,w:ts,h:hk},{k:'hidden',x:L-ts,z:tb,w:ts,h:hk});
      if(trenn) s2.push({k:'hidden',x:L/2-.006,z:tb,w:.012,h:hk});
      return {pieces,hw:N*1.5+2,hwLabel:'Drahtstifte, Holzleim',
        summary:[[`${v.L} × ${v.B} × ${v.H} cm`,'Außenmaß'],[`${cm(Li*100)} × ${cm(Bi*100)} × ${cm(Hi*100)} cm`,'Innenmaß'],[`${fmt(lm,1)} m`,`Brett ${cm(v.BB)} cm breit`]],
        notes:[`Pro Kiste ${rows} Seitenbretter je Längsseite und ${nb} Bodenbretter, dazu zwei Kopfstücke mit 1,8 cm Stärke.${ws<bw-.001||wb<bw-.001?` Die ${cm(v.BB)} cm breiten Bretter werden gleichmäßig schmaler gesägt: Seiten auf ${cm(Math.round(ws*1000)/10)} cm, Boden auf ${cm(Math.round(wb*1000)/10)} cm.`:''}`,
          hk>.2?`Die Kopfstücke sind ${cm(Math.round(hk*1000)/10)} cm hoch. Breitere Bretter gibt es selten, also aus zwei Brettern verleimen oder fertiges Leimholz nehmen.`:'Die Kopfstücke schneidest du aus einem Brett mit passender Breite oder aus Leimholz.',
          griff?`Grifflöcher: in jedes Kopfstück mittig ein Langloch von etwa ${cm(Math.round(gw*100))} × 3 cm sägen, 3 cm unter der Oberkante. Zwei Löcher bohren und mit der Stichsäge verbinden.`:'Für Grifflöcher ist die Kiste zu niedrig.',
          fl?`Passt für etwa ${fl} Weinflaschen liegend in einer Lage (Ø 7,5 cm, 30 cm lang).`:'Für liegende Weinflaschen ist die Kiste zu schmal, als Deko- oder Pflanzkiste passt sie trotzdem.',
          'Für den typischen Look die Kanten brechen, mit Antikbeize oder Flämmen dunkler machen und eine Schrift mit Schablone aufbringen. Beize, Farbe und Folie für Pflanzen sind nicht enthalten.'],
        plan:{w:L,h:B,items:it,unit:'cm',maxH:170},
        side:{title:'Längsseite',w:L,zTop:H,items:s2,unit:'cm'},
        model:()=>{
          const M=[];
          for(let i=0;i<nb;i++){const y0=i*wb; M.push({n:'Bodenbretter',c:'board',box:[0,y0,0,L,y0+wb-.002,tb]});}
          [0,B-tl].forEach(y=>{for(let r=0;r<rows;r++){const z0=tb+r*ws; M.push({n:'Seitenbretter',c:'board',box:[0,y,z0,L,y+tl,z0+ws-.002]});}});
          const hole=griff?[[[B/2-gw/2,gz-.03],[B/2+gw/2,gz-.03],[B/2+gw/2,gz],[B/2-gw/2,gz]]]:[];
          [0,L-ts].forEach(x=>M.push({n:'Kopfstücke',c:'plate',prism:{plane:'yz',pts:[[tl,tb],[B-tl,tb],[B-tl,H],[tl,H]],holes:hole,at:x,t:ts}}));
          if(trenn) M.push({n:'Trennwand',c:'osb',box:[L/2-.006,tl,tb,L/2+.006,B-tl,H-.01]});
          return {parts:M,front:'x'};
        }};
    }
  }
  ,
  /* ---------- Balkonkraftwerk-Aufständerung aus Holz (Garten, Terrasse) ----------
     Je Bock: Schwelle am Boden, Schrägbalken unter den Modulen, hinterer Pfosten, Strebe; bei mehr Bodenabstand auch vorderer Pfosten.
     Quer über die Böcke zwei Modulschienen, hinten Windverband zwischen den Böcken.
     Seitenmaße: x = Tiefe von vorne nach hinten, z = Höhe (m). Im 3D-Modell zusätzlich y = Breite. */
  solargestell:{
    label:'Balkonkraftwerk-Aufständerung', postLabel:'Pfosten', round:1,
    fields:[
      {id:'N',label:'Anzahl Module',unit:'Stück',min:1,max:4,step:1,value:2},
      {id:'NW',label:'Neigung',unit:'°',min:10,max:60,step:1,value:30},
      {id:'ML',label:'Modullänge',unit:'cm',min:100,max:240,step:1,value:172},
      {id:'MB',label:'Modulbreite',unit:'cm',min:60,max:140,step:1,value:113},
      {id:'BH',label:'Abstand Modul zum Boden (vorne)',unit:'cm',min:20,max:100,step:5,value:20}
    ],
    woods:['laerche','douglasie','kdi'],
    option:'Module quer (Querformat)',
    calc(v,quer){
      const N=Math.round(v.N), a=v.NW*DEG, ca=Math.cos(a), sa=Math.sin(a), ta=Math.tan(a);
      const along=(quer?v.MB:v.ML)/100, across=(quer?v.ML:v.MB)/100, fuge=.02, W=N*across+(N-1)*fuge;
      const t=.07, rh=.045, rd=.07, pd=.035;          // Kantholz 7 × 7 cm, Schienen 4,5 × 7 cm flach, Moduldicke
      const minH=rh+t/ca+t+.005, h0=Math.max(v.BH/100,minH), zt0=h0-rh;   // Oberkante Schrägbalken vorne
      const T=s=>[s*ca,zt0+s*sa], B=s=>[s*ca+t*sa,zt0+s*sa-t*ca];          // Ober- und Unterkante des Schrägbalkens
      const under=x=>zt0-t/ca+x*ta;                                          // Unterkante senkrecht über x
      const sB=Math.max(along-.12,along*.7), xb=sB*ca, hb=under(xb)-t;      // hinterer Pfosten knapp unter dem oberen Ende
      const xf=.06, hf=under(xf)-t, front=hf>=.05;
      const xs0=-.1, xs1=xb+t/2+.15, ls=xs1-xs0;                             // Schwelle mit Überstand
      /* Strebe vom Fuß des hinteren Pfostens schräg nach vorne unter die Mitte des Schrägbalkens */
      const bx=xb-t/2, bz=t+.03, mx=along*.45*ca, mz=under(mx), lbr=Math.hypot(bx-mx,mz-bz)+.06;
      const inset=Math.min(.2,W*.15), nb=Math.max(2,Math.ceil((W-2*inset)/1-1e-9)+1), sp=(W-2*inset)/(nb-1);
      const ld=Math.hypot(sp,hb*.85)+.1;
      const s1=along*.2, s2=along*.8, top=h0+along*sa+pd*ca, area=N*(v.ML/100)*(v.MB/100);
      const pieces=[
        piece('Schwellen',7,7,ls,nb),
        piece('Schrägbalken',7,7,along,nb),
        piece('Hintere Pfosten',7,7,hb,nb)
      ];
      if(front) pieces.push(piece('Vordere Pfosten',7,7,hf,nb));
      pieces.push(piece('Streben',4.5,7,lbr,nb),piece('Modulschienen',4.5,7,W,2),piece('Windverband',2.4,7,ld,nb-1));
      /* Draufsicht: oben = vorne */
      const it=[], xpos=i=>inset+i*sp;
      for(let i=0;i<N;i++) it.push({k:'hidden',x:i*(across+fuge),y:0,w:across,h:along*ca});
      for(let i=0;i<nb;i++){const x=xpos(i)-t/2; it.push({k:'beam',x,y:xs0,w:t,h:ls},{k:'post',x,y:xb-t/2,w:t,h:t}); if(front) it.push({k:'post',x,y:xf-t/2,w:t,h:t});}
      [s1,s2].forEach(s=>it.push({k:'beam',x:0,y:s*ca-rd/2,w:W,h:rd}));
      /* Seitenansicht */
      const beamPts=[T(0),T(along),B(along),B(0)];
      const railPts=s=>{const n=[-sa*rh,ca*rh],p=T(s-rd/2),q=T(s+rd/2); return [p,q,[q[0]+n[0],q[1]+n[1]],[p[0]+n[0],p[1]+n[1]]];};
      const panelPts=(()=>{const o=[-sa*rh,ca*rh],n=[-sa*pd,ca*pd],p=T(0),q=T(along);
        return [[p[0]+o[0],p[1]+o[1]],[q[0]+o[0],q[1]+o[1]],[q[0]+o[0]+n[0],q[1]+o[1]+n[1]],[p[0]+o[0]+n[0],p[1]+o[1]+n[1]]];})();
      const brace=strip(bx,bz,mx,mz,.07);
      const s2i=[{k:'beam',x:xs0,z:0,w:ls,h:t},{k:'post',x:xb-t/2,z:t,w:t,h:hb}];
      if(front) s2i.push({k:'post',x:xf-t/2,z:t,w:t,h:hf});
      s2i.push({k:'beam',pts:brace},{k:'beam',pts:beamPts},{k:'beam',pts:railPts(s1)},{k:'beam',pts:railPts(s2)},{k:'hidden',pts:panelPts});
      const raised=h0>v.BH/100+.001;
      return {pieces,hw:2*(N+1)*3+nb*8+15,hwLabel:'Modulklemmen, Winkelverbinder, Edelstahlschrauben',
        summary:[[`${cm(W*100)} × ${cm(Math.round(ls*100))} cm`,'Stellfläche'],[`${cm(Math.round(top*100))} cm`,'Höhe oben'],[`${fmt(area)} m²`,'Modulfläche']],
        notes:[`${nb} Böcke mit ${fmt(sp)} m Achsabstand, zwei Modulschienen bei etwa einem Fünftel und vier Fünfteln der Modullänge.`,
          'Die Klemmbereiche gibt der Modulhersteller vor. Lage der Schienen danach ausrichten und nur die mitgelieferten oder freigegebenen Modulklemmen verwenden.',
          'Ballast (z. B. Gehwegplatten auf den Schwellen) oder Erdanker sind nicht enthalten. Wie viel nötig ist, hängt von Windlast, Höhe und Standort ab.',
          W>4?'Modulschienen über 4 m werden gestoßen. Den Stoß immer über einen Bock legen.':'Schwellen nicht direkt auf die Erde legen, sondern auf Platten oder Kies, damit das Holz abtrocknen kann.',
          ...(W>9||top>3?['Über 3 m Höhe oder 9 m Länge brauchen freistehende Solaranlagen in den meisten Bundesländern eine Baugenehmigung.']:[]),
          ...(raised?[`Bei ${v.NW}° braucht der Schrägbalken unter den Schienen Platz: Abstand vorne auf ${cm(Math.round(h0*100))} cm angehoben.`]:[])],
        plan:{w:W,h:ls,top:xs0,items:it},
        side:{title:'Seitenansicht',x0:xs0,w:xs1,dimW:xs1-xs0,zTop:top+.05,left:top,items:s2i},
        model:()=>{
          const M=[], beamYZ=beamPts.map(([x,z])=>[x,z]);
          for(let i=0;i<nb;i++){const x=xpos(i), x0=x-t/2;
            M.push({n:'Schwellen',c:'plate',box:[x0,xs0,0,x0+t,xs1,t]},
              {n:'Hintere Pfosten',c:'post',box:[x0,xb-t/2,t,x0+t,xb+t/2,t+hb]},
              {n:'Schrägbalken',c:'rafter',prism:{plane:'yz',pts:beamYZ,at:x0,t}},
              {n:'Streben',c:'brace',prism:{plane:'yz',pts:brace,at:x-.0225,t:.045}});
            if(front) M.push({n:'Vordere Pfosten',c:'post',box:[x0,xf-t/2,t,x0+t,xf+t/2,t+hf]});
            if(i<nb-1){const xa=x+t/2, xc=xpos(i+1)-t/2; M.push({n:'Windverband',c:'board',prism:{plane:'xz',pts:strip(xa,t+.05,xc,t+hb*.9,.07),at:xb+t/2,t:.024}});}
          }
          [s1,s2].forEach(s=>{const [y,z]=T(s); M.push({n:'Modulschienen',c:'purlin',box:[0,y-rd/2,z-.01,W,y+rd/2,z+rh-.01]});});
          for(let i=0;i<N;i++) M.push({n:'Module (nicht in der Liste)',c:'roof',hull:1,prism:{plane:'yz',pts:panelPts,at:i*(across+fuge),t:across}});
          return {parts:M,hull:'Module zeigen',person:[W+.6,ls/2]};
        }};
    }
  }
  ,
  /* Lehmputz: kein Holz, nur Materialmengen. Kennwerte nach Herstellerdatenblättern (Claytec, Conluto) und DIN 18947,
     Preise Online-Handel Dezember 2026 inkl. MwSt. */
  lehmputz:{
    label:'Lehmputz', postLabel:null, round:5, copyLabel:'Materialliste kopieren',
    legend:[['background:var(--rule)','Wand (Untergrund)'],['background:#B98A5E','Lehmunterputz'],['background:#DCC19E','Lehmoberputz'],['background:#F1E6D4;border:1px solid #C9AE8A','Lehmfarbe oder Designputz'],['border-top:2px dashed #6E5A44;height:0','Armierungsgewebe']],
    fields:[
      {id:'WL',label:'Wandlänge (alle Wände zusammen)',unit:'m',min:.5,max:300,step:.1,value:14},
      {id:'WH',label:'Wandhöhe',unit:'m',min:.5,max:8,step:.05,value:2.5},
      {id:'OF',label:'Fenster und Türen abziehen',unit:'m²',min:0,max:300,step:.1,value:4},
      {id:'ZF',label:'Dazu: Decke, Laibungen',unit:'m²',min:0,max:300,step:.1,value:0},
      {id:'UP',label:'Lehmunterputz',unit:'mm',min:0,max:40,step:1,value:15},
      {id:'OP',label:'Lehmoberputz (Feinputz)',unit:'mm',min:0,max:10,step:1,value:3},
      {id:'EN',label:'Oberfläche',options:[[0,'Oberputz sichtbar'],[1,'Lehmfarbe, 2×'],[2,'Designputz 2 mm']],value:1},
      {id:'LF',label:'Unterputz liefern als',options:[[0,'Sack 25 kg'],[1,'Big Bag erdfeucht']],value:0},
      {id:'ZU',label:'Zuschlag für unebene Wände',unit:'%',min:0,max:30,step:1,value:10},
      {id:'LO',label:'Handwerker, nur Lohn (0 = selbst)',unit:'€/m²',min:0,max:150,step:1,value:0}
    ],
    option:'Armierungsgewebe vollflächig einbetten',
    calc(v,gewebe){
      const A=Math.max(0,v.WL*v.WH-v.OF+v.ZF), z=1+v.ZU/100, up=v.UP, op=v.OP, en=v.EN, bb=v.LF===1&&up>0;
      const KG=1.5, KG_FEUCHT=1.67, KG_DESIGN=1.67;               // kg pro m² und mm Schichtdicke
      const P={sack:16, feucht:180, fracht:240, ober:21, design:70, farbe:11, gewebe:2};
      const mUP=A*up*(bb?KG_FEUCHT:KG)*z, mOP=A*op*KG*z, mD=en===2?A*2*KG_DESIGN*z:0, kgF=en===1?A*2*.12:0;
      const nS=Math.ceil(mUP/25-1e-9), nBB=Math.ceil(mUP/1000-1e-9), nOP=Math.ceil(mOP/25-1e-9), nD=Math.ceil(mD/20-1e-9);
      const lagen=up>20?2:up>0?1:0, ds=en===2?2:0, tot=up+op+ds;
      const tage=up+op+ds+(en===1?2:0), wasser=(up+op+ds)*A*.2, mG=gewebe?A*1.11:0;
      const extras=[];
      if(up>0){
        if(bb) extras.push(extra('Lehmunterputz erdfeucht',`${fmt(mUP/1000,2)} t, ${nBB} Big Bag à 1 t, ca. ${P.feucht} €`,nBB*P.feucht,false),
          extra('Fracht für Big Bag',`Spedition mit Hebebühne, ca. ${P.fracht} €`,P.fracht));
        else extras.push(extra('Lehmunterputz trocken',`${Math.round(mUP)} kg, ${nS} Sack à 25 kg, ca. ${P.sack} €`,nS*P.sack,false));
      }
      if(op>0) extras.push(extra('Lehmoberputz fein',`${Math.round(mOP)} kg, ${nOP} Sack à 25 kg, ca. ${P.ober} €`,nOP*P.ober,false));
      if(en===2) extras.push(extra('Lehm-Designputz',`${Math.round(mD)} kg, ${nD} Eimer à 20 kg, ca. ${P.design} €`,nD*P.design,false));
      if(en===1) extras.push(extra('Lehmfarbe als Pulver',`${fmt(kgF,1)} kg für 2 Anstriche, ca. ${P.farbe} €/kg`,kgF*P.farbe,false));
      if(gewebe) extras.push(extra('Armierungsgewebe',`${Math.ceil(mG)} m² mit 10 cm Überlappung, ${Math.ceil(mG/50-1e-9)} Rolle${Math.ceil(mG/50-1e-9)>1?'n':''} à 50 m²`,mG*P.gewebe));
      if(v.LO>0) extras.push(extra('Handwerker (Lohn)',`${fmt(A,1)} m² à ${v.LO} €`,A*v.LO));
      const kg=mUP+mOP+mD;
      /* Big Bag oder Sack: was wäre günstiger? */
      const sackKosten=Math.ceil(A*up*KG*z/25-1e-9)*P.sack, bbKosten=Math.ceil(A*up*KG_FEUCHT*z/1000-1e-9)*P.feucht+P.fracht;
      const notes=[];
      if(up>0) notes.push(`Unterputz in ${lagen===2?`zwei Lagen zu je etwa ${Math.round(up/2)} mm`:`einer Lage`} auftragen. Jede Lage muss ganz durchtrocknen, bevor die nächste kommt: Der Lehm wechselt dann gleichmäßig von dunkelbraun zu hellbeige.`);
      if(gewebe) notes.push('Das Gewebe kommt ins obere Drittel der letzten Unterputzlage, die Bahnen überlappen 10 cm. Unverzichtbar ist es an Plattenstößen, Materialwechseln, Ecken von Fenstern und Türen und über einer Wandheizung.');
      else if(up>0||op>0) notes.push('Auf Lehmbauplatten, Holzfaserplatten, an Materialwechseln und über einer Wandheizung gehört ein Armierungsgewebe in den Putz. Dafür das Häkchen oben setzen.');
      if(tot<10&&tot>0) notes.push(`Mit ${tot} mm Lehm bleibt die Feuchtepufferung gering. Spürbar wird sie ab etwa 10 bis 15 mm Lehm, darüber bringt mehr Dicke für das Raumklima kaum noch etwas.`);
      else if(tot>0) notes.push(`${tot} mm Lehm reichen für eine gute Feuchtepufferung. Bei den täglichen Schwankungen arbeiten vor allem die oberen 1,5 bis 2 cm. Wichtig ist eine offene Oberfläche: Dispersions- oder Latexfarbe würde die Wirkung weitgehend aufheben.`);
      if(up+op+ds>0) notes.push(`Aus dem frischen Putz verdunsten rund ${Math.round(wasser/10)*10} Liter Wasser. Querlüften, im Winter heizen und lüften, aber nicht mit dem Heizlüfter direkt auf die Wand blasen. Zu langsame Trocknung führt zu Schimmelflecken, zu schnelle zu Rissen.${up>=15?' Ab 15 mm Schichtdicke empfehlen die Hersteller, täglich Temperatur, Luftfeuchte und Lüftung zu notieren.':''}`);
      if(up>0&&A>0) notes.push(bb?(bbKosten<sackKosten?`Erdfeuchte Ware im Big Bag spart hier gegenüber Sackware rund ${eur(sackKosten-bbKosten,5)}. Sie muss innerhalb weniger Monate verarbeitet werden und wird meist mit einer Mörtelpumpe oder einem Zwangsmischer angemacht.`:`Sackware wäre bei dieser Menge mit rund ${eur(sackKosten,5)} günstiger als der Big Bag mit Fracht. Erdfeucht lohnt sich ungefähr ab 25 bis 40 m² Wand.`)
        :(bbKosten<sackKosten?`Bei dieser Menge wäre erdfeuchter Unterputz im Big Bag mit rund ${eur(bbKosten,5)} inklusive Fracht günstiger als ${eur(sackKosten,5)} für Säcke. Er muss aber zügig verarbeitet werden.`:'Sackware ist bei dieser Menge die günstigere Wahl. Erdfeuchter Lehm im Big Bag lohnt sich wegen der Fracht erst ab etwa 25 bis 40 m² Wand.'));
      const nL=lagen+(op>0?1:0)+(en===2?1:0);
      if(v.LO===0&&nL&&A>0) notes.push(`Arbeitszeit beim Selbermachen: Einsteiger brauchen grob eine Stunde pro m² und Lage, hier also rund ${Math.round(A*nL)} Stunden ohne Vorbereitung und Trocknungspausen. Ein Fachbetrieb schafft etwa 20 Minuten pro m² und Lage.`);
      notes.push('Nicht eingerechnet: Grundierung oder Putzträger für glatte, stark saugende oder hölzerne Untergründe. Lege vorab eine Probefläche an, um Haftung und Verbrauch zu prüfen. Die Preise sind Beispielpreise aus dem Online-Handel, Stand Dezember 2026.');
      /* Wandaufbau im Schnitt, Schichten maßstäblich */
      const it=[], W0=.02, mm=.001, H=.03; let x=W0;
      it.push({k:'wall',x:0,z:0,w:W0,h:H});
      if(up>0){it.push({k:'clay',x,z:0,w:up*mm,h:H}); if(gewebe) it.push({k:'mesh',x:x+up*mm*.7,z:0,w:.0004,h:H}); x+=up*mm;}
      else if(gewebe&&op>0) it.push({k:'mesh',x:x+op*mm*.5,z:0,w:.0004,h:H});
      if(op>0){it.push({k:'fine',x,z:0,w:op*mm,h:H}); x+=op*mm;}
      if(en===2){it.push({k:'paint',x,z:0,w:2*mm,h:H}); x+=2*mm;}
      if(en===1){it.push({k:'paint',x,z:0,w:.0006,h:H}); x+=.0006;}
      return {pieces:[],extras,hw:0,
        sub:`${fmt(A,1)} m² Putzfläche, ${fmt(kg,0)} kg Lehmputz${en===1?` und ${fmt(kgF,1)} kg Lehmfarbe`:''}.`,
        summary:[[`${fmt(A,1)} m²`,'Putzfläche'],[`${tot} mm`,'Lehm gesamt'],[`${fmt(kg,0)} kg`,'Lehmputz'],[`ca. ${tage} Tage`,'Trocknungszeit']],
        notes,
        side:{title:'Wandaufbau im Schnitt',w:x+.008,zTop:H,noGround:1,noLeft:1,topLabel:tot?`${tot} mm Lehm`:'kein Putz',dimW:x,x0:0,items:it}};
    }
  }
};

/* Kopfband unter 45°: am Pfosten senkrecht, an der Pfette waagrecht abgeschnitten, damit beide Enden bündig anliegen.
   xf = Pfostenseite, zt = Pfettenunterkante, d = Abstand der Innenkante vom Eck, bw = Holzbreite, dir = 1 nach rechts / -1 nach links */
function kopfband(xf,zt,d,bw,dir){
  const c=bw*Math.SQRT2;
  return {k:'beam',pts:[[xf,zt-d-c],[xf,zt-d],[xf+dir*d,zt],[xf+dir*(d+c),zt]]};
}

/* Unterkonstruktion einer Terrasse: Hölzer 4,5 × 7 cm quer zu den Dielen, optional auf Grundhölzern 7 × 7 cm.
   L = Länge in Dielenrichtung, B = Breite, u = max. Achsabstand, A = Auflagerabstand */
function terrassenUK(L,B,u,A,kreuz){
  const e=.04, nu=Math.ceil((L-2*e)/u-1e-9)+1, ua=(L-2*e)/(nu-1), xs=[];
  for(let i=0;i<nu;i++) xs.push(e+i*ua);
  const pieces=[piece('Unterkonstruktion',4.5,7,B,nu)], padPos=[];
  let ys=[];
  if(kreuz){
    const ng=Math.ceil((B-.1)/A-1e-9)+1, ga=(B-.1)/(ng-1);
    for(let i=0;i<ng;i++) ys.push(.05+i*ga);
    pieces.push(piece('Grundhölzer',7,7,L,ng));
    const np=Math.ceil(L/1-1e-9)+1, pa=(L-.1)/(np-1);
    ys.forEach(y=>{for(let j=0;j<np;j++) padPos.push([.05+j*pa,y]);});
  } else {
    const np=Math.ceil((B-.1)/A-1e-9)+1, pa=(B-.1)/(np-1);
    xs.forEach(x=>{for(let j=0;j<np;j++) padPos.push([x,.05+j*pa]);});
  }
  /* Seitenansicht als Ausschnitt entlang der Dielen: Anfang der Terrasse mit zwei Hölzern */
  const side=td=>{
    const w=Math.min(L,e+ua+.25), it=[], ph=.04, gh=kreuz?.07:0, z1=ph+gh, z2=z1+.07;
    if(kreuz){ [.12,Math.min(w-.08,1.05)].forEach(x=>{ if(x<w) it.push({k:'post',x:x-.05,z:0,w:.1,h:ph}); });
      it.push({k:'beam',x:0,z:ph,w,h:gh}); }
    xs.filter(x=>x<w).forEach(x=>{ if(!kreuz) it.push({k:'post',x:x-.05,z:0,w:.1,h:ph}); it.push({k:'beam',x:x-.0225,z:z1,w:.045,h:.07}); });
    if(td) it.push({k:'board',x:0,z:z2,w,h:td/100});
    else it.push({k:'hidden',x:0,z:z2,w,h:.028});
    return {w,zTop:z2+(td?td/100:.028),items:it,topLabel:`Ausschnitt: ${fmt(w)} m ab Terrassenrand`};
  };
  return {pieces,nu,u:ua,xs,ys,pads:padPos.length,padPos,side};
}

function qsIcon(b,h){const s=1.5,W=Math.max(b*s,3),H=Math.max(h*s,3);
  return `<svg width="${W+2}" height="${H+2}" aria-hidden="true"><rect x="1" y="1" width="${W}" height="${H}" fill="var(--timber-soft)" stroke="var(--timber)"/></svg>`;}

const dim=(n,u)=>u==='cm'?cm(Math.round(n*1000)/10)+' cm':fmt(n)+' m';
function planSvg(plan,label){
  const padL=38,padT=30,padR=10,padB=10, top=plan.top||0, x0=plan.x0||0, x1=plan.x1||plan.w, bot=plan.bottom||plan.h;
  const s=Math.min(330/(x1-x0),(plan.maxH||190)/(bot-top));
  const W=(x1-x0)*s+padL+padR, H=(bot-top)*s+padT+padB;
  const X=x=>padL+(x-x0)*s, Y=y=>padT+(y-top)*s;
  const pst={beam:'fill="var(--timber-soft)" stroke="var(--timber)" stroke-width=".8"',post:'fill="var(--plan)"',
    hidden:'fill="none" stroke="var(--muted)" stroke-dasharray="3 2"',outline:'fill="none" stroke="var(--muted)" stroke-dasharray="4 3"',
    mattress:'fill="var(--plan)" fill-opacity=".14" stroke="var(--plan)" stroke-width="1.5" stroke-dasharray="5 3"'};
  pst.board=pst.beam;
  let g='';
  for(const i of plan.items){
    if(i.pts){g+=`<polygon points="${i.pts.map(([x,y])=>X(x).toFixed(1)+','+Y(y).toFixed(1)).join(' ')}" ${pst[i.k]} stroke-linejoin="round"/>`;continue;}
    if(i.k==='label'){g+=`<text x="${X(i.x).toFixed(1)}" y="${Y(i.y).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="${i.size||10}" fill="var(--muted)" font-family="Barlow, system-ui, sans-serif">${i.text}</text>`;continue;}
    const a=`x="${X(i.x)}" y="${Y(i.y)}" width="${Math.max(i.w*s,1.2)}" height="${Math.max(i.h*s,1.2)}"`;
    if(i.k==='outline') g+=`<rect ${a} fill="none" stroke="var(--muted)" stroke-dasharray="4 3"/>`;
    else if(i.k==='beam'||i.k==='board') g+=`<rect ${a} fill="var(--timber-soft)" stroke="var(--timber)" stroke-width=".8"/>`;
    else if(i.k==='post') g+=`<rect ${a} fill="var(--plan)"/>`;
    else if(i.k==='hidden') g+=`<rect ${a} fill="none" stroke="var(--muted)" stroke-dasharray="3 2"/>`;
    else if(i.k==='wall') g+=`<rect ${a} fill="var(--muted)"/>`;
    else if(i.k==='mattress') g+=`<rect ${a} ${pst.mattress} rx="3"/>`;
  }
  const x1d=X(0), x2=X(plan.w), y1=Y(0), y2=Y(plan.h), t='font-size="12" fill="var(--ink)" font-family="Barlow, system-ui, sans-serif"';
  g+=`<path d="M${x1d} 14H${x2}M${x1d} 9V19M${x2} 9V19M18 ${y1}V${y2}M13 ${y1}H23M13 ${y2}H23" stroke="var(--muted)"/>`;
  g+=`<text x="${(x1d+x2)/2}" y="10" text-anchor="middle" ${t}>${dim(plan.w,plan.unit)}</text>`;
  g+=`<text x="12" y="${(y1+y2)/2}" text-anchor="middle" ${t} transform="rotate(-90 12 ${(y1+y2)/2})">${dim(plan.h,plan.unit)}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${plan.title||'Draufsicht'} ${label}">${g}</svg>`;
}

/* Seitenansicht: x nach rechts, z = Höhe über Boden */
function sideSvg(v,label){
  const x0=v.x0||0, x1=v.w, zt=v.zTop, r=n=>Math.round(n*10)/10;
  const padL=38,padT=30,padB=14,padR=v.right?40:12;
  const s=Math.min(330/(x1-x0),190/zt);
  const W=r((x1-x0)*s+padL+padR), H=r(zt*s+padT+padB);
  const X=x=>r(padL+(x-x0)*s), Y=z=>r(padT+(zt-z)*s);
  const st={beam:'fill="var(--timber-soft)" stroke="var(--timber)" stroke-width=".8"',
    post:'fill="var(--plan)"', hidden:'fill="none" stroke="var(--muted)" stroke-dasharray="3 2"',
    wall:'fill="var(--rule)"', clay:'fill="#B98A5E"', fine:'fill="#DCC19E"', paint:'fill="#F1E6D4" stroke="#C9AE8A" stroke-width=".6"',
    mesh:'fill="none" stroke="#6E5A44" stroke-width="1.4" stroke-dasharray="3 2"', mattress:'fill="var(--plan)" fill-opacity=".14" stroke="var(--plan)" stroke-width="1.5" stroke-dasharray="5 3"'};
  st.board=st.beam;
  let g='';
  for(const i of v.items){
    if(i.pts) g+=`<polygon points="${i.pts.map(([x,z])=>X(x)+','+Y(z)).join(' ')}" ${st[i.k]} stroke-linejoin="round"/>`;
    else if(i.k==='mesh') g+=`<path d="M${X(i.x)} ${Y(i.z+i.h)}V${Y(i.z)}" ${st.mesh}/>`;
    else g+=`<rect x="${X(i.x)}" y="${Y(i.z+i.h)}" width="${r(Math.max(i.w*s,1.2))}" height="${r(Math.max(i.h*s,1.2))}" ${st[i.k]}/>`;
  }
  if(v.wallLabel){const wx=r(X(x0)+(X(0)-X(x0))/2+4), wy=r((Y(0)+Y(zt))/2);
    g+=`<text x="${wx}" y="${wy}" text-anchor="middle" font-size="11" fill="var(--muted)" font-family="Barlow, system-ui, sans-serif" transform="rotate(-90 ${wx} ${wy})">Hauswand</text>`;}
  /* Boden mit Schraffur */
  const gx0=X(x0)-6, gx1=X(x1)+6, gy=Y(0);
  if(!v.noGround){
    let hatch=''; for(let x=gx0+4;x<=gx1;x+=8) hatch+=`M${r(x)} ${gy}l-5 6`;
    g+=`<path d="M${r(gx0)} ${gy}H${r(gx1)}" stroke="var(--muted)" stroke-width="1.5"/><path d="${hatch}" stroke="var(--muted)" stroke-width=".7"/>`;
  }
  /* Bemaßung: Breite oben, Gesamthöhe links, optional Pfostenhöhe rechts */
  const t='font-size="12" fill="var(--ink)" font-family="Barlow, system-ui, sans-serif"';
  const xa=X(0), xb=X(v.dimW||x1), zl=v.left||zt, ya=Y(zl);
  g+=`<path d="M${xa} 14H${xb}M${xa} 9V19M${xb} 9V19${v.noLeft?'':`M18 ${ya}V${gy}M13 ${ya}H23M13 ${gy}H23`}" stroke="var(--muted)"/>`;
  g+=`<text x="${r((xa+xb)/2)}" y="10" text-anchor="middle" ${t}>${v.topLabel||dim(v.dimW||x1,v.unit)}</text>`;
  if(!v.noLeft) g+=`<text x="12" y="${r((ya+gy)/2)}" text-anchor="middle" ${t} transform="rotate(-90 12 ${r((ya+gy)/2)})">${dim(zl,v.unit)}</text>`;
  if(v.right){const xr=W-24, yr=Y(v.right), ym=r((yr+gy)/2);
    g+=`<path d="M${xr} ${yr}V${gy}M${xr-5} ${yr}H${xr+5}M${xr-5} ${gy}H${xr+5}" stroke="var(--muted)"/>`;
    g+=`<text x="${W-6}" y="${ym}" text-anchor="middle" ${t} transform="rotate(-90 ${W-6} ${ym})">${dim(v.right,v.unit)}</text>`;}
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Seitenansicht ${label}">${g}</svg>`;
}

function mount(root){
  const key=root.dataset.rechner, p=PROJECTS[key];
  if(!p) return;
  const woods=(p.woods||[]).filter(k=>PREISE[k]), hasWood=woods.length>0, copyLabel=p.copyLabel||'Holzliste kopieren';
  const s={vals:Object.fromEntries(p.fields.map(f=>[f.id,f.value])),wood:woods[0],price:hasWood?PREISE[woods[0]].preis:0,waste:10,opt:false};
  /* Werte aus der Adresse übernehmen (z. B. vom Gartenplaner: ?L=5.6&B=3.4&opt=1&holz=bsh) */
  try{const u=new URLSearchParams(location.search);
    p.fields.forEach(f=>{const x=parseFloat(u.get(f.id)); if(isNaN(x)) return;
      if(f.options){ if(f.options.some(o=>o[0]===x)) s.vals[f.id]=x; } else s.vals[f.id]=Math.min(f.max,Math.max(f.min,x));});
    if(u.get('opt')==='1') s.opt=true;
    const h=u.get('holz'); if(h&&woods.includes(h)){s.wood=h; s.price=PREISE[h].preis;}}catch(e){}
  /* Rechner, die im Gartenplaner vorkommen (nur deutsche Seiten, dort ist window.GARTENPLANER gesetzt) */
  const planer=typeof window!=='undefined'&&window.GARTENPLANER&&['carport','terrassendach','holzterrasse','hochbeet','gartenzaun','gluehweinhuette'].includes(key);
  root.innerHTML=`
  <div class="tool">
    <section aria-label="Eingaben">
      <h2>Maße eingeben</h2>
      <div class="fields"></div>
      <div class="plan"><h2 class="plan-title">Draufsicht</h2><div class="plan-svg"></div>
        <h2 class="side-title">Seitenansicht</h2><div class="side-svg"></div>
        <div class="legend">${p.legend?p.legend.map(([st,l])=>`<span><i class="sw" style="${st}"></i>${l}</span>`).join(''):`${p.postLabel===null?'':`<span><i class="sw" style="background:var(--plan)"></i>${p.postLabel||'Pfosten'}</span>`}<span><i class="sw" style="background:var(--timber-soft);border:1px solid var(--timber)"></i>Balken, Bretter</span><span><i class="sw" style="border:1px dashed var(--muted)"></i>verdeckt oder Umriss</span>${p.mattress?'<span><i class="sw" style="background:color-mix(in srgb,var(--plan) 14%,transparent);border:1.5px dashed var(--plan)"></i>Matratze</span>':''}`}</div>
      </div>
    </section>
    <section aria-label="Ergebnis" aria-live="polite">
      <h2>Kostenüberschlag</h2>
      <div class="total"></div><p class="sub"></p><dl class="stats" hidden></dl>
      <div class="tablebox"><table>
        <thead><tr><th>Bauteil</th><th>Querschnitt</th><th class="num">Länge</th><th class="num">Stück</th><th class="num">m³</th></tr></thead>
        <tbody></tbody><tfoot><tr><td colspan="4">Summe ohne Verschnitt</td><td class="num vol"></td></tr></tfoot>
      </table></div>
      <dl class="costlines"></dl>
      <ul class="notes"></ul>
      <div class="actions"><button class="btn copy" type="button">${copyLabel}</button><button class="btn ghost print" type="button">Drucken oder als PDF speichern</button>${planer?'<a class="btn ghost planer-link" href="/gartenplaner/">Im Gartenplaner platzieren</a>':''}</div>
    </section>
  </div>`;
  const q=sel=>root.querySelector(sel), fields=q('.fields');

  function numField(id,label,unit,val,min,max,step,set,wide){
    const d=document.createElement('div'); d.className='field'+(wide?' wide':'');
    const fid=`${key}_${id}`;
    d.innerHTML=`<label for="${fid}">${label}</label><div class="inputbox"><input id="${fid}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" value="${val}"><span class="unit">${unit}</span></div>`;
    const inp=d.querySelector('input');
    inp.addEventListener('input',()=>{const x=parseFloat(inp.value); if(!isNaN(x)){set(Math.min(max,Math.max(min,x)));update();}});
    inp.addEventListener('change',()=>{let x=parseFloat(inp.value); if(isNaN(x)) x=min; x=Math.min(max,Math.max(min,x)); inp.value=x; set(x); update();});
    return d;
  }
  function selField(f){
    const d=document.createElement('div'); d.className='field'; const fid=`${key}_${f.id}`;
    d.innerHTML=`<label for="${fid}">${f.label}</label><div class="inputbox"><select id="${fid}">${f.options.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></div>`;
    const sel=d.querySelector('select'); sel.value=String(s.vals[f.id]);
    sel.addEventListener('change',()=>{s.vals[f.id]=parseFloat(sel.value);update();});
    return d;
  }
  p.fields.forEach(f=>fields.appendChild(f.options?selField(f):numField(f.id,f.label,f.unit,s.vals[f.id],f.min,f.max,f.step,x=>s.vals[f.id]=x)));
  if(hasWood){
    const w=document.createElement('div'); w.className='field wide';
    w.innerHTML=`<label for="${key}_wood">Holzart</label><div class="inputbox"><select id="${key}_wood">${woods.map(k=>`<option value="${k}">${PREISE[k].label}</option>`).join('')}</select></div>`;
    fields.appendChild(w);
    const pf=numField('price','Holzpreis','€/m³',s.price,100,10000,10,x=>s.price=x);
    fields.appendChild(pf);
    fields.appendChild(numField('waste','Verschnitt','%',s.waste,0,40,1,x=>s.waste=x));
    w.querySelector('select').value=s.wood;
    w.querySelector('select').addEventListener('change',e=>{s.wood=e.target.value;s.price=PREISE[s.wood].preis;pf.querySelector('input').value=s.price;update();});
  }
  if(p.option){
    const c=document.createElement('label'); c.className='check';
    c.innerHTML=`<input type="checkbox"${s.opt?' checked':''}> ${p.option}`;
    c.querySelector('input').addEventListener('change',e=>{s.opt=e.target.checked;update();});
    fields.appendChild(c);
  }

  let last;
  function update(){
    const r=p.calc(s.vals,s.opt), ex=r.extras||[], st=p.round||10, E=n=>eur(n,st);
    const vol=r.pieces.reduce((a,x)=>a+x.vol,0), volW=vol*(1+s.waste/100), wood=volW*s.price;
    const total=wood+r.hw+ex.reduce((a,x)=>a+x.cost,0);
    q('.total').textContent=`${E(total*.85)} bis ${E(total*1.15)}`;
    q('.sub').textContent=(r.sub||(hasWood?`${fmt(volW,3)} m³ ${PREISE[s.wood].label} inklusive ${s.waste} % Verschnitt.`:''))+' Die Spanne von ±15 % deckt regionale Preisunterschiede ab.';
    const sm=r.summary||[]; q('.stats').hidden=!sm.length;
    q('.stats').innerHTML=sm.map(([v,l])=>`<div><dt>${l}</dt><dd>${v}</dd></div>`).join('');
    q('.tablebox').hidden=!r.pieces.length;
    q('tbody').innerHTML=r.pieces.map(x=>`<tr><td class="name">${x.name}</td><td><span class="qs">${qsIcon(x.b,x.h)}${cm(x.b)} × ${cm(x.h)} cm</span></td><td class="num">${x.lenLabel||fmt(x.len)+' m'}</td><td class="num">${x.qty}</td><td class="num">${fmt(x.vol,3)}</td></tr>`).join('');
    q('.vol').textContent=fmt(vol,3);
    q('.costlines').innerHTML=(hasWood&&vol?`<dt>Holz (${fmt(volW,3)} m³ × ${s.price.toLocaleString('de-DE')} €)</dt><dd>${E(wood)}</dd>`:'')+
      ex.map(x=>`<dt>${x.label}: ${x.menge}${x.est===false?'':' (Schätzung)'}</dt><dd>${E(x.cost)}</dd>`).join('')+
      (r.hwLabel?`<dt>${r.hwLabel} (Schätzung)</dt><dd>${E(r.hw)}</dd>`:'');
    q('.notes').innerHTML=r.notes.map(n=>`<li>${n}</li>`).join('');
    q('.plan-title').hidden=q('.plan-svg').hidden=!r.plan;
    if(r.plan) q('.plan-title').textContent=r.plan.title||'Draufsicht';
    q('.plan-svg').innerHTML=r.plan?planSvg(r.plan,p.label):'';
    const sti=q('.side-title'); sti.hidden=!r.side; sti.textContent=(r.side&&r.side.title)||'Seitenansicht'; sti.classList.toggle('first',!r.plan);
    q('.side-svg').innerHTML=r.side?sideSvg(r.side,p.label):'';
    last={r,volW,total};
    if(planer){const u=new URLSearchParams({add:key,...s.vals}); if(s.opt) u.set('opt','1'); if(s.wood) u.set('holz',s.wood); q('.planer-link').href='/gartenplaner/?'+u;}
    if(v3&&r.model) v3.update(r.model());
  }
  /* 3D-Ansicht: wird erst nachgeladen, wenn sie in die Nähe des sichtbaren Bereichs kommt */
  let v3=null;
  if(p.calc(s.vals,s.opt).model){
    const box=document.createElement('section'); box.className='v3d'; box.setAttribute('aria-label','3D-Ansicht');
    box.innerHTML='<h2>3D-Ansicht</h2><div class="v3d-host"><div class="v3d-stage"><p class="v3d-msg">3D-Ansicht wird geladen …</p></div></div>';
    q('.tool').appendChild(box);
    const fail=t=>{const m=box.querySelector('.v3d-msg'); if(m) m.textContent=t;};
    const load=()=>{
      let imp; try{imp=new Function('u','return import(u)');}catch(e){fail('Dein Browser kann die 3D-Ansicht nicht darstellen.');return;}
      imp(window.ANSICHT3D||'/assets/ansicht3d.js').then(m=>{
        v3=m.create(box.querySelector('.v3d-host'),{label:p.label});
        if(last&&last.r.model) v3.update(last.r.model());
      }).catch(()=>fail('Die 3D-Ansicht konnte nicht geladen werden. Draufsicht und Seitenansicht oben zeigen die Maße.'));
    };
    if('IntersectionObserver' in window){
      const io=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting)){io.disconnect();load();}},{rootMargin:'300px'});
      io.observe(box);
    } else load();
  }
  q('.copy').addEventListener('click',async e=>{
    const {r,volW,total}=last, btn=e.currentTarget, E=n=>eur(n,p.round||10);
    const text=[hasWood?`Holzliste ${p.label} (${PREISE[s.wood].label})`:`Materialliste ${p.label}`,
      ...(r.summary||[]).map(([v,l])=>`${l}: ${v}`),
      ...r.pieces.map(x=>`${x.qty} × ${x.name}, ${cm(x.b)} × ${cm(x.h)} cm, `+(x.lens?x.lens.map(l=>cm(l*100)).join(' / ')+' cm':fmt(x.len)+' m')),
      ...(volW?[`Gesamt: ${fmt(volW,3)} m³ inkl. ${s.waste} % Verschnitt`]:[]),
      ...(r.extras||[]).map(x=>`${x.label}: ${x.menge}`),
      `Kostenüberschlag: ${E(total*.85)} bis ${E(total*1.15)}`].join('\n');
    try{await navigator.clipboard.writeText(text);btn.textContent='Kopiert';}catch{btn.textContent='Kopieren nicht möglich';}
    setTimeout(()=>btn.textContent=copyLabel,1800);
  });
  q('.print').addEventListener('click',()=>window.print());
  update();
}

if(typeof document!=='undefined') document.querySelectorAll('[data-rechner]').forEach(mount);
if(typeof window!=='undefined') window.HBR={PROJECTS,PREISE,fmt,cm,eur};
if(typeof module!=='undefined') module.exports={PROJECTS};
})();
