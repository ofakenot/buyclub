// Galpão 3D da Buy Club, no estilo de um centro de distribuição real:
// prédio com paredes e docas, porta-paletes altos por setor, esteiras de rolos,
// recebimento, expedição, empilhadeira, AGVs, robô paletizador e equipe trabalhando.
import * as THREE from './vendor/three-bundle.min.js';

const BAY_L = 2.7, LEVELS = 6, PER_LEVEL = 3, SLOTS_PER_BAY = LEVELS * PER_LEVEL;
const LEVEL_H = 1.0, RACK_D = 1.1, AISLE = 2.6, BACK_GAP = .45, SECTOR_GAP = 1.4;
const RACK_H = LEVELS * LEVEL_H + .45;
const BELT_Y = .82, BELT_SPEED = 1.15;
const CARDBOARD = 0xc79a62;
const FILL = .3; // ocupação das prateleiras: bem menos caixas que a referência
const BAYS = 22, PAIRS = 2; // tamanho do galpão (vãos por fileira, corredores por setor)

export const SECTORS = [
  { id: 'pep', name: 'Peptídeos', color: '#3b82f6' },
  { id: 'kor', name: 'Coreanos', color: '#ec4899' },
  { id: 'cos', name: 'Cosméticos', color: '#22c55e' },
  { id: 'perf', name: 'Perfumes', color: '#a855f7' },
];


export function imageUrl(src, size = 200) {
  if (!src) return '';
  if (src.startsWith('data:')) return src;
  if (/^https?:\/\//i.test(src)) {
    return `https://images.weserv.nl/?url=${encodeURIComponent(src)}&w=${size}&h=${size}&fit=contain&bg=ffffff&output=jpg`;
  }
  return '../' + src.replace(/^\.?\//, '');
}

function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  t.userData = { canvas: c };
  return t;
}

function textPlane(text, { w = 10, h = 2, color = '#475569', font = 800, size = 150, spacing = 18, alpha = .9, align = 'center' } = {}) {
  const pxW = 1024, pxH = Math.round(1024 * h / w);
  const tex = canvasTex(pxW, pxH, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    g.fillStyle = color; g.globalAlpha = alpha;
    let fs = Math.min(size, H * .8);
    g.font = `${font} ${fs}px "Plus Jakarta Sans", Arial, sans-serif`;
    if ('letterSpacing' in g) g.letterSpacing = spacing + 'px';
    while (g.measureText(text).width > W * .96 && fs > 20) { fs -= 6; g.font = `${font} ${fs}px "Plus Jakarta Sans", Arial, sans-serif`; }
    g.textBaseline = 'middle'; g.textAlign = align;
    g.fillText(text, align === 'center' ? W / 2 : 10, H / 2);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1;
  return m;
}

// ---------- Product box front texture (photo appears once loaded) ----------
const imgCache = new Map();
const loadQueue = []; let loading = 0;
function queueImage(url, cb) {
  if (!url) return cb(null);
  if (imgCache.has(url)) { const v = imgCache.get(url); if (v instanceof Image) return cb(v); if (v === null) return cb(null); v.push(cb); return; }
  imgCache.set(url, [cb]);
  loadQueue.push(url); pump();
}
function pump() {
  while (loading < 6 && loadQueue.length) {
    const url = loadQueue.shift(); loading++;
    const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
    const done = ok => { loading--; const cbs = imgCache.get(url); imgCache.set(url, ok ? im : null); (cbs || []).forEach(f => f(ok ? im : null)); pump(); };
    im.onload = () => done(true); im.onerror = () => done(false);
    im.src = url;
  }
}

function drawBoxFront(g, W, H, p, sector, img) {
  g.fillStyle = '#c79a62'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < 10; i++) g.fillRect(0, i * H / 10, W, 1);
  // tape
  g.fillStyle = '#b8864f'; g.fillRect(0, 0, W, 16);
  // label
  const pad = 18, lh = H - 44;
  g.fillStyle = '#fff'; roundRect(g, pad, 26, W - pad * 2, lh, 10); g.fill();
  g.fillStyle = sector.color; g.fillRect(pad, 26, W - pad * 2, 8);
  const ph = lh - 50;
  if (img) {
    const s = Math.min((W - pad * 2 - 16) / img.width, (ph - 8) / img.height);
    const iw = img.width * s, ih = img.height * s;
    try { g.drawImage(img, (W - iw) / 2, 38 + (ph - ih) / 2, iw, ih); } catch (_) { /* tainted */ }
  } else {
    g.fillStyle = '#f1f5f9'; roundRect(g, pad + 10, 42, W - pad * 2 - 20, ph - 10, 8); g.fill();
    g.fillStyle = sector.color; g.font = '800 44px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText((p.brand || '?').slice(0, 2).toUpperCase(), W / 2, 38 + ph / 2);
  }
  g.fillStyle = '#0f172a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = 22; g.font = `800 ${fs}px Arial`;
  const brand = (p.brand || '').toUpperCase();
  while (g.measureText(brand).width > W - pad * 2 - 12 && fs > 12) { fs--; g.font = `800 ${fs}px Arial`; }
  g.fillText(brand, W / 2, 26 + lh - 22);
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// ---------- Materials ----------
const M = {};
function mat(key, opts) { return M[key] || (M[key] = new THREE.MeshStandardMaterial(opts)); }
const metal = () => mat('metal', { color: 0x9aa5b4, metalness: .55, roughness: .38 });
const darkMetal = () => mat('dmetal', { color: 0x2b313b, metalness: .4, roughness: .55 });
const rubber = () => mat('rubber', { color: 0x15181d, roughness: .9 });
const yellow = () => mat('yellow', { color: 0xfacc15, roughness: .5 });
const glassM = () => M.glass || (M.glass = new THREE.MeshStandardMaterial({ color: 0x0b1220, metalness: .6, roughness: .12 }));
function cardboardMat() { return mat('card', { color: CARDBOARD, roughness: .9 }); }

function mesh(geo, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z);
  if (shadow) m.castShadow = true;
  return m;
}

// ---------- People ----------
const SKINS = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
function makePerson(o = {}) {
  const g = new THREE.Group();
  const rig = new THREE.Group(); g.add(rig);
  const skin = new THREE.MeshStandardMaterial({ color: o.skin ?? SKINS[0], roughness: .75 });
  const shirt = new THREE.MeshStandardMaterial({ color: o.shirt ?? 0x334155, roughness: .75 });
  const pants = new THREE.MeshStandardMaterial({ color: o.pants ?? 0x1e293b, roughness: .85 });
  const shoes = new THREE.MeshStandardMaterial({ color: o.shoes ?? 0x111111, roughness: .6 });
  const hairM = new THREE.MeshStandardMaterial({ color: o.hair ?? 0x2b1a0e, roughness: .9 });

  const leg = side => {
    const hip = new THREE.Group(); hip.position.set(side * .09, .88, 0);
    hip.add(mesh(new THREE.CapsuleGeometry(.072, .28, 4, 10), pants, 0, -.21, 0));
    const knee = new THREE.Group(); knee.position.y = -.42; hip.add(knee);
    knee.add(mesh(new THREE.CapsuleGeometry(.062, .28, 4, 10), pants, 0, -.2, 0));
    knee.add(mesh(new THREE.BoxGeometry(.12, .08, .25), shoes, 0, -.43, .045));
    rig.add(hip); return [hip, knee];
  };
  const [hipL, kneeL] = leg(-1), [hipR, kneeR] = leg(1);
  rig.add(mesh(new THREE.BoxGeometry(.32, .17, .2), pants, 0, .92, 0));
  const torso = mesh(new THREE.CapsuleGeometry(.17, .34, 6, 14), shirt, 0, 1.2, 0); torso.scale.z = .68; rig.add(torso);
  if (o.vest) {
    const vm = new THREE.MeshStandardMaterial({ color: o.vest, roughness: .55, emissive: o.vest, emissiveIntensity: .12 });
    const v = mesh(new THREE.CapsuleGeometry(.178, .24, 6, 14), vm, 0, 1.2, 0); v.scale.z = .72; rig.add(v);
    const sm = mat('reflect', { color: 0xe5e7eb, metalness: .3, roughness: .25, emissive: 0x9ca3af, emissiveIntensity: .35 });
    for (const y of [1.11, 1.28]) { const s = mesh(new THREE.CylinderGeometry(.186, .186, .035, 16), sm, 0, y, 0, false); s.scale.z = .74; rig.add(s); }
  }
  if (o.boss) { // camisa clara + gravata sob o blazer
    rig.add(mesh(new THREE.BoxGeometry(.11, .26, .01), mat('shirtW', { color: 0xf8fafc, roughness: .6 }), 0, 1.3, .118, false));
    rig.add(mesh(new THREE.BoxGeometry(.035, .22, .012), new THREE.MeshStandardMaterial({ color: o.tie ?? 0x1d4ed8 }), 0, 1.28, .126, false));
  }
  rig.add(mesh(new THREE.CylinderGeometry(.05, .055, .08, 10), skin, 0, 1.585, 0));
  const head = new THREE.Group(); head.position.y = 1.72; rig.add(head);
  head.add(mesh(new THREE.SphereGeometry(.125, 20, 16), skin));
  const eye = mat('eye', { color: 0x0f172a });
  for (const x of [-.042, .042]) head.add(mesh(new THREE.SphereGeometry(.014, 8, 6), eye, x, .015, .116, false));
  if (o.helmet) {
    const hm = new THREE.MeshStandardMaterial({ color: o.helmet, roughness: .35 });
    head.add(mesh(new THREE.SphereGeometry(.142, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), hm, 0, .03, 0));
    const brim = mesh(new THREE.CylinderGeometry(.17, .17, .018, 20), hm, 0, .035, .03); head.add(brim);
  } else {
    const hair = mesh(new THREE.SphereGeometry(.132, 18, 12, 0, Math.PI * 2, 0, Math.PI * .55), hairM, 0, .012, -.008); head.add(hair);
    if (o.beard) head.add(mesh(new THREE.SphereGeometry(.112, 14, 10, 0, Math.PI * 2, Math.PI * .55, Math.PI * .45), hairM, 0, -.01, .012));
  }
  const arm = side => {
    const sh = new THREE.Group(); sh.position.set(side * .235, 1.43, 0);
    sh.add(mesh(new THREE.CapsuleGeometry(.055, .2, 4, 10), o.vest || o.boss ? shirt : shirt, 0, -.15, 0));
    const el = new THREE.Group(); el.position.y = -.3; sh.add(el);
    el.add(mesh(new THREE.CapsuleGeometry(.048, .18, 4, 10), o.boss ? shirt : skin, 0, -.13, 0));
    el.add(mesh(new THREE.SphereGeometry(.052, 10, 8), skin, 0, -.28, 0));
    rig.add(sh); return [sh, el];
  };
  const [shL, elL] = arm(-1), [shR, elR] = arm(1);
  if (o.tablet) { const t = mesh(new THREE.BoxGeometry(.2, .28, .015), glassM(), 0, -.3, .06); t.rotation.x = -.5; elR.add(t); }
  const carry = new THREE.Group(); carry.position.set(0, 1.1, .36); carry.visible = false; rig.add(carry);
  g.userData.parts = { rig, hipL, hipR, kneeL, kneeR, shL, shR, elL, elR, head, carry };
  return g;
}
function poseSit(p, k = 1) {
  const q = p.userData.parts;
  q.rig.position.y = -.38 * k;
  q.hipL.rotation.x = q.hipR.rotation.x = -1.5 * k;
  q.kneeL.rotation.x = q.kneeR.rotation.x = 1.5 * k;
}

// ---------- Forklift ----------
function makeForklift(color = 0xf59e0b) {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color, roughness: .4, metalness: .15 });
  const add = (geo, m, x, y, z) => { const o = mesh(geo, m, x, y, z); g.add(o); return o; };
  add(new THREE.BoxGeometry(1.15, .55, 1.5), body, 0, .55, -.15);
  const cw = add(new THREE.CylinderGeometry(.58, .58, .62, 24, 1, false, 0, Math.PI), darkMetal(), 0, .78, -.88); cw.rotation.set(Math.PI / 2, 0, Math.PI / 2); cw.scale.set(1, 1, .55);
  add(new THREE.BoxGeometry(1.1, .5, .45), body, 0, .98, -.72);
  for (const [x, z, r] of [[-.5, .42, .27], [.5, .42, .27], [-.5, -.62, .23], [.5, -.62, .23]]) {
    const w = add(new THREE.CylinderGeometry(r, r, .22, 20), rubber(), x, r, z); w.rotation.z = Math.PI / 2;
    const h = add(new THREE.CylinderGeometry(r * .55, r * .55, .23, 14), metal(), x, r, z); h.rotation.z = Math.PI / 2;
  }
  add(new THREE.BoxGeometry(.5, .12, .45), mat('seat', { color: 0x111827, roughness: .8 }), 0, .88, -.3);
  add(new THREE.BoxGeometry(.5, .45, .1), mat('seat', { color: 0x111827, roughness: .8 }), 0, 1.1, -.52);
  const wheel = add(new THREE.TorusGeometry(.13, .02, 6, 18), darkMetal(), 0, 1.22, .18); wheel.rotation.x = -1;
  for (const [x, z] of [[-.5, .48], [.5, .48], [-.5, -.55], [.5, -.55]]) add(new THREE.BoxGeometry(.06, 1.35, .06), darkMetal(), x, 1.5, z);
  add(new THREE.BoxGeometry(1.08, .05, 1.12), darkMetal(), 0, 2.18, -.03);
  for (let i = -2; i <= 2; i++) add(new THREE.BoxGeometry(.03, .03, 1.05), darkMetal(), i * .2, 2.21, -.03);
  const beacon = add(new THREE.SphereGeometry(.07, 12, 8), new THREE.MeshStandardMaterial({ color: 0xff8a00, emissive: 0xff7a00, emissiveIntensity: 1.5 }), .38, 2.27, -.45);
  // mastro duplo
  for (const x of [-.36, .36]) { add(new THREE.BoxGeometry(.09, 2.5, .12), darkMetal(), x, 1.3, .78); add(new THREE.BoxGeometry(.07, 2.3, .08), metal(), x * .85, 1.3, .84); }
  add(new THREE.BoxGeometry(.8, .08, .1), darkMetal(), 0, 2.5, .78);
  add(new THREE.CylinderGeometry(.04, .04, 2.1, 8), metal(), 0, 1.15, .74);
  const forks = new THREE.Group(); forks.position.set(0, .14, .9); g.add(forks);
  forks.add(mesh(new THREE.BoxGeometry(.82, .42, .06), darkMetal(), 0, .22, 0));
  for (const x of [-.25, .25]) forks.add(mesh(new THREE.BoxGeometry(.1, .045, 1.05), metal(), x, 0, .53));
  const load = new THREE.Group(); load.position.set(0, .03, .58); load.visible = false; forks.add(load);
  load.add(makePalletStack(2));
  const driver = makePerson({ shirt: 0x1f2937, vest: 0xff7a00, helmet: 0xfacc15, skin: SKINS[1] });
  poseSit(driver); driver.position.set(0, .5, -.3); g.add(driver);
  g.userData.parts = { forks, load, driver, beacon };
  return g;
}

function makePallet() {
  const g = new THREE.Group();
  const wood = mat('wood', { color: 0xb07d4f, roughness: .9 });
  for (const z of [-.45, 0, .45]) g.add(mesh(new THREE.BoxGeometry(1.2, .1, .14), wood, 0, .05, z));
  for (let i = 0; i < 6; i++) g.add(mesh(new THREE.BoxGeometry(.16, .03, 1.0), wood, -.5 + i * .2, .115, 0));
  return g;
}
function makePalletStack(layers = 2, wrap = true) {
  const g = makePallet();
  const bx = new THREE.BoxGeometry(.5, .38, .44);
  for (let l = 0; l < layers; l++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    g.add(mesh(bx, cardboardMat(), -.27 + i * .54, .13 + .19 + l * .39, -.24 + j * .48));
  }
  if (wrap) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.1, layers * .39 + .02, 1.0), mat('wrap', { color: 0xe2e8f0, transparent: true, opacity: .18, roughness: .1, depthWrite: false }));
    w.position.y = .13 + layers * .39 / 2; g.add(w);
  }
  return g;
}

// ---------- Truck ----------
let truckSideTex;
function makeTruck(cabColor = 0x1e3a8a) {
  const g = new THREE.Group();
  const white = mat('twhite', { color: 0xf1f5f9, roughness: .45, metalness: .1 });
  const cab = new THREE.MeshStandardMaterial({ color: cabColor, roughness: .35, metalness: .25 });
  truckSideTex = truckSideTex || canvasTex(1024, 320, (c, W, H) => {
    c.fillStyle = '#f1f5f9'; c.fillRect(0, 0, W, H);
    const gr = c.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#1d4ed8'); gr.addColorStop(1, '#0f172a');
    c.fillStyle = gr; c.beginPath(); c.moveTo(W * .55, H); c.lineTo(W * .72, 0); c.lineTo(W, 0); c.lineTo(W, H); c.fill();
    c.fillStyle = '#0f172a'; c.font = '800 118px Arial'; c.textBaseline = 'middle'; c.fillText('Buy Club', 60, H / 2 - 18);
    c.fillStyle = '#475569'; c.font = '700 34px Arial'; c.fillText('LOGÍSTICA · ENTREGA EM TODO O BRASIL', 64, H / 2 + 62);
  });
  const side = new THREE.MeshStandardMaterial({ map: truckSideTex, roughness: .45 });
  const tr = mesh(new THREE.BoxGeometry(8, 2.8, 2.5), [white, white, white, white, side, side], .2, 2.0, 0); g.add(tr);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(8, 2.8, 2.5)), new THREE.LineBasicMaterial({ color: 0x94a3b8 })); edges.position.copy(tr.position); g.add(edges);
  g.add(mesh(new THREE.BoxGeometry(.04, 2.6, .02), darkMetal(), 4.21, 2.0, 0, false));
  g.add(mesh(new THREE.BoxGeometry(9.6, .22, 1.0), darkMetal(), -.6, .72, 0));
  g.add(mesh(new THREE.BoxGeometry(5, .18, .05), darkMetal(), .6, .62, 1.2)); g.add(mesh(new THREE.BoxGeometry(5, .18, .05), darkMetal(), .6, .62, -1.2));
  // cabine
  g.add(mesh(new THREE.BoxGeometry(2.1, 2.5, 2.45), cab, -4.95, 1.95, 0));
  g.add(mesh(new THREE.BoxGeometry(1.6, .9, 2.42), cab, -4.8, 3.6, 0));
  const ws = mesh(new THREE.BoxGeometry(.05, 1.05, 2.2), glassM(), -6.02, 2.55, 0, false); g.add(ws);
  for (const z of [-1.23, 1.23]) { g.add(mesh(new THREE.BoxGeometry(1.0, .8, .02), glassM(), -5.15, 2.6, z, false)); g.add(mesh(new THREE.BoxGeometry(.25, .45, .06), darkMetal(), -6.05, 2.5, z * 1.12)); }
  g.add(mesh(new THREE.BoxGeometry(.08, .6, 1.6), darkMetal(), -6.03, 1.45, 0, false));
  for (let i = 0; i < 5; i++) g.add(mesh(new THREE.BoxGeometry(.09, .04, 1.5), metal(), -6.05, 1.22 + i * .11, 0, false));
  g.add(mesh(new THREE.BoxGeometry(.2, .32, 2.5), darkMetal(), -6.02, .78, 0));
  const hl = mat('hlight', { color: 0xffffff, emissive: 0xfff3c4, emissiveIntensity: 1.2 });
  for (const z of [-.95, .95]) g.add(mesh(new THREE.BoxGeometry(.06, .16, .34), hl, -6.08, 1.0, z, false));
  const tl = mat('tlight', { color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1 });
  for (const z of [-1.05, 1.05]) g.add(mesh(new THREE.BoxGeometry(.05, .12, .26), tl, 4.24, .9, z, false));
  { const t = mesh(new THREE.CylinderGeometry(.28, .28, 1.0, 16), metal(), -3.4, .78, 1.05); t.rotation.z = Math.PI / 2; g.add(t); }
  for (const x of [-5.0, 1.6, 2.8]) for (const z of [-1.08, 1.08]) {
    const w = mesh(new THREE.CylinderGeometry(.5, .5, .36, 22), rubber(), x, .5, z); w.rotation.x = Math.PI / 2; g.add(w);
    const h = mesh(new THREE.CylinderGeometry(.27, .27, .37, 14), metal(), x, .5, z); h.rotation.x = Math.PI / 2; g.add(h);
  }
  return g;
}

// ---------- Chair / props ----------
function makeChair(color = 0x111827) {
  const g = new THREE.Group(); const m = mat('chair' + color, { color, roughness: .6 });
  g.add(mesh(new THREE.BoxGeometry(.46, .07, .44), m, 0, .46, 0));
  g.add(mesh(new THREE.BoxGeometry(.46, .5, .06), m, 0, .76, -.22));
  g.add(mesh(new THREE.CylinderGeometry(.03, .03, .4, 8), metal(), 0, .24, 0));
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const l = mesh(new THREE.BoxGeometry(.04, .03, .28), metal(), Math.sin(a) * .13, .04, Math.cos(a) * .13); l.rotation.y = a; g.add(l); }
  return g;
}
function makePlant() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(.2, .16, .4, 14), mat('pot', { color: 0xe5e7eb, roughness: .6 }), 0, .2, 0));
  const leaf = mat('leaf', { color: 0x15803d, roughness: .8 });
  for (let i = 0; i < 6; i++) { const s = mesh(new THREE.SphereGeometry(.2 + (i % 3) * .04, 10, 8), leaf, Math.sin(i) * .12, .6 + (i % 3) * .18, Math.cos(i * 1.7) * .12); g.add(s); }
  return g;
}
function makeExtinguisher() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(.09, .09, .5, 12), mat('red', { color: 0xdc2626, roughness: .4 }), 0, .55, 0));
  g.add(mesh(new THREE.CylinderGeometry(.04, .05, .1, 8), darkMetal(), 0, .85, 0));
  g.add(mesh(new THREE.BoxGeometry(.32, .32, .02), mat('redsign', { color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: .4 }), 0, 1.5, 0, false));
  return g;
}
function makeBollard() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(.08, .08, 1.0, 12), yellow(), 0, .5, 0));
  g.add(mesh(new THREE.CylinderGeometry(.082, .082, .1, 12), rubber(), 0, .7, 0, false));
  g.add(mesh(new THREE.CylinderGeometry(.082, .082, .1, 12), rubber(), 0, .4, 0, false));
  return g;
}
function makeAGV() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.0, .26, .7), mat('agv', { color: 0xe2e8f0, roughness: .35, metalness: .2 }), 0, .2, 0));
  g.add(mesh(new THREE.BoxGeometry(1.02, .05, .72), yellow(), 0, .34, 0, false));
  g.add(mesh(new THREE.CylinderGeometry(.08, .08, .1, 14), darkMetal(), .38, .4, 0));
  const led = mat('agvled', { color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.6 });
  g.add(mesh(new THREE.BoxGeometry(.02, .05, .5), led, .51, .22, 0, false));
  const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(2.6, -1.0); shape.quadraticCurveTo(2.9, 0, 2.6, 1.0); shape.lineTo(0, 0);
  const cone = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: .16, depthWrite: false }));
  cone.rotation.x = -Math.PI / 2; cone.position.set(.5, .02, 0); g.add(cone);
  const load = mesh(new THREE.BoxGeometry(.55, .4, .45), cardboardMat(), 0, .55, 0); g.add(load);
  g.userData.load = load;
  return g;
}
function makeRobotArm() {
  const g = new THREE.Group();
  const orange = mat('robot', { color: 0xf97316, roughness: .35, metalness: .2 });
  g.add(mesh(new THREE.CylinderGeometry(.42, .5, .3, 20), darkMetal(), 0, .15, 0));
  const turn = new THREE.Group(); turn.position.y = .3; g.add(turn);
  turn.add(mesh(new THREE.CylinderGeometry(.32, .36, .4, 18), orange, 0, .2, 0));
  const a1 = new THREE.Group(); a1.position.y = .45; turn.add(a1);
  a1.add(mesh(new THREE.BoxGeometry(.24, 1.3, .26), orange, 0, .65, 0));
  const a2 = new THREE.Group(); a2.position.y = 1.3; a1.add(a2);
  { const j = mesh(new THREE.CylinderGeometry(.16, .16, .32, 14), darkMetal(), 0, 0, 0); j.rotation.z = Math.PI / 2; a2.add(j); }
  a2.add(mesh(new THREE.BoxGeometry(.2, .2, 1.2), orange, 0, 0, .6));
  const wrist = new THREE.Group(); wrist.position.z = 1.2; a2.add(wrist);
  wrist.add(mesh(new THREE.BoxGeometry(.3, .08, .3), darkMetal(), 0, -.12, 0));
  const held = mesh(new THREE.BoxGeometry(.48, .36, .44), cardboardMat(), 0, -.36, 0); wrist.add(held);
  g.userData.parts = { turn, a1, a2, wrist, held };
  return g;
}

// ---------- Outdoor / extra models ----------
function makeCar(color = 0x2563eb) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: .3, metalness: .45 });
  g.add(mesh(new THREE.BoxGeometry(4.2, .62, 1.8), paint, 0, .62, 0));
  const cab = mesh(new THREE.BoxGeometry(2.3, .55, 1.62), paint, -.2, 1.18, 0); g.add(cab);
  g.add(mesh(new THREE.BoxGeometry(2.0, .48, 1.66), glassM(), -.2, 1.18, 0, false));
  for (const x of [-1.35, 1.35]) for (const z of [-.82, .82]) {
    const w = mesh(new THREE.CylinderGeometry(.34, .34, .24, 16), rubber(), x, .34, z, false); w.rotation.x = Math.PI / 2; g.add(w);
  }
  const hl = mat('carhl', { color: 0xffffff, emissive: 0xfff1c1, emissiveIntensity: .4 });
  for (const z of [-.6, .6]) g.add(mesh(new THREE.BoxGeometry(.05, .12, .3), hl, 2.11, .72, z, false));
  const tl = mat('cartl', { color: 0xb91c1c, emissive: 0xef4444, emissiveIntensity: .5 });
  for (const z of [-.6, .6]) g.add(mesh(new THREE.BoxGeometry(.05, .12, .3), tl, -2.11, .72, z, false));
  return g;
}
function makeLightPole(h = 9) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(.09, .14, h, 10), darkMetal(), 0, h / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(1.6, .08, .1), darkMetal(), .7, h - .1, 0, false));
  const head = mesh(new THREE.BoxGeometry(.7, .14, .35), mat('lamp', { color: 0xf8fafc, emissive: 0xfff7d6, emissiveIntensity: .3 }), 1.3, h - .2, 0, false);
  g.add(head); g.userData.head = head;
  return g;
}
function makeGuardHouse() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(4, 2.8, 3), mat('gh', { color: 0xe5e7eb, roughness: .6 }), 0, 1.4, 0));
  g.add(mesh(new THREE.BoxGeometry(4.6, .2, 3.6), darkMetal(), 0, 2.9, 0));
  g.add(mesh(new THREE.BoxGeometry(3.4, 1.1, .05), glassM(), 0, 1.8, 1.52, false));
  g.add(mesh(new THREE.BoxGeometry(.05, 1.1, 2.4), glassM(), 2.02, 1.8, 0, false));
  const post = mesh(new THREE.BoxGeometry(.3, 1.0, .3), yellow(), 3.0, .5, 1.6); g.add(post);
  const arm = new THREE.Group(); arm.position.set(3.0, 1.0, 1.6); g.add(arm);
  const bar = mesh(new THREE.BoxGeometry(6.5, .1, .1), mat('boom', { color: 0xf8fafc }), 3.25, 0, 0, false); arm.add(bar);
  for (let i = 0; i < 4; i++) arm.add(mesh(new THREE.BoxGeometry(.5, .11, .11), mat('red', { color: 0xdc2626 }), .8 + i * 1.6, 0, 0, false));
  g.userData.arm = arm;
  return g;
}
function makeTotem() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(2.6, 7.5, .7), mat('totem', { color: 0x0f172a, roughness: .4, metalness: .3 }), 0, 3.75, 0));
  const tex = canvasTex(256, 640, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#111827'); gr.addColorStop(1, '#0b1220'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.fillStyle = '#3b82f6'; c.fillRect(0, 0, w, 10);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '800 64px Arial'; c.fillText('Buy', w / 2, 150); c.fillText('Club', w / 2, 225);
    c.fillStyle = '#93c5fd'; c.font = '700 20px Arial'; c.fillText('CENTRO DE', w / 2, 300); c.fillText('DISTRIBUIÇÃO', w / 2, 328);
    c.fillStyle = '#cbd5e1'; c.font = '600 18px Arial'; c.fillText('Peptídeos', w / 2, 420); c.fillText('Coreanos', w / 2, 450); c.fillText('Cosméticos', w / 2, 480); c.fillText('Perfumes', w / 2, 510);
  });
  const face = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .6 });
  const panel = mesh(new THREE.PlaneGeometry(2.4, 6.0), face, 0, 4.0, .36, false); g.add(panel);
  const back = panel.clone(); back.rotation.y = Math.PI; back.position.z = -.36; g.add(back);
  g.userData.glow = face;
  return g;
}
// hanging LED light box
function lightBoxGeo() { return new THREE.BoxGeometry(1.6, .06, .18); }

// ================= Main =================
const PREFIX = { pep: 'PEP', kor: 'COR', cos: 'COS', perf: 'PRF' };
export function createWarehouse({ container, labelsEl, miniEl, onSelect, onAgents, onStats }) {
  const isMobile = matchMedia('(max-width: 760px)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.6 : 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = !isMobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  const labelRenderer = new THREE.CSS2DRenderer({ element: labelsEl });
  labelRenderer.setSize(container.clientWidth, container.clientHeight);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060910);
  scene.fog = new THREE.Fog(0x060910, 200, 560);
  const hemi = new THREE.HemisphereLight(0xd6e2ff, 0x1a1f29, 1.25); scene.add(hemi);
  const amb = new THREE.AmbientLight(0xffffff, .18); scene.add(amb);
  const sun = new THREE.DirectionalLight(0xffffff, 1.55);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target);

  const persp = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, .3, 1500);
  const ortho = new THREE.OrthographicCamera(-50, 50, 30, -30, .1, 600); ortho.up.set(0, 0, -1);
  const miniCam = new THREE.OrthographicCamera(-50, 50, 30, -30, .1, 600); miniCam.up.set(0, 0, -1); miniCam.layers.enable(1);
  let camera = persp, mode = '3d';
  let controls = new THREE.OrbitControls(persp, renderer.domElement);
  setupControls(controls);
  function setupControls(c) {
    c.enableDamping = true; c.dampingFactor = .07; c.rotateSpeed = .55; c.panSpeed = .9; c.zoomSpeed = 1.1;
    c.maxPolarAngle = Math.PI * .49; c.minDistance = 1.5; c.maxDistance = 320;
    c.zoomToCursor = true; c.screenSpacePanning = false;
    c.addEventListener('start', () => { tw.active = false; if (state.follow) state.follow = null; });
  }

  const world = new THREE.Group(); scene.add(world);
  const staticG = new THREE.Group(); world.add(staticG);
  const dynamicG = new THREE.Group(); world.add(dynamicG);

  const state = {
    products: [], bySector: {}, slots: new Map(), inst: [], sectorInfo: {}, frontMats: new Map(), cellOf: new Map(),
    flows: [], belts: [], agents: [], anim: [], speed: 1, selected: null, highlights: [], pickables: [],
    glow: [], nightLights: [], robots: [], dayMode: 'night',
    shipped: 0, picked: 0, restocked: 0, received: 0, follow: null, labelAgent: null, showAll: false, L: 0,
  };

  const rng = seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  function clearGroup(g) {
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    while (g.children.length) g.remove(g.children[0]);
  }

  // ---------- helpers: clickable info, glow registry, batching ----------
  function tag(obj, info) { obj.userData.info = info; state.pickables.push(obj); return obj; }
  // tag everything added to staticG while fn runs
  function section(info, fn) {
    const start = staticG.children.length; const r = fn();
    for (const o of staticG.children.slice(start)) { if (o.userData.info) continue; tag(o, info); if (o.material && o.material.transparent && o.material.opacity < .5) o.userData.seeThrough = true; }
    return r;
  }
  function glow(m, day, night) { state.glow.push({ m, day, night }); m.emissiveIntensity = state.dayMode === 'day' ? day : night; return m; }
  const batches = new Map();
  const unitBox = new THREE.BoxGeometry(1, 1, 1), unitCyl = new THREE.CylinderGeometry(1, 1, 1, 10);
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  function composeM(x, y, z, sx, sy, sz, yaw = 0, rx = 0, rz = 0) { _e.set(rx, yaw, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz); return _m4.compose(_p, _q, _s); }
  function batch(geo, material, x, y, z, sx, sy, sz, yaw, info, opt = {}) {
    const key = geo.uuid + material.uuid + (opt.shadow === false ? 'n' : 's');
    let b = batches.get(key); if (!b) batches.set(key, b = { geo, material, list: [], infos: [], shadow: opt.shadow !== false });
    b.list.push(composeM(x, y, z, sx, sy, sz, yaw || 0, opt.rx || 0, opt.rz || 0).clone()); b.infos.push(info || null);
  }
  const bBox = (m, x, y, z, sx, sy, sz, yaw, info, opt) => batch(unitBox, m, x, y, z, sx, sy, sz, yaw, info, opt);
  const bCyl = (m, x, y, z, r, h, info, opt) => batch(unitCyl, m, x, y, z, r, h, r, 0, info, opt);
  function flushBatches() {
    for (const b of batches.values()) {
      const im = new THREE.InstancedMesh(b.geo, b.material, b.list.length);
      b.list.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = b.shadow; im.receiveShadow = true; staticG.add(im);
      if (b.infos.some(Boolean)) { const infos = b.infos; im.userData.instInfo = i => infos[i]; state.pickables.push(im); if (b.material.transparent && b.material.opacity < .5) im.userData.seeThrough = true; }
    }
    batches.clear();
  }

  // ---------- atlas materials (one texture for all box fronts / bay labels) ----------
  function atlasMaterial(m, cols, rows) {
    m.onBeforeCompile = sh => {
      sh.uniforms.uGrid = { value: new THREE.Vector2(cols, rows) };
      sh.vertexShader = 'attribute vec2 aCell;\nuniform vec2 uGrid;\n' + sh.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vec2((uv.x + aCell.x) / uGrid.x, (uv.y + uGrid.y - 1.0 - aCell.y) / uGrid.y);\n#endif');
    };
    m.customProgramCacheKey = () => 'atlas' + cols + 'x' + rows;
    return m;
  }
  const atlas = { cols: 16, rows: 1, cw: 128, ch: 112, tex: null, mat: null, dirty: false, last: 0 };
  function buildAtlas(products) {
    const n = Math.max(1, products.length);
    atlas.cols = n > 560 ? 32 : 16; atlas.rows = Math.ceil(n / atlas.cols);
    const sectorById = Object.fromEntries(SECTORS.map(s => [s.id, s]));
    if (atlas.tex) atlas.tex.dispose();
    atlas.tex = canvasTex(atlas.cols * atlas.cw, atlas.rows * atlas.ch, () => {});
    atlas.tex.anisotropy = 8;
    const g = atlas.tex.userData.canvas.getContext('2d');
    const draw = (p, i, img) => {
      const cx = (i % atlas.cols) * atlas.cw, cy = Math.floor(i / atlas.cols) * atlas.ch;
      g.save(); g.beginPath(); g.rect(cx, cy, atlas.cw, atlas.ch); g.clip(); g.translate(cx, cy); g.scale(atlas.cw / 256, atlas.ch / 224);
      drawBoxFront(g, 256, 224, p, sectorById[p.sector] || SECTORS[0], img); g.restore();
    };
    state.cellOf.clear();
    products.forEach((p, i) => {
      state.cellOf.set(p.id, [i % atlas.cols, Math.floor(i / atlas.cols)]);
      draw(p, i, null);
      queueImage(imageUrl(p.image, 200), img => { if (img && atlas.tex) { draw(p, i, img); atlas.dirty = true; } });
    });
    atlas.tex.needsUpdate = true;
    if (!atlas.mat) atlas.mat = atlasMaterial(new THREE.MeshStandardMaterial({ roughness: .85 }), atlas.cols, atlas.rows);
    else { atlas.mat.customProgramCacheKey = () => 'atlas' + atlas.cols + 'x' + atlas.rows; atlasMaterial(atlas.mat, atlas.cols, atlas.rows); atlas.mat.needsUpdate = true; }
    atlas.mat.map = atlas.tex;
  }
  // box geometry: faces +x,-x,+y,-y in cardboard (group 0), +z/-z with the product photo (group 1)
  function twoGroups(geo) { geo.clearGroups(); geo.addGroup(0, 24, 0); geo.addGroup(24, 12, 1); return geo; }
  function productBoxGeo(w, h, d, p) {
    const geo = twoGroups(new THREE.BoxGeometry(w, h, d));
    const c = state.cellOf.get(p.id) || [0, 0]; const arr = new Float32Array(geo.attributes.position.count * 2);
    for (let i = 0; i < arr.length; i += 2) { arr[i] = c[0]; arr[i + 1] = c[1]; }
    geo.setAttribute('aCell', new THREE.BufferAttribute(arr, 2));
    return geo;
  }
  function productMesh(w, h, d, p) { const m = new THREE.Mesh(productBoxGeo(w, h, d, p), [cardboardMat(), atlas.mat]); m.castShadow = true; return m; }

  // ---------- Build ----------
  let boxMesh = null;
  function build(products) {
    clearGroup(staticG);
    Object.assign(state, { products, inst: [], sectorInfo: {}, belts: [], anim: [], pickables: [], glow: [], nightLights: [], robots: [] });
    state.slots.clear();
    state.bySector = Object.fromEntries(SECTORS.map(s => [s.id, products.filter(p => p.sector === s.id).sort((a, b) => (a.brand || '').localeCompare(b.brand || '', 'pt') || a.name.localeCompare(b.name, 'pt'))]));
    buildAtlas(SECTORS.flatMap(s => state.bySector[s.id]));

    const bays = BAYS, L = bays * BAY_L; state.L = L;

    // ---- rack rows, slots and boxes (each product appears in a few boxes) ----
    let z = 0; const rows = []; let aisleNo = 0;
    for (const s of SECTORS) {
      const list = state.bySector[s.id];
      const info = { sector: s, z0: z, aisles: [], rows: [], aisleNo: [] };
      for (let k = 0; k < PAIRS; k++) {
        const zA = z + RACK_D / 2, aZ = z + RACK_D + AISLE / 2, zB = z + RACK_D + AISLE + RACK_D / 2;
        info.aisles.push(aZ); info.aisleNo.push(++aisleNo);
        info.rows.push({ z: zA, f: 1, aisleZ: aZ, aisle: aisleNo }, { z: zB, f: -1, aisleZ: aZ, aisle: aisleNo });
        z += 2 * RACK_D + AISLE + (k < PAIRS - 1 ? BACK_GAP : 0);
      }
      info.z1 = z; info.cz = (info.z0 + info.z1) / 2;
      const r = rng(1000 + s.id.charCodeAt(0) * 7 + list.length);
      const slots = [];
      info.rows.forEach((row, ri) => {
        for (let b = 0; b < bays; b++) {
          const bay = [];
          for (let l = 0; l < LEVELS; l++) for (let j = 0; j < PER_LEVEL; j++) bay.push({ l, j });
          for (let i = bay.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [bay[i], bay[k]] = [bay[k], bay[i]]; }
          bay.forEach(q => slots.push({ ...q, b, row, ri }));
        }
      });
      const C = slots.length, n = list.length;
      const nb = n ? Math.min(C, Math.max(n, Math.round(C * FILL))) : 0;
      const bayBrands = new Map(), rowCount = new Array(info.rows.length).fill(0);
      for (let i = 0; i < nb; i++) {
        const p = list[Math.floor(i * n / nb)];
        const sl = slots[Math.min(C - 1, Math.floor((i + .5) * C / nb))];
        const x = sl.b * BAY_L + BAY_L / 2 + (sl.j - 1) * .86;
        const pos = new THREE.Vector3(x, .17 + sl.l * LEVEL_H + .34, sl.row.z);
        const it = { product: p, pos, level: sl.l, sector: s.id, aisleZ: sl.row.aisleZ, f: sl.row.f, x, idx: state.inst.length, code: '' };
        state.inst.push(it); rowCount[sl.ri]++;
        const cur = state.slots.get(p.id); if (!cur || it.level < cur.level) state.slots.set(p.id, it);
        const key = sl.ri + '|' + sl.b;
        if (!bayBrands.has(key)) bayBrands.set(key, new Set());
        bayBrands.get(key).add(p.brand);
        it.code = `${PREFIX[s.id]}-${sl.ri + 1}-${String(sl.b + 1).padStart(2, '0')}`;
      }
      info.boxes = nb;
      info.rows.forEach((row, ri) => rows.push({ ...row, ri, sector: s, bays, boxes: rowCount[ri], brands: b => [...(bayBrands.get(ri + '|' + b) || [])], code: b => `${PREFIX[s.id]}-${ri + 1}-${String(b + 1).padStart(2, '0')}` }));
      state.sectorInfo[s.id] = info;
      z += SECTOR_GAP;
    }
    const zR = z - SECTOR_GAP;
    const ZT = -5, ZLANE = zR + 2.4, ZC = zR + 5.4, ZW = ZC + 15.5;
    const XW0 = -12.5, XW1 = L + 9.5, XL = -.75, XCORR = L + 2, XRC = L + 5.4;
    const PX0 = XW0 - 36, PX1 = XW1 + 42, PZ0 = ZT - 18, PZ1 = ZW + 30, HZ = PZ1 + 16;
    const WH = 8.4;
    Object.assign(state, { ZT, ZLANE, ZC, ZW, XW0, XW1, XL, XCORR, XRC, zR, PX0, PX1, PZ0, PZ1, HZ, WH });
    state.bounds = { x0: XW0 - 20, x1: XW1 + 6, z0: ZT - 6, z1: ZW + 14 };
    Object.assign(state.bounds, { cx: (state.bounds.x0 + state.bounds.x1) / 2, cz: (state.bounds.z0 + state.bounds.z1) / 2, w: state.bounds.x1 - state.bounds.x0, d: state.bounds.z1 - state.bounds.z0 });
    state.clamp = { x0: XW0 - 60, x1: XW1 + 60, z0: ZT - 40, z1: HZ + 20 };
    state.content = { x0: XW0 - 14, x1: XW1 + 2, z0: ZT, z1: ZW + 8 };
    const aisleList = SECTORS.flatMap(s => state.sectorInfo[s.id].aisles.map((a, k) => ({ z: a, s, no: state.sectorInfo[s.id].aisleNo[k] })));
    state.aisleList = aisleList;
    const sectorAt = zz => SECTORS.find(s => zz >= state.sectorInfo[s.id].z0 - .8 && zz <= state.sectorInfo[s.id].z1 + .8);

    // ---- outdoor ground ----
    const grassM = state.grassM = new THREE.MeshStandardMaterial({ color: 0x0f1a12, roughness: 1 });
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), grassM);
    grass.rotation.x = -Math.PI / 2; grass.position.y = -.06; grass.receiveShadow = true; staticG.add(grass);
    const asphaltM = state.asphaltM = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: .95 });
    const ground = (x0, z0, x1, z1, m = asphaltM, y = -.035) => { const g = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), m); g.rotation.x = -Math.PI / 2; g.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); g.receiveShadow = true; staticG.add(g); return g; };
    const W = XW1 - XW0, D = ZW - ZT;
    const gateX = XW1 + 3.5;
    state.gateX = gateX;
    tag(ground(PX0 + 4, ZT - 9, PX1 - 4, ZW + 17), { title: 'Pátio de manobras', type: 'Área externa', desc: 'Pátio asfaltado para caminhões entrarem nas docas de expedição e recebimento.', view: () => focusPoint(new THREE.Vector3(XW0 - 14, 0, (ZT + ZW) / 2), .5) });
    tag(ground(gateX - 4, ZW + 17, gateX + 4, HZ - 8.6), { title: 'Acesso principal', type: 'Via de acesso', desc: 'Estrada que liga a portaria do centro de distribuição à rodovia.', view: () => focusPoint(new THREE.Vector3(gateX, 0, PZ1), .6) });

    // ---- warehouse floor ----
    const grid = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#5a6270'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1;
      for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * w / 8 + .5, 0); g.lineTo(i * w / 8 + .5, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 8 + .5); g.lineTo(w, i * h / 8 + .5); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    }, { repeat: [W / 8, D / 8] });
    const floorM = state.floorM = new THREE.MeshStandardMaterial({ map: grid, color: 0x4b5058, roughness: .8, metalness: .05 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorM);
    floor.rotation.x = -Math.PI / 2; floor.position.set((XW0 + XW1) / 2, 0, (ZT + ZW) / 2); floor.receiveShadow = true; staticG.add(floor);

    // painted lines
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xeab308, transparent: true, opacity: .85 });
    const wLine = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: .5 });
    const paint = (x0, z0, x1, z1, m = lineMat, t = .1, y = .012) => {
      const len = Math.hypot(x1 - x0, z1 - z0); const p = new THREE.Mesh(new THREE.PlaneGeometry(len, t), m);
      p.rotation.x = -Math.PI / 2; p.rotation.z = -Math.atan2(z1 - z0, x1 - x0); p.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); staticG.add(p);
    };
    const rect = (x0, z0, x1, z1, m, t) => { paint(x0, z0, x1, z0, m, t); paint(x1, z0, x1, z1, m, t); paint(x1, z1, x0, z1, m, t); paint(x0, z1, x0, z0, m, t); };
    rect(-1.3, -.6, L + .6, zR + .6);
    paint(XW0 + 4, ZLANE - 1.1, XCORR + 1.1, ZLANE - 1.1); paint(XW0 + 4, ZLANE + 1.1, XRC - 1.1, ZLANE + 1.1);
    paint(XCORR + 1.1, ZT + 1, XCORR + 1.1, ZLANE - 1.1);
    rect(XW0 + .5, ZT + .5, XW1 - .5, ZW - .5, lineMat, .14);
    for (let x = 14; x < L - 12.5; x += 1.2) paint(x, ZC + 1.7, x + .6, ZC + 1.7, wLine, .08);
    for (let i = 0; i < 6; i++) paint(XL - .4, ZLANE - 1 + i * .4, XL + .9, ZLANE - 1 + i * .4, wLine, .2);

    // ---- walls: semi-transparent so they never block the view ----
    const wallM = state.wallM = new THREE.MeshStandardMaterial({ color: 0x8fa3bf, roughness: .35, metalness: .1, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide });
    const capM = mat('wallcap', { color: 0x64748b, roughness: .6, metalness: .3 });
    const wallInfo = { title: 'Paredes do galpão', type: 'Estrutura', desc: 'Painéis translúcidos com pilares metálicos. Ficam semitransparentes para você ver tudo lá dentro.' };
    const wall = (x0, z0, x1, z1, h, y0 = 0) => {
      const len = Math.hypot(x1 - x0, z1 - z0); if (len < .05) return;
      const ry = -Math.atan2(z1 - z0, x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const w = new THREE.Mesh(new THREE.PlaneGeometry(len, h), wallM); w.position.set(cx, y0 + h / 2, cz); w.rotation.y = ry; w.renderOrder = 2; staticG.add(w);
      tag(w, wallInfo).userData.seeThrough = true;
      bBox(capM, cx, y0 + h, cz, len, .1, .22, ry, wallInfo);
      if (y0 === 0) bBox(capM, cx, .2, cz, len, .4, .24, ry, wallInfo);
    };
    wall(XW0, ZT, XW1, ZT, WH);
    wall(XW1, ZT, XW1, ZW, WH);
    let zc = ZT;
    for (const a of aisleList) { wall(XW0, zc, XW0, a.z - 1.6, WH); wall(XW0, a.z - 1.6, XW0, a.z + 1.6, WH - 3.6, 3.6); zc = a.z + 1.6; }
    wall(XW0, zc, XW0, ZW, WH);
    const infeedX = [1.6, 5.4, 9.2]; state.infeedX = infeedX;
    let xc = XW0; for (const x of infeedX) { wall(xc, ZW, x - 1.6, ZW, WH); wall(x - 1.6, ZW, x + 1.6, ZW, WH - 3.8, 3.8); xc = x + 1.6; } wall(xc, ZW, XW1, ZW, WH);
    // columns along the walls + roof trusses
    const pilM = mat('pillar', { color: 0x475569, roughness: .5, metalness: .45 });
    const strInfo = { title: 'Estrutura metálica', type: 'Estrutura', desc: `Pilares e treliças de aço do galpão. Pé-direito de ${WH.toFixed(1).replace('.', ',')} m.` };
    for (let x = XW0; x <= XW1 + .01; x += W / Math.round(W / 8)) { bBox(pilM, x, WH / 2, ZT, .4, WH, .4, 0, strInfo); bBox(pilM, x, WH / 2, ZW, .4, WH, .4, 0, strInfo); }
    for (let zz = ZT; zz <= ZW + .01; zz += D / Math.round(D / 8)) { bBox(pilM, XW0, WH / 2, zz, .4, WH, .4, 0, strInfo); bBox(pilM, XW1, WH / 2, zz, .4, WH, .4, 0, strInfo); }
    const extInfo = { title: 'Extintor de incêndio', type: 'Segurança', desc: 'Extintor sinalizado, revisado e a no máximo 15 m de qualquer ponto do galpão.' };
    for (let x = XW0 + 10; x < XW1 - 4; x += 16) { const e = makeExtinguisher(); e.position.set(x, 0, ZT + .3); staticG.add(tag(e, extInfo)); }
    for (let zz = ZT + 10; zz < ZW - 3; zz += 14) { const e = makeExtinguisher(); e.rotation.y = -Math.PI / 2; e.position.set(XW1 - .3, 0, zz); staticG.add(tag(e, extInfo)); }

    // ---- name sign on top of the back wall ----
    section({ title: 'Placa Buy Club', type: 'Identificação', desc: 'Letreiro iluminado do Centro de Distribuição Buy Club, visível da rodovia.', view: () => flyTo(new THREE.Vector3(L / 2, WH + 2, ZT), new THREE.Vector3(L / 2 - 6, WH + 6, ZT + 30)) }, () => {
      const tex = canvasTex(2048, 320, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0f172a'); gr.addColorStop(1, '#020617'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        SECTORS.forEach((s, i) => { g.fillStyle = s.color; g.fillRect(0, i * h / 4, 26, h / 4); g.fillRect(w - 26, i * h / 4, 26, h / 4); });
        g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.font = '900 170px Arial'; g.textAlign = 'left'; g.fillText('Buy Club', 90, h / 2 + 6);
        const tw2 = g.measureText('Buy Club').width;
        g.fillStyle = 'rgba(148,163,184,.55)'; g.fillRect(130 + tw2, 60, 6, h - 120);
        g.fillStyle = '#93c5fd'; g.font = '800 84px Arial'; g.fillText('CENTRO DE DISTRIBUIÇÃO', 180 + tw2, h / 2 - 34);
        g.fillStyle = '#cbd5e1'; g.font = '600 46px Arial'; g.fillText('Peptídeos  ·  Coreanos  ·  Cosméticos  ·  Perfumes', 184 + tw2, h / 2 + 62);
      });
      const sm = glow(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, roughness: .4 }), .25, 1.05);
      const sw = 34, sh = sw * 320 / 2048;
      const sign = mesh(new THREE.BoxGeometry(sw, sh, .25), [darkMetal(), darkMetal(), darkMetal(), darkMetal(), sm, darkMetal()], L / 2, WH + 1.2 + sh / 2, ZT, false); staticG.add(sign);
      const edge = glow(mat('signedge', { color: 0x60a5fa, emissive: 0x3b82f6 }), .4, 2.2);
      staticG.add(mesh(new THREE.BoxGeometry(sw + .3, .1, .3), edge, L / 2, WH + 1.15, ZT, false));
      staticG.add(mesh(new THREE.BoxGeometry(sw + .3, .1, .3), edge, L / 2, WH + 1.25 + sh, ZT, false));
      for (const dx of [-sw * .35, 0, sw * .35]) staticG.add(mesh(new THREE.BoxGeometry(.2, 1.3, .2), darkMetal(), L / 2 + dx, WH + .6, ZT, false));
    });

    // ---- floor labels ----
    const label = (text, x, zz, w, h, color = '#e2e8f0', rotZ = 0, size = 190) => {
      const t = textPlane(text, { w, h, color, size, spacing: 22, alpha: .92 }); t.position.set(x, .03, zz); t.rotation.z = rotZ; staticG.add(t); return t;
    };
    label('EXPEDIÇÃO', XW0 + 2.0, (ZT + zR) / 2, 22, 2.6, '#e2e8f0', Math.PI / 2);
    label('REPOSIÇÃO', XRC + 1.9, (ZT + ZC) / 2, 18, 2.2, '#e2e8f0', -Math.PI / 2);
    label('ESTOQUE', (14 + L - 13) / 2, ZC + 3.4, 14, 2.4);
    label('RECEBIMENTO', 5.4, ZW - 2.4, 14, 2.0);

    // ---- sectors: aisles, portal signs, hanging separation signs ----
    const brandRange = (s, aZ) => { const br = [...new Set(state.inst.filter(i => i.sector === s.id && Math.abs(i.aisleZ - aZ) < .1).map(i => i.product.brand))]; return br; };
    for (const a of aisleList) {
      const s = a.s, aZ = a.z, brands = brandRange(s, aZ);
      const aisleInfo = { title: `Corredor ${String(a.no).padStart(2, '0')} · ${s.name}`, type: 'Corredor de separação', desc: brands.length ? `Marcas: ${brands.slice(0, 8).join(', ')}${brands.length > 8 ? ` e mais ${brands.length - 8}` : ''}.` : 'Corredor livre.', status: () => `${state.inst.filter(i => Math.abs(i.aisleZ - aZ) < .1).length} caixas nas prateleiras`, view: pt => aisleView(aZ, pt ? pt.x - 3 : 1) };
      a.info = aisleInfo;
      const tint = new THREE.Mesh(new THREE.PlaneGeometry(L, AISLE - .5), new THREE.MeshBasicMaterial({ color: s.color, transparent: true, opacity: .16, depthWrite: false }));
      tint.rotation.x = -Math.PI / 2; tint.position.set(L / 2, .014, aZ); staticG.add(tag(tint, aisleInfo));
      const sm = new THREE.MeshBasicMaterial({ color: s.color });
      paint(0, aZ - AISLE / 2 + .25, L, aZ - AISLE / 2 + .25, sm, .07); paint(0, aZ + AISLE / 2 - .25, L, aZ + AISLE / 2 - .25, sm, .07);
      for (const x of [L * .22, L * .72]) label(s.name.toUpperCase(), x, aZ, 9, 1.2, s.color, 0, 150);
      // portal signs at both ends of the aisle
      const pTex = canvasTex(640, 240, (g, w, h) => {
        g.fillStyle = '#0b1220'; roundRect(g, 0, 0, w, h, 22); g.fill();
        g.fillStyle = s.color; roundRect(g, 0, 0, w, 96, 22); g.fill(); g.fillRect(0, 60, w, 36);
        g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = '900 62px Arial'; g.fillText(`CORREDOR ${String(a.no).padStart(2, '0')}`, 30, 50);
        g.textAlign = 'right'; g.font = '800 40px Arial'; g.fillText(PREFIX[s.id], w - 30, 50);
        g.textAlign = 'left'; g.fillStyle = '#f8fafc'; g.font = '800 46px Arial'; g.fillText(s.name.toUpperCase(), 30, 140);
        g.fillStyle = '#94a3b8'; let fs = 30; const t = brands.length ? `${brands[0]} → ${brands[brands.length - 1]}` : '—'; g.font = `700 ${fs}px Arial`;
        while (g.measureText(t).width > w - 60 && fs > 16) { fs -= 2; g.font = `700 ${fs}px Arial`; } g.fillText(t, 30, 198);
      });
      const pm = glow(new THREE.MeshStandardMaterial({ map: pTex, emissiveMap: pTex, emissive: 0xffffff, side: THREE.DoubleSide }), .15, .9);
      for (const [x, ry] of [[-.3, -Math.PI / 2], [L + .3, Math.PI / 2]]) {
        const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .975), pm); sg.position.set(x, RACK_H + .7, aZ); sg.rotation.y = ry; staticG.add(tag(sg, aisleInfo));
        for (const dz of [-.95, .95]) bBox(darkMetal(), x, (RACK_H + 1.2 + WH) / 2, aZ + dz, .02, WH - RACK_H - 1.2, .02, 0, aisleInfo, { shadow: false });
        for (const dz of [-AISLE / 2 + .15, AISLE / 2 - .15]) { const b = makeBollard(); b.position.set(x < 0 ? -.55 : L + .55, 0, aZ + dz); staticG.add(tag(b, { title: 'Balizador', type: 'Segurança', desc: 'Protege a entrada do corredor contra batidas da empilhadeira.' })); }
      }
      // hanging separation signs every few bays
      for (const b of [2, 8, 14, 19]) {
        const rowA = rows.find(r => Math.abs(r.aisleZ - aZ) < .01 && r.f > 0), rowB = rows.find(r => Math.abs(r.aisleZ - aZ) < .01 && r.f < 0);
        const br = [...new Set([...(rowA ? rowA.brands(b) : []), ...(rowB ? rowB.brands(b) : []), ...(rowA ? rowA.brands(b + 1) : [])])];
        const hTex = canvasTex(512, 230, (g, w, h) => {
          g.fillStyle = '#f8fafc'; roundRect(g, 0, 0, w, h, 18); g.fill();
          g.fillStyle = s.color; roundRect(g, 0, 0, 150, h, 18); g.fill(); g.fillRect(120, 0, 30, h);
          g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 40px Arial'; g.fillText(PREFIX[s.id], 75, 70);
          g.font = '900 64px Arial'; g.fillText(String(b + 1).padStart(2, '0'), 75, 145);
          g.textAlign = 'left'; g.fillStyle = s.color; g.font = '900 30px Arial'; g.fillText('SEPARAÇÃO', 172, 44);
          g.fillStyle = '#0f172a'; let y = 98;
          (br.length ? br.slice(0, 3) : ['Livre']).forEach(t => { let fs = 38; g.font = `800 ${fs}px Arial`; while (g.measureText(t).width > w - 190 && fs > 18) { fs -= 2; g.font = `800 ${fs}px Arial`; } g.fillText(t, 172, y); y += 48; });
          g.fillStyle = '#64748b'; g.font = '700 24px Arial'; g.fillText(`Vãos ${String(b + 1).padStart(2, '0')}–${String(b + 2).padStart(2, '0')} · Corredor ${String(a.no).padStart(2, '0')}`, 172, h - 22);
        });
        const hm = glow(new THREE.MeshStandardMaterial({ map: hTex, emissiveMap: hTex, emissive: 0xffffff, roughness: .5 }), .12, .75);
        const x = b * BAY_L + BAY_L;
        for (const [dx, ry] of [[-.02, -Math.PI / 2], [.02, Math.PI / 2]]) { const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.1, .94), hm); sg.position.set(x + dx, RACK_H + 1.0, aZ); sg.rotation.y = ry; staticG.add(tag(sg, { ...aisleInfo, title: `Separação ${PREFIX[s.id]} ${String(b + 1).padStart(2, '0')} · Corredor ${String(a.no).padStart(2, '0')}`, view: () => aisleView(aZ, x - 5) })); }
        for (const dz of [-.8, .8]) bBox(darkMetal(), x, (RACK_H + 1.47 + WH) / 2, aZ + dz, .015, WH - RACK_H - 1.47, .015, 0, null, { shadow: false });
      }
    }

    // ---- racks (instanced, clickable per row) ----
    const rowInfo = rows.map(r => ({ title: `Porta-palete ${PREFIX[r.sector.id]}-${r.ri + 1}`, type: `Prateleira · ${r.sector.name}`, desc: `${r.bays} vãos × ${LEVELS} níveis, ${r.bays * SLOTS_PER_BAY} posições. Atende o corredor ${String(r.aisle).padStart(2, '0')}.`, status: () => `${r.boxes} caixas guardadas · ocupação ${Math.round(r.boxes / (r.bays * SLOTS_PER_BAY) * 100)}%`, view: pt => aisleView(r.aisleZ, pt ? pt.x - 3 : 1) }));
    const rackM = mat('rackup', { color: 0x2f5fe0, roughness: .45, metalness: .35, emissive: 0x0b1e5b, emissiveIntensity: .25 });
    const beamMt = mat('rackbeam', { color: 0xf97316, roughness: .45, metalness: .3 });
    const deckMt = mat('rackdeck', { color: 0x8796b0, roughness: .6, metalness: .3, transparent: true, opacity: .5 });
    const braceMt = mat('rackbrace', { color: 0x5b7fe6, roughness: .5, metalness: .3 });
    const braceLen = Math.hypot(RACK_D, LEVEL_H);
    const netTex = canvasTex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(226,232,240,.9)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2); }, { repeat: [L / .25, RACK_H / .25] });
    const netM = new THREE.MeshStandardMaterial({ map: netTex, transparent: true, opacity: .4, depthWrite: false, side: THREE.DoubleSide, alphaTest: .05 });
    rows.forEach((r, ri) => {
      const info = rowInfo[ri];
      for (let b = 0; b <= bays; b++) for (const dz of [-RACK_D / 2, RACK_D / 2]) bBox(rackM, b * BAY_L, RACK_H / 2, r.z + dz, .09, RACK_H, .09, 0, info);
      for (let b = 0; b <= bays; b++) for (let l = 0; l < LEVELS; l++) bBox(braceMt, b * BAY_L, .2 + l * LEVEL_H + LEVEL_H / 2, r.z, .03, .03, braceLen, 0, info, { rx: (l % 2 ? 1 : -1) * Math.atan2(LEVEL_H, RACK_D), shadow: false });
      for (let b = 0; b < bays; b++) for (let l = 0; l < LEVELS; l++) {
        const y = .17 + l * LEVEL_H;
        for (const dz of [-RACK_D / 2, RACK_D / 2]) bBox(beamMt, b * BAY_L + BAY_L / 2, y, r.z + dz, BAY_L, .12, .06, 0, info);
        bBox(deckMt, b * BAY_L + BAY_L / 2, y + .06, r.z, BAY_L - .08, .02, RACK_D, 0, info, { shadow: false });
      }
      // safety: upright protectors on the aisle side, end barriers, anti-fall net on the back
      const fz = r.z + r.f * (RACK_D / 2);
      for (let b = 0; b <= bays; b++) bBox(yellow(), b * BAY_L, .22, fz + r.f * .02, .16, .44, .16, 0, { title: 'Protetor de coluna', type: 'Segurança', desc: 'Protege as colunas da prateleira contra batidas de empilhadeira e paleteira.' });
      const barInfo = { title: 'Barreira de fim de corredor', type: 'Segurança', desc: 'Guarda-corpo amarelo em volta da gôndola, evita batidas e quedas de caixas.' };
      for (const x of [-.42, L + .42]) {
        for (const y of [.3, .7]) bBox(yellow(), x, y, r.z, .1, .12, RACK_D + .3, 0, barInfo);
        for (const dz of [-RACK_D / 2 - .1, RACK_D / 2 + .1]) bCyl(yellow(), x, .45, r.z + dz, .05, .9, barInfo);
        bBox(rubber(), x, .5, r.z, .11, .06, RACK_D + .31, 0, barInfo, { shadow: false });
      }
      const net = new THREE.Mesh(new THREE.PlaneGeometry(L, RACK_H - .3), netM); net.position.set(L / 2, (RACK_H - .3) / 2 + .3, r.z - r.f * (RACK_D / 2 + .04)); net.renderOrder = 1;
      tag(net, { title: 'Tela anti-queda', type: 'Segurança', desc: 'Tela de proteção no fundo da prateleira: nenhuma caixa cai no corredor vizinho.' }).userData.seeThrough = true; staticG.add(net);
    });
    // walkway guard rail between racks and the main lane
    const railInfo = { title: 'Guarda-corpo de pedestres', type: 'Segurança', desc: 'Separa a passarela de pedestres da rua das empilhadeiras.' };
    const railZ = zR + 1.0;
    for (let x = 0; x <= L + .01; x += 2.7) bCyl(yellow(), x, .55, railZ, .045, 1.1, railInfo);
    for (const y of [.55, 1.05]) bBox(yellow(), L / 2, y, railZ, L, .07, .07, 0, railInfo);

    // bay labels on the top beam (one atlas texture for all of them)
    const labels = [];
    rows.forEach((r, ri) => { for (let b = 0; b < bays; b++) labels.push({ r, ri, b }); });
    const LC = 10, LW = 384, LH = 64, LR = Math.ceil(labels.length / LC);
    const lTex = canvasTex(LC * LW, LR * LH, (g) => {
      labels.forEach((q, i) => {
        const x0 = (i % LC) * LW, y0 = Math.floor(i / LC) * LH, br = q.r.brands(q.b);
        g.fillStyle = '#f8fafc'; g.fillRect(x0, y0, LW, LH);
        g.fillStyle = q.r.sector.color; g.fillRect(x0, y0, 118, LH);
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 22px Arial'; g.fillText(q.r.code(q.b), x0 + 59, y0 + LH / 2 + 1);
        g.textAlign = 'left'; g.fillStyle = '#0f172a'; const t = br.length ? br.join(' · ').toUpperCase() : 'LIVRE';
        let fs = 22; g.font = `800 ${fs}px Arial`; while (g.measureText(t).width > LW - 200 && fs > 11) { fs--; g.font = `800 ${fs}px Arial`; }
        g.fillText(t, x0 + 128, y0 + 24);
        g.fillStyle = '#64748b'; g.font = '700 13px Arial'; g.fillText(`NÍVEIS 1–${LEVELS} · CORREDOR ${String(q.r.aisle).padStart(2, '0')}`, x0 + 128, y0 + 48);
        g.fillStyle = '#0f172a'; let bx = x0 + LW - 64; for (let k = 0; k < 22; k++) { const bw = ((k * 7 + q.b * 3 + q.ri) % 3) + 1; g.fillRect(bx, y0 + 12, bw, LH - 24); bx += bw + 1.4; }
      });
    });
    lTex.anisotropy = 8;
    const lMat = atlasMaterial(new THREE.MeshBasicMaterial({ map: lTex }), LC, LR);
    const lGeo = new THREE.PlaneGeometry(BAY_L - .16, (BAY_L - .16) * LH / LW);
    const lCells = new Float32Array(labels.length * 2);
    const lMesh = new THREE.InstancedMesh(lGeo, lMat, labels.length);
    labels.forEach((q, i) => {
      lCells[i * 2] = i % LC; lCells[i * 2 + 1] = Math.floor(i / LC);
      lMesh.setMatrixAt(i, composeM(q.b * BAY_L + BAY_L / 2, RACK_H - .25, q.r.z + q.r.f * (RACK_D / 2 + .06), 1, 1, 1, q.r.f < 0 ? Math.PI : 0));
    });
    lGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(lCells, 2));
    lMesh.userData.instInfo = i => { const q = labels[i]; const br = q.r.brands(q.b); return { title: `Etiqueta ${q.r.code(q.b)}`, type: 'Endereço de separação', desc: br.length ? `Marcas neste vão: ${br.join(', ')}.` : 'Vão livre para novos produtos.', view: () => aisleView(q.r.aisleZ, q.b * BAY_L - 3) }; };
    staticG.add(lMesh); state.pickables.push(lMesh);

    // product boxes: one instanced mesh, photo from the atlas on the faces looking at the aisles
    const boxGeo = twoGroups(new THREE.BoxGeometry(.72, .6, .78));
    const N = Math.max(1, state.inst.length), cells = new Float32Array(N * 2);
    boxMesh = new THREE.InstancedMesh(boxGeo, [cardboardMat(), atlas.mat], N);
    const white = new THREE.Color(1, 1, 1);
    state.inst.forEach((it, i) => {
      const c = state.cellOf.get(it.product.id) || [0, 0]; cells[i * 2] = c[0]; cells[i * 2 + 1] = c[1];
      boxMesh.setMatrixAt(i, composeM(it.pos.x, it.pos.y, it.pos.z, 1, 1, 1)); boxMesh.setColorAt(i, white);
    });
    if (!state.inst.length) boxMesh.count = 0;
    boxGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
    boxMesh.castShadow = true; boxMesh.receiveShadow = true; staticG.add(boxMesh); state.boxMesh = boxMesh;

    // ---- conveyors ----
    for (const a of aisleList) a.belt = conveyor(-1.25, a.z, XW0 + 3.6, a.z, { info: { title: `Esteira de expedição · corredor ${String(a.no).padStart(2, '0')}`, type: 'Esteira de rolos', desc: `Leva os pedidos separados de ${a.s.name} até a doca ${String(a.no).padStart(2, '0')}, onde o braço robótico carrega o caminhão.`, status: () => `${a.sent || 0} caixas expedidas por esta esteira` } });
    const mainInfo = { title: 'Esteira principal', type: 'Esteira de rolos', desc: 'Junta o recebimento e a reposição e leva tudo até o robô paletizador.', status: () => `${state.received} caixas recebidas hoje` };
    conveyor(-2.2, ZC, XRC, ZC, { info: mainInfo });
    conveyor(XRC, ZT + 1.2, XRC, ZC - .55, { along: 'z', info: { title: 'Esteira de reposição', type: 'Esteira de rolos', desc: 'Traz as caixas da área de reposição para a esteira principal.', status: () => `${state.received} caixas no fluxo` } });
    for (const x of infeedX) conveyor(x, ZW - .6, x, ZC + .55, { along: 'z', info: { title: 'Esteira de recebimento', type: 'Esteira de rolos', desc: 'Recebe as caixas descarregadas dos caminhões pelo braço robótico.', status: () => `${state.received} caixas recebidas hoje` } });
    state.paths = {
      ship: a => [new THREE.Vector3(-1.4, 0, a), new THREE.Vector3(XW0 + 3.75, 0, a)],
      infeed: x => [new THREE.Vector3(x, 0, ZW - 1.5), new THREE.Vector3(x, 0, ZC), new THREE.Vector3(-2.3, 0, ZC)],
      repl: () => [new THREE.Vector3(XRC, 0, ZT + 1.6), new THREE.Vector3(XRC, 0, ZC), new THREE.Vector3(-2.3, 0, ZC)],
    };

    // ---- robots: nothing stands still ----
    const robotInfo = (title, desc, key) => ({ title, type: 'Braço robótico', desc, status: () => `${state.robotCount?.[key] || 0} caixas movimentadas` });
    state.robotCount = {};
    const fenceCell = (cx, cz, r, info) => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - .12, r, 40), new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: .75 }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(cx, .016, cz); staticG.add(tag(ring, info));
    };
    // loading robots at every shipping line: conveyor end -> truck
    aisleList.forEach(a => {
      const info = robotInfo(`Robô de carga · doca ${String(a.no).padStart(2, '0')}`, 'Pega cada caixa no fim da esteira e carrega o caminhão da doca.', 'd' + a.no);
      const rb = makeRobotArm(); rb.position.set(XW0 + 2.4, 0, a.z + 1.45); staticG.add(tag(rb, info)); fenceCell(XW0 + 2.4, a.z + 1.45, 1.05, info);
      robotTask(rb, new THREE.Vector3(XW0 + 3.75, BELT_Y + .21, a.z), new THREE.Vector3(XW0 + .6, 1.3, a.z), { period: 3.4, offset: a.no * .37, key: 'd' + a.no, onPlace: () => { a.sent = (a.sent || 0) + 1; } });
    });
    // unloading robots at receiving: truck -> infeed conveyor (they create the incoming boxes)
    infeedX.forEach((x, i) => {
      const info = robotInfo(`Robô de descarga ${i + 1}`, 'Descarrega o caminhão do recebimento e coloca as caixas na esteira.', 'r' + i);
      const rb = makeRobotArm(); rb.position.set(x + 1.25, 0, ZW - .95); staticG.add(tag(rb, info)); fenceCell(x + 1.25, ZW - .95, 1.0, info);
      robotTask(rb, new THREE.Vector3(x + .1, 1.2, ZW + .35), new THREE.Vector3(x, BELT_Y + .2, ZW - 1.5), { period: 3.6 + i * .3, offset: i * 1.1, key: 'r' + i, onPlace: () => { flowBox(state.paths.infeed(x), null); state.received++; } });
    });
    // replenishment robot: pallet -> replenishment conveyor
    {
      const info = robotInfo('Robô de reposição', 'Despaletiza as caixas de reposição e coloca na esteira.', 'rep');
      const rb = makeRobotArm(); rb.position.set(XRC + 1.45, 0, ZT + 2.6); staticG.add(tag(rb, info)); fenceCell(XRC + 1.45, ZT + 2.6, 1.0, info);
      const ps = makePalletStack(2); ps.position.set(XRC + 2.75, 0, ZT + 1.3); staticG.add(tag(ps, info));
      robotTask(rb, new THREE.Vector3(XRC + 2.75, 1.0, ZT + 1.3), new THREE.Vector3(XRC, BELT_Y + .2, ZT + 1.6), { period: 4.2, offset: .4, key: 'rep', onPlace: () => flowBox(state.paths.repl(), null) });
    }
    // palletizer: main conveyor end -> pallet for the forklift
    {
      const info = robotInfo('Robô paletizador', 'Monta os paletes com as caixas que chegam pela esteira principal. A empilhadeira leva para repor os corredores.', 'pal');
      const rb = makeRobotArm(); rb.position.set(-3.75, 0, ZC - 1.05); staticG.add(tag(rb, info)); fenceCell(-3.75, ZC - 1.05, 1.15, info);
      const ps = makePalletStack(2); ps.position.set(-5.15, 0, ZC - 1.05); staticG.add(tag(ps, info));
      robotTask(rb, new THREE.Vector3(-2.4, BELT_Y + .2, ZC), new THREE.Vector3(-5.15, 1.15, ZC - 1.05), { period: 3.0, offset: .2, key: 'pal' });
      for (let i = 0; i < 3; i++) { const p = makePallet(); p.position.set(-8.5, i * .13, ZC - .9); staticG.add(tag(p, { title: 'Paletes vazios', type: 'Equipamento', desc: 'Paletes prontos para o robô paletizador.' })); }
    }
    state.pickup = new THREE.Vector3(-4.1, 0, ZLANE);
    const staged = makePalletStack(2); staged.position.set(-5.7, 0, ZLANE); staticG.add(tag(staged, { title: 'Palete pronto', type: 'Reposição', desc: 'Palete montado pelo robô, aguardando a empilhadeira.' })); state.staged = staged;
    // stretch wrapper with moving film roll
    section({ title: 'Envolvedora de paletes', type: 'Equipamento', desc: 'Gira o palete e envolve com filme stretch antes da expedição.', status: () => 'Envolvendo palete agora' }, () => {
      const wrapper = new THREE.Group();
      wrapper.add(mesh(new THREE.CylinderGeometry(1.0, 1.0, .12, 28), darkMetal(), 0, .06, 0));
      wrapper.add(mesh(new THREE.BoxGeometry(.25, 2.4, .25), mat('wrapper', { color: 0x0ea5e9, roughness: .4 }), 1.2, 1.2, 0));
      const st = makePalletStack(3); st.position.y = .12; wrapper.add(st);
      const roll = mesh(new THREE.CylinderGeometry(.09, .09, .5, 12), mat('film', { color: 0xe2e8f0, roughness: .2 }), 1.02, .6, 0); wrapper.add(roll);
      wrapper.position.set(-8.3, 0, ZLANE); staticG.add(wrapper);
      state.anim.push(t => { st.rotation.y = t * .9; roll.position.y = .5 + (Math.sin(t * .5) + 1) * .55; });
    });
    for (const a of aisleList) { const p = makePalletStack(1); p.position.set(L + 1.0, 0, a.z + AISLE / 2 - .7); p.rotation.y = Math.PI / 2; staticG.add(tag(p, { title: 'Palete de reposição', type: 'Reposição', desc: `Reposição do corredor ${String(a.no).padStart(2, '0')}, deixada pela empilhadeira.` })); }

    // ---- shipping docks (left) ----
    state.trucks = [];
    aisleList.forEach((a, i) => {
      const dInfo = { title: `Doca ${String(a.no).padStart(2, '0')}`, type: 'Doca de expedição', desc: `Expedição do corredor ${String(a.no).padStart(2, '0')} (${a.s.name}).`, status: () => { const t = state.trucks[i]; return t.phase === 'docked' ? 'Caminhão encostado, carregando' : t.phase === 'leaving' ? 'Caminhão saindo para entrega' : t.phase === 'arriving' ? 'Caminhão chegando' : 'Aguardando próximo caminhão'; }, view: () => flyTo(new THREE.Vector3(XW0, 1, a.z), new THREE.Vector3(XW0 + 7, 5, a.z + 8)) };
      section(dInfo, () => {
        staticG.add(mesh(new THREE.BoxGeometry(1.6, .06, 2.4), metal(), XW0 + .9, .03, a.z, false));
        stripes(XW0 + 2.0, a.z - 1.4, 1.0, .9);
        const doorTex = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#0f172a'; g.fillRect(0, 0, w, h); g.fillStyle = '#facc15'; g.font = '800 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`DOCA ${String(a.no).padStart(2, '0')}`, w / 2, h / 2 + 2); });
        const dsign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, .45), glow(new THREE.MeshStandardMaterial({ map: doorTex, emissiveMap: doorTex, emissive: 0xffffff, side: THREE.DoubleSide }), .2, 1)); dsign.rotation.y = Math.PI / 2; dsign.position.set(XW0 + .2, 4.1, a.z); staticG.add(dsign);
        staticG.add(mesh(new THREE.BoxGeometry(.1, .4, 3.3), mat('door', { color: 0x64748b, roughness: .6 }), XW0, 3.45, a.z));
        const lightM = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.5 });
        staticG.add(mesh(new THREE.BoxGeometry(.12, .22, .22), lightM, XW0 + .15, 3.0, a.z + 1.85, false));
        for (let k = -1; k <= 1; k += 2) paint(XW0 - 16, a.z + k * 1.7, XW0 - .2, a.z + k * 1.7, wLine, .1, -.02);
        a.lightM = lightM;
      });
      const t = makeTruck(i % 2 ? 0x0f172a : 0x1e3a8a); const baseX = XW0 - .45 - 4.2;
      t.position.set(baseX, 0, a.z); staticG.add(tag(t, { ...dInfo, title: `Caminhão da doca ${String(a.no).padStart(2, '0')}`, type: 'Caminhão de entrega' }));
      state.trucks.push({ mesh: t, baseX, phase: 'docked', t: 6 + i * 7 + Math.random() * 8, dock: a });
    });
    // ---- receiving docks (front) ----
    infeedX.forEach((x, i) => {
      const info = { title: `Recebimento ${i + 1}`, type: 'Doca de recebimento', desc: 'Caminhão de fornecedor sendo descarregado pelo braço robótico.', status: () => `${state.received} caixas recebidas hoje`, view: () => flyTo(new THREE.Vector3(x, 1, ZW), new THREE.Vector3(x + 6, 5, ZW - 8)) };
      const t = makeTruck(0x334155); t.rotation.y = Math.PI / 2; t.position.set(x, 0, ZW + .45 + 4.2); staticG.add(tag(t, info));
      section(info, () => { stripes(x, ZW - 2.6, 1.0, 1.0); const s = makePalletStack(2); s.position.set(x + 1.6, 0, ZW - 4.2); staticG.add(s); });
    });

    // ---- rooms (bottom right) ----
    const RZ0 = ZW - 7.6, RZ1 = ZW - .2;
    const rooms = [{ name: 'VESTIÁRIO', w: 5 }, { name: 'SALA DE REUNIÃO', w: 8.6, meet: true }, { name: 'SALA DE CONTROLE', w: 6.4 }];
    let rxe = XW1 - .2; const roomRects = [];
    for (const r of rooms) { roomRects.unshift({ ...r, x0: rxe - r.w, x1: rxe, z0: RZ0, z1: RZ1 }); rxe -= r.w; }
    for (const r of roomRects) {
      const info = { title: r.name.charAt(0) + r.name.slice(1).toLowerCase(), type: 'Sala', desc: r.meet ? 'CW e IK em reunião: metas, clínicas parceiras e resultados na TV.' : r.name.includes('CONTROLE') ? 'Monitora as esteiras, robôs e docas em tempo real.' : 'Armários e bancos da equipe.', view: () => roomView(r) };
      if (r.meet) state.meetingRoom = r;
      section(info, () => buildRoom(r, RZ0, RZ1));
    }
    // AGV loop
    state.agvs = [];
    const ax0 = 13.5, ax1 = roomRects[0].x0 - 2.5, az0 = ZC + 2.6, az1 = ZW - 2.0;
    if (ax1 - ax0 > 4) {
      const curve = new THREE.CatmullRomCurve3([[ax0, az0], [ax1, az0], [ax1, az1], [ax0, az1]].flatMap(([x, zz], i, arr) => {
        const [nx, nz] = arr[(i + 1) % arr.length]; return [new THREE.Vector3(x, 0, zz), new THREE.Vector3(x + (nx - x) * .5, 0, zz + (nz - zz) * .5)];
      }), true, 'centripetal');
      const len = curve.getLength();
      const pts = curve.getSpacedPoints(160).map(p => [p.x, p.z]);
      const agvLine = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: .35 });
      for (let i = 0; i < pts.length - 1; i += 2) paint(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], agvLine, .06);
      for (let i = 0; i < 3; i++) { const m = makeAGV(); const agv = { mesh: m, u: i / 3, curve, len, n: 0 }; staticG.add(tag(m, { title: `AGV ${i + 1}`, type: 'Veículo autônomo', desc: 'Robô que leva caixas entre o recebimento e o estoque sozinho, seguindo a faixa azul.', status: () => `${agv.n} viagens hoje` })); state.agvs.push(agv); }
    }
    // misc props
    for (const [x, zz] of [[XW0 + 1.2, ZW - 1.2], [XW1 - 1.2, ZT + 1.2], [-1.6, ZT + 1.0]]) { const p = makePlant(); p.position.set(x, 0, zz); staticG.add(tag(p, { title: 'Planta', type: 'Decoração', desc: 'Um pouco de verde dentro do galpão.' })); }
    for (let i = 0; i < 4; i++) { const p = makePallet(); p.position.set(XW1 - 2.2, i * .13, ZT + 6.5); staticG.add(tag(p, { title: 'Paletes vazios', type: 'Equipamento', desc: 'Estoque de paletes vazios.' })); }

    // ---- LED light boxes ----
    const lbM = glow(mat('lightbox', { color: 0x94a3b8, emissive: 0xdbeafe }), .15, 1.1);
    const lbInfo = { title: 'Luminária LED', type: 'Iluminação', desc: 'Calha de LED de alto rendimento sobre corredores e esteiras.' };
    const lbGeo = lightBoxGeo();
    for (const a of aisleList) for (let x = 2.7; x < L; x += 5.4) batch(lbGeo, lbM, x, WH - .7, a.z, 1, 1, 1, 0, lbInfo, { shadow: false });
    for (let x = XW0 + 3; x < XW1 - 2; x += 6) { batch(lbGeo, lbM, x, WH - .7, ZLANE, 1, 1, 1, 0, lbInfo, { shadow: false }); batch(lbGeo, lbM, x, WH - .7, ZC, 1, 1, 1, 0, lbInfo, { shadow: false }); }
    for (let x = XW0 + 4; x < XW1 - 2; x += 8) for (let zz = ZC + 5; zz < ZW - 2; zz += 6) batch(lbGeo, lbM, x, WH - .7, zz, 1, 1, 1, 0, lbInfo, { shadow: false });
    for (let zz = ZT + 2; zz < zR; zz += 4) { batch(lbGeo, lbM, XW0 + 3, WH - .7, zz, 1, 1, 1, Math.PI / 2, lbInfo, { shadow: false }); batch(lbGeo, lbM, XRC, WH - .7, zz, 1, 1, 1, Math.PI / 2, lbInfo, { shadow: false }); }
    const nIn = isMobile ? 3 : 6;
    for (let i = 0; i < nIn; i++) {
      const pl = new THREE.PointLight(0xfff4e0, 0, 38, 1.4);
      pl.position.set(XW0 + (i + .5) * W / nIn, WH - 1.2, i % 2 ? ZC + 6 : zR * .5); staticG.add(pl); state.nightLights.push({ l: pl, i: 70 });
    }

    buildOutdoor({ paint, wLine });

    // axis bubbles around the building
    const bubble = (txt, x, zz) => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(.62, .7, 32), new THREE.MeshBasicMaterial({ color: 0x94a3b8 })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, -.02, zz); staticG.add(ring);
      const t = textPlane(txt, { w: 1.2, h: 1.2, size: 300, color: '#cbd5e1', spacing: 0 }); t.position.set(x, -.01, zz); staticG.add(t);
    };
    const nx = Math.floor(W / 8); for (let i = 0; i <= nx; i++) bubble(String(i + 1), XW0 + i * W / nx, ZT - 2.2);
    const nz = Math.floor(D / 8); for (let i = 0; i <= nz; i++) bubble(String.fromCharCode(65 + i), XW1 + 2.2, ZT + i * D / nz);

    flushBatches();

    // sun / shadows
    const s = sun.shadow.camera; const half = Math.max(W, D) / 2 + 14;
    s.left = -half; s.right = half; s.top = half; s.bottom = -half; s.near = 1; s.far = 300; s.updateProjectionMatrix();
    const cx = (XW0 + XW1) / 2, cz = (ZT + ZW) / 2;
    sun.target.position.set(cx, 0, cz); sun.position.set(cx - 40, 95, cz + 35);

    applyDayNight();
    fitCameras();
  }

  // ---------- conveyors ----------
  let rollerBase;
  function conveyor(x0, z0, x1, z1, { dir = -1, info } = {}) {
    const len = Math.hypot(x1 - x0, z1 - z0); const g = new THREE.Group();
    const ry = -Math.atan2(z1 - z0, x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    g.position.set(cx, 0, cz); g.rotation.y = ry;
    rollerBase = rollerBase || canvasTex(32, 64, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#4b5563'); gr.addColorStop(.45, '#cbd5e1'); gr.addColorStop(.8, '#6b7280'); gr.addColorStop(1, '#1f2937');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
    });
    const tex = rollerBase.clone(); tex.needsUpdate = true; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(len / .11, 1);
    const top = new THREE.Mesh(new THREE.BoxGeometry(len, .04, .82), new THREE.MeshStandardMaterial({ map: tex, roughness: .4, metalness: .5 }));
    top.position.y = BELT_Y - .02; top.receiveShadow = true; g.add(top);
    for (const dz of [-.46, .46]) {
      g.add(mesh(new THREE.BoxGeometry(len, .16, .07), metal(), 0, BELT_Y - .04, dz));
      g.add(mesh(new THREE.BoxGeometry(len, .035, .035), yellow(), 0, BELT_Y + .14, dz * 1.02, false));
    }
    const c = Math.cos(ry), s = Math.sin(ry), W = (lx, dz) => [cx + lx * c + dz * s, cz - lx * s + dz * c];
    const legs = Math.max(2, Math.round(len / 1.5));
    for (let i = 0; i <= legs; i++) {
      const lx = -len / 2 + .1 + i * (len - .2) / legs;
      for (const dz of [-.4, .4]) { const [wx, wz] = W(lx, dz); bBox(darkMetal(), wx, (BELT_Y - .12) / 2, wz, .06, BELT_Y - .12, .06, ry, info); const [yx, yz] = W(lx, dz * 1.15); bBox(yellow(), yx, BELT_Y + .07, yz, .035, .14, .035, ry, info, { shadow: false }); }
      const [bx, bz] = W(lx, 0); bBox(darkMetal(), bx, .25, bz, .05, .05, .8, ry, info, { shadow: false });
    }
    staticG.add(g); if (info) tag(g, info);
    state.belts.push({ tex, rate: dir * BELT_SPEED / .11 });
    return g;
  }

  // ---------- robot arm task: pick at A, place at B, forever ----------
  function armSolve(reach, wy) {
    let best = null;
    for (let i = 0; i <= 48; i++) {
      const al = -.2 + i * 1.5 / 48, z1 = 1.3 * Math.sin(al), y1 = .75 + 1.3 * Math.cos(al);
      const c = (reach - z1) / 1.2; if (c < 0 || c > 1) continue;
      const ga = Math.acos(c), err = Math.abs(y1 - 1.2 * Math.sin(ga) - wy);
      if (!best || err < best.err) best = { al, be: ga - al, err };
    }
    return best || { al: .3, be: .4 };
  }
  function robotTask(rb, A, B, { period = 3.4, offset = 0, key, onPlace } = {}) {
    const rp = rb.position;
    const yA = Math.atan2(A.x - rp.x, A.z - rp.z), yB = Math.atan2(B.x - rp.x, B.z - rp.z);
    const pA = armSolve(Math.hypot(A.x - rp.x, A.z - rp.z), A.y + .36), pB = armSolve(Math.hypot(B.x - rp.x, B.z - rp.z), B.y + .36);
    const rest = { al: .05, be: .35 };
    const sm = x => x * x * (3 - 2 * x);
    const lp = (a, b, k) => ({ al: a.al + (b.al - a.al) * k, be: a.be + (b.be - a.be) * k });
    const P = rb.userData.parts;
    state.robots.push(rb);
    state.anim.push(t => {
      const tt = t + offset, k = (tt / period) % 1, cyc = Math.floor(tt / period);
      let yaw, pose;
      if (k < .15) { yaw = yA; pose = lp(rest, pA, sm(k / .15)); }
      else if (k < .25) { yaw = yA; pose = lp(pA, rest, sm((k - .15) / .1)); }
      else if (k < .5) { yaw = lerpAngle(yA, yB, sm((k - .25) / .25)); pose = rest; }
      else if (k < .65) { yaw = yB; pose = lp(rest, pB, sm((k - .5) / .15)); }
      else if (k < .75) { yaw = yB; pose = lp(pB, rest, sm((k - .65) / .1)); }
      else { yaw = lerpAngle(yB, yA, sm((k - .75) / .25)); pose = rest; }
      P.turn.rotation.y = yaw; P.a1.rotation.x = pose.al; P.a2.rotation.x = pose.be; P.wrist.rotation.x = -(pose.al + pose.be);
      P.held.visible = k >= .15 && k < .65;
      if (k >= .65 && rb.userData.lastCyc !== cyc) { rb.userData.lastCyc = cyc; if (key) state.robotCount[key] = (state.robotCount[key] || 0) + 1; onPlace && onPlace(); }
    });
  }

  // ---------- vehicles (instanced: parked cars + highway traffic) ----------
  function vehicleSystem(cap) {
    const paintM = new THREE.MeshStandardMaterial({ roughness: .3, metalness: .45 });
    const P = {
      paint: [new THREE.InstancedMesh(unitBox, paintM, cap * 3), 3],
      glass: [new THREE.InstancedMesh(unitBox, glassM(), cap * 2), 2],
      wheel: [new THREE.InstancedMesh(unitCyl, rubber(), cap * 6), 6],
      trailer: [new THREE.InstancedMesh(unitBox, mat('trailer', { color: 0xe5e7eb, roughness: .5 }), cap), 1],
      head: [new THREE.InstancedMesh(unitBox, glow(mat('carhead', { color: 0xffffff, emissive: 0xfff1c1 }), .2, 2.2), cap * 2), 2],
      tail: [new THREE.InstancedMesh(unitBox, glow(mat('cartail', { color: 0xb91c1c, emissive: 0xef4444 }), .3, 1.8), cap * 2), 2],
    };
    const list = [], zero = new THREE.Matrix4().makeScale(0, 0, 0), col = new THREE.Color();
    for (const [im, k] of Object.values(P)) {
      for (let i = 0; i < im.count; i++) im.setMatrixAt(i, zero);
      im.castShadow = im.material !== P.head[0].material && im.material !== P.tail[0].material; im.receiveShadow = true;
      im.userData.instInfo = i => list[Math.floor(i / k)]?.info; state.pickables.push(im); staticG.add(im);
      im.frustumCulled = false;
    }
    for (let i = 0; i < cap * 3; i++) P.paint[0].setColorAt(i, col.set(0xffffff));
    const CAR = {
      paint: [[0, .55, 0, 4.2, .6, 1.8], [-.2, 1.1, 0, 2.3, .52, 1.62]], glass: [[-.2, 1.1, 0, 2.04, .46, 1.66]],
      wheel: [[1.35, .34, .82, .34, .24], [1.35, .34, -.82, .34, .24], [-1.35, .34, .82, .34, .24], [-1.35, .34, -.82, .34, .24]],
      head: [[2.11, .62, .6, .05, .12, .32], [2.11, .62, -.6, .05, .12, .32]], tail: [[-2.11, .62, .6, .05, .12, .32], [-2.11, .62, -.6, .05, .12, .32]], trailer: [],
    };
    const TRUCK = {
      paint: [[3.7, 1.6, 0, 2.2, 2.3, 2.4], [.2, .75, 0, 9.4, .3, 2.0], [4.85, .65, 0, .12, .35, 2.4]], glass: [[4.82, 2.05, 0, .05, .9, 2.1], [3.9, 2.1, 1.21, 1.2, .7, .02]],
      wheel: [[3.6, .48, 1.05, .48, .3], [3.6, .48, -1.05, .48, .3], [-2.4, .48, 1.05, .48, .3], [-2.4, .48, -1.05, .48, .3], [-3.5, .48, 1.05, .48, .3], [-3.5, .48, -1.05, .48, .3]],
      head: [[4.92, .95, .9, .05, .16, .36], [4.92, .95, -.9, .05, .16, .36]], tail: [[-4.62, .95, 1.0, .05, .16, .3], [-4.62, .95, -1.0, .05, .16, .3]], trailer: [[-.9, 2.15, 0, 7.4, 2.7, 2.5]],
    };
    function place(v) {
      const S = v.type === 'truck' ? TRUCK : CAR, c = Math.cos(v.yaw), s = Math.sin(v.yaw);
      for (const key of Object.keys(P)) {
        const [im, k] = P[key], parts = S[key];
        for (let j = 0; j < k; j++) {
          const q = parts[j], idx = v.i * k + j;
          if (!q) { im.setMatrixAt(idx, zero); continue; }
          const wx = v.x + q[0] * c + q[2] * s, wz = v.z - q[0] * s + q[2] * c;
          if (key === 'wheel') im.setMatrixAt(idx, composeM(wx, q[1], wz, q[3], q[4], q[3], v.yaw, Math.PI / 2));
          else im.setMatrixAt(idx, composeM(wx, q[1], wz, q[3], q[4], q[5], v.yaw));
        }
      }
    }
    return {
      add(v) { v.i = list.length; list.push(v); place(v); for (let j = 0; j < 3; j++) P.paint[0].setColorAt(v.i * 3 + j, col.set(j === 1 && v.type === 'truck' ? 0x1f2937 : j === 2 ? 0x111827 : v.color)); return v; },
      place, list,
      flush() { for (const [im] of Object.values(P)) im.instanceMatrix.needsUpdate = true; if (P.paint[0].instanceColor) P.paint[0].instanceColor.needsUpdate = true; },
    };
  }

  // ---------- outside: yard, parking, fence, gate, highway, trees ----------
  function buildOutdoor({ paint, wLine }) {
    const { XW0, XW1, ZT, ZW, PX0, PX1, PZ0, PZ1, HZ, gateX } = state;
    const R = rng(4242);
    const CAR_COLORS = [0xf8fafc, 0x111827, 0x9ca3af, 0x1d4ed8, 0xb91c1c, 0x475569, 0xe5e7eb, 0x0f766e, 0x78350f, 0x1e293b];
    const V = vehicleSystem(110); state.vehicles = V;
    // parking lot on the right
    const pk = { x0: XW1 + 9, x1: PX1 - 7, z0: ZT - 5, z1: ZW + 12 };
    const pkInfo = { title: 'Estacionamento', type: 'Área externa', desc: 'Vagas para a equipe, visitantes e clínicas parceiras.', status: () => `${state.parked} carros estacionados`, view: () => flyTo(new THREE.Vector3((pk.x0 + pk.x1) / 2, 0, (pk.z0 + pk.z1) / 2), new THREE.Vector3((pk.x0 + pk.x1) / 2 - 14, 24, pk.z1 + 20)) };
    const stallM = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: .75 });
    const pkGround = new THREE.Mesh(new THREE.PlaneGeometry(pk.x1 - pk.x0, pk.z1 - pk.z0), state.asphaltM); pkGround.rotation.x = -Math.PI / 2; pkGround.position.set((pk.x0 + pk.x1) / 2, -.03, (pk.z0 + pk.z1) / 2); staticG.add(tag(pkGround, pkInfo));
    let zz = pk.z0 + 1, rowI = 0; state.parked = 0;
    while (zz + 5.2 <= pk.z1 - 1) {
      for (let x = pk.x0 + 1; x + 2.7 <= pk.x1 - 1; x += 2.7) {
        bBox(stallM, x, -.02, zz + 2.6, .1, .01, 5.2, 0, pkInfo, { shadow: false });
        if (R() < .62) { V.add({ type: 'car', x: x + 1.35, z: zz + 2.6, yaw: rowI % 2 ? -Math.PI / 2 : Math.PI / 2, color: CAR_COLORS[Math.floor(R() * CAR_COLORS.length)], info: { title: 'Carro estacionado', type: 'Estacionamento', desc: 'Vaga ocupada por alguém da equipe ou visitante.' } }); state.parked++; }
      }
      bBox(stallM, (pk.x0 + pk.x1) / 2, -.02, rowI % 2 ? zz + 5.2 : zz, pk.x1 - pk.x0 - 2, .01, .1, 0, pkInfo, { shadow: false });
      zz += 5.2; rowI++;
      if (rowI % 2 === 0) {
        for (let x = pk.x0 + 6; x < pk.x1 - 2; x += 16) { const lp = makeLightPole(8); lp.position.set(x, 0, zz + 3.5); staticG.add(tag(lp, { title: 'Poste de iluminação', type: 'Iluminação', desc: 'Poste de LED do estacionamento, acende à noite.' })); }
        zz += 7;
      }
    }
    // light poles along the truck yard and access road
    const poleInfo = { title: 'Poste de iluminação', type: 'Iluminação', desc: 'Iluminação do pátio e da via de acesso, acende à noite.' };
    for (let z2 = ZT - 4; z2 < ZW + 14; z2 += 14) { const lp = makeLightPole(10); lp.position.set(XW0 - 26, 0, z2); staticG.add(tag(lp, poleInfo)); }
    for (let z2 = ZW + 20; z2 < HZ - 10; z2 += 10) { const lp = makeLightPole(8); lp.rotation.y = Math.PI; lp.position.set(gateX + 5.2, 0, z2); staticG.add(tag(lp, poleInfo)); }
    glow(mat('lamp', {}), .3, 3.2);
    const nOut = isMobile ? 2 : 4;
    [[(pk.x0 + pk.x1) / 2, (pk.z0 + pk.z1) / 2], [XW0 - 22, (ZT + ZW) / 2], [gateX, ZW + 20], [(XW0 + XW1) / 2, ZW + 10]].slice(0, nOut).forEach(([x, z2]) => {
      const pl = new THREE.PointLight(0xffe2b0, 0, 48, 1.3); pl.position.set(x, 9, z2); staticG.add(pl); state.nightLights.push({ l: pl, i: 95 });
    });
    // truck yard markings
    for (let z2 = ZT - 6; z2 < ZW + 14; z2 += 5) paint(XW0 - 34, z2, XW0 - 30, z2, wLine, .12, -.02);

    // fence with gate
    const fenceInfo = { title: 'Cerca do terreno', type: 'Segurança', desc: 'Alambrado em volta do terreno, com portaria controlada na entrada.' };
    const fenceNet = canvasTex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(203,213,225,.85)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); }, { repeat: [1, 1] });
    const fM = new THREE.MeshStandardMaterial({ map: fenceNet, transparent: true, opacity: .55, alphaTest: .05, side: THREE.DoubleSide, depthWrite: false });
    const fenceSeg = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0); if (len < .5) return;
      const ry = -Math.atan2(z1 - z0, x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const t = fenceNet.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(len / .6, 2.2 / .6);
      const m = fM.clone(); m.map = t;
      const net = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.1), m); net.position.set(cx, 1.1, cz); net.rotation.y = ry; staticG.add(tag(net, fenceInfo)); net.userData.seeThrough = true;
      for (const y of [.08, 2.15]) bBox(darkMetal(), cx, y, cz, len, .05, .05, ry, fenceInfo, { shadow: false });
      const n = Math.max(1, Math.round(len / 3));
      for (let i = 0; i <= n; i++) bCyl(darkMetal(), x0 + (x1 - x0) * i / n, 1.1, z0 + (z1 - z0) * i / n, .045, 2.2, fenceInfo, { shadow: false });
    };
    fenceSeg(PX0, PZ0, PX1, PZ0); fenceSeg(PX1, PZ0, PX1, PZ1); fenceSeg(PX0, PZ0, PX0, PZ1);
    fenceSeg(PX0, PZ1, gateX - 6, PZ1); fenceSeg(gateX + 6, PZ1, PX1, PZ1);
    // guard house with boom barrier + totem
    const gInfo = { title: 'Portaria', type: 'Segurança', desc: 'Controle de entrada de caminhões, equipe e visitantes.', status: () => state.gateOpen ? 'Cancela aberta' : 'Cancela fechada', view: () => flyTo(new THREE.Vector3(gateX, 1, PZ1), new THREE.Vector3(gateX - 10, 7, PZ1 + 14)) };
    const gh = makeGuardHouse(); gh.position.set(gateX - 9.2, 0, PZ1 - 2.4); staticG.add(tag(gh, gInfo));
    state.anim.push(t => { const k = (t % 14) / 14; state.gateOpen = k > .55 && k < .85; const arm = gh.userData.arm; const target = state.gateOpen ? 1.35 : 0; arm.rotation.z += (target - arm.rotation.z) * .08; });
    const totem = makeTotem(); totem.position.set(gateX + 9, 0, PZ1 - 1.5); staticG.add(tag(totem, { title: 'Totem Buy Club', type: 'Identificação', desc: 'Totem iluminado na entrada do centro de distribuição.', view: gInfo.view }));
    glow(totem.userData.glow, .35, 1.1);
    // garden strips inside the fence
    const hedgeM = mat('hedge', { color: 0x166534, roughness: .9 });
    for (const x of [PX0 + 2, PX1 - 2]) bBox(hedgeM, x, .45, (PZ0 + PZ1) / 2, 1.2, .9, PZ1 - PZ0 - 4, 0, { title: 'Cerca viva', type: 'Paisagismo', desc: 'Arbustos em volta do terreno.' });

    // highway
    const roadTex = canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = '#30343b'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() > .5 ? 255 : 0},${Math.random() > .5 ? 255 : 0},255,.03)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      const y = m => m / 18 * h;
      g.fillStyle = '#f8fafc'; g.fillRect(0, y(1.1), w, 6); g.fillRect(0, y(16.9) - 6, w, 6);
      g.fillRect(0, y(5) - 3, w / 2, 6); g.fillRect(0, y(13) - 3, w / 2, 6);
      g.fillStyle = '#facc15'; g.fillRect(0, y(9) - 9, w, 5); g.fillRect(0, y(9) + 4, w, 5);
    });
    roadTex.wrapS = THREE.RepeatWrapping; roadTex.repeat.set(1600 / 12, 1); roadTex.anisotropy = 8;
    const roadM = state.roadM = new THREE.MeshStandardMaterial({ map: roadTex, roughness: .9 });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(1600, 18), roadM); road.rotation.x = -Math.PI / 2; road.position.set(0, -.025, HZ); road.receiveShadow = true;
    const hwInfo = { title: 'Rodovia', type: 'Rodovia', desc: 'Rodovia de pista dupla em frente ao centro de distribuição. Acesso direto pela portaria.', status: () => `${state.vehicles.list.filter(v => v.moving).length} veículos passando agora`, view: () => flyTo(new THREE.Vector3(gateX, 0, HZ), new THREE.Vector3(gateX - 30, 16, HZ + 32)) };
    staticG.add(tag(road, hwInfo));
    for (const dz of [-9.6, 9.6]) {
      bBox(metal(), 0, .62, HZ + dz, 1600, .3, .06, 0, hwInfo);
      for (let x = -360; x <= 460; x += 4) { if (dz < 0 && Math.abs(x - gateX) < 8) continue; bBox(darkMetal(), x, .35, HZ + dz + (dz < 0 ? -.05 : .05), .1, .7, .1, 0, hwInfo, { shadow: false }); }
    }
    // road sign at the junction
    const sTex = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = '#166534'; roundRect(g, 0, 0, w, h, 20); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 8; roundRect(g, 10, 10, w - 20, h - 20, 14); g.stroke();
      g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '800 44px Arial'; g.fillText('Buy Club', 40, 80); g.font = '700 32px Arial'; g.fillText('Centro de Distribuição', 40, 132);
      g.font = '900 70px Arial'; g.fillText('→', 400, 190); g.font = '700 30px Arial'; g.fillText('Entrada 300 m', 40, 192);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), glow(new THREE.MeshStandardMaterial({ map: sTex, emissiveMap: sTex, emissive: 0xffffff, side: THREE.DoubleSide }), .1, .6));
    sign.position.set(gateX - 40, 4.6, HZ + 11); staticG.add(tag(sign, hwInfo));
    for (const dx of [-1.6, 1.6]) bCyl(darkMetal(), gateX - 40 + dx, 1.8, HZ + 11.05, .07, 3.6, hwInfo);
    // traffic
    const lanes = [[HZ - 6.6, 1], [HZ - 2.4, 1], [HZ + 2.4, -1], [HZ + 6.6, -1]];
    for (let i = 0; i < 16; i++) {
      const [lz, dir] = lanes[i % 4], truck = i % 5 === 2;
      V.add({ type: truck ? 'truck' : 'car', moving: true, dir, lane: lz, speed: (truck ? 15 : 20) + R() * 8 + (Math.abs(lz - HZ) < 4 ? 5 : 0), x: -360 + R() * 820, z: lz, yaw: dir > 0 ? 0 : Math.PI, color: CAR_COLORS[i % CAR_COLORS.length], info: { title: truck ? 'Carreta na rodovia' : 'Carro na rodovia', type: 'Trânsito', desc: 'Movimento da rodovia em frente ao centro de distribuição.' } });
    }
    V.flush();

    // trees (instanced)
    const pts = [];
    const blocked = (x, z) => (x > PX0 - 4 && x < PX1 + 4 && z > PZ0 - 4 && z < PZ1 + 4) || Math.abs(z - HZ) < 14 || (Math.abs(x - gateX) < 8 && z > PZ1 - 2 && z < HZ);
    for (let x = PX0 + 6; x < PX1 - 6; x += 7) { pts.push([x + R() * 2, PZ0 + 4.5 + R()]); if (Math.abs(x - gateX) > 12) pts.push([x + R() * 2, PZ1 - 5 - R() * 2]); }
    let guard = 0;
    while (pts.length < (isMobile ? 260 : 440) && guard++ < 6000) {
      const near = R() < .6;
      const x = near ? PX0 - 50 + R() * (PX1 - PX0 + 100) : -260 + R() * 600, z = near ? PZ0 - 40 + R() * (HZ - PZ0 + 70) : PZ0 - 140 + R() * (HZ - PZ0 + 240);
      if (!blocked(x, z)) pts.push([x, z]);
    }
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.16, .24, 2.2, 6), mat('trunk', { color: 0x5b3a22, roughness: 1 }), pts.length);
    const pine = pts.filter((_, i) => i % 3 === 0), round = pts.filter((_, i) => i % 3 !== 0);
    const crownP = new THREE.InstancedMesh(new THREE.ConeGeometry(1.7, 4.6, 7), mat('crownp', { color: 0xffffff, roughness: .9, flatShading: true }), pine.length);
    const crownR = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.0, 1), mat('crownr', { color: 0xffffff, roughness: .9, flatShading: true }), round.length);
    const greens = [0x2f6b2f, 0x3f7f35, 0x1f5a2a, 0x4d8a3a, 0x356e3d, 0x5b8f3a];
    const col = new THREE.Color();
    const treeInfo = { title: 'Árvore', type: 'Paisagismo', desc: 'Área verde com árvores em volta do centro de distribuição.' };
    pts.forEach(([x, z], i) => { const s = .8 + R() * .7; trunk.setMatrixAt(i, composeM(x, 1.1 * s, z, s, s, s)); });
    pine.forEach(([x, z], i) => { const s = .85 + ((x * 13 + z * 7) % 1 + 1) % 1 * .6; crownP.setMatrixAt(i, composeM(x, 3.9 * s, z, s, s, s)); crownP.setColorAt(i, col.set(greens[i % greens.length])); });
    round.forEach(([x, z], i) => { const s = .8 + ((x * 7 + z * 11) % 1 + 1) % 1 * .6; crownR.setMatrixAt(i, composeM(x, 3.6 * s, z, s, s * 1.05, s)); crownR.setColorAt(i, col.set(greens[(i + 2) % greens.length])); });
    for (const m of [trunk, crownP, crownR]) { m.castShadow = true; m.receiveShadow = true; m.userData.instInfo = () => treeInfo; state.pickables.push(m); staticG.add(m); }
  }
  function buildRoom(r, z0, z1) {
    const { x0, x1 } = r; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, H = 2.7;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: r.meet ? 0x3a2f27 : 0x262c36, roughness: .7 }));
    fl.rotation.x = -Math.PI / 2; fl.position.set(cx, .008, cz); fl.receiveShadow = true; staticG.add(fl);
    const gl = new THREE.MeshStandardMaterial({ color: 0x9ec5ff, transparent: true, opacity: .13, roughness: .05, metalness: .1, side: THREE.DoubleSide, depthWrite: false });
    const frame = mat('frame', { color: 0x94a3b8, metalness: .5, roughness: .35 });
    const pane = (ax0, az0, ax1, az1) => {
      const len = Math.hypot(ax1 - ax0, az1 - az0); if (len < .1) return;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(len, H), gl); p.position.set((ax0 + ax1) / 2, H / 2, (az0 + az1) / 2); p.rotation.y = -Math.atan2(az1 - az0, ax1 - ax0); staticG.add(p);
      const top = mesh(new THREE.BoxGeometry(len, .06, .06), frame, p.position.x, H, p.position.z, false); top.rotation.y = p.rotation.y; staticG.add(top);
      const bot = mesh(new THREE.BoxGeometry(len, .08, .08), frame, p.position.x, .04, p.position.z, false); bot.rotation.y = p.rotation.y; staticG.add(bot);
    };
    // top side (facing warehouse) with a door gap
    const door = cx - w / 2 + 1.4;
    pane(x0, z0, door - .5, z0); pane(door + .5, z0, x1, z0);
    pane(x0, z0, x0, z1); pane(x1, z0, x1, z1); pane(x0, z1, x1, z1);
    for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [door - .5, z0], [door + .5, z0]]) staticG.add(mesh(new THREE.BoxGeometry(.08, H, .08), frame, px, H / 2, pz, false));
    const t = textPlane(r.name, { w: w - .8, h: .8, size: 120, color: '#cbd5e1', spacing: 8 }); t.position.set(cx + .6, .03, z0 + .55); staticG.add(t);
    if (r.meet) {
      const wood = mat('table', { color: 0xe7d8c3, roughness: .5 });
      const mx = cx, mz = cz + .3;
      staticG.add(mesh(new THREE.BoxGeometry(4.2, .07, 1.6), wood, mx, .76, mz));
      for (const dx of [-1.7, 1.7]) staticG.add(mesh(new THREE.BoxGeometry(.1, .72, 1.2), darkMetal(), mx + dx, .37, mz));
      // laptops & papers
      staticG.add(mesh(new THREE.BoxGeometry(.36, .02, .26), darkMetal(), mx - 1.2, .81, mz - .4));
      const lap = mesh(new THREE.BoxGeometry(.36, .24, .015), glassM(), mx - 1.2, .93, mz - .54); lap.rotation.x = -.3; staticG.add(lap);
      staticG.add(mesh(new THREE.BoxGeometry(.36, .02, .26), darkMetal(), mx + 1.2, .81, mz + .4));
      const lap2 = mesh(new THREE.BoxGeometry(.36, .24, .015), glassM(), mx + 1.2, .93, mz + .54); lap2.rotation.x = .3; staticG.add(lap2);
      for (const dx of [-.3, .4]) staticG.add(mesh(new THREE.BoxGeometry(.21, .005, .3), mat('paper', { color: 0xf8fafc }), mx + dx, .8, mz + (dx > 0 ? -.3 : .35), false));
      state.meeting = { seats: [], tv: new THREE.Vector3(x1 - 1.1, 0, mz), corner: new THREE.Vector3(x0 + 1.1, 0, z1 - 1.0), mx, mz, x0, x1, z0, z1 };
      for (const side of [-1, 1]) for (const dx of [-1.25, 0, 1.25]) {
        const ch = makeChair(0x1f2937); ch.position.set(mx + dx, 0, mz + side * 1.12); ch.rotation.y = side < 0 ? 0 : Math.PI; staticG.add(ch);
        state.meeting.seats.push({ pos: new THREE.Vector3(mx + dx, 0, mz + side * 1.12), yaw: side < 0 ? 0 : Math.PI });
      }
      // TV with goals chart on the right wall
      const tvTex = canvasTex(640, 360, (g, W2, H2) => {
        const gr = g.createLinearGradient(0, 0, 0, H2); gr.addColorStop(0, '#0b1220'); gr.addColorStop(1, '#111c34'); g.fillStyle = gr; g.fillRect(0, 0, W2, H2);
        g.fillStyle = '#e2e8f0'; g.font = '800 34px Arial'; g.fillText('Metas do mês · Buy Club', 30, 52);
        const vals = [.62, .8, .45, .9, .7]; const names = ['PEP', 'COR', 'COS', 'PERF', 'CLÍN'];
        const cols = ['#3b82f6', '#ec4899', '#22c55e', '#a855f7', '#f59e0b'];
        vals.forEach((v, i) => { const x = 40 + i * 118, h = v * 220; g.fillStyle = 'rgba(148,163,184,.15)'; g.fillRect(x, 90, 80, 220); g.fillStyle = cols[i]; g.fillRect(x, 310 - h, 80, h); g.fillStyle = '#94a3b8'; g.font = '700 20px Arial'; g.fillText(names[i], x + 14, 340); });
      });
      const tv = new THREE.Mesh(new THREE.BoxGeometry(.06, 1.2, 2.1), [mat('tvb', { color: 0x0b0f17 }), new THREE.MeshBasicMaterial({ map: tvTex }), mat('tvb', {}), mat('tvb', {}), mat('tvb', {}), mat('tvb', {})]);
      tv.position.set(x1 - .08, 1.55, mz); staticG.add(tv);
      const wb = mesh(new THREE.BoxGeometry(.04, 1.1, 1.8), mat('wb', { color: 0xf8fafc, roughness: .3 }), x0 + .06, 1.5, mz, false); staticG.add(wb);
      for (const [px, pz] of [[x0 + .5, z0 + .5], [x1 - .5, z1 - .5]]) { const p = makePlant(); p.position.set(px, 0, pz); staticG.add(p); }
      const cof = mesh(new THREE.BoxGeometry(.5, .9, .5), darkMetal(), x0 + .45, .45, z1 - .5); staticG.add(cof);
    } else if (r.name.includes('CONTROLE')) {
      for (const dx of [-1.6, 0, 1.6]) {
        staticG.add(mesh(new THREE.BoxGeometry(1.4, .06, .7), mat('desk', { color: 0xe5e7eb, roughness: .5 }), cx + dx, .74, z1 - 1.2));
        const sc = mesh(new THREE.BoxGeometry(.9, .5, .04), mat('screen', { color: 0x0b1220, emissive: 0x1d4ed8, emissiveIntensity: .55 }), cx + dx, 1.1, z1 - 1.45); staticG.add(sc);
        const ch = makeChair(); ch.position.set(cx + dx, 0, z1 - 2.1); staticG.add(ch);
      }
      const wall2 = mesh(new THREE.BoxGeometry(w - 1.2, 1.3, .05), mat('vwall', { color: 0x0b1220, emissive: 0x0e7490, emissiveIntensity: .45 }), cx, 1.7, z1 - .25); staticG.add(wall2);
      staticG.add(mesh(new THREE.BoxGeometry(.7, 2, .9), darkMetal(), x0 + .55, 1, z0 + 1.2));
    } else {
      for (let i = 0; i < Math.floor((w - .8) / .5); i++) staticG.add(mesh(new THREE.BoxGeometry(.46, 1.9, .5), mat('locker', { color: i % 2 ? 0x64748b : 0x475569, roughness: .5, metalness: .3 }), x0 + .55 + i * .5, .95, z1 - .4));
      staticG.add(mesh(new THREE.BoxGeometry(w - 1.4, .08, .4), mat('bench', { color: 0xb07d4f }), cx, .45, cz));
    }
  }

  function stripes(x, zz, w, d) {
    const tex = canvasTex(128, 128, (g, W, H) => { g.fillStyle = '#facc15'; g.fillRect(0, 0, W, H); g.fillStyle = '#111827'; for (let i = -W; i < W * 2; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 - H, H); g.lineTo(i - H, H); g.fill(); } }, { repeat: [w / 1.2, d / 1.2] });
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .6 }));
    f.rotation.x = -Math.PI / 2; f.position.set(x, .013, zz); staticG.add(f);
  }
  // ---------- Cameras ----------
  const tw = { active: false };
  function fitCameras() {
    const b = state.bounds; if (!b) return;
    const aspect = container.clientWidth / container.clientHeight;
    const hw = Math.max(b.w / 2, b.d / 2 * aspect), hd = hw / aspect;
    ortho.left = -hw; ortho.right = hw; ortho.top = hd; ortho.bottom = -hd; ortho.updateProjectionMatrix();
    const ma = miniEl ? miniEl.clientWidth / Math.max(1, miniEl.clientHeight) : 1.5;
    const iw = (state.XW1 - state.XW0) / 2 + 3, id = (state.ZW - state.ZT) / 2 + 3;
    const mw = Math.max(iw, id * ma), md = mw / ma;
    miniCam.left = -mw; miniCam.right = mw; miniCam.top = md; miniCam.bottom = -md; miniCam.updateProjectionMatrix();
    const cx = (state.XW0 + state.XW1) / 2, cz = (state.ZT + state.ZW) / 2;
    miniCam.position.set(cx, 120, cz); miniCam.lookAt(cx, 0, cz);
  }
  function homeView() {
    const c = state.content; const cw = c.x1 - c.x0, cd = c.z1 - c.z0;
    const target = new THREE.Vector3((c.x0 + c.x1) / 2 + cw * .04, 0, (c.z0 + c.z1) / 2 - cd * .02);
    const aspect = container.clientWidth / container.clientHeight;
    let pos;
    if (aspect < .9) { const dist = Math.max(cw * 1.6, cd * 1.9); pos = target.clone().add(new THREE.Vector3(-dist * .1, dist * .95, dist * .55)); }
    else { const dist = Math.max(cw * .92, cd * 1.42); pos = target.clone().add(new THREE.Vector3(-dist * .08, dist * .66, dist * .66)); }
    return { target, pos };
  }
  function home(instant) {
    if (mode === '2d') { const c = state.content; flyTo(new THREE.Vector3((c.x0 + c.x1) / 2, 0, (c.z0 + c.z1) / 2), null, 1, instant); return; }
    const v = homeView(); flyTo(v.target, v.pos, null, instant);
  }
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function flyTo(target, pos, zoom, instant, dur) {
    if (mode === '2d') {
      pos = new THREE.Vector3(target.x, 120, target.z);
      if (instant) { controls.target.copy(target); ortho.position.copy(pos); if (zoom) { ortho.zoom = zoom; ortho.updateProjectionMatrix(); } return; }
    }
    if (!pos) { const off = camera.position.clone().sub(controls.target); pos = target.clone().add(off); }
    if (instant) { controls.target.copy(target); camera.position.copy(pos); return; }
    const dist = camera.position.distanceTo(pos) + controls.target.distanceTo(target);
    Object.assign(tw, { active: true, t: 0, dur: dur || Math.min(1.8, .7 + dist / 90), fromT: controls.target.clone(), toT: target.clone(), fromP: camera.position.clone(), toP: pos.clone(), fromZ: ortho.zoom, toZ: zoom || ortho.zoom });
  }
  function focusPoint(p, closeness = 1, height = 1.2) {
    if (mode === '2d') { flyTo(new THREE.Vector3(p.x, 0, p.z), null, 3.4 * closeness); return; }
    const t = new THREE.Vector3(p.x, height, p.z);
    const off = camera.position.clone().sub(controls.target); off.y = 0;
    if (off.lengthSq() < .01) off.set(0, 0, 1);
    off.normalize().multiplyScalar(8 / closeness); off.y = 5.5 / closeness;
    flyTo(t, t.clone().add(off));
  }
  function aisleView(aZ, x) {
    x = Math.max(0, Math.min(state.L - 9, x));
    if (mode === '2d') { flyTo(new THREE.Vector3(x + 4, 0, aZ), null, 5); return; }
    flyTo(new THREE.Vector3(x + 6, 1.6, aZ), new THREE.Vector3(x - 4.5, 2.3, aZ + .15));
  }
  function roomView(r) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    if (mode === '2d') { flyTo(new THREE.Vector3(cx, 0, cz), null, 7); return; }
    const portrait = container.clientWidth / container.clientHeight < .9;
    if (portrait) { flyTo(new THREE.Vector3(cx, .6, cz), new THREE.Vector3(cx - 1.5, 9.5, r.z1 + 5.5)); return; }
    if (r.meet && state.meeting) { const m = state.meeting; flyTo(new THREE.Vector3(m.mx + .3, .85, m.mz), new THREE.Vector3(r.x0 + .45, 3.5, r.z1 - .35)); return; }
    flyTo(new THREE.Vector3(cx + .8, .8, cz - .4), new THREE.Vector3(r.x0 + .5, 2.9, r.z1 - .45));
  }
  function setMode(m) {
    if (m === mode) return;
    mode = m; controls.dispose(); state.follow = null;
    if (m === '2d') {
      camera = ortho;
      controls = new THREE.OrbitControls(ortho, renderer.domElement); setupControls(controls);
      controls.enableRotate = false; controls.screenSpacePanning = true; controls.minZoom = .6; controls.maxZoom = 14;
      const c = state.content; controls.target.set((c.x0 + c.x1) / 2, 0, (c.z0 + c.z1) / 2);
      ortho.position.set(controls.target.x, 120, controls.target.z); ortho.zoom = 1.25; ortho.updateProjectionMatrix(); ortho.lookAt(controls.target);
      controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
      controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
    } else {
      camera = persp;
      controls = new THREE.OrbitControls(persp, renderer.domElement); setupControls(controls);
      home(true);
    }
    controls.update();
  }
  function nav(cmd) {
    const off = camera.position.clone().sub(controls.target);
    const fwd = new THREE.Vector3(-off.x, 0, -off.z).normalize(); if (mode === '2d') fwd.set(0, 0, -1);
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const step = mode === '2d' ? 10 / ortho.zoom : Math.max(4, off.length() * .22);
    const t = controls.target.clone();
    switch (cmd) {
      case 'home': home(); return;
      case 'in': if (mode === '2d') flyTo(t, null, Math.min(14, ortho.zoom * 1.5)); else flyTo(t, t.clone().add(off.multiplyScalar(.62))); return;
      case 'out': if (mode === '2d') flyTo(t, null, Math.max(.6, ortho.zoom / 1.5)); else flyTo(t, t.clone().add(off.multiplyScalar(1.5))); return;
      case 'rotl': case 'rotr': { if (mode === '2d') return; off.applyAxisAngle(new THREE.Vector3(0, 1, 0), cmd === 'rotl' ? Math.PI / 4 : -Math.PI / 4); flyTo(t, t.clone().add(off)); return; }
      case 'left': t.addScaledVector(right, -step); break;
      case 'right': t.addScaledVector(right, step); break;
      case 'up': t.addScaledVector(fwd, step); break;
      case 'down': t.addScaledVector(fwd, -step); break;
    }
    flyTo(t, mode === '2d' ? null : t.clone().add(off));
  }
  // keyboard: WASD / setas movem, Q/E giram, +/- zoom
  const keys = new Set();
  addEventListener('keydown', e => { if (/input|textarea|select/i.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', '+', '=', '-'].includes(k)) { keys.add(k); tw.active = false; state.follow = null; if (k.startsWith('arrow')) e.preventDefault(); } });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  function applyKeys(dt) {
    if (!keys.size) return;
    const off = camera.position.clone().sub(controls.target);
    const fwd = new THREE.Vector3(-off.x, 0, -off.z).normalize(); if (mode === '2d') fwd.set(0, 0, -1);
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const sp = (mode === '2d' ? 30 / ortho.zoom : Math.max(8, off.length() * .9)) * dt;
    const mv = new THREE.Vector3();
    if (keys.has('w') || keys.has('arrowup')) mv.add(fwd); if (keys.has('s') || keys.has('arrowdown')) mv.sub(fwd);
    if (keys.has('d') || keys.has('arrowright')) mv.add(right); if (keys.has('a') || keys.has('arrowleft')) mv.sub(right);
    if (mv.lengthSq()) { mv.normalize().multiplyScalar(sp); controls.target.add(mv); camera.position.add(mv); }
    if (mode !== '2d' && (keys.has('q') || keys.has('e'))) { off.applyAxisAngle(new THREE.Vector3(0, 1, 0), (keys.has('q') ? 1 : -1) * dt * 1.2); camera.position.copy(controls.target).add(off); }
    if (keys.has('+') || keys.has('=') || keys.has('-')) {
      const f = keys.has('-') ? 1 + dt * 1.5 : 1 - dt * 1.5;
      if (mode === '2d') { ortho.zoom = Math.min(14, Math.max(.6, ortho.zoom / f)); ortho.updateProjectionMatrix(); }
      else { off.multiplyScalar(f); if (off.length() > 3 && off.length() < 320) camera.position.copy(controls.target).add(off); }
    }
  }
  function clampTarget() {
    const b = state.clamp; if (!b) return;
    const t = controls.target, cx = Math.min(b.x1, Math.max(b.x0, t.x)), cz = Math.min(b.z1, Math.max(b.z0, t.z));
    if (cx !== t.x || cz !== t.z) { const d = new THREE.Vector3(cx - t.x, 0, cz - t.z); t.add(d); camera.position.add(d); }
  }

  // ---------- Selection ----------
  const selBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.84, .72, .9)), new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
  selBox.visible = false; dynamicG.add(selBox);
  const objHelper = new THREE.Box3Helper(new THREE.Box3(), 0x38bdf8); objHelper.visible = false; dynamicG.add(objHelper);
  const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(.8, .68, .86));
  const hlMat = new THREE.LineBasicMaterial({ color: 0xf59e0b });
  let dimmed = false;
  function clearHighlights() {
    state.highlights.forEach(h => dynamicG.remove(h)); state.highlights = [];
    if (dimmed && boxMesh && boxMesh.instanceColor) { const w = new THREE.Color(1, 1, 1); for (let i = 0; i < state.inst.length; i++) boxMesh.setColorAt(i, w); boxMesh.instanceColor.needsUpdate = true; dimmed = false; }
  }
  function highlight(ids) {
    clearHighlights(); if (!ids.length || !boxMesh) return;
    const set = new Set(ids), dim = new THREE.Color(.2, .22, .28), w = new THREE.Color(1, 1, 1); let n = 0;
    state.inst.forEach((it, i) => {
      const on = set.has(it.product.id); boxMesh.setColorAt(i, on ? w : dim);
      if (on && n++ < 160) { const l = new THREE.LineSegments(hlGeo, hlMat); l.position.copy(it.pos); dynamicG.add(l); state.highlights.push(l); }
    });
    boxMesh.instanceColor.needsUpdate = true; dimmed = true;
  }
  function flyToBox(it) {
    const t = it.pos.clone();
    if (mode === '2d') { flyTo(new THREE.Vector3(t.x, 0, t.z), null, 6); return; }
    const side = it.aisleZ > t.z ? 1 : -1;
    flyTo(t, new THREE.Vector3(t.x - 2.4, Math.max(1.7, t.y + .45), it.aisleZ + side * .95));
  }
  function selectInstance(it, fly) {
    showLabelFor(null); state.follow = null; objHelper.visible = false;
    selBox.position.copy(it.pos); selBox.visible = true; state.selected = { kind: 'box', id: it.product.id };
    if (fly) flyToBox(it);
    onSelect && onSelect({ kind: 'product', product: it.product, code: it.code });
  }
  function selectProduct(id, fly = true) { const s = state.slots.get(id); if (s) selectInstance(s, fly); }
  function selectObject(obj, info, pt) {
    showLabelFor(null); state.follow = null; selBox.visible = false;
    const box = new THREE.Box3();
    if (obj.isInstancedMesh) box.setFromCenterAndSize(pt || new THREE.Vector3(), new THREE.Vector3(1, 1, 1)); else box.setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    objHelper.box.copy(box); objHelper.visible = !obj.isInstancedMesh && size.length() < 30;
    state.selected = { kind: 'object', info };
    if (info.view) info.view(pt);
    else { const c = obj.isInstancedMesh && pt ? pt.clone() : box.getCenter(new THREE.Vector3()); focusPoint(c, Math.max(.5, Math.min(1.5, 7 / Math.max(2, size.length()))), Math.min(2, c.y)); }
    onSelect && onSelect({ kind: 'object', info });
  }
  function deselect() { selBox.visible = false; objHelper.visible = false; state.selected = null; showLabelFor(null); state.follow = null; }
  // ---------- Agents ----------
  const tmpV = new THREE.Vector3();
  function showLabelFor(agent) {
    state.labelAgent = agent;
    for (const a of state.agents) a.labelObj.visible = state.showAll || a === agent;
  }
  function makeLabel(agent) {
    const el = document.createElement('div'); el.className = 'lbl';
    el.innerHTML = `<i style="background:${agent.color}">${agent.initials}</i><span>${agent.name}</span><small></small>`;
    const obj = new THREE.CSS2DObject(el); obj.position.set(0, agent.kind === 'forklift' ? 2.75 : 2.15, 0); obj.visible = false;
    agent.mesh.add(obj); agent.labelEl = el.querySelector('small'); agent.labelObj = obj;
  }
  function addAgent(a) {
    a.mesh.position.copy(a.start); a.mesh.traverse(o => { if (o.isMesh) o.userData.agent = a; });
    dynamicG.add(a.mesh); makeLabel(a); a.queue = []; a.task = 'Começando o turno'; a.walkT = Math.random() * 10;
    state.agents.push(a);
  }
  function setTask(a, t) { a.task = t; if (a.labelEl) a.labelEl.textContent = t; }
  function carryProduct(a, p) {
    const c = a.mesh.userData.parts.carry; c.clear();
    if (p) c.add(productMesh(.42, .36, .4, p));
    c.visible = !!p;
  }
  function flowBox(path, p, special) {
    const card = cardboardMat();
    let m;
    if (p) { m = productMesh(.5, .42, .46, p); m.userData = { product: p, kind: 'belt' }; }
    else { m = new THREE.Mesh(new THREE.BoxGeometry(.5 + Math.random() * .15, .34 + Math.random() * .12, .44), card); }
    m.castShadow = true;
    const h = m.geometry.parameters ? m.geometry.parameters.height : .42;
    const pts = path.map(v => new THREE.Vector3(v.x, BELT_Y + h / 2 + .01, v.z));
    m.position.copy(pts[0]); dynamicG.add(m);
    if (special) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.58, .5, .54)), new THREE.LineBasicMaterial({ color: 0x22c55e })));
    const item = { mesh: m, pts, i: 1, product: p };
    state.flows.push(item);
    if (state.flows.length > 170) { const old = state.flows.shift(); dynamicG.remove(old.mesh); old.mesh.geometry.dispose(); }
    return item;
  }

  const rnd = arr => arr[Math.floor(Math.random() * arr.length)];
  const shortName = n => n.length > 26 ? n.slice(0, 25) + '…' : n;
  function route(from, to) {
    if (Math.abs(from.z - to.z) < .05) return [to.clone()];
    return [new THREE.Vector3(state.XL, 0, from.z), new THREE.Vector3(state.XL, 0, to.z), to.clone()];
  }

  function planWorker(a) {
    const list = state.bySector[a.sector] || []; const info = state.sectorInfo[a.sector];
    if (!list.length || !info) { a.queue.push({ wait: 3, task: 'Organizando o setor' }); return; }
    const p = rnd(list); const slot = state.slots.get(p.id);
    const stand = new THREE.Vector3(slot.x, 0, slot.aisleZ - slot.f * .45);
    const drop = new THREE.Vector3(state.XL + .1, 0, slot.aisleZ);
    a.queue.push(
      { walk: route(a.mesh.position, stand), task: `Indo até ${p.brand}` },
      { wait: 2.4, task: `Separando ${shortName(p.name)}`, face: slot.f > 0 ? Math.PI : 0, reach: slot.level, start: () => highlightBlink(slot), end: () => { carryProduct(a, p); state.picked++; } },
      { walk: route(stand, drop), task: 'Levando para a esteira da expedição' },
      { wait: 1, task: 'Colocando na esteira', face: -Math.PI / 2, end: () => { carryProduct(a, null); flowBox(state.paths.ship(slot.aisleZ), p); } },
    );
    if (Math.random() < .18) a.queue.push({ wait: 2.2, task: 'Conferindo etiqueta no leitor', face: -Math.PI / 2 });
  }

  const TOPICS = {
    CW: ['metas do mês', 'novas clínicas parceiras', 'preços e promoções', 'lançamentos de produtos', 'resultado do dia'],
    IK: ['pedidos do dia', 'reposição do estoque', 'entregas e transportadoras', 'clínicas em parceria', 'indicadores da equipe'],
  };
  function planBoss(a) {
    const m = state.meeting; if (!m) { a.queue.push({ wait: 5, task: 'Em reunião' }); return; }
    a.cycle = (a.cycle || 0) + 1;
    const seat = m.seats[a.id === 'CW' ? 0 : 5];
    const topic = TOPICS[a.id][a.cycle % TOPICS[a.id].length];
    const atSeat = a.mesh.position.distanceTo(seat.pos) < .1;
    if (!atSeat) a.queue.push({ walk: [seat.pos.clone()], task: 'Voltando para a mesa' });
    a.queue.push({ wait: 9 + Math.random() * 6, task: `Em reunião: ${topic}`, sit: seat });
    const out = new THREE.Vector3(seat.pos.x, 0, seat.pos.z + (seat.yaw === 0 ? -.75 : .75));
    if (a.id === 'CW' && a.cycle % 3 === 0) {
      const tvSpot = m.tv.clone();
      a.queue.push(
        { walk: [out, new THREE.Vector3(tvSpot.x, 0, out.z), tvSpot], task: 'Indo até a TV' },
        { wait: 7, task: 'Apresentando as metas na TV', face: -Math.PI / 2, present: true },
        { walk: [new THREE.Vector3(tvSpot.x, 0, out.z), out, seat.pos.clone()], task: 'Voltando para a mesa' },
      );
    }
    if (a.id === 'IK' && a.cycle % 4 === 0) {
      const c = m.corner.clone();
      a.queue.push(
        { walk: [out, new THREE.Vector3(c.x, 0, out.z), c], task: 'Indo ligar para uma clínica' },
        { wait: 6, task: 'Ligando para uma clínica parceira', face: Math.PI, phone: true },
        { walk: [new THREE.Vector3(c.x, 0, out.z), out, seat.pos.clone()], task: 'Voltando para a mesa' },
      );
    }
  }
  function planForklift(a) {
    a.cycle = (a.cycle || 0) + 1;
    const s = SECTORS[a.cycle % SECTORS.length]; const info = state.sectorInfo[s.id];
    const aZ = rnd(info.aisles); const load = a.mesh.userData.parts.load;
    const P = state.pickup, lane = state.ZLANE, X = state.XCORR;
    const V = (x, zz) => new THREE.Vector3(x, 0, zz);
    a.queue.push(
      { walk: [V(P.x + 2.5, lane), P.clone()], task: 'Indo buscar palete no robô' },
      { wait: 2.2, task: 'Pegando palete paletizado', face: -Math.PI / 2, lift: true, end: () => { load.visible = true; state.staged.visible = false; } },
      { walk: [V(X, lane), V(X, aZ)], task: `Levando reposição para ${s.name}`, after: () => { state.staged.visible = true; } },
      { wait: 2.2, task: `Repondo ${s.name}`, face: -Math.PI / 2, lift: false, end: () => { load.visible = false; state.restocked++; } },
      { walk: [V(X, lane)], task: 'Voltando para o robô' },
    );
  }

  function highlightBlink(slot) {
    const l = new THREE.LineSegments(hlGeo, new THREE.LineBasicMaterial({ color: 0x22c55e }));
    l.position.copy(slot.pos); dynamicG.add(l); setTimeout(() => dynamicG.remove(l), 2400 / state.speed);
  }

  function initAgents() {
    const workers = [
      { name: 'Lucas', sector: 'pep', skin: SKINS[0], hair: 0x3b2314 },
      { name: 'Bia', sector: 'kor', skin: SKINS[4], hair: 0x111111 },
      { name: 'Mohammad', sector: 'cos', skin: SKINS[2], hair: 0x0f0f0f, beard: true },
      { name: 'Davi', sector: 'perf', skin: SKINS[3], hair: 0x111111 },
    ];
    for (const w of workers) {
      const s = SECTORS.find(x => x.id === w.sector); const info = state.sectorInfo[w.sector];
      const mesh = makePerson({ shirt: 0x1f2937, vest: new THREE.Color(s.color).getHex(), helmet: 0xf8fafc, skin: w.skin, hair: w.hair, beard: w.beard, pants: 0x27303f });
      addAgent({ id: 'w-' + w.sector, kind: 'worker', name: w.name, role: `Operador de ${s.name}`, sector: w.sector, color: s.color, initials: w.name[0],
        mesh, start: new THREE.Vector3(state.XL, 0, info.aisles[0]), plan: planWorker });
    }
    const m = state.meeting;
    addAgent({ id: 'CW', kind: 'boss', name: 'CW', role: 'Chefe · sócio', color: '#0ea5e9', initials: 'CW', mesh: makePerson({ boss: true, shirt: 0x0f172a, pants: 0x111827, skin: SKINS[1], hair: 0x1a1a1a, tie: 0x0ea5e9, tablet: true }), start: m ? m.seats[0].pos.clone() : new THREE.Vector3(), plan: planBoss });
    addAgent({ id: 'IK', kind: 'boss', name: 'IK', role: 'Chefe · sócio', color: '#f59e0b', initials: 'IK', mesh: makePerson({ boss: true, shirt: 0x374151, pants: 0x1f2937, skin: SKINS[0], hair: 0x4a3423, tie: 0xf59e0b }), start: m ? m.seats[5].pos.clone() : new THREE.Vector3(), plan: planBoss });
    addAgent({ id: 'forklift', kind: 'forklift', name: 'Téo', role: 'Empilhadeira · reposição', color: '#f97316', initials: 'T', mesh: makeForklift(), start: new THREE.Vector3(state.XCORR, 0, state.ZLANE), plan: planForklift, speedMul: 2.1 });
  }

  function updateAgent(a, dt) {
    if (!a.queue.length) a.plan(a);
    const step = a.queue[0]; if (!step) return;
    if (step.task && a.task !== step.task) setTask(a, step.task);
    const P = a.mesh.userData.parts;
    if (step.walk) {
      if (a.sitting) { a.sitting = false; if (P.rig) poseSit(a.mesh, 0); }
      if (!step.walk.length) { step.after && step.after(); a.queue.shift(); return; }
      const target = step.walk[0];
      tmpV.subVectors(target, a.mesh.position); tmpV.y = 0;
      const d = tmpV.length(), v = 1.3 * (a.speedMul || 1) * dt;
      if (d <= v) { a.mesh.position.copy(target); step.walk.shift(); }
      else {
        a.mesh.position.addScaledVector(tmpV.normalize(), v);
        a.mesh.rotation.y = lerpAngle(a.mesh.rotation.y, Math.atan2(tmpV.x, tmpV.z), Math.min(1, dt * 9));
      }
      if (a.kind !== 'forklift') {
        a.walkT += dt * 7.5;
        const sw = Math.sin(a.walkT) * .5;
        P.hipL.rotation.x = sw; P.hipR.rotation.x = -sw;
        P.kneeL.rotation.x = Math.max(0, -Math.sin(a.walkT - .6)) * .7; P.kneeR.rotation.x = Math.max(0, Math.sin(a.walkT - .6)) * .7;
        P.rig.position.y = Math.abs(Math.cos(a.walkT)) * .025;
        const carrying = P.carry.visible;
        P.shL.rotation.x = carrying ? -1.1 : -sw * .7; P.shR.rotation.x = carrying ? -1.1 : sw * .7;
        P.elL.rotation.x = carrying ? -.5 : -.25; P.elR.rotation.x = carrying ? -.5 : -.25;
        P.head.rotation.y *= .9;
      } else {
        P.beacon.material.emissiveIntensity = (Math.sin(performance.now() / 120) > 0) ? 2.2 : .3;
      }
    } else {
      if (step.t === undefined) {
        step.t = 0; step.start && step.start();
        if (step.sit) { a.mesh.position.copy(step.sit.pos); a.mesh.rotation.y = step.sit.yaw; a.sitting = true; poseSit(a.mesh, 1); }
      }
      step.t += dt;
      if (step.face !== undefined) a.mesh.rotation.y = lerpAngle(a.mesh.rotation.y, step.face, Math.min(1, dt * 6));
      if (a.kind !== 'forklift') {
        if (a.sitting) {
          // gestos de conversa
          const k = step.t;
          P.shR.rotation.x = -.75 + Math.sin(k * 2.1) * .3 * (Math.sin(k * .7) > 0 ? 1 : .2);
          P.shL.rotation.x = -.6 + Math.sin(k * 1.4 + 1) * .12;
          P.elR.rotation.x = -.9; P.elL.rotation.x = -.9;
          P.head.rotation.y = Math.sin(k * .6) * .35; P.head.rotation.x = Math.sin(k * 1.7) * .06;
        } else {
          P.hipL.rotation.x *= .8; P.hipR.rotation.x *= .8; P.kneeL.rotation.x *= .8; P.kneeR.rotation.x *= .8; P.rig.position.y *= .8;
          const k = step.t;
          if (step.present) { P.shR.rotation.x = -1.4 + Math.sin(k * 1.6) * .25; P.shR.rotation.z = .2; P.elR.rotation.x = -.2; P.shL.rotation.x = -.3; P.head.rotation.y = Math.sin(k * .8) * .5; }
          else if (step.phone) { P.shR.rotation.x = -.4; P.shR.rotation.z = .9; P.elR.rotation.x = -2.2; P.shL.rotation.x = Math.sin(k * 1.3) * .2; }
          else if (step.reach !== undefined && !P.carry.visible) {
            const up = step.reach >= 2 ? -2.7 : step.reach === 1 ? -1.7 : -1.1;
            const w = Math.sin(k * 5) * .25;
            P.shL.rotation.x = up + w; P.shR.rotation.x = up - w; P.elL.rotation.x = P.elR.rotation.x = -.25;
            P.kneeL.rotation.x = P.kneeR.rotation.x = step.reach === 0 ? .6 : 0; P.hipL.rotation.x = P.hipR.rotation.x = step.reach === 0 ? -.5 : 0;
            P.rig.position.y = step.reach === 0 ? -.12 : 0;
          } else {
            const w = Math.sin(k * 6) * .3;
            P.shL.rotation.x = P.carry.visible ? -1.1 : -.6 + w; P.shR.rotation.x = P.carry.visible ? -1.1 : -.6 - w;
          }
        }
      } else {
        const f = P.forks; const tgt = step.lift === undefined ? f.position.y : (step.lift ? Math.min(.75, .14 + step.t * .45) : Math.max(.14, .75 - step.t * .45));
        f.position.y = tgt; P.beacon.material.emissiveIntensity = .8;
      }
      if (step.t >= step.wait) {
        step.end && step.end(); a.queue.shift();
        if (a.kind !== 'forklift') { P.shR.rotation.z = 0; P.shL.rotation.z = 0; }
      }
    }
  }
  const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

  // ---------- Flows, trucks, AGVs, traffic ----------
  function updateFlows(dt) {
    for (const b of state.belts) b.tex.offset.x -= b.rate * dt * .5;
    if (state.paths) for (const a of state.aisleList || []) {
      a.spawn = (a.spawn ?? Math.random() * 4) - dt;
      if (a.spawn <= 0) { a.spawn = 3 + Math.random() * 2.2; const list = state.bySector[a.s.id]; if (list && list.length) flowBox(state.paths.ship(a.z), rnd(list)).mesh.userData.kind = 'order'; }
    }
    for (let i = state.flows.length - 1; i >= 0; i--) {
      const f = state.flows[i], m = f.mesh, tgt = f.pts[f.i];
      if (!tgt) { dynamicG.remove(m); m.geometry.dispose(); state.flows.splice(i, 1); if (f.product) state.shipped++; continue; }
      tmpV.subVectors(tgt, m.position); const d = tmpV.length(), v = BELT_SPEED * dt;
      if (d <= v) { m.position.copy(tgt); f.i++; } else m.position.addScaledVector(tmpV.normalize(), v);
    }
  }
  const GREEN = new THREE.Color(0x22c55e), RED = new THREE.Color(0xef4444);
  function updateTrucks(dt) {
    for (const t of state.trucks || []) {
      t.t -= dt;
      if (t.phase === 'docked' && t.t <= 0) { t.phase = 'leaving'; t.t = 7; }
      else if (t.phase === 'leaving') { const k = 1 - t.t / 7; t.mesh.position.x = t.baseX - 24 * k * k; if (t.t <= 0) { t.phase = 'away'; t.t = 5; t.mesh.visible = false; } }
      else if (t.phase === 'away' && t.t <= 0) { t.phase = 'arriving'; t.t = 8; t.mesh.visible = true; }
      else if (t.phase === 'arriving') { const k = t.t / 8; t.mesh.position.x = t.baseX - 24 * k * k; if (t.t <= 0) { t.mesh.position.x = t.baseX; t.phase = 'docked'; t.t = 35 + Math.random() * 40; } }
      const lm = t.dock.lightM; if (lm) { const c = t.phase === 'docked' ? GREEN : RED; lm.color.copy(c); lm.emissive.copy(c); }
    }
    for (const a of state.agvs || []) {
      const nu = a.u + dt * 1.1 / a.len; if (nu >= 1) a.n++; a.u = nu % 1;
      const p = a.curve.getPointAt(a.u), tg = a.curve.getTangentAt(a.u);
      a.mesh.position.set(p.x, 0, p.z); a.mesh.rotation.y = Math.atan2(-tg.z, tg.x);
      a.mesh.userData.load.visible = a.u < .5;
    }
    const V = state.vehicles;
    if (V) { for (const v of V.list) if (v.moving) { v.x += v.dir * v.speed * dt * .6; if (v.x > 460) v.x = -360; else if (v.x < -360) v.x = 460; V.place(v); } V.flush(); }
  }

  // ---------- Day / night ----------
  function applyDayNight() {
    const day = state.dayMode === 'day';
    const bg = day ? 0xa9c4de : 0x070b14;
    scene.background.set(bg); scene.fog.color.set(bg); scene.fog.near = day ? 260 : 190; scene.fog.far = day ? 780 : 560;
    hemi.color.set(day ? 0xe0ecff : 0xa8b8e0); hemi.groundColor.set(day ? 0x4b5320 : 0x10141d); hemi.intensity = day ? 1.35 : .95;
    amb.intensity = day ? .25 : .14;
    sun.color.set(day ? 0xfff4e0 : 0xa5b8ff); sun.intensity = day ? 2.3 : .7;
    renderer.toneMappingExposure = day ? 1.0 : 1.1;
    for (const g of state.glow) g.m.emissiveIntensity = day ? g.day : g.night;
    for (const n of state.nightLights) n.l.intensity = day ? 0 : n.i;
    if (state.grassM) state.grassM.color.set(day ? 0x4a7a3c : 0x101c13);
    if (state.asphaltM) state.asphaltM.color.set(day ? 0x41464f : 0x171a20);
    if (state.roadM) state.roadM.color.set(day ? 0xffffff : 0x5b6070);
    if (state.floorM) state.floorM.color.set(day ? 0xc4cad3 : 0x4b5058);
    if (state.wallM) state.wallM.color.set(day ? 0xdbe4f0 : 0x8fa3bf);
  }

  // ---------- Picking ----------
  const ray = new THREE.Raycaster(); ray.params.Line.threshold = .02; const ndc = new THREE.Vector2(); let downAt = null;
  renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const hit = pick(e);
    if (!hit) { deselect(); onSelect && onSelect(null); return; }
    if (hit.agent) { selBox.visible = false; objHelper.visible = false; state.selected = null; selectAgent(hit.agent, true); return; }
    if (hit.inst) { selectInstance(hit.inst, true); return; }
    if (hit.product) { deselect(); onSelect && onSelect({ kind: 'product', product: hit.product, moving: true }); return; }
    if (hit.info) selectObject(hit.object, hit.info, hit.point);
  });
  renderer.domElement.addEventListener('dblclick', e => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const p = new THREE.Vector3(); if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p)) focusPoint(p, 1.1, .5);
  });
  let lastMove = 0;
  renderer.domElement.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons) return; const now = performance.now(); if (now - lastMove < 90) return; lastMove = now;
    renderer.domElement.style.cursor = pick(e) ? 'pointer' : '';
  });
  function resolveHit(h) {
    if (h.object === boxMesh) return state.inst[h.instanceId] ? { inst: state.inst[h.instanceId] } : null;
    let see = false;
    for (let p = h.object; p && p !== staticG && p !== dynamicG; p = p.parent) {
      if (p.userData.seeThrough) see = true;
      if (p.userData.agent) return { agent: p.userData.agent };
      if (p.userData.product) return { product: p.userData.product };
      if (p.userData.instInfo && h.instanceId !== undefined && p === h.object) { const info = p.userData.instInfo(h.instanceId); if (info) return { info, object: p, point: h.point, seeThrough: see }; }
      if (p.userData.info) return { info: p.userData.info, object: p, point: h.point, seeThrough: see };
    }
    return null;
  }
  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const objs = [];
    if (boxMesh) objs.push(boxMesh);
    for (const f of state.flows) if (f.product) objs.push(f.mesh);
    for (const a of state.agents) objs.push(a.mesh);
    objs.push(...state.pickables);
    let fallback = null;
    for (const h of ray.intersectObjects(objs, true)) {
      const res = resolveHit(h); if (!res) continue;
      if (res.seeThrough) { fallback = fallback || res; continue; }
      return res;
    }
    return fallback;
  }
  function selectAgent(a, fly) {
    showLabelFor(a); state.follow = a; objHelper.visible = false;
    onSelect && onSelect({ kind: 'agent', agent: a });
    if (!fly) return;
    const p = a.mesh.position;
    if (a.kind === 'boss' && state.meetingRoom) { roomView(state.meetingRoom); return; }
    const aisle = (state.aisleList || []).find(q => Math.abs(q.z - p.z) < 1.2 && p.x > -1 && p.x < state.L + 1);
    if (aisle && mode !== '2d') { flyTo(new THREE.Vector3(p.x + 1.5, 1.1, aisle.z), new THREE.Vector3(p.x - 4.8, 2.6, aisle.z + .2)); return; }
    focusPoint(p, 1.35);
  }

  // ---------- Loop ----------
  const clock = new THREE.Clock(); let miniRect = null, fpsAcc = 0, frames = 0, agentsAcc = 0, T = 0;
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h); labelRenderer.setSize(w, h);
    persp.aspect = w / h; persp.updateProjectionMatrix(); fitCameras();
    miniRect = miniEl && getComputedStyle(miniEl).display !== 'none' ? miniEl.getBoundingClientRect() : null;
  }
  addEventListener('resize', resize);
  const camMarker = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  camMarker.rotation.x = -Math.PI / 2; camMarker.position.y = 12; camMarker.layers.set(1); scene.add(camMarker);
  const lastFollow = new THREE.Vector3();
  let paused = false;
  function loop() {
    requestAnimationFrame(loop);
    const real = clock.getDelta(), raw = Math.min(real, .1);
    if (paused) return;
    const dt = raw * state.speed; T += dt;
    if (tw.active) {
      tw.t = Math.min(1, tw.t + Math.min(real, .3) / tw.dur); const k = ease(tw.t);
      controls.target.lerpVectors(tw.fromT, tw.toT, k);
      if (mode === '2d') { ortho.position.set(controls.target.x, 120, controls.target.z); ortho.zoom = tw.fromZ + (tw.toZ - tw.fromZ) * k; ortho.updateProjectionMatrix(); }
      else camera.position.lerpVectors(tw.fromP, tw.toP, k);
      if (tw.t >= 1) { tw.active = false; if (state.follow) lastFollow.copy(state.follow.mesh.position); }
    } else if (state.follow) {
      const p = state.follow.mesh.position; const d = p.clone().sub(lastFollow);
      if (lastFollow.lengthSq() && d.lengthSq() < 4) { controls.target.add(d); camera.position.add(d); if (mode === '2d') ortho.position.set(controls.target.x, 120, controls.target.z); }
      lastFollow.copy(p);
    }
    applyKeys(raw); clampTarget();
    controls.update();
    for (const a of state.agents) updateAgent(a, dt);
    updateFlows(dt); updateTrucks(dt);
    for (const f of state.anim) f(T);
    if (atlas.dirty && performance.now() - atlas.last > 700) { atlas.dirty = false; atlas.last = performance.now(); atlas.tex.needsUpdate = true; }
    renderer.setViewport(0, 0, container.clientWidth, container.clientHeight); renderer.setScissorTest(false);
    renderer.render(scene, camera); labelRenderer.render(scene, camera);
    if (miniRect && miniRect.width > 0) {
      camMarker.position.set(controls.target.x, 12, controls.target.z);
      const H = container.clientHeight;
      renderer.setScissorTest(true);
      renderer.setScissor(miniRect.left, H - miniRect.bottom, miniRect.width, miniRect.height);
      renderer.setViewport(miniRect.left, H - miniRect.bottom, miniRect.width, miniRect.height);
      const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      renderer.render(scene, miniCam); renderer.shadowMap.autoUpdate = sh;
      renderer.setScissorTest(false);
    }
    frames++; fpsAcc += raw; agentsAcc += raw;
    if (agentsAcc > .35) { agentsAcc = 0; onAgents && onAgents(state.agents); }
    if (fpsAcc > 1) {
      onStats && onStats({ fps: Math.round(frames / fpsAcc), boxes: state.inst.length, moving: state.flows.length, picked: state.picked, shipped: state.shipped, restocked: state.restocked, draw: renderer.info.render.calls });
      frames = 0; fpsAcc = 0;
    }
  }

  return {
    async init(products, opts = {}) {
      if (opts.dayMode) state.dayMode = opts.dayMode;
      build(products); initAgents(); resize();
      const v = homeView();
      if (mode === '3d') { controls.target.copy(v.target); camera.position.copy(v.target.clone().add(new THREE.Vector3(40, 210, 190))); flyTo(v.target, v.pos, null, false, 2.8); }
      else home(true);
      loop();
    },
    rebuild(products) {
      deselect(); clearHighlights();
      state.flows.forEach(f => { dynamicG.remove(f.mesh); f.mesh.geometry.dispose(); }); state.flows = [];
      build(products);
      for (const a of state.agents) {
        a.queue = []; a.sitting = false; if (a.mesh.userData.parts.rig) poseSit(a.mesh, 0);
        if (a.kind === 'worker' && state.sectorInfo[a.sector]) a.mesh.position.set(state.XL, 0, state.sectorInfo[a.sector].aisles[0]);
        if (a.kind === 'boss' && state.meeting) a.mesh.position.copy(state.meeting.seats[a.id === 'CW' ? 0 : 5].pos);
        if (a.kind === 'forklift') { a.mesh.position.set(state.XCORR, 0, state.ZLANE); a.mesh.userData.parts.load.visible = false; }
        if (a.kind !== 'forklift') carryProduct(a, null);
      }
    },
    setMode, nav, home: () => home(),
    setSpeed(s) { state.speed = s; },
    setDayNight(m) { state.dayMode = m === 'day' ? 'day' : 'night'; applyDayNight(); },
    get dayMode() { return state.dayMode; },
    toggleLabels(on) { state.showAll = on; showLabelFor(state.labelAgent); },
    focusSector(id) {
      const i = state.sectorInfo[id]; if (!i) return; highlight([]); state.follow = null;
      const t = new THREE.Vector3(state.L / 2, 1, i.cz);
      if (mode === '2d') flyTo(t, null, 2.2); else flyTo(t, t.clone().add(new THREE.Vector3(-state.L * .3, 17, 21)));
    },
    focusBrand(sector, brand) {
      const ids = (state.bySector[sector] || []).filter(p => p.brand === brand).map(p => p.id); highlight(ids); state.follow = null;
      const s = state.slots.get(ids[0]); if (!s) return;
      const t = s.pos.clone(); t.y = 2.4;
      if (mode === '2d') flyTo(new THREE.Vector3(t.x, 0, t.z), null, 4); else flyTo(t, new THREE.Vector3(t.x - 7, 7.5, s.aisleZ + (s.f > 0 ? 8 : -8)));
    },
    selectProduct, deselect: () => { deselect(); clearHighlights(); },
    focusAgent(id) { const a = state.agents.find(x => x.id === id); if (a) selectAgent(a, true); },
    ship(p, qty = 1) {
      const s = state.slots.get(p.id); if (!s) return;
      for (let i = 0; i < Math.min(qty, 6); i++) setTimeout(() => flowBox(state.paths.ship(s.aisleZ), p, true), i * 600);
      highlightBlink(s);
    },
    pause(v) { paused = v; if (!v) clock.getDelta(); },
    resize, get agents() { return state.agents; }, get state() { return state; }, get camera() { return camera; }, get canvas() { return renderer.domElement; },
  };
}
