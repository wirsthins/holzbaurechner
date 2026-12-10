/* Betonbeschichtung-Rechner: Material und Kosten für eine Bodenbeschichtung (Garage, Keller, Werkstatt).
   Verbrauchswerte aus technischen Datenblättern (Grundierung 0,3–0,6 kg/m², Rollbeschichtung ca. 0,3 kg/m² je Lage,
   Quarzsand-Abstreuung ca. 1,5 kg/m², Versiegelung ca. 0,7 kg/m², Kratzspachtel ca. 1,6 kg/m² je mm).
   Preise: Richtwerte, Stand Dezember 2026. */
(function(){
  const box=document.getElementById('betonrechner'); if(!box) return;
  const FB={mail:'moin@formbau-lippe.de'};
  const SYS={
    rolle:{name:'Rollbeschichtung Epoxid',kurz:'Garage, Keller, Hobbyraum',fach:[30,60],
      teile:[['Grundierung Epoxid',0.4,13],['Beschichtung Epoxid, farbig (2 Lagen)',0.6,16]],tage:3,dicke:'ca. 0,3 mm'},
    quarz:{name:'Dickbeschichtung mit Quarzsand',kurz:'Werkstatt, stark befahren, rutschhemmend',fach:[55,95],
      teile:[['Grundierung Epoxid',0.4,13],['Beschichtung Epoxid, farbig',1.2,16],['Quarzsand 0,3–0,8 mm (Abstreuung)',1.5,1],['Versiegelung Epoxid',0.7,18]],tage:4,dicke:'ca. 2 bis 3 mm'},
    pu:{name:'PU-Beschichtung',kurz:'leicht elastisch, für Balkon und Bauteile, die arbeiten',fach:[40,70],
      teile:[['Grundierung Epoxid',0.4,13],['Beschichtung Polyurethan (2 Lagen)',0.7,20]],tage:3,dicke:'ca. 0,4 mm'},
  };
  const UG={
    gut:{name:'eben und fest, nur reinigen und anschleifen',extra:null},
    spachtel:{name:'Risse, Ausbrüche oder Unebenheiten',extra:{teile:[['Kratzspachtel: Epoxid',0.6,13],['Kratzspachtel: Quarzsand',1.0,1]],fach:[10,40],tage:1}},
  };
  const fmt=(n,d=0)=>n.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});
  const eur=n=>fmt(Math.round(n))+' €';
  const num=el=>{const x=parseFloat(String(el.value).replace(',','.'));return isFinite(x)&&x>0?x:NaN;};
  const opt=o=>Object.entries(o).map(([k,v])=>`<option value="${k}">${v.name}</option>`).join('');

  box.innerHTML=`<div class="tool">
  <div>
    <h2>Deine Fläche</h2>
    <div class="fields">
      <div class="field"><label for="bb-l">Länge</label><div class="inputbox"><input id="bb-l" type="number" inputmode="decimal" min="0.5" step="0.1" value="6"><span class="unit">m</span></div></div>
      <div class="field"><label for="bb-b">Breite</label><div class="inputbox"><input id="bb-b" type="number" inputmode="decimal" min="0.5" step="0.1" value="3"><span class="unit">m</span></div></div>
      <div class="field wide"><label for="bb-sys">Beschichtung</label><div class="inputbox"><select id="bb-sys">${opt(SYS)}</select></div></div>
      <div class="field wide"><label for="bb-ug">Zustand des Betons</label><div class="inputbox"><select id="bb-ug">${opt(UG)}</select></div></div>
    </div>
    <p class="bb-sysinfo sub" style="margin-top:1rem"></p>
  </div>
  <div aria-live="polite">
    <h2>Material und Kosten</h2>
    <p class="total"></p>
    <p class="sub bb-sub"></p>
    <div class="tablebox"><table><thead><tr><th>Material</th><th class="num">Verbrauch</th><th class="num">Menge</th><th class="num">ca. Preis</th></tr></thead><tbody></tbody></table></div>
    <dl class="costlines"></dl>
    <ul class="notes"></ul>
    <p class="actions"><a class="btn bb-anfrage" href="#" data-umami-event="formbau-anfrage-rechner">Angebot bei Formbau anfragen</a></p>
  </div>
</div>`;
  const $=s=>box.querySelector(s);
  const L=$('#bb-l'),B=$('#bb-b'),S=$('#bb-sys'),U=$('#bb-ug');

  function calc(){
    const l=num(L),b=num(B);
    if(!(l&&b)){$('.total').textContent='–';$('.bb-sub').textContent='Bitte Länge und Breite eingeben.';return;}
    const a=l*b, sys=SYS[S.value], ug=UG[U.value];
    const teile=[...(ug.extra?ug.extra.teile:[]),...sys.teile];
    let mat=0;
    const rows=teile.map(([n,kg,p])=>{const m=Math.ceil(kg*a*1.1*2)/2; mat+=m*p; return `<tr><td class="name">${n}</td><td class="num">${fmt(kg,1)} kg/m²</td><td class="num">${fmt(m,1)} kg</td><td class="num">${eur(m*p)}</td></tr>`;});
    $('tbody').innerHTML=rows.join('');
    let lo=sys.fach[0]*a, hi=sys.fach[1]*a;
    if(ug.extra){lo+=ug.extra.fach[0]*a; hi+=ug.extra.fach[1]*a;}
    $('.total').textContent=fmt(a,a<10?1:0)+' m²';
    $('.bb-sub').textContent=`${sys.name}, Schichtdicke ${sys.dicke}. Mengen mit 10 % Zuschlag, auf halbe Kilo aufgerundet.`;
    $('.bb-sysinfo').textContent=`${sys.name}: ${sys.kurz}.`;
    const tage=sys.tage+(ug.extra?ug.extra.tage:0);
    $('.costlines').innerHTML=`<dt>Material zum Selbermachen</dt><dd>ca. ${eur(mat)}</dd>`+
      `<dt>Fachbetrieb inkl. Material und Vorbereitung</dt><dd>${eur(lo)} bis ${eur(hi)}</dd>`+
      `<dt>Arbeitstage bis zur letzten Lage</dt><dd>${tage}</dd>`;
    const n=[
      `Begehbar meist einen Tag nach der letzten Lage, mit dem Auto befahrbar nach etwa 7 Tagen. Maßgeblich sind die Angaben auf dem Gebinde.`,
      `Zwischen zwei Lagen liegen je nach Produkt 12 bis 48 Stunden. Wird die Höchstzeit überschritten, muss die Fläche angeschliffen werden.`,
      `Verarbeiten nur bei mindestens 10 °C, und der Boden muss mindestens 3 °C wärmer sein als der Taupunkt.`];
    if(a<15) n.push('Bei kleinen Flächen kommen beim Fachbetrieb Anfahrt und Mindestpauschale dazu, der Preis pro m² liegt dann höher.');
    if(ug.extra) n.push('Breite Risse werden vorher aufgeschnitten und mit Harz verfüllt. Ob ein Riss noch arbeitet, sollte sich ein Fachmann ansehen.');
    $('.notes').innerHTML=n.map(x=>`<li>${x}</li>`).join('');
    const body=`Hallo Formbau-Team,\n\nich interessiere mich für eine Betonbeschichtung.\n\nFläche: ${fmt(a,1)} m² (${fmt(l,1)} × ${fmt(b,1)} m)\nBeschichtung: ${sys.name}\nZustand des Betons: ${ug.name}\nOrt: \nRaum (Garage, Keller, Werkstatt …): \n\nViele Grüße\n`;
    $('.bb-anfrage').href=`mailto:${FB.mail}?subject=${encodeURIComponent('Anfrage über holzbaurechner.de: Betonbeschichtung '+fmt(a,0)+' m²')}&body=${encodeURIComponent(body)}`;
  }
  [L,B].forEach(el=>el.addEventListener('input',calc));
  [S,U].forEach(el=>el.addEventListener('change',calc));
  calc();
})();
