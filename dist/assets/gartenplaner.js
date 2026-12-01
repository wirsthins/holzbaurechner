/* Holzbaurechner – Gartenplaner (Seite /gartenplaner/).
   Grundstück mit frei verschiebbaren Ecken, Objekte aus den Rechnern frei anordnen, 2D-Plan und 3D-Ansicht.
   Die Rechenlogik und die 3D-Modelle kommen aus rechner.js (window.HBR), Three.js und die Geometrie aus ansicht3d.js.
   Koordinaten: x nach Osten, y nach Süden (im 2D-Plan nach unten), z nach oben, alles in Metern.
   Plan-Format (localStorage, Link zum Teilen): {v:1, plot:[[x,y],…], objs:[{id,t,vals,opt,wood,x,y,r}]}, r = Drehung in Grad. */
let T, A, HBR;
const DEG = Math.PI / 180;
const SPEICHER = 'hbr-gartenplaner-v1';

/* Objekte, die einen Rechner haben: Link zur Rechnerseite */
const RECHNER = { carport: '/carport-rechner/', terrassendach: '/terrassenueberdachung-rechner/', holzterrasse: '/holzterrasse-rechner/',
  hochbeet: '/hochbeet-rechner/', gartenzaun: '/gartenzaun-rechner/', gluehweinhuette: '/gluehweinhuette-rechner/' };

/* Objekte nur für den Planer (ohne Holzliste) */
const EXTRA = {
  haus: { label: 'Haus', fields: [
      { id: 'W', label: 'Breite', unit: 'm', min: 4, max: 25, step: .1, value: 10 },
      { id: 'D', label: 'Tiefe', unit: 'm', min: 4, max: 25, step: .1, value: 9 },
      { id: 'H', label: 'Traufhöhe', unit: 'm', min: 2.5, max: 10, step: .1, value: 6 },
      { id: 'N', label: 'Dachneigung', unit: '°', min: 0, max: 50, step: 1, value: 35 }],
    model(v) {
      const M = [], a = Math.tan(v.N * DEG), u = .45, B = (c, box) => M.push({ c, box });
      B('house', [0, 0, 0, v.W, v.D, v.H]);
      if (v.N < 3) B('roof', [-.15, -.15, v.H, v.W + .15, v.D + .15, v.H + .35]);
      else {
        const ct = .22 / Math.cos(v.N * DEG), L = [[-u, v.H - a * u], [v.D / 2, v.H + a * v.D / 2], [v.D / 2, v.H + a * v.D / 2 + ct], [-u, v.H - a * u + ct]];
        M.push({ c: 'tile', prism: { plane: 'yz', pts: L, at: -u, t: v.W + 2 * u } },
          { c: 'tile', prism: { plane: 'yz', pts: L.map(([y, z]) => [v.D - y, z]), at: -u, t: v.W + 2 * u } },
          { c: 'house', prism: { plane: 'yz', pts: [[0, v.H], [v.D, v.H], [v.D / 2, v.H + a * v.D / 2 - .01]], at: .001, t: v.W - .002 } });
      }
      const nw = Math.max(1, Math.floor((v.W - .6) / 2.6));
      for (let z = .9; z + 1.3 < v.H - .25; z += 2.7)
        for (let i = 0; i < nw; i++) { const x = (i + .5) * v.W / nw; B('window', [x - .6, -.03, z, x + .6, 0, z + 1.3]); B('window', [x - .6, v.D, z, x + .6, v.D + .03, z + 1.3]); }
      return M;
    } },
  baum: { label: 'Baum', fields: [
      { id: 'H', label: 'Höhe', unit: 'm', min: 2, max: 20, step: .5, value: 6 },
      { id: 'K', label: 'Kronendurchmesser', unit: 'm', min: 1, max: 12, step: .5, value: 4 }],
    model(v) {
      const r = v.K / 2, top = v.H - r * .85;
      return [{ c: 'trunk', cyl: [0, 0, 0, Math.max(.8, top), .09 + v.K * .02, .05 + v.K * .012] },
        { c: 'leaf', ball: [0, 0, top, r * .85] }, { c: 'leaf2', ball: [r * .38, r * .25, top - r * .3, r * .58] },
        { c: 'leaf2', ball: [-r * .42, -r * .18, top - r * .22, r * .55] }];
    } },
  strauch: { label: 'Strauch', fields: [
      { id: 'D', label: 'Durchmesser', unit: 'm', min: .4, max: 5, step: .1, value: 1.4 },
      { id: 'H', label: 'Höhe', unit: 'm', min: .3, max: 3, step: .1, value: 1.1 }],
    model(v) { const r = v.D / 2, f = v.H / v.D;
      return [{ c: 'leaf2', ball: [0, 0, v.H / 2, r, f] }, { c: 'leaf', ball: [r * .35, -r * .2, v.H * .62, r * .55, f] }]; } },
  weg: { label: 'Weg, Pflaster', fields: [
      { id: 'L', label: 'Länge', unit: 'm', min: .5, max: 50, step: .1, value: 5 },
      { id: 'B', label: 'Breite', unit: 'm', min: .3, max: 25, step: .1, value: 1.2 }],
    model(v) { return [{ c: 'paving', box: [0, 0, 0, v.L, v.B, .03] }]; } },
  beet: { label: 'Beet', fields: [
      { id: 'L', label: 'Länge', unit: 'm', min: .5, max: 30, step: .1, value: 3 },
      { id: 'B', label: 'Breite', unit: 'm', min: .3, max: 15, step: .1, value: 1.2 }],
    model(v) { const M = [{ c: 'soil', box: [0, 0, 0, v.L, v.B, .06] }], n = Math.max(1, Math.round(v.L / .7)), m = Math.max(1, Math.round(v.B / .7));
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) M.push({ c: (i + j) % 2 ? 'leaf' : 'leaf2', ball: [(i + .5) * v.L / n, (j + .5) * v.B / m, .16, .17, .9] });
      return M; } },
  auto: { label: 'Auto', fields: [],
    model() {
      const M = [], B = (c, box) => M.push({ c, box });
      B('car', [0, 0, .3, 4.6, 1.82, .95]); B('carglass', [1.25, .12, .95, 3.55, 1.7, 1.4]); B('car', [1.35, .17, 1.4, 3.45, 1.65, 1.45]);
      [.65, 3.3].forEach(x => { B('tire', [x, -.02, 0, x + .66, .26, .64]); B('tire', [x, 1.56, 0, x + .66, 1.84, .64]); });
      return M;
    } }
};

/* Reihenfolge und Symbole in der Bibliothek */
const LIB = [
  ['carport', 'M3 9h18M5 9v11M19 9v11M3 9l2-3h14l2 3'],
  ['terrassendach', 'M4 3v18M4 6l17 3M18 8.5V21'],
  ['holzterrasse', 'M3 14h18v4H3zM3 16h18M7 14v4M12 14v4M17 14v4'],
  ['hochbeet', 'M4 10h16v9H4zM4 13h16M4 16h16M7 10c1-3 3-3 3-5M15 10c0-2 2-3 3-4'],
  ['gartenzaun', 'M5 20V7l1.5-2L8 7v13M11 20V7l1.5-2L14 7v13M17 20V7l1.5-2L20 7v13M3 10h19M3 16h19'],
  ['gluehweinhuette', 'M3 11l9-7 9 7M5 9.5V20h14V9.5M8 13h8v3H8zM6 16h12'],
  ['haus', 'M3 11l9-8 9 8M5 9v11h14V9M10 20v-5h4v5'],
  ['baum', 'M12 21v-7M12 14a6 6 0 1 0 0-11 6 6 0 0 0 0 11z'],
  ['strauch', 'M5 18a4 4 0 0 1 2-7.5 5 5 0 0 1 10 0A4 4 0 0 1 19 18z'],
  ['weg', 'M8 3l-3 18M16 3l3 18M10 8h4M9.5 13h5M9 18h6'],
  ['beet', 'M3 9h18v8H3zM7 13h.01M12 13h.01M17 13h.01'],
  ['auto', 'M3 15l2-5h14l2 5v3H3zM7 10l2-3h6l2 3M6 18v2M18 18v2']
];

const def = t => EXTRA[t] || HBR.PROJECTS[t];
const labelOf = t => ({ gluehweinhuette: 'Hütte mit Theke', terrassendach: 'Terrassendach' })[t] || def(t).label;
const holzKurz = w => w ? w.label.replace(/ \(.*\)$/, '') : '–';
const defaults = t => Object.fromEntries(def(t).fields.map(f => [f.id, f.value]));
const woodsOf = t => RECHNER[t] ? (HBR.PROJECTS[t].woods || []).filter(k => HBR.PREISE[k]) : [];
const fmt = (n, d = 2) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const r2 = n => Math.round(n * 100) / 100;

/* ---------- Beispielgarten ---------- */
function beispiel() {
  const o = (t, x, y, r, vals) => ({ t, x, y, r: r || 0, vals: Object.assign(defaults(t), vals || {}), opt: false, wood: woodsOf(t)[0] });
  const objs = [
    o('haus', 9, 8.5, 0, { W: 10, D: 9 }),
    o('terrassendach', 9, 14.5, 0, { W: 5, D: 3 }),
    o('holzterrasse', 9, 14.6, 0, { L: 5, B: 3.2 }),
    o('weg', 9, 2.05, 90, { L: 3.7, B: 1.2 }),
    o('carport', 16, 3.3, 90, { L: 5.6, B: 3.4 }),
    o('auto', 16, 3.4, 90),
    o('gartenzaun', 7, .12, 0, { L: 14, H: 1.2 }),
    o('hochbeet', 3, 19.2, 0, { L: 2, B: .8 }),
    o('hochbeet', 3, 20.8, 0, { L: 2, B: .8 }),
    o('beet', 3, 23.5, 0, { L: 3, B: 1.2 }),
    o('gluehweinhuette', 4, 26, 180, { L: 3, T: 2 }),
    o('baum', 15, 20.5, 0, { H: 7, K: 5 }),
    o('baum', 11, 25.5, 0, { H: 5, K: 3 }),
    o('strauch', 1.3, 15, 0), o('strauch', 16.6, 25.4, 0, { D: 1.8, H: 1.4 })
  ];
  objs.forEach((x, i) => x.id = i + 1);
  return { v: 1, plot: [[0, 0], [18, 0], [18, 24], [13, 28], [0, 28]], objs };
}
const leer = () => ({ v: 1, plot: [[0, 0], [20, 0], [20, 30], [0, 30]], objs: [] });

/* ---------- Geometrie-Hilfen in der Ebene ---------- */
const rot = (x, y, th) => [x * Math.cos(th) + y * Math.sin(th), -x * Math.sin(th) + y * Math.cos(th)];
function pointInPoly([x, y], P) {
  let ins = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
function segPoint(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  const q = [a[0] + t * dx, a[1] + t * dy];
  return { q, d: Math.hypot(p[0] - q[0], p[1] - q[1]) };
}
/* kürzester Abstand zwischen Grundriss eines Objekts und der Grundstücksgrenze */
function grenzAbstand(C, P) {
  let best = { d: Infinity };
  for (const c of C) for (let i = 0; i < P.length; i++) { const s = segPoint(c, P[i], P[(i + 1) % P.length]); if (s.d < best.d) best = { d: s.d, a: c, b: s.q }; }
  for (const v of P) for (let i = 0; i < C.length; i++) { const s = segPoint(v, C[i], C[(i + 1) % C.length]); if (s.d < best.d) best = { d: s.d, a: s.q, b: v }; }
  best.innen = C.every(c => pointInPoly(c, P));
  return best;
}
const flaeche = P => Math.abs(P.reduce((s, [x, y], i) => { const [x2, y2] = P[(i + 1) % P.length]; return s + x * y2 - x2 * y; }, 0)) / 2;
const seite = (P, i) => Math.hypot(P[(i + 1) % P.length][0] - P[i][0], P[(i + 1) % P.length][1] - P[i][1]);

/* ---------- Plan laden und speichern ---------- */
function gueltig(s) {
  return s && Array.isArray(s.plot) && s.plot.length >= 3 && Array.isArray(s.objs) &&
    s.objs.every(o => o && def(o.t) && typeof o.x === 'number' && typeof o.y === 'number');
}
function bereinigen(s) {
  s.objs.forEach((o, i) => {
    o.id = o.id || i + 1; o.r = +o.r || 0; o.opt = !!o.opt;
    o.vals = Object.assign(defaults(o.t), o.vals || {});
    def(o.t).fields.forEach(f => { o.vals[f.id] = Math.min(f.max, Math.max(f.min, +o.vals[f.id] || f.value)); });
    const w = woodsOf(o.t); if (w.length && !w.includes(o.wood)) o.wood = w[0];
  });
  return s;
}
const b64 = str => btoa(String.fromCharCode(...new TextEncoder().encode(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
function kompakt(S) {
  return JSON.stringify({ v: 1, plot: S.plot.map(p => p.map(r2)),
    objs: S.objs.map(o => ({ t: o.t, x: r2(o.x), y: r2(o.y), r: Math.round(o.r), vals: o.vals, ...(o.opt ? { opt: 1 } : {}), ...(o.wood && o.wood !== woodsOf(o.t)[0] ? { wood: o.wood } : {}) })) });
}

/* ================================================================== */
export async function start(root) {
  HBR = window.HBR;
  try { A = await import(window.ANSICHT3D || '/assets/ansicht3d.js'); T = A.T; }
  catch (e) { root.querySelector('.gp-msg').textContent = 'Der Gartenplaner konnte nicht geladen werden. Bitte lade die Seite neu.'; return; }
  if (!HBR) { root.querySelector('.gp-msg').textContent = 'Der Gartenplaner konnte nicht geladen werden.'; return; }

  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); }
  catch (e) { root.querySelector('.gp-msg').textContent = 'Dein Browser oder Gerät kann die 3D-Darstellung nicht anzeigen. Probier es mit einem aktuellen Browser am Computer.'; return; }

  /* ---------- Aufbau der Oberfläche ---------- */
  const touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  root.innerHTML = `
  <div class="gp-bar" role="toolbar" aria-label="Werkzeuge">
    <div class="gp-seg" role="group" aria-label="Ansicht"><button type="button" data-mode="2d" aria-pressed="false">2D-Plan</button><button type="button" data-mode="3d" aria-pressed="true">3D</button></div>
    <button type="button" class="gp-ic" data-act="undo" title="Rückgängig (Strg+Z)" aria-label="Rückgängig"><svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button>
    <button type="button" class="gp-ic" data-act="redo" title="Wiederholen (Strg+Y)" aria-label="Wiederholen"><svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3"/></svg></button>
    <button type="button" class="gp-ic" data-act="fit" title="Ganzes Grundstück zeigen" aria-label="Ganzes Grundstück zeigen"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg></button>
    <label class="gp-check"><input type="checkbox" class="gp-raster" checked> Einrasten</label>
    <span class="gp-gap"></span>
    <details class="gp-menu"><summary class="btn ghost">Neu</summary><div>
      <button type="button" data-act="beispiel">Beispielgarten laden</button>
      <button type="button" data-act="leer">Leeres Grundstück (20 × 30 m)</button></div></details>
    <button type="button" class="btn ghost" data-act="bild">Bild speichern</button>
    <button type="button" class="btn ghost" data-act="link">Link teilen</button>
  </div>
  <div class="gp-lib" role="group" aria-label="Objekt hinzufügen"><p class="gp-lib-h">Hinzufügen</p>
    ${LIB.map(([t, d]) => `<button type="button" data-add="${t}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><span>${esc(labelOf(t))}</span></button>`).join('')}
  </div>
  <div class="gp-stage"><div class="gp-labels" aria-hidden="true"></div><p class="gp-toast" role="status" aria-live="polite"></p></div>
  <aside class="gp-props" aria-label="Eigenschaften" aria-live="polite"></aside>
  <section class="gp-list" aria-label="Holzliste für den ganzen Garten"></section>`;
  const $ = s => root.querySelector(s);
  const stage = $('.gp-stage'), labelsEl = $('.gp-labels'), props = $('.gp-props'), listEl = $('.gp-list');
  const cv = renderer.domElement;
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Gartenplan, mit Maus oder Finger bedienbar');
  cv.tabIndex = 0;
  stage.prepend(cv);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;

  /* ---------- Szene ---------- */
  const scene = new T.Scene();
  const cam3 = new T.PerspectiveCamera(38, 1, .1, 800);
  const cam2 = new T.OrthographicCamera(-10, 10, 10, -10, .1, 800);
  /* eigener Zeiger-Handler VOR OrbitControls registrieren, damit er Ziehen von Objekten abfangen kann */
  cv.addEventListener('pointerdown', onDown);
  const ctl3 = new T.OrbitControls(cam3, cv);
  ctl3.maxPolarAngle = Math.PI / 2 - .04; ctl3.screenSpacePanning = false; ctl3.minDistance = 2; ctl3.maxDistance = 300;
  const ctl2 = new T.OrbitControls(cam2, cv);
  ctl2.enableRotate = false; ctl2.screenSpacePanning = true; ctl2.minZoom = .2; ctl2.maxZoom = 20;
  ctl2.mouseButtons = { LEFT: T.MOUSE.PAN, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.PAN };
  ctl2.touches = { ONE: T.TOUCH.PAN, TWO: T.TOUCH.DOLLY_PAN };
  let mode = '3d';
  const cam = () => mode === '3d' ? cam3 : cam2, ctl = () => mode === '3d' ? ctl3 : ctl2;
  ctl2.enabled = false;

  scene.add(new T.HemisphereLight('#ffffff', '#8f9a7c', 1.45));
  const sun = new T.DirectionalLight('#fff6e6', 2.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target);
  const umland = new T.Mesh(new T.PlaneGeometry(1000, 1000), new T.MeshLambertMaterial());
  umland.rotation.x = -Math.PI / 2; umland.position.y = -.02; umland.receiveShadow = true; scene.add(umland);
  const plotGroup = new T.Group(), objRoot = new T.Group(), selGroup = new T.Group(), handleGroup = new T.Group();
  scene.add(plotGroup, objRoot, selGroup, handleGroup);
  let grid = null;

  /* Farben, Materialien */
  let dark = false;
  const mats = {}, edgeMat = new T.LineBasicMaterial({ transparent: true });
  const grasMat = new T.MeshLambertMaterial({ side: T.DoubleSide });
  const grenzMat = new T.MeshBasicMaterial({ color: '#2F5D4A' });
  const handleMat = new T.MeshBasicMaterial({ color: '#2F5D4A' }), midMat = new T.MeshBasicMaterial({ color: '#2F5D4A', transparent: true, opacity: .55 });
  const selLineMat = new T.LineBasicMaterial({ color: '#A8661F' }), selFillMat = new T.MeshBasicMaterial({ color: '#A8661F', transparent: true, opacity: .14, depthWrite: false });
  const warnLineMat = new T.LineBasicMaterial({ color: '#C0392B' }), warnFillMat = new T.MeshBasicMaterial({ color: '#C0392B', transparent: true, opacity: .16, depthWrite: false });
  const rotMat = new T.MeshBasicMaterial({ color: '#A8661F' });
  const distMat = new T.LineDashedMaterial({ color: '#1D2A23', dashSize: .25, gapSize: .15 });
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  function mat(c) {
    if (mats[c]) return mats[c];
    const col = (dark && A.DUNKEL[c]) || A.FARBE[c] || A.FARBE.board;
    return mats[c] = c === 'glass'
      ? new T.MeshLambertMaterial({ color: col, transparent: true, opacity: .3, depthWrite: false, side: T.DoubleSide })
      : new T.MeshLambertMaterial({ color: col, flatShading: c === 'leaf' || c === 'leaf2' });
  }
  function theme() {
    const bg = css('--surface') || '#FBFCF8', rule = css('--rule') || '#CBD1C6', plan = css('--plan') || '#2F5D4A', timber = css('--timber') || '#A8661F';
    const c = new T.Color(bg); dark = (c.r + c.g + c.b) / 3 < .35;
    scene.background = c;
    umland.material.color = new T.Color(bg).lerp(new T.Color(rule), .6);
    grasMat.color = new T.Color(dark ? '#3D5236' : '#A9C48F');
    grenzMat.color = new T.Color(dark ? '#E5EAE2' : '#1D2A23');
    handleMat.color = midMat.color = new T.Color(plan);
    selLineMat.color = selFillMat.color = rotMat.color = new T.Color(timber);
    distMat.color = new T.Color(dark ? '#E5EAE2' : '#1D2A23');
    edgeMat.color = new T.Color(dark ? '#000000' : '#3A2814'); edgeMat.opacity = dark ? .5 : .28;
    Object.keys(mats).forEach(k => mats[k].color.set((dark && A.DUNKEL[k]) || A.FARBE[k] || A.FARBE.board));
  }

  /* ---------- Zustand ---------- */
  let S, cur, hist = [], fut = [], sel = null, selVertex = -1, nextId = 1;
  const items = new Map();   // id → {o, g (Gruppe), hw, hd, top}
  function laden() {
    const h = location.hash.match(/plan=([\w-]+)/);
    if (h) { try { const s = JSON.parse(unb64(h[1])); if (gueltig(s)) return bereinigen(s); } catch (e) {} }
    try { const s = JSON.parse(localStorage.getItem(SPEICHER)); if (gueltig(s)) return bereinigen(s); } catch (e) {}
    return beispiel();
  }
  function speichern() { try { localStorage.setItem(SPEICHER, cur); } catch (e) {} }
  function commit() {
    const now = JSON.stringify(S);
    if (now === cur) return;
    hist.push(cur); if (hist.length > 80) hist.shift(); fut = []; cur = now; speichern(); undoState();
  }
  function setzeZustand(json) { S = JSON.parse(json); cur = json; speichern(); nextId = Math.max(0, ...S.objs.map(o => o.id)) + 1;
    if (sel && sel.kind === 'obj' && !S.objs.some(o => o.id === sel.id)) sel = null; selVertex = -1; allesNeu(); undoState(); }
  function undo() { if (!hist.length) return; fut.push(cur); setzeZustand(hist.pop()); }
  function redo() { if (!fut.length) return; hist.push(cur); setzeZustand(fut.pop()); }
  function undoState() { $('[data-act="undo"]').disabled = !hist.length; $('[data-act="redo"]').disabled = !fut.length; }

  /* ---------- Objekte in 3D ---------- */
  function teile(o) {
    if (EXTRA[o.t]) return EXTRA[o.t].model(o.vals);
    const r = HBR.PROJECTS[o.t].calc(o.vals, o.opt);
    return r.model ? r.model().parts.filter(p => !p.env) : [];
  }
  function baueObjekt(o) {
    const alt = items.get(o.id);
    if (alt) { objRoot.remove(alt.g); alt.g.traverse(x => { if (x.geometry) x.geometry.dispose(); }); }
    const nach = {};
    for (const p of teile(o)) { let g = A.partGeometry(p); if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); (nach[p.c] || (nach[p.c] = [])).push(g); }
    const inner = new T.Group(), bb = new T.Box3();
    for (const c in nach) {
      const g = T.mergeGeometries(nach[c], false); nach[c].forEach(x => x.dispose());
      const m = new T.Mesh(g, mat(c)); m.castShadow = c !== 'glass'; m.receiveShadow = true; m.userData.oid = o.id;
      if (!A.NOEDGE[c] && c !== 'carglass' && c !== 'tire') m.add(new T.LineSegments(new T.EdgesGeometry(g, 25), edgeMat));
      g.computeBoundingBox(); bb.union(g.boundingBox); inner.add(m);
    }
    if (bb.isEmpty()) bb.set(new T.Vector3(-.5, 0, -.5), new T.Vector3(.5, .5, .5));
    const cx = (bb.min.x + bb.max.x) / 2, cy = (bb.min.z + bb.max.z) / 2;
    inner.position.set(-cx, 0, -cy);
    const g = new T.Group(); g.add(inner); objRoot.add(g);
    const it = { o, g, hw: (bb.max.x - bb.min.x) / 2, hd: (bb.max.z - bb.min.z) / 2, top: bb.max.y };
    items.set(o.id, it); lage(it);
    return it;
  }
  function lage(it) { it.g.position.set(it.o.x, 0, it.o.y); it.g.rotation.y = it.o.r * DEG; }
  const ecken = it => [[-it.hw, -it.hd], [it.hw, -it.hd], [it.hw, it.hd], [-it.hw, it.hd]].map(([x, y]) => { const [a, b] = rot(x, y, it.o.r * DEG); return [it.o.x + a, it.o.y + b]; });
  function allesNeu() {
    for (const it of items.values()) { objRoot.remove(it.g); it.g.traverse(x => { if (x.geometry) x.geometry.dispose(); }); }
    items.clear();
    S.objs.forEach(baueObjekt);
    bauePlot(); auswahlZeigen(); panel(); liste(); render();
  }

  /* ---------- Grundstück ---------- */
  let plotKey = '';
  function bauePlot() {
    const key = JSON.stringify(S.plot) + mode + (sel && sel.kind === 'plot') + selVertex + $('.gp-raster').checked;
    if (key === plotKey) return; plotKey = key;
    plotGroup.traverse(x => { if (x.geometry) x.geometry.dispose(); }); plotGroup.clear();
    handleGroup.traverse(x => { if (x.geometry) x.geometry.dispose(); }); handleGroup.clear();
    const P = S.plot;
    const shape = new T.Shape(P.map(([x, y]) => new T.Vector2(x, y)));
    const gg = new T.ShapeGeometry(shape); gg.rotateX(Math.PI / 2);
    const gras = new T.Mesh(gg, grasMat); gras.receiveShadow = true; gras.userData.plot = true; plotGroup.add(gras);
    const diag = groesse().d, bw = Math.max(.06, diag * .0025);
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const m = new T.Mesh(new T.BoxGeometry(l + bw, .03, bw), grenzMat);
      m.position.set((p[0] + q[0]) / 2, .015, (p[1] + q[1]) / 2); m.rotation.y = -Math.atan2(q[1] - p[1], q[0] - p[0]);
      plotGroup.add(m);
    });
    if (mode === '2d' && $('.gp-raster').checked) {
      const b = groesse(), n = Math.ceil(Math.max(b.w, b.h) / 2) * 2 + 4;
      const c = new T.Color(dark ? '#ffffff' : '#000000');
      grid = new T.GridHelper(n, n, c, c); grid.material.transparent = true; grid.material.opacity = dark ? .12 : .1; grid.material.depthWrite = false;
      grid.position.set(Math.round(b.cx), .004, Math.round(b.cy)); plotGroup.add(grid);
    }
    if (sel && sel.kind === 'plot') {
      const r = Math.max(.2, diag * .011);
      P.forEach((p, i) => {
        const h = new T.Mesh(new T.CylinderGeometry(r, r, .06, 20), i === selVertex ? selFillMat.clone() : handleMat);
        if (i === selVertex) { h.material.opacity = 1; h.material.transparent = false; }
        h.position.set(p[0], .06, p[1]); h.userData.vertex = i; handleGroup.add(h);
        const q = P[(i + 1) % P.length], m = new T.Mesh(new T.CylinderGeometry(r * .7, r * .7, .05, 16), midMat);
        m.position.set((p[0] + q[0]) / 2, .05, (p[1] + q[1]) / 2); m.userData.mid = i; handleGroup.add(m);
      });
    }
    licht();
  }
  function groesse() {
    const xs = S.plot.map(p => p[0]), ys = S.plot.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, d: Math.hypot(x1 - x0, y1 - y0) };
  }
  function licht() {
    const b = groesse(), R = b.d / 2 + 4;
    sun.position.set(b.cx - R * .8, R * 1.6, b.cy - R * .2); sun.target.position.set(b.cx, 0, b.cy);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -R * 1.2; sc.right = sc.top = R * 1.2; sc.near = 1; sc.far = R * 5; sc.updateProjectionMatrix();
    scene.fog = mode === '3d' ? new T.Fog(scene.background, R * 4, R * 9) : null;   // im 2D-Plan steht die Kamera hoch oben: ohne Nebel
  }

  /* ---------- Auswahl anzeigen ---------- */
  function auswahlZeigen() {
    selGroup.traverse(x => { if (x.geometry) x.geometry.dispose(); }); selGroup.clear();
    distLabel = null;
    if (!sel || sel.kind !== 'obj') return;
    const it = items.get(sel.id); if (!it) return;
    const C = ecken(it), ga = grenzAbstand(C, S.plot), warn = !ga.innen;
    const pts = C.map(([x, y]) => new T.Vector3(x, .05, y));
    selGroup.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(pts), warn ? warnLineMat : selLineMat));
    const sh = new T.Shape(C.map(([x, y]) => new T.Vector2(x, y))), fg = new T.ShapeGeometry(sh); fg.rotateX(Math.PI / 2);
    const fill = new T.Mesh(fg, warn ? warnFillMat : selFillMat); fill.position.y = .045; fill.renderOrder = 2; selGroup.add(fill);
    /* Drehgriff vor der Vorderkante */
    const d = groesse().d, r = Math.max(.22, d * .012), [fx, fy] = rot(0, it.hd + r * 2.4, it.o.r * DEG);
    const ring = new T.Mesh(new T.CylinderGeometry(r, r, .06, 24), rotMat);
    ring.position.set(it.o.x + fx, Math.max(.08, mode === '3d' ? .08 : .3), it.o.y + fy); ring.userData.rotate = true; selGroup.add(ring);
    const stiel = new T.BufferGeometry().setFromPoints([new T.Vector3(it.o.x + fx * (it.hd / (it.hd + r * 2.4)), .06, it.o.y + fy * (it.hd / (it.hd + r * 2.4))), new T.Vector3(it.o.x + fx, .06, it.o.y + fy)]);
    selGroup.add(new T.Line(stiel, selLineMat));
    /* Abstand zur Grenze */
    if (isFinite(ga.d) && ga.d > .005) {
      const lg = new T.BufferGeometry().setFromPoints([new T.Vector3(ga.a[0], .07, ga.a[1]), new T.Vector3(ga.b[0], .07, ga.b[1])]);
      const l = new T.Line(lg, distMat); l.computeLineDistances(); selGroup.add(l);
      distLabel = { pos: new T.Vector3((ga.a[0] + ga.b[0]) / 2, .1, (ga.a[1] + ga.b[1]) / 2), text: (warn ? 'außerhalb · ' : '') + fmt(ga.d) + ' m' };
    }
  }

  /* ---------- Beschriftungen (HTML über der Ansicht) ---------- */
  let distLabel = null;
  const labelPool = [];
  function beschriften() {
    const L = [];
    if (mode === '2d') {
      for (const it of items.values()) {
        const o = it.o; if (['baum', 'strauch', 'auto', 'weg', 'beet'].includes(o.t)) continue;
        L.push({ pos: new T.Vector3(o.x, it.top + .1, o.y), text: `<b>${esc(labelOf(o.t))}</b>${masse(o)}`, cls: 'obj' });
      }
    }
    if (mode === '2d' || (sel && sel.kind === 'plot')) {
      const P = S.plot;
      P.forEach((p, i) => { const q = P[(i + 1) % P.length]; L.push({ pos: new T.Vector3((p[0] + q[0]) / 2, .1, (p[1] + q[1]) / 2), text: fmt(seite(P, i)) + ' m', cls: 'edge' }); });
    }
    if (distLabel) L.push({ pos: distLabel.pos, text: distLabel.text, cls: 'dist' });
    const w = stage.clientWidth, h = stage.clientHeight, c = cam(), belegt = [];
    L.forEach((l, i) => {
      let el = labelPool[i]; if (!el) { el = document.createElement('span'); labelsEl.appendChild(el); labelPool[i] = el; }
      const v = l.pos.clone().project(c);
      if (v.z > 1 || v.z < -1) { el.hidden = true; return; }
      el.hidden = false; el.className = 'gp-lbl ' + l.cls; el.innerHTML = l.text;
      let x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h;
      /* Beschriftungen, die sich überdecken würden, nach unten schieben */
      const bw = el.offsetWidth || 80, bh = (el.offsetHeight || 18) + 2;
      for (let k = 0; k < 6 && belegt.some(r => Math.abs(r.x - x) < (r.w + bw) / 2 && Math.abs(r.y - y) < bh); k++) y += bh;
      belegt.push({ x, y, w: bw });
      el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
    });
    for (let i = L.length; i < labelPool.length; i++) labelPool[i].hidden = true;
  }
  function masse(o) {
    const f = def(o.t).fields, v = o.vals;
    if (o.t === 'gartenzaun') return ` ${fmt(v.L, 1)} m`;
    if (f.length >= 2 && f[0].unit === 'm' && f[1].unit === 'm') return ` ${fmt(v[f[0].id], 1)} × ${fmt(v[f[1].id], 1)} m`;
    return '';
  }

  /* ---------- Kamera ---------- */
  function ansichtAnpassen(neu3d = true) {
    const b = groesse(), w = stage.clientWidth || 800, h = stage.clientHeight || 500, asp = w / h;
    const halbH = Math.max(b.h / 2, b.w / 2 / asp) * 1.12 + 1;
    cam2.left = -halbH * asp; cam2.right = halbH * asp; cam2.top = halbH; cam2.bottom = -halbH; cam2.zoom = 1; cam2.updateProjectionMatrix();
    cam2.position.set(b.cx, 200, b.cy + .001); ctl2.target.set(b.cx, 0, b.cy); ctl2.update();
    if (neu3d) {
      const vf = cam3.fov * DEG, hf = 2 * Math.atan(Math.tan(vf / 2) * asp), R = b.d / 2, dist = R / Math.sin(Math.min(vf, hf) / 2) * (asp < 1 ? 1 : .78);
      const dir = new T.Vector3(.45, .85, 1).normalize();
      ctl3.target.set(b.cx, 0, b.cy); cam3.position.copy(ctl3.target).add(dir.multiplyScalar(dist)); ctl3.update();
    }
    render();
  }
  function groesseAendern() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false);
    cam3.aspect = w / h; cam3.updateProjectionMatrix();
    const halbH = (cam2.top - cam2.bottom) / 2; cam2.left = -halbH * w / h; cam2.right = halbH * w / h; cam2.updateProjectionMatrix();
    render();
  }
  function setzeModus(m) {
    if (m === mode) return;
    mode = m; ctl3.enabled = m === '3d'; ctl2.enabled = m === '2d';
    root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    root.classList.toggle('is-2d', m === '2d');
    plotKey = ''; bauePlot(); auswahlZeigen(); render();
  }

  let rq = 0;
  function render() { if (rq) return; rq = requestAnimationFrame(() => { rq = 0; renderer.render(scene, cam()); beschriften(); }); }

  /* ---------- Zeiger: auswählen, ziehen, drehen, Ecken ---------- */
  const ray = new T.Raycaster(), ebene = new T.Plane(new T.Vector3(0, 1, 0), 0), ndc = new T.Vector2();
  function strahl(e) { const r = cv.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, cam()); }
  function boden(e) { strahl(e); const p = new T.Vector3(); return ray.ray.intersectPlane(ebene, p) ? [p.x, p.z] : null; }
  function treffer(e) {
    strahl(e);
    let h = ray.intersectObjects(selGroup.children, false).find(x => x.object.userData.rotate);
    if (h) return { kind: 'rot' };
    h = ray.intersectObjects(handleGroup.children, false)[0];
    if (h) return h.object.userData.vertex != null ? { kind: 'vertex', i: h.object.userData.vertex } : { kind: 'mid', i: h.object.userData.mid };
    h = ray.intersectObjects(objRoot.children, true).find(x => x.object.userData.oid);
    if (h) return { kind: 'obj', id: h.object.userData.oid };
    const g = boden(e);
    if (g && pointInPoly(g, S.plot)) return { kind: 'plot' };
    return null;
  }
  const snap = v => $('.gp-raster').checked ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100;
  let drag = null, down = null, lastTap = { t: 0, i: -1 };
  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (drag) return;
    const hit = treffer(e);
    down = { x: e.clientX, y: e.clientY, hit, id: e.pointerId };
    if (!hit || hit.kind === 'plot') return;   // Kamera bewegen, Klick wird beim Loslassen ausgewertet
    const g = boden(e); if (!g) return;
    if (hit.kind === 'obj') {
      if (!sel || sel.kind !== 'obj' || sel.id !== hit.id) { waehle({ kind: 'obj', id: hit.id }); }
      const o = items.get(hit.id).o; drag = { kind: 'obj', o, dx: g[0] - o.x, dy: g[1] - o.y, moved: false };
    } else if (hit.kind === 'rot') {
      drag = { kind: 'rot', o: items.get(sel.id).o, moved: false };
    } else if (hit.kind === 'vertex') {
      const now = performance.now();
      if (lastTap.i === hit.i && now - lastTap.t < 380) { eckeLoeschen(hit.i); lastTap = { t: 0, i: -1 }; down = null; e.preventDefault(); return; }
      lastTap = { t: now, i: hit.i };
      selVertex = hit.i; plotKey = ''; bauePlot(); panel(); render();
      drag = { kind: 'vertex', i: hit.i, moved: false };
    } else if (hit.kind === 'mid') {
      const P = S.plot, a = P[hit.i], b = P[(hit.i + 1) % P.length];
      P.splice(hit.i + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      selVertex = hit.i + 1; drag = { kind: 'vertex', i: hit.i + 1, moved: true };
      plotKey = ''; bauePlot(); render();
    }
    ctl().enabled = false;
    try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    e.preventDefault();
  }
  cv.addEventListener('pointermove', e => {
    if (!drag) { if (e.pointerType === 'mouse') { const h = treffer(e); cv.style.cursor = h && h.kind !== 'plot' ? (h.kind === 'rot' ? 'grab' : 'move') : ''; } return; }
    const g = boden(e); if (!g) return;
    drag.moved = true;
    if (drag.kind === 'obj') { drag.o.x = snap(g[0] - drag.dx); drag.o.y = snap(g[1] - drag.dy); lage(items.get(drag.o.id)); }
    else if (drag.kind === 'rot') {
      let a = Math.atan2(g[0] - drag.o.x, g[1] - drag.o.y) / DEG;
      a = $('.gp-raster').checked ? Math.round(a / 15) * 15 : Math.round(a);
      drag.o.r = ((a % 360) + 360) % 360; lage(items.get(drag.o.id));
    } else if (drag.kind === 'vertex') { S.plot[drag.i] = [snap(g[0]), snap(g[1])]; plotKey = ''; bauePlot(); }
    auswahlZeigen(); render(); panelWerte();
  });
  function onUp(e) {
    if (drag) {
      const d = drag; drag = null; ctl().enabled = true;
      if (d.moved) { commit(); panel(); if (d.kind !== 'rot') liste(); }
      down = null; return;
    }
    if (!down) return;
    const kurz = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6;
    if (kurz) { const h = down.hit; waehle(h && h.kind === 'plot' ? { kind: 'plot' } : null); }
    down = null;
  }
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', () => { if (drag) { drag = null; ctl().enabled = true; commit(); panel(); } down = null; });
  ctl3.addEventListener('change', render); ctl2.addEventListener('change', render);

  function waehle(s) {
    sel = s; if (!s || s.kind !== 'plot') selVertex = -1;
    plotKey = ''; bauePlot(); auswahlZeigen(); panel(); render();
  }
  function eckeLoeschen(i) {
    if (S.plot.length <= 3) { toast('Ein Grundstück braucht mindestens 3 Ecken.'); return; }
    S.plot.splice(i, 1); selVertex = -1; commit(); plotKey = ''; bauePlot(); auswahlZeigen(); panel(); render();
  }

  /* ---------- Objekte hinzufügen, ändern, löschen ---------- */
  function hinzufuegen(t, vals, extra) {
    const c = ctl().target, b = groesse();
    let x = c.x, y = c.z;
    if (!pointInPoly([x, y], S.plot)) { x = b.cx; y = b.cy; }
    const o = Object.assign({ id: nextId++, t, x: snap(x), y: snap(y), r: 0, vals: Object.assign(defaults(t), vals || {}), opt: false, wood: woodsOf(t)[0] }, extra || {});
    S.objs.push(o); baueObjekt(o); commit(); waehle({ kind: 'obj', id: o.id }); liste();
    return o;
  }
  function entfernen(id) {
    const it = items.get(id); if (!it) return;
    objRoot.remove(it.g); it.g.traverse(x => { if (x.geometry) x.geometry.dispose(); }); items.delete(id);
    S.objs = S.objs.filter(o => o.id !== id); commit(); waehle(null); liste();
  }
  function duplizieren(id) {
    const o = items.get(id).o, k = JSON.parse(JSON.stringify(o));
    k.id = nextId++; k.x = snap(o.x + 1); k.y = snap(o.y + 1);
    S.objs.push(k); baueObjekt(k); commit(); waehle({ kind: 'obj', id: k.id }); liste();
  }
  let aendernTimer = 0, neuRq = 0;
  function objektGeaendert(o) {
    if (!neuRq) neuRq = requestAnimationFrame(() => { neuRq = 0; baueObjekt(o); auswahlZeigen(); render(); liste(); panelWerte(); });
    clearTimeout(aendernTimer); aendernTimer = setTimeout(commit, 700);
  }
  function zaunEntlangGrenze() {
    const P = S.plot, w = woodsOf('gartenzaun')[0];
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length], l = seite(P, i); if (l < 2) return;
      const dx = (q[0] - p[0]) / l, dy = (q[1] - p[1]) / l, a = Math.atan2(dy, dx);
      /* Pfosten 15 cm innerhalb der Grenze (Innenseite links der Laufrichtung bei Uhrzeigersinn im Plan) */
      const inn = pointInPoly([(p[0] + q[0]) / 2 - dy * .5, (p[1] + q[1]) / 2 + dx * .5], P) ? 1 : -1;
      const o = { id: nextId++, t: 'gartenzaun', x: r2((p[0] + q[0]) / 2 - dy * .15 * inn), y: r2((p[1] + q[1]) / 2 + dx * .15 * inn),
        r: Math.round(((-a / DEG) % 360 + 360) % 360), vals: Object.assign(defaults('gartenzaun'), { L: Math.min(60, Math.round(l * 2) / 2) }), opt: false, wood: w };
      S.objs.push(o); baueObjekt(o);
    });
    commit(); auswahlZeigen(); panel(); liste(); render();
    toast('Zaun an allen Seiten gesetzt. Einzelne Seiten kannst du antippen und löschen, z. B. für die Einfahrt.');
  }

  /* ---------- Eigenschaften ---------- */
  function feld(id, f, val) {
    return `<div class="field"><label for="gp_${id}">${esc(f.label)}</label><div class="inputbox"><input id="gp_${id}" data-f="${f.id}" type="number" inputmode="decimal" min="${f.min}" max="${f.max}" step="${f.step}" value="${val}"><span class="unit">${f.unit}</span></div></div>`;
  }
  function kosten(o) {
    if (!RECHNER[o.t]) return null;
    const p = HBR.PROJECTS[o.t], r = p.calc(o.vals, o.opt), w = HBR.PREISE[o.wood];
    const vol = r.pieces.reduce((a, x) => a + x.vol, 0), volW = vol * 1.1;
    const total = volW * (w ? w.preis : 0) + r.hw + (r.extras || []).reduce((a, x) => a + x.cost, 0);
    return { r, vol, volW, total, w };
  }
  const spanne = t => `${HBR.eur(t * .85)} bis ${HBR.eur(t * 1.15)}`;
  function rechnerLink(o) {
    const u = new URLSearchParams(o.vals); if (o.opt) u.set('opt', '1'); if (o.wood) u.set('holz', o.wood);
    return RECHNER[o.t] + '?' + u;
  }
  function panel() {
    if (sel && sel.kind === 'obj' && items.get(sel.id)) {
      const it = items.get(sel.id), o = it.o, d = def(o.t), w = woodsOf(o.t);
      props.innerHTML = `<h2>${esc(labelOf(o.t))}</h2>
        <div class="fields">${d.fields.map(f => feld(f.id, f, o.vals[f.id])).join('')}
        ${d.option ? `<label class="check"><input type="checkbox" data-opt${o.opt ? ' checked' : ''}> ${esc(d.option)}</label>` : ''}
        ${w.length ? `<div class="field wide"><label for="gp_holz">Holzart</label><div class="inputbox"><select id="gp_holz" data-holz>${w.map(k => `<option value="${k}"${k === o.wood ? ' selected' : ''}>${esc(HBR.PREISE[k].label)}</option>`).join('')}</select></div></div>` : ''}
        </div>
        <div class="gp-sub">Lage</div>
        <div class="fields gp-lage">
          ${feld('x', { id: 'x', label: 'Mitte von links', unit: 'm', min: -500, max: 500, step: .1 }, r2(o.x))}
          ${feld('y', { id: 'y', label: 'Mitte von oben', unit: 'm', min: -500, max: 500, step: .1 }, r2(o.y))}
          <div class="field wide"><label for="gp_r">Drehung</label><div class="gp-rot"><button type="button" class="gp-ic" data-act="rotL" aria-label="15° gegen den Uhrzeigersinn"><svg viewBox="0 0 24 24"><path d="M4 4v5h5M4.6 9A8 8 0 1 1 4 13"/></svg></button><div class="inputbox"><input id="gp_r" data-rot type="number" step="1" min="-360" max="720" value="${Math.round(o.r)}"><span class="unit">°</span></div><button type="button" class="gp-ic" data-act="rotR" aria-label="15° im Uhrzeigersinn"><svg viewBox="0 0 24 24"><path d="M20 4v5h-5M19.4 9A8 8 0 1 0 20 13"/></svg></button></div></div>
        </div>
        <p class="gp-dist"></p>
        <div class="gp-cost"></div>
        <div class="gp-actions"><button type="button" class="btn ghost" data-act="dup">Duplizieren</button><button type="button" class="btn ghost gp-del" data-act="del">Löschen</button></div>
        <p class="gp-hint">${touch ? 'Objekt ziehen zum Verschieben, den Punkt davor ziehen zum Drehen.' : 'Ziehen zum Verschieben, den Punkt davor ziehen zum Drehen. Tasten: R dreht, Entf löscht, Pfeile verschieben um 10 cm.'}</p>`;
      panelWerte();
    } else if (sel && sel.kind === 'plot') {
      const P = S.plot, b = groesse();
      props.innerHTML = `<h2>Grundstück</h2>
        <p class="gp-kenn"><span><b>${fmt(flaeche(P), 0)} m²</b> Fläche</span><span><b>${fmt(P.reduce((s, _, i) => s + seite(P, i), 0), 1)} m</b> Umfang</span></p>
        <ol class="gp-seiten">${P.map((_, i) => `<li${i === selVertex ? ' class="on"' : ''}>Seite ${i + 1}: ${fmt(seite(P, i))} m</li>`).join('')}</ol>
        <p class="gp-hint">Ecken ziehen, um die Grenze zu verschieben. Einen hellen Punkt auf einer Seite ziehen, um eine neue Ecke einzufügen. Zweimal auf eine Ecke tippen löscht sie.</p>
        ${selVertex >= 0 ? `<div class="gp-actions"><button type="button" class="btn ghost gp-del" data-act="ecke-del">Ecke ${selVertex + 1} löschen</button></div>` : ''}
        <div class="gp-sub">Als Rechteck neu anlegen</div>
        <div class="fields">${feld('pw', { id: 'pw', label: 'Breite', unit: 'm', min: 5, max: 200, step: .5 }, r2(b.w))}${feld('ph', { id: 'ph', label: 'Tiefe', unit: 'm', min: 5, max: 200, step: .5 }, r2(b.h))}</div>
        <div class="gp-actions"><button type="button" class="btn ghost" data-act="rechteck">Rechteck setzen</button></div>
        <div class="gp-sub">Einfriedung</div>
        <div class="gp-actions"><button type="button" class="btn ghost" data-act="zaun">Zaun entlang aller Seiten</button></div>`;
    } else {
      props.innerHTML = `<h2>So geht's</h2>
        <ol class="gp-steps"><li>Grundstück antippen und die Ecken an deine Grenzen ziehen.</li>
        <li>Links ein Objekt wählen. Es erscheint in der Mitte der Ansicht.</li>
        <li>Objekte ziehen, drehen und rechts die Maße ändern.</li>
        <li>Unten steht die Holzliste für alle Holzprojekte.</li></ol>
        <div class="gp-actions"><button type="button" class="btn ghost" data-act="plot">Grundstück bearbeiten</button></div>
        <p class="gp-hint">Der Plan wird in deinem Browser gespeichert. Mit „Link teilen“ kannst du ihn verschicken.</p>`;
    }
  }
  /* Werte im Panel nachführen, ohne Eingabefelder zu ersetzen (Fokus bleibt) */
  function panelWerte() {
    if (!sel || sel.kind !== 'obj') { if (sel && sel.kind === 'plot') panel(); return; }
    const it = items.get(sel.id); if (!it) return; const o = it.o;
    const setz = (s, v) => { const el = props.querySelector(s); if (el && document.activeElement !== el) el.value = v; };
    setz('[data-f="x"]', r2(o.x)); setz('[data-f="y"]', r2(o.y)); setz('[data-rot]', Math.round(o.r));
    const ga = grenzAbstand(ecken(it), S.plot), dEl = props.querySelector('.gp-dist');
    if (dEl) dEl.innerHTML = ga.innen
      ? `Abstand zur Grundstücksgrenze: <b>${fmt(ga.d)} m</b>${['haus', 'baum', 'strauch', 'weg', 'beet', 'auto'].includes(o.t) ? '' : ` <a href="/baugenehmigung/">Grenzabstand nach Bundesland</a>`}`
      : '<b class="gp-warn">Liegt teilweise außerhalb des Grundstücks.</b>';
    const k = kosten(o), cEl = props.querySelector('.gp-cost');
    if (cEl) cEl.innerHTML = k ? `<p>Material ca. <b>${spanne(k.total)}</b><br><span>${fmt(k.volW, 3)} m³ ${esc(k.w ? k.w.label : '')} inkl. 10 % Verschnitt</span></p>
      <p class="gp-note">${k.r.notes[0] || ''}</p><a class="btn ghost" href="${esc(rechnerLink(o))}">Holzliste im Rechner öffnen</a>` : '';
  }
  props.addEventListener('input', e => {
    const t = e.target;
    if (sel && sel.kind === 'obj' && items.get(sel.id)) {
      const o = items.get(sel.id).o, f = t.dataset.f;
      if (f === 'x' || f === 'y') { const v = parseFloat(t.value); if (!isNaN(v)) { o[f] = v; lage(items.get(o.id)); auswahlZeigen(); render(); panelWerte(); clearTimeout(aendernTimer); aendernTimer = setTimeout(commit, 700); } return; }
      if (t.hasAttribute('data-rot')) { const v = parseFloat(t.value); if (!isNaN(v)) { o.r = ((v % 360) + 360) % 360; lage(items.get(o.id)); auswahlZeigen(); render(); clearTimeout(aendernTimer); aendernTimer = setTimeout(commit, 700); } return; }
      if (f) {
        const fd = def(o.t).fields.find(x => x.id === f), v = parseFloat(t.value);
        if (fd && !isNaN(v)) { o.vals[f] = Math.min(fd.max, Math.max(fd.min, v)); objektGeaendert(o); }
      }
    }
  });
  props.addEventListener('change', e => {
    const t = e.target;
    if (sel && sel.kind === 'obj' && items.get(sel.id)) {
      const o = items.get(sel.id).o;
      if (t.hasAttribute('data-opt')) { o.opt = t.checked; objektGeaendert(o); }
      else if (t.hasAttribute('data-holz')) { o.wood = t.value; panelWerte(); liste(); commit(); }
      else if (t.dataset.f && def(o.t).fields.some(x => x.id === t.dataset.f)) { t.value = o.vals[t.dataset.f]; }
    }
  });
  props.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'plot') waehle({ kind: 'plot' });
    else if (a === 'ecke-del') eckeLoeschen(selVertex);
    else if (a === 'zaun') zaunEntlangGrenze();
    else if (a === 'rechteck') {
      const w = parseFloat(props.querySelector('[data-f="pw"]').value), h = parseFloat(props.querySelector('[data-f="ph"]').value);
      if (w >= 5 && h >= 5) { const b0 = groesse(); S.plot = [[b0.x0, b0.y0], [b0.x0 + w, b0.y0], [b0.x0 + w, b0.y0 + h], [b0.x0, b0.y0 + h]]; selVertex = -1; commit(); plotKey = ''; bauePlot(); panel(); ansichtAnpassen(); }
    }
    else if (sel && sel.kind === 'obj') {
      const o = items.get(sel.id).o;
      if (a === 'del') entfernen(o.id);
      else if (a === 'dup') duplizieren(o.id);
      else if (a === 'rotL' || a === 'rotR') { o.r = (((o.r + (a === 'rotR' ? -15 : 15)) % 360) + 360) % 360; lage(items.get(o.id)); auswahlZeigen(); render(); panelWerte(); commit(); }
    }
  });

  /* ---------- Holzliste für den ganzen Garten ---------- */
  function liste() {
    const rows = S.objs.filter(o => RECHNER[o.t]).map(o => ({ o, k: kosten(o) }));
    const sum = rows.reduce((a, x) => a + x.k.total, 0), vol = rows.reduce((a, x) => a + x.k.volW, 0);
    listEl.innerHTML = `<h2>Holzliste für den ganzen Garten</h2>
      ${rows.length ? `<div class="tablebox"><table>
        <thead><tr><th>Projekt</th><th>Maße</th><th>Holzart</th><th class="num">Holz (m³)</th><th class="num">Material ca.</th></tr></thead>
        <tbody>${rows.map(({ o, k }) => `<tr data-id="${o.id}"><td class="name"><button type="button" class="gp-link" data-sel="${o.id}">${esc(labelOf(o.t))}</button></td><td class="nw">${masse(o).trim() || '–'}</td><td>${esc(holzKurz(k.w))}</td><td class="num">${fmt(k.volW, 3)}</td><td class="num">${spanne(k.total)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="3">Summe (${rows.length} ${rows.length === 1 ? 'Projekt' : 'Projekte'})</td><td class="num">${fmt(vol, 3)}</td><td class="num">${spanne(sum)}</td></tr></tfoot>
      </table></div>
      <p class="sub">Holz inklusive 10 % Verschnitt, dazu Kleinteile und Platten wie in den einzelnen Rechnern. Die Spanne von ±15 % deckt regionale Preisunterschiede ab. Haus, Bäume, Wege und Auto sind nicht enthalten.</p>
      <div class="actions"><button type="button" class="btn" data-act="kopieren">Gesamte Holzliste kopieren</button><button type="button" class="btn ghost" data-act="drucken">Drucken oder als PDF speichern</button></div>`
      : '<p class="sub">Noch keine Holzprojekte im Plan. Füge links z. B. ein Carport, eine Terrasse oder ein Hochbeet hinzu.</p>'}`;
  }
  listEl.addEventListener('click', async e => {
    const s = e.target.closest('[data-sel]');
    if (s) { const id = +s.dataset.sel; waehle({ kind: 'obj', id }); stage.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'drucken') window.print();
    if (b.dataset.act === 'kopieren') {
      const cm = HBR.cm, rows = S.objs.filter(o => RECHNER[o.t]);
      let sum = 0;
      const txt = ['Holzliste Gartenplan (holzbaurechner.de/gartenplaner)', ''];
      rows.forEach(o => { const k = kosten(o); sum += k.total;
        txt.push(`${labelOf(o.t)}${masse(o)} – ${k.w ? k.w.label : ''}`);
        k.r.pieces.forEach(x => txt.push(`  ${x.qty} × ${x.name}, ${cm(x.b)} × ${cm(x.h)} cm, ` + (x.lens ? x.lens.map(l => cm(l * 100)).join(' / ') + ' cm' : fmt(x.len) + ' m')));
        (k.r.extras || []).forEach(x => txt.push(`  ${x.label}: ${x.menge}`));
        txt.push(`  Material ca. ${spanne(k.total)}`, ''); });
      txt.push(`Gesamt: ca. ${spanne(sum)}`);
      try { await navigator.clipboard.writeText(txt.join('\n')); toast('Holzliste kopiert.'); } catch (x) { toast('Kopieren nicht möglich.'); }
    }
  });

  /* ---------- Werkzeugleiste ---------- */
  root.addEventListener('click', async e => {
    const m = e.target.closest('[data-mode]'); if (m) { setzeModus(m.dataset.mode); return; }
    const add = e.target.closest('[data-add]'); if (add) { hinzufuegen(add.dataset.add); return; }
    const b = e.target.closest('.gp-bar [data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'undo') undo(); else if (a === 'redo') redo(); else if (a === 'fit') ansichtAnpassen();
    else if (a === 'beispiel' || a === 'leer') {
      b.closest('details').open = false;
      hist.push(cur); fut = []; setzeZustand(JSON.stringify(a === 'leer' ? leer() : beispiel())); sel = a === 'leer' ? { kind: 'plot' } : null; selVertex = -1;
      plotKey = ''; bauePlot(); panel(); ansichtAnpassen();
      toast(a === 'leer' ? 'Neues Grundstück angelegt. „Rückgängig“ holt den alten Plan zurück.' : 'Beispielgarten geladen. „Rückgängig“ holt den alten Plan zurück.');
    }
    else if (a === 'link') {
      const url = location.origin + '/gartenplaner/#plan=' + b64(kompakt(S));
      try { await navigator.clipboard.writeText(url); toast('Link kopiert. Wer ihn öffnet, sieht deinen Plan.'); }
      catch (x) { history.replaceState(null, '', '#plan=' + b64(kompakt(S))); toast('Link steht jetzt in der Adresszeile.'); }
    }
    else if (a === 'bild') bild();
  });
  $('.gp-raster').addEventListener('change', () => { plotKey = ''; bauePlot(); render(); });
  document.addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input,select,textarea')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (!sel || sel.kind !== 'obj' || !items.get(sel.id) || !root.contains(document.activeElement) && document.activeElement !== document.body) return;
    const o = items.get(sel.id).o;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); entfernen(o.id); return; }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplizieren(o.id); return; }
    if (e.key === 'Escape') { waehle(null); return; }
    const d = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[e.key];
    if (d) { e.preventDefault(); o.x = r2(o.x + d[0]); o.y = r2(o.y + d[1]); }
    else if (e.key === 'r' || e.key === 'R') o.r = (((o.r + (e.shiftKey ? 15 : -15)) % 360) + 360) % 360;
    else return;
    lage(items.get(o.id)); auswahlZeigen(); render(); panelWerte(); clearTimeout(aendernTimer); aendernTimer = setTimeout(commit, 500);
  });

  /* ---------- Bild speichern ---------- */
  function bild() {
    const keep = sel; sel = null; selVertex = -1; plotKey = ''; bauePlot(); auswahlZeigen();
    renderer.render(scene, cam());
    const w = cv.width, h = cv.height, bar = Math.round(h * .07), c = document.createElement('canvas');
    c.width = w; c.height = h + bar; const x = c.getContext('2d');
    x.fillStyle = '#F2F3EE'; x.fillRect(0, 0, w, h + bar); x.drawImage(cv, 0, 0);
    x.fillStyle = '#1D2A23'; x.fillRect(0, h, w, bar);
    x.fillStyle = '#F2F3EE'; x.font = `600 ${Math.round(bar * .42)}px Barlow, system-ui, sans-serif`; x.textBaseline = 'middle';
    x.fillText('Mein Gartenplan', bar * .5, h + bar / 2);
    x.textAlign = 'right'; x.fillText('holzbaurechner.de/gartenplaner', w - bar * .5, h + bar / 2);
    sel = keep; plotKey = ''; bauePlot(); auswahlZeigen(); render();
    c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'gartenplan.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
    toast('Bild wird gespeichert.');
  }

  let toastT = 0;
  function toast(t) { const el = $('.gp-toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3200); }

  /* ---------- Start ---------- */
  theme();
  S = laden(); cur = JSON.stringify(S); nextId = Math.max(0, ...S.objs.map(o => o.id)) + 1;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  new ResizeObserver(() => groesseAendern()).observe(stage);
  groesseAendern();
  allesNeu(); undoState(); ansichtAnpassen();
  /* Aus einem Rechner kommend: ?add=carport&L=… */
  const q = new URLSearchParams(location.search), t = q.get('add');
  if (t && RECHNER[t]) {
    const vals = {}; def(t).fields.forEach(f => { const v = parseFloat(q.get(f.id)); if (!isNaN(v)) vals[f.id] = Math.min(f.max, Math.max(f.min, v)); });
    const w = q.get('holz');
    hinzufuegen(t, vals, { opt: q.get('opt') === '1', ...(woodsOf(t).includes(w) ? { wood: w } : {}) });
    toast(`${labelOf(t)} ist in der Mitte eingefügt. Zieh es an die richtige Stelle.`);
    history.replaceState(null, '', location.pathname);
  }
  if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { theme(); plotKey = ''; allesNeu(); });
  root.classList.add('ready');
}
