/* Holzliste: freie Liste von Bauteilen, Kubikmeter, Kosten, Einkauf nach Liste oder in Handelslängen mit Schnittplan.
   Rechenteil oben (in Node testbar: tests/holzliste.test.js), Oberfläche unten (hängt sich an [data-holzliste]). */
(function () {
  'use strict';

  const SCHNITT = 0.005; // Sägeschnitt in m
  const EPS = 1e-9;

  /* Zahl aus Eingabe, Komma erlaubt; ungültig → NaN */
  function zahl(v) {
    if (typeof v === 'number') return v;
    const s = String(v == null ? '' : v).trim().replace(',', '.');
    if (!/^-?\d*\.?\d+$/.test(s)) return NaN;
    return Number(s);
  }

  /* Zeilen prüfen und rechnen. Ungültige Zeilen (Maß oder Anzahl fehlt) fallen weg. */
  function auswerten(rows, preise, verschnitt) {
    const v = 1 + (Number.isFinite(verschnitt) ? verschnitt : 0) / 100;
    const zeilen = [], gruppen = [], idx = {};
    let m3 = 0, kosten = 0;
    (rows || []).forEach(r => {
      const b = zahl(r.b), h = zahl(r.h), l = zahl(r.l), n = Math.round(zahl(r.n));
      if (![b, h, l, n].every(x => Number.isFinite(x) && x > 0)) return;
      const lfm = l * n, vol = b / 100 * h / 100 * lfm;
      const preis = (preise && preise[r.holz] && preise[r.holz].preis) || 0;
      zeilen.push({ name: r.name || '', b, h, l, n, holz: r.holz, lfm, m3: vol });
      m3 += vol;
      kosten += vol * v * preis;
      const key = `${b}x${h}|${r.holz}`;
      if (!(key in idx)) { idx[key] = gruppen.length; gruppen.push({ key, b, h, holz: r.holz, lfm: 0, m3: 0, stueck: 0 }); }
      const g = gruppen[idx[key]];
      g.lfm += lfm; g.m3 += vol; g.stueck += n;
    });
    return { zeilen, gruppen, m3, m3MitVerschnitt: m3 * v, kosten };
  }

  /* Teile auf Stangen einer Handelslänge verteilen (größte zuerst, erste passende Stange). */
  function packeAuf(L, teile, schnitt) {
    const stangen = [];
    teile.forEach(l => {
      let s = stangen.find(x => x.frei + EPS >= l);
      if (!s) { s = { teile: [], frei: L }; stangen.push(s); }
      s.teile.push(l);
      s.frei -= l + schnitt;
    });
    return stangen.map(s => ({ teile: s.teile, rest: Math.max(0, Math.round(s.frei * 1000) / 1000) }));
  }

  /* Beste Handelslänge wählen: am wenigsten Holz gesamt, bei Gleichstand die kürzere. */
  function packen(laengen, handel, schnitt = SCHNITT) {
    const H = [...handel].filter(x => x > 0).sort((a, b) => a - b);
    const max = H.length ? H[H.length - 1] : 0;
    const zuLang = laengen.filter(l => l > max + EPS);
    const teile = laengen.filter(l => l <= max + EPS).sort((a, b) => b - a);
    if (!teile.length) return { laenge: null, stangen: [], zuLang };
    let best = null;
    H.filter(L => L + EPS >= teile[0]).forEach(L => {
      const st = packeAuf(L, teile, schnitt), gesamt = st.length * L;
      if (!best || gesamt < best.gesamt - EPS) best = { laenge: L, stangen: st, gesamt };
    });
    return { laenge: best.laenge, stangen: best.stangen, zuLang };
  }

  const MAX_TEILE = 2000; // mehr Teile je Querschnitt werden nicht verteilt (Rechenzeit)

  /* Einkauf je Querschnitt und Holzart */
  function einkauf(zeilen, handel, schnitt = SCHNITT) {
    const gruppen = [], idx = {};
    zeilen.forEach(z => {
      const key = `${z.b}x${z.h}|${z.holz}`;
      if (!(key in idx)) { idx[key] = gruppen.length; gruppen.push({ key, b: z.b, h: z.h, holz: z.holz, lens: [] }); }
      const g = gruppen[idx[key]];
      for (let i = 0; i < z.n && g.lens.length <= MAX_TEILE; i++) g.lens.push(z.l);
    });
    return gruppen.map(g => {
      if (g.lens.length > MAX_TEILE) return { key: g.key, b: g.b, h: g.h, holz: g.holz, laenge: null, stangen: [], zuLang: [], zuViele: true };
      const p = packen(g.lens, handel, schnitt);
      return { key: g.key, b: g.b, h: g.h, holz: g.holz, laenge: p.laenge, stangen: p.stangen, zuLang: p.zuLang };
    });
  }

  /* Liste für den Teilen-Link: kompakt als JSON-Array, Base64url */
  function kodieren(rows) {
    const json = JSON.stringify(rows.map(r => [r.name, r.b, r.h, r.l, r.n, r.holz]));
    return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function dekodieren(s) {
    if (!s) return null;
    try {
      const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
      const arr = JSON.parse(decodeURIComponent(escape(atob(b64))));
      if (!Array.isArray(arr)) return null;
      return arr.filter(a => Array.isArray(a) && a.length === 6)
        .map(([name, b, h, l, n, holz]) => ({ name: String(name), b, h, l, n, holz: String(holz) }));
    } catch (e) { return null; }
  }

  /* ---------- Oberfläche ---------- */
  function oberflaeche(box) {
    const PREISE = ((window.HOLZPREISE || {}).hoelzer) || {};
    const HOLZ = Object.keys(PREISE);
    const HANDEL = [2, 2.5, 3, 4, 5];
    const BEISPIEL = [
      { name: 'Pfosten', b: 12, h: 12, l: 2.4, n: 4, holz: 'kvh' },
      { name: 'Riegel', b: 8, h: 10, l: 3, n: 6, holz: 'kvh' },
      { name: 'Latten', b: 2.4, h: 4.8, l: 1.2, n: 20, holz: 'fichte' }
    ].map(r => ({ ...r, holz: PREISE[r.holz] ? r.holz : HOLZ[0] }));
    const fmt = (n, d = 0) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
    const eur = n => fmt(Math.round(n / 10) * 10) + ' €';
    const cm = n => fmt(n, n % 1 ? 1 : 0);
    const m = n => fmt(n, 2) + ' m';
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const holzName = k => (PREISE[k] && PREISE[k].label) || k;
    const KEY = 'holzliste-v1';

    let S = { rows: BEISPIEL.map(r => ({ ...r })), verschnitt: 10, modus: 'liste', handel: HANDEL.slice() };
    try { const g = JSON.parse(localStorage.getItem(KEY) || 'null'); if (g && Array.isArray(g.rows)) S = { ...S, ...g }; } catch (e) { }
    const ausLink = dekodieren(new URLSearchParams(location.search).get('l'));
    if (ausLink && ausLink.length) S.rows = ausLink;
    S.rows.forEach(r => { if (!PREISE[r.holz]) r.holz = HOLZ[0]; });
    const speichern = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };

    const opt = sel => HOLZ.map(k => `<option value="${k}"${k === sel ? ' selected' : ''}>${esc(holzName(k))}</option>`).join('');
    box.innerHTML = `<div class="hl">
  <div class="hl-kopf" aria-hidden="true"><span>Bezeichnung</span><span>Breite</span><span>Höhe</span><span>Länge</span><span>Anzahl</span><span>Holzart</span><span></span></div>
  <div class="hl-zeilen"></div>
  <p class="hl-knoepfe"><button type="button" class="btn ghost hl-plus">+ Zeile</button> <button type="button" class="btn ghost hl-leeren">Liste leeren</button>
    <label class="hl-verschnitt">Verschnitt <span class="inputbox"><input type="number" inputmode="decimal" min="0" max="40" step="1" value="${S.verschnitt}"><span class="unit">%</span></span></label></p>
  <div class="hl-ergebnis" aria-live="polite">
    <h2>Holzmenge und Kosten</h2>
    <p class="total"></p><p class="sub hl-sub"></p>
    <div class="tablebox"><table><thead><tr><th>Querschnitt</th><th>Holzart</th><th class="num">Stück</th><th class="num">Laufmeter</th><th class="num">m³</th><th class="num">ca. Preis</th></tr></thead><tbody class="hl-gruppen"></tbody></table></div>
    <h2>Bestellen</h2>
    <div class="hl-modus" role="radiogroup" aria-label="Bestellart">
      <label class="check"><input type="radio" name="hl-modus" value="liste"${S.modus === 'liste' ? ' checked' : ''}> nach Liste, in Wunschlängen (Holzhändler, Zimmerei)</label>
      <label class="check"><input type="radio" name="hl-modus" value="handel"${S.modus === 'handel' ? ' checked' : ''}> in Handelslängen, mit Schnittplan (Baumarkt)</label>
    </div>
    <p class="hl-handel">Handelslängen: ${HANDEL.map(L => `<label class="hl-len"><input type="checkbox" value="${L}"${S.handel.includes(L) ? ' checked' : ''}> ${fmt(L, L % 1 ? 1 : 0)} m</label>`).join(' ')}</p>
    <div class="hl-bestellung"></div>
    <p class="actions hl-aktionen"><button type="button" class="btn hl-teilen" data-umami-event="holzliste-teilen">Link zur Liste kopieren</button> <button type="button" class="btn ghost hl-kopieren" data-umami-event="holzliste-kopieren">Als Tabelle kopieren (Excel)</button> <button type="button" class="btn ghost hl-drucken" data-umami-event="holzliste-drucken">Drucken oder als PDF speichern</button></p>
    <p class="hl-meldung sub" role="status"></p>
  </div>
</div>`;
    const $ = s => box.querySelector(s);
    const zeilenBox = $('.hl-zeilen');

    function zeileHtml(r, i) {
      const f = (k, label, unit, step) => `<label class="hl-f hl-f-${k}"><span class="hl-l">${label}</span><span class="inputbox"><input data-k="${k}" type="text" inputmode="decimal" value="${esc(typeof r[k] === 'number' ? String(r[k]).replace('.', ',') : (r[k] ?? ''))}" aria-label="${label} Zeile ${i + 1}"${step ? '' : ''}>${unit ? `<span class="unit">${unit}</span>` : ''}</span></label>`;
      return `<div class="hl-zeile" data-i="${i}">
  <label class="hl-f hl-f-name"><span class="hl-l">Bezeichnung</span><span class="inputbox"><input data-k="name" type="text" value="${esc(r.name || '')}" aria-label="Bezeichnung Zeile ${i + 1}" placeholder="z. B. Pfosten"></span></label>
  ${f('b', 'Breite', 'cm')}${f('h', 'Höhe', 'cm')}${f('l', 'Länge', 'm')}${f('n', 'Anzahl', 'Stk')}
  <label class="hl-f hl-f-holz"><span class="hl-l">Holzart</span><span class="inputbox"><select data-k="holz" aria-label="Holzart Zeile ${i + 1}">${opt(r.holz)}</select></span></label>
  <button type="button" class="hl-weg" aria-label="Zeile ${i + 1} löschen" title="Zeile löschen">×</button>
</div>`;
    }
    function zeilenZeichnen() { zeilenBox.innerHTML = S.rows.map(zeileHtml).join(''); }

    function schnittplan(e) {
      const sig = {}, liste = [];
      e.stangen.forEach(s => { const k = s.teile.join('|'); if (!(k in sig)) { sig[k] = liste.length; liste.push({ s, n: 0 }); } liste[sig[k]].n++; });
      return liste.map(({ s, n }) => {
        let x = 0; const W = 600, sc = W / e.laenge;
        const teile = s.teile.map(l => { const r = `<g><rect x="${x * sc}" y="0" width="${l * sc}" height="30" class="hl-teil"><title>${m(l)}</title></rect>${l * sc > 34 ? `<text x="${(x + l / 2) * sc}" y="20" text-anchor="middle">${fmt(l * 100, 0)}</text>` : ''}</g>`; x += l + SCHNITT; return r; }).join('');
        const rest = s.rest > 0.001 ? `<rect x="${(e.laenge - s.rest) * sc}" y="0" width="${s.rest * sc}" height="30" class="hl-rest"><title>Rest ${m(s.rest)}</title></rect>` : '';
        return `<div class="hl-stange"><span class="hl-anz">${n} ×</span><svg viewBox="0 0 ${W} 30" preserveAspectRatio="none" role="img" aria-label="${n} Stange(n) à ${m(e.laenge)}: ${s.teile.map(l => fmt(l * 100, 0) + ' cm').join(', ')}, Rest ${fmt(s.rest * 100, 0)} cm">${teile}${rest}</svg><span class="hl-restcm">Rest ${fmt(s.rest * 100, 0)} cm</span></div>`;
      }).join('');
    }

    function rechnen() {
      const r = auswerten(S.rows, PREISE, S.verschnitt);
      if (!r.zeilen.length) {
        $('.total').textContent = '–'; $('.hl-sub').textContent = 'Trag mindestens eine Zeile mit Breite, Höhe, Länge und Anzahl ein.';
        $('.hl-gruppen').innerHTML = ''; $('.hl-bestellung').innerHTML = ''; return r;
      }
      const lfm = r.zeilen.reduce((a, z) => a + z.lfm, 0);
      $('.total').textContent = fmt(r.m3MitVerschnitt, 3) + ' m³';
      $('.hl-sub').textContent = `${fmt(r.m3, 3)} m³ ohne und ${fmt(r.m3MitVerschnitt, 3)} m³ mit ${fmt(S.verschnitt)} % Verschnitt, zusammen ${fmt(lfm, 1)} Laufmeter. Kosten ca. ${eur(r.kosten * .85)} bis ${eur(r.kosten * 1.15)} mit Richtpreisen, Stand ${(window.HOLZPREISE || {}).stand || ''}.`;
      const v = 1 + S.verschnitt / 100;
      $('.hl-gruppen').innerHTML = r.gruppen.map(g => `<tr><td class="name">${cm(g.b)} × ${cm(g.h)} cm</td><td>${esc(holzName(g.holz))}</td><td class="num">${fmt(g.stueck)}</td><td class="num">${fmt(g.lfm, 1)}</td><td class="num">${fmt(g.m3, 3)}</td><td class="num">${eur(g.m3 * v * ((PREISE[g.holz] || {}).preis || 0))}</td></tr>`).join('');
      if (S.modus === 'liste') {
        const pos = {};
        r.zeilen.forEach(z => { const k = `${z.b}|${z.h}|${z.holz}|${z.l}`; (pos[k] = pos[k] || { ...z, n: 0, m3: 0 }); pos[k].n += z.n; pos[k].m3 += z.m3; });
        const P = Object.values(pos).sort((a, b) => a.holz.localeCompare(b.holz) || b.b * b.h - a.b * a.h || b.l - a.l);
        $('.hl-bestellung').innerHTML = `<div class="tablebox"><table><thead><tr><th>Querschnitt</th><th>Holzart</th><th class="num">Länge</th><th class="num">Stück</th><th class="num">m³</th></tr></thead><tbody>${P.map(p => `<tr><td class="name">${cm(p.b)} × ${cm(p.h)} cm</td><td>${esc(holzName(p.holz))}</td><td class="num">${m(p.l)}</td><td class="num">${fmt(p.n)}</td><td class="num">${fmt(p.m3, 3)}</td></tr>`).join('')}</tbody></table></div><p class="sub">Diese Liste kannst du so beim Holzhändler oder der Zimmerei bestellen. Viele schneiden KVH und BSH auf Wunschlänge zu.</p>`;
      } else {
        const H = S.handel.length ? S.handel : HANDEL;
        const E = einkauf(r.zeilen, H);
        $('.hl-bestellung').innerHTML = E.map(e => {
          const kopf = `<h3>${esc(holzName(e.holz))}, ${cm(e.b)} × ${cm(e.h)} cm</h3>`;
          const kauf = e.laenge ? `<p><strong>${fmt(e.stangen.length)} ${e.stangen.length === 1 ? 'Stange' : 'Stangen'} à ${m(e.laenge)}</strong> kaufen, Rest zusammen ${fmt(e.stangen.reduce((a, s) => a + s.rest, 0) * 100, 0)} cm.</p>${schnittplan(e)}` : '';
          if (e.zuViele) return `<div class="hl-gruppe">${kopf}<p class="hl-warn">Mehr als 2.000 Teile: Für so viele Teile rechnet die Seite keinen Schnittplan. Bestell diese Position nach Liste.</p></div>`;
          const lang = e.zuLang.length ? `<p class="hl-warn">${e.zuLang.length} ${e.zuLang.length === 1 ? 'Teil ist' : 'Teile sind'} länger als die längste Handelslänge (${e.zuLang.map(m).join(', ')}): nach Liste bestellen.</p>` : '';
          return `<div class="hl-gruppe">${kopf}${kauf}${lang}</div>`;
        }).join('') + `<p class="sub">Schnittplan mit 5 mm Sägeschnitt. Zahlen in den Balken: Länge der Teile in cm, grau: Rest.</p>`;
      }
      return r;
    }

    function alles() { speichern(); rechnen(); }
    zeilenZeichnen(); rechnen();
    $('.hl-handel').hidden = S.modus !== 'handel';

    zeilenBox.addEventListener('input', ev => {
      const z = ev.target.closest('.hl-zeile'); if (!z) return;
      S.rows[+z.dataset.i][ev.target.dataset.k] = ev.target.value; alles();
    });
    zeilenBox.addEventListener('change', ev => { if (ev.target.tagName === 'SELECT') { const z = ev.target.closest('.hl-zeile'); S.rows[+z.dataset.i].holz = ev.target.value; alles(); } });
    zeilenBox.addEventListener('click', ev => {
      const b = ev.target.closest('.hl-weg'); if (!b) return;
      S.rows.splice(+b.closest('.hl-zeile').dataset.i, 1); zeilenZeichnen(); alles();
    });
    $('.hl-plus').addEventListener('click', () => {
      const letzte = S.rows[S.rows.length - 1];
      S.rows.push({ name: '', b: '', h: '', l: '', n: '', holz: letzte ? letzte.holz : HOLZ[0] }); zeilenZeichnen(); alles();
      const neu = zeilenBox.querySelector('.hl-zeile:last-child input'); if (neu) neu.focus();
    });
    $('.hl-leeren').addEventListener('click', () => { S.rows = [{ name: '', b: '', h: '', l: '', n: '', holz: HOLZ[0] }]; zeilenZeichnen(); alles(); });
    $('.hl-verschnitt input').addEventListener('input', ev => { const v = zahl(ev.target.value); S.verschnitt = Number.isFinite(v) ? Math.min(40, Math.max(0, v)) : 0; alles(); });
    box.querySelectorAll('input[name="hl-modus"]').forEach(r => r.addEventListener('change', () => { S.modus = r.value; $('.hl-handel').hidden = S.modus !== 'handel'; alles(); }));
    box.querySelectorAll('.hl-len input').forEach(c => c.addEventListener('change', () => {
      S.handel = [...box.querySelectorAll('.hl-len input:checked')].map(x => +x.value); alles();
    }));
    const melden = t => { $('.hl-meldung').textContent = t; };
    async function kopieren(text, ok) {
      try { await navigator.clipboard.writeText(text); melden(ok); }
      catch (e) { window.prompt('Zum Kopieren markieren:', text); }
    }
    $('.hl-teilen').addEventListener('click', () => {
      const url = location.origin + location.pathname + '?l=' + kodieren(S.rows.filter(r => r.b || r.h || r.l || r.n));
      kopieren(url, 'Link kopiert. Wer ihn öffnet, sieht deine Liste.');
    });
    $('.hl-kopieren').addEventListener('click', () => {
      const r = rechnen(), z = s => String(s).replace(/\t|\n/g, ' ');
      const zeilen = [['Bezeichnung', 'Breite cm', 'Höhe cm', 'Länge m', 'Anzahl', 'Holzart', 'Laufmeter', 'm³'].join('\t'),
        ...r.zeilen.map(x => [z(x.name), fmt(x.b, 1), fmt(x.h, 1), fmt(x.l, 2), x.n, z(holzName(x.holz)), fmt(x.lfm, 2), fmt(x.m3, 4)].join('\t')),
        ['Summe', '', '', '', '', '', fmt(r.zeilen.reduce((a, x) => a + x.lfm, 0), 2), fmt(r.m3, 4)].join('\t')];
      kopieren(zeilen.join('\n'), 'Tabelle kopiert. In Excel oder Google Sheets einfügen.');
    });
    $('.hl-drucken').addEventListener('click', () => window.print());
  }

  const HL = { zahl, auswerten, packen, einkauf, kodieren, dekodieren };
  if (typeof module !== 'undefined' && module.exports) module.exports = HL;
  if (typeof window !== 'undefined') window.HL = HL;
  if (typeof document !== 'undefined') document.querySelectorAll('[data-holzliste]').forEach(oberflaeche);
})();
