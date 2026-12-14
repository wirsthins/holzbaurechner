/* Betonbeschichtung-Rechner: Material und Kosten für eine Bodenbeschichtung (Garage, Keller, Werkstatt).
   Verbrauchswerte aus technischen Datenblättern (Grundierung 0,3–0,6 kg/m², Rollbeschichtung ca. 0,3 kg/m² je Lage,
   Quarzsand-Abstreuung ca. 1,5 kg/m², Versiegelung ca. 0,7 kg/m², Kratzspachtel ca. 1,6 kg/m² je mm).
   Preise: Richtwerte, Stand Dezember 2026.
   Sprachen nach <html lang>: de (€, Formbau-Anfrage), en (metrisch, Preise je Region aus window.HOLZPREISE.beton),
   en-US (Fuß, sq ft, Gallonen, $). Gerechnet wird immer metrisch, die US-Fassung rechnet nur die Anzeige um. */
(function(){
  const box=document.getElementById('betonrechner'); if(!box) return;
  const lang=(document.documentElement.lang||'de').toLowerCase();
  const LOC=lang==='en-us'?'us':lang.indexOf('en')===0?'en':'de';
  const FT=0.3048, SQFT=FT*FT, KG_GAL=5.3, LB=2.20462;   // 1 gal Harz ≈ 5,3 kg (Dichte ca. 1,4)
  const T={
    de:{
      num:'de-DE', cur:n=>fmt(Math.round(n))+' €', unit:'m', area:'m²',
      sys:{rolle:['Rollbeschichtung Epoxid','Garage, Keller, Hobbyraum','ca. 0,3 mm'],
           quarz:['Dickbeschichtung mit Quarzsand','Werkstatt, stark befahren, rutschhemmend','ca. 2 bis 3 mm'],
           pu:['PU-Beschichtung','leicht elastisch, für Balkon und Bauteile, die arbeiten','ca. 0,4 mm']},
      ug:{gut:'eben und fest, nur reinigen und anschleifen',spachtel:'Risse, Ausbrüche oder Unebenheiten'},
      teil:{grund:'Grundierung Epoxid',ep2:'Beschichtung Epoxid, farbig (2 Lagen)',ep:'Beschichtung Epoxid, farbig',sand:'Quarzsand 0,3–0,8 mm (Abstreuung)',
            versieg:'Versiegelung Epoxid',pu2:'Beschichtung Polyurethan (2 Lagen)',kep:'Kratzspachtel: Epoxid',ksand:'Kratzspachtel: Quarzsand'},
      preis:{grund:13,ep:16,sand:1,versieg:18,pu:20},
      fach:{rolle:[30,60],quarz:[55,95],pu:[40,70],spachtel:[10,40]},
      h:{flaeche:'Deine Fläche',l:'Länge',b:'Breite',sys:'Beschichtung',ug:'Zustand des Betons',erg:'Material und Kosten',
         mat:'Material',verb:'Verbrauch',menge:'Menge',preis:'ca. Preis',js:'Bitte Länge und Breite eingeben.'},
      sub:(s)=>`${s.name}, Schichtdicke ${s.dicke}. Mengen mit 10 % Zuschlag, auf halbe Kilo aufgerundet.`,
      lines:['Material zum Selbermachen','Fachbetrieb inkl. Material und Vorbereitung','Arbeitstage bis zur letzten Lage'],
      notes:['Begehbar meist einen Tag nach der letzten Lage, mit dem Auto befahrbar nach etwa 7 Tagen. Maßgeblich sind die Angaben auf dem Gebinde.',
        'Zwischen zwei Lagen liegen je nach Produkt 12 bis 48 Stunden. Wird die Höchstzeit überschritten, muss die Fläche angeschliffen werden.',
        'Verarbeiten nur bei mindestens 10 °C, und der Boden muss mindestens 3 °C wärmer sein als der Taupunkt.'],
      klein:'Bei kleinen Flächen kommen beim Fachbetrieb Anfahrt und Mindestpauschale dazu, der Preis pro m² liegt dann höher.',
      riss:'Breite Risse werden vorher aufgeschnitten und mit Harz verfüllt. Ob ein Riss noch arbeitet, sollte sich ein Fachmann ansehen.',
      kleinAb:15, formbau:true
    },
    en:{
      num:'en-GB', unit:'m', area:'m²',
      sys:{rolle:['Rolled epoxy coating','garage, basement, hobby room','approx. 0.3 mm'],
           quarz:['Epoxy screed with quartz broadcast','workshop, heavy traffic, anti-slip','approx. 2 to 3 mm'],
           pu:['Polyurethane coating','slightly flexible, for balconies and slabs that move','approx. 0.4 mm']},
      ug:{gut:'level and sound, just clean and grind',spachtel:'cracks, spalling or uneven areas'},
      teil:{grund:'Epoxy primer',ep2:'Coloured epoxy floor paint (2 coats)',ep:'Coloured epoxy body coat',sand:'Quartz sand 0.3–0.8 mm (broadcast)',
            versieg:'Epoxy sealer coat',pu2:'Polyurethane floor coating (2 coats)',kep:'Scratch coat: epoxy',ksand:'Scratch coat: quartz sand'},
      h:{flaeche:'Your floor',l:'Length',b:'Width',sys:'Coating',ug:'Condition of the concrete',erg:'Materials and cost',
         mat:'Material',verb:'Usage',menge:'Amount',preis:'approx. price',js:'Please enter length and width.'},
      sub:(s)=>`${s.name}, film thickness ${s.dicke}. Amounts include 10 % extra, rounded up to the next half kilo.`,
      lines:['Materials for DIY','Contractor incl. materials and preparation','Working days to the last coat'],
      notes:['Usually walkable one day after the last coat and ready to drive on after about 7 days. Always follow the times on the tin.',
        'Leave 12 to 48 hours between coats, depending on the product. If you miss the maximum overcoat time, the surface has to be sanded.',
        'Only apply at 10 °C or above, and the floor must be at least 3 °C warmer than the dew point.'],
      klein:'On small floors contractors add a call-out or minimum charge, so the price per m² is higher.',
      riss:'Wide cracks are cut out and filled with resin first. If a crack is still moving, have it checked by a professional.',
      kleinAb:15
    },
    us:{
      num:'en-US', cur:n=>'$'+fmt(Math.round(n)), unit:'ft', area:'sq ft',
      sys:{rolle:['Rolled epoxy (2 coats)','garage, basement, hobby room','approx. 12 mils'],
           quarz:['Epoxy with quartz broadcast','shop, heavy traffic, anti-slip','approx. 1/16 to 1/8 in'],
           pu:['Epoxy base with polyaspartic/urethane topcoat','UV-stable, for garages with sun and temperature swings','approx. 16 mils']},
      ug:{gut:'flat and sound, just clean and grind',spachtel:'cracks, spalling or uneven areas'},
      teil:{grund:'Epoxy primer',ep2:'Pigmented epoxy (2 coats)',ep:'Pigmented epoxy body coat',sand:'Quartz sand (broadcast)',
            versieg:'Clear epoxy topcoat',pu2:'Epoxy base + polyaspartic/urethane topcoat',kep:'Patch coat: epoxy',ksand:'Patch coat: quartz sand'},
      preis:{grund:60,ep:90,sand:.5,versieg:110,pu:150},                // $ je Gallone, Sand $ je lb
      fach:{rolle:[3,7],quarz:[5,10],pu:[5,12],spachtel:[1,4]},          // $ je sq ft
      h:{flaeche:'Your floor',l:'Length',b:'Width',sys:'Coating',ug:'Condition of the concrete',erg:'Materials and cost',
         mat:'Material',verb:'Coverage',menge:'Amount',preis:'approx. price',js:'Please enter length and width.'},
      sub:(s)=>`${s.name}, thickness ${s.dicke}. Amounts include 10 % extra, rounded up to the next quarter gallon or 5 lb.`,
      lines:['Materials for DIY','Contractor incl. materials and prep','Working days to the last coat'],
      notes:['Walkable about a day after the last coat. Wait about 7 days before driving on epoxy, unless the label says otherwise.',
        'Recoat windows are typically 12 to 48 hours. Miss the window and you have to scuff-sand before the next coat.',
        'Apply only when air and slab are at least 50 °F, and the slab is at least 5 °F above the dew point.'],
      klein:'Small jobs often carry a minimum charge, so the price per square foot goes up.',
      riss:'Wide cracks are chased out and filled with epoxy or polyurea first. Moving cracks should be checked by a pro.',
      kleinAb:15
    }
  }[LOC];
  function fmt(n,d=0){return n.toLocaleString(T.num,{minimumFractionDigits:d,maximumFractionDigits:d});}
  if(LOC==='en'){
    const R=window.HOLZPREISE||{}, B=R.beton||{}, sym=R.symbol||'£';
    T.cur=n=>sym+fmt(Math.round(n));
    T.preis=B.material||{grund:14,ep:17,sand:1,versieg:19,pu:20};
    T.fach=B.fach||{rolle:[25,60],quarz:[50,100],pu:[45,80],spachtel:[5,20]};
  }
  const P=T.preis, F=T.fach, t=T.teil;
  const SYS={
    rolle:{teile:[['grund',0.4],['ep2',0.6]],tage:3},
    quarz:{teile:[['grund',0.4],['ep',1.2],['sand',1.5],['versieg',0.7]],tage:4},
    pu:{teile:[['grund',0.4],['pu2',0.7]],tage:3},
  };
  const PREISKEY={grund:'grund',ep2:'ep',ep:'ep',sand:'sand',ksand:'sand',versieg:'versieg',pu2:'pu',kep:'grund'};
  Object.keys(SYS).forEach(k=>{const s=T.sys[k]; Object.assign(SYS[k],{name:s[0],kurz:s[1],dicke:s[2],fach:F[k]});});
  const UG={gut:{name:T.ug.gut,extra:null},spachtel:{name:T.ug.spachtel,extra:{teile:[['kep',0.6],['ksand',1.0]],fach:F.spachtel,tage:1}}};
  const num=el=>{const x=parseFloat(String(el.value).replace(',','.'));return isFinite(x)&&x>0?x:NaN;};
  const opt=o=>Object.entries(o).map(([k,v])=>`<option value="${k}">${v.name}</option>`).join('');
  const us=LOC==='us', h=T.h;
  const dl=us?[20,20]:[6,3], mn=us?2:.5;

  box.innerHTML=`<div class="tool">
  <div>
    <h2>${h.flaeche}</h2>
    <div class="fields">
      <div class="field"><label for="bb-l">${h.l}</label><div class="inputbox"><input id="bb-l" type="number" inputmode="decimal" min="${mn}" step="${us?1:.1}" value="${dl[0]}"><span class="unit">${T.unit}</span></div></div>
      <div class="field"><label for="bb-b">${h.b}</label><div class="inputbox"><input id="bb-b" type="number" inputmode="decimal" min="${mn}" step="${us?1:.1}" value="${dl[1]}"><span class="unit">${T.unit}</span></div></div>
      <div class="field wide"><label for="bb-sys">${h.sys}</label><div class="inputbox"><select id="bb-sys">${opt(SYS)}</select></div></div>
      <div class="field wide"><label for="bb-ug">${h.ug}</label><div class="inputbox"><select id="bb-ug">${opt(UG)}</select></div></div>
    </div>
    <p class="bb-sysinfo sub" style="margin-top:1rem"></p>
  </div>
  <div aria-live="polite">
    <h2>${h.erg}</h2>
    <p class="total"></p>
    <p class="sub bb-sub"></p>
    <div class="tablebox"><table><thead><tr><th>${h.mat}</th><th class="num">${h.verb}</th><th class="num">${h.menge}</th><th class="num">${h.preis}</th></tr></thead><tbody></tbody></table></div>
    <dl class="costlines"></dl>
    <ul class="notes"></ul>${T.formbau?`
    <p class="actions"><a class="btn bb-anfrage" href="#" data-umami-event="formbau-anfrage-rechner">Angebot bei Formbau anfragen</a></p>`:''}
  </div>
</div>`;
  const $=s=>box.querySelector(s);
  const L=$('#bb-l'),B=$('#bb-b'),S=$('#bb-sys'),U=$('#bb-ug');

  /* eine Materialzeile: kg = Verbrauch je m², a = Fläche in m² */
  function zeile(k,kg,a){
    const p=P[PREISKEY[k]];
    if(!us){const m=Math.ceil(kg*a*1.1*2)/2; return [m*p,`<tr><td class="name">${t[k]}</td><td class="num">${fmt(kg,1)} kg/m²</td><td class="num">${fmt(m,1)} kg</td><td class="num">${T.cur(m*p)}</td></tr>`];}
    if(k==='sand'||k==='ksand'){const lb=Math.ceil(kg*a*1.1*LB/5)*5, je=kg*LB*SQFT*100;
      return [lb*p,`<tr><td class="name">${t[k]}</td><td class="num">${fmt(je,1)} lb/100 sq ft</td><td class="num">${fmt(lb)} lb</td><td class="num">${T.cur(lb*p)}</td></tr>`];}
    const gal=Math.ceil(kg*a*1.1/KG_GAL*4)/4, deck=KG_GAL/kg/SQFT;
    return [gal*p,`<tr><td class="name">${t[k]}</td><td class="num">${fmt(Math.round(deck/5)*5)} sq ft/gal</td><td class="num">${fmt(gal,2)} gal</td><td class="num">${T.cur(gal*p)}</td></tr>`];
  }

  function calc(){
    const l=num(L),b=num(B);
    if(!(l&&b)){$('.total').textContent='–';$('.bb-sub').textContent=h.js;$('tbody').innerHTML='';$('.costlines').innerHTML='';return;}
    const a=us?l*b*SQFT:l*b, flaeche=us?l*b:a, sys=SYS[S.value], ug=UG[U.value];
    const teile=[...(ug.extra?ug.extra.teile:[]),...sys.teile];
    let mat=0;
    const rows=teile.map(([k,kg])=>{const [c,html]=zeile(k,kg,a); mat+=c; return html;});
    $('tbody').innerHTML=rows.join('');
    let lo=sys.fach[0]*flaeche, hi=sys.fach[1]*flaeche;
    if(ug.extra){lo+=ug.extra.fach[0]*flaeche; hi+=ug.extra.fach[1]*flaeche;}
    $('.total').textContent=fmt(flaeche,!us&&flaeche<10?1:0)+' '+T.area;
    $('.bb-sub').textContent=T.sub(sys);
    $('.bb-sysinfo').textContent=`${sys.name}: ${sys.kurz}.`;
    const tage=sys.tage+(ug.extra?ug.extra.tage:0);
    $('.costlines').innerHTML=`<dt>${T.lines[0]}</dt><dd>${us?'approx.':LOC==='en'?'approx.':'ca.'} ${T.cur(mat)}</dd>`+
      `<dt>${T.lines[1]}</dt><dd>${T.cur(lo)} ${LOC==='de'?'bis':'to'} ${T.cur(hi)}</dd>`+
      `<dt>${T.lines[2]}</dt><dd>${tage}</dd>`;
    const n=[...T.notes];
    if(a<T.kleinAb) n.push(T.klein);
    if(ug.extra) n.push(T.riss);
    $('.notes').innerHTML=n.map(x=>`<li>${x}</li>`).join('');
    if(T.formbau){
      const body=`Hallo Formbau-Team,\n\nich interessiere mich für eine Betonbeschichtung.\n\nFläche: ${fmt(a,1)} m² (${fmt(l,1)} × ${fmt(b,1)} m)\nBeschichtung: ${sys.name}\nZustand des Betons: ${ug.name}\nOrt: \nRaum (Garage, Keller, Werkstatt …): \n\nViele Grüße\n`;
      $('.bb-anfrage').href=`mailto:moin@formbau-lippe.de?subject=${encodeURIComponent('Anfrage über holzbaurechner.de: Betonbeschichtung '+fmt(a,0)+' m²')}&body=${encodeURIComponent(body)}`;
    }
  }
  [L,B].forEach(el=>el.addEventListener('input',calc));
  [S,U].forEach(el=>el.addEventListener('change',calc));
  calc();
})();
