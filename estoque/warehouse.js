// Galpão 3D da Buy Club, no estilo de um centro de distribuição real:
// prédio com paredes e docas, porta-paletes altos por setor, esteiras de rolos,
// recebimento, expedição, empilhadeira, AGVs, robô paletizador e equipe trabalhando.
import * as THREE from './vendor/three-bundle.min.js';

const BAY_L = 2.7, LEVELS = 5, PER_LEVEL = 3, SLOTS_PER_BAY = LEVELS * PER_LEVEL;
const LEVEL_H = 1.0, RACK_D = 1.1, AISLE = 2.6, BACK_GAP = .45, SECTOR_GAP = 1.4;
const RACK_H = LEVELS * LEVEL_H + .45;
const BELT_Y = .82, BELT_SPEED = 1.15;
const CARDBOARD = 0xc79a62;
const FILL = .42; // ocupação máxima das prateleiras: poucas caixas, galpão "respirando"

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

// ================= Main =================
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

  const BG = 0x0d1117;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 140, 320);
  scene.add(new THREE.HemisphereLight(0xd6e2ff, 0x1a1f29, 1.25));
  scene.add(new THREE.AmbientLight(0xffffff, .18));
  const sun = new THREE.DirectionalLight(0xffffff, 1.55);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target);

  const persp = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, .3, 700);
  const ortho = new THREE.OrthographicCamera(-50, 50, 30, -30, .1, 400); ortho.up.set(0, 0, -1);
  const miniCam = new THREE.OrthographicCamera(-50, 50, 30, -30, .1, 400); miniCam.up.set(0, 0, -1); miniCam.layers.enable(1);
  let camera = persp, mode = '3d';
  let controls = new THREE.OrbitControls(persp, renderer.domElement);
  setupControls(controls);
  function setupControls(c) {
    c.enableDamping = true; c.dampingFactor = .07; c.rotateSpeed = .55; c.panSpeed = .9; c.zoomSpeed = 1.1;
    c.maxPolarAngle = Math.PI * .46; c.minDistance = 2.5; c.maxDistance = 190;
    c.zoomToCursor = true; c.screenSpacePanning = false;
    c.addEventListener('start', () => { tw.active = false; if (state.follow) state.follow = null; });
  }

  const world = new THREE.Group(); scene.add(world);
  const staticG = new THREE.Group(); world.add(staticG);
  const dynamicG = new THREE.Group(); world.add(dynamicG);

  const state = {
    products: [], bySector: {}, slots: new Map(), boxes: [], sectorInfo: {}, frontMats: new Map(),
    flows: [], belts: [], agents: [], anim: [], speed: 1, selected: null, highlights: [],
    shipped: 0, picked: 0, restocked: 0, follow: null, labelAgent: null, showAll: false, L: 0,
  };

  const rng = seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  function clearGroup(g) {
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    while (g.children.length) g.remove(g.children[0]);
  }

  // ---------- Build ----------
  function build(products) {
    clearGroup(staticG);
    state.products = products; state.slots.clear(); state.boxes = []; state.sectorInfo = {}; state.frontMats.clear();
    state.belts = []; state.anim = [];
    state.bySector = Object.fromEntries(SECTORS.map(s => [s.id, products.filter(p => p.sector === s.id).sort((a, b) => (a.brand || '').localeCompare(b.brand || '', 'pt') || a.name.localeCompare(b.name, 'pt'))]));

    const maxN = Math.max(1, ...SECTORS.map(s => state.bySector[s.id].length));
    const bays = Math.max(14, Math.min(18, Math.ceil(maxN / (2 * SLOTS_PER_BAY * FILL))));
    const L = bays * BAY_L; state.L = L;

    // ---- rack rows, slots and product positions ----
    let z = 0; const rows = [];
    for (const s of SECTORS) {
      const list = state.bySector[s.id];
      const pairs = Math.max(1, Math.ceil(list.length / (2 * bays * SLOTS_PER_BAY * FILL)));
      const info = { sector: s, z0: z, aisles: [], rows: [] };
      for (let k = 0; k < pairs; k++) {
        const zA = z + RACK_D / 2, aZ = z + RACK_D + AISLE / 2, zB = z + RACK_D + AISLE + RACK_D / 2;
        info.aisles.push(aZ);
        info.rows.push({ z: zA, f: 1, aisleZ: aZ }, { z: zB, f: -1, aisleZ: aZ });
        z += 2 * RACK_D + AISLE + (k < pairs - 1 ? BACK_GAP : 0);
      }
      info.z1 = z; info.cz = (info.z0 + info.z1) / 2;
      // all slots of this sector, bay by bay, shuffled inside each bay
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
      const bayBrands = new Map();
      list.forEach((p, i) => {
        const sl = slots[Math.min(C - 1, Math.floor((i + .5) * C / n))];
        const x = sl.b * BAY_L + BAY_L / 2 + (sl.j - 1) * .86;
        const pos = new THREE.Vector3(x, .17 + sl.l * LEVEL_H + .34, sl.row.z);
        state.slots.set(p.id, { pos, level: sl.l, sector: s.id, aisleZ: sl.row.aisleZ, f: sl.row.f, x });
        const key = sl.ri + '|' + sl.b;
        if (!bayBrands.has(key)) bayBrands.set(key, new Set());
        bayBrands.get(key).add(p.brand);
      });
      info.rows.forEach((row, ri) => rows.push({ ...row, sector: s, bays, brands: b => [...(bayBrands.get(ri + '|' + b) || [])], code: (b) => `${({ pep: 'PEP', kor: 'COR', cos: 'COS', perf: 'PRF' })[s.id] || s.id.toUpperCase()}${ri + 1}-${String(b + 1).padStart(2, '0')}` }));
      state.sectorInfo[s.id] = info;
      z += SECTOR_GAP;
    }
    const zR = z - SECTOR_GAP;
    const ZT = -4, ZLANE = zR + 2.1, ZC = zR + 4.9, ZW = ZC + 14.5;
    const XW0 = -11.5, XW1 = L + 8.5, XL = -.75, XCORR = L + 1.9, XRC = L + 5.2;
    Object.assign(state, { ZT, ZLANE, ZC, ZW, XW0, XW1, XL, XCORR, XRC, zR });
    state.bounds = { x0: XW0 - 18, x1: XW1 + 4, z0: ZT - 4, z1: ZW + 14 };
    Object.assign(state.bounds, { cx: (state.bounds.x0 + state.bounds.x1) / 2, cz: (state.bounds.z0 + state.bounds.z1) / 2, w: state.bounds.x1 - state.bounds.x0, d: state.bounds.z1 - state.bounds.z0 });
    state.content = { x0: XW0 - 10, x1: XW1, z0: ZT, z1: ZW + 6 };

    // ---- ground, yard and floor ----
    const yard = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: 0x0b0e13, roughness: 1 }));
    yard.rotation.x = -Math.PI / 2; yard.position.y = -.03; yard.receiveShadow = true; staticG.add(yard);
    const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(XW1 - XW0 + 40, ZW - ZT + 34), new THREE.MeshStandardMaterial({ color: 0x141820, roughness: 1 }));
    asphalt.rotation.x = -Math.PI / 2; asphalt.position.set((XW0 + XW1) / 2 - 6, -.02, (ZT + ZW) / 2 + 6); asphalt.receiveShadow = true; staticG.add(asphalt);
    const W = XW1 - XW0, D = ZW - ZT;
    const grid = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#1b2029'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(148,163,184,.08)'; g.lineWidth = 1;
      for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * w / 8 + .5, 0); g.lineTo(i * w / 8 + .5, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 8 + .5); g.lineTo(w, i * h / 8 + .5); g.stroke(); }
      g.strokeStyle = 'rgba(148,163,184,.2)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    }, { repeat: [W / 8, D / 8] });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: grid, roughness: .85, metalness: .05 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set((XW0 + XW1) / 2, 0, (ZT + ZW) / 2); floor.receiveShadow = true; staticG.add(floor);

    // painted lines
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xeab308, transparent: true, opacity: .8 });
    const wLine = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: .45 });
    const paint = (x0, z0, x1, z1, m = lineMat, t = .1) => {
      const len = Math.hypot(x1 - x0, z1 - z0); const p = new THREE.Mesh(new THREE.PlaneGeometry(len, t), m);
      p.rotation.x = -Math.PI / 2; p.rotation.z = -Math.atan2(z1 - z0, x1 - x0); p.position.set((x0 + x1) / 2, .012, (z0 + z1) / 2); staticG.add(p);
    };
    const rect = (x0, z0, x1, z1, m, t) => { paint(x0, z0, x1, z0, m, t); paint(x1, z0, x1, z1, m, t); paint(x1, z1, x0, z1, m, t); paint(x0, z1, x0, z0, m, t); };
    rect(-1.3, -.6, L + .6, zR + .6);
    paint(XW0 + 4, ZLANE - 1.1, XCORR + 1.1, ZLANE - 1.1); paint(XW0 + 4, ZLANE + 1.1, XRC - 1.1, ZLANE + 1.1);
    paint(XCORR + 1.1, ZT + 1, XCORR + 1.1, ZLANE - 1.1);
    rect(XW0 + .5, ZT + .5, XW1 - .5, ZW - .5, lineMat, .14);
    for (let x = 14; x < L - 12.5; x += 1.2) paint(x, ZC + 1.7, x + .6, ZC + 1.7, wLine, .08);
    // pedestrian crossing
    for (let i = 0; i < 6; i++) paint(XL - .4 + 0, ZLANE - 1 + i * .4, XL + .9, ZLANE - 1 + i * .4, wLine, .2);

    // ---- walls ----
    const wallM = new THREE.MeshStandardMaterial({ color: 0x323946, roughness: .92 });
    const capM = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: .7 });
    const wall = (x0, z0, x1, z1, h, y0 = 0) => {
      const len = Math.hypot(x1 - x0, z1 - z0); if (len < .05) return;
      const w = mesh(new THREE.BoxGeometry(len, h, .3), wallM, (x0 + x1) / 2, y0 + h / 2, (z0 + z1) / 2);
      w.rotation.y = -Math.atan2(z1 - z0, x1 - x0); w.receiveShadow = true; staticG.add(w);
      const c = mesh(new THREE.BoxGeometry(len, .08, .36), capM, w.position.x, y0 + h + .04, w.position.z, false); c.rotation.y = w.rotation.y; staticG.add(c);
    };
    const WH = 6.2;
    wall(XW0, ZT, XW1, ZT, WH);
    wall(XW1, ZT, XW1, ZW, WH);
    // left wall with dock doors at each aisle
    const aisleList = SECTORS.flatMap(s => state.sectorInfo[s.id].aisles.map(a => ({ z: a, s })));
    let zc = ZT;
    for (const a of aisleList) { wall(XW0, zc, XW0, a.z - 1.6, WH); wall(XW0, a.z - 1.6, XW0, a.z + 1.6, WH - 3.4, 3.4); zc = a.z + 1.6; }
    wall(XW0, zc, XW0, ZW, WH);
    // low front wall (cutaway) with receiving doors
    const infeedX = [1.6, 5.4, 9.2];
    let xc = XW0; for (const x of infeedX) { wall(xc, ZW, x - 1.5, ZW, 1.1); xc = x + 1.5; } wall(xc, ZW, XW1, ZW, 1.1);
    // pilasters + extinguishers
    const pilM = new THREE.MeshStandardMaterial({ color: 0x3d4554, roughness: .8 });
    for (let x = XW0 + 6; x < XW1 - 2; x += 8) { staticG.add(mesh(new THREE.BoxGeometry(.45, WH, .45), pilM, x, WH / 2, ZT + .3)); }
    for (let zz = ZT + 6; zz < ZW - 2; zz += 8) staticG.add(mesh(new THREE.BoxGeometry(.45, WH, .45), pilM, XW1 - .3, WH / 2, zz));
    for (let x = XW0 + 10; x < XW1 - 4; x += 16) { const e = makeExtinguisher(); e.position.set(x, 0, ZT + .3); staticG.add(e); }
    for (let zz = ZT + 10; zz < ZW - 3; zz += 14) { const e = makeExtinguisher(); e.rotation.y = -Math.PI / 2; e.position.set(XW1 - .3, 0, zz); staticG.add(e); }
    // big brand banner on back wall
    const banner = canvasTex(2048, 256, (g, w, h) => {
      g.fillStyle = '#111827'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f8fafc'; g.font = '800 150px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BUY CLUB · CENTRO DE DISTRIBUIÇÃO', w / 2, h / 2 + 6);
    });
    const bn = new THREE.Mesh(new THREE.PlaneGeometry(24, 3), new THREE.MeshBasicMaterial({ map: banner }));
    bn.position.set(L / 2, WH - 1.6, ZT + .17); staticG.add(bn);

    // ---- floor labels ----
    const label = (text, x, zz, w, h, color = '#e2e8f0', rotZ = 0, size = 190) => {
      const t = textPlane(text, { w, h, color, size, spacing: 22, alpha: .92 }); t.position.set(x, .03, zz); t.rotation.z = rotZ; staticG.add(t); return t;
    };
    label('EXPEDIÇÃO', XW0 + 2.0, (ZT + zR) / 2, 22, 2.6, '#e2e8f0', Math.PI / 2);
    label('REPOSIÇÃO', XRC + 1.9, (ZT + ZC) / 2, 18, 2.2, '#e2e8f0', -Math.PI / 2);
    label('ESTOQUE', (14 + L - 13) / 2, ZC + 3.4, 14, 2.4);
    label('RECEBIMENTO', -5.0, ZW - 4.2, 11, 1.7);

    // ---- sectors: aisle paint, overhead signs ----
    for (const s of SECTORS) {
      const info = state.sectorInfo[s.id];
      for (const aZ of info.aisles) {
        const tint = new THREE.Mesh(new THREE.PlaneGeometry(L, AISLE - .5), new THREE.MeshBasicMaterial({ color: s.color, transparent: true, opacity: .16, depthWrite: false }));
        tint.rotation.x = -Math.PI / 2; tint.position.set(L / 2, .014, aZ); staticG.add(tint);
        paint(0, aZ - AISLE / 2 + .25, L, aZ - AISLE / 2 + .25, new THREE.MeshBasicMaterial({ color: s.color }), .07);
        paint(0, aZ + AISLE / 2 - .25, L, aZ + AISLE / 2 - .25, new THREE.MeshBasicMaterial({ color: s.color }), .07);
        for (const x of [L * .22, L * .72]) label(s.name.toUpperCase(), x, aZ, 9, 1.2, s.color, 0, 150);
        const signTex = canvasTex(512, 160, (g, w, h) => {
          g.fillStyle = s.color; roundRect(g, 0, 0, w, h, 18); g.fill();
          g.fillStyle = '#fff'; g.font = '800 70px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.name.toUpperCase(), w / 2, h / 2 + 3);
        });
        for (const [x, ry] of [[-.25, -Math.PI / 2], [L + .25, Math.PI / 2]]) {
          const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .75), new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide }));
          sg.position.set(x, RACK_H + .25, aZ); sg.rotation.y = ry; staticG.add(sg);
          for (const dz of [-.9, .9]) staticG.add(mesh(new THREE.CylinderGeometry(.01, .01, .5, 4), darkMetal(), x, RACK_H + .85, aZ + dz, false));
        }
        for (const x of [-.45, L + .45]) for (const dz of [-AISLE / 2 + .15, AISLE / 2 - .15]) { const b = makeBollard(); b.position.set(x, 0, aZ + dz); staticG.add(b); }
      }
    }

    // ---- racks (instanced) ----
    const nUp = rows.length * (bays + 1) * 2, nBeam = rows.length * bays * LEVELS * 2, nDeck = rows.length * bays * LEVELS;
    const nBrace = rows.length * (bays + 1) * LEVELS;
    const upM = new THREE.InstancedMesh(new THREE.BoxGeometry(.08, RACK_H, .08), new THREE.MeshStandardMaterial({ color: 0x3b66e0, roughness: .45, metalness: .35, emissive: 0x0b1e5b, emissiveIntensity: .25 }), nUp);
    const beamM = new THREE.InstancedMesh(new THREE.BoxGeometry(BAY_L, .11, .06), new THREE.MeshStandardMaterial({ color: 0xa9b8d6, roughness: .45, metalness: .4 }), nBeam);
    const deckM = new THREE.InstancedMesh(new THREE.BoxGeometry(BAY_L - .08, .02, RACK_D), new THREE.MeshStandardMaterial({ color: 0x8796b0, roughness: .6, metalness: .3, transparent: true, opacity: .28, depthWrite: false }), nDeck);
    const braceLen = Math.hypot(RACK_D, LEVEL_H);
    const braceM = new THREE.InstancedMesh(new THREE.BoxGeometry(.03, .03, braceLen), new THREE.MeshStandardMaterial({ color: 0x5b7fe6, roughness: .5, metalness: .3 }), nBrace);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3();
    let iu = 0, ib = 0, id = 0, ir = 0;
    for (const r of rows) {
      for (let b = 0; b <= bays; b++) for (const dz of [-RACK_D / 2, RACK_D / 2]) { mtx.makeTranslation(b * BAY_L, RACK_H / 2, r.z + dz); upM.setMatrixAt(iu++, mtx); }
      for (let b = 0; b <= bays; b++) for (let l = 0; l < LEVELS; l++) {
        q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), (l % 2 ? 1 : -1) * Math.atan2(LEVEL_H, RACK_D));
        pv.set(b * BAY_L, .2 + l * LEVEL_H + LEVEL_H / 2, r.z); mtx.compose(pv, q, sc); braceM.setMatrixAt(ir++, mtx);
      }
      for (let b = 0; b < bays; b++) for (let l = 0; l < LEVELS; l++) {
        const y = .17 + l * LEVEL_H;
        for (const dz of [-RACK_D / 2, RACK_D / 2]) { mtx.makeTranslation(b * BAY_L + BAY_L / 2, y, r.z + dz); beamM.setMatrixAt(ib++, mtx); }
        mtx.makeTranslation(b * BAY_L + BAY_L / 2, y + .05, r.z); deckM.setMatrixAt(id++, mtx);
      }
    }
    [upM, beamM, braceM].forEach(m => { m.castShadow = true; m.receiveShadow = true; staticG.add(m); });
    deckM.receiveShadow = true; staticG.add(deckM);

    // bay signs (code + brands) facing the aisle
    for (const r of rows) for (let b = 0; b < bays; b++) {
      const brands = r.brands(b); if (!brands.length) continue;
      const txt = brands.join(' · ').toUpperCase(); const code = r.code(b);
      const tex = canvasTex(512, 84, (g, w, h) => {
        g.fillStyle = '#0f172a'; g.fillRect(0, 0, w, h);
        g.fillStyle = r.sector.color; g.fillRect(0, 0, 150, h);
        g.fillStyle = '#fff'; g.font = '800 30px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(code, 75, h / 2);
        let fs = 38; g.font = `800 ${fs}px Arial`;
        while (g.measureText(txt).width > w - 170 && fs > 16) { fs -= 2; g.font = `800 ${fs}px Arial`; }
        g.fillStyle = '#f8fafc'; g.textAlign = 'left'; g.fillText(txt, 162, h / 2 + 2);
      });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(BAY_L - .12, (BAY_L - .12) * 84 / 512), new THREE.MeshBasicMaterial({ map: tex }));
      sign.position.set(b * BAY_L + BAY_L / 2, RACK_H - .12, r.z + r.f * (RACK_D / 2 + .04));
      if (r.f < 0) sign.rotation.y = Math.PI;
      staticG.add(sign);
    }

    // product boxes (photo on both faces that look at the aisles + on top)
    const boxGeo = new THREE.BoxGeometry(.72, .6, .78);
    const card = cardboardMat();
    const sectorById = Object.fromEntries(SECTORS.map(s => [s.id, s]));
    for (const p of products) {
      const slot = state.slots.get(p.id); if (!slot) continue;
      const fm = frontMaterial(p, sectorById[p.sector]);
      const box = new THREE.Mesh(boxGeo, [card, card, card, card, fm, fm]);
      box.position.copy(slot.pos); box.castShadow = true; box.receiveShadow = true;
      box.userData = { product: p, kind: 'box' };
      staticG.add(box); state.boxes.push(box); slot.mesh = box;
    }

    // ---- conveyors ----
    // aisle conveyors to the shipping docks (left)
    for (const a of aisleList) conveyor(-1.25, a.z, XW0 + 3.3, a.z, { dir: -1 });
    conveyor(-2.2, ZC, XRC, ZC, { dir: -1 });
    conveyor(XRC, ZT + 1.2, XRC, ZC - .55, { dir: 1, along: 'z' });
    for (const x of infeedX) conveyor(x, ZW - .6, x, ZC + .55, { dir: -1, along: 'z' });
    state.paths = {
      ship: a => [new THREE.Vector3(-1.4, 0, a), new THREE.Vector3(XW0 + 3.3, 0, a), new THREE.Vector3(XW0 + .2, 0, a)],
      infeed: x => [new THREE.Vector3(x, 0, ZW - .7), new THREE.Vector3(x, 0, ZC), new THREE.Vector3(-2.1, 0, ZC)],
      repl: () => [new THREE.Vector3(XRC, 0, ZT + 1.3), new THREE.Vector3(XRC, 0, ZC), new THREE.Vector3(-2.1, 0, ZC)],
    };
    state.infeedX = infeedX; state.aisleList = aisleList;

    // palletizing robot + staging pallets for the forklift
    const robot = makeRobotArm(); robot.position.set(-3.7, 0, ZC - .95); staticG.add(robot);
    state.anim.push(t => {
      const k = (Math.sin(t * 1.25) + 1) / 2, P = robot.userData.parts;
      P.turn.rotation.y = -.4 + k * -2.1;
      P.a1.rotation.x = .25 + Math.sin(t * 2.5) * .15; P.a2.rotation.x = .55 - Math.sin(t * 2.5) * .25;
      P.wrist.rotation.x = -(P.a1.rotation.x + P.a2.rotation.x) + .0;
      P.held.visible = Math.sin(t * 1.25) < 0;
    });
    { const ps = makePalletStack(2); ps.position.set(-6.2, 0, ZC - .9); staticG.add(ps); }
    for (let i = 0; i < 3; i++) { const p = makePallet(); p.position.set(-8.5, i * .13, ZC - .9); staticG.add(p); }
    state.pickup = new THREE.Vector3(-4.1, 0, ZLANE);
    const staged = makePalletStack(2); staged.position.set(-5.7, 0, ZLANE); staticG.add(staged); state.staged = staged;
    // stretch wrapper
    const wrapper = new THREE.Group();
    wrapper.add(mesh(new THREE.CylinderGeometry(1.0, 1.0, .12, 28), darkMetal(), 0, .06, 0));
    wrapper.add(mesh(new THREE.BoxGeometry(.25, 2.4, .25), mat('wrapper', { color: 0x0ea5e9, roughness: .4 }), 1.2, 1.2, 0));
    { const ps = makePalletStack(3); ps.position.y = .12; wrapper.add(ps); }
    wrapper.position.set(-8.3, 0, ZLANE); staticG.add(wrapper);
    state.anim.push(t => { wrapper.children[2].rotation.y = t * .9; });

    // replenishment pallets at the right end of each aisle
    for (const a of aisleList) { const p = makePalletStack(1); p.position.set(L + 1.0, 0, a.z + AISLE / 2 - .7); p.rotation.y = Math.PI / 2; staticG.add(p); }

    // ---- shipping docks (left) ----
    state.trucks = [];
    aisleList.forEach((a, i) => {
      const lev = mesh(new THREE.BoxGeometry(1.6, .06, 2.4), metal(), XW0 + .9, .03, a.z, false); staticG.add(lev);
      stripes(XW0 + 2.0, a.z, 1.0, 2.8);
      const doorTex = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#0f172a'; g.fillRect(0, 0, w, h); g.fillStyle = '#facc15'; g.font = '800 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`DOCA ${String(i + 1).padStart(2, '0')}`, w / 2, h / 2 + 2); });
      const dsign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, .45), new THREE.MeshBasicMaterial({ map: doorTex, side: THREE.DoubleSide })); dsign.rotation.y = Math.PI / 2; dsign.position.set(XW0 + .2, 3.7, a.z); staticG.add(dsign);
      const door = mesh(new THREE.BoxGeometry(.08, 1.0, 3.1), mat('door', { color: 0x64748b, roughness: .6 }), XW0, 2.9, a.z); staticG.add(door);
      const t = makeTruck(i % 2 ? 0x0f172a : 0x1e3a8a); const baseX = XW0 - .45 - 4.2;
      t.position.set(baseX, 0, a.z); staticG.add(t);
      state.trucks.push({ mesh: t, baseX, phase: 'docked', t: 6 + i * 9 + Math.random() * 8 });
      for (let k = -1; k <= 1; k += 2) paint(XW0 - 14, a.z + k * 1.7, XW0 - .2, a.z + k * 1.7, wLine, .1);
    });
    // ---- receiving docks (front) ----
    infeedX.forEach((x, i) => {
      const t = makeTruck(0x334155); t.rotation.y = Math.PI / 2; t.position.set(x, 0, ZW + .45 + 4.2); staticG.add(t);
      stripes(x, ZW - 1.3, 2.8, 1.0);
      for (let k = 0; k < 2; k++) { const s = makePalletStack(2); s.position.set(x + 1.4 + k * 0, 0, ZW - 3.4 - k * 1.3); staticG.add(s); }
    });

    // ---- rooms (bottom right) ----
    const RZ0 = ZW - 7.6, RZ1 = ZW - .2;
    const rx = XW1 - .2;
    const rooms = [{ name: 'VESTIÁRIO', w: 5 }, { name: 'SALA DE REUNIÃO', w: 8.6, meet: true }, { name: 'SALA DE CONTROLE', w: 6.4 }];
    let rxe = rx; const roomRects = [];
    for (const r of rooms) { roomRects.unshift({ ...r, x0: rxe - r.w, x1: rxe }); rxe -= r.w; }
    for (const r of roomRects) buildRoom(r, RZ0, RZ1);
    // AGV loop
    state.agvs = [];
    const ax0 = 13.5, ax1 = roomRects[0].x0 - 2.5, az0 = ZC + 2.6, az1 = ZW - 1.6;
    if (ax1 - ax0 > 4) {
      const curve = new THREE.CatmullRomCurve3([[ax0, az0], [ax1, az0], [ax1, az1], [ax0, az1]].flatMap(([x, zz], i, arr) => {
        const [nx, nz] = arr[(i + 1) % arr.length]; return [new THREE.Vector3(x, 0, zz), new THREE.Vector3(x + (nx - x) * .5, 0, zz + (nz - zz) * .5)];
      }), true, 'centripetal');
      const len = curve.getLength();
      const pts = curve.getSpacedPoints(120).map(p => [p.x, p.z]);
      for (let i = 0; i < pts.length - 1; i += 2) paint(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: .35 }), .06);
      for (let i = 0; i < 2; i++) { const m = makeAGV(); staticG.add(m); state.agvs.push({ mesh: m, u: i * .5, curve, len }); }
    }
    // misc props
    for (const [x, zz] of [[XW0 + 1.2, ZW - 1.2], [XW1 - 1.2, ZT + 1.2], [-1.6, ZT + 1.0]]) { const p = makePlant(); p.position.set(x, 0, zz); staticG.add(p); }
    for (const x of [12, 12.9]) { const bin = mesh(new THREE.CylinderGeometry(.3, .26, .8, 14), mat('bin', { color: x > 12.5 ? 0x2563eb : 0x16a34a, roughness: .6 }), x, .4, ZW - .8); staticG.add(bin); }
    for (let i = 0; i < 4; i++) { const p = makePallet(); p.position.set(XW1 - 2.2, i * .13, ZT + 3.4); staticG.add(p); }
    for (let i = 0; i < 2; i++) { const s = makePalletStack(2 + i); s.position.set(XW1 - 2.2, 0, ZT + 5.2 + i * 1.4); staticG.add(s); }

    // axis bubbles around the building
    const bubble = (txt, x, zz) => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(.62, .7, 32), new THREE.MeshBasicMaterial({ color: 0x64748b })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, .02, zz); staticG.add(ring);
      const t = textPlane(txt, { w: 1.2, h: 1.2, size: 300, color: '#94a3b8', spacing: 0 }); t.position.set(x, .03, zz); staticG.add(t);
    };
    const nx = Math.floor(W / 8); for (let i = 0; i <= nx; i++) bubble(String(i + 1), XW0 + i * W / nx, ZT - 2.2);
    const nz = Math.floor(D / 8); for (let i = 0; i <= nz; i++) bubble(String.fromCharCode(65 + i), XW1 + 2.2, ZT + i * D / nz);

    // sun / shadows
    const s = sun.shadow.camera; const half = Math.max(W, D) / 2 + 12;
    s.left = -half; s.right = half; s.top = half; s.bottom = -half; s.near = 1; s.far = 260; s.updateProjectionMatrix();
    const cx = (XW0 + XW1) / 2, cz = (ZT + ZW) / 2;
    sun.target.position.set(cx, 0, cz); sun.position.set(cx - 35, 80, cz + 30);

    fitCameras();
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
      tv.position.set(x1 - .08, 1.55, mz); tv.rotation.y = Math.PI; staticG.add(tv);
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

  let rollerBase;
  function conveyor(x0, z0, x1, z1, { dir = 1 } = {}) {
    const len = Math.hypot(x1 - x0, z1 - z0); const g = new THREE.Group();
    g.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); g.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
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
    const legs = Math.max(2, Math.round(len / 1.5));
    for (let i = 0; i <= legs; i++) {
      const lx = -len / 2 + .1 + i * (len - .2) / legs;
      for (const dz of [-.4, .4]) { g.add(mesh(new THREE.BoxGeometry(.06, BELT_Y - .12, .06), darkMetal(), lx, (BELT_Y - .12) / 2, dz)); g.add(mesh(new THREE.BoxGeometry(.035, .14, .035), yellow(), lx, BELT_Y + .07, dz * 1.15, false)); }
      g.add(mesh(new THREE.BoxGeometry(.05, .05, .8), darkMetal(), lx, .25, 0, false));
    }
    staticG.add(g); state.belts.push({ tex, rate: dir * BELT_SPEED / .11 });
  }

  function frontMaterial(p, sector) {
    if (state.frontMats.has(p.id)) return state.frontMats.get(p.id);
    const tex = canvasTex(256, 224, (g, W, H) => drawBoxFront(g, W, H, p, sector, null));
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: .85 });
    state.frontMats.set(p.id, m);
    queueImage(imageUrl(p.image, 200), img => {
      if (!img) return;
      const c = tex.userData.canvas; drawBoxFront(c.getContext('2d'), c.width, c.height, p, sector, img); tex.needsUpdate = true;
    });
    return m;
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
    const target = new THREE.Vector3((c.x0 + c.x1) / 2 - cw * .03, 0, (c.z0 + c.z1) / 2 + cd * .02);
    const aspect = container.clientWidth / container.clientHeight;
    let pos;
    if (aspect < .9) { const dist = Math.max(cw * 1.0 / aspect, cd * 1.5); target.x += cw * .06; target.z -= cd * .1; pos = target.clone().add(new THREE.Vector3(-dist * .05, dist * .9, dist * .5)); }
    else { const dist = Math.max(cw * .9, cd * 1.45); pos = target.clone().add(new THREE.Vector3(-dist * .08, dist * .66, dist * .66)); }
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
      else { off.multiplyScalar(f); if (off.length() > 3 && off.length() < 190) camera.position.copy(controls.target).add(off); }
    }
  }
  function clampTarget() {
    const b = state.bounds; if (!b) return;
    const t = controls.target, cx = Math.min(b.x1, Math.max(b.x0, t.x)), cz = Math.min(b.z1, Math.max(b.z0, t.z));
    if (cx !== t.x || cz !== t.z) { const d = new THREE.Vector3(cx - t.x, 0, cz - t.z); t.add(d); camera.position.add(d); }
  }

  // ---------- Selection ----------
  const selBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.84, .72, .9)), new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
  selBox.visible = false; dynamicG.add(selBox);
  const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(.8, .68, .86));
  const hlMat = new THREE.LineBasicMaterial({ color: 0xf59e0b });
  function clearHighlights() { state.highlights.forEach(h => dynamicG.remove(h)); state.highlights = []; }
  function highlight(ids) {
    clearHighlights();
    for (const id of ids) { const s = state.slots.get(id); if (!s) continue; const l = new THREE.LineSegments(hlGeo, hlMat); l.position.copy(s.pos); dynamicG.add(l); state.highlights.push(l); }
  }
  function selectProduct(id, fly = true) {
    const s = state.slots.get(id); if (!s) return;
    showLabelFor(null); state.follow = null;
    selBox.position.copy(s.pos); selBox.visible = true; state.selected = { kind: 'box', id };
    if (fly) {
      const t = s.pos.clone();
      const pos = new THREE.Vector3(t.x - 2.2, Math.max(2.4, t.y + 1.2), s.aisleZ + (s.aisleZ > t.z ? 2.2 : -2.2) * 1);
      if (mode === '2d') flyTo(new THREE.Vector3(t.x, 0, t.z), null, 6); else flyTo(t, pos);
    }
    onSelect && onSelect({ kind: 'product', product: s.mesh.userData.product });
  }
  function deselect() { selBox.visible = false; state.selected = null; showLabelFor(null); state.follow = null; }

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
    if (p) { const s = SECTORS.find(x => x.id === p.sector); const fm = frontMaterial(p, s); c.add(mesh(new THREE.BoxGeometry(.42, .36, .4), [cardboardMat(), cardboardMat(), fm, cardboardMat(), fm, fm])); }
    c.visible = !!p;
  }
  function flowBox(path, p, special) {
    const card = cardboardMat();
    let m;
    if (p) { const s = SECTORS.find(q => q.id === p.sector); const fm = frontMaterial(p, s); m = new THREE.Mesh(new THREE.BoxGeometry(.5, .42, .46), [card, card, fm, card, fm, fm]); m.userData = { product: p, kind: 'belt' }; }
    else { m = new THREE.Mesh(new THREE.BoxGeometry(.5 + Math.random() * .15, .34 + Math.random() * .12, .44), card); }
    m.castShadow = true;
    const h = m.geometry.parameters.height;
    const pts = path.map(v => new THREE.Vector3(v.x, BELT_Y + h / 2 + .01, v.z));
    m.position.copy(pts[0]); dynamicG.add(m);
    if (special) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.58, .5, .54)), new THREE.LineBasicMaterial({ color: 0x22c55e })));
    const item = { mesh: m, pts, i: 1, product: p };
    state.flows.push(item);
    if (state.flows.length > 110) { const old = state.flows.shift(); dynamicG.remove(old.mesh); }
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
    if (!slot.mesh) return; const l = new THREE.LineSegments(hlGeo, new THREE.LineBasicMaterial({ color: 0x22c55e }));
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

  // ---------- Flows, trucks, AGVs ----------
  let spawnInfeed = 0, spawnRepl = 0;
  function updateFlows(dt) {
    for (const b of state.belts) b.tex.offset.x -= b.rate * dt * .5;
    spawnInfeed -= dt; spawnRepl -= dt;
    if (spawnInfeed <= 0 && state.paths) { spawnInfeed = 2.6 + Math.random() * 1.6; flowBox(state.paths.infeed(rnd(state.infeedX)), null); }
    if (spawnRepl <= 0 && state.paths) { spawnRepl = 3.4 + Math.random() * 2; flowBox(state.paths.repl(), null); }
    for (let i = state.flows.length - 1; i >= 0; i--) {
      const f = state.flows[i], m = f.mesh, tgt = f.pts[f.i];
      if (!tgt) { dynamicG.remove(m); state.flows.splice(i, 1); if (f.product) state.shipped++; continue; }
      tmpV.subVectors(tgt, m.position); const d = tmpV.length(), v = BELT_SPEED * dt;
      if (d <= v) { m.position.copy(tgt); f.i++; } else m.position.addScaledVector(tmpV.normalize(), v);
    }
  }
  function updateTrucks(dt) {
    for (const t of state.trucks || []) {
      t.t -= dt;
      if (t.phase === 'docked' && t.t <= 0) { t.phase = 'leaving'; t.t = 7; }
      else if (t.phase === 'leaving') { const k = 1 - t.t / 7; t.mesh.position.x = t.baseX - 40 * k * k; if (t.t <= 0) { t.phase = 'away'; t.t = 5; t.mesh.visible = false; } }
      else if (t.phase === 'away' && t.t <= 0) { t.phase = 'arriving'; t.t = 8; t.mesh.visible = true; }
      else if (t.phase === 'arriving') { const k = t.t / 8; t.mesh.position.x = t.baseX - 40 * k * k; if (t.t <= 0) { t.mesh.position.x = t.baseX; t.phase = 'docked'; t.t = 35 + Math.random() * 40; } }
    }
    for (const a of state.agvs || []) {
      a.u = (a.u + dt * 1.1 / a.len) % 1;
      const p = a.curve.getPointAt(a.u), tg = a.curve.getTangentAt(a.u);
      a.mesh.position.set(p.x, 0, p.z); a.mesh.rotation.y = Math.atan2(-tg.z, tg.x);
      a.mesh.userData.load.visible = a.u < .5;
    }
  }

  // ---------- Picking ----------
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); let downAt = null;
  renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const hit = pick(e);
    if (!hit) { deselect(); onSelect && onSelect(null); return; }
    if (hit.agent) { selBox.visible = false; state.selected = null; selectAgent(hit.agent, true); return; }
    if (hit.product) {
      if (hit.kind === 'box') selectProduct(hit.product.id, false);
      else { showLabelFor(null); onSelect && onSelect({ kind: 'product', product: hit.product, moving: true }); }
    }
  });
  renderer.domElement.addEventListener('dblclick', e => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const p = new THREE.Vector3(); if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p)) focusPoint(p, 1.1, .5);
  });
  renderer.domElement.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const h = pick(e); renderer.domElement.style.cursor = h ? 'pointer' : ''; });
  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const objs = [...state.boxes, ...state.flows.filter(f => f.product).map(f => f.mesh)];
    state.agents.forEach(a => a.mesh.traverse(o => { if (o.isMesh) objs.push(o); }));
    const hit = ray.intersectObjects(objs, false)[0]; if (!hit) return null;
    if (hit.object.userData.agent) return { agent: hit.object.userData.agent };
    return hit.object.userData;
  }
  function selectAgent(a, fly) {
    showLabelFor(a); state.follow = a;
    onSelect && onSelect({ kind: 'agent', agent: a });
    if (!fly) return;
    const p = a.mesh.position;
    if (a.kind === 'worker' && mode === '3d' && p.z < state.zR + .5 && p.x > -.5) {
      const t = new THREE.Vector3(p.x, 1.1, p.z); flyTo(t, new THREE.Vector3(p.x - 6.5, 5.2, p.z + .6));
    } else focusPoint(p, 1.0);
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
  camMarker.rotation.x = -Math.PI / 2; camMarker.position.y = 7; camMarker.layers.set(1); scene.add(camMarker);
  const lastFollow = new THREE.Vector3();
  let paused = false;
  function loop() {
    requestAnimationFrame(loop);
    const raw = Math.min(clock.getDelta(), .1);
    if (paused) return;
    const dt = raw * state.speed; T += dt;
    if (tw.active) {
      tw.t = Math.min(1, tw.t + raw / tw.dur); const k = ease(tw.t);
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
    renderer.setViewport(0, 0, container.clientWidth, container.clientHeight); renderer.setScissorTest(false);
    renderer.render(scene, camera); labelRenderer.render(scene, camera);
    if (miniRect && miniRect.width > 0) {
      camMarker.position.set(controls.target.x, 7, controls.target.z);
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
      onStats && onStats({ fps: Math.round(frames / fpsAcc), boxes: state.boxes.length, moving: state.flows.length, picked: state.picked, shipped: state.shipped, restocked: state.restocked, draw: renderer.info.render.calls });
      frames = 0; fpsAcc = 0;
    }
  }

  return {
    async init(products) {
      build(products); initAgents(); resize();
      // voo de abertura: de cima para a vista geral
      const v = homeView();
      if (mode === '3d') { controls.target.copy(v.target); camera.position.copy(v.target.clone().add(new THREE.Vector3(30, 150, 120))); flyTo(v.target, v.pos, null, false, 2.6); }
      else home(true);
      loop();
    },
    rebuild(products) {
      deselect(); clearHighlights();
      state.flows.forEach(f => dynamicG.remove(f.mesh)); state.flows = [];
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
    toggleLabels(on) { state.showAll = on; showLabelFor(state.labelAgent); },
    focusSector(id) {
      const i = state.sectorInfo[id]; if (!i) return; highlight([]); state.follow = null;
      const t = new THREE.Vector3(state.L / 2, 1, i.cz);
      if (mode === '2d') flyTo(t, null, 2.4); else flyTo(t, t.clone().add(new THREE.Vector3(-state.L * .35, 14, 16)));
    },
    focusBrand(sector, brand) {
      const ids = (state.bySector[sector] || []).filter(p => p.brand === brand).map(p => p.id); highlight(ids); state.follow = null;
      const s = state.slots.get(ids[0]); if (!s) return;
      const t = s.pos.clone(); t.y = 2.4;
      if (mode === '2d') flyTo(new THREE.Vector3(t.x, 0, t.z), null, 4); else flyTo(t, new THREE.Vector3(t.x - 6, 6.5, s.aisleZ + (s.f > 0 ? 7 : -7)));
    },
    selectProduct, deselect,
    focusAgent(id) { const a = state.agents.find(x => x.id === id); if (a) selectAgent(a, true); },
    ship(p, qty = 1) {
      const s = state.slots.get(p.id); if (!s) return;
      for (let i = 0; i < Math.min(qty, 6); i++) setTimeout(() => flowBox(state.paths.ship(s.aisleZ), p, true), i * 600);
      highlightBlink(s);
    },
    pause(v) { paused = v; if (!v) clock.getDelta(); },
    resize, get agents() { return state.agents; }, get state() { return state; },
  };
}
