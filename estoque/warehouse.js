// Galpão 3D da Buy Club, no estilo de um centro de distribuição real:
// prédio com paredes e docas, porta-paletes altos por setor, esteiras de rolos,
// recebimento, expedição, empilhadeira, AGVs, robô paletizador e equipe trabalhando.
import * as THREE from './vendor/three-bundle.min.js';

const BAY_L = 2.7, LEVELS = 10, PER_LEVEL = 3, SLOTS_PER_BAY = LEVELS * PER_LEVEL;
const LEVEL_H = 1.15, RACK_D = 1.1, AISLE = 2.6, BACK_GAP = .45, SECTOR_GAP = 1.4;
const RACK_H = LEVELS * LEVEL_H + .45;
const BELT_Y = .82, BELT_SPEED = .8;
// paleta única: aço claro, azul Buy Club, grafite, amarelo de segurança e papelão
const C = { steel: 0xdfe3e8, steel2: 0xb9c0c9, blue: 0x2563eb, dark: 0x1f2329, safety: 0xf5b80f, orange: 0xf59e0b, white: 0xf3f5f7 };
const CARDBOARD = 0xc79a62;
const FILL = .26; // ocupação das prateleiras: bem menos caixas que a referência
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

function textPlane(text, { w = 10, h = 2, color = '#475569', font = 800, size = 150, spacing = 18, alpha = .9, align = 'center', outline = false } = {}) {
  const pxW = 1024, pxH = Math.round(1024 * h / w);
  const tex = canvasTex(pxW, pxH, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    g.fillStyle = color; g.globalAlpha = alpha;
    let fs = Math.min(size, H * .8);
    g.font = `${font} ${fs}px "Plus Jakarta Sans", Arial, sans-serif`;
    if ('letterSpacing' in g) g.letterSpacing = spacing + 'px';
    while (g.measureText(text).width > W * (outline ? .9 : .96) && fs > 20) { fs -= 6; g.font = `${font} ${fs}px "Plus Jakarta Sans", Arial, sans-serif`; }
    g.textBaseline = 'middle'; g.textAlign = align;
    if (outline) { g.lineJoin = 'round'; g.lineWidth = Math.max(6, fs * .16); g.strokeStyle = '#05070a'; g.strokeText(text, align === 'center' ? W / 2 : 10, H / 2); }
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
const yellow = () => mat('yellow', { color: C.safety, roughness: .5 });
const glassM = () => M.glass || (M.glass = new THREE.MeshStandardMaterial({ color: 0x0b1220, metalness: .6, roughness: .12 }));
let cardTexC;
function cardboardMat() {
  cardTexC = cardTexC || canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = '#c99a62'; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(90,55,20,.10)'; for (let i = 0; i < 40; i++) c.fillRect(Math.random() * w, 0, 1, h);
    c.fillStyle = '#d9b07a'; c.fillRect(w / 2 - 9, 0, 18, h);
    c.fillStyle = 'rgba(80,50,20,.35)'; c.fillRect(0, 0, w, 2); c.fillRect(0, h - 2, w, 2); c.fillRect(0, 0, 2, h); c.fillRect(w - 2, 0, 2, h);
    c.fillStyle = '#f4f4f2'; c.fillRect(w - 38, h - 44, 28, 34); c.fillStyle = '#555'; for (let y = h - 40; y < h - 14; y += 5) c.fillRect(w - 35, y, 22, 1.5);
  });
  return mat('card', { map: cardTexC, color: 0xffffff, roughness: .9 });
}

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
function makeForklift(color = C.safety) {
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
  const load = new THREE.Group(); load.position.set(0, -.12, .58); forks.add(load);
  addSensors(g, 1.1, 1.0);
  const driver = makePerson({ shirt: 0x1f2937, vest: 0xff7a00, helmet: 0xfacc15, skin: SKINS[1] });
  poseSit(driver); driver.position.set(0, .5, -.3); g.add(driver);
  g.userData.parts = { forks, load, driver, beacon, lift: forks, liftDown: .12, liftUp: .42, reach: 1.48 };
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
function makeTruck(cabColor = 0x1d4ed8) {
  const g = new THREE.Group();
  const white = mat('twhite', { color: 0xf4f6f8, roughness: .4, metalness: .1 });
  const blue = mat('tblue', { color: 0x1f6fb5, roughness: .45 });
  const dark = darkMetal();
  truckSideTex = truckSideTex || canvasTex(1024, 320, (c, W, H) => {
    c.fillStyle = '#1f6fb5'; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 2; for (let x = 0; x < W; x += 22) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    c.fillStyle = '#ffffff'; c.font = 'italic 800 120px Arial'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText('Buy Club', W * .46, H / 2 - 16);
    c.font = '700 30px Arial'; c.fillText('LOGÍSTICA · ENTREGA EM TODO O BRASIL', W * .46, H / 2 + 66);
    c.strokeStyle = '#f59e0b'; c.lineWidth = 14; c.beginPath(); c.arc(W * .86, H / 2, 70, -1.2, 1.9); c.stroke();
  });
  const side = new THREE.MeshStandardMaterial({ map: truckSideTex, roughness: .5 });
  // trailer (rear at +4.2)
  // hollow trailer: open rear, dark interior, doors swung open against the sides
  const inner = mat('tinner', { color: 0x2a2f37, roughness: .85, side: THREE.BackSide });
  g.add(mesh(new THREE.BoxGeometry(8.84, 2.56, 2.36), inner, -.26, 2.52, 0, false));
  g.add(mesh(new THREE.BoxGeometry(8.9, .1, 2.5), mat('tfloor', { color: 0x3b4048, roughness: .9 }), -.25, 1.2, 0));
  g.add(mesh(new THREE.BoxGeometry(8.9, .12, 2.52), mat('troof', { color: 0xf4f6f8, roughness: .3, transparent: true, opacity: .22, depthWrite: false }), -.25, 3.86, 0, false));
  for (const z of [-1.23, 1.23]) { g.add(mesh(new THREE.BoxGeometry(8.9, 2.72, .05), [blue, blue, white, dark, side, side], -.25, 2.5, z)); }
  g.add(mesh(new THREE.BoxGeometry(.06, 2.72, 2.5), blue, -4.68, 2.5, 0));
  for (const z of [-1, 1]) { g.add(mesh(new THREE.BoxGeometry(.05, 2.7, .05), dark, 4.2, 2.5, z * 1.24, false)); g.add(mesh(new THREE.BoxGeometry(1.2, 2.6, .04), mat('tdoor', { color: 0xe5e7eb, roughness: .5 }), 3.62, 2.5, z * 1.29, false)); }
  g.add(mesh(new THREE.BoxGeometry(8.6, .2, 1.0), dark, -.3, 1.05, 0));
  for (const z of [-1.2, 1.2]) g.add(mesh(new THREE.BoxGeometry(5.4, .14, .05), mat('tguard', { color: 0x9ca3af, metalness: .5 }), -.6, .72, z, false));
  g.add(mesh(new THREE.BoxGeometry(.08, .2, 2.4), dark, 4.15, .7, 0, false));
  for (const x of [1.9, 2.9, 3.9 - 0.15]) for (const z of [-1.05, 1.05]) {
    const w = mesh(new THREE.CylinderGeometry(.48, .48, .34, 22), rubber(), x - .2, .48, z); w.rotation.x = Math.PI / 2; g.add(w);
    const h = mesh(new THREE.CylinderGeometry(.24, .24, .35, 14), metal(), x - .2, .48, z); h.rotation.x = Math.PI / 2; g.add(h);
  }
  // tractor (front at -x)
  const cab = mat('tcab', { color: 0xf8fafc, roughness: .35, metalness: .15 });
  const stripe = new THREE.MeshStandardMaterial({ color: cabColor, roughness: .4 });
  g.add(mesh(new THREE.BoxGeometry(6.0, .32, 1.0), dark, -6.0, .85, 0));
  g.add(mesh(new THREE.BoxGeometry(2.2, 2.55, 2.45), cab, -7.45, 2.15, 0));
  g.add(mesh(new THREE.BoxGeometry(2.0, .5, 2.4), cab, -7.35, 3.6, 0));
  g.add(mesh(new THREE.BoxGeometry(2.22, .35, 2.47), stripe, -7.45, 1.35, 0, false));
  g.add(mesh(new THREE.BoxGeometry(.05, 1.1, 2.15), glassM(), -8.56, 2.75, 0, false));
  for (const z of [-1.23, 1.23]) { g.add(mesh(new THREE.BoxGeometry(.9, .75, .02), glassM(), -7.8, 2.75, z, false)); g.add(mesh(new THREE.BoxGeometry(.12, .5, .08), dark, -8.65, 2.75, z * 1.1, false)); }
  g.add(mesh(new THREE.BoxGeometry(.1, .7, 1.7), dark, -8.56, 1.75, 0, false));
  g.add(mesh(new THREE.BoxGeometry(.25, .35, 2.5), dark, -8.55, .85, 0));
  { const t = mesh(new THREE.CylinderGeometry(.3, .3, 1.1, 16), metal(), -6.1, .85, 1.0); t.rotation.z = Math.PI / 2; g.add(t); }
  g.add(mesh(new THREE.BoxGeometry(1.2, .14, 1.3), dark, -5.2, 1.08, 0, false));
  const hl = mat('hlight', { color: 0xffffff, emissive: 0xfff3c4, emissiveIntensity: 1.2 });
  for (const z of [-.95, .95]) g.add(mesh(new THREE.BoxGeometry(.06, .16, .34), hl, -8.69, 1.05, z, false));
  const tl = mat('tlight', { color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1 });
  for (const z of [-1.05, 1.05]) g.add(mesh(new THREE.BoxGeometry(.05, .12, .26), tl, 4.24, .9, z, false));
  for (const x of [-7.6, -5.3, -4.4]) for (const z of [-1.08, 1.08]) {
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
let agvTexCache = {};
function makeAGV(n = 1) {
  const g = new THREE.Group();
  const black = mat('agvBlack', { color: 0x16181d, roughness: .55, metalness: .3 });
  g.add(mesh(new THREE.BoxGeometry(.9, .32, .8), black, -.35, .2, 0));
  g.add(mesh(new THREE.BoxGeometry(.32, 1.75, .74), black, -.62, 1.06, 0));
  g.add(mesh(new THREE.BoxGeometry(.12, .1, .12), black, -.7, 2.0, .22));
  const beacon = mesh(new THREE.SphereGeometry(.06, 10, 8), mat('agvBeacon', { color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 1.6 }), -.62, 1.99, -.2, false); g.add(beacon);
  const key = String(n);
  const tex = agvTexCache[key] || (agvTexCache[key] = canvasTex(128, 256, (c, w, h) => {
    c.fillStyle = '#16181d'; c.fillRect(0, 0, w, h); c.fillStyle = '#f8fafc'; c.fillRect(14, 10, w - 28, 92);
    c.fillStyle = '#0f172a'; c.textAlign = 'center'; c.font = '900 56px Arial'; c.fillText(String(n).padStart(2, '0'), w / 2, 66); c.font = '700 18px Arial'; c.fillText('AGV', w / 2, 92);
    c.fillStyle = '#3b82f6'; c.fillRect(w / 2 - 4, 120, 8, 110);
  }));
  const face = mesh(new THREE.PlaneGeometry(.6, 1.2), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .35 }), -.455, 1.25, 0, false); face.rotation.y = Math.PI / 2; g.add(face);
  for (const z of [-.24, .24]) g.add(mesh(new THREE.BoxGeometry(1.15, .05, .14), mat('agvFork', { color: 0x6b7280, metalness: .5, roughness: .35 }), .3, .12, z));
  for (const z of [-.32, .32]) { const w = mesh(new THREE.CylinderGeometry(.09, .09, .06, 12), rubber(), .78, .09, z); w.rotation.x = Math.PI / 2; g.add(w); }
  const zone = new THREE.Mesh(new THREE.CircleGeometry(1.25, 32), new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: .16, depthWrite: false }));
  zone.rotation.x = -Math.PI / 2; zone.position.y = .015; g.add(zone);
  const load = makePalletStack(2); load.position.set(.3, .1, 0); g.add(load);
  g.userData.load = load;
  return g;
}
function makeRobotArm() {
  const g = new THREE.Group();
  const yel = mat('robotY', { color: 0xf5b80f, roughness: .35, metalness: .2 });
  const grey = mat('robotG', { color: 0x4b5563, roughness: .6, metalness: .3 });
  const dark = mat('robotK', { color: 0x16181d, roughness: .5, metalness: .4 });
  const red = mat('robotR', { color: 0xe11d48, roughness: .35 });
  const ped = mat('robotPed', { color: 0x3f4550, roughness: .7, metalness: .2 });
  const cyl = (r, l, m, x, y, z, ax = 'x') => { const c = mesh(new THREE.CylinderGeometry(r, r, l, 18), m, x, y, z); if (ax === 'x') c.rotation.z = Math.PI / 2; else if (ax === 'z') c.rotation.x = Math.PI / 2; return c; };
  // stepped pedestal with electrical box
  g.add(mesh(new THREE.BoxGeometry(1.25, .06, 1.25), ped, 0, .03, 0));
  g.add(mesh(new THREE.BoxGeometry(1.0, .24, 1.0), ped, 0, .18, 0));
  g.add(mesh(new THREE.BoxGeometry(.62, .05, .62), grey, 0, .325, 0, false));
  { const bx = mesh(new THREE.BoxGeometry(.34, .2, .1), mat('robotPanel', { color: 0xeef0f2, roughness: .45 }), 0, .17, .54, false); g.add(bx);
    hazardTex = hazardTex || canvasTex(64, 64, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#facc15'; c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w - 4, h - 6); c.lineTo(4, h - 6); c.closePath(); c.fill(); c.strokeStyle = '#111'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#111'; c.font = '900 30px Arial'; c.textAlign = 'center'; c.fillText('!', w / 2, h - 14); });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(.11, .11), new THREE.MeshBasicMaterial({ map: hazardTex, transparent: true })); sg.position.set(0, .18, .592); g.add(sg); }
  const turn = new THREE.Group(); turn.position.y = .3; g.add(turn);
  turn.add(mesh(new THREE.CylinderGeometry(.36, .42, .2, 24), yel, 0, .1, 0));
  turn.add(mesh(new THREE.BoxGeometry(.5, .3, .56), yel, 0, .34, -.04));
  turn.add(cyl(.2, .62, yel, 0, .5, 0));
  turn.add(cyl(.12, .7, dark, 0, .5, 0));
  turn.add(cyl(.09, .14, red, .38, .5, 0)); turn.add(cyl(.09, .14, red, -.38, .5, 0));
  turn.add(cyl(.11, .3, grey, -.36, .36, -.22, 'x'));
  // parallelogram rear link on the turret
  const a1 = new THREE.Group(); a1.position.y = .5; turn.add(a1);
  a1.add(mesh(new THREE.BoxGeometry(.2, 1.3, .26), yel, .2, .65, 0));
  a1.add(mesh(new THREE.BoxGeometry(.2, 1.3, .26), yel, -.2, .65, 0));
  a1.add(mesh(new THREE.BoxGeometry(.06, 1.22, .08), dark, 0, .6, -.2));
  a1.add(cyl(.07, .5, dark, 0, 0, 0));
  const a2 = new THREE.Group(); a2.position.y = 1.3; a1.add(a2);
  a2.add(cyl(.18, .58, yel, 0, 0, 0)); a2.add(cyl(.11, .62, dark, 0, 0, 0)); a2.add(cyl(.08, .64, red, 0, 0, 0));
  a2.add(mesh(new THREE.BoxGeometry(.3, .3, .44), grey, 0, .02, -.3));
  a2.add(mesh(new THREE.BoxGeometry(.2, .22, 1.1), yel, 0, 0, .62));
  a2.add(mesh(new THREE.BoxGeometry(.08, .08, 1.12), yel, 0, .26, .58));
  a2.add(mesh(new THREE.BoxGeometry(.12, .34, .12), yel, 0, .13, .04));
  a2.add(cyl(.05, .2, dark, 0, .26, .04)); a2.add(cyl(.05, .2, dark, 0, .26, 1.14));
  const wrist = new THREE.Group(); wrist.position.z = 1.2; a2.add(wrist);
  wrist.add(mesh(new THREE.BoxGeometry(.24, .34, .24), yel, 0, .08, 0));
  wrist.add(cyl(.07, .28, dark, 0, .02, 0));
  wrist.add(cyl(.05, .1, red, 0, .22, 0, 'x'));
  wrist.add(mesh(new THREE.CylinderGeometry(.06, .06, .12, 12), grey, 0, -.12, 0));
  wrist.add(mesh(new THREE.BoxGeometry(.56, .05, .46), mat('robotGrip', { color: 0xd1d5db, metalness: .55, roughness: .3 }), 0, -.18, 0));
  for (const sx of [-.24, .24]) wrist.add(mesh(new THREE.BoxGeometry(.03, .1, .42), dark, sx, -.23, 0, false));
  const held = mesh(new THREE.BoxGeometry(.48, .36, .44), cardboardMat(), 0, -.39, 0); wrist.add(held);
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

// scanner portal over a belt (white frame, red light curtains, green lamp)
function makeScanGate() {
  const g = new THREE.Group();
  const white = mat('gateWhite', { color: 0xf1f5f9, roughness: .4, metalness: .2 });
  const red = mat('gateRed', { color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: .9 });
  for (const x of [-.62, .62]) { g.add(mesh(new THREE.BoxGeometry(.08, 2.1, .1), white, x, 1.05, 0)); g.add(mesh(new THREE.BoxGeometry(.02, 1.2, .04), red, x * .93, 1.25, 0, false)); g.add(mesh(new THREE.BoxGeometry(.18, .04, .22), white, x, .02, 0, false)); }
  g.add(mesh(new THREE.BoxGeometry(1.34, .1, .12), white, 0, 2.1, 0));
  g.add(mesh(new THREE.BoxGeometry(.14, .1, .1), mat('gateLamp', { color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.4 }), .55, 2.2, 0, false));
  g.add(mesh(new THREE.BoxGeometry(.1, .14, .06), mat('gateBox', { color: 0x1d4ed8, roughness: .5 }), -.62, .7, .07, false));
  return g;
}
// electrical cabinet: 4 grey doors with hazard triangles
let hazardTex;
function makeCabinet() {
  const g = new THREE.Group();
  hazardTex = hazardTex || canvasTex(64, 64, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#facc15'; c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w - 4, h - 6); c.lineTo(4, h - 6); c.closePath(); c.fill(); c.strokeStyle = '#111'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#111'; c.font = '900 30px Arial'; c.textAlign = 'center'; c.fillText('!', w / 2, h - 14); });
  const body = mat('cabBody', { color: 0xf1f3f5, roughness: .4, metalness: .15 });
  g.add(mesh(new THREE.BoxGeometry(2.4, 2.2, .6), body, 0, 1.18, 0)); g.add(mesh(new THREE.BoxGeometry(2.36, .08, .56), darkMetal(), 0, .04, 0, false));
  g.add(mesh(new THREE.BoxGeometry(2.44, .08, .64), mat('cabTop', { color: 0xdfe3e8, roughness: .5 }), 0, 2.3, 0, false));
  const sign = new THREE.MeshBasicMaterial({ map: hazardTex, transparent: true });
  for (let i = 0; i < 4; i++) {
    const x = -.9 + i * .6;
    if (i) g.add(mesh(new THREE.BoxGeometry(.01, 2.1, .01), darkMetal(), x - .3, 1.18, .305, false));
    g.add(mesh(new THREE.BoxGeometry(.03, .22, .03), darkMetal(), x + .22, 1.15, .315, false));
    const s = new THREE.Mesh(new THREE.PlaneGeometry(.18, .18), sign); s.position.set(x, 1.75, .302); g.add(s);
  }
  return g;
}
let doorTexCache;
function doorPanelTex() {
  return doorTexCache || (doorTexCache = canvasTex(64, 256, (c, w, h) => { c.fillStyle = '#d4d8de'; c.fillRect(0, 0, w, h); c.fillStyle = '#9aa1ab'; for (let y = 0; y < h; y += 32) c.fillRect(0, y, w, 3); c.fillStyle = '#1f2937'; c.fillRect(0, h - 10, w, 10); }));
}
let kioskScreenTex, monIconTex;
function makeKiosk() {
  const g = new THREE.Group();
  kioskScreenTex = kioskScreenTex || canvasTex(256, 160, (c, w, h) => {
    c.fillStyle = '#0b0d12'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff'; c.font = 'italic 800 44px Arial'; c.textAlign = 'center'; c.fillText('Buy Club', w / 2, h / 2 + 6);
    c.fillStyle = '#9ca3af'; c.font = '600 13px Arial'; c.fillText('ESTOQUE · TERMINAL', w / 2, h / 2 + 30);
  });
  const body = mat('kioskBody', { color: 0xc9cdd3, roughness: .5, metalness: .3 });
  const blk = mat('kioskBlk', { color: 0x15171c, roughness: .5 });
  const blue = mat('kioskBlue', { color: 0x1e5aa8, roughness: .4 });
  g.add(mesh(new THREE.BoxGeometry(.72, .04, .62), blk, 0, .02, 0));
  g.add(mesh(new THREE.BoxGeometry(.5, .95, .4), body, 0, .515, 0));
  for (const y of [.25, .8]) for (const x of [-.12, .12]) g.add(mesh(new THREE.BoxGeometry(.08, .03, .005), blk, x, y, .202, false));
  g.add(mesh(new THREE.BoxGeometry(.04, 1.5, .42), blue, .27, .78, 0));
  g.add(mesh(new THREE.BoxGeometry(.6, .06, .36), blk, 0, 1.02, .08));
  g.add(mesh(new THREE.BoxGeometry(.44, .015, .16), mat('kioskKeys', { color: 0x9ca3af, roughness: .6 }), -.02, 1.058, .1, false));
  const sc = new THREE.Group(); sc.position.set(0, 1.36, -.02); sc.rotation.x = -.32; g.add(sc);
  sc.add(mesh(new THREE.BoxGeometry(.6, .46, .06), blk, 0, 0, 0));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.52, .34), new THREE.MeshBasicMaterial({ map: kioskScreenTex })); scr.position.z = .031; sc.add(scr);
  return g;
}
function monitorIcon() {
  monIconTex = monIconTex || canvasTex(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.lineJoin = 'round';
    const draw = () => { c.strokeRect(18, 18, 92, 64); c.beginPath(); c.moveTo(64, 82); c.lineTo(64, 104); c.moveTo(40, 108); c.lineTo(88, 108); c.stroke(); };
    c.strokeStyle = '#000'; c.lineWidth = 18; draw(); c.strokeStyle = '#fff'; c.lineWidth = 9; draw();
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: monIconTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = .025; return m;
}
function boltLabel(text) {
  const tex = canvasTex(512, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.lineJoin = 'round';
    const bolt = () => { c.beginPath(); c.moveTo(40, 70); c.lineTo(150, 40); c.lineTo(120, 120); c.lineTo(200, 100); c.lineTo(110, 220); c.lineTo(135, 140); c.lineTo(50, 160); c.closePath(); };
    bolt(); c.strokeStyle = '#000'; c.lineWidth = 18; c.stroke(); c.fillStyle = '#fde047'; c.fill();
    c.font = '800 150px Arial'; c.textBaseline = 'middle'; c.lineWidth = 16; c.strokeStyle = '#000'; c.strokeText(text, 230, 135); c.fillStyle = '#fff'; c.fillText(text, 230, 135);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; return m;
}
let hazTapeTex;
function hazardTapeMat() {
  hazTapeTex = hazTapeTex || canvasTex(64, 16, (c, w, h) => { c.fillStyle = '#111'; c.fillRect(0, 0, w, h); c.fillStyle = '#facc15'; for (let x = -16; x < w + 16; x += 16) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 8, h); c.lineTo(x + 16, 0); c.lineTo(x + 8, 0); c.closePath(); c.fill(); } });
  return hazTapeTex;
}
function hazardLine(x0, z0, x1, z1, wdt = .14) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const t = hazardTapeMat().clone(); t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.repeat.set(len / .5, 1);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, wdt), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .9, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(-(z1 - z0), x1 - x0); m.position.set((x0 + x1) / 2, .022, (z0 + z1) / 2); return m;
}
function makeFenceGate() {
  const g = new THREE.Group(); const y = mat('fenceGateY', { color: 0xf5b80f, roughness: .4, metalness: .2 });
  for (const x of [-.5, 0, .5]) g.add(mesh(new THREE.BoxGeometry(.05, 1.9, .05), y, x, .95, 0));
  g.add(mesh(new THREE.BoxGeometry(1.05, .05, .05), y, 0, 1.88, 0)); g.add(mesh(new THREE.BoxGeometry(1.05, .05, .05), y, 0, .1, 0));
  g.add(mesh(new THREE.BoxGeometry(.3, .04, .08), y, 0, 1.0, .04));
  for (const x of [-.5, .5]) g.add(mesh(new THREE.BoxGeometry(.16, .02, .16), y, x, .01, 0, false));
  return g;
}

// ---------- v5 models: cranes, pallet movers, stands, safety equipment ----------
// safety sensors on every vehicle: blue warning spot on the floor ahead and red side halo lines
function addSensors(g, halfW, front) {
  const spotM = new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: .55, depthWrite: false });
  const spot = new THREE.Mesh(new THREE.CircleGeometry(.32, 24), spotM); spot.rotation.x = -Math.PI / 2; spot.position.set(0, .02, front + 2.0); g.add(spot);
  const haloM = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: .7, depthWrite: false });
  for (const x of [-1, 1]) { const h = new THREE.Mesh(new THREE.PlaneGeometry(.06, 2.2), haloM); h.rotation.x = -Math.PI / 2; h.position.set(x * (halfW + .55), .02, 0); g.add(h); }
  g.userData.sensors = { spot, front };
}
function setSensorDir(g, rev) { const s = g.userData.sensors; if (s) s.spot.position.z = rev ? -(s.front + 1.6) : s.front + 2.0; }

// stacker crane (2 columns): runs along x in its aisle, carriage up/down, telescopic forks along z
function makeCrane(H) {
  const g = new THREE.Group();
  const white = mat('craneWhite', { color: C.white, roughness: .4, metalness: .25 });
  const base = mat('craneBase', { color: 0x3a4048, roughness: .5, metalness: .4 });
  const blue = mat('craneBlue', { color: C.blue, roughness: .4, metalness: .2 });
  g.add(mesh(new THREE.BoxGeometry(3.0, .38, .5), base, 0, .32, 0));
  for (const x of [-1.25, 1.25]) { const w = mesh(new THREE.CylinderGeometry(.17, .17, .2, 16), rubber(), x, .17, 0); w.rotation.x = Math.PI / 2; g.add(w); }
  for (const x of [-1.38, 1.38]) g.add(mesh(new THREE.BoxGeometry(.26, .3, .42), blue, x, .66, 0));
  for (const x of [-.95, .95]) g.add(mesh(new THREE.BoxGeometry(.22, H - .5, .34), white, x, (H + .5) / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(2.3, .26, .4), white, 0, H + .1, 0));
  for (const x of [-.95, .95]) g.add(mesh(new THREE.BoxGeometry(.3, .12, .5), base, x, H + .3, 0, false));
  // ladder on the left column
  for (const z of [-.24, .24]) g.add(mesh(new THREE.BoxGeometry(.03, H - 1.2, .03), base, -1.12, H / 2 + .3, z, false));
  const cab = mesh(new THREE.BoxGeometry(.5, 1.3, .55), white, 1.3, 1.16, 0); g.add(cab);
  hazardTex = hazardTex || canvasTex(64, 64, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#facc15'; c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w - 4, h - 6); c.lineTo(4, h - 6); c.closePath(); c.fill(); c.strokeStyle = '#111'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#111'; c.font = '900 30px Arial'; c.textAlign = 'center'; c.fillText('!', w / 2, h - 14); });
  for (const z of [-.28, .28]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(.16, .16), new THREE.MeshBasicMaterial({ map: hazardTex, transparent: true })); s.position.set(1.3, 1.5, z * 1.01); s.rotation.y = z < 0 ? Math.PI : 0; g.add(s); }
  const lamp = mesh(new THREE.CylinderGeometry(.07, .07, .16, 12), new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.4 }), .6, H + .32, 0, false); g.add(lamp);
  // carriage: its origin is the fork top height
  const carriage = new THREE.Group(); g.add(carriage);
  carriage.add(mesh(new THREE.BoxGeometry(1.62, .16, .92), base, 0, -.2, 0));
  for (const x of [-.8, .8]) carriage.add(mesh(new THREE.BoxGeometry(.14, .7, .36), white, x, .05, 0));
  carriage.add(mesh(new THREE.BoxGeometry(.3, .22, .3), blue, .55, -.02, 0));
  const forks = new THREE.Group(); carriage.add(forks);
  const steel = mat('craneFork', { color: 0x9aa3ae, metalness: .6, roughness: .35 });
  for (const x of [-.3, .3]) { forks.add(mesh(new THREE.BoxGeometry(.13, .05, 1.1), steel, x, -.026, 0)); }
  const mid = mesh(new THREE.BoxGeometry(.5, .04, .9), steel, 0, -.09, 0, false); carriage.add(mid);
  const loadAt = new THREE.Group(); forks.add(loadAt);
  g.userData.parts = { carriage, forks, mid, loadAt, lamp };
  return g;
}

// ride-on electric pallet jack with an operator on the platform (forks forward = +z)
function makePalletJack() {
  const g = new THREE.Group();
  const body = mat('jackBody', { color: C.safety, roughness: .45 });
  const dark = mat('jackDark', { color: 0x2b3038, roughness: .6 });
  g.add(mesh(new THREE.BoxGeometry(.82, .85, .55), body, 0, .52, -.3));
  g.add(mesh(new THREE.BoxGeometry(.84, .08, .57), dark, 0, .98, -.3, false));
  g.add(mesh(new THREE.BoxGeometry(.74, .08, .55), dark, 0, .12, -.86));
  for (const x of [-.36, .36]) g.add(mesh(new THREE.BoxGeometry(.04, .9, .04), dark, x, .6, -1.1, false));
  g.add(mesh(new THREE.BoxGeometry(.76, .04, .04), dark, 0, 1.04, -1.1, false));
  const tiller = mesh(new THREE.CylinderGeometry(.03, .03, .55, 8), dark, 0, 1.15, -.5, false); tiller.rotation.x = .5; g.add(tiller);
  g.add(mesh(new THREE.BoxGeometry(.36, .06, .08), dark, 0, 1.4, -.62, false));
  for (const x of [-.3, .3]) { const w = mesh(new THREE.CylinderGeometry(.12, .12, .1, 14), rubber(), x, .12, -.3); w.rotation.z = Math.PI / 2; g.add(w); }
  const beacon = mesh(new THREE.SphereGeometry(.06, 10, 8), new THREE.MeshStandardMaterial({ color: 0xff8a00, emissive: 0xff7a00, emissiveIntensity: 1.5 }), .3, 1.06, -.1, false); g.add(beacon);
  g.add(mesh(new THREE.CylinderGeometry(.05, .05, .06, 12), dark, -.3, 1.03, -.12, false)); // lidar / sensor
  const lift = new THREE.Group(); lift.position.set(0, 0, .02); g.add(lift);
  const steel = mat('jackFork', { color: 0x6b7280, metalness: .5, roughness: .4 });
  lift.add(mesh(new THREE.BoxGeometry(.7, .3, .06), steel, 0, .2, 0));
  for (const x of [-.28, .28]) { lift.add(mesh(new THREE.BoxGeometry(.16, .06, 1.15), steel, x, .04, .6)); const w = mesh(new THREE.CylinderGeometry(.04, .04, .12, 8), rubber(), x, .04, 1.1); w.rotation.z = Math.PI / 2; lift.add(w); }
  const load = new THREE.Group(); load.position.set(0, 0, .93); lift.add(load);
  const op = makePerson({ shirt: 0x1f2937, vest: C.orange, helmet: 0xf8fafc, skin: SKINS[2], pants: 0x27303f });
  op.position.set(0, .16, -.86); g.add(op);
  addSensors(g, .45, 1.2);
  g.userData.parts = { lift, load, beacon, liftDown: 0, liftUp: .09, reach: .95, op };
  return g;
}

// compact AGV: drives under a pallet stand and lifts the pallet on its top deck
function makeAgvTurntable() {
  const g = new THREE.Group();
  const white = mat('agvWhite', { color: C.white, roughness: .4 });
  const black = mat('agvBlack', { color: 0x16181d, roughness: .55, metalness: .3 });
  g.add(mesh(new THREE.BoxGeometry(.96, .14, .84), black, 0, .09, 0));
  g.add(mesh(new THREE.BoxGeometry(.94, .12, .82), white, 0, .22, 0));
  const led = mat('agvLed', { color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 1.6 });
  for (const z of [-.42, .42]) g.add(mesh(new THREE.BoxGeometry(.8, .03, .01), led, 0, .2, z, false));
  g.add(mesh(new THREE.CylinderGeometry(.05, .05, .05, 12), black, .38, .3, .34, false));
  const lift = new THREE.Group(); lift.position.y = .3; g.add(lift);
  lift.add(mesh(new THREE.CylinderGeometry(.36, .36, .04, 28), black, 0, .0, 0));
  const load = new THREE.Group(); load.position.y = .12; lift.add(load);
  const zone = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: .13, depthWrite: false }));
  zone.rotation.x = -Math.PI / 2; zone.position.y = .016; g.add(zone);
  g.userData.parts = { lift, load, liftDown: .3, liftUp: .44, reach: 0, zone };
  return g;
}
// slim fork AGV: mast at the back, forks forward, red safety field drawn on the floor ahead
let agvPlate = {};
function makeAgvSlim(n) {
  const g = new THREE.Group();
  const black = mat('agvBlack', { color: 0x16181d, roughness: .55, metalness: .3 });
  g.add(mesh(new THREE.BoxGeometry(.82, .34, .62), black, 0, .2, -.55));
  g.add(mesh(new THREE.BoxGeometry(.72, 1.75, .26), black, 0, 1.08, -.78));
  const tex = agvPlate[n] || (agvPlate[n] = canvasTex(128, 256, (c, w, h) => {
    c.fillStyle = '#16181d'; c.fillRect(0, 0, w, h); c.fillStyle = '#f8fafc'; c.fillRect(14, 10, w - 28, 92);
    c.fillStyle = '#0f172a'; c.textAlign = 'center'; c.font = '900 56px Arial'; c.fillText(String(n).padStart(2, '0'), w / 2, 66); c.font = '700 18px Arial'; c.fillText('AGV', w / 2, 92);
    c.fillStyle = '#3b82f6'; c.fillRect(w / 2 - 4, 120, 8, 110);
  }));
  const face = mesh(new THREE.PlaneGeometry(.56, 1.12), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .35 }), 0, 1.2, -.915, false); face.rotation.y = Math.PI; g.add(face);
  const beacon = mesh(new THREE.SphereGeometry(.06, 10, 8), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 1.6 }), .22, 2.0, -.78, false); g.add(beacon);
  g.add(mesh(new THREE.CylinderGeometry(.06, .06, .07, 12), black, -.2, 2.0, -.78, false));
  const lift = new THREE.Group(); lift.position.set(0, .08, -.3); g.add(lift);
  const steel = mat('agvFork', { color: 0x6b7280, metalness: .5, roughness: .35 });
  lift.add(mesh(new THREE.BoxGeometry(.72, .5, .05), steel, 0, .25, 0));
  for (const x of [-.26, .26]) lift.add(mesh(new THREE.BoxGeometry(.14, .05, 1.2), steel, x, .0, .62));
  const load = new THREE.Group(); load.position.set(0, -.08, 1.25); lift.add(load);
  const field = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.0), new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: .15, depthWrite: false }));
  field.rotation.x = -Math.PI / 2; field.position.set(0, .016, 2.2); g.add(field);
  g.userData.parts = { lift, load, beacon, liftDown: .08, liftUp: .3, reach: .95, field };
  return g;
}
function makeStand() {
  const g = new THREE.Group(); const m = mat('standM', { color: C.steel2, metalness: .4, roughness: .45 });
  for (const x of [-.56, .56]) for (const z of [-.62, .62]) g.add(mesh(new THREE.BoxGeometry(.07, .42, .07), m, x, .21, z));
  for (const x of [-.5, .5]) g.add(mesh(new THREE.BoxGeometry(.1, .04, 1.3), m, x, .4, 0));
  return g;
}
// pallet with individually tracked cases (2 x 2 per layer); forward of the pallet = +z
const CASE = { w: .48, h: .36, d: .44 };
function caseSlot(i) { const l = Math.floor(i / 4), k = i % 4; return new THREE.Vector3((k % 2 ? .25 : -.25), .13 + CASE.h / 2 + l * (CASE.h + .01), (k < 2 ? -.27 : .27)); }
const caseGeo = new THREE.BoxGeometry(CASE.w, CASE.h, CASE.d);
function makeCaseLoad(n) {
  const g = new THREE.Group();
  const p = makePallet(); p.rotation.y = Math.PI / 2; g.add(p);
  g.userData.cases = [];
  for (let i = 0; i < n; i++) { const c = new THREE.Mesh(caseGeo, cardboardMat()); c.castShadow = true; c.position.copy(caseSlot(i)); g.add(c); g.userData.cases.push(c); }
  return g;
}

// ---------- safety equipment ----------
function makeHydrant() {
  const g = new THREE.Group(); const red = mat('hydRed', { color: 0xc81e1e, roughness: .45 });
  g.add(mesh(new THREE.BoxGeometry(.8, 1.0, .25), red, 0, 1.25, 0));
  g.add(mesh(new THREE.BoxGeometry(.66, .78, .02), mat('hydGlass', { color: 0xfca5a5, roughness: .1, transparent: true, opacity: .55 }), 0, 1.25, .13, false));
  const reel = mesh(new THREE.TorusGeometry(.2, .06, 8, 18), mat('hose', { color: 0xb91c1c, roughness: .6 }), 0, 1.25, .05, false); g.add(reel);
  const t = canvasTex(128, 48, (c, w, h) => { c.fillStyle = '#c81e1e'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '800 24px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HIDRANTE', w / 2, h / 2 + 1); });
  const s = mesh(new THREE.PlaneGeometry(.6, .22), new THREE.MeshBasicMaterial({ map: t }), 0, 1.95, .01, false); g.add(s);
  return g;
}
function makeExitSign() {
  const t = canvasTex(256, 96, (c, w, h) => { c.fillStyle = '#16a34a'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '900 44px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SAÍDA  ➜', w / 2, h / 2 + 2); });
  const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 1.0, side: THREE.DoubleSide });
  return mesh(new THREE.BoxGeometry(.9, .34, .06), m, 0, 0, 0, false);
}
function makeExitDoor() {
  const g = new THREE.Group(); const fr = mat('exitFrame', { color: 0x334155, roughness: .5 });
  g.add(mesh(new THREE.BoxGeometry(1.8, 2.3, .08), mat('exitDoor', { color: 0x9ca3af, roughness: .45, metalness: .3 }), 0, 1.15, 0));
  g.add(mesh(new THREE.BoxGeometry(2.0, .12, .14), fr, 0, 2.36, 0));
  for (const x of [-.95, .95]) g.add(mesh(new THREE.BoxGeometry(.1, 2.4, .14), fr, x, 1.2, 0));
  g.add(mesh(new THREE.BoxGeometry(1.4, .06, .08), mat('panicBar', { color: 0xd1d5db, metalness: .6 }), 0, 1.05, .08, false));
  const s = makeExitSign(); s.position.set(0, 2.75, .05); g.add(s);
  return g;
}
function makeFirstAid() {
  const g = new THREE.Group();
  const t = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#f8fafc'; c.fillRect(0, 0, w, h); c.fillStyle = '#16a34a'; c.fillRect(w / 2 - 14, 22, 28, 84); c.fillRect(22, h / 2 - 14, 84, 28); });
  g.add(mesh(new THREE.BoxGeometry(.6, .6, .2), [mat('aidBox', { color: 0xf8fafc }), mat('aidBox', { color: 0xf8fafc }), mat('aidBox', { color: 0xf8fafc }), mat('aidBox', { color: 0xf8fafc }), new THREE.MeshStandardMaterial({ map: t }), mat('aidBox', { color: 0xf8fafc })], 0, 1.5, 0));
  // eye-wash station next to it
  const pipe = mat('eyePipe', { color: 0x16a34a, roughness: .4 });
  g.add(mesh(new THREE.CylinderGeometry(.04, .04, 1.1, 10), pipe, .7, .55, .1));
  g.add(mesh(new THREE.CylinderGeometry(.16, .12, .08, 16), mat('eyeBowl', { color: 0xfacc15 }), .7, 1.12, .1));
  return g;
}
function makeMirror() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(.04, .04, 2.6, 8), mat('poleGrey', { color: 0x9ca3af, metalness: .5 }), 0, 1.3, 0));
  g.add(mesh(new THREE.CylinderGeometry(.32, .32, .06, 24), mat('mirFrame', { color: 0xef4444 }), 0, 2.6, .04, false).rotateX(Math.PI / 2));
  g.add(mesh(new THREE.SphereGeometry(.3, 20, 12, 0, Math.PI * 2, 0, .7), mat('mirror', { color: 0xdbeafe, metalness: 1, roughness: .05 }), 0, 2.6, .0, false).rotateX(Math.PI / 2));
  return g;
}
function makeSpeedSign(txt = '10') {
  const g = new THREE.Group();
  const t = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#fff'; c.beginPath(); c.arc(w / 2, h / 2, 60, 0, 7); c.fill(); c.lineWidth = 14; c.strokeStyle = '#dc2626'; c.beginPath(); c.arc(w / 2, h / 2, 54, 0, 7); c.stroke(); c.fillStyle = '#111'; c.font = '900 52px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, w / 2, h / 2 + 2); c.font = '700 14px Arial'; c.fillText('km/h', w / 2, h / 2 + 34); });
  g.add(mesh(new THREE.CylinderGeometry(.03, .03, 2.0, 8), mat('poleGrey', { color: 0x9ca3af, metalness: .5 }), 0, 1.0, 0));
  const s = new THREE.Mesh(new THREE.CircleGeometry(.3, 28), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); s.position.set(0, 2.15, .02); g.add(s);
  return g;
}
function makeEStop() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(.08, 1.1, .08), yellow(), 0, .55, 0));
  g.add(mesh(new THREE.BoxGeometry(.2, .2, .14), yellow(), 0, 1.15, 0));
  g.add(mesh(new THREE.CylinderGeometry(.06, .06, .05, 14), mat('estop', { color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: .5 }), 0, 1.15, .09, false).rotateX(Math.PI / 2));
  return g;
}
function makeLightCurtain() {
  const g = new THREE.Group(); const red = mat('lcRed', { color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.1 });
  for (const s of [-1, 1]) { g.add(mesh(new THREE.BoxGeometry(.07, 1.7, .07), yellow(), 0, .85, s * .62)); g.add(mesh(new THREE.BoxGeometry(.02, 1.4, .02), red, 0, .9, s * .58, false)); }
  return g;
}
function makeCharger() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(.6, 1.2, .4), mat('chgBody', { color: C.white, roughness: .45 }), 0, .6, 0));
  g.add(mesh(new THREE.BoxGeometry(.3, .12, .02), mat('chgLed', { color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.3 }), 0, .95, .21, false));
  const cable = mesh(new THREE.TorusGeometry(.22, .025, 6, 16, Math.PI), mat('cable', { color: 0x111827 }), 0, .55, .25, false); cable.rotation.z = Math.PI / 2; g.add(cable);
  return g;
}
function makePPE() {
  const g = new THREE.Group(); const fr = mat('ppeFrame', { color: 0x94a3b8, metalness: .4 });
  g.add(mesh(new THREE.BoxGeometry(1.4, 1.8, .4), mat('ppeBack', { color: 0x334155, roughness: .6 }), 0, .9, -.18));
  for (const y of [.5, 1.1, 1.6]) g.add(mesh(new THREE.BoxGeometry(1.4, .04, .4), fr, 0, y, 0, false));
  const helm = mat('helmet', { color: 0xf8fafc, roughness: .35 }), vest = mat('vestOr', { color: C.orange, roughness: .7 });
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.SphereGeometry(.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), helm, -.5 + i * .33, 1.62, 0, false));
  for (let i = 0; i < 3; i++) g.add(mesh(new THREE.BoxGeometry(.3, .45, .06), vest, -.4 + i * .4, .85, 0, false));
  const t = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#1d4ed8'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '800 26px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('USO OBRIGATÓRIO DE EPI', w / 2, h / 2 + 1); });
  const s = mesh(new THREE.PlaneGeometry(1.4, .35), new THREE.MeshBasicMaterial({ map: t }), 0, 2.05, .02, false); g.add(s);
  return g;
}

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
    c.enableDamping = true; c.dampingFactor = .085; c.rotateSpeed = .5; c.panSpeed = .85; c.zoomSpeed = .9;
    c.maxPolarAngle = Math.PI * .485; c.minDistance = 1.5; c.maxDistance = 330;
    c.zoomToCursor = true; c.screenSpacePanning = false;
    c.addEventListener('start', () => { tw.active = false; });
  }

  const world = new THREE.Group(); scene.add(world);
  const staticG = new THREE.Group(); world.add(staticG);
  const dynamicG = new THREE.Group(); world.add(dynamicG);

  const state = {
    products: [], bySector: {}, slots: new Map(), inst: [], sectorInfo: {}, frontMats: new Map(), cellOf: new Map(),
    flows: [], belts: [], agents: [], anim: [], speed: 1, selected: null, highlights: [], pickables: [],
    glow: [], nightLights: [], robots: [], cranes: [], stations: [], movers: [], docks: [], locks: {}, shipQ: [], dayMode: 'night',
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
  function productMesh(w, h, d, p) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cardboardMat()); m.castShadow = true; return m; }
  // ---------- Build ----------
  let boxMesh = null;
  const nn = n => String(n).padStart(2, '0');
  function build(products) {
    clearGroup(staticG);
    Object.assign(state, { products, inst: [], sectorInfo: {}, belts: [], anim: [], pickables: [], glow: [], nightLights: [], robots: [], cranes: [], stations: [], movers: [], docks: [], locks: {}, robotCount: {}, shipQ: [] });
    state.slots.clear();
    state.bySector = Object.fromEntries(SECTORS.map(s => [s.id, products.filter(p => p.sector === s.id).sort((a, b) => (a.brand || '').localeCompare(b.brand || '', 'pt') || a.name.localeCompare(b.name, 'pt'))]));

    const bays = BAYS, L = bays * BAY_L; state.L = L;

    // ---- rack rows, slots and pallets (each product appears in a few pallets) ----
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
      const CAP = slots.length, n = list.length;
      const nb = n ? Math.min(CAP, Math.max(n, Math.round(CAP * FILL))) : 0;
      const bayBrands = new Map(), rowCount = new Array(info.rows.length).fill(0);
      for (let i = 0; i < nb; i++) {
        const p = list[Math.floor(i * n / nb)];
        const sl = slots[Math.min(CAP - 1, Math.floor((i + .5) * CAP / nb))];
        const x = sl.b * BAY_L + BAY_L / 2 + (sl.j - 1) * .86;
        const pos = new THREE.Vector3(x, .17 + sl.l * LEVEL_H + .34, sl.row.z);
        const it = { product: p, pos, level: sl.l, sector: s.id, aisleZ: sl.row.aisleZ, f: sl.row.f, x, idx: state.inst.length, code: '', out: false };
        state.inst.push(it); rowCount[sl.ri]++;
        const cur = state.slots.get(p.id); if (!cur || it.level < cur.level) state.slots.set(p.id, it);
        const key = sl.ri + '|' + sl.b;
        if (!bayBrands.has(key)) bayBrands.set(key, new Set());
        bayBrands.get(key).add(p.brand);
        it.code = `${PREFIX[s.id]}-${sl.ri + 1}-${nn(sl.b + 1)}-${sl.l + 1}`;
      }
      info.boxes = nb;
      info.rows.forEach((row, ri) => rows.push({ ...row, ri, sector: s, bays, boxes: rowCount[ri], brands: b => [...(bayBrands.get(ri + '|' + b) || [])], code: b => `${PREFIX[s.id]}-${ri + 1}-${nn(b + 1)}` }));
      state.sectorInfo[s.id] = info;
      z += SECTOR_GAP;
    }
    const zR = z - SECTOR_GAP;
    const XW0 = -22, XW1 = L + 15, ZT = -8, ZW = zR + 21, WH = RACK_H + 2.6;
    const aisleList = SECTORS.flatMap(s => state.sectorInfo[s.id].aisles.map((a, k) => ({ z: a, s, no: state.sectorInfo[s.id].aisleNo[k] })));
    aisleList.forEach((a, k) => { a.k = k; a.rowA = a.z - 1.85; a.rowB = a.z + 1.85; a.stZ = k < 4 ? a.rowA : a.rowB; });
    const zMid = (aisleList[3].z + aisleList[4].z) / 2;
    const DOCKZ = [zMid - 2.2, zMid + 2.2];
    const XC = -8.5, XEND = XW0 + 3.9;
    const LANE1 = zR + 6.1, LANE2 = zR + 15.2;
    Object.assign(state, { ZT, ZW, XW0, XW1, zR, WH, XC, XEND, DOCKZ, LANE1, LANE2, aisleList, XL: -4.4 });
    state.bounds = { x0: XW0 - 10, x1: XW1 + 3, z0: ZT - 3, z1: ZW + 3 };
    Object.assign(state.bounds, { cx: (state.bounds.x0 + state.bounds.x1) / 2, cz: (state.bounds.z0 + state.bounds.z1) / 2, w: state.bounds.x1 - state.bounds.x0, d: state.bounds.z1 - state.bounds.z0 });
    state.clamp = { x0: XW0 - 30, x1: XW1 + 30, z0: ZT - 30, z1: ZW + 30 };
    state.content = { x0: XW0 - 9.5, x1: XW1 + 1, z0: ZT, z1: ZW };
    const W = XW1 - XW0, D = ZW - ZT;

    // ---- only the warehouse: concrete pad around it (no grass, roads or parking) ----
    const padM = state.padM = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: .95 });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(W + 24, D + 10), padM);
    pad.rotation.x = -Math.PI / 2; pad.position.set((XW0 + XW1) / 2 - 6, -.03, (ZT + ZW) / 2); pad.receiveShadow = true;
    staticG.add(tag(pad, { title: 'Pátio das docas', type: 'Área externa', desc: 'Piso de concreto em volta do galpão, onde os caminhões encostam para carregar.' }));

    // ---- warehouse floor ----
    const grid = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#5a6270'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1;
      for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * w / 8 + .5, 0); g.lineTo(i * w / 8 + .5, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 8 + .5); g.lineTo(w, i * h / 8 + .5); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    }, { repeat: [W / 8, D / 8] });
    const floorM = state.floorM = new THREE.MeshStandardMaterial({ map: grid, color: 0x4b5058, roughness: .8, metalness: .05 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorM);
    floor.rotation.x = -Math.PI / 2; floor.position.set((XW0 + XW1) / 2, 0, (ZT + ZW) / 2); floor.receiveShadow = true;
    tag(floor, { title: 'Piso do galpão', type: 'Estrutura', desc: `Piso industrial de ${Math.round(W)} × ${Math.round(D)} m com faixas de segurança.` }).userData.seeThrough = true; staticG.add(floor);

    // painted lines: one yellow for vehicle areas, white for walkways
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xeab308, transparent: true, opacity: .85 });
    const wLine = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: .55 });
    const walkM = new THREE.MeshBasicMaterial({ color: 0x2f6f4f, transparent: true, opacity: .55, depthWrite: false });
    const paint = (x0, z0, x1, z1, m = lineMat, t = .1, y = .012) => {
      const len = Math.hypot(x1 - x0, z1 - z0); const p = new THREE.Mesh(new THREE.PlaneGeometry(len, t), m);
      p.rotation.x = -Math.PI / 2; p.rotation.z = -Math.atan2(z1 - z0, x1 - x0); p.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); staticG.add(p); return p;
    };
    const rect = (x0, z0, x1, z1, m, t) => { paint(x0, z0, x1, z0, m, t); paint(x1, z0, x1, z1, m, t); paint(x1, z1, x0, z1, m, t); paint(x0, z1, x0, z0, m, t); };
    state.paint = paint; state.rect = rect; state.lineMat = lineMat; state.wLine = wLine;
    rect(XW0 + .5, ZT + .5, XW1 - .5, ZW - .5, lineMat, .14);
    // green pedestrian walkway along the racks and along the top wall
    const walk = (x0, z0, x1, z1) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), walkM); p.rotation.x = -Math.PI / 2; p.position.set((x0 + x1) / 2, .011, (z0 + z1) / 2); staticG.add(tag(p, { title: 'Passarela de pedestres', type: 'Segurança', desc: 'Faixa verde só para pessoas a pé. Veículos não entram.' })); };
    walk(-2.6, zR + 1.2, L + 2.2, zR + 2.0); walk(-2.6, ZT + 1.1, XW1 - 13, ZT + 1.9);
    paint(-2.6, zR + 1.2, L + 2.2, zR + 1.2, wLine, .08); paint(-2.6, zR + 2.0, L + 2.2, zR + 2.0, wLine, .08);

    // ---- walls: semi-transparent so they never block the view ----
    const wallM = state.wallM = new THREE.MeshStandardMaterial({ color: 0x8fa3bf, roughness: .35, metalness: .1, transparent: true, opacity: .18, depthWrite: false, side: THREE.DoubleSide });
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
    wall(XW0, ZT, XW1, ZT, WH); wall(XW1, ZT, XW1, ZW, WH); wall(XW0, ZW, XW1, ZW, WH);
    let zc = ZT;
    for (const dz of DOCKZ) { wall(XW0, zc, XW0, dz - 1.6, WH); wall(XW0, dz - 1.6, XW0, dz + 1.6, WH - 4.4, 4.4); zc = dz + 1.6; }
    wall(XW0, zc, XW0, ZW, WH);
    const pilM = mat('pillar', { color: 0x475569, roughness: .5, metalness: .45 });
    const strInfo = { title: 'Estrutura metálica', type: 'Estrutura', desc: `Pilares de aço do galpão. Pé-direito de ${WH.toFixed(1).replace('.', ',')} m para as prateleiras de ${LEVELS} níveis.` };
    for (let x = XW0; x <= XW1 + .01; x += W / Math.round(W / 8)) { bBox(pilM, x, WH / 2, ZT, .4, WH, .4, 0, strInfo); bBox(pilM, x, WH / 2, ZW, .4, WH, .4, 0, strInfo); }
    for (let zz = ZT; zz <= ZW + .01; zz += D / Math.round(D / 8)) { bBox(pilM, XW1, WH / 2, zz, .4, WH, .4, 0, strInfo); if (!DOCKZ.some(dz => Math.abs(zz - dz) < 2)) bBox(pilM, XW0, WH / 2, zz, .4, WH, .4, 0, strInfo); }
    for (const zz of [ZT, ZW]) bBox(pilM, (XW0 + XW1) / 2, WH - .2, zz, W, .4, .3, 0, strInfo);
    for (const x of [XW0, XW1]) bBox(pilM, x, WH - .2, (ZT + ZW) / 2, .3, .4, D, 0, strInfo);

    // ---- name sign on top of the back wall ----
    section({ title: 'Placa Buy Club', type: 'Identificação', desc: 'Letreiro iluminado do Centro de Distribuição Buy Club.', view: () => flyTo(new THREE.Vector3(L / 2, WH + 2, ZT), new THREE.Vector3(L / 2 - 6, WH + 6, ZT + 30)) }, () => {
      const tex = canvasTex(2048, 320, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0f172a'); gr.addColorStop(1, '#020617'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = '#2563eb'; g.fillRect(0, 0, 26, h); g.fillRect(w - 26, 0, 26, h);
        g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.font = '900 170px Arial'; g.textAlign = 'left'; g.fillText('Buy Club', 90, h / 2 + 6);
        const tw2 = g.measureText('Buy Club').width;
        g.fillStyle = 'rgba(148,163,184,.55)'; g.fillRect(130 + tw2, 60, 6, h - 120);
        const avail = w - (180 + tw2) - 70;
        const fit = (t, weight, size) => { let fs = size; g.font = `${weight} ${fs}px Arial`; while (g.measureText(t).width > avail && fs > 14) { fs -= 2; g.font = `${weight} ${fs}px Arial`; } };
        g.fillStyle = '#93c5fd'; fit('CENTRO DE DISTRIBUIÇÃO', 800, 84); g.fillText('CENTRO DE DISTRIBUIÇÃO', 180 + tw2, h / 2 - 34);
        g.fillStyle = '#cbd5e1'; fit('Peptídeos  ·  Coreanos  ·  Cosméticos  ·  Perfumes', 600, 46); g.fillText('Peptídeos  ·  Coreanos  ·  Cosméticos  ·  Perfumes', 184 + tw2, h / 2 + 62);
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
      const t = textPlane(text, { w, h, color, size, spacing: 22, alpha: 1, outline: true }); t.position.set(x, .03, zz); t.rotation.z = rotZ; staticG.add(t); return t;
    };
    state.label = label;
    label('EXPEDIÇÃO', -13.6, zMid, 7.4, 1.5, '#ffffff');
    label('SEPARAÇÃO', -11.2, 8.5, 9, 1.6, '#ffffff', Math.PI / 2);
    label('SEPARAÇÃO', -11.2, zR - 8.5, 9, 1.6, '#ffffff', Math.PI / 2);

    // ---- aisles: number, portal signs, brand names on the floor ----
    const brandRange = (s, aZ) => [...new Set(state.inst.filter(i => i.sector === s.id && Math.abs(i.aisleZ - aZ) < .1).map(i => i.product.brand))];
    for (const a of aisleList) {
      const s = a.s, aZ = a.z, brands = brandRange(s, aZ);
      const aisleInfo = { title: `Corredor ${nn(a.no)} · ${s.name}`, type: 'Corredor automático', desc: (brands.length ? `Marcas: ${brands.slice(0, 8).join(', ')}${brands.length > 8 ? ` e mais ${brands.length - 8}` : ''}. ` : '') + 'Só o transelevador anda aqui dentro: pessoas ficam do lado de fora da cerca.', status: () => `${state.inst.filter(i => Math.abs(i.aisleZ - aZ) < .1 && !i.out).length} paletes nas prateleiras`, view: pt => aisleView(aZ, pt ? pt.x - 3 : 1) };
      a.info = aisleInfo;
      label(nn(a.no), 1.0, aZ, 1.6, 1.1, '#ffffff', Math.PI / 2, 300);
      const pTex = canvasTex(640, 240, (g, w, h) => {
        g.fillStyle = '#0b1220'; roundRect(g, 0, 0, w, h, 22); g.fill();
        g.fillStyle = '#2563eb'; roundRect(g, 0, 0, w, 96, 22); g.fill(); g.fillRect(0, 60, w, 36);
        g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = '900 62px Arial'; g.fillText(`CORREDOR ${nn(a.no)}`, 30, 50);
        g.textAlign = 'right'; g.font = '800 40px Arial'; g.fillText(PREFIX[s.id], w - 30, 50);
        g.textAlign = 'left'; g.fillStyle = '#f8fafc'; g.font = '800 46px Arial'; g.fillText(s.name.toUpperCase(), 30, 140);
        g.fillStyle = '#94a3b8'; let fs = 30; const t = brands.length ? `${brands[0]} → ${brands[brands.length - 1]}` : '—'; g.font = `700 ${fs}px Arial`;
        while (g.measureText(t).width > w - 60 && fs > 16) { fs -= 2; g.font = `700 ${fs}px Arial`; } g.fillText(t, 30, 198);
      });
      const pm = glow(new THREE.MeshStandardMaterial({ map: pTex, emissiveMap: pTex, emissive: 0xffffff, side: THREE.DoubleSide }), .15, .9);
      for (const [x, ry] of [[-3.0, -Math.PI / 2], [L + 2.4, Math.PI / 2]]) {
        const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.0, .75), pm); sg.position.set(x, RACK_H - .6, aZ); sg.rotation.y = ry; staticG.add(tag(sg, aisleInfo));
        for (const dz of [-.8, .8]) bBox(darkMetal(), x, (RACK_H - .2 + WH) / 2, aZ + dz, .015, WH - RACK_H + .2, .015, 0, aisleInfo, { shadow: false });
      }
    }

    // ---- racks (instanced, clickable per row) ----
    const rowInfo = rows.map(r => ({ title: `Porta-palete ${PREFIX[r.sector.id]}-${r.ri + 1}`, type: `Prateleira · ${r.sector.name}`, desc: `${r.bays} vãos × ${LEVELS} níveis (${RACK_H.toFixed(1).replace('.', ',')} m de altura), ${r.bays * SLOTS_PER_BAY} posições. Atendido pelo transelevador ${nn(r.aisle)}.`, status: () => `${r.boxes} paletes guardados · ocupação ${Math.round(r.boxes / (r.bays * SLOTS_PER_BAY) * 100)}%`, view: pt => aisleView(r.aisleZ, pt ? pt.x - 3 : 1) }));
    const rackM = mat('rackup', { color: C.steel2, roughness: .4, metalness: .45 });
    const beamMt = mat('rackbeam', { color: C.blue, roughness: .4, metalness: .35 });
    const deckTex = canvasTex(256, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(200,206,214,1)'; g.lineWidth = 2; for (let x = 1; x < w; x += 12.8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 1; y < h; y += 10.6) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4); });
    const deckMt = new THREE.MeshStandardMaterial({ map: deckTex, color: 0xd5dae1, roughness: .5, metalness: .5, transparent: true, alphaTest: .3, side: THREE.DoubleSide });
    const braceMt = mat('rackbrace', { color: C.steel, roughness: .45, metalness: .4 });
    const braceLen = Math.hypot(RACK_D, LEVEL_H);
    const netTex = canvasTex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(226,232,240,.9)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2); }, { repeat: [L / .25, RACK_H / .25] });
    const netM = new THREE.MeshStandardMaterial({ map: netTex, transparent: true, opacity: .35, depthWrite: false, side: THREE.DoubleSide, alphaTest: .05 });
    const stationRows = new Set(aisleList.map(a => a.stZ.toFixed(2)));
    rows.forEach((r, ri) => {
      const info = rowInfo[ri];
      for (let b = 0; b <= bays; b++) for (const dz of [-RACK_D / 2, RACK_D / 2]) bBox(rackM, b * BAY_L, RACK_H / 2, r.z + dz, .09, RACK_H, .09, 0, info);
      for (let b = 0; b <= bays; b++) for (let l = 0; l < LEVELS; l++) bBox(braceMt, b * BAY_L, .2 + l * LEVEL_H + LEVEL_H / 2, r.z, .03, .03, braceLen, 0, info, { rx: (l % 2 ? 1 : -1) * Math.atan2(LEVEL_H, RACK_D), shadow: false });
      for (let b = 0; b < bays; b++) for (let l = 0; l < LEVELS; l++) {
        const y = .17 + l * LEVEL_H;
        for (const dz of [-RACK_D / 2, RACK_D / 2]) bBox(beamMt, b * BAY_L + BAY_L / 2, y, r.z + dz, BAY_L, .12, .06, 0, info);
        bBox(deckMt, b * BAY_L + BAY_L / 2, y + .06, r.z, BAY_L - .08, .02, RACK_D, 0, info, { shadow: false });
      }
      const fz = r.z + r.f * (RACK_D / 2);
      for (let b = 0; b <= bays; b++) bBox(yellow(), b * BAY_L, .22, fz + r.f * .02, .16, .44, .16, 0, { title: 'Protetor de coluna', type: 'Segurança', desc: 'Protege as colunas da prateleira contra batidas.' });
      const barInfo = { title: 'Barreira de fim de corredor', type: 'Segurança', desc: 'Guarda-corpo amarelo na ponta da prateleira, evita batidas e quedas de caixas.' };
      const ends = stationRows.has(r.z.toFixed(2)) ? [L + .42] : [-.42, L + .42];
      for (const x of ends) {
        for (const y of [.3, .7]) bBox(yellow(), x, y, r.z, .1, .12, RACK_D + .3, 0, barInfo);
        for (const dz of [-RACK_D / 2 - .1, RACK_D / 2 + .1]) bCyl(yellow(), x, .45, r.z + dz, .05, .9, barInfo);
      }
      const net = new THREE.Mesh(new THREE.PlaneGeometry(L, RACK_H - .3), netM); net.position.set(L / 2, (RACK_H - .3) / 2 + .3, r.z - r.f * (RACK_D / 2 + .04)); net.renderOrder = 1;
      tag(net, { title: 'Tela anti-queda', type: 'Segurança', desc: 'Tela no fundo da prateleira: nenhum palete cai no corredor vizinho.' }).userData.seeThrough = true; staticG.add(net);
    });
    // brand names painted on the aisle floor, next to their shelf (white, discreet)
    for (const a of aisleList) {
      const rA = rows.find(r => Math.abs(r.aisleZ - a.z) < .01 && r.f > 0), rB = rows.find(r => Math.abs(r.aisleZ - a.z) < .01 && r.f < 0);
      const PX = 70, cw = Math.round(L * PX), ch = Math.round((AISLE - .5) * PX);
      const tex = canvasTex(cw, ch, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        [[rA, h * .24], [rB, h * .76]].forEach(([r, y]) => {
          if (!r) return; let b = 0;
          while (b < bays) {
            const br = r.brands(b)[0]; let e = b; while (e + 1 < bays && r.brands(e + 1)[0] === br) e++;
            if (br) {
              const x0 = b * BAY_L * PX, x1 = (e + 1) * BAY_L * PX, t = br.toUpperCase();
              let fs = 36; g.font = `800 ${fs}px Arial`; while (g.measureText(t).width > x1 - x0 - 30 && fs > 16) { fs -= 2; g.font = `800 ${fs}px Arial`; }
              g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(t, (x0 + x1) / 2, y); g.fillStyle = '#f1f5f9'; g.fillText(t, (x0 + x1) / 2, y);
              g.fillStyle = 'rgba(241,245,249,.5)'; g.fillRect(x0 + 6, y + fs * .62, x1 - x0 - 12, 3);
            }
            b = e + 1;
          }
        });
      });
      tex.anisotropy = 8;
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(L, AISLE - .5), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      strip.rotation.x = -Math.PI / 2; strip.position.set(L / 2, .02, a.z); strip.renderOrder = 1; staticG.add(tag(strip, a.info));
    }
    // pedestrian guard rail between racks and the vehicle lanes
    const railInfo = { title: 'Guarda-corpo de pedestres', type: 'Segurança', desc: 'Separa a passarela de pedestres da rua das empilhadeiras.' };
    const railZ = zR + 2.1;
    for (let x = -2.6; x <= L + 2.21; x += 2.7) bCyl(yellow(), x, .55, railZ, .045, 1.1, railInfo);
    for (const y of [.55, 1.05]) bBox(yellow(), (L - .4) / 2, y, railZ, L + 4.8, .07, .07, 0, railInfo);

    // bay labels low on the beam (one atlas texture for all of them)
    const labels = [];
    rows.forEach((r, ri) => { for (let b = 0; b < bays; b++) labels.push({ r, ri, b }); });
    const LC = 10, LW = 384, LH = 64, LR = Math.ceil(labels.length / LC);
    const lTex = canvasTex(LC * LW, LR * LH, (g) => {
      labels.forEach((q, i) => {
        const x0 = (i % LC) * LW, y0 = Math.floor(i / LC) * LH, br = q.r.brands(q.b);
        g.fillStyle = '#f8fafc'; g.fillRect(x0, y0, LW, LH);
        g.fillStyle = '#1e3a8a'; g.fillRect(x0, y0, 118, LH);
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 22px Arial'; g.fillText(q.r.code(q.b), x0 + 59, y0 + LH / 2 + 1);
        g.textAlign = 'left'; g.fillStyle = '#0f172a'; const t = br.length ? br[0].toUpperCase() : 'LIVRE';
        let fs = 26; g.font = `800 ${fs}px Arial`; while (g.measureText(t).width > LW - 210 && fs > 12) { fs--; g.font = `800 ${fs}px Arial`; }
        g.fillText(t, x0 + 132, y0 + LH / 2 + 1);
        g.fillStyle = '#0f172a'; let bx = x0 + LW - 64; for (let k = 0; k < 22; k++) { const bw = ((k * 7 + q.b * 3 + q.ri) % 3) + 1; g.fillRect(bx, y0 + 12, bw, LH - 24); bx += bw + 1.4; }
      });
    });
    lTex.anisotropy = 8;
    const lMat = atlasMaterial(new THREE.MeshBasicMaterial({ map: lTex }), LC, LR);
    const lGeo = new THREE.PlaneGeometry(1.15, 1.15 * LH / LW);
    const lCells = new Float32Array(labels.length * 2);
    const lMesh = new THREE.InstancedMesh(lGeo, lMat, labels.length);
    labels.forEach((q, i) => {
      lCells[i * 2] = i % LC; lCells[i * 2 + 1] = Math.floor(i / LC);
      lMesh.setMatrixAt(i, composeM(q.b * BAY_L + BAY_L / 2, .17, q.r.z + q.r.f * (RACK_D / 2 + .04), 1, 1, 1, q.r.f < 0 ? Math.PI : 0));
    });
    lGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(lCells, 2));
    lMesh.userData.instInfo = i => { const q = labels[i]; const br = q.r.brands(q.b); return { title: `Etiqueta ${q.r.code(q.b)}`, type: 'Endereço do palete', desc: br.length ? `Marcas neste vão: ${br.join(', ')}.` : 'Vão livre para novos produtos.', view: () => aisleView(q.r.aisleZ, q.b * BAY_L - 3) }; };
    staticG.add(lMesh); state.pickables.push(lMesh);

    // pallets in the racks: one instanced mesh for the loads, one for the wooden pallets
    const boxGeo = state.boxGeo = new THREE.BoxGeometry(.72, .6, .78);
    const N = Math.max(1, state.inst.length), rb = rng(77);
    const loadTex = state.loadTex || (state.loadTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#f3efe7'; g.fillRect(0, 0, w, h);
      for (const [x0, y0] of [[0, 0], [128, 0], [0, 128], [128, 128]]) {
        g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(x0 + 52, y0, 24, 128);
        g.fillStyle = 'rgba(70,45,20,.35)'; g.fillRect(x0 + 6, y0 + 6, 10, 8); g.fillRect(x0 + 112, y0 + 6, 10, 8);
      }
      g.fillStyle = 'rgba(40,25,10,.55)'; g.fillRect(126, 0, 3, h); g.fillRect(0, 126, w, 3); g.fillRect(0, 0, w, 2); g.fillRect(0, h - 2, w, 2);
      g.fillStyle = '#ffffff'; g.fillRect(170, 150, 40, 52); g.fillStyle = '#222'; for (let x = 174; x < 206; x += 3) g.fillRect(x, 156, (x % 2) + 1, 22); g.fillRect(174, 184, 30, 3); g.fillRect(174, 190, 22, 3);
    }));
    loadTex.anisotropy = 4;
    boxMesh = new THREE.InstancedMesh(boxGeo, mat('boxLoad', { map: loadTex, color: 0xffffff, roughness: .85 }), N);
    const palTex = state.palTex || (state.palTex = canvasTex(128, 32, (g, w, h) => { g.fillStyle = '#c08a52'; g.fillRect(0, 0, w, h); g.fillStyle = '#8a5a2e'; g.fillRect(0, 0, w, 7); g.fillRect(0, h - 6, w, 6); g.fillStyle = 'rgba(0,0,0,.75)'; for (const x of [16, 56, 96]) g.fillRect(x, 8, 18, h - 15); g.fillStyle = '#7a4c24'; for (const x of [0, 54, 110]) g.fillRect(x, 7, 18, h - 13); }));
    state.palMat = mat('palletLoad', { map: palTex, color: 0xffffff, roughness: .9 });
    state.palGeo = new THREE.BoxGeometry(.8, .12, .86);
    const palMesh = new THREE.InstancedMesh(state.palGeo, state.palMat, N);
    const tones = [0xc79a62, 0xbf8f55, 0xd1a670, 0xb8864f, 0xc99a63, 0xe8e4dc, 0xf1efe9];
    state.baseColors = [];
    state.inst.forEach((it, i) => {
      const sx = .9 + rb() * .12, sy = .72 + rb() * .28, sz = .9 + rb() * .1; it.scale = [sx, sy, sz];
      it.m = composeM(it.pos.x, it.pos.y - .15 + .3 * sy, it.pos.z, sx, sy, sz).clone(); boxMesh.setMatrixAt(i, it.m);
      it.pm = composeM(it.pos.x, it.pos.y - .21, it.pos.z, 1, 1, 1).clone(); palMesh.setMatrixAt(i, it.pm);
      const c = new THREE.Color(tones[Math.floor(rb() * tones.length)]); state.baseColors.push(c); boxMesh.setColorAt(i, c);
    });
    if (!state.inst.length) { boxMesh.count = 0; palMesh.count = 0; }
    palMesh.receiveShadow = true; staticG.add(palMesh); state.palMesh = palMesh;
    boxMesh.castShadow = true; boxMesh.receiveShadow = true; staticG.add(boxMesh); state.boxMesh = boxMesh;
    if (state.levelMax != null && state.levelMax < LEVELS) applyLevels();

    // ---- automated storage: rails, stacker cranes, goods-to-person stations ----
    const railM = mat('craneRail', { color: 0x3a4048, roughness: .5, metalness: .6 });
    for (const a of aisleList) {
      const rInfo = { title: `Trilho do transelevador ${nn(a.no)}`, type: 'Trilho de piso e guia superior', desc: 'O transelevador anda sobre este trilho de aço e é guiado por outro trilho no topo das prateleiras.' };
      bBox(railM, (L - 1.1) / 2, .05, a.z, L + 4.1, .1, .14, 0, rInfo);
      bBox(railM, (L - 1.1) / 2, RACK_H + .35, a.z, L + 4.1, .12, .14, 0, rInfo, { shadow: false });
      for (let b = 0; b <= bays; b += 3) bBox(railM, b * BAY_L, RACK_H + .3, a.z, .08, .06, 3.7, 0, rInfo, { shadow: false });
      for (const x of [-2.55, L + 1.45]) bBox(yellow(), x, .2, a.z, .14, .3, .4, 0, rInfo);
      const st = makeStation(a);
      makeCraneFor(a, st);
    }
    // case conveyors: station -> collector -> shipping line (drawn in the flow direction)
    const top = aisleList.filter(a => a.k < 4).sort((p, q) => p.stZ - q.stZ), bot = aisleList.filter(a => a.k >= 4).sort((p, q) => q.stZ - p.stZ);
    const colInfo = k => ({ title: `Coletor da doca ${nn(k + 1)}`, type: 'Esteira de rolos', desc: `Junta as caixas das estações de separação e leva até a doca ${nn(k + 1)}. Nos cruzamentos uma caixa espera a outra passar.`, status: () => `${state.flows.filter(f => !f.done).length} caixas andando nas esteiras` });
    const dockInfo = k => ({ title: `Esteira da doca ${nn(k + 1)}`, type: 'Esteira de rolos', desc: `Leva as caixas até o robô que carrega o caminhão da doca ${nn(k + 1)}.`, status: () => `${state.docks[k] ? state.docks[k].loaded : 0} caixas no caminhão` });
    [[top, 1, DOCKZ[0], 0], [bot, -1, DOCKZ[1], 1]].forEach(([grp, dir, dz, k]) => {
      conveyor(XC, grp[0].stZ - dir * .45, XC, dz + dir * .45, { info: colInfo(k) });
      conveyor(XC - .45, dz, XEND - .3, dz, { info: dockInfo(k) });
      grp.forEach((a, i) => {
        const st = a.station;
        conveyor(-4.85, a.stZ, XC + .45, a.stZ, { info: { title: `Esteira da estação ${nn(a.no)}`, type: 'Esteira de rolos', desc: 'O operador coloca aqui as caixas separadas. Elas seguem sozinhas até a doca.', status: () => `${state.picked} caixas separadas hoje` } });
        st.path = [{ x: -5.05, z: a.stZ }, { x: XC, z: a.stZ, key: i ? 'n' + a.no : null }, ...grp.slice(i + 1).map(b => ({ x: XC, z: b.stZ, key: 'n' + b.no })), { x: XC, z: dz }, { x: XEND, z: dz }];
        st.beltStart = new THREE.Vector3(-5.05, 0, a.stZ);
      });
      const gt = makeScanGate(); gt.position.set(-12.5, 0, dz); gt.rotation.y = Math.PI / 2;
      staticG.add(tag(gt, { title: 'Portal leitor', type: 'Scanner de código de barras', desc: 'Lê a etiqueta de cada caixa antes de entrar no caminhão.', status: () => `${state.shipped} leituras hoje` }));
    });
    DOCKZ.forEach((dz, k) => makeDock(k, dz));
    // fence closing the far end of all aisles
    const farInfo = { title: 'Cerca dos transelevadores', type: 'Segurança', desc: 'Fecha o fundo dos corredores automáticos. Só a manutenção entra, com tudo desligado.' };
    fenceLine(L + 2.2, -.7, L + 2.2, zR / 2 - .6, farInfo); fenceLine(L + 2.2, zR / 2 + .6, L + 2.2, zR + .7, farInfo);
    { const gt = makeFenceGate(); gt.position.set(L + 2.2, 0, zR / 2); gt.rotation.y = Math.PI / 2; staticG.add(tag(gt, { title: 'Portão de manutenção', type: 'Segurança', desc: 'Portão com cadeado e intertravamento: abrir para tudo.', status: () => 'Fechado e travado' })); }

    // ---- pallet areas with forklifts, pallet jacks and AGVs (each vehicle in its own area) ----
    buildYard();

    // ---- safety equipment ----
    const extInfo = { title: 'Extintor de incêndio', type: 'Segurança', desc: 'Extintor sinalizado, revisado e a no máximo 15 m de qualquer ponto do galpão.' };
    for (let x = XW0 + 6; x < XW1 - 14; x += 14) { const e = makeExtinguisher(); e.position.set(x, 0, ZT + .3); staticG.add(tag(e, extInfo)); }
    for (let zz = ZT + 8; zz < ZW - 10; zz += 14) { const e = makeExtinguisher(); e.rotation.y = -Math.PI / 2; e.position.set(XW1 - .3, 0, zz); staticG.add(tag(e, extInfo)); }
    for (const zz of [4, 14, 32, 40]) { const e = makeExtinguisher(); e.rotation.y = Math.PI / 2; e.position.set(XW0 + .3, 0, zz); staticG.add(tag(e, extInfo)); }
    const hydInfo = { title: 'Hidrante', type: 'Segurança contra incêndio', desc: 'Caixa de hidrante com mangueira, sinalizada e desobstruída.' };
    [[10, ZT + .15, 0], [34, ZT + .15, 0], [XW1 - .15, 18, -Math.PI / 2], [XW1 - .15, 44, -Math.PI / 2], [XW0 + .15, 9, Math.PI / 2], [-12, ZW - .15, Math.PI], [26, ZW - .15, Math.PI]].forEach(([x, zz, ry]) => { const h = makeHydrant(); h.position.set(x, 0, zz); h.rotation.y = ry; staticG.add(tag(h, hydInfo)); });
    const exitInfo = { title: 'Saída de emergência', type: 'Segurança', desc: 'Porta corta-fogo com barra antipânico e placa SAÍDA iluminada.' };
    [[22, ZT + .05, 0], [XW1 - .05, 31, -Math.PI / 2], [50, ZW - .05, Math.PI], [XW0 + .05, 40, Math.PI / 2]].forEach(([x, zz, ry]) => { const d = makeExitDoor(); d.position.set(x, 0, zz); d.rotation.y = ry; staticG.add(tag(d, exitInfo)); });
    const mirInfo = { title: 'Espelho convexo', type: 'Segurança', desc: 'Mostra quem vem do outro lado do cruzamento.' };
    [[-2.9, zR + .8, Math.PI / 4], [L + 2.6, zR + .8, -Math.PI / 4], [23.7, zR + .8, 0], [L + 2.6, 1.0, -Math.PI / 2]].forEach(([x, zz, ry]) => { const m = makeMirror(); m.position.set(x, 0, zz); m.rotation.y = ry; staticG.add(tag(m, mirInfo)); });
    const spInfo = { title: 'Limite de velocidade', type: 'Sinalização', desc: 'Veículos andam no máximo a 10 km/h dentro do galpão.' };
    [[-20.6, LANE1], [2.4, LANE1], [21.8, LANE2], [L + 4.6, 2.2]].forEach(([x, zz]) => { const s = makeSpeedSign('10'); s.position.set(x, 0, zz); staticG.add(tag(s, spInfo)); });
    const zebra = (x, z0, z1) => { for (let zz = z0; zz < z1; zz += .7) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.7, .35), wLine); p.rotation.x = -Math.PI / 2; p.position.set(x, .014, zz); staticG.add(p); } };
    zebra(23.7, zR + 2.3, ZW - 1);
    // electrical cabinets along the top wall
    [4, 16, 28, 40].forEach((x, i) => {
      const cb = makeCabinet(); cb.position.set(x, 0, ZT + .45);
      staticG.add(tag(cb, { title: `Quadro elétrico Q${i + 1}`, type: 'Painel elétrico', desc: `Alimenta os transelevadores e as esteiras dos corredores ${nn(i * 2 + 1)} e ${nn(i * 2 + 2)}. Acesso só para eletricista.`, status: () => 'Ligado · sem alarmes' }));
      const lb = boltLabel(`Q${i + 1}`); lb.position.set(x, .03, ZT + 2.5); staticG.add(lb);
    });
    // operator terminals
    const kioskInfo = n => ({ title: `Terminal ${n}`, type: 'Computador do operador', desc: 'Onde o operador confere pedidos, imprime etiquetas e confirma a separação.', status: () => `Online · ${state.shipped} caixas expedidas hoje` });
    [[-15.5, DOCKZ[0] - 3.2, Math.PI / 2], [-15.5, DOCKZ[1] + 3.2, Math.PI / 2], [48, LANE1, -Math.PI / 2], [L + 5.5, 1.0, -Math.PI / 2]].forEach(([x, zz, ry], i) => {
      const k = makeKiosk(); k.position.set(x, 0, zz); k.rotation.y = ry; staticG.add(tag(k, kioskInfo(i + 1)));
      const ic = monitorIcon(); ic.position.set(x + Math.sin(ry) * 1.1, .025, zz + Math.cos(ry) * 1.1); ic.rotation.z = ry; staticG.add(ic);
    });
    // stretch wrapper (left side) and finished pallets waiting
    section({ title: 'Envolvedora de paletes', type: 'Equipamento', desc: 'Gira o palete e envolve com filme stretch antes da expedição.', status: () => 'Envolvendo palete agora' }, () => {
      const wrapper = new THREE.Group();
      wrapper.add(mesh(new THREE.CylinderGeometry(1.0, 1.0, .12, 28), darkMetal(), 0, .06, 0));
      wrapper.add(mesh(new THREE.BoxGeometry(.25, 2.4, .25), mat('wrapper', { color: C.blue, roughness: .4 }), 1.2, 1.2, 0));
      const st = makePalletStack(3); st.position.y = .12; wrapper.add(st);
      const roll = mesh(new THREE.CylinderGeometry(.09, .09, .5, 12), mat('film', { color: 0xe2e8f0, roughness: .2 }), 1.02, .6, 0); wrapper.add(roll);
      wrapper.position.set(-16, 0, 10); staticG.add(wrapper);
      state.anim.push(t => { st.rotation.y = t * .9; roll.position.y = .5 + (Math.sin(t * .5) + 1) * .55; });
      rect(-17.6, 8.4, -14.4, 11.6, lineMat, .08);
    });
    section({ title: 'Paletes prontos', type: 'Expedição', desc: 'Paletes fechados e envolvidos, aguardando conferência.' }, () => {
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const p = makePalletStack(2 + ((i + j) % 2)); p.position.set(-20.2 + j * 1.5, 0, 2 + i * 1.7); staticG.add(p); }
      rect(-21, 1.1, -18.6, 6.3, lineMat, .08);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const p = makePalletStack(2 + ((i * 2 + j) % 2)); p.position.set(-20.2 + j * 1.5, 0, 31 + i * 1.7); staticG.add(p); }
      rect(-21, 30.1, -18.6, 35.3, lineMat, .08);
    });

    // ---- mezzanine (top right) with stairs ----
    section({ title: 'Mezanino técnico', type: 'Plataforma elevada', desc: 'Plataforma com guarda-corpo e escada para manutenção dos transelevadores.', status: () => 'Acesso liberado só com EPI' }, () => {
      const mx0 = XW1 - 12.5, mx1 = XW1 - .5, mz0 = ZT + .5, mz1 = ZT + 5.5, MH = 2.6;
      const white = mat('mezWhite', { color: 0xe5e7eb, roughness: .5, metalness: .3 });
      staticG.add(mesh(new THREE.BoxGeometry(mx1 - mx0, .14, mz1 - mz0), mat('mezDeck', { color: 0x1f2227, roughness: .8 }), (mx0 + mx1) / 2, MH, (mz0 + mz1) / 2));
      for (const x of [mx0 + .1, (mx0 + mx1) / 2, mx1 - .1]) for (const zz of [mz0 + .1, mz1 - .1]) staticG.add(mesh(new THREE.BoxGeometry(.14, MH, .14), white, x, MH / 2, zz));
      const yM = mat('fenceGateY', { color: C.safety });
      for (const [x0, z0, x1, z1] of [[mx0, mz1, mx1 - 1.1, mz1], [mx0, mz0, mx0, mz1]]) {
        const len = Math.hypot(x1 - x0, z1 - z0), ry = -Math.atan2(z1 - z0, x1 - x0), n = Math.max(1, Math.round(len / 1.2));
        for (let i = 0; i <= n; i++) staticG.add(mesh(new THREE.BoxGeometry(.06, 1.1, .06), yM, x0 + (x1 - x0) * i / n, MH + .62, z0 + (z1 - z0) * i / n));
        for (const yy of [1.15, .6]) { const r = mesh(new THREE.BoxGeometry(len, .05, .05), yM, (x0 + x1) / 2, MH + yy, (z0 + z1) / 2); r.rotation.y = ry; staticG.add(r); }
      }
      const sx = mx1 - .55, steps = 13, run = 3.8;
      for (let i = 0; i < steps; i++) staticG.add(mesh(new THREE.BoxGeometry(.95, .04, run / steps + .02), mat('mezStep', { color: 0xf3f4f6, roughness: .6, metalness: .3 }), sx, MH - (i + 1) * MH / (steps + 1), mz1 + (i + .5) * run / steps));
      for (const dx of [-.5, .5]) {
        const ang = Math.atan2(MH, run), L2 = Math.hypot(MH, run);
        const st = mesh(new THREE.BoxGeometry(.05, .22, L2), white, sx + dx, MH / 2 - .1, mz1 + run / 2); st.rotation.x = ang; staticG.add(st);
        const hr = mesh(new THREE.BoxGeometry(.04, .04, L2), white, sx + dx, MH / 2 + 1.0, mz1 + run / 2); hr.rotation.x = ang; staticG.add(hr);
      }
      for (let i = 0; i < 3; i++) { const cb = makeCabinet(); cb.position.set(mx0 + 2 + i * 2.8, MH + .07, mz0 + .4); staticG.add(cb); }
    });

    // ---- rooms (bottom right) ----
    const RZ0 = ZW - 7.6, RZ1 = ZW - .2;
    const rooms = [{ name: 'VESTIÁRIO', w: 5 }, { name: 'SALA DE REUNIÃO', w: 8.6, meet: true }, { name: 'SALA DE CONTROLE', w: 6.4 }];
    let rxe = XW1 - .2; const roomRects = [];
    for (const r of rooms) { roomRects.unshift({ ...r, x0: rxe - r.w, x1: rxe, z0: RZ0, z1: RZ1 }); rxe -= r.w; }
    for (const r of roomRects) {
      const info = { title: r.name.charAt(0) + r.name.slice(1).toLowerCase(), type: 'Sala', desc: r.meet ? 'CW e IK em reunião: metas, clínicas parceiras e resultados na TV.' : r.name.includes('CONTROLE') ? 'Monitora transelevadores, esteiras, robôs e docas em tempo real.' : 'Armários e bancos da equipe.', view: () => roomView(r) };
      if (r.meet) state.meetingRoom = r;
      section(info, () => buildRoom(r, RZ0, RZ1));
    }

    // night lighting (no visible light boxes)
    const nIn = isMobile ? 3 : 6;
    for (let i = 0; i < nIn; i++) {
      const pl = new THREE.PointLight(0xfff4e0, 0, 46, 1.3);
      pl.position.set(XW0 + (i + .5) * W / nIn, WH - 1.2, i % 2 ? zR + 9 : zR * .45); staticG.add(pl); state.nightLights.push({ l: pl, i: 90 });
    }

    flushBatches();

    const s = sun.shadow.camera; const half = Math.max(W, D) / 2 + 14;
    s.left = -half; s.right = half; s.top = half; s.bottom = -half; s.near = 1; s.far = 320; s.updateProjectionMatrix();
    const cx = (XW0 + XW1) / 2, cz = (ZT + ZW) / 2;
    sun.target.position.set(cx, 0, cz); sun.position.set(cx - 40, 110, cz + 35);

    applyDayNight();
    fitCameras();
  }

  // ---------- conveyors: always drawn in the flow direction (arrows point where the loads go) ----------
  // rollers share one material whose texture scrolls, so every roller turns the way the loads move
  const rollTex = canvasTex(64, 16, (g, w, h) => { g.fillStyle = '#d7dde4'; g.fillRect(0, 0, w, h); g.fillStyle = '#7c8794'; g.fillRect(0, 0, 6, h); g.fillRect(w / 2, 0, 6, h); });
  rollTex.wrapS = THREE.RepeatWrapping;
  const rollM = new THREE.MeshStandardMaterial({ map: rollTex, roughness: .3, metalness: .55 });
  state.rollTex = rollTex;
  function conveyor(x0, z0, x1, z1, { info, arrows = true, wide = false, rollMat = rollM } = {}) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ry = -Math.atan2(z1 - z0, x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const c = Math.cos(ry), s = Math.sin(ry), W = (lx, dz) => [cx + lx * c + dz * s, cz - lx * s + dz * c];
    const frameM = mat('convFrame', { color: C.steel, roughness: .45, metalness: .35 });
    const bedM = mat('convBed', { color: 0x30353d, roughness: .8 });
    const hw = wide ? .56 : .45, by = wide ? .55 : BELT_Y;
    for (const dz of [-hw, hw]) { const [fx, fz] = W(0, dz); bBox(frameM, fx, by - .06, fz, len, .14, .05, ry, info); }
    const [bx0, bz0] = W(0, 0); bBox(bedM, bx0, by - .12, bz0, len, .02, hw * 2 - .04, ry, info, { shadow: false });
    const pitch = wide ? .16 : .11, nR = Math.floor(len / pitch);
    for (let i = 0; i <= nR; i++) { const [rx, rz] = W(-len / 2 + .05 + i * (len - .1) / nR, 0); batch(unitCyl, rollMat, rx, by - .03, rz, .036, hw * 2 - .04, .036, ry, info, { rx: Math.PI / 2, shadow: false }); }
    const mods = Math.max(1, Math.round(len / 1.6));
    for (let i = 0; i <= mods; i++) {
      const lx = -len / 2 + .06 + i * (len - .12) / mods;
      for (const dz of [-hw + .05, hw - .05]) { const [wx, wz] = W(lx, dz); bBox(frameM, wx, (by - .12) / 2, wz, .05, by - .12, .05, ry, info); bBox(frameM, wx, .02, wz, .14, .04, .14, ry, info, { shadow: false }); }
      const [mx, mz] = W(lx, 0); bBox(frameM, mx, .22, mz, .04, .04, hw * 2 - .1, ry, info, { shadow: false });
      if (i < mods) {
        const nx = -len / 2 + .06 + (i + 1) * (len - .12) / mods, dl = nx - lx;
        for (const dz of [-hw + .05, hw - .05]) { const [dx, dzz] = W((lx + nx) / 2, dz); bBox(frameM, dx, by / 2 + .04, dzz, Math.hypot(dl, by - .35), .03, .03, ry, info, { rz: Math.atan2(by - .35, dl) * (i % 2 ? 1 : -1), shadow: false }); }
        if (arrows && i % 2 === 0) { const [ax, az] = W((lx + nx) / 2, 0); batch(arrowGeo, arrowM, ax, by + .025, az, 1, 1, 1, ry, info, { shadow: false }); }
      }
    }
  }
  const arrowGeo = (() => { const sh = new THREE.Shape(); sh.moveTo(.18, 0); sh.lineTo(-.02, .12); sh.lineTo(-.02, .05); sh.lineTo(-.18, .05); sh.lineTo(-.18, -.05); sh.lineTo(-.02, -.05); sh.lineTo(-.02, -.12); sh.lineTo(.18, 0); const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); return g; })();
  const arrowM = new THREE.MeshBasicMaterial({ color: 0x6b7280, transparent: true, opacity: .9 });

  // safety mesh fence (yellow posts + wire panels), from (x0,z0) to (x1,z1)
  const fenceTex = canvasTex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(203,213,225,.9)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2); }, { repeat: [10, 15] });
  const fencePanelM = new THREE.MeshStandardMaterial({ map: fenceTex, transparent: true, opacity: .55, alphaTest: .05, side: THREE.DoubleSide, depthWrite: false });
  const fenceGeo = new THREE.PlaneGeometry(1, 1.6);
  const fenceInfo = { title: 'Cerca de proteção', type: 'Segurança', desc: 'Tela metálica com postes amarelos. Ninguém entra na área das máquinas com elas ligadas.' };
  function fenceLine(x0, z0, x1, z1, info = fenceInfo) {
    const len = Math.hypot(x1 - x0, z1 - z0); if (len < .2) return;
    const n = Math.max(1, Math.round(len)), ry = -Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i <= n; i++) bCyl(yellow(), x0 + (x1 - x0) * i / n, 1.0, z0 + (z1 - z0) * i / n, .035, 2.0, info);
    for (let i = 0; i < n; i++) batch(fenceGeo, fencePanelM, x0 + (x1 - x0) * (i + .5) / n, .95, z0 + (z1 - z0) * (i + .5) / n, len / n, 1, 1, ry, info, { shadow: false });
    bBox(yellow(), (x0 + x1) / 2, 1.78, (z0 + z1) / 2, len, .04, .04, ry, info, { shadow: false });
  }

  // ---------- robot arm with jobs: each cycle asks for a pick point and a place point ----------
  function armSolve(reach, wy) {
    let best = null;
    for (let i = 0; i <= 60; i++) {
      const al = -.35 + i * 1.75 / 60, z1 = 1.3 * Math.sin(al), y1 = .8 + 1.3 * Math.cos(al);
      const c = (reach - z1) / 1.2; if (c < -1 || c > 1) continue;
      for (const sgn of [1, -1]) {
        const ga = sgn * Math.acos(c), err = Math.abs(y1 - 1.2 * Math.sin(ga) - wy);
        if (!best || err < best.err) best = { al, be: ga - al, err };
      }
    }
    return best || { al: .3, be: .4 };
  }
  // job(): null when nothing to do, else { from, to, period, onPick(), onPlace() }
  function robotRun(rb, job, { idleYaw = 0, key, waitTask = 'Aguardando caixa' } = {}) {
    const rp = rb.position, P = rb.userData.parts;
    const rest = { al: .05, be: .35 };
    const sm = x => x * x * (3 - 2 * x);
    const lp = (a, b, k) => ({ al: a.al + (b.al - a.al) * k, be: a.be + (b.be - a.be) * k });
    const st = { phase: 'idle', rt: 0, task: waitTask };
    rb.userData.task = st;
    const setPose = (yaw, pose) => { P.turn.rotation.y = yaw; P.a1.rotation.x = pose.al; P.a2.rotation.x = pose.be; P.wrist.rotation.x = -(pose.al + pose.be); };
    state.robots.push(rb); setPose(idleYaw, rest); P.held.visible = false;
    const plan = j => {
      const yA = Math.atan2(j.from.x - rp.x, j.from.z - rp.z), yB = Math.atan2(j.to.x - rp.x, j.to.z - rp.z);
      return { j, yA, yB, pA: armSolve(Math.hypot(j.from.x - rp.x, j.from.z - rp.z), j.from.y + .39), pB: armSolve(Math.hypot(j.to.x - rp.x, j.to.z - rp.z), j.to.y + .39), period: j.period || 3.6 };
    };
    state.anim.push((t, dt) => {
      if (st.phase === 'idle') {
        const j = job();
        if (j) { Object.assign(st, { phase: 'run', rt: 0, grabbed: false, placed: false, plan: plan(j), task: j.task || 'Trabalhando' }); }
        else { st.task = typeof waitTask === 'function' ? waitTask() : waitTask; P.turn.rotation.y = lerpAngle(P.turn.rotation.y, idleYaw, Math.min(1, dt * 2)); P.held.visible = false; return; }
      }
      const pl = st.plan; st.rt += dt; const k = Math.min(1, st.rt / pl.period);
      let yaw, pose; const cur = { al: P.a1.rotation.x, be: P.a2.rotation.x };
      if (k < .15) { yaw = lerpAngle(P.turn.rotation.y, pl.yA, Math.min(1, dt * 8)); pose = lp(rest, pl.pA, sm(k / .15)); }
      else if (k < .25) { yaw = pl.yA; pose = lp(pl.pA, rest, sm((k - .15) / .1)); }
      else if (k < .5) { yaw = lerpAngle(pl.yA, pl.yB, sm((k - .25) / .25)); pose = rest; }
      else if (k < .65) { yaw = pl.yB; pose = lp(rest, pl.pB, sm((k - .5) / .15)); }
      else if (k < .75) { yaw = pl.yB; pose = lp(pl.pB, rest, sm((k - .65) / .1)); }
      else { yaw = lerpAngle(pl.yB, idleYaw, sm((k - .75) / .25)); pose = rest; }
      void cur; setPose(yaw, pose);
      if (!st.grabbed && k >= .15) { st.grabbed = true; pl.j.onPick && pl.j.onPick(); }
      P.held.visible = k >= .15 && k < .65;
      if (!st.placed && k >= .65) { st.placed = true; if (key) state.robotCount[key] = (state.robotCount[key] || 0) + 1; pl.j.onPlace && pl.j.onPlace(); }
      if (k >= 1) { st.phase = 'idle'; st.plan = null; }
    });
    return st;
  }
  // ---------- v5 systems: stations, stacker cranes, docks, pallet movers ----------
  const PDX = -1.0, STY = .56, PICKX = -3.45;
  const frameAnim = []; // visual-only updates, once per frame (not per sub-step)
  const shortN = n => n.length > 26 ? n.slice(0, 25) + '…' : n;
  // trapezoidal motion on one axis; returns true when the target is reached
  function axisStep(o, k, vk, target, vmax, acc, dt) {
    const d = target - o[k], ad = Math.abs(d);
    if (ad < 1e-4) { o[k] = target; o[vk] = 0; return true; }
    let v = Math.abs(o[vk]);
    if (ad <= v * v / (2 * acc) + 1e-3) v = Math.max(.12, v - acc * dt); else v = Math.min(vmax, v + acc * dt);
    const step = v * dt;
    if (step >= ad) { o[k] = target; o[vk] = 0; return true; }
    o[k] += Math.sign(d) * step; o[vk] = Math.sign(d) * v; return false;
  }
  const linStep = (o, k, target, sp, dt) => { const d = target - o[k]; if (Math.abs(d) <= sp * dt) { o[k] = target; return true; } o[k] += Math.sign(d) * sp * dt; return false; };

  // pallet + load exactly like the instanced one in the rack (so taking/returning it is seamless)
  function rackLoad(it) {
    const g = new THREE.Group();
    const pb = .24 + it.level * LEVEL_H;
    g.position.set(it.pos.x, pb, it.pos.z);
    const p = new THREE.Mesh(state.palGeo, state.palMat); p.position.y = .06; p.receiveShadow = true; g.add(p);
    const [sx, sy, sz] = it.scale;
    const b = new THREE.Mesh(state.boxGeo, new THREE.MeshStandardMaterial({ map: state.loadTex, color: state.baseColors[it.idx], roughness: .85 }));
    b.scale.set(sx, sy, sz); b.position.y = .12 + .3 * sy; b.castShadow = true; g.add(b);
    g.userData.item = it;
    return g;
  }
  const ZM = new THREE.Matrix4().makeScale(0, 0, 0);
  function setInstVisible(it, on) {
    const show = on && (state.levelMax == null || it.level < state.levelMax);
    state.boxMesh.setMatrixAt(it.idx, show ? it.m : ZM); state.palMesh.setMatrixAt(it.idx, show ? it.pm : ZM);
    state.boxMesh.instanceMatrix.needsUpdate = true; state.palMesh.instanceMatrix.needsUpdate = true;
  }

  // ---- goods-to-person station at the front of each aisle ----
  function makeStation(a) {
    const z = a.stZ, out = a.k < 4 ? -1 : 1;
    const tex = state.rollTex.clone(); tex.needsUpdate = true;
    const rollMat = new THREE.MeshStandardMaterial({ map: tex, roughness: .3, metalness: .55 });
    const st = { a, z, out, state: 'empty', load: null, it: null, x: PDX, v: 0, n: 0, picked: 0, product: null, tex, claimed: false };
    a.station = st; state.stations.push(st);
    st.pickPos = new THREE.Vector3(-4.35, 0, z); st.putPos = new THREE.Vector3(-4.62, 0, z);
    const info = { title: `Estação de separação ${nn(a.no)}`, type: 'Estação goods-to-person', desc: `O transelevador traz o palete até aqui e o operador de ${a.s.name} separa as caixas do lado de fora da cerca, sem entrar no corredor.`, status: () => ({ empty: 'Esperando o transelevador', out: 'Palete chegando', pick: `Separando ${st.picked}/${st.n} caixas de ${st.product ? shortN(st.product.name) : ''}`, back: 'Devolvendo o palete', ready: 'Palete pronto para voltar à prateleira' })[st.state] };
    st.info = info;
    conveyor(-.6, z, -3.95, z, { info, arrows: false, wide: true, rollMat });
    // safety: fence closing the aisle end, light curtain where the pallet passes, e-stop, mat
    const zs = [a.rowA - .62, a.rowB + .62];
    fenceLine(-2.85, zs[0], -2.85, z - .66); fenceLine(-2.85, z + .66, -2.85, zs[1]);
    for (const zz of zs) fenceLine(-2.85, zz, -.05, zz);
    section({ title: 'Cortina de luz', type: 'Segurança', desc: 'Se alguém passar a mão ou o corpo pela cortina, o transelevador e a esteira param na hora.', status: () => 'Livre · máquina liberada' }, () => {
      const lc = makeLightCurtain(); lc.position.set(-2.85, 0, z); staticG.add(lc);
      const es = makeEStop(); es.position.set(-3.6, 0, z + out * .9); staticG.add(es);
    });
    const matM = mat('antiFatigue', { color: 0x15181d, roughness: .95 });
    const m = mesh(new THREE.BoxGeometry(1.1, .02, 1.3), matM, -4.45, .01, z, false); m.receiveShadow = true; staticG.add(tag(m, { title: 'Tapete antifadiga', type: 'Ergonomia', desc: 'Onde o operador fica em pé separando as caixas.' }));
    // pick-to-light display on a post
    section(info, () => {
      staticG.add(mesh(new THREE.BoxGeometry(.06, 1.5, .06), darkMetal(), -3.3, .75, z - out * .82));
      const disp = mesh(new THREE.BoxGeometry(.36, .22, .08), mat('ptl', { color: 0x111827, emissive: 0x22c55e, emissiveIntensity: .7 }), -3.3, 1.55, z - out * .82, false); staticG.add(disp);
    });
    state.anim.push((t, dt) => {
      if (st.state === 'out' || st.state === 'back') {
        const target = st.state === 'out' ? PICKX : PDX;
        const before = st.x; const done = linStep(st, 'x', target, .7, dt);
        st.v = (st.x - before) / Math.max(dt, 1e-6);
        if (st.load) st.load.position.x = st.x;
        if (done) { st.v = 0; st.state = st.state === 'out' ? 'pick' : 'ready'; }
      } else st.v = 0;
    });
    frameAnim.push(raw => { tex.offset.x -= Math.max(-.12, Math.min(.12, st.v * raw * state.speed / (2 * Math.PI * .036))); });
    st.receive = (load, it) => { staticG.attach(load); st.load = load; st.it = it; st.product = it.product; st.n = 1 + Math.floor(Math.random() * 3); st.picked = 0; st.x = load.position.x; st.state = 'out'; };
    st.giveBack = () => { const l = st.load; st.load = null; st.state = 'empty'; return l; };
    return st;
  }

  // ---- stacker crane: brings a pallet to the station and puts it back in the same slot ----
  function makeCraneFor(a, st) {
    const cr = makeCrane(RACK_H); cr.position.set(PDX, 0, a.z); staticG.add(cr);
    const P = cr.userData.parts;
    const c = { a, st, mesh: cr, P, x: PDX, vx: 0, y: STY + .08, vy: 0, fz: 0, q: [], load: null, task: 'Iniciando', trips: 0 };
    P.carriage.position.y = c.y;
    tag(cr, { title: `Transelevador ${nn(a.no)}`, type: 'Transelevador de 2 colunas', desc: `Anda no trilho do corredor ${nn(a.no)} a até 4 m/s, sobe ${LEVELS} níveis e busca os paletes de ${a.s.name} para a estação de separação.`, status: () => `Automático · x ${c.x.toFixed(1).replace('.', ',')} m · altura ${c.y.toFixed(1).replace('.', ',')} m · ${Math.abs(c.vx).toFixed(1).replace('.', ',')} m/s · ${c.task}`, follow: true, followView: () => { const t = new THREE.Vector3(c.x + 1.5, Math.max(2.2, Math.min(7, c.y + 1)), a.z); return { target: t, pos: new THREE.Vector3(c.x - 9.5, t.y + 3.2, a.z + .6) }; } });
    state.cranes.push(c);
    state.anim.push((t, dt) => craneStep(c, dt));
    return c;
  }
  function planCrane(c) {
    const st = c.st, lim = state.levelMax == null ? LEVELS : Math.max(1, state.levelMax);
    if (st.state !== 'empty') { c.q.push({ until: () => st.state === 'empty', task: 'Aguardando a estação' }); return; }
    let cands = state.inst.filter(it => Math.abs(it.aisleZ - c.a.z) < .1 && !it.out && it.level < lim);
    if (!cands.length) cands = state.inst.filter(it => Math.abs(it.aisleZ - c.a.z) < .1 && !it.out);
    if (!cands.length) { c.q.push({ wait: 3, task: 'Sem paletes neste corredor' }); return; }
    const it = cands[Math.floor(Math.random() * cands.length)];
    const Y0 = .24 + it.level * LEVEL_H - .02, dzR = it.pos.z - c.a.z, dzS = st.z - c.a.z, P = c.P;
    c.q.push(
      { x: it.pos.x, y: Y0, task: `Indo buscar ${it.product.brand} em ${it.code}` },
      { fz: dzR, task: 'Estendendo os garfos' },
      { fn: () => { it.out = true; setInstVisible(it, false); const l = rackLoad(it); staticG.add(l); P.loadAt.attach(l); c.load = l; } },
      { dy: .1, task: 'Levantando o palete' },
      { fz: 0, task: 'Recolhendo os garfos' },
      { x: PDX, y: STY + .08, task: `Levando ${shortN(it.product.name)} para a estação` },
      { fz: dzS, task: 'Entregando na estação' },
      { dy: -.1 },
      { fn: () => { st.receive(c.load, it); c.load = null; } },
      { fz: 0 },
      { until: () => st.state === 'ready', task: 'Aguardando o operador separar' },
      { fz: dzS, task: 'Pegando o palete de volta' },
      { fn: () => { c.load = st.giveBack(); P.loadAt.attach(c.load); } },
      { dy: .1 },
      { fz: 0 },
      { x: it.pos.x, y: Y0 + .1, task: `Devolvendo o palete para ${it.code}` },
      { fz: dzR, task: 'Guardando o palete' },
      { dy: -.1 },
      { fn: () => { c.load.removeFromParent(); c.load = null; it.out = false; setInstVisible(it, true); c.trips++; } },
      { fz: 0, task: 'Recolhendo os garfos' },
    );
  }
  function craneStep(c, dt) {
    if (!c.q.length) planCrane(c);
    const s = c.q[0]; if (!s) return;
    if (s.task) c.task = s.task;
    let done = false;
    if (s.x !== undefined) { const a = axisStep(c, 'x', 'vx', s.x, 4, 1.2, dt), b = axisStep(c, 'y', 'vy', s.y, 1.0, .8, dt); done = a && b; }
    else if (s.fz !== undefined) done = linStep(c, 'fz', s.fz, .75, dt);
    else if (s.dy !== undefined) { if (s.y0 === undefined) s.y0 = c.y; done = linStep(c, 'y', s.y0 + s.dy, .25, dt); }
    else if (s.until) done = s.until();
    else if (s.wait !== undefined) { s.t = (s.t || 0) + dt; done = s.t >= s.wait; }
    else if (s.fn) { s.fn(); done = true; }
    c.mesh.position.x = c.x; c.P.carriage.position.y = c.y; c.P.forks.position.z = c.fz; c.P.mid.position.z = c.fz * .5;
    if (done) c.q.shift();
  }

  // ---- shipping docks: 2 parked trucks being loaded by a robot, case by case ----
  const TCAP = 256;
  function truckSlot(k) { const r = Math.floor(k / 16), rem = k % 16, l = Math.floor(rem / 4), c = rem % 4; return { x: -4.37 + r * .54, y: 1.43 + l * .37, z: -.81 + c * .54 }; }
  function makeDock(k, dz) {
    const { XW0, XEND } = state;
    const side = k === 0 ? -1 : 1, no = nn(k + 1);
    const baseX = XW0 - .45 - 4.2;
    const dock = { k, z: dz, next: 0, sliding: [], loaded: 0, baseX, wait: 0 };
    state.docks.push(dock);
    const dInfo = { title: `Doca ${no}`, type: 'Doca de expedição', desc: `Caminhão encostado sendo carregado pelo robô, caixa por caixa, com as caixas das estações de separação.`, status: () => `${dock.loaded} caixas carregadas · caminhão ${Math.round(dock.next / TCAP * 100)}% cheio`, view: () => flyTo(new THREE.Vector3(XW0 - 1, 1.5, dz), new THREE.Vector3(XW0 + 7, 7, dz + side * 9)) };
    section(dInfo, () => {
      const frameM2 = mat('dockFrame', { color: 0x16181d, roughness: .6 });
      for (const ddz of [-1.75, 1.75]) staticG.add(mesh(new THREE.BoxGeometry(.3, 4.4, .25), frameM2, XW0, 2.2, dz + ddz));
      staticG.add(mesh(new THREE.BoxGeometry(.3, .4, 3.75), frameM2, XW0, 4.3, dz));
      staticG.add(mesh(new THREE.BoxGeometry(.7, .22, 3.9), mat('shelterTop', { color: 0xf1f5f9, roughness: .5 }), XW0 - .45, 4.45, dz));
      for (const ddz of [-1.82, 1.82]) staticG.add(mesh(new THREE.BoxGeometry(.6, 4.3, .14), frameM2, XW0 - .45, 2.2, dz + ddz));
      const door = mesh(new THREE.BoxGeometry(.06, .7, 3.3), new THREE.MeshStandardMaterial({ map: doorPanelTex(), roughness: .5, metalness: .2 }), XW0 + .12, 4.0, dz); staticG.add(door);
      // raised dock with leveler plate reaching into the trailer
      staticG.add(mesh(new THREE.BoxGeometry(1.4, 1.25, 3.2), mat('dockBlock', { color: 0x4b5563, roughness: .8 }), XW0 + .5, .625, dz));
      staticG.add(mesh(new THREE.BoxGeometry(.9, .06, 2.2), metal(), XW0 - .3, 1.25, dz, false));
      { const hl = hazardLine(XW0 + 1.18, dz - 1.6, XW0 + 1.18, dz + 1.6, .12); hl.position.y = 1.26; staticG.add(hl); }
      for (const ddz of [-1.35, 1.35]) staticG.add(mesh(new THREE.BoxGeometry(.18, .45, .3), mat('bumper', { color: 0x0b0c0f, roughness: .9 }), XW0 - .12, 1.0, dz + ddz));
      const lightM = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.5 });
      staticG.add(mesh(new THREE.BoxGeometry(.12, .22, .22), lightM, XW0 + .15, 3.2, dz + 1.9, false));
      const doorTex = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#0f172a'; g.fillRect(0, 0, w, h); g.fillStyle = '#facc15'; g.font = '800 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`DOCA ${no}`, w / 2, h / 2 + 2); });
      const dsign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, .45), glow(new THREE.MeshStandardMaterial({ map: doorTex, emissiveMap: doorTex, emissive: 0xffffff, side: THREE.DoubleSide }), .2, 1)); dsign.rotation.y = Math.PI / 2; dsign.position.set(XW0 + .2, 4.9, dz); staticG.add(dsign);
      // telescopic conveyor tongue into the trailer
      staticG.add(mesh(new THREE.BoxGeometry(1.3, .08, .7), mat('teleConv', { color: C.steel, roughness: .4, metalness: .4 }), XW0 - 1.3, 1.31, dz, false));
      for (const ddz of [-1.45, 1.45]) bBox(yellow(), XW0 - 3.2, .12, dz + ddz, 5.0, .14, .1, 0, null);
      stripes(XW0 + 2.4, dz + side * 2.3, 2.6, 1.0);
    });
    const t = makeTruck(k ? 0x0f172a : 0x1e3a8a); t.position.set(baseX, 0, dz); staticG.add(tag(t, { ...dInfo, title: `Caminhão da doca ${no}`, type: 'Caminhão sendo carregado' }));
    // cases already inside the trailer (instanced, one per slot)
    const im = new THREE.InstancedMesh(caseGeo, cardboardMat(), TCAP); im.frustumCulled = false; im.castShadow = true;
    for (let i = 0; i < TCAP; i++) im.setMatrixAt(i, ZM);
    im.boundingSphere = new THREE.Sphere(new THREE.Vector3(baseX, 2, dz), 7); staticG.add(tag(im, { ...dInfo, title: `Carga do caminhão ${no}` })); dock.im = im;
    const setSlot = i => { const s = truckSlot(i); im.setMatrixAt(i, composeM(baseX + s.x, s.y, dz + s.z, 1, 1, 1)); im.instanceMatrix.needsUpdate = true; };
    dock.next = 40 + Math.floor(Math.random() * 60); for (let i = 0; i < dock.next; i++) setSlot(i);
    // loading robot inside a fenced cell
    const rb = makeRobotArm(); rb.position.set(XW0 + 2.4, 0, dz + side * 1.3);
    const rInfo = { title: `Robô de carga · doca ${no}`, type: 'Braço robótico', desc: 'Pega cada caixa que para no fim da esteira e coloca no caminhão. A caixa desliza até a posição dela dentro do baú.', status: () => `${rs.task} · ${dock.loaded} caixas carregadas`, follow: false };
    staticG.add(tag(rb, rInfo));
    fenceLine(XW0 + 1.25, dz + side * 2.6, XW0 + 3.6, dz + side * 2.6, rInfo); fenceLine(XW0 + 3.6, dz + side * 2.6, XW0 + 3.6, dz + side * .7, rInfo);
    { const gt = makeFenceGate(); gt.position.set(XW0 + 4.15, 0, dz + side * 2.6); staticG.add(tag(gt, { title: 'Portão da célula robótica', type: 'Segurança', desc: 'Portão com intertravamento: se abrir, o robô para na hora.', status: () => 'Fechado e travado' })); }
    const E = new THREE.Vector3(XEND, BELT_Y + CASE.h / 2 + .01, dz);
    const P0 = new THREE.Vector3(XW0 + .55, 1.43, dz);
    const rs = robotRun(rb, () => {
      if (dock.next >= TCAP || dock.wait > 0) return null;
      const f = arrivedAt(E); if (!f) return null;
      f.reserved = true;
      return { from: f.mesh.position.clone(), to: P0, period: 2.9, task: 'Carregando o caminhão', onPick: () => removeFlow(f), onPlace: () => {
        const i = dock.next++, s = truckSlot(i);
        const m = new THREE.Mesh(caseGeo, cardboardMat()); m.castShadow = true; m.position.copy(P0); staticG.add(m);
        const X = v => baseX + v;
        dock.sliding.push({ m, i, pts: [new THREE.Vector3(X(4.3), 1.43, dz), new THREE.Vector3(X(s.x + .6), 1.43, dz), new THREE.Vector3(X(s.x + .6), s.y, dz + s.z), new THREE.Vector3(X(s.x), s.y, dz + s.z)] });
      } };
    }, { idleYaw: Math.atan2(E.x - rb.position.x, E.z - rb.position.z), key: 'd' + k, waitTask: () => dock.next >= TCAP ? 'Caminhão cheio' : 'Aguardando caixa na esteira' });
    state.anim.push((tt, dt) => {
      for (let j = dock.sliding.length - 1; j >= 0; j--) {
        const s = dock.sliding[j], tgt = s.pts[0];
        const d = s.m.position.distanceTo(tgt), sp = 1.0 * dt;
        if (d <= sp) { s.m.position.copy(tgt); s.pts.shift(); if (!s.pts.length) { setSlot(s.i); s.m.removeFromParent(); dock.sliding.splice(j, 1); dock.loaded++; state.shipped++; } }
        else s.m.position.addScaledVector(tmpV.subVectors(tgt, s.m.position).normalize(), sp);
      }
      if (dock.next >= TCAP && !dock.sliding.length) {
        dock.wait += dt;
        if (dock.wait > 6) { for (let i = 0; i < TCAP; i++) im.setMatrixAt(i, ZM); im.instanceMatrix.needsUpdate = true; dock.next = 0; dock.wait = 0; }
      }
    });
    return dock;
  }

  // ---- pallet movers: forklifts, pallet jacks and AGVs, each one inside its own area ----
  const angD = (a, b) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return d; };
  let stackGeo, palFloorGeo;
  function floorPallet() {
    palFloorGeo = palFloorGeo || new THREE.BoxGeometry(1.0, .13, 1.2);
    const m = new THREE.Mesh(palFloorGeo, state.palMat); m.position.y = .065; m.castShadow = true; m.receiveShadow = true; return m;
  }
  function floorLoad(layers) {
    stackGeo = stackGeo || new THREE.BoxGeometry(.98, 1, 1.12);
    const g = new THREE.Group(); g.add(floorPallet());
    if (layers) { const h = layers * .37, b = new THREE.Mesh(stackGeo, mat('stackLoad', { map: state.loadTex, color: 0xd9c4a3, roughness: .85 })); b.scale.y = h; b.position.y = .13 + h / 2; b.castShadow = true; g.add(b); }
    return g;
  }
  function caseLoad(n) {
    const g = new THREE.Group(); g.add(floorPallet()); g.userData.cases = [];
    for (let i = 0; i < n; i++) { const c = new THREE.Mesh(caseGeo, cardboardMat()); c.castShadow = true; c.position.copy(caseSlot(i)); g.add(c); g.userData.cases.push(c); }
    return g;
  }
  function moverSys(mesh, { laneAt, choose, speed = 1.5, onTask, name }) {
    const P = mesh.userData.parts; P.lift.position.y = P.liftDown; P.load.clear();
    const v = { mesh, P, q: [], task: 'Começando o turno', trips: 0, speed, moving: false, load: null, name };
    const setT = t => { if (v.task !== t) { v.task = t; onTask && onTask(t); } };
    const yawN = s => Math.atan2(s.n.x, s.n.z);
    const pose = s => new THREE.Vector3(s.p.x - s.n.x * P.reach, 0, s.p.z - s.n.z * P.reach);
    v.plan = () => {
      const j = choose(v);
      if (!j) { v.q.push({ wait: 1.2, task: 'Aguardando liberação' }); return; }
      const { from, to } = j; from.res = to.res = true;
      const L1 = laneAt(from.p), L2 = laneAt(to.p);
      v.q.push(
        { go: L1, task: `Indo buscar o palete em ${from.label}` },
        { face: yawN(from) }, { lift: P.liftDown }, { go: pose(from), task: 'Encaixando os garfos no palete' },
        { fn: () => { P.load.attach(from.obj); v.load = from.obj; from.obj = null; from.res = false; j.onPick && j.onPick(); } },
        { lift: P.liftUp, task: 'Levantando o palete' },
        { go: L1, rev: true, task: 'Dando ré com o palete' },
        { go: L2, task: `Levando o palete para ${to.label}` },
        { face: yawN(to) }, { go: pose(to), task: `Posicionando em ${to.label}` }, { lift: P.liftDown, task: 'Baixando o palete' },
        { fn: () => { staticG.attach(v.load); to.obj = v.load; v.load = null; to.res = false; v.trips++; state.restocked++; j.onDrop && j.onDrop(); } },
        { go: L2, rev: true, task: 'Dando ré' },
        { wait: .6 + Math.random(), task: 'Conferindo a posição' },
      );
    };
    state.movers.push(v);
    state.anim.push((T, dt) => {
      if (!v.q.length) v.plan();
      const s = v.q[0]; if (!s) return;
      if (s.task) setT(s.task);
      const m = v.mesh; let done = false; v.moving = false;
      if (s.go) {
        const dx = s.go.x - m.position.x, dz = s.go.z - m.position.z, d = Math.hypot(dx, dz);
        if (d < 1e-3) done = true;
        else {
          const yaw = s.rev ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz), diff = angD(m.rotation.y, yaw);
          if (Math.abs(diff) > .03 && d > .08) { const st = 1.6 * dt; m.rotation.y += Math.abs(diff) <= st ? diff : Math.sign(diff) * st; }
          else {
            const sp = (s.rev ? .8 : v.speed) * Math.min(1, .25 + d / 1.2) * dt;
            if (d <= sp) { m.position.x = s.go.x; m.position.z = s.go.z; done = true; } else { m.position.x += dx / d * sp; m.position.z += dz / d * sp; }
            v.moving = true;
          }
          setSensorDir(m, !!s.rev);
        }
      } else if (s.face !== undefined) {
        const diff = angD(m.rotation.y, s.face), st = 1.6 * dt;
        if (Math.abs(diff) <= st) { m.rotation.y = s.face; done = true; } else m.rotation.y += Math.sign(diff) * st;
      } else if (s.lift !== undefined) done = linStep(P.lift.position, 'y', s.lift, .3, dt);
      else if (s.wait !== undefined) { s.t = (s.t || 0) + dt; done = s.t >= s.wait; }
      else if (s.fn) { s.fn(); done = true; }
      if (P.beacon) P.beacon.material.emissiveIntensity = v.moving && (T * 4 % 1) < .5 ? 2.2 : .5;
      if (done) v.q.shift();
    });
    return v;
  }
  // an area = one vehicle lane with a row of pallet spots on each side
  function laneArea({ x0, x1, lane, axis = 'x', pitch = 1.8, off = 2.9, stands = false, fill = .5, code, vehicle, info, speed, seed = 1, title }) {
    const spots = [], r = rng(seed * 101 + 7);
    const spotM = state.spotM || (state.spotM = new THREE.MeshBasicMaterial({ color: 0xeab308, transparent: true, opacity: .75 }));
    let n = 0;
    for (const sg of [-1, 1]) for (let u = x0; u <= x1 + .01; u += pitch) {
      const p = axis === 'x' ? new THREE.Vector3(u, 0, lane + sg * off) : new THREE.Vector3(lane + sg * off, 0, u);
      const nrm = axis === 'x' ? new THREE.Vector3(0, 0, sg) : new THREE.Vector3(sg, 0, 0);
      const s = { p, n: nrm, obj: null, res: false, label: `${code}-${String(++n).padStart(2, '0')}`, y: stands ? .42 : 0 };
      spots.push(s);
      const w = axis === 'x' ? 1.3 : 1.5, d = axis === 'x' ? 1.5 : 1.3;
      for (const [cx, cz, sx, sz] of [[0, -d / 2, w, .05], [0, d / 2, w, .05], [-w / 2, 0, .05, d], [w / 2, 0, .05, d]]) bBox(spotM, p.x + cx, .013, p.z + cz, sx, .004, sz, 0, null, { shadow: false });
      if (stands) { const st = makeStand(); st.position.copy(p); st.rotation.y = Math.atan2(nrm.x, nrm.z); staticG.add(tag(st, { title: 'Base de palete', type: 'Estação do AGV', desc: 'O AGV compacto entra por baixo, levanta o palete e leva para outra base.' })); }
      if (r() < fill) { const l = floorLoad(1 + Math.floor(r() * 3)); l.position.set(p.x, s.y, p.z); l.rotation.y = Math.atan2(nrm.x, nrm.z); staticG.add(tag(l, { title: 'Palete', type: title, desc: `Palete na posição ${s.label}.` })); s.obj = l; }
    }
    // lane: dashed center line + area border
    const lm = state.wLine;
    if (axis === 'x') { for (let u = x0 - .6; u < x1 + .6; u += 1.2) bBox(lm, u + .3, .012, lane, .6, .004, .08, 0, null, { shadow: false }); state.rect(x0 - 1.1, lane - off - .95, x1 + 1.1, lane + off + .95, state.lineMat, .1); }
    else { for (let u = x0 - .6; u < x1 + .6; u += 1.2) bBox(lm, lane, .012, u + .3, .08, .004, .6, 0, null, { shadow: false }); state.rect(lane - off - .95, x0 - 1.1, lane + off + .95, x1 + 1.1, state.lineMat, .1); }
    const laneAt = p => axis === 'x' ? new THREE.Vector3(p.x, 0, lane) : new THREE.Vector3(lane, 0, p.z);
    const start = laneAt(spots[0].p);
    vehicle.position.copy(start); vehicle.rotation.y = axis === 'x' ? Math.PI / 2 : 0;
    if (!vehicle.parent) staticG.add(vehicle);
    const v = moverSys(vehicle, { laneAt, speed, choose: () => {
      const full = spots.filter(s => s.obj && !s.res), empty = spots.filter(s => !s.obj && !s.res);
      if (!full.length || !empty.length) return null;
      const from = full[Math.floor(Math.random() * full.length)];
      const opp = empty.filter(s => s.n.dot(from.n) < 0), pool = opp.length ? opp : empty;
      const to = pool[Math.floor(Math.random() * pool.length)];
      return { from, to, onPick: () => { from.obj = null; }, onDrop: () => { to.obj.userData.info = { title: 'Palete', type: title, desc: `Palete na posição ${to.label}.` }; } };
    } });
    if (info) tag(vehicle, { ...info, status: () => `${v.task} · ${v.trips} viagens hoje`, follow: true });
    return { spots, v };
  }

  function buildYard() {
    const { zR, LANE1, LANE2, L, XW1 } = state;
    const N1 = LANE1 - 2.9, S1 = LANE1 + 2.9;
    const fkInfo = n => ({ title: `Empilhadeira ${n}`, type: 'Empilhadeira elétrica com sensores', desc: 'Empilhadeira elétrica com giroflex, luz azul de aviso no chão à frente, faixas vermelhas laterais e sensor de presença. Anda a no máximo 10 km/h.' });
    const pjInfo = n => ({ title: `Paleteira elétrica ${n}`, type: 'Paleteira elétrica com operador', desc: 'Paleteira de plataforma com operador em pé, sensor de obstáculo, luz azul no chão e giroflex.' });
    // D1: receiving buffer with forklift 02
    laneArea({ x0: -18, x1: -.2, lane: LANE1, code: 'REC', vehicle: makeForklift(C.safety), info: fkInfo('02'), speed: 1.6, seed: 1, title: 'Recebimento', fill: .55 });
    const LZ = (LANE1 + LANE2) / 2; state.label('RECEBIMENTO', -9, LZ, 7, .8, '#ffffff');
    // D3a/b: replenishment buffers with electric pallet jacks
    laneArea({ x0: 25, x1: 33, lane: LANE1, pitch: 2.0, code: 'REP', vehicle: makePalletJack(), info: pjInfo('01'), speed: 1.3, seed: 3, title: 'Reposição', fill: .5 });
    laneArea({ x0: 36.5, x1: 44.5, lane: LANE1, pitch: 2.0, code: 'RPB', vehicle: makePalletJack(), info: pjInfo('02'), speed: 1.3, seed: 4, title: 'Reposição', fill: .5 });
    state.label('REPOSIÇÃO', 34.75, LZ, 7, .8, '#ffffff');
    // D4: AGV area (compact AGV with stands + slim fork AGV) along the bottom
    laneArea({ x0: -18.5, x1: -4.1, lane: LANE2, code: 'AGV', stands: true, vehicle: makeAgvTurntable(), info: { title: 'AGV compacto 01', type: 'AGV de piso baixo', desc: 'Robô baixo que entra embaixo da base, levanta o palete e gira no lugar. Área vermelha no chão é o campo de segurança: se alguém entrar, ele para.' }, speed: 1.1, seed: 5, title: 'Área de AGVs', fill: .45 });
    laneArea({ x0: -1.0, x1: 18.8, lane: LANE2, code: 'BUF', vehicle: makeAgvSlim(1), info: { title: 'AGV de garfo 01', type: 'AGV autônomo de garfo', desc: 'Empilhadeira robô sem operador. O campo vermelho à frente é o scanner de segurança: qualquer obstáculo e ele freia.' }, speed: 1.2, seed: 6, title: 'Pulmão de paletes', fill: .5 });
    state.label('AGVs', -11.3, LANE2 + 4.6, 3, .8, '#ffffff'); state.label('PULMÃO', 8.9, LANE2 + 4.6, 5, .8, '#ffffff');
    // D5: right side, pallets waiting for replenishment, with slim AGV 02
    laneArea({ x0: 4.5, x1: zR - 4, lane: L + 8.5, axis: 'z', pitch: 2.2, code: 'PUL', vehicle: makeAgvSlim(2), info: { title: 'AGV de garfo 02', type: 'AGV autônomo de garfo', desc: 'Organiza os paletes do pulmão lateral sozinho, com scanner de segurança à frente.' }, speed: 1.2, seed: 7, title: 'Pulmão lateral', fill: .45 });
    state.label('PALETES', L + 8.5, zR - 1.6, 5, .9, '#ffffff');
    // chargers, PPE and first aid between the AGV area and the rooms
    section({ title: 'Recarga de baterias', type: 'Carregadores', desc: 'Carregadores das empilhadeiras, paleteiras e AGVs. Área ventilada e sinalizada.', status: () => 'Carregadores prontos' }, () => {
      for (let i = 0; i < 4; i++) { const c = makeCharger(); c.position.set(25 + i * 2.2, 0, state.ZW - .45); c.rotation.y = Math.PI; staticG.add(c); }
      state.rect(23.9, state.ZW - 3.6, 33.6, state.ZW - .9, state.lineMat, .1);
    });
    { const p = makePPE(); p.position.set(38, 0, state.ZW - .45); p.rotation.y = Math.PI; staticG.add(tag(p, { title: 'Estação de EPI', type: 'Segurança', desc: 'Capacetes, coletes refletivos, luvas e óculos. Ninguém entra na área sem EPI.' })); }
    { const f = makeFirstAid(); f.position.set(42, 0, state.ZW - .15); f.rotation.y = Math.PI; staticG.add(tag(f, { title: 'Primeiros socorros', type: 'Segurança', desc: 'Kit de primeiros socorros e lava-olhos de emergência.' })); }

    // D2: palletizing cell + Téo (forklift agent)
    const Sx = [], Rx = [];
    for (let x = 5.5; x <= 21.6; x += 2.0) Sx.push(x);
    for (let x = 14.6; x <= 21.9; x += 1.8) Rx.push(x);
    const spotM = state.spotM;
    const mk = (x, zz, sg, label) => { const s = { p: new THREE.Vector3(x, 0, zz), n: new THREE.Vector3(0, 0, sg), obj: null, res: false, label, y: 0 }; for (const [cx, cz, sx, sz] of [[0, -.75, 1.3, .05], [0, .75, 1.3, .05], [-.65, 0, .05, 1.5], [.65, 0, .05, 1.5]]) bBox(spotM, x + cx, .013, zz + cz, sx, .004, sz, 0, null, { shadow: false }); return s; };
    const S = Sx.map((x, i) => mk(x, N1, -1, `EXP-${nn(i + 1)}`)), R = Rx.map((x, i) => mk(x, S1, 1, `ENT-${nn(i + 1)}`));
    const A = mk(8.0, S1, 1, 'entrada do robô'), B = mk(11.6, S1, 1, 'saída do robô');
    const palInfo = { title: 'Palete de caixas', type: 'Paletização', desc: 'Palete montado caixa por caixa pelo robô paletizador.' };
    const place = (s, l) => { l.position.set(s.p.x, 0, s.p.z); l.rotation.y = Math.atan2(s.n.x, s.n.z); staticG.add(tag(l, palInfo)); s.obj = l; };
    place(A, caseLoad(8)); place(B, caseLoad(0));
    R.slice(0, 3).forEach(s => place(s, caseLoad(8))); S.slice(0, 3).forEach(s => place(s, caseLoad(8)));
    for (let u = 4.2; u < 23; u += 1.2) bBox(state.wLine, u + .3, .012, LANE1, .6, .004, .08, 0, null, { shadow: false });
    state.rect(3.9, N1 - .95, 23.1, S1 + .95, state.lineMat, .1);
    state.label('PALETIZAÇÃO', 4.4, LANE1, 5.4, .7, '#ffffff', Math.PI / 2);
    // robot cell: fence with light curtains where the forklift reaches A and B
    const rInfo = { title: 'Robô paletizador', type: 'Braço robótico', desc: 'Tira as caixas do palete de entrada e monta o palete de saída, uma caixa por vez. Se a empilhadeira entra na cortina de luz, ele para.', status: () => (A.res || B.res) ? 'Parado: empilhadeira na cortina de luz' : `${palRun.task} · ${state.robotCount.pal || 0} caixas` };
    const fz = S1 - .8, bz = S1 + 2.3;
    fenceLine(6.4, fz, 7.35, fz, rInfo); fenceLine(8.65, fz, 10.95, fz, rInfo); fenceLine(12.25, fz, 13.2, fz, rInfo);
    fenceLine(6.4, fz, 6.4, bz, rInfo); fenceLine(13.2, fz, 13.2, bz - 1.2, rInfo); fenceLine(6.4, bz, 13.2, bz, rInfo);
    { const gt = makeFenceGate(); gt.position.set(13.2, 0, bz - .6); gt.rotation.y = Math.PI / 2; staticG.add(tag(gt, { title: 'Portão da célula robótica', type: 'Segurança', desc: 'Portão com intertravamento: se abrir, o robô para na hora.', status: () => 'Fechado e travado' })); }
    for (const x of [8.0, 11.6]) { const lc = makeLightCurtain(); lc.position.set(x, 0, fz); lc.rotation.y = Math.PI / 2; staticG.add(tag(lc, { title: 'Cortina de luz', type: 'Segurança', desc: 'Quando a empilhadeira entra para pegar ou deixar um palete, o robô para automaticamente.', status: () => (A.res || B.res) ? 'Interrompida · robô parado' : 'Livre' })); }
    const rb = makeRobotArm(); rb.position.set(9.8, 0, S1 + 1.15); staticG.add(tag(rb, rInfo));
    const palRun = robotRun(rb, () => {
      if (A.res || B.res || !A.obj || !B.obj) return null;
      const ca = A.obj.userData.cases, cb = B.obj.userData.cases;
      if (!ca || !cb || !ca.length || cb.length >= 8) return null;
      A.obj.updateMatrixWorld(true); B.obj.updateMatrixWorld(true);
      const top = ca[ca.length - 1], slot = caseSlot(cb.length);
      const Bobj = B.obj, Aobj = A.obj;
      return { from: Aobj.localToWorld(top.position.clone()), to: Bobj.localToWorld(slot.clone()), period: 3.0, task: 'Montando palete', onPick: () => { ca.pop(); Aobj.remove(top); }, onPlace: () => { const m = new THREE.Mesh(caseGeo, cardboardMat()); m.castShadow = true; m.position.copy(slot); Bobj.add(m); cb.push(m); } };
    }, { idleYaw: Math.PI, key: 'pal', waitTask: () => (A.res || B.res) ? 'Parado: empilhadeira na cortina de luz' : 'Aguardando palete' });
    const robotBusy = () => palRun.phase === 'run';
    const free = list => list.find(s => !s.obj && !s.res), loaded = list => list.find(s => s.obj && !s.res);
    const teo = state.teoMesh || (state.teoMesh = makeForklift(C.safety));
    teo.userData.parts.load.clear(); teo.userData.parts.lift.position.y = teo.userData.parts.liftDown;
    teo.position.set(Sx[0], 0, LANE1); teo.rotation.y = Math.PI / 2;
    if (!teo.parent) staticG.add(teo);
    const laneAt = p => new THREE.Vector3(p.x, 0, LANE1);
    state.teoMover = moverSys(teo, { laneAt, speed: 1.7, name: 'Téo', onTask: t => { const ag = state.agents.find(x => x.mesh === teo); if (ag) setTask(ag, t); }, choose: () => {
      const nb = B.obj && !B.res ? B.obj.userData.cases.length : -1;
      if (!robotBusy()) {
        if (nb >= 8) { const s = free(S); if (s) return { from: B, to: s }; }
        if (A.obj && !A.res && A.obj.userData.cases.length === 0 && !B.obj && !B.res) return { from: A, to: B };
      }
      if (!A.obj && !A.res) { const r = loaded(R); if (r) return { from: r, to: A }; }
      const nR = R.filter(s => s.obj).length;
      if (nR < 2 || !free(S)) { const s = loaded(S), r = free(R); if (s && r) return { from: s, to: r }; }
      const s = loaded(S), e = S.filter(q => !q.obj && !q.res);
      if (s && e.length) return { from: s, to: e[Math.floor(Math.random() * e.length)] };
      return null;
    } });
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
    const target = new THREE.Vector3((c.x0 + c.x1) / 2 - cw * .03, 0, (c.z0 + c.z1) / 2 + cd * .02);
    const aspect = container.clientWidth / container.clientHeight;
    let pos;
    if (aspect < .9) { const dist = Math.max(cw * 1.6, cd * 1.9); pos = target.clone().add(new THREE.Vector3(-dist * .1, dist * .95, dist * .55)); }
    else { const dist = Math.max(cw * .98, cd * 1.5); pos = target.clone().add(new THREE.Vector3(-dist * .06, dist * .7, dist * .62)); }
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
    x = Math.max(-1, Math.min(state.L - 9, x));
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
  addEventListener('keydown', e => { if (/input|textarea|select/i.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', '+', '=', '-'].includes(k)) { keys.add(k); tw.active = false; if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) state.follow = null; if (k.startsWith('arrow')) e.preventDefault(); } });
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
  // smooth wheel zoom (3D): eases the distance, zooms toward the cursor (or the followed object)
  const zs = { active: false, dist: 0, focus: new THREE.Vector3() }, ndcZ = new THREE.Vector2(), rayZ = new THREE.Raycaster(), groundPl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  renderer.domElement.addEventListener('wheel', e => {
    if (mode !== '3d') return;
    e.preventDefault(); e.stopImmediatePropagation();
    tw.active = false;
    const cur = zs.active ? zs.dist : camera.position.distanceTo(controls.target);
    const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
    zs.dist = Math.min(controls.maxDistance, Math.max(controls.minDistance, cur * Math.exp(Math.max(-240, Math.min(240, dy)) * .0012)));
    zs.focus.copy(controls.target);
    if (!state.follow) {
      const r = renderer.domElement.getBoundingClientRect();
      ndcZ.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      rayZ.setFromCamera(ndcZ, camera);
      const p = new THREE.Vector3();
      if (rayZ.ray.intersectPlane(groundPl, p) && p.distanceTo(camera.position) < 600) zs.focus.copy(p);
    }
    zs.active = true;
  }, { capture: true, passive: false });
  function applyZoom(raw) {
    if (!zs.active || mode !== '3d') return;
    const d = camera.position.distanceTo(controls.target); if (d < 1e-3) { zs.active = false; return; }
    const nd = d + (zs.dist - d) * Math.min(1, raw * 8), ratio = nd / d, ty = controls.target.y;
    camera.position.sub(zs.focus).multiplyScalar(ratio).add(zs.focus);
    controls.target.sub(zs.focus).multiplyScalar(ratio).add(zs.focus);
    const fix = ty - controls.target.y; controls.target.y += fix; camera.position.y += fix;
    if (Math.abs(zs.dist - nd) < .004 * zs.dist) zs.active = false;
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
    if (dimmed && boxMesh && boxMesh.instanceColor) { for (let i = 0; i < state.inst.length; i++) boxMesh.setColorAt(i, state.baseColors[i]); boxMesh.instanceColor.needsUpdate = true; dimmed = false; }
  }
  function highlight(ids) {
    clearHighlights(); if (!ids.length || !boxMesh) return;
    const set = new Set(ids), dim = new THREE.Color(.2, .22, .28), w = new THREE.Color(1, 1, 1); let n = 0;
    state.inst.forEach((it, i) => {
      const on = set.has(it.product.id); boxMesh.setColorAt(i, on ? state.baseColors[i] : dim);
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
    if (info.follow && !obj.isInstancedMesh) {
      objHelper.box.setFromObject(obj); objHelper.visible = true; state.selected = { kind: 'object', info, obj };
      const c = objHelper.box.getCenter(new THREE.Vector3()), sz = objHelper.box.getSize(new THREE.Vector3()).length();
      if (info.followView && mode !== '2d') { const v = info.followView(); flyTo(v.target, v.pos); } else focusPoint(c, Math.max(.42, Math.min(1.2, 6 / Math.max(2, sz))), Math.min(3, Math.max(1, c.y)));
      setFollow(obj);
      onSelect && onSelect({ kind: 'object', info });
      return;
    }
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
    dynamicG.add(a.mesh); makeLabel(a); a.queue = []; a.task = a.task || 'Começando o turno'; a.walkT = Math.random() * 10;
    state.agents.push(a);
  }
  function setTask(a, t) { a.task = t; if (a.labelEl) a.labelEl.textContent = t; }
  function carryProduct(a, p) {
    const c = a.mesh.userData.parts.carry; c.clear();
    if (p) { const m = new THREE.Mesh(caseGeo, cardboardMat()); m.castShadow = true; c.add(m); }
    c.visible = !!p;
  }

  // ---------- boxes on the conveyors: they never vanish, only a robot takes them at the end ----------
  let flowId = 0;
  function removeFlow(f) {
    const i = state.flows.indexOf(f); if (i >= 0) state.flows.splice(i, 1);
    for (const k in state.locks) if (state.locks[k] === f) delete state.locks[k];
    f.mesh.removeFromParent();
  }
  function arrivedAt(P) { return state.flows.find(f => f.done && !f.reserved && Math.hypot(f.mesh.position.x - P.x, f.mesh.position.z - P.z) < .5); }
  function startFree(P) { return !state.flows.some(f => Math.hypot(f.mesh.position.x - P.x, f.mesh.position.z - P.z) < .72); }
  function flowBox(path, p, special) {
    const m = new THREE.Mesh(caseGeo, cardboardMat()); m.castShadow = true;
    if (p) m.userData = { product: p, kind: 'belt' };
    const y = BELT_Y + CASE.h / 2 + .01;
    const pts = path.map(v => new THREE.Vector3(v.x, y, v.z)), keys = path.map(v => v.key || null);
    m.position.copy(pts[0]); dynamicG.add(m);
    if (special) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(CASE.w + .08, CASE.h + .08, CASE.d + .08)), new THREE.LineBasicMaterial({ color: 0x22c55e })));
    const item = { mesh: m, pts, keys, i: 1, product: p, id: ++flowId, done: false, reserved: false, lockKey: null };
    state.flows.push(item);
    return item;
  }

  const rnd = arr => arr[Math.floor(Math.random() * arr.length)];
  const shortName = n => n.length > 26 ? n.slice(0, 25) + '…' : n;

  // operators work outside the fence: the crane brings the pallet, they pick the cases and put them on the belt
  function planWorker(a) {
    const sts = a.stations || [];
    if (!sts.length) { a.queue.push({ wait: 3, task: 'Organizando o setor' }); return; }
    const here = sts.slice().sort((p, q) => Math.abs(p.z - a.mesh.position.z) - Math.abs(q.z - a.mesh.position.z));
    const st = here.find(s => s.state === 'pick' && !s.claimed);
    if (!st) {
      const next = here.find(s => s.state === 'out') || here[0];
      if (a.mesh.position.distanceTo(next.pickPos) > .05) a.queue.push({ walk: [next.pickPos.clone()], task: `Indo para a estação ${nn(next.a.no)}` });
      a.queue.push({ wait: .8, face: Math.PI / 2, task: 'Aguardando o transelevador trazer o palete' });
      return;
    }
    st.claimed = true;
    const p = st.product, n = st.n;
    if (a.mesh.position.distanceTo(st.pickPos) > .05) a.queue.push({ walk: [st.pickPos.clone()], task: `Indo para a estação ${nn(st.a.no)}` });
    for (let i = 0; i < n; i++) {
      a.queue.push(
        { wait: 1.6, task: `Separando ${i + 1} de ${n} caixas de ${shortName(p.name)}`, face: Math.PI / 2, reach: 1, end: () => { carryProduct(a, p); state.picked++; st.picked = i + 1; } },
        { walk: [st.putPos.clone()], task: 'Levando a caixa para a esteira' },
        { face: -Math.PI / 2, wait: .7, until: () => startFree(st.beltStart), task: 'Colocando a caixa na esteira', end: () => { carryProduct(a, null); flowBox(st.path, p); } },
        { walk: [st.pickPos.clone()], task: i < n - 1 ? 'Voltando ao palete' : 'Liberando o palete' },
      );
    }
    a.queue.push({ wait: .4, face: Math.PI / 2, task: 'Liberando o palete para voltar à prateleira', end: () => { st.claimed = false; st.state = 'back'; } });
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

  function initAgents() {
    const workers = [
      { name: 'Lucas', sector: 'pep', skin: SKINS[0], hair: 0x3b2314 },
      { name: 'Bia', sector: 'kor', skin: SKINS[4], hair: 0x111111 },
      { name: 'Mohammad', sector: 'cos', skin: SKINS[2], hair: 0x0f0f0f, beard: true },
      { name: 'Davi', sector: 'perf', skin: SKINS[3], hair: 0x111111 },
    ];
    for (const w of workers) {
      const s = SECTORS.find(x => x.id === w.sector);
      const mesh = makePerson({ shirt: 0x1f2937, vest: C.orange, helmet: 0xf8fafc, skin: w.skin, hair: w.hair, beard: w.beard, pants: 0x27303f });
      const sts = state.stations.filter(st => st.a.s.id === w.sector);
      addAgent({ id: 'w-' + w.sector, kind: 'worker', name: w.name, role: `Operador de ${s.name}`, sector: w.sector, color: s.color, initials: w.name[0],
        mesh, start: sts[0] ? sts[0].pickPos.clone() : new THREE.Vector3(state.XL, 0, 0), plan: planWorker, stations: sts });
    }
    const m = state.meeting;
    addAgent({ id: 'CW', kind: 'boss', name: 'CW', role: 'Chefe · sócio', color: '#0ea5e9', initials: 'CW', mesh: makePerson({ boss: true, shirt: 0x0f172a, pants: 0x111827, skin: SKINS[1], hair: 0x1a1a1a, tie: 0x0ea5e9, tablet: true }), start: m ? m.seats[0].pos.clone() : new THREE.Vector3(), plan: planBoss });
    addAgent({ id: 'IK', kind: 'boss', name: 'IK', role: 'Chefe · sócio', color: '#f59e0b', initials: 'IK', mesh: makePerson({ boss: true, shirt: 0x374151, pants: 0x1f2937, skin: SKINS[0], hair: 0x4a3423, tie: 0xf59e0b }), start: m ? m.seats[5].pos.clone() : new THREE.Vector3(), plan: planBoss });
    const teo = state.teoMesh;
    if (teo) addAgent({ id: 'forklift', kind: 'forklift', name: 'Téo', role: 'Empilhadeira · paletização', color: '#f97316', initials: 'T', mesh: teo, start: teo.position.clone(), task: state.teoMover ? state.teoMover.task : 'Começando o turno', plan: () => {} });
  }

  function updateAgent(a, dt) {
    if (a.kind === 'forklift') return; // driven by its pallet mover
    if (!a.queue.length) a.plan(a);
    const step = a.queue[0]; if (!step) return;
    if (step.task && a.task !== step.task) setTask(a, step.task);
    const P = a.mesh.userData.parts;
    if (step.walk) {
      if (a.sitting) { a.sitting = false; if (P.rig) poseSit(a.mesh, 0); }
      if (!step.walk.length) { step.after && step.after(); a.queue.shift(); return; }
      const target = step.walk[0];
      tmpV.subVectors(target, a.mesh.position); tmpV.y = 0;
      const d = tmpV.length(), v = 1.3 * dt;
      if (d <= v) { a.mesh.position.copy(target); step.walk.shift(); }
      else {
        a.mesh.position.addScaledVector(tmpV.normalize(), v);
        a.mesh.rotation.y = lerpAngle(a.mesh.rotation.y, Math.atan2(tmpV.x, tmpV.z), Math.min(1, dt * 9));
      }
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
      if (step.t === undefined) {
        step.t = 0; step.start && step.start();
        if (step.sit) { a.mesh.position.copy(step.sit.pos); a.mesh.rotation.y = step.sit.yaw; a.sitting = true; poseSit(a.mesh, 1); }
      }
      if (step.face !== undefined) a.mesh.rotation.y = lerpAngle(a.mesh.rotation.y, step.face, Math.min(1, dt * 6));
      if (!step.until || step.until()) step.t += dt;
      if (a.sitting) {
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
          const w = Math.sin(k * 5) * .2;
          P.shL.rotation.x = -1.3 + w; P.shR.rotation.x = -1.3 - w; P.elL.rotation.x = P.elR.rotation.x = -.35;
          P.head.rotation.x = .25;
        } else {
          P.shL.rotation.x = P.carry.visible ? -1.1 : -.25; P.shR.rotation.x = P.carry.visible ? -1.1 : -.25;
          P.head.rotation.x *= .9;
        }
      }
      if (step.t >= step.wait) {
        step.end && step.end(); a.queue.shift();
        P.shR.rotation.z = 0; P.shL.rotation.z = 0;
      }
    }
  }
  const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
  function highlightBlink(slot) {
    const l = new THREE.LineSegments(hlGeo, new THREE.LineBasicMaterial({ color: 0x22c55e }));
    l.position.copy(slot.pos); dynamicG.add(l); setTimeout(() => dynamicG.remove(l), 2400 / state.speed);
  }
  // ---------- Conveyor flow: follow the arrows, keep distance, wait at merges, stop at the end ----------
  const FLOW_S = .62;
  function updateFlows(dt) {
    // orders placed from the app enter at their station belt when it is free
    for (let i = state.shipQ.length - 1; i >= 0; i--) { const q = state.shipQ[i]; if (startFree(q.st.beltStart)) { flowBox(q.st.path, q.p, true); state.shipQ.splice(i, 1); } }
    const F = state.flows, v = BELT_SPEED * dt, L = state.locks, S = FLOW_S;
    for (const f of F) {
      if (f.done) continue;
      const m = f.mesh, tgt = f.pts[f.i];
      if (!tgt) { f.done = true; continue; }
      // release the merge we just went through once we are clear of it
      if (f.lockKey && f.i > f.lockIdx && Math.hypot(m.position.x - f.lockNode.x, m.position.z - f.lockNode.z) > S + .02) { if (L[f.lockKey] === f) delete L[f.lockKey]; f.lockKey = null; }
      const dx0 = tgt.x - m.position.x, dz0 = tgt.z - m.position.z, d = Math.hypot(dx0, dz0);
      const dx = d > 1e-5 ? dx0 / d : 0, dz = d > 1e-5 ? dz0 / d : 0;
      const key = f.keys[f.i];
      if (key && f.lockKey !== key && d < S + .35) {
        if (L[key] && L[key] !== f) continue; // someone else is crossing this merge
        if (f.lockKey && L[f.lockKey] === f) delete L[f.lockKey];
        L[key] = f; f.lockKey = key; f.lockIdx = f.i; f.lockNode = tgt;
      }
      const step = Math.min(v, d), nx = m.position.x + dx * step, nz = m.position.z + dz * step;
      let blocked = false;
      for (const g of F) {
        if (g === f) continue;
        const gx = g.mesh.position.x, gz = g.mesh.position.z;
        if ((gx - m.position.x) * dx + (gz - m.position.z) * dz <= 0) continue;
        const ex = gx - nx, ez = gz - nz;
        if (ex * ex + ez * ez < S * S) { blocked = true; break; }
      }
      if (blocked) continue;
      if (d <= v) { m.position.x = tgt.x; m.position.z = tgt.z; f.i++; if (!f.pts[f.i]) f.done = true; }
      else { m.position.x = nx; m.position.z = nz; }
    }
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
    if (state.padM) state.padM.color.set(day ? 0x5b616b : 0x16191f);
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
    if (hit.product) {
      deselect(); objHelper.box.setFromObject(hit.mesh); objHelper.visible = true; state.selected = { kind: 'object', obj: hit.mesh };
      focusPoint(hit.mesh.position, 1.25, 1); setFollow(hit.mesh);
      onSelect && onSelect({ kind: 'product', product: hit.product, moving: true }); return;
    }
    if (hit.info) selectObject(hit.object, hit.info, hit.point);
  });
  renderer.domElement.addEventListener('dblclick', e => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const p = new THREE.Vector3(); if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p)) { state.follow = null; focusPoint(p, 1.1, .5); }
  });
  let lastMove = 0;
  renderer.domElement.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons) return; const now = performance.now(); if (now - lastMove < 90) return; lastMove = now;
    const h = pick(e); renderer.domElement.style.cursor = h && !(h.info && h.seeThrough) ? 'pointer' : '';
  });
  function resolveHit(h) {
    if (h.object === boxMesh) return state.inst[h.instanceId] && !state.inst[h.instanceId].out ? { inst: state.inst[h.instanceId] } : null;
    let see = false;
    for (let p = h.object; p && p !== staticG && p !== dynamicG; p = p.parent) {
      if (p.userData.seeThrough) see = true;
      if (p.userData.agent) return { agent: p.userData.agent };
      if (p.userData.product) return { product: p.userData.product, mesh: p };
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
    showLabelFor(a); objHelper.visible = false;
    onSelect && onSelect({ kind: 'agent', agent: a });
    if (!fly) { setFollow(a.mesh); return; }
    if (a.kind === 'boss' && state.meetingRoom) { state.follow = null; roomView(state.meetingRoom); return; }
    focusPoint(a.mesh.position, a.kind === 'forklift' ? .9 : 1.35, 1.1);
    setFollow(a.mesh);
  }

  // ---------- Follow: the camera moves with the selected object, orbit and zoom keep working ----------
  const lastFollow = new THREE.Vector3(), _fp = new THREE.Vector3(); let followInit = false;
  function setFollow(mesh) { state.follow = mesh ? { mesh } : null; followInit = true; }
  function updateFollow() {
    const f = state.follow; if (!f) return;
    f.mesh.getWorldPosition(_fp);
    if (followInit) { lastFollow.copy(_fp); followInit = false; return; }
    const dx = _fp.x - lastFollow.x, dy = _fp.y - lastFollow.y, dz = _fp.z - lastFollow.z;
    lastFollow.copy(_fp);
    if (dx * dx + dz * dz > 36) return;
    const d = tmpV.set(dx, f.mesh.isMesh ? dy : 0, dz);
    if (tw.active) { tw.toT.add(d); tw.toP.add(d); if (mode === '2d') tw.toT.y = 0; }
    else { controls.target.add(d); camera.position.add(d); if (mode === '2d') ortho.position.set(controls.target.x, 120, controls.target.z); }
    if (objHelper.visible && state.selected && state.selected.obj === f.mesh) objHelper.box.setFromObject(f.mesh);
  }

  // ---------- Loop ----------
  const clock = new THREE.Clock(); let miniRect = null, fpsAcc = 0, frames = 0, agentsAcc = 0, T = 0;
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h); labelRenderer.setSize(w, h);
    persp.aspect = w / h; persp.updateProjectionMatrix(); fitCameras();
    miniRect = miniEl && getComputedStyle(miniEl).display !== 'none' && !document.body.classList.contains('clean') ? miniEl.getBoundingClientRect() : null;
  }
  addEventListener('resize', resize);
  const camMarker = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  camMarker.rotation.x = -Math.PI / 2; camMarker.position.y = 14; camMarker.layers.set(1); scene.add(camMarker);
  let paused = false;
  function simulate(dt) {
    for (const a of state.agents) updateAgent(a, dt);
    updateFlows(dt);
    for (const f of state.anim) f(T, dt);
  }
  function loop() {
    requestAnimationFrame(loop);
    const real = clock.getDelta(), raw = Math.min(real, .1);
    if (paused) return;
    // simulation in small sub-steps so high speeds stay exact (no box skips a check)
    let left = raw * state.speed; const n = Math.min(25, Math.ceil(left / .05));
    const h = left / Math.max(1, n);
    for (let i = 0; i < n; i++) { T += h; simulate(h); }
    if (tw.active) {
      tw.t = Math.min(1, tw.t + Math.min(real, .3) / tw.dur); const k = ease(tw.t);
      controls.target.lerpVectors(tw.fromT, tw.toT, k);
      if (mode === '2d') { ortho.position.set(controls.target.x, 120, controls.target.z); ortho.zoom = tw.fromZ + (tw.toZ - tw.fromZ) * k; ortho.updateProjectionMatrix(); }
      else camera.position.lerpVectors(tw.fromP, tw.toP, k);
      if (tw.t >= 1) tw.active = false;
    }
    updateFollow();
    applyZoom(raw); applyKeys(raw); clampTarget();
    controls.update();
    // rollers turn the way the boxes go (capped so fast-forward never looks backwards)
    if (state.rollTex) state.rollTex.offset.x += Math.min(.12, BELT_SPEED * raw * state.speed / (2 * Math.PI * .036));
    for (const f of frameAnim) f(raw);
    renderer.setViewport(0, 0, container.clientWidth, container.clientHeight); renderer.setScissorTest(false);
    renderer.render(scene, camera); labelRenderer.render(scene, camera);
    if (miniRect && miniRect.width > 0) {
      camMarker.position.set(controls.target.x, 14, controls.target.z);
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

  function applyLevels() {
    const n = state.levelMax == null ? LEVELS : state.levelMax, Z = new THREE.Matrix4().makeScale(0, 0, 0);
    const bm = state.boxMesh, pm = state.palMesh; if (!bm || !pm) return;
    state.inst.forEach((it, i) => { const show = it.level < n && !it.out; bm.setMatrixAt(i, show ? it.m : Z); pm.setMatrixAt(i, show ? it.pm : Z); });
    bm.instanceMatrix.needsUpdate = true; pm.instanceMatrix.needsUpdate = true; bm.computeBoundingSphere(); pm.computeBoundingSphere();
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
      [...state.flows].forEach(removeFlow); state.locks = {};
      build(products);
      for (const a of state.agents) {
        a.queue = []; a.sitting = false; if (a.mesh.userData.parts.rig) poseSit(a.mesh, 0);
        if (a.kind === 'worker') { a.stations = state.stations.filter(st => st.a.s.id === a.sector); if (a.stations[0]) a.mesh.position.copy(a.stations[0].pickPos); carryProduct(a, null); }
        if (a.kind === 'boss') { if (state.meeting) a.mesh.position.copy(state.meeting.seats[a.id === 'CW' ? 0 : 5].pos); carryProduct(a, null); }
        if (a.kind === 'forklift' && state.teoMesh && state.teoMesh.parent !== dynamicG) dynamicG.add(state.teoMesh);
      }
    },
    setMode, nav, home: () => { state.follow = null; home(); },
    setLevels(n) { state.levelMax = n; applyLevels(); },
    view(t, p) { state.follow = null; flyTo(new THREE.Vector3(...t), new THREE.Vector3(...p), null, true); },
    setSpeed(s) { state.speed = s; },
    setDayNight(m) { state.dayMode = m === 'day' ? 'day' : 'night'; applyDayNight(); },
    get dayMode() { return state.dayMode; },
    toggleLabels(on) { state.showAll = on; showLabelFor(state.labelAgent); },
    focusSector(id) {
      const i = state.sectorInfo[id]; if (!i) return; highlight([]); state.follow = null;
      const t = new THREE.Vector3(state.L / 2, 1, i.cz);
      if (mode === '2d') flyTo(t, null, 2.2); else flyTo(t, t.clone().add(new THREE.Vector3(-state.L * .3, 20, 24)));
    },
    focusBrand(sector, brand) {
      const ids = (state.bySector[sector] || []).filter(p => p.brand === brand).map(p => p.id); highlight(ids); state.follow = null;
      const s = state.slots.get(ids[0]); if (!s) return;
      const t = s.pos.clone(); t.y = Math.max(2.4, s.pos.y);
      if (mode === '2d') flyTo(new THREE.Vector3(t.x, 0, t.z), null, 4); else flyTo(t, new THREE.Vector3(t.x - 7, t.y + 5, s.aisleZ + (s.f > 0 ? 8 : -8)));
    },
    selectProduct, deselect: () => { deselect(); clearHighlights(); },
    focusAgent(id) { const a = state.agents.find(x => x.id === id); if (a) selectAgent(a, true); },
    follow(i) { const c = state.cranes[i]; if (c) selectObject(c.mesh, c.mesh.userData.info); },
    ship(p, qty = 1) {
      const s = state.slots.get(p.id); if (!s) return;
      const st = state.stations.find(x => Math.abs(x.a.z - s.aisleZ) < .1); if (!st) return;
      for (let i = 0; i < Math.min(qty, 6); i++) state.shipQ.push({ st, p });
      highlightBlink(s);
    },
    pause(v) { paused = v; if (!v) clock.getDelta(); },
    refreshMini() { resize(); },
    resize, get agents() { return state.agents; }, get state() { return state; }, get camera() { return camera; }, get canvas() { return renderer.domElement; },
  };
}
