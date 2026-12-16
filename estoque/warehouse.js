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
const FILL = .7; // ocupação das prateleiras: volume parecido com a referência
const BAYS = 24; // vãos por fileira
// corredores por setor (14 no total, como a planta de referência); Coreanos tem mais produtos
const AISLES_OF = { pep: 4, kor: 5, cos: 2, perf: 3 };
const PCY = .5; // altura da esteira de paletes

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

// etiqueta do palete: papel branco, foto do produto e a marca embaixo
function drawTag(g, W, H, p, sector, img) {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  g.fillStyle = sector.color || '#2563eb'; g.fillRect(0, 0, W, 14);
  if (img) { const s = Math.min((W - 24) / img.width, (H - 70) / img.height); const w = img.width * s, h = img.height * s; g.drawImage(img, (W - w) / 2, 20 + (H - 70 - h) / 2, w, h); }
  else { g.fillStyle = '#e2e8f0'; g.fillRect(40, 26, W - 80, H - 84); }
  g.fillStyle = '#0f172a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const t = String(p.brand || '').toUpperCase(); let fs = 30; g.font = `900 ${fs}px Arial`; while (g.measureText(t).width > W - 20 && fs > 14) { fs--; g.font = `900 ${fs}px Arial`; }
  g.fillText(t, W / 2, H - 30);
  g.strokeStyle = 'rgba(15,23,42,.35)'; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4);
}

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
        c.fillStyle = '#cfa36c'; c.fillRect(w / 2 - 9, 0, 18, h);
    c.fillStyle = 'rgba(80,50,20,.12)'; c.fillRect(0, 0, w, 2); c.fillRect(0, h - 2, w, 2); c.fillRect(0, 0, 2, h); c.fillRect(w - 2, 0, 2, h);
    c.fillStyle = '#f4f4f2'; c.fillRect(w - 38, h - 44, 28, 34); c.fillStyle = '#555'; for (let y = h - 40; y < h - 14; y += 5) c.fillRect(w - 35, y, 22, 1.5);
  });
  return mat('card', { map: cardTexC, color: 0xffffff, roughness: .9 });
}

function mesh(geo, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z);
  if (shadow) m.castShadow = true;
  return m;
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

// ---------- Chair / props ----------
function makeChair(color = 0x111827) {
  const g = new THREE.Group(); const m = mat('chair' + color, { color, roughness: .6 });
  g.add(mesh(new THREE.BoxGeometry(.46, .07, .44), m, 0, .46, 0));
  g.add(mesh(new THREE.BoxGeometry(.46, .5, .06), m, 0, .76, -.22));
  g.add(mesh(new THREE.CylinderGeometry(.03, .03, .4, 8), metal(), 0, .24, 0));
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const l = mesh(new THREE.BoxGeometry(.04, .03, .28), metal(), Math.sin(a) * .13, .04, Math.cos(a) * .13); l.rotation.y = a; g.add(l); }
  return g;
}
// executive lounge chair: black padded seat and back, chrome arms and five-star base (faces +z)
function makeExecChair() {
  const g = new THREE.Group();
  const pad = mat('execPad', { color: 0x16181c, roughness: .55 }), chrome = mat('chromeC', { color: 0xd4d8de, metalness: .2, roughness: .35 });
  for (let i = 0; i < 3; i++) { const c = mesh(new THREE.BoxGeometry(.48, .05, .15), pad, 0, .47, -.17 + i * .155); g.add(c); }
  for (let i = 0; i < 4; i++) { const c = mesh(new THREE.BoxGeometry(.48, .14, .06), pad, 0, .6 + i * .135, -.25 - i * .012); c.rotation.x = -.1; g.add(c); }
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(.02, .5, .03), chrome, s * .26, .85, -.27, false));
    g.add(mesh(new THREE.BoxGeometry(.04, .025, .38), pad, s * .28, .64, -.04, false));
    g.add(mesh(new THREE.BoxGeometry(.02, .18, .02), chrome, s * .28, .55, .1, false));
  }
  g.add(mesh(new THREE.CylinderGeometry(.03, .03, .36, 10), chrome, 0, .25, 0));
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const l = mesh(new THREE.BoxGeometry(.035, .03, .3), chrome, Math.sin(a) * .14, .06, Math.cos(a) * .14); l.rotation.y = a; g.add(l); g.add(mesh(new THREE.SphereGeometry(.028, 8, 6), pad, Math.sin(a) * .29, .03, Math.cos(a) * .29, false)); }
  return g;
}
// task chair: red seat, grey mesh back with red frame (faces +z)
function makeTaskChair() {
  const g = new THREE.Group();
  const red = mat('taskRed', { color: 0xc4161c, roughness: .55 }), meshM = mat('taskMesh', { color: 0x6b7280, roughness: .8 }), blk = mat('taskBlk', { color: 0x1f2329, roughness: .6 }), chrome = mat('chromeC', { color: 0xd4d8de, metalness: .2, roughness: .35 });
  g.add(mesh(new THREE.BoxGeometry(.48, .07, .46), red, 0, .47, .01));
  const back = mesh(new THREE.BoxGeometry(.44, .52, .03), meshM, 0, .8, -.23); back.rotation.x = -.08; g.add(back);
  for (const s of [-1, 1]) { const f = mesh(new THREE.BoxGeometry(.03, .56, .05), red, s * .23, .8, -.235, false); f.rotation.x = -.08; g.add(f); }
  const top = mesh(new THREE.BoxGeometry(.49, .04, .05), red, 0, 1.07, -.255, false); g.add(top);
  for (const s of [-1, 1]) { g.add(mesh(new THREE.BoxGeometry(.04, .2, .04), blk, s * .25, .58, -.02, false)); g.add(mesh(new THREE.BoxGeometry(.06, .025, .24), blk, s * .25, .68, .0, false)); }
  g.add(mesh(new THREE.CylinderGeometry(.03, .03, .38, 10), chrome, 0, .25, 0));
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const l = mesh(new THREE.BoxGeometry(.035, .03, .3), chrome, Math.sin(a) * .14, .06, Math.cos(a) * .14); l.rotation.y = a; g.add(l); g.add(mesh(new THREE.SphereGeometry(.028, 8, 6), blk, Math.sin(a) * .29, .03, Math.cos(a) * .29, false)); }
  return g;
}
// oval ring conference table (stadium shape with an open centre), top at y .76
function makeRingTable(L = 4.9, W = 2.0, holeL = 3.0, holeW = .7) {
  const g = new THREE.Group();
  const stadium = (l, w) => { const s = new THREE.Shape(), r = w / 2, h = l / 2 - r; s.moveTo(-h, -r); s.lineTo(h, -r); s.absarc(h, 0, r, -Math.PI / 2, Math.PI / 2, false); s.lineTo(-h, r); s.absarc(-h, 0, r, Math.PI / 2, Math.PI * 1.5, false); return s; };
  const sh = stadium(L, W), hole = stadium(holeL, holeW); sh.holes.push(new THREE.Path(hole.getPoints(32)));
  const geo = new THREE.ExtrudeGeometry(sh, { depth: .05, bevelEnabled: false, curveSegments: 24 }); geo.rotateX(-Math.PI / 2);
  const top = mesh(geo, mat('ringTop', { color: 0x4a4f56, roughness: .45 }), 0, .71, 0); g.add(top);
  const chrome = mat('chromeC', { color: 0xd4d8de, metalness: .2, roughness: .35 });
  const mid = (L / 2 - W / 2 + holeL / 2 - holeW / 2) / 2, rz = (W / 2 + holeW / 2) / 2;
  for (const x of [-mid * 1.6, -mid * .5, mid * .5, mid * 1.6]) for (const z of [-rz, rz]) { g.add(mesh(new THREE.CylinderGeometry(.03, .03, .7, 10), chrome, x, .355, z)); g.add(mesh(new THREE.CylinderGeometry(.12, .12, .015, 16), chrome, x, .008, z, false)); }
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
// ---------- realistic people: Microsoft Rocketbox avatars (MIT), driven by the same joints as the simple rig ----------
const AV = { cache: {}, loader: null, list: [] };
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
function loadAvatar(file) {
  if (!AV.cache[file]) {
    AV.loader = AV.loader || new THREE.GLTFLoader();
    AV.cache[file] = new Promise((res, rej) => AV.loader.load(new URL('people/' + file + '.glb', import.meta.url).href, g => res(g.scene), undefined, rej));
  }
  return AV.cache[file];
}
// rotation of obj expressed in the space of root
function rotIn(obj, root, out) {
  out.identity();
  for (let o = obj; o && o !== root; o = o.parent) out.premultiply(o.quaternion);
  return out;
}
function attachAvatar(person, file, height = 1.76) {
  loadAvatar(file).then(src => {
    const model = THREE.cloneSkinned(src);
    const P = person.userData.parts, g = person;
    const holder = new THREE.Group(); holder.add(model);
    const bones = {}; model.traverse(o => { if (o.isBone) bones[o.name] = o; if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.userData.noMerge = true; if (o.material) o.material.metalness = 0; } });
    const B = n => bones['Bip01_' + n.replace(' ', '_')] || bones['Bip01 ' + n];
    if (!B('Pelvis') || !B('Head')) return;
    // face +z: eyes are in front of the head
    model.updateMatrixWorld(true);
    const head = B('Head').getWorldPosition(new THREE.Vector3()), eye = (B('LEye') || B('Head')).getWorldPosition(new THREE.Vector3()).add((B('REye') || B('Head')).getWorldPosition(new THREE.Vector3())).multiplyScalar(.5);
    model.rotation.y = -Math.atan2(eye.x - head.x, eye.z - head.z);
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true), s = height / Math.max(.5, box.max.y - box.min.y);
    holder.scale.setScalar(s); holder.position.set(-(box.max.x + box.min.x) / 2 * s, -box.min.y * s, -(box.max.z + box.min.z) / 2 * s);
    P.rig.add(holder); g.updateMatrixWorld(true);
    // arms down: the avatars come in T-pose, the simple rig rests with arms hanging
    const toG = new THREE.Matrix4();
    for (const side of ['L', 'R']) {
      const up = B(side + '_UpperArm'), fo = B(side + '_Forearm'); if (!up || !fo) continue;
      g.updateMatrixWorld(true); toG.copy(g.matrixWorld).invert();
      const a = up.getWorldPosition(new THREE.Vector3()).applyMatrix4(toG), b = fo.getWorldPosition(new THREE.Vector3()).applyMatrix4(toG);
      const dir = b.sub(a).normalize(), tgt = new THREE.Vector3(Math.sign(dir.x) * .13, -1, .02).normalize();
      const qd = new THREE.Quaternion().setFromUnitVectors(dir, tgt);
      const cur = rotIn(up, g, new THREE.Quaternion()), par = rotIn(up.parent, g, new THREE.Quaternion());
      up.quaternion.copy(par.invert().multiply(qd.multiply(cur)));
    }
    g.updateMatrixWorld(true); toG.copy(g.matrixWorld).invert();
    // map procedural joints to bones on the same side of the body
    const xOf = b => b.getWorldPosition(new THREE.Vector3()).applyMatrix4(toG).x;
    const sidePick = (n, neg) => { const l = B('L_' + n), r = B('R_' + n); if (!l || !r) return null; return (xOf(l) < xOf(r)) === neg ? l : r; };
    const pairs = [['spine', B('Spine')], ['head', B('Head')],
      ['hipL', sidePick('Thigh', true)], ['kneeL', sidePick('Calf', true)], ['hipR', sidePick('Thigh', false)], ['kneeR', sidePick('Calf', false)],
      ['shL', sidePick('UpperArm', true)], ['elL', sidePick('Forearm', true)], ['handL', sidePick('Hand', true)],
      ['shR', sidePick('UpperArm', false)], ['elR', sidePick('Forearm', false)], ['handR', sidePick('Hand', false)]].filter(p => p[1] && P[p[0]]);
    const map = pairs.map(([k, bone]) => ({ joint: P[k], bone, rest: rotIn(bone, g, new THREE.Quaternion()) }));
    // hide the simple body, keep the joints (they drive the avatar) and the carried box
    const keep = new Set(); holder.traverse(o => keep.add(o)); P.carry.traverse(o => keep.add(o)); g.traverse(o => { if (o.userData.keepVisible) o.traverse(c => keep.add(c)); });
    g.traverse(o => { if (o.isMesh && !keep.has(o)) { o.visible = false; o.userData.hiddenBody = true; } });
    AV.list.push({ g, map });
  }).catch(e => console.warn('avatar', file, e));
}
function updateAvatars() {
  for (const a of AV.list) {
    if (!a.g.parent) continue;
    for (const m of a.map) {
      rotIn(m.joint, a.g, _q1);            // joint rotation away from its rest (rest = no rotation)
      _q1.multiply(m.rest);                 // target bone rotation in body space
      rotIn(m.bone.parent, a.g, _q2).invert();
      m.bone.quaternion.copy(_q2.multiply(_q1));
    }
  }
}

// ---------- People: real adult proportions (pelvis, spine, neck, upper and lower arms, hands, feet) ----------
const SKINS = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
const PGEO = {};
const pg = (k, f) => PGEO[k] || (PGEO[k] = f());
function lathe(key, pts, seg = 20) { return pg(key, () => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg)); }
function taper(key, r0, r1, len, seg = 12) { return pg(key, () => { const c = new THREE.CylinderGeometry(r1, r0, len, seg); c.translate(0, -len / 2, 0); return c; }); }
function makePerson(o = {}) {
  const g = new THREE.Group();
  const rig = new THREE.Group(); g.add(rig);
  const sk = o.skin ?? SKINS[0];
  const skin = mat('skin' + sk, { color: sk, roughness: .75 });
  const shirt = mat('shirt' + (o.shirt ?? 0x334155), { color: o.shirt ?? 0x334155, roughness: .85 });
  const pants = mat('pants' + (o.pants ?? 0x1e293b), { color: o.pants ?? 0x1e293b, roughness: .9 });
  const shoes = mat('shoes' + (o.shoes ?? 0x15171a), { color: o.shoes ?? 0x15171a, roughness: .6 });
  const sole = mat('sole', { color: 0xe5e7eb, roughness: .8 });
  const hairM = mat('hair' + (o.hair ?? 0x2b1a0e), { color: o.hair ?? 0x2b1a0e, roughness: .95 });
  const glove = o.gloves ? mat('glove', { color: 0x4b5563, roughness: .85 }) : skin;
  // legs: tapered thigh and calf, knee, shaped shoe
  const leg = side => {
    const hip = new THREE.Group(); hip.position.set(side * .088, .93, 0); rig.add(hip);
    hip.add(mesh(taper('thigh2', .074, .052, .45), pants, 0, 0, 0));
    const knee = new THREE.Group(); knee.position.y = -.45; hip.add(knee);
    knee.add(mesh(pg('knee2', () => new THREE.SphereGeometry(.053, 12, 8)), pants, 0, 0, 0, false));
    knee.add(mesh(taper('calf2', .052, .038, .4), pants, 0, -.01, 0));
    const foot = new THREE.Group(); foot.position.y = -.43; knee.add(foot);
    const shoe = mesh(pg('shoe2', () => { const c = new THREE.CapsuleGeometry(.045, .17, 4, 10); c.rotateX(Math.PI / 2); c.scale(1, .72, 1); c.translate(0, .005, .055); return c; }), shoes, 0, 0, 0); foot.add(shoe);
    foot.add(mesh(pg('sole2', () => { const b = new THREE.BoxGeometry(.088, .018, .27); b.translate(0, -.026, .055); return b; }), sole, 0, 0, 0, false));
    return [hip, knee];
  };
  const [hipL, kneeL] = leg(-1), [hipR, kneeR] = leg(1);
  // pelvis and torso: one lathe profile (hips -> waist -> chest -> shoulders), flattened front to back
  const pelvis = mesh(lathe('pelvis2', [[0, -.1], [.12, -.08], [.158, .0], [.15, .1], [.001, .1]]), pants, 0, .92, 0); pelvis.scale.z = .68; rig.add(pelvis);
  if (!o.boss) { const bl = mesh(pg('belt2', () => new THREE.CylinderGeometry(.152, .152, .035, 20)), mat('belt', { color: 0x1c1917, roughness: .6 }), 0, 1.005, 0, false); bl.scale.z = .69; rig.add(bl); }
  const spine = new THREE.Group(); spine.position.y = 1.0; rig.add(spine);
  const TORSO = [[.001, -.04], [.142, -.04], [.136, .06], [.146, .16], [.168, .28], [.175, .36], [.16, .43], [.1, .48], [.05, .5], [.001, .5]];
  const torso = mesh(lathe('torso2', TORSO, 24), shirt, 0, 0, 0); torso.scale.set(1, 1, .6); spine.add(torso);
  if (o.vest) {
    const vm = mat('vest' + o.vest, { color: o.vest, roughness: .6, emissive: o.vest, emissiveIntensity: .1 });
    const v = mesh(lathe('vest2', [[.001, .0], [.15, .0], [.15, .12], [.172, .28], [.18, .36], [.165, .42], [.11, .46], [.001, .46]], 24), vm, 0, 0, 0); v.scale.set(1.03, 1, .64); spine.add(v);
    const sm = mat('reflect', { color: 0xe5e7eb, roughness: .4, emissive: 0x9ca3af, emissiveIntensity: .35 });
    for (const [y, r] of [[.12, .152], [.27, .174]]) { const st = mesh(pg('vst' + y, () => new THREE.CylinderGeometry(r * 1.035, r * 1.035, .028, 24)), sm, 0, y, 0, false); st.scale.z = .66; spine.add(st); }
  }
  if (o.boss) { // blazer open over a light shirt and tie
    spine.add(mesh(pg('shirtV2', () => new THREE.BoxGeometry(.1, .2, .01)), mat('shirtW', { color: 0xf8fafc, roughness: .6 }), 0, .36, .1, false));
    spine.add(mesh(pg('tie2', () => { const b = new THREE.CylinderGeometry(.02, .006, .2, 4); b.rotateY(Math.PI / 4); b.scale(1, 1, .3); return b; }), mat('tie' + (o.tie ?? 0x1d4ed8), { color: o.tie ?? 0x1d4ed8 }), 0, .34, .106, false));
    for (const s of [-1, 1]) { const l = mesh(pg('lapel2', () => new THREE.BoxGeometry(.045, .2, .012)), shirt, s * .06, .36, .104, false); l.rotation.z = s * .32; spine.add(l); }
  }
  // neck and head: oval skull, jaw, nose, ears, eyes, brows, hair
  spine.add(mesh(taper('neck2', .05, .045, .12), skin, 0, .56, 0));
  const head = new THREE.Group(); head.position.y = .64; spine.add(head);
  const skull = mesh(pg('skull2', () => new THREE.SphereGeometry(.098, 24, 18)), skin, 0, .01, 0); skull.scale.set(.88, 1.1, 1); head.add(skull);
  const jaw = mesh(pg('jaw2', () => new THREE.SphereGeometry(.072, 16, 12)), skin, 0, -.045, .018); jaw.scale.set(.95, .8, 1); head.add(jaw);
  head.add(mesh(pg('nose2', () => { const c = new THREE.ConeGeometry(.016, .045, 4); c.rotateX(-.2); return c; }), skin, 0, -.008, .1, false));
  for (const s of [-1, 1]) {
    const ear = mesh(pg('ear2', () => new THREE.SphereGeometry(.022, 8, 6)), skin, s * .088, -.002, -.004, false); ear.scale.set(.45, 1, .8); head.add(ear);
    head.add(mesh(pg('eyeW', () => new THREE.SphereGeometry(.014, 10, 8)), mat('eyeWhite', { color: 0xf8fafc, roughness: .4 }), s * .033, .018, .083, false));
    head.add(mesh(pg('iris', () => new THREE.SphereGeometry(.008, 8, 6)), mat('eye', { color: 0x1f160f, roughness: .3 }), s * .033, .018, .096, false));
    head.add(mesh(pg('brow2', () => new THREE.BoxGeometry(.032, .007, .01)), hairM, s * .034, .04, .094, false));
  }
  head.add(mesh(pg('mouth', () => new THREE.BoxGeometry(.03, .005, .006)), mat('lip', { color: 0x8a3b32, roughness: .6 }), 0, -.05, .088, false));
  if (o.helmet) {
    const hm = mat('helmet' + o.helmet, { color: o.helmet, roughness: .4 });
    head.add(mesh(pg('helmet2', () => new THREE.SphereGeometry(.118, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), hm, 0, .045, 0)).children.at(-1).scale.set(.95, .9, 1.05);
    head.add(mesh(pg('brim2', () => { const b = new THREE.CylinderGeometry(.118, .118, .012, 22); b.scale(.95, 1, 1.12); b.translate(0, 0, .025); return b; }), hm, 0, .048, 0));
  } else {
    const hair = mesh(pg('hair2', () => new THREE.SphereGeometry(.104, 20, 12, 0, Math.PI * 2, 0, Math.PI * .52)), hairM, 0, .022, -.008); hair.scale.set(.92, 1.08, 1.04); head.add(hair);
    const back = mesh(pg('hairBack2', () => new THREE.SphereGeometry(.1, 16, 10, Math.PI * .15, Math.PI * 1.7, Math.PI * .4, Math.PI * .3)), hairM, 0, .0, -.012); back.rotation.y = Math.PI; back.scale.set(.92, 1.1, 1.04); head.add(back);
    if (o.beard) { const bd = mesh(pg('beard2', () => new THREE.SphereGeometry(.08, 16, 10, 0, Math.PI * 2, Math.PI * .55, Math.PI * .4)), hairM, 0, -.03, .02); bd.scale.set(.98, 1, 1); head.add(bd); }
  }
  // arms: shoulder ball, tapered upper arm and forearm, hand with fingers and thumb
  const arm = side => {
    const sh = new THREE.Group(); sh.position.set(side * .19, .42, 0); sh.rotation.z = side * .05; spine.add(sh);
    sh.add(mesh(pg('delt', () => new THREE.SphereGeometry(.056, 14, 10)), shirt, 0, -.005, 0, false));
    sh.add(mesh(taper('upper2', .05, .04, .29), shirt, 0, 0, 0));
    const el = new THREE.Group(); el.position.y = -.285; sh.add(el);
    el.add(mesh(pg('elbow2', () => new THREE.SphereGeometry(.04, 10, 8)), o.shortSleeve ? skin : shirt, 0, 0, 0, false));
    el.add(mesh(taper('fore2', .04, .03, .26), o.shortSleeve ? skin : shirt, 0, 0, 0));
    if (!o.shortSleeve) el.add(mesh(taper('wrist2', .031, .028, .03), skin, 0, -.25, 0, false));
    const hand = new THREE.Group(); hand.position.y = -.27; el.add(hand);
    hand.add(mesh(pg('palm2', () => new THREE.BoxGeometry(.062, .075, .026)), glove, 0, -.035, 0));
    hand.add(mesh(pg('fingers2', () => { const b = new THREE.BoxGeometry(.058, .06, .022); b.translate(0, -.03, .004); return b; }), glove, 0, -.072, 0, false)).children.at(-1).rotation.x = .25;
    const th = mesh(pg('thumb2', () => { const b = new THREE.CapsuleGeometry(.011, .035, 3, 6); return b; }), glove, side * -.034, -.035, .016, false); th.rotation.z = side * .5; hand.add(th);
    return [sh, el, hand];
  };
  const [shL, elL, handL] = arm(-1), [shR, elR, handR] = arm(1);
  if (o.tablet) { const t = mesh(new THREE.BoxGeometry(.18, .25, .012), glassM(), 0, -.06, .04); t.rotation.x = -.4; handL.add(t); }
  const carry = new THREE.Group(); carry.position.set(0, .12, .36); carry.visible = false; spine.add(carry);
  g.userData.parts = { rig, pelvis, spine, hipL, hipR, kneeL, kneeR, shL, shR, elL, elR, handL, handR, head, carry };
  if (o.avatar) attachAvatar(g, o.avatar, o.height);
  return g;
}
function poseSit(p, k = 1) {
  const q = p.userData.parts;
  q.rig.position.y = -.4 * k;
  q.hipL.rotation.x = q.hipR.rotation.x = -1.5 * k;
  q.kneeL.rotation.x = q.kneeR.rotation.x = 1.45 * k;
  q.spine.rotation.x = .04 * k;
}
// arms in a fixed pose (driving, holding a tiller)
function poseArms(p, sx, ex, sz = 0) {
  const q = p.userData.parts;
  q.shL.rotation.x = q.shR.rotation.x = sx; q.elL.rotation.x = q.elR.rotation.x = ex;
  q.shL.rotation.z = -sz; q.shR.rotation.z = sz;
}

// ---------- wheels that really turn (parts.wheels) ----------
function wheel(g, x, y, z, r, w, list, axisZ) {
  // axisZ: eixo ao longo de z (caminhão, que anda em x); sem isso o eixo fica em x (empilhadeiras)
  const outer = new THREE.Group(); outer.position.set(x, y, z); if (axisZ) outer.rotation.y = Math.PI / 2; g.add(outer);
  const wg = new THREE.Group(); outer.add(wg);
  const tire = mesh(pg('tire' + r + w, () => { const c = new THREE.CylinderGeometry(r, r, w, 22); c.rotateZ(Math.PI / 2); return c; }), rubber()); wg.add(tire);
  const rim = mesh(pg('rim' + r + w, () => { const c = new THREE.CylinderGeometry(r * .62, r * .62, w + .01, 16); c.rotateZ(Math.PI / 2); return c; }), mat('rim', { color: 0xd4d8de, metalness: .35, roughness: .35 }), 0, 0, 0, false); wg.add(rim);
  const hub = mesh(pg('hub' + r + w, () => { const c = new THREE.CylinderGeometry(r * .22, r * .22, w + .03, 10); c.rotateZ(Math.PI / 2); return c; }), darkMetal(), 0, 0, 0, false); wg.add(hub);
  for (let i = 0; i < 4; i++) { const b = mesh(pg('lug' + r, () => new THREE.BoxGeometry(w + .02, r * .9, r * .09)), darkMetal(), 0, 0, 0, false); b.rotation.x = i * Math.PI / 4; wg.add(b); }
  wg.userData.r = r; list.push(wg); return wg;
}

// ---------- Forklift: counterbalanced electric truck with overhead guard, mast, chains and a seated driver ----------
function makeForklift(color = C.safety) {
  const g = new THREE.Group();
  const body = mat('fkBody' + color, { color, roughness: .45, metalness: .1 });
  const blk = mat('fkBlack', { color: 0x1b1e23, roughness: .6 }), dm = darkMetal(), steel = metal();
  const add = (geo, m, x, y, z, sh = true) => { const o = mesh(geo, m, x, y, z, sh); g.add(o); return o; };
  const wheels = [];
  add(new THREE.BoxGeometry(1.08, .4, 1.5), body, 0, .52, -.1);
  add(new THREE.BoxGeometry(1.12, .12, 1.56), blk, 0, .28, -.1);
  add(new THREE.BoxGeometry(1.1, .6, .42), dm, 0, .66, -.86); // counterweight
  { const cw = add(new THREE.CylinderGeometry(.55, .55, .6, 24, 1, false, 0, Math.PI), dm, 0, .66, -1.07); cw.rotation.set(Math.PI / 2, 0, Math.PI / 2); cw.scale.set(1, 1, .3); }
  add(new THREE.BoxGeometry(1.0, .04, .08), mat('fkStripe', { color: 0x111111, roughness: .6 }), 0, .9, -1.08, false);
  add(new THREE.BoxGeometry(.92, .14, .76), body, 0, .79, -.28); // battery hood
  add(new THREE.BoxGeometry(.5, .1, .44), mat('seat', { color: 0x111827, roughness: .8 }), 0, .91, -.32);
  { const b = add(new THREE.BoxGeometry(.5, .46, .09), mat('seat', { color: 0x111827, roughness: .8 }), 0, 1.16, -.55); b.rotation.x = -.15; }
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(.05, .06, .36), blk, s * .27, 1.03, -.32, false);
  // dashboard, steering column and wheel
  add(new THREE.BoxGeometry(.62, .28, .2), blk, 0, .88, .4);
  add(new THREE.BoxGeometry(.24, .1, .02), mat('fkScreen', { color: 0x0b1220, emissive: 0x22c55e, emissiveIntensity: .5 }), 0, 1.0, .29, false);
  { const c = add(new THREE.CylinderGeometry(.03, .03, .42, 8), dm, 0, 1.08, .3, false); c.rotation.x = -.55; }
  const steer = new THREE.Group(); steer.position.set(0, 1.24, .17); steer.rotation.x = -1.0; g.add(steer);
  steer.add(mesh(new THREE.TorusGeometry(.15, .018, 8, 22), blk, 0, 0, 0, false));
  for (let i = 0; i < 3; i++) { const sp = mesh(new THREE.BoxGeometry(.012, .15, .012), blk, 0, 0, 0, false); sp.rotation.z = i * Math.PI * 2 / 3; sp.position.set(Math.sin(i * 2.09) * .075, Math.cos(i * 2.09) * .075, 0); steer.add(sp); }
  // overhead guard
  for (const s of [-1, 1]) { add(new THREE.BoxGeometry(.06, 1.4, .06), dm, s * .5, 1.48, -.62); const f = add(new THREE.BoxGeometry(.06, 1.45, .06), dm, s * .5, 1.48, .38); f.rotation.x = -.18; }
  add(new THREE.BoxGeometry(1.06, .05, 1.12), dm, 0, 2.18, -.12);
  for (let i = -2; i <= 2; i++) add(new THREE.BoxGeometry(.03, .03, 1.05), dm, i * .2, 2.21, -.12, false);
  const beacon = add(new THREE.CylinderGeometry(.06, .07, .12, 12), new THREE.MeshStandardMaterial({ color: 0xff8a00, emissive: 0xff7a00, emissiveIntensity: 1.5 }), .38, 2.28, -.55, false);
  const hl = mat('hlight', { color: 0xffffff, emissive: 0xfff3c4, emissiveIntensity: 1.2 });
  for (const s of [-1, 1]) { add(new THREE.BoxGeometry(.1, .08, .06), hl, s * .5, 2.0, .5, false); add(new THREE.BoxGeometry(.12, .08, .02), glassM(), s * .62, 1.7, .42, false); add(new THREE.BoxGeometry(.12, .02, .02), dm, s * .56, 1.7, .42, false); }
  add(new THREE.BoxGeometry(.5, .06, .05), mat('tlight', { color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1 }), 0, 1.0, -1.1, false);
  // mast: outer and inner rails, cross beams, chains, tilt cylinders, lift cylinder
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(.1, 2.5, .13), dm, s * .37, 1.3, .8);
    add(new THREE.BoxGeometry(.07, 2.35, .09), steel, s * .3, 1.32, .86);
    add(new THREE.BoxGeometry(.025, 2.2, .025), mat('chain', { color: 0x2a2a2a, metalness: .5, roughness: .5 }), s * .16, 1.3, .9, false);
    const tc = add(new THREE.CylinderGeometry(.04, .04, .45, 8), steel, s * .44, .85, .62, false); tc.rotation.x = 1.15;
  }
  for (const y of [.25, 1.3, 2.5]) add(new THREE.BoxGeometry(.84, .08, .1), dm, 0, y, .8);
  add(new THREE.CylinderGeometry(.045, .045, 2.0, 10), steel, 0, 1.1, .76, false);
  // fork carriage with load backrest and L-shaped forks
  const forks = new THREE.Group(); forks.position.set(0, .14, .92); g.add(forks);
  forks.add(mesh(new THREE.BoxGeometry(.84, .1, .06), dm, 0, .05, 0));
  forks.add(mesh(new THREE.BoxGeometry(.84, .08, .05), dm, 0, .42, 0));
  for (let i = -3; i <= 3; i++) forks.add(mesh(new THREE.BoxGeometry(.03, .75, .03), dm, i * .13, .5, 0, false));
  forks.add(mesh(new THREE.BoxGeometry(.84, .05, .04), dm, 0, .88, 0, false));
  for (const x of [-.25, .25]) { forks.add(mesh(new THREE.BoxGeometry(.1, .42, .05), steel, x, .2, .03)); forks.add(mesh(new THREE.BoxGeometry(.1, .045, 1.05), steel, x, 0, .55)); }
  const load = new THREE.Group(); load.position.set(0, -.12, .56); forks.add(load);
  // wheels: big drive wheels at the front, steer wheels at the back
  for (const s of [-1, 1]) { wheel(g, s * .5, .28, .42, .28, .24, wheels); wheel(g, s * .46, .22, -.66, .22, .18, wheels); }
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(.06, .2, .6), body, s * .56, .58, .42, false);
  addSensors(g, 1.1, 1.0);
  const driver = makePerson({ avatar: 'Construction_Male_06', shirt: 0x1f2937, vest: 0xff7a00, helmet: 0xfacc15, skin: SKINS[1], gloves: true });
  poseSit(driver); poseArms(driver, -.9, -.45, .12); driver.position.set(0, .45, -.32); g.add(driver);
  g.userData.parts = { forks, load, driver, beacon, lift: forks, liftDown: .12, liftUp: .42, reach: 1.48, wheels, steer };
  return g;
}

// ---------- Truck: tractor with sleeper cab, deflector, exhausts and mirrors; box trailer with skirts and lights ----------
let truckSideTex;
function makeTruck(cabColor = 0x1d4ed8) {
  const g = new THREE.Group();
  const white = mat('twhite', { color: 0xf4f6f8, roughness: .4, metalness: .1 });
  const blue = mat('tblue', { color: 0x1f6fb5, roughness: .45 });
  const dark = darkMetal(), blk = mat('fkBlack', { color: 0x1b1e23, roughness: .6 }), chrome = mat('chrome', { color: 0xe5e7eb, metalness: .5, roughness: .25 });
  truckSideTex = truckSideTex || canvasTex(1024, 320, (c, W, H) => {
    c.fillStyle = '#1f6fb5'; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 2; for (let x = 0; x < W; x += 22) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    c.fillStyle = '#ffffff'; c.font = 'italic 800 120px Arial'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText('Buy Club', W * .46, H / 2 - 16);
    c.font = '700 30px Arial'; c.fillText('LOGÍSTICA · ENTREGA EM TODO O BRASIL', W * .46, H / 2 + 66);
    c.strokeStyle = '#f59e0b'; c.lineWidth = 14; c.beginPath(); c.arc(W * .86, H / 2, 70, -1.2, 1.9); c.stroke();
  });
  const side = new THREE.MeshStandardMaterial({ map: truckSideTex, roughness: .5 });
  const wheels = [];
  // trailer (rear at +4.2): open rear, dark interior, doors swung open
  const inner = mat('tinner', { color: 0x2a2f37, roughness: .85, side: THREE.BackSide });
  g.add(mesh(new THREE.BoxGeometry(8.84, 2.56, 2.36), inner, -.26, 2.52, 0, false));
  g.add(mesh(new THREE.BoxGeometry(8.9, .1, 2.5), mat('tfloor', { color: 0x3b4048, roughness: .9 }), -.25, 1.2, 0));
  g.add(mesh(new THREE.BoxGeometry(8.9, .12, 2.52), mat('troof', { color: 0xf4f6f8, roughness: .3, transparent: true, opacity: .22, depthWrite: false }), -.25, 3.86, 0, false));
  for (const z of [-1.23, 1.23]) g.add(mesh(new THREE.BoxGeometry(8.9, 2.72, .05), [blue, blue, white, dark, side, side], -.25, 2.5, z));
  g.add(mesh(new THREE.BoxGeometry(.06, 2.72, 2.5), blue, -4.68, 2.5, 0));
  for (const z of [-1, 1]) { g.add(mesh(new THREE.BoxGeometry(.05, 2.7, .05), dark, 4.2, 2.5, z * 1.24, false)); g.add(mesh(new THREE.BoxGeometry(1.2, 2.6, .04), mat('tdoor', { color: 0xe5e7eb, roughness: .5 }), 3.62, 2.5, z * 1.29, false)); for (const y of [1.8, 3.2]) g.add(mesh(new THREE.BoxGeometry(.9, .03, .03), chrome, 3.62, y, z * 1.32, false)); }
  // marker lights along the top edge, rear lights, bumper and mud flaps
  const amber = mat('amberL', { color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: .9 });
  for (let x = -4.2; x <= 3.8; x += 2) for (const z of [-1.27, 1.27]) g.add(mesh(new THREE.BoxGeometry(.1, .06, .03), amber, x, 3.78, z, false));
  const tl = mat('tlight', { color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1 });
  for (const z of [-1.05, 1.05]) g.add(mesh(new THREE.BoxGeometry(.05, .14, .3), tl, 4.24, .9, z, false));
  g.add(mesh(new THREE.BoxGeometry(.12, .16, 2.3), mat('bumperY', { color: C.safety, roughness: .6 }), 4.18, .62, 0, false));
  for (const z of [-1.05, 1.05]) g.add(mesh(new THREE.BoxGeometry(.02, .5, .5), blk, 4.0, .55, z, false));
  // chassis, side skirts, landing gear, trailer wheels
  g.add(mesh(new THREE.BoxGeometry(8.6, .2, 1.0), dark, -.3, 1.05, 0));
  for (const z of [-1.2, 1.2]) g.add(mesh(new THREE.BoxGeometry(3.6, .55, .03), mat('skirt', { color: 0x334155, roughness: .6 }), -1.3, .85, z, false));
  for (const z of [-.8, .8]) { g.add(mesh(new THREE.BoxGeometry(.1, .9, .1), dark, -3.3, .6, z)); g.add(mesh(new THREE.BoxGeometry(.3, .05, .3), dark, -3.3, .15, z, false)); }
  for (const x of [1.25, 2.35, 3.45]) for (const z of [-1.0, 1.0]) wheel(g, x, .48, z, .48, .3, wheels, true);
  // tractor (front at -x)
  const cab = mat('tcab', { color: 0xf8fafc, roughness: .35, metalness: .15 });
  const stripe = new THREE.MeshStandardMaterial({ color: cabColor, roughness: .4 });
  g.add(mesh(new THREE.BoxGeometry(6.0, .32, 1.0), dark, -6.0, .85, 0));
  g.add(mesh(new THREE.BoxGeometry(2.2, 2.55, 2.45), cab, -7.45, 2.15, 0));
  { const d = mesh(new THREE.BoxGeometry(1.5, .7, 2.3), cab, -7.0, 3.75, 0); g.add(d); const df = mesh(new THREE.BoxGeometry(.06, .9, 2.3), cab, -7.72, 3.67, 0); df.rotation.z = -.55; g.add(df); }
  g.add(mesh(new THREE.BoxGeometry(2.22, .35, 2.47), stripe, -7.45, 1.35, 0, false));
  { const ws = mesh(new THREE.BoxGeometry(.05, 1.1, 2.15), glassM(), -8.58, 2.75, 0, false); ws.rotation.z = .06; g.add(ws); }
  for (const z of [-1.23, 1.23]) {
    g.add(mesh(new THREE.BoxGeometry(.9, .75, .02), glassM(), -7.8, 2.75, z, false));
    g.add(mesh(new THREE.BoxGeometry(.04, .04, .4), dark, -8.62, 2.9, z * 1.08, false));
    g.add(mesh(new THREE.BoxGeometry(.08, .5, .2), blk, -8.66, 2.75, z * 1.22, false));
    g.add(mesh(new THREE.BoxGeometry(.25, .03, .06), chrome, -7.3, 2.2, z * 1.24, false));
    g.add(mesh(new THREE.BoxGeometry(.5, .06, .3), dark, -7.9, .95, z * 1.12, false));
    { const ex = mesh(new THREE.CylinderGeometry(.07, .07, 2.1, 10), chrome, -6.25, 2.6, z * .95, false); g.add(ex); }
  }
  // grille, bumper, headlights, fuel tank, fifth wheel, tractor wheels
  g.add(mesh(new THREE.BoxGeometry(.06, .85, 1.5), blk, -8.57, 1.8, 0, false));
  for (let i = 0; i < 6; i++) g.add(mesh(new THREE.BoxGeometry(.065, .03, 1.42), chrome, -8.58, 1.45 + i * .14, 0, false));
  g.add(mesh(new THREE.BoxGeometry(.25, .35, 2.5), dark, -8.55, .85, 0));
  const hlm = mat('hlight', { color: 0xffffff, emissive: 0xfff3c4, emissiveIntensity: 1.2 });
  for (const z of [-.95, .95]) g.add(mesh(new THREE.BoxGeometry(.06, .16, .36), hlm, -8.69, 1.08, z, false));
  { const t = mesh(new THREE.CylinderGeometry(.3, .3, 1.1, 16), chrome, -6.1, .85, 1.0); t.rotation.z = Math.PI / 2; g.add(t); }
  g.add(mesh(new THREE.BoxGeometry(1.2, .14, 1.3), dark, -5.2, 1.08, 0, false));
  for (const x of [-7.6, -5.75, -4.6]) for (const z of [-1.02, 1.02]) wheel(g, x, .5, z, .5, .32, wheels, true);
  g.userData.parts = { wheels };
  return g;
}

// ---------- Laptop: opens toward the person (+z), screen on with a live dashboard ----------
const lapTexCache = {};
function laptopTex(kind) {
  return lapTexCache[kind] || (lapTexCache[kind] = canvasTex(512, 320, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1324'); gr.addColorStop(1, '#111c34'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.fillStyle = '#1e293b'; c.fillRect(0, 0, w, 34); c.fillStyle = '#e2e8f0'; c.font = '800 18px Arial'; c.fillText(kind === 'ik' ? 'Buy Club · Pedidos de hoje' : 'Buy Club · Metas da semana', 14, 23);
    for (let i = 0; i < 3; i++) { c.fillStyle = 'rgba(148,163,184,.14)'; c.fillRect(14 + i * 164, 46, 152, 62); c.fillStyle = ['#60a5fa', '#34d399', '#f472b6'][i]; c.font = '800 26px Arial'; c.fillText(kind === 'ik' ? ['128', '96%', '14'][i] : ['R$ 12k', '68%', '40 un'][i], 26 + i * 164, 86); c.fillStyle = '#94a3b8'; c.font = '600 12px Arial'; c.fillText(kind === 'ik' ? ['pedidos', 'no prazo', 'clínicas'][i] : ['faturamento', 'da meta', 'Synedica'][i], 26 + i * 164, 102); }
    c.strokeStyle = '#38bdf8'; c.lineWidth = 3; c.beginPath(); const pts = kind === 'ik' ? [.3, .45, .4, .6, .55, .7, .8, .75, .9] : [.2, .35, .3, .5, .62, .58, .72, .85, .9];
    pts.forEach((v, i) => { const x = 20 + i * 58, y = h - 22 - v * 150; if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.stroke();
    c.fillStyle = 'rgba(56,189,248,.15)'; c.lineTo(20 + 8 * 58, h - 20); c.lineTo(20, h - 20); c.fill();
  }));
}
function makeLaptop(kind = 'cw') {
  const g = new THREE.Group();
  const al = mat('alu', { color: 0xc7cbd1, metalness: .3, roughness: .35 });
  g.add(mesh(new THREE.BoxGeometry(.34, .016, .23), al, 0, .008, 0));
  g.add(mesh(new THREE.BoxGeometry(.29, .002, .11), mat('keys', { color: 0x1f2329, roughness: .7 }), 0, .017, -.02, false));
  g.add(mesh(new THREE.BoxGeometry(.11, .002, .065), mat('pad', { color: 0xb3b8bf, roughness: .4 }), 0, .017, .075, false));
  const lid = new THREE.Group(); lid.position.set(0, .016, -.113); lid.rotation.x = -.3; g.add(lid);
  lid.add(mesh(new THREE.BoxGeometry(.34, .225, .008), al, 0, .112, 0));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.31, .19), new THREE.MeshBasicMaterial({ map: laptopTex(kind), toneMapped: false })); scr.position.set(0, .115, .0045); lid.add(scr);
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

// ride-on electric pallet jack with an operator standing on the platform (forks forward = +z)
function makePalletJack() {
  const g = new THREE.Group();
  const body = mat('jackBody', { color: C.safety, roughness: .45 });
  const dark = mat('jackDark', { color: 0x2b3038, roughness: .6 });
  const blk = mat('fkBlack', { color: 0x1b1e23, roughness: .6 });
  const wheels = [];
  // drive unit: rounded housing, top cover, display, bumpers
  g.add(mesh(new THREE.BoxGeometry(.8, .8, .5), body, 0, .5, -.28));
  { const r = mesh(new THREE.CylinderGeometry(.4, .4, .8, 20, 1, false, Math.PI / 2, Math.PI), body, 0, .5, -.53); r.rotation.z = Math.PI / 2; r.rotation.y = Math.PI / 2; r.scale.set(1, 1, .45); g.add(r); }
  g.add(mesh(new THREE.BoxGeometry(.82, .06, .62), dark, 0, .93, -.36, false));
  g.add(mesh(new THREE.BoxGeometry(.84, .14, .06), blk, 0, .16, -.03, false));
  g.add(mesh(new THREE.BoxGeometry(.2, .12, .02), mat('fkScreen', { color: 0x0b1220, emissive: 0x22c55e, emissiveIntensity: .5 }), .22, .99, -.6, false));
  g.add(mesh(new THREE.CylinderGeometry(.035, .035, .03, 12), mat('estopR', { color: 0xdc2626, roughness: .4 }), -.25, .975, -.55, false));
  // operator platform with side guards
  g.add(mesh(new THREE.BoxGeometry(.74, .07, .55), dark, 0, .11, -.88));
  g.add(mesh(new THREE.BoxGeometry(.7, .01, .5), mat('grip', { color: 0x111111, roughness: .95 }), 0, .15, -.88, false));
  for (const x of [-.37, .37]) { g.add(mesh(new THREE.BoxGeometry(.04, .85, .04), dark, x, .58, -1.12, false)); g.add(mesh(new THREE.BoxGeometry(.04, .04, .52), dark, x, 1.0, -.88, false)); }
  // tiller with handle
  { const t = mesh(new THREE.CylinderGeometry(.03, .03, .55, 8), dark, 0, 1.13, -.5, false); t.rotation.x = .45; g.add(t); }
  const handle = mesh(new THREE.BoxGeometry(.42, .06, .07), blk, 0, 1.36, -.62, false); g.add(handle);
  const beacon = mesh(new THREE.CylinderGeometry(.05, .06, .1, 12), new THREE.MeshStandardMaterial({ color: 0xff8a00, emissive: 0xff7a00, emissiveIntensity: 1.5 }), .3, 1.02, -.12, false); g.add(beacon);
  g.add(mesh(new THREE.CylinderGeometry(.05, .05, .06, 12), dark, -.3, 1.0, -.12, false));
  wheel(g, 0, .13, -.3, .13, .1, wheels);
  wheel(g, .3, .07, -.6, .07, .06, wheels);
  // forks with load wheels
  const lift = new THREE.Group(); lift.position.set(0, 0, .02); g.add(lift);
  const steel = mat('jackFork', { color: 0x6b7280, metalness: .5, roughness: .4 });
  lift.add(mesh(new THREE.BoxGeometry(.7, .32, .06), steel, 0, .2, 0));
  for (const x of [-.28, .28]) { lift.add(mesh(new THREE.BoxGeometry(.16, .06, 1.15), steel, x, .04, .6)); const w = mesh(new THREE.CylinderGeometry(.04, .04, .12, 8), rubber(), x, .04, 1.1); w.rotation.z = Math.PI / 2; lift.add(w); }
  const load = new THREE.Group(); load.position.set(0, 0, .93); lift.add(load);
  const op = makePerson({ avatar: 'Construction_Male_05', shirt: 0x1f2937, vest: C.orange, helmet: 0xf8fafc, skin: SKINS[2], pants: 0x27303f, gloves: true });
  op.position.set(0, .15, -.9); g.add(op);
  poseArms(op, -.62, -.55, .1); op.userData.parts.spine.rotation.x = .05;
  addSensors(g, .45, 1.2);
  g.userData.parts = { lift, load, beacon, liftDown: 0, liftUp: .09, reach: .95, op, wheels };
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
export function createWarehouse({ container, labelsEl, miniEl, onSelect, onAgents, onStats, onEvent }) {
  const isMobile = matchMedia('(max-width: 760px)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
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
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  const persp = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, .3, 1500);
  const ortho = new THREE.OrthographicCamera(-50, 50, 30, -30, .1, 600); ortho.up.set(-1, 0, 0); // north (shipping) at the top, like the plan
  const miniCam = new THREE.OrthographicCamera(-50, 50, 30, -30, .1, 600); miniCam.up.set(-1, 0, 0); miniCam.layers.enable(1);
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
    stopped: {}, drillT: 0, events: [], dynPick: new Set(), simT: 0, filledCount: 0, inTransit: 0, recv: [], stubs: [], pflows: [], plocks: {},
  };

  // ---------- SketchUp look: flat colors with dark outlines on every edge (depth based post-process) ----------
  const post = (() => {
    const w = container.clientWidth, h = container.clientHeight, pr = renderer.getPixelRatio();
    const depthTex = new THREE.DepthTexture(Math.max(1, Math.round(w * pr)), Math.max(1, Math.round(h * pr)));
    depthTex.type = THREE.UnsignedIntType;
    const rt = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w * pr)), Math.max(1, Math.round(h * pr)), { type: (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')) ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: isMobile ? 0 : 4, depthTexture: depthTex });
    const m = new THREE.ShaderMaterial({
      uniforms: { tColor: { value: rt.texture }, tDepth: { value: depthTex }, res: { value: new THREE.Vector2(w * pr, h * pr) }, near: { value: .3 }, far: { value: 1500 }, ortho: { value: 0 }, strength: { value: 1 }, px: { value: 1 }, lineCol: { value: new THREE.Color(0x2a313b) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `
        uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 res; uniform float near, far, ortho, strength, px; uniform vec3 lineCol;
        varying vec2 vUv;
        float lz(vec2 uv) { float d = texture2D(tDepth, uv).x; if (ortho > .5) return near + d * (far - near); float z = d * 2. - 1.; return 2. * near * far / (far + near - z * (far - near)); }
        void main() {
          vec4 col = texture2D(tColor, vUv);
          vec2 e = 1. / res;
          float c = lz(vUv), l = lz(vUv - vec2(e.x, 0.)), r = lz(vUv + vec2(e.x, 0.)), u = lz(vUv + vec2(0., e.y)), d = lz(vUv - vec2(0., e.y));
          float edge = 0.;
          if (ortho > .5) {
            float jump = max(max(abs(l - c), abs(r - c)), max(abs(u - c), abs(d - c)));
            float lap = abs(l + r + u + d - 4. * c) / px;
            edge = max(smoothstep(.05, .14, jump), smoothstep(.35, 1.1, lap));
          } else {
            float jump = max(max(abs(l - c), abs(r - c)), max(abs(u - c), abs(d - c))) / c;
            float ic = 1. / c, lap = abs(1. / l + 1. / r + 1. / u + 1. / d - 4. * ic) * c * res.y * .5;
            edge = max(smoothstep(.012, .045, jump), smoothstep(.35, 1.0, lap));
            edge *= 1. - smoothstep(110., 330., c);
          }
          if (c > far * .98 && l > far * .98 && r > far * .98) edge = 0.;
          col.rgb = mix(col.rgb, lineCol, clamp(edge * strength, 0., 1.) * .42);
          gl_FragColor = col;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      depthTest: false, depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); quad.frustumCulled = false;
    const ps = new THREE.Scene(); ps.add(quad);
    const pc = new THREE.Camera();
    return {
      rt, m, on: true,
      setSize(W, H) { const p = renderer.getPixelRatio(), a = Math.max(1, Math.round(W * p)), b = Math.max(1, Math.round(H * p)); rt.setSize(a, b); m.uniforms.res.value.set(a, b); },
      render(cam) {
        const u = m.uniforms; u.near.value = cam.near; u.far.value = cam.far; u.ortho.value = cam.isOrthographicCamera ? 1 : 0;
        if (cam.isOrthographicCamera) u.px.value = (cam.top - cam.bottom) / cam.zoom / u.res.value.y;
        renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.render(ps, pc);
      },
    };
  })();
  // flatter, SketchUp-like materials: no shiny metal, soft roughness
  function flatten(root) {
    root.traverse(o => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) if (m.isMeshStandardMaterial && !m.userData.flat) { m.metalness = Math.min(m.metalness, .15); m.roughness = Math.max(m.roughness, .55); m.userData.flat = true; } });
  }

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
      drawTag(g, 256, 224, p, sectorById[p.sector] || SECTORS[0], img); g.restore();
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
  // ---------- auto-batching ----------
  // Peças que não se mexem viram um único desenho por material (menos chamadas de GPU = mais FPS).
  // Observa a cena por alguns segundos; o que ficou parado é juntado embaixo do grupo que se move
  // (ou do galpão, se tudo for fixo). Se depois alguma peça mexer, sumir ou trocar de material,
  // ela sai do lote na hora e volta a ser desenhada sozinha. Os originais continuam na cena (camada 2)
  // para o clique funcionar igual.
  const batcher = (() => {
    const PICK = 2, OK_ATTR = new Set(['position', 'normal', 'uv']);
    const OBR = THREE.Object3D.prototype.onBeforeRender;
    let phase = 'off', t = 0, frames = 0;
    let watch = new Map(), deps = new Map(), batches = new Set(), memberOf = new Map();
    const stops = () => [staticG, dynamicG];
    const snap = n => ({ m: Float32Array.from(n.matrix.elements), v: n.visible, p: n.parent, mat: n.material, changed: false });
    function same(n, s) {
      if (n.visible !== s.v || n.parent !== s.p || n.material !== s.mat) return false;
      const e = n.matrix.elements, m = s.m;
      for (let i = 0; i < 16; i++) if (Math.abs(e[i] - m[i]) > 1e-5) return false;
      return true;
    }
    function candidate(o) {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.merged || o.userData.noMerge) return false;
      if (Array.isArray(o.material) || !o.material || o.layers.mask !== 1 || o.renderOrder !== 0 || o.onBeforeRender !== OBR) return false;
      if (o.customDepthMaterial || o.customDistanceMaterial) return false;
      const g = o.geometry; if (!g || !g.attributes.position || g.morphAttributes.position || g.drawRange.count !== Infinity || g.drawRange.start !== 0) return false;
      for (const k in g.attributes) if (!OK_ATTR.has(k)) return false;
      const n = g.index ? g.index.count : g.attributes.position.count; if (n % 3) return false;
      return true;
    }
    function chain(o) { const out = []; const S = stops(); let n = o; while (n && !S.includes(n)) { out.push(n); n = n.parent; } return n ? out : null; }
    function start() {
      reset(); phase = 'watch'; t = 0; frames = 0;
      scene.updateMatrixWorld(true);
      for (const root of stops()) root.traverse(o => {
        if (!candidate(o)) return; const ch = chain(o); if (!ch) return;
        for (const n of ch) if (!watch.has(n)) watch.set(n, snap(n));
      });
    }
    function reset() {
      for (const b of batches) { if (b.mesh.parent) b.mesh.parent.remove(b.mesh); b.mesh.geometry.dispose(); for (const o of b.members) o.layers.mask = 1; }
      batches.clear(); memberOf.clear(); watch.clear(); deps.clear(); belowOf.clear(); dyn = new WeakSet(); phase = 'off';
    }
    function mergeGeo(list, anchor) {
      const inv = new THREE.Matrix4().copy(anchor.matrixWorld).invert();
      const hasN = !!list[0].geometry.attributes.normal, hasUV = !!list[0].geometry.attributes.uv;
      let nV = 0, nI = 0;
      for (const o of list) { const g = o.geometry; nV += g.attributes.position.count; nI += g.index ? g.index.count : g.attributes.position.count; }
      const pos = new Float32Array(nV * 3), nor = hasN ? new Float32Array(nV * 3) : null, uv = hasUV ? new Float32Array(nV * 2) : null;
      const idx = nV > 65535 ? new Uint32Array(nI) : new Uint16Array(nI);
      const M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3();
      let vo = 0, io = 0;
      for (const o of list) {
        const g = o.geometry, P = g.attributes.position, Nm = g.attributes.normal, U = g.attributes.uv;
        M.multiplyMatrices(inv, o.matrixWorld); N.getNormalMatrix(M); const flip = M.determinant() < 0;
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(M); const j = (vo + i) * 3; pos[j] = v.x; pos[j + 1] = v.y; pos[j + 2] = v.z;
          if (nor) { v.fromBufferAttribute(Nm, i).applyMatrix3(N).normalize(); nor[j] = v.x; nor[j + 1] = v.y; nor[j + 2] = v.z; }
          if (uv) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); }
        }
        const I = g.index, cnt = I ? I.count : P.count;
        for (let i = 0; i < cnt; i += 3) {
          const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2;
          idx[io++] = vo + a; if (flip) { idx[io++] = vo + c; idx[io++] = vo + b; } else { idx[io++] = vo + b; idx[io++] = vo + c; }
        }
        vo += P.count;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      if (nor) geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere(); geo.computeBoundingBox();
      return geo;
    }
    let dyn = new WeakSet(), belowOf = new Map();
    function keyOf(o, a) { return a.id + '|' + o.material.id + '|' + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0) + (o.frustumCulled ? 1 : 0) + '|' + Object.keys(o.geometry.attributes).sort().join(','); }
    // sobe até o primeiro grupo que se mexe (ou o galpão): o lote fica preso nele e anda junto
    function anchorOf(o) {
      const S = stops();
      if (!watch.has(o) || dyn.has(o) || !o.visible) return null;
      let a = o.parent; while (a && !S.includes(a) && watch.has(a) && !dyn.has(a) && a.visible) a = a.parent;
      return a || null;
    }
    function group(list) {
      const groups = new Map();
      for (const o of list) {
        const a = anchorOf(o); if (!a) continue;
        const k = keyOf(o, a); let L = groups.get(k); if (!L) groups.set(k, L = { anchor: a, list: [] }); L.list.push(o);
      }
      for (const L of groups.values()) if (L.list.length >= 2) makeBatch(L.anchor, L.list);
    }
    function makeBatch(anchor, list) {
      const o0 = list[0];
      const mesh = new THREE.Mesh(mergeGeo(list, anchor), o0.material);
      mesh.castShadow = o0.castShadow; mesh.receiveShadow = o0.receiveShadow; mesh.frustumCulled = o0.frustumCulled;
      mesh.userData.merged = true; mesh.raycast = () => {}; mesh.matrixAutoUpdate = false;
      anchor.add(mesh); mesh.updateMatrixWorld(true);
      const b = { anchor, mesh, members: new Set(list) }; batches.add(b);
      for (const o of list) {
        memberOf.set(o, b); o.layers.mask = 1 << PICK;
        const below = []; for (let n = o; n && n !== anchor; n = n.parent) below.push(n);
        belowOf.set(o, below); for (const n of below) { let d = deps.get(n); if (!d) deps.set(n, d = new Set()); d.add(o); }
      }
    }
    function build() {
      scene.updateMatrixWorld(true);
      for (const [n, s] of watch) if (s.changed) { dyn.add(n); watch.delete(n); }
      const list = []; for (const root of stops()) root.traverse(o => { if (candidate(o) && watch.has(o)) list.push(o); });
      group(list);
      phase = 'live';
    }
    function rebuildBatch(b) {
      b.mesh.geometry.dispose();
      if (b.members.size < 2) { for (const o of b.members) { o.layers.mask = 1; memberOf.delete(o); } if (b.mesh.parent) b.mesh.parent.remove(b.mesh); batches.delete(b); return; }
      b.mesh.geometry = mergeGeo([...b.members], b.anchor);
    }
    function tick(dt) {
      if (phase === 'watch') {
        for (const [n, s] of watch) if (!s.changed && !same(n, s)) s.changed = true;
        t += dt; frames++;
        if (t > 2.5 && frames > 30) build();
        return;
      }
      if (phase !== 'live') return;
      let hit = null;
      for (const [n, s] of watch) {
        if (same(n, s)) continue;
        watch.delete(n); dyn.add(n);
        const d = deps.get(n); deps.delete(n);
        if (d) for (const o of d) (hit || (hit = new Set())).add(o);
      }
      if (!hit) return;
      // o que mexeu sai do lote; o resto do objeto é juntado de novo preso na peça que se move
      scene.updateMatrixWorld(true);
      const dirty = new Set();
      for (const o of hit) {
        const b = memberOf.get(o); if (b) { b.members.delete(o); memberOf.delete(o); dirty.add(b); }
        o.layers.mask = 1;
        for (const n of belowOf.get(o) || []) { const d = deps.get(n); if (d) { d.delete(o); if (!d.size) deps.delete(n); } }
        belowOf.delete(o);
      }
      for (const b of dirty) rebuildBatch(b);
      group([...hit]);
    }
    function debug() {
      const r = { meshes: 0, cand: 0, notWatched: 0, changed: 0, invisible: 0, batchable: 0, why: {} };
      const S = stops();
      for (const root of S) root.traverse(o => {
        if (!o.isMesh || o.userData.merged) return; r.meshes++;
        if (!candidate(o)) { const g = o.geometry; const k = o.isInstancedMesh ? 'inst' : Array.isArray(o.material) ? 'multimat' : o.layers.mask !== 1 ? 'layer' + o.layers.mask : o.renderOrder ? 'renderOrder' : o.onBeforeRender !== OBR ? 'obr' : !g.attributes.position ? 'nopos' : Object.keys(g.attributes).filter(k => !OK_ATTR.has(k)).join('+') || ('drawRange/idx' + g.drawRange.count); r.why[k] = (r.why[k] || 0) + 1; return; }
        r.cand++;
      });
      return r;
    }
    return { start, reset, tick, debug, get stats() { let m = 0; for (const b of batches) m += b.members.size; return { phase, batches: batches.size, merged: m, watched: watch.size }; } };
  })();
  // ---------- Build ----------
  let boxMesh = null;
  const nn = n => String(n).padStart(2, '0');
  const fmt1 = v => v.toFixed(1).replace('.', ',');
  const num = v => Number(v).toLocaleString('pt-BR');
  // load height on the pallet follows how many cases are left
  const loadSy = q => .32 + .68 * Math.min(1, q / 55);
  function instMatrices(it) {
    const [sx, , sz] = it.scale, sy = loadSy(it.qty);
    it.m = composeM(it.pos.x, it.pos.y - .15 + .43 * sy, it.pos.z, sx, sy, sz).clone();
    it.pm = composeM(it.pos.x, it.pos.y - .21, it.pos.z, 1, 1, 1).clone();
  }
  function build(products) {
    clearGroup(staticG);
    frameAnim.length = 0;
    Object.assign(state, { products, inst: [], sectorInfo: {}, belts: [], anim: [], pickables: [], glow: [], nightLights: [], robots: [], cranes: [], stations: [], movers: [], docks: [], recv: [], stubs: [], locks: {}, robotCount: {}, shipQ: [], pflows: [], machines: [], dynPick: new Set(), plocks: {} });
    state.slots.clear();
    state.bySector = Object.fromEntries(SECTORS.map(s => [s.id, products.filter(p => p.sector === s.id).sort((a, b) => (a.brand || '').localeCompare(b.brand || '', 'pt') || a.name.localeCompare(b.name, 'pt'))]));

    const bays = BAYS, L = bays * BAY_L; state.L = L;

    // ---- aisles (z grows to the LEFT of the default view, so sectors go in reverse order) ----
    let z = 0; const aisles = [];
    for (const s of [...SECTORS].reverse()) {
      const nA = AISLES_OF[s.id] || 2;
      const info = { sector: s, z0: z, aisles: [], rows: [], aisleNo: [] };
      for (let k = 0; k < nA; k++) {
        const aZ = z + RACK_D + AISLE / 2, A = { z: aZ, s, no: 0 };
        aisles.push(A); info.aisles.push(aZ);
        info.rows.push({ z: z + RACK_D / 2, f: 1, aisleZ: aZ, A }, { z: z + RACK_D + AISLE + RACK_D / 2, f: -1, aisleZ: aZ, A });
        z += 2 * RACK_D + AISLE + (k < nA - 1 ? BACK_GAP : 0);
      }
      info.z1 = z; info.cz = (info.z0 + info.z1) / 2;
      state.sectorInfo[s.id] = info;
      z += SECTOR_GAP;
    }
    const zR = z - SECTOR_GAP;
    aisles.sort((p, q) => q.z - p.z).forEach((a, i) => { a.no = i + 1; });
    const rows = [];
    for (const s of SECTORS) {
      const info = state.sectorInfo[s.id], list = state.bySector[s.id];
      info.aisleNo = info.aisles.map(az => aisles.find(a => a.z === az).no);
      info.rows.sort((p, q) => q.z - p.z);
      const r = rng(1000 + s.id.charCodeAt(0) * 7 + list.length);
      const slots = [];
      info.rows.forEach((row, ri) => {
        row.aisle = row.A.no;
        for (let b = 0; b < bays; b++) {
          const bay = [];
          for (let l = 0; l < LEVELS; l++) for (let j = 0; j < PER_LEVEL; j++) bay.push({ l, j });
          for (let i = bay.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [bay[i], bay[k]] = [bay[k], bay[i]]; }
          bay.forEach(q => slots.push({ ...q, b, row, ri }));
        }
      });
      const CAP = slots.length, n = list.length;
      const nb = n ? Math.min(CAP, Math.max(n, Math.round(CAP * FILL))) : 0;
      const total = n ? Math.min(CAP, nb + Math.round(CAP * .06)) : 0, emp = total - nb;
      const bayBrands = new Map(), rowCount = new Array(info.rows.length).fill(0);
      for (let i = 0; i < total; i++) {
        const p = list[Math.floor(i * n / total)];
        const sl = slots[Math.min(CAP - 1, Math.floor((i + .5) * CAP / total))];
        const x = sl.b * BAY_L + BAY_L / 2 + (sl.j - 1) * .86;
        const pos = new THREE.Vector3(x, .17 + sl.l * LEVEL_H + .34, sl.row.z);
        const isEmpty = emp > 0 && Math.floor((i + 1) * emp / total) > Math.floor(i * emp / total);
        const low = r() < .07;
        const it = { product: p, pos, level: sl.l, sector: s.id, aisleZ: sl.row.aisleZ, f: sl.row.f, x, idx: state.inst.length, code: '', out: false, filled: !isEmpty, qty: low ? 2 + Math.floor(r() * 5) : 24 + Math.floor(r() * 36) };
        state.inst.push(it); if (it.filled) rowCount[sl.ri]++;
        if (it.filled) { const cur = state.slots.get(p.id); if (!cur || it.level < cur.level) state.slots.set(p.id, it); }
        const key = sl.ri + '|' + sl.b;
        if (!bayBrands.has(key)) bayBrands.set(key, new Set());
        bayBrands.get(key).add(p.brand);
        it.code = `${PREFIX[s.id]}-${sl.ri + 1}-${nn(sl.b + 1)}-${sl.l + 1}`;
      }
      info.boxes = rowCount.reduce((a, b) => a + b, 0);
      info.rows.forEach((row, ri) => rows.push({ ...row, ri, sector: s, bays, boxes: rowCount[ri], brands: b => [...(bayBrands.get(ri + '|' + b) || [])], code: b => `${PREFIX[s.id]}-${ri + 1}-${nn(b + 1)}` }));
    }
    state.filledCount = state.inst.filter(i => i.filled).length; state.inTransit = 0;
    state.stockTarget = state.filledCount + 6;

    // ---- building, same plan as the reference: shipping on top, receiving on the left, production at the bottom ----
    const XW0 = -31, XW1 = L + 32.2, ZT = -20.5, ZW = zR + 33.1, WH = RACK_H + 2.6;
    const aisleList = aisles.slice().sort((p, q) => p.z - q.z);
    const half = Math.ceil(aisleList.length / 2);
    aisleList.forEach((a, k) => { a.k = k; a.rowA = a.z - 1.85; a.rowB = a.z + 1.85; a.grp = k < half ? 'R' : 'L'; a.stZ = a.grp === 'R' ? a.rowA : a.rowB; });
    const XC = -15.5, XEND = XW0 + 3.9;
    const DR = Math.max(...aisleList.filter(a => a.grp === 'R').map(a => a.stZ)) + .5;
    const DL = Math.min(...aisleList.filter(a => a.grp === 'L').map(a => a.stZ)) - .5;
    const dsp = Math.max(3.9, (DL - DR) / 2);
    const SHIPZ = [DR - dsp, DR, DR + dsp, DL, DL + dsp];
    const RECVX = [-14, -9.8, -5.6, -1.4];
    const ZML = zR + 14.6, XBL = L + 13.2, ZRL = -4.5, XSTK = -11.4, RX = L + 4.8, ZIN = 37, ZOUT = 33.4;
    const GATEZ = 36.5;
    const DOCKZ = [DR, DL];
    Object.assign(state, { ZT, ZW, XW0, XW1, zR, WH, XC, XEND, DOCKZ, SHIPZ, RECVX, ZML, XBL, ZRL, XSTK, RX, ZIN, ZOUT, GATEZ, aisleList, XL: -4.4, PBX: L + 1.1, PBO: RX - 1.35 });
    state.bounds = { x0: XW0 - 20, x1: XW1 + 6, z0: ZT - 8, z1: ZW + 26 };
    Object.assign(state.bounds, { cx: (state.bounds.x0 + state.bounds.x1) / 2, cz: (state.bounds.z0 + state.bounds.z1) / 2, w: state.bounds.x1 - state.bounds.x0, d: state.bounds.z1 - state.bounds.z0 });
    state.clamp = { x0: XW0 - 40, x1: XW1 + 40, z0: ZT - 40, z1: ZW + 45 };
    state.content = { x0: XW0 - 4, x1: XW1 + 2, z0: ZT - 2, z1: ZW + 3 };
    const W = XW1 - XW0, D = ZW - ZT;

    // ---- outside: dark concrete with the plan's grid bubbles, titles and title block ----
    const padM = state.padM = new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: .95 });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(W + 70, D + 70), padM);
    pad.rotation.x = -Math.PI / 2; pad.position.set((XW0 + XW1) / 2 - 8, -.03, (ZT + ZW) / 2 + 8); pad.receiveShadow = true;
    staticG.add(tag(pad, { title: 'Pátio externo', type: 'Área externa', desc: 'Pátio de concreto onde os caminhões encostam nas docas.' }));

    // ---- warehouse floor (fine grid like the reference) ----
    const grid = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#5a6270'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1;
      for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * w / 8 + .5, 0); g.lineTo(i * w / 8 + .5, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 8 + .5); g.lineTo(w, i * h / 8 + .5); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    }, { repeat: [W / 8, D / 8] });
    const floorM = state.floorM = new THREE.MeshStandardMaterial({ map: grid, color: 0x4b5058, roughness: .85, metalness: 0 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorM);
    floor.rotation.x = -Math.PI / 2; floor.position.set((XW0 + XW1) / 2, 0, (ZT + ZW) / 2); floor.receiveShadow = true;
    tag(floor, { title: 'Piso do galpão', type: 'Estrutura', desc: `Piso industrial de ${Math.round(W)} × ${Math.round(D)} m, com a mesma planta da referência.`, metrics: () => [['Área', `${num(Math.round(W * D))} m²`], ['Corredores', aisleList.length], ['Pé-direito', fmt1(WH) + ' m']] }).userData.seeThrough = true; staticG.add(floor);

    // painted lines: yellow for vehicle areas, white for walkways and routes
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xeab308, transparent: true, opacity: .85 });
    const wLine = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: .55 });
    const walkM = new THREE.MeshBasicMaterial({ color: 0x2f6f4f, transparent: true, opacity: .55, depthWrite: false });
    const paint = (x0, z0, x1, z1, m = lineMat, t = .1, y = .012) => {
      const len = Math.hypot(x1 - x0, z1 - z0); if (len < .01) return null; const p = new THREE.Mesh(new THREE.PlaneGeometry(len, t), m);
      p.rotation.x = -Math.PI / 2; p.rotation.z = -Math.atan2(z1 - z0, x1 - x0); p.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); staticG.add(p); return p;
    };
    const rect = (x0, z0, x1, z1, m, t) => { paint(x0, z0, x1, z0, m, t); paint(x1, z0, x1, z1, m, t); paint(x1, z1, x0, z1, m, t); paint(x0, z1, x0, z0, m, t); };
    // rounded outline, solid or dashed (forklift routes and staging bays)
    const rrPts = (x0, z0, x1, z1, r) => {
      const pts = [], arc = (cx, cz, a0) => { for (let i = 0; i <= 6; i++) { const a = a0 + i * Math.PI / 12; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
      arc(x1 - r, z1 - r, 0); arc(x0 + r, z1 - r, Math.PI / 2); arc(x0 + r, z0 + r, Math.PI); arc(x1 - r, z0 + r, Math.PI * 1.5); pts.push(pts[0]); return pts;
    };
    const polyLine = (pts, m, t, dash) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az); if (len < .01) continue;
        if (!dash) { paint(ax, az, bx, bz, m, t); continue; }
        for (let u = 0; u < len; u += dash * 2) { const e = Math.min(len, u + dash); paint(ax + (bx - ax) * u / len, az + (bz - az) * u / len, ax + (bx - ax) * e / len, az + (bz - az) * e / len, m, t); }
      }
    };
    Object.assign(state, { paint, rect, lineMat, wLine, polyLine, rrPts });
    // yellow dashed safety line along the whole perimeter (as in the plan)
    polyLine([[XW0 + .7, ZT + .7], [XW1 - .7, ZT + .7], [XW1 - .7, ZW - .7], [XW0 + .7, ZW - .7], [XW0 + .7, ZT + .7]], lineMat, .14, .9);
    polyLine([[XW0 + 1.1, ZT + 1.1], [XW1 - 1.1, ZT + 1.1], [XW1 - 1.1, ZW - 1.1], [XW0 + 1.1, ZW - 1.1], [XW0 + 1.1, ZT + 1.1]], lineMat, .06);
    const walk = (x0, z0, x1, z1) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), walkM); p.rotation.x = -Math.PI / 2; p.position.set((x0 + x1) / 2, .011, (z0 + z1) / 2); staticG.add(tag(p, { title: 'Passarela de pedestres', type: 'Segurança', desc: 'Faixa verde só para pessoas a pé. Veículos não entram.' })); };
    walk(-2.6, zR + 1.2, L + 2.2, zR + 2.0); walk(-4.85, -.6, -3.95, zR + .6);
    paint(-2.6, zR + 1.2, L + 2.2, zR + 1.2, wLine, .08); paint(-2.6, zR + 2.0, L + 2.2, zR + 2.0, wLine, .08);

    // ---- walls: semi-transparent; openings for 5 shipping docks (top), 4 receiving docks (left) and the production gate (bottom) ----
    const wallM = state.wallM = new THREE.MeshStandardMaterial({ color: 0x8fa3bf, roughness: .35, metalness: .1, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide });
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
    const wallWithHoles = (axis, fixed, a0, a1, holes, hw, hh) => {
      let c = a0;
      for (const h of [...holes].sort((p, q) => p - q)) {
        if (axis === 'z') { wall(fixed, c, fixed, h - hw, WH); wall(fixed, h - hw, fixed, h + hw, WH - hh, hh); }
        else { wall(c, fixed, h - hw, fixed, WH); wall(h - hw, fixed, h + hw, fixed, WH - hh, hh); }
        c = h + hw;
      }
      if (axis === 'z') wall(fixed, c, fixed, a1, WH); else wall(c, fixed, a1, fixed, WH);
    };
    wallWithHoles('z', XW0, ZT, ZW, SHIPZ, 1.6, 4.4);
    wallWithHoles('x', ZW, XW0, XW1, RECVX, 1.6, 4.4);
    wallWithHoles('z', XW1, ZT, ZW, [GATEZ], 3.2, 5.2);
    wall(XW0, ZT, XW1, ZT, WH);
    const pilM = mat('pillar', { color: 0x475569, roughness: .5, metalness: .45 });
    const strInfo = { title: 'Estrutura metálica', type: 'Estrutura', desc: `Pilares de aço do galpão. Pé-direito de ${fmt1(WH)} m para as prateleiras de ${LEVELS} níveis.` };
    const near = (v, list, d) => list.some(q => Math.abs(v - q) < d);
    for (let x = XW0; x <= XW1 + .01; x += W / Math.round(W / 8)) { bBox(pilM, x, WH / 2, ZT, .4, WH, .4, 0, strInfo); if (!near(x, RECVX, 2)) bBox(pilM, x, WH / 2, ZW, .4, WH, .4, 0, strInfo); }
    for (let zz = ZT; zz <= ZW + .01; zz += D / Math.round(D / 8)) { if (!near(zz, [GATEZ], 3.6)) bBox(pilM, XW1, WH / 2, zz, .4, WH, .4, 0, strInfo); if (!near(zz, SHIPZ, 2)) bBox(pilM, XW0, WH / 2, zz, .4, WH, .4, 0, strInfo); }
    for (const zz of [ZT, ZW]) bBox(pilM, (XW0 + XW1) / 2, WH - .2, zz, W, .4, .3, 0, strInfo);
    for (const x of [XW0, XW1]) bBox(pilM, x, WH - .2, (ZT + ZW) / 2, .3, .4, D, 0, strInfo);

    // ---- lit name sign on top of the shipping wall (faces the default view) ----
    section({ title: 'Placa Buy Club', type: 'Identificação', desc: 'Letreiro iluminado do Centro de Distribuição Buy Club.', view: () => flyTo(new THREE.Vector3(XW0, WH + 2, (DR + DL) / 2), new THREE.Vector3(XW0 + 34, WH + 9, (DR + DL) / 2 + 6)) }, () => {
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
      const sw = 34, sh = sw * 320 / 2048, cz = (DR + DL) / 2;
      const sign = mesh(new THREE.BoxGeometry(sw, sh, .25), [darkMetal(), darkMetal(), darkMetal(), darkMetal(), sm, darkMetal()], XW0, WH + 1.2 + sh / 2, cz, false); sign.rotation.y = Math.PI / 2; staticG.add(sign);
      const edge = glow(mat('signedge', { color: 0x60a5fa, emissive: 0x3b82f6 }), .4, 2.2);
      for (const y of [WH + 1.15, WH + 1.25 + sh]) staticG.add(mesh(new THREE.BoxGeometry(.3, .1, sw + .3), edge, XW0, y, cz, false));
      for (const dz of [-sw * .35, 0, sw * .35]) staticG.add(mesh(new THREE.BoxGeometry(.2, 1.3, .2), darkMetal(), XW0, WH + .6, cz + dz, false));
    });

    // ---- floor labels (read from the default view: text runs to the right of the screen) ----
    const label = (text, x, zz, w, h, color = '#e2e8f0', rotZ = Math.PI / 2, size = 190) => {
      const t = textPlane(text, { w, h, color, size, spacing: 22, alpha: 1, outline: true }); t.position.set(x, .03, zz); t.rotation.z = rotZ; staticG.add(t); return t;
    };
    state.label = label;
    label('EXPEDIÇÃO', -22.2, (DR + DL) / 2, 6.6, 1.5, '#ffffff');
    label('SEPARAÇÃO', -18.2, (aisleList[0].stZ + DR) / 2, 10, 1.5, '#ffffff');
    label('SEPARAÇÃO', -18.2, (DL + aisleList[aisleList.length - 1].stZ) / 2, 10, 1.5, '#ffffff');
    label('ENTRADA', -19.6, ZW - 6, 7, 1.6, '#ffffff', Math.PI / 2);
    label('ARMAZÉM', 31, zR + 7.4, 18, 2.6, '#ffffff', 0);
    label('PRODUÇÃO', XBL + 9.5, GATEZ + 9.5, 15, 2.6, '#ffffff');

    // ---- aisles: number, portal signs, brand names on the floor ----
    const brandRange = (s, aZ) => [...new Set(state.inst.filter(i => i.sector === s.id && Math.abs(i.aisleZ - aZ) < .1).map(i => i.product.brand))];
    for (const a of aisleList) {
      const s = a.s, aZ = a.z, brands = brandRange(s, aZ);
      const inAisle = () => state.inst.filter(i => Math.abs(i.aisleZ - aZ) < .1);
      const aisleInfo = { title: `Corredor ${nn(a.no)} · ${s.name}`, type: 'Corredor automático', desc: (brands.length ? `Marcas: ${brands.slice(0, 8).join(', ')}${brands.length > 8 ? ` e mais ${brands.length - 8}` : ''}. ` : '') + 'Só o transelevador anda aqui dentro: pessoas ficam do lado de fora da cerca.', status: () => `${inAisle().filter(i => i.filled && !i.out).length} paletes nas prateleiras`, metrics: () => { const l = inAisle(), f = l.filter(i => i.filled); return [['Paletes', f.length], ['Livres', l.length - f.length], ['Caixas', num(f.reduce((t, i) => t + i.qty, 0))]]; }, view: pt => aisleView(aZ, pt ? pt.x - 3 : 1), actions: [{ id: 'aisle-cam', label: 'Entrar no corredor', run: () => aisleView(aZ, 1) }, { id: 'crane-follow', label: 'Seguir o transelevador', run: () => { const c = state.cranes.find(q => q.a === a); if (c) selectObject(c.mesh, c.mesh.userData.info); } }] };
      a.info = aisleInfo;
      label(nn(a.no), 1.0, aZ, 1.6, 1.1, '#ffffff', Math.PI / 2, 300);
      label(nn(a.no), L - 1.0, aZ, 1.6, 1.1, '#ffffff', Math.PI / 2, 300);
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
    const rowInfo = rows.map(r => ({ title: `Porta-palete ${PREFIX[r.sector.id]}-${r.ri + 1}`, type: `Prateleira · ${r.sector.name}`, desc: `${r.bays} vãos × ${LEVELS} níveis (${fmt1(RACK_H)} m de altura), ${r.bays * SLOTS_PER_BAY} posições. Atendido pelo transelevador ${nn(r.aisle)}.`, status: () => `${r.boxes} paletes guardados · ocupação ${Math.round(r.boxes / (r.bays * SLOTS_PER_BAY) * 100)}%`, metrics: () => [['Posições', r.bays * SLOTS_PER_BAY], ['Ocupação', Math.round(r.boxes / (r.bays * SLOTS_PER_BAY) * 100) + '%'], ['Altura', fmt1(RACK_H) + ' m']], view: pt => aisleView(r.aisleZ, pt ? pt.x - 3 : 1), actions: [{ id: 'aisle-cam', label: 'Entrar no corredor', run: () => aisleView(r.aisleZ, 1) }] }));
    const rackM = mat('rackup', { color: C.steel2, roughness: .5, metalness: .2 });
    const beamMt = mat('rackbeam', { color: C.blue, roughness: .5, metalness: .15 });
    const deckTex = canvasTex(256, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(200,206,214,1)'; g.lineWidth = 2; for (let x = 1; x < w; x += 12.8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 1; y < h; y += 10.6) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4); });
    const deckMt = new THREE.MeshStandardMaterial({ map: deckTex, color: 0xd5dae1, roughness: .6, metalness: .2, transparent: true, alphaTest: .3, side: THREE.DoubleSide });
    const braceMt = mat('rackbrace', { color: C.steel, roughness: .5, metalness: .2 });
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
      const ends = stationRows.has(r.z.toFixed(2)) ? [] : [-.42, L + .42];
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
      const PX = 60, cw = Math.round(L * PX), ch = Math.round((AISLE - .5) * PX);
      const tex = canvasTex(cw, ch, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        [[rA, h * .24], [rB, h * .76]].forEach(([r, y]) => {
          if (!r) return; let b = 0;
          while (b < bays) {
            const br = r.brands(b)[0]; let e = b; while (e + 1 < bays && r.brands(e + 1)[0] === br) e++;
            if (br) {
              const x0 = b * BAY_L * PX, x1 = (e + 1) * BAY_L * PX, t = br.toUpperCase();
              let fs = 32; g.font = `800 ${fs}px Arial`; while (g.measureText(t).width > x1 - x0 - 30 && fs > 14) { fs -= 2; g.font = `800 ${fs}px Arial`; }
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
    // pedestrian guard rail between racks and the vehicle area on the left
    const railInfo = { title: 'Guarda-corpo de pedestres', type: 'Segurança', desc: 'Separa a passarela de pedestres da área das empilhadeiras.' };
    const railZ = zR + 2.1;
    for (let x = -2.6; x <= L + 2.21; x += 2.7) bCyl(yellow(), x, .55, railZ, .045, 1.1, railInfo);
    for (const y of [.55, 1.05]) bBox(yellow(), (L - .4) / 2, y, railZ, L + 4.8, .07, .07, 0, railInfo);

    // bay labels low on the beam (one atlas texture for all of them)
    const labels = [];
    rows.forEach((r, ri) => { for (let b = 0; b < bays; b++) labels.push({ r, ri, b }); });
    const LC = 12, LW = 384, LH = 64, LR = Math.ceil(labels.length / LC);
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

    // pallets in the racks: one instanced mesh for the loads, one for the wooden pallets (empty slots are hidden)
    const boxGeo = state.boxGeo = new THREE.BoxGeometry(.72, .86, .78);
    const N = Math.max(1, state.inst.length), rb = rng(77);
    const loadTex = state.loadTex || (state.loadTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#f3efe7'; g.fillRect(0, 0, w, h);
      for (const [x0, y0] of [[0, 0], [128, 0], [0, 128], [128, 128]]) {
        g.fillStyle = 'rgba(0,0,0,.035)'; g.fillRect(x0 + 52, y0, 24, 128);
        g.fillStyle = 'rgba(70,45,20,.12)'; g.fillRect(x0 + 6, y0 + 6, 10, 8); g.fillRect(x0 + 112, y0 + 6, 10, 8);
      }
      g.fillStyle = 'rgba(40,25,10,.16)'; g.fillRect(126, 0, 3, h); g.fillRect(0, 126, w, 3); g.fillRect(0, 0, w, 2); g.fillRect(0, h - 2, w, 2);
      g.fillStyle = '#ffffff'; g.fillRect(170, 150, 40, 52); g.fillStyle = '#222'; for (let x = 174; x < 206; x += 3) g.fillRect(x, 156, (x % 2) + 1, 22); g.fillRect(174, 184, 30, 3); g.fillRect(174, 190, 22, 3);
    }));
    loadTex.anisotropy = 4;
    boxMesh = new THREE.InstancedMesh(boxGeo, mat('boxLoad', { map: loadTex, color: 0xffffff, roughness: .85 }), N);
    const palTex = state.palTex || (state.palTex = canvasTex(128, 32, (g, w, h) => { g.fillStyle = '#c08a52'; g.fillRect(0, 0, w, h); g.fillStyle = '#8a5a2e'; g.fillRect(0, 0, w, 7); g.fillRect(0, h - 6, w, 6); g.fillStyle = 'rgba(40,25,10,.4)'; for (const x of [16, 56, 96]) g.fillRect(x, 8, 18, h - 15); g.fillStyle = '#7a4c24'; for (const x of [0, 54, 110]) g.fillRect(x, 7, 18, h - 13); }));
    state.palMat = mat('palletLoad', { map: palTex, color: 0xffffff, roughness: .9 });
    state.palGeo = new THREE.BoxGeometry(.8, .12, .86);
    const palMesh = new THREE.InstancedMesh(state.palGeo, state.palMat, N);
    const tones = [0xc79a62, 0xbf8f55, 0xd1a670, 0xb8864f, 0xc99a63, 0xe8e4dc, 0xf1efe9];
    state.baseColors = [];
    state.inst.forEach((it, i) => {
      it.scale = [.9 + rb() * .12, 1, .9 + rb() * .1];
      instMatrices(it);
      boxMesh.setMatrixAt(i, it.filled ? it.m : ZM); palMesh.setMatrixAt(i, it.filled ? it.pm : ZM);
      const c = new THREE.Color(tones[Math.floor(rb() * tones.length)]); state.baseColors.push(c); boxMesh.setColorAt(i, c);
    });
    if (!state.inst.length) { boxMesh.count = 0; palMesh.count = 0; }
    palMesh.receiveShadow = true; staticG.add(palMesh); state.palMesh = palMesh;
    boxMesh.castShadow = true; boxMesh.receiveShadow = true; staticG.add(boxMesh); state.boxMesh = boxMesh;
    // etiqueta pequena com a foto do produto na frente de cada palete (virada para o corredor)
    buildAtlas(products);
    const tagGeo = new THREE.PlaneGeometry(.3, .3 * atlas.ch / atlas.cw);
    const tCells = new Float32Array(N * 2);
    const tagMesh = new THREE.InstancedMesh(tagGeo, atlasMaterial(new THREE.MeshBasicMaterial({ map: atlas.tex }), atlas.cols, atlas.rows), N);
    state.inst.forEach((it, i) => {
      const c = state.cellOf.get(it.product.id) || [0, 0]; tCells[i * 2] = c[0]; tCells[i * 2 + 1] = c[1];
      const s = it.aisleZ > it.pos.z ? 1 : -1;
      it.lm = composeM(it.pos.x, it.pos.y + .03, it.pos.z + s * (.39 * it.scale[2] + .006), 1, 1, 1, s > 0 ? 0 : Math.PI).clone();
      tagMesh.setMatrixAt(i, it.filled ? it.lm : ZM);
    });
    tagGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(tCells, 2));
    if (!state.inst.length) tagMesh.count = 0;
    staticG.add(tagMesh); state.tagMesh = tagMesh; tagMesh.computeBoundingSphere();
    boxMesh.computeBoundingSphere(); palMesh.computeBoundingSphere();
    if (state.levelMax != null && state.levelMax < LEVELS) applyLevels();

    // ---- stacker cranes on rails; goods-to-person stations at the front, P&D stubs at the back ----
    const railM = mat('craneRail', { color: 0x3a4048, roughness: .5, metalness: .4 });
    for (const a of aisleList) {
      const rInfo = { title: `Trilho do transelevador ${nn(a.no)}`, type: 'Trilho de piso e guia superior', desc: 'O transelevador anda sobre este trilho de aço e é guiado por outro trilho no topo das prateleiras.' };
      bBox(railM, L / 2, .05, a.z, L + 5.6, .1, .14, 0, rInfo);
      bBox(railM, L / 2, RACK_H + .35, a.z, L + 5.6, .12, .14, 0, rInfo, { shadow: false });
      for (let b = 0; b <= bays; b += 3) bBox(railM, b * BAY_L, RACK_H + .3, a.z, .08, .06, 3.7, 0, rInfo, { shadow: false });
      for (const x of [-2.75, L + 2.75]) bBox(yellow(), x, .2, a.z, .14, .3, .4, 0, rInfo);
      const st = makeStation(a);
      makeBackStub(a);
      makeCraneFor(a, st);
    }
    // case conveyors: station -> collector -> shipping line (drawn in the flow direction)
    const grpR = aisleList.filter(a => a.grp === 'R').sort((p, q) => p.stZ - q.stZ), grpL = aisleList.filter(a => a.grp === 'L').sort((p, q) => q.stZ - p.stZ);
    const colInfo = k => ({ title: `Coletor da doca ${nn(k === 0 ? 2 : 4)}`, type: 'Esteira de rolos', desc: `Junta as caixas das estações de separação e leva até a doca ${nn(k === 0 ? 2 : 4)}. Nos cruzamentos uma caixa espera a outra passar.`, status: () => `${state.flows.filter(f => !f.done).length} caixas andando nas esteiras`, machine: 'cases' });
    const dockInfo = k => ({ title: `Esteira da doca ${nn(k === 0 ? 2 : 4)}`, type: 'Esteira de rolos', desc: `Leva as caixas até o robô que carrega o caminhão.`, status: () => `${state.docks[k] ? state.docks[k].loaded : 0} caixas no caminhão`, machine: 'cases' });
    [[grpR, 1, DR, 0], [grpL, -1, DL, 1]].forEach(([grp, dir, dz, k]) => {
      conveyor(XC, grp[0].stZ - dir * .45, XC, dz + dir * .45, { info: colInfo(k) });
      conveyor(XC - .45, dz, XEND - .3, dz, { info: dockInfo(k) });
      grp.forEach((a, i) => {
        const st = a.station;
        conveyor(-4.85, a.stZ, XC + .45, a.stZ, { info: { title: `Esteira da estação ${nn(a.no)}`, type: 'Esteira de rolos', desc: 'O operador coloca aqui as caixas separadas. Elas seguem sozinhas até a doca.', status: () => `${state.picked} caixas separadas hoje`, machine: 'cases' } });
        st.path = [{ x: -5.05, z: a.stZ }, { x: XC, z: a.stZ, key: i ? 'n' + a.no : null }, ...grp.slice(i + 1).map(b => ({ x: XC, z: b.stZ, key: 'n' + b.no })), { x: XC, z: dz }, { x: XEND, z: dz }];
        st.beltStart = new THREE.Vector3(-5.05, 0, a.stZ);
      });
      const gt = makeScanGate(); gt.position.set(-21, 0, dz); gt.rotation.y = Math.PI / 2;
      staticG.add(tag(gt, { title: 'Portal leitor', type: 'Scanner de código de barras', desc: 'Lê a etiqueta de cada caixa antes de entrar no caminhão.', status: () => `${state.shipped} leituras hoje` }));
    });
    SHIPZ.forEach((dz, i) => { if (i === 1) makeDock(0, dz, 2); else if (i === 3) makeDock(1, dz, 4); else makeDockFrame(dz, i + 1); });
    // fence closing the back end of the automatic aisles (the P&D stubs pass through it)
    const farInfo = { title: 'Cerca dos transelevadores', type: 'Segurança', desc: 'Fecha o fundo dos corredores automáticos. Só a manutenção entra, com tudo desligado.' };
    const FX = L + 2.6, stubZ = aisleList.map(a => a.stZ).sort((p, q) => p - q);
    let fz0 = -.7;
    for (const sz of stubZ) { fenceLine(FX, fz0, FX, sz - .75, farInfo); fz0 = sz + .75; }
    fenceLine(FX, fz0, FX, zR + .7, farInfo);
    { const gt = makeFenceGate(); gt.position.set(FX + .1, 0, (stubZ[half - 1] + stubZ[half]) / 2); gt.rotation.y = Math.PI / 2; staticG.add(tag(gt, { title: 'Portão de manutenção', type: 'Segurança', desc: 'Portão com cadeado e intertravamento: abrir para tudo.', status: () => 'Fechado e travado' })); }

    // ---- pallet conveyor loop: infeed (left) -> down the left side -> bottom -> RGV -> back stubs; empties go up the right side ----
    buildPalletLoop();
    // ---- receiving docks with trucks being unloaded ----
    RECVX.forEach((x, i) => makeRecvDock(i, x, i === 0 || i === 3));
    // ---- vehicles, staging, production, palletizing ----
    buildYard();

    // ---- safety equipment ----
    const extInfo = { title: 'Extintor de incêndio', type: 'Segurança', desc: 'Extintor sinalizado, revisado e a no máximo 15 m de qualquer ponto do galpão.' };
    for (let x = XW0 + 8; x < XW1 - 6; x += 16) { const e = makeExtinguisher(); e.position.set(x, 0, ZT + .3); staticG.add(tag(e, extInfo)); }
    for (let zz = ZT + 10; zz < ZW - 6; zz += 16) { if (near(zz, [GATEZ], 5) || (zz < 34 && zz > -7)) continue; const e = makeExtinguisher(); e.rotation.y = -Math.PI / 2; e.position.set(XW1 - .3, 0, zz); staticG.add(tag(e, extInfo)); }
    for (const zz of [-8, 12, 58, 80]) { const e = makeExtinguisher(); e.rotation.y = Math.PI / 2; e.position.set(XW0 + .3, 0, zz); staticG.add(tag(e, extInfo)); }
    const hydInfo = { title: 'Hidrante', type: 'Segurança contra incêndio', desc: 'Caixa de hidrante com mangueira, sinalizada e desobstruída.' };
    [[16, ZT + .15, 0], [48, ZT + .15, 0], [XW1 - .15, 50, -Math.PI / 2], [XW1 - .15, 70, -Math.PI / 2], [XW0 + .15, 22, Math.PI / 2], [XW0 + .15, 66, Math.PI / 2], [30, ZW - .15, Math.PI], [62, ZW - .15, Math.PI]].forEach(([x, zz, ry]) => { const h = makeHydrant(); h.position.set(x, 0, zz); h.rotation.y = ry; staticG.add(tag(h, hydInfo)); });
    // fire exits where the plan has them
    const exitInfo = { title: 'Saída de emergência', type: 'Segurança', desc: 'Porta corta-fogo com barra antipânico e placa SAÍDA iluminada.', actions: [{ id: 'drill', label: 'Simular evacuação', run: () => evacuationDrill() }] };
    [[XW0 + .05, 4, Math.PI / 2], [XW0 + .05, 72, Math.PI / 2], [10, ZT + .05, 0], [56, ZT + .05, 0], [74, ZW - .05, Math.PI], [XW1 - .05, 100, -Math.PI / 2]].forEach(([x, zz, ry]) => {
      const d = makeExitDoor(); d.position.set(x, 0, zz); d.rotation.y = ry; staticG.add(tag(d, exitInfo));
      const t = textPlane('SAÍDA DE EMERGÊNCIA', { w: 5.2, h: .5, size: 70, color: '#94a3b8', spacing: 4 });
      const side = Math.abs(Math.abs(ry) - Math.PI / 2) < .1;
      t.position.set(x + (side ? (ry > 0 ? 1.4 : -1.4) : 0), .02, zz + (side ? 0 : (ry === 0 ? 1.4 : -1.4))); t.rotation.z = side ? 0 : Math.PI / 2; staticG.add(t);
    });
    const mirInfo = { title: 'Espelho convexo', type: 'Segurança', desc: 'Mostra quem vem do outro lado do cruzamento.' };
    [[-2.9, zR + .8, Math.PI / 4], [L + 2.6, zR + .8, -Math.PI / 4], [XBL - 1.4, ZML - 1.6, -Math.PI * .75], [-13.4, ZRL - 1.4, Math.PI * .25]].forEach(([x, zz, ry]) => { const m = makeMirror(); m.position.set(x, 0, zz); m.rotation.y = ry; staticG.add(tag(m, mirInfo)); });
    const spInfo = { title: 'Limite de velocidade', type: 'Sinalização', desc: 'Veículos andam no máximo a 10 km/h dentro do galpão.' };
    [[-21.5, 50], [19.5, ZW - 7], [XBL + 4.4, 91.5], [XBL - 1.6, -14], [-6, ZT + 2.2]].forEach(([x, zz]) => { const s = makeSpeedSign('10'); s.position.set(x, 0, zz); staticG.add(tag(s, spInfo)); });
    // electrical cabinets Q1..Q4 where the plan has them
    [[5.8, ZML + 3.4, Math.PI], [XBL - 3.2, 17.4, -Math.PI / 2], [-10.4, (DR + DL) / 2, Math.PI / 2], [3.5, ZRL - 4.4, 0]].forEach(([x, zz, ry], i) => {
      const cb = makeCabinet(); cb.position.set(x, 0, zz); cb.rotation.y = ry;
      const info = { title: `Quadro elétrico Q${i + 1}`, type: 'Painel elétrico', desc: ['Alimenta a esteira de entrada e o recebimento.', 'Alimenta a esteira de paletes, o RGV e os transelevadores.', 'Alimenta as estações de separação e as esteiras de caixas.', 'Alimenta a volta dos paletes vazios e o empilhador.'][i] + ' Acesso só para eletricista.', status: () => 'Ligado · sem alarmes', metrics: () => [['Tensão', '380 V'], ['Consumo', (38 + i * 7 + Math.round(Math.sin(performance.now() / 4000 + i) * 4)) + ' kW'], ['Alarmes', 0]] };
      staticG.add(tag(cb, info));
      const lb = boltLabel(`Q${i + 1}`); lb.position.set(x + Math.sin(ry) * 2.2, .03, zz + Math.cos(ry) * 2.2); lb.rotation.z = Math.PI / 2; staticG.add(lb);
    });
    // operator terminals
    const kioskInfo = n => ({ title: `Terminal ${n}`, type: 'Computador do operador', desc: 'Onde o operador confere pedidos, imprime etiquetas e confirma a separação.', status: () => `Online · ${state.shipped} caixas expedidas hoje` });
    [[-7.4, DR + 1.9, Math.PI / 2], [-7.4, DL - 1.9, Math.PI / 2], [44, zR + 4.6, Math.PI], [22, ZW - 3.4, Math.PI]].forEach(([x, zz, ry], i) => {
      const k = makeKiosk(); k.position.set(x, 0, zz); k.rotation.y = ry; staticG.add(tag(k, kioskInfo(i + 1)));
      const ic = monitorIcon(); ic.position.set(x + Math.sin(ry) * 1.1, .025, zz + Math.cos(ry) * 1.1); ic.rotation.z = ry; staticG.add(ic);
    });
    // stretch wrapper next to the shipping area
    section({ title: 'Envolvedora de paletes', type: 'Equipamento', desc: 'Gira o palete e envolve com filme stretch antes da expedição.', status: () => state.stopped.wrap ? 'Parada pelo operador' : 'Envolvendo palete agora', machine: 'wrap' }, () => {
      const wrapper = new THREE.Group();
      wrapper.add(mesh(new THREE.CylinderGeometry(1.0, 1.0, .12, 28), darkMetal(), 0, .06, 0));
      wrapper.add(mesh(new THREE.BoxGeometry(.25, 2.4, .25), mat('wrapper', { color: C.blue, roughness: .4 }), 1.2, 1.2, 0));
      const st = makePalletStack(3); st.position.y = .12; wrapper.add(st);
      const roll = mesh(new THREE.CylinderGeometry(.09, .09, .5, 12), mat('film', { color: 0xe2e8f0, roughness: .2 }), 1.02, .6, 0); wrapper.add(roll);
      wrapper.position.set(-23.5, 0, 6); staticG.add(wrapper);
      state.anim.push(t => { if (state.stopped.wrap) return; st.rotation.y = t * .9; roll.position.y = .5 + (Math.sin(t * .5) + 1) * .55; });
      rect(-25.1, 4.4, -21.9, 7.6, lineMat, .08);
    });

    // ---- outside: the plan's grid bubbles, titles, north arrow and title block ----
    buildPlanMarks({ XW0, XW1, ZT, ZW });

    // ---- rooms along the bottom wall (doors face the warehouse) ----
    const RX0 = XW1 - 7.4;
    const rooms = [{ name: 'SALA DE CONTROLE', w: 8.4 }, { name: 'SALA DE REUNIÃO', w: 10, meet: true }, { name: 'ESCRITÓRIO', w: 8.6, office: true }, { name: 'VESTIÁRIO', w: 7.4 }];
    let rz = 33.2;
    for (const r of rooms) {
      const rr = { ...r, zMax: rz, zMin: rz - r.w, xDoor: RX0, depth: XW1 - .2 - RX0 };
      rz -= r.w;
      const info = { title: r.name.charAt(0) + r.name.slice(1).toLowerCase(), type: 'Sala', desc: r.meet ? 'CW e IK em reunião: metas, clínicas parceiras e resultados na TV.' : r.name.includes('CONTROLE') ? 'Monitora transelevadores, esteiras, robôs e docas em tempo real.' : r.office ? 'Escritório do administrativo: notas fiscais, pedidos e atendimento às clínicas.' : 'Armários e bancos da equipe.', view: () => roomView(rr), actions: [{ id: 'room-in', label: 'Ver por dentro', run: () => roomView(rr) }] };
      section(info, () => buildRoom(rr));
    }
    // charging room (small room at the bottom right, like the plan)
    section({ title: 'Sala de recarga', type: 'Carregadores', desc: 'Carregadores das empilhadeiras, paleteiras e AGVs. Área ventilada e sinalizada.', status: () => 'Carregadores prontos', metrics: () => [['Carregadores', 4], ['Tensão', '48 V'], ['Ventilação', 'Ligada']] }, () => {
      const z0 = ZT + .3, z1 = -6.2, x0 = RX0;
      for (let i = 0; i < 4; i++) { const c = makeCharger(); c.position.set(XW1 - .45, 0, z0 + 2 + i * 3.2); c.rotation.y = -Math.PI / 2; staticG.add(c); }
      rect(x0, z0, XW1 - .2, z1, lineMat, .1);
      const t = textPlane('RECARGA', { w: 6, h: .9, size: 120, color: '#cbd5e1', spacing: 8 }); t.position.set(x0 + 1.2, .03, (z0 + z1) / 2); t.rotation.z = Math.PI / 2; staticG.add(t);
      const p = makePPE(); p.position.set(x0 + 2.2, 0, z1 - .3); p.rotation.y = Math.PI; staticG.add(p);
      const f = makeFirstAid(); f.position.set(x0 + 4.8, 0, z1 - .15); f.rotation.y = Math.PI; staticG.add(f);
    });

    // night lighting (no visible light boxes)
    const nIn = isMobile ? 4 : 8;
    for (let i = 0; i < nIn; i++) {
      const pl = new THREE.PointLight(0xfff4e0, 0, 60, 1.3);
      pl.position.set(XW0 + ((i % 4) + .5) * W / 4, WH - 1.2, i < 4 ? zR * .3 : zR * .85); staticG.add(pl); state.nightLights.push({ l: pl, i: 120 });
    }

    flushBatches();

    const s = sun.shadow.camera; const halfS = Math.max(W, D) / 2 + 22;
    s.left = -halfS; s.right = halfS; s.top = halfS; s.bottom = -halfS; s.near = 1; s.far = 420; s.updateProjectionMatrix();
    const cx = (XW0 + XW1) / 2, cz = (ZT + ZW) / 2;
    sun.target.position.set(cx, 0, cz); sun.position.set(cx + 60, 150, cz + 40);

    applyDayNight();
    fitCameras();
  }

  // ---- plan marks outside the building: grid bubbles (letters/numbers), area titles, north arrow, title block ----
  function buildPlanMarks({ XW0, XW1, ZT, ZW }) {
    const g = new THREE.Group(); staticG.add(g);
    const lineM = new THREE.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: .55, depthWrite: false });
    const seg = (x0, z0, x1, z1, t = .08, dash = .8) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      for (let u = 0; u < len; u += dash * 2) { const e = Math.min(len, u + dash), a = u / len, b = e / len; const p = new THREE.Mesh(new THREE.PlaneGeometry((b - a) * len, t), lineM); p.rotation.x = -Math.PI / 2; p.rotation.z = -Math.atan2(z1 - z0, x1 - x0); p.position.set(x0 + (x1 - x0) * (a + b) / 2, .01, z0 + (z1 - z0) * (a + b) / 2); g.add(p); }
    };
    const bubTex = {};
    const bubble = (txt, x, z) => {
      const tex = bubTex[txt] || (bubTex[txt] = canvasTex(128, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = '#94a3b8'; c.lineWidth = 7; c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 6, 0, Math.PI * 2); c.stroke(); c.fillStyle = '#cbd5e1'; c.font = '700 60px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, w / 2, h / 2 + 3); }));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI / 2; m.position.set(x, .02, z); g.add(m);
    };
    const letters = 'ABCDEFGHJKLMN'.split('');
    const nz = 11, nx = 11;
    for (let i = 0; i < nz; i++) {
      const zz = ZW - (i + .5) * (ZW - ZT) / nz, L2 = letters[i];
      seg(XW0 - 1, zz, XW0 - 16, zz); bubble(L2, XW0 - 18, zz);
      seg(XW1 + 1, zz, XW1 + 10, zz); bubble(L2, XW1 + 12, zz);
    }
    for (let i = 0; i < nx; i++) {
      const xx = XW0 + (i + .5) * (XW1 - XW0) / nx;
      seg(xx, ZT - 1, xx, ZT - 6); bubble(String(i + 1), xx, ZT - 8);
      seg(xx, ZW + 1, xx, ZW + 18); bubble(String(i + 1), xx, ZW + 20);
    }
    const txt = (t, x, z, w, h, rot = Math.PI / 2, color = '#94a3b8') => { const m = textPlane(t, { w, h, size: 110, color, spacing: 14, alpha: .95 }); m.position.set(x, .02, z); m.rotation.z = rot; g.add(m); return m; };
    txt('EXPEDIÇÃO · SAÍDA', XW0 - 30, (state.DOCKZ[0] + state.DOCKZ[1]) / 2, 26, 2.2);
    txt('RECEBIMENTO · ENTRADA', -7.7, ZW + 26, 30, 2.2, 0);
    txt('PORTÃO DA PRODUÇÃO', XW1 + 4.5, state.GATEZ, 14, 1.4);
    // north arrow (north is the top of the default view)
    const nTex = canvasTex(256, 256, (c) => { c.clearRect(0, 0, 256, 256); c.strokeStyle = '#94a3b8'; c.lineWidth = 6; c.beginPath(); c.arc(128, 140, 80, 0, Math.PI * 2); c.stroke(); c.fillStyle = '#cbd5e1'; c.beginPath(); c.moveTo(128, 50); c.lineTo(160, 190); c.lineTo(128, 165); c.lineTo(96, 190); c.closePath(); c.fill(); c.font = '800 44px Arial'; c.textAlign = 'center'; c.fillText('N', 128, 40); });
    const na = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: nTex, transparent: true, depthWrite: false })); na.rotation.x = -Math.PI / 2; na.rotation.z = Math.PI / 2; na.position.set(XW1 - 48, .02, ZW + 12); g.add(na);
    // title block
    const tb = canvasTex(1024, 512, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.strokeStyle = '#94a3b8'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12);
      [150, 250, 330, 410].forEach(y => { c.beginPath(); c.moveTo(6, y); c.lineTo(w - 6, y); c.stroke(); });
      c.fillStyle = '#e2e8f0'; c.font = '800 70px Arial'; c.fillText('BUY CLUB · CD 3D', 36, 100);
      c.fillStyle = '#94a3b8'; c.font = '600 36px Arial'; c.fillText('CENTRO DE DISTRIBUIÇÃO · PLANTA BAIXA', 36, 210);
      c.fillText(`ESCALA 1:500 · ${Math.round(XW1 - XW0)} × ${Math.round(ZW - ZT)} m`, 36, 300);
      c.fillText(`CORREDORES ${state.aisleList.length} · NÍVEIS ${LEVELS} · REV. 6`, 36, 380);
      c.fillText('ESTOQUE BUY CLUB · buyclub.us/estoque', 36, 470);
    });
    const tbm = new THREE.Mesh(new THREE.PlaneGeometry(36, 18), new THREE.MeshBasicMaterial({ map: tb, transparent: true, depthWrite: false })); tbm.rotation.x = -Math.PI / 2; tbm.rotation.z = Math.PI / 2; tbm.position.set(XW1 - 20, .02, ZW + 14); g.add(tbm);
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
      if (key && halted(key)) { st.task = 'Parado'; return; }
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
  // ---------- v6 systems: stations, stacker cranes, back stubs, pallet loop, RGV, docks, vehicles ----------
  const PDX = -1.0, STY = .56, PICKX = -3.45;
  const frameAnim = []; // visual-only updates, once per frame (not per sub-step)
  const shortN = n => n.length > 26 ? n.slice(0, 25) + '…' : n;
  const halted = key => !!(state.stopped[key] || state.drillT > 0);
  function logEvent(kind, text) {
    const e = { kind, text, t: Date.now() };
    state.events.push(e); if (state.events.length > 80) state.events.shift();
    onEvent && onEvent(e);
  }
  function evacuationDrill() {
    state.drillT = 20;
    logEvent('alerta', 'Simulação de evacuação: todas as máquinas param por 20 s e a equipe vai para as saídas');
  }
  function toggleMachine(key, label) {
    state.stopped[key] = !state.stopped[key];
    logEvent(state.stopped[key] ? 'alerta' : 'ok', `${label} ${state.stopped[key] ? 'parado pelo operador' : 'ligado de novo'}`);
  }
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

  // ---- pallets: same look in the rack, on the cranes, the conveyors and the trucks ----
  const loadMats = new Map();
  const loadMat = c => { const k = c.getHex(); if (!loadMats.has(k)) loadMats.set(k, new THREE.MeshStandardMaterial({ map: state.loadTex, color: c, roughness: .85 })); return loadMats.get(k); };
  const TONES = [0xc79a62, 0xbf8f55, 0xd1a670, 0xb8864f, 0xe8e4dc, 0xf1efe9].map(h => new THREE.Color(h));
  // group origin = bottom of the pallet
  function rackPallet(qty, color, info) {
    const g = new THREE.Group();
    const p = new THREE.Mesh(state.palGeo, state.palMat); p.position.y = .06; p.castShadow = true; p.receiveShadow = true; g.add(p);
    const b = new THREE.Mesh(state.boxGeo, loadMat(color || TONES[Math.floor(Math.random() * TONES.length)])); b.castShadow = true; g.add(b);
    g.userData.box = b; g.userData.qty = qty;
    setPalletQty(g, qty);
    g.userData.info = info || { title: qty > 0 ? 'Palete cheio' : 'Palete vazio', type: 'Palete', desc: qty > 0 ? 'Palete com caixas lacradas, a caminho da prateleira.' : 'Palete de madeira vazio, voltando para ser empilhado e reaproveitado.', status: () => g.userData.qty > 0 ? `${g.userData.qty} caixas` : 'Vazio' };
    state.dynPick.add(g);
    return g;
  }
  function setPalletQty(g, qty) {
    g.userData.qty = qty; const b = g.userData.box; if (!b) return;
    b.visible = qty > 0; const sy = loadSy(qty); b.scale.set(.95, sy, .95); b.position.y = .12 + .43 * sy;
  }
  function rackLoad(it) {
    const g = rackPallet(it.qty, state.baseColors[it.idx], { title: shortN(it.product.name), type: `Palete · ${it.product.brand || ''}`, desc: `Palete do endereço ${it.code}.`, status: () => `${it.qty} caixas no palete` });
    g.position.set(it.pos.x, .24 + it.level * LEVEL_H, it.pos.z);
    g.userData.box.scale.x = it.scale[0]; g.userData.box.scale.z = it.scale[2];
    g.userData.item = it;
    return g;
  }
  function dropPallet(g) { state.dynPick.delete(g); g.removeFromParent(); }
  const ZM = new THREE.Matrix4().makeScale(0, 0, 0);
  function setInstVisible(it, on) {
    const show = on && it.filled && (state.levelMax == null || it.level < state.levelMax);
    state.boxMesh.setMatrixAt(it.idx, show ? it.m : ZM); state.palMesh.setMatrixAt(it.idx, show ? it.pm : ZM);
    state.boxMesh.instanceMatrix.needsUpdate = true; state.palMesh.instanceMatrix.needsUpdate = true;
    if (state.tagMesh && it.lm) { state.tagMesh.setMatrixAt(it.idx, show ? it.lm : ZM); state.tagMesh.instanceMatrix.needsUpdate = true; }
  }
  // keep the "where is this product" map pointing at a pallet that is really on the shelf
  function refreshSlot(p) {
    let best = null;
    for (const it of state.inst) if (it.product === p && it.filled && (!best || it.level < best.level)) best = it;
    if (best) state.slots.set(p.id, best); else state.slots.delete(p.id);
  }
  const aisleFree = a => state.inst.filter(it => Math.abs(it.aisleZ - a.z) < .1 && !it.filled && !it.out && !it.reserved).length;
  const stockGoal = () => Math.min(state.inst.length - 4, state.stockTarget + Math.floor(state.simT / 75));
  const stockNeed = () => state.filledCount + state.inTransit < stockGoal();

  // ---- goods-to-person station at the front of each aisle ----
  function makeStation(a) {
    const z = a.stZ, out = a.grp === 'R' ? -1 : 1;
    const tex = state.rollTex.clone(); tex.needsUpdate = true;
    const rollMat = new THREE.MeshStandardMaterial({ map: tex, roughness: .3, metalness: .55 });
    const st = { a, z, out, state: 'empty', load: null, it: null, x: PDX, v: 0, n: 0, picked: 0, product: null, tex, claimed: false };
    a.station = st; state.stations.push(st);
    st.pickPos = new THREE.Vector3(-4.35, 0, z); st.putPos = new THREE.Vector3(-4.62, 0, z);
    const info = { title: `Estação de separação ${nn(a.no)}`, type: 'Estação goods-to-person', desc: `O transelevador traz o palete até aqui e o operador de ${a.s.name} separa as caixas do lado de fora da cerca, sem entrar no corredor.`,
      status: () => ({ empty: 'Esperando o transelevador', incoming: 'Transelevador buscando um palete', out: 'Palete chegando', pick: `Separando ${st.picked}/${st.n} caixas de ${st.product ? shortN(st.product.name) : ''}`, back: 'Palete voltando para o transelevador', ready: 'Palete pronto para voltar à prateleira', collect: 'Transelevador pegando o palete' })[st.state],
      metrics: () => [['Palete', st.it ? st.it.code : '—'], ['Caixas no palete', st.it ? st.it.qty : '—'], ['Separadas hoje', st.total || 0]],
      actions: () => [{ id: 'st-aisle', label: 'Ver o corredor', run: () => aisleView(a.z, 1) }, { id: 'st-crane', label: 'Seguir o transelevador', run: () => { const c = state.cranes.find(q => q.a === a); if (c) selectObject(c.mesh, c.mesh.userData.info); } }] };
    st.info = info;
    conveyor(-.6, z, -3.95, z, { info, arrows: false, wide: true, rollMat });
    // safety: fence closing the aisle end, light curtain where the pallet passes, e-stop, mat
    const zs = [a.rowA - .62, a.rowB + .62];
    fenceLine(-2.85, zs[0], -2.85, z - .66); fenceLine(-2.85, z + .66, -2.85, zs[1]);
    for (const zz of zs) fenceLine(-2.85, zz, -.05, zz);
    section({ title: 'Cortina de luz', type: 'Segurança', desc: 'Se alguém passar a mão ou o corpo pela cortina, o transelevador e a esteira param na hora.', status: () => halted('crane' + a.no) ? 'Máquina parada' : 'Livre · máquina liberada' }, () => {
      const lc = makeLightCurtain(); lc.position.set(-2.85, 0, z); staticG.add(lc);
      const es = makeEStop(); es.position.set(-3.6, 0, z + out * .9); staticG.add(es);
    });
    const matM = mat('antiFatigue', { color: 0x15181d, roughness: .95 });
    const m = mesh(new THREE.BoxGeometry(1.1, .02, 1.3), matM, -4.45, .01, z, false); m.receiveShadow = true; staticG.add(tag(m, { title: 'Tapete antifadiga', type: 'Ergonomia', desc: 'Onde o operador fica em pé separando as caixas.' }));
    section(info, () => {
      staticG.add(mesh(new THREE.BoxGeometry(.06, 1.5, .06), darkMetal(), -3.3, .75, z - out * .82));
      staticG.add(mesh(new THREE.BoxGeometry(.36, .22, .08), mat('ptl', { color: 0x111827, emissive: 0x22c55e, emissiveIntensity: .7 }), -3.3, 1.55, z - out * .82, false));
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
    st.receive = (load, it) => { staticG.attach(load); st.load = load; st.it = it; st.product = it.product; st.n = it.qty <= 4 ? it.qty : Math.max(1, Math.min(it.qty, 1 + Math.floor(Math.random() * 3))); st.picked = 0; st.x = load.position.x; st.state = 'out'; };
    st.takeCase = () => { const it = st.it; if (!it) return; it.qty = Math.max(0, it.qty - 1); if (st.load) setPalletQty(st.load, it.qty); st.total = (st.total || 0) + 1; };
    st.giveBack = () => { const l = st.load; st.load = null; st.state = 'empty'; return l; };
    return st;
  }

  // ---- P&D stub at the back of each aisle: full pallets come in from the RGV, empties go out ----
  function makeBackStub(a) {
    const { PBX, PBO, L } = state, z = a.stZ;
    const tex = state.rollTex.clone(); tex.needsUpdate = true;
    const rollMat = new THREE.MeshStandardMaterial({ map: tex, roughness: .3, metalness: .55 });
    const sb = { a, z, state: 'free', load: null, x: PBX, v: 0, mv: null };
    a.stub = sb; state.stubs.push(sb);
    const info = { title: `Transportador de fundo ${nn(a.no)}`, type: 'Entrada e saída de paletes (P&D)', desc: 'Recebe do RGV os paletes cheios que o transelevador vai guardar e devolve os paletes vazios para o RGV levar embora.',
      status: () => ({ free: 'Livre', reserved: 'Reservado: o RGV está trazendo um palete', inbound: 'Palete cheio entrando', in: 'Palete cheio esperando o transelevador', pickup: 'Transelevador pegando o palete', 'reserved-out': 'Transelevador trazendo um palete vazio', outgoing: 'Palete vazio saindo', outReady: 'Palete vazio esperando o RGV', taking: 'RGV pegando o palete vazio' })[sb.state],
      machine: 'rgv' };
    conveyor(L + .5, z, PBO + .65, z, { info, arrows: false, wide: true, rollMat });
    state.anim.push((t, dt) => {
      if (!sb.mv || halted('rgv')) { sb.v = 0; return; }
      const before = sb.x, done = linStep(sb, 'x', sb.mv.to, .5, dt);
      sb.v = (sb.x - before) / Math.max(dt, 1e-6);
      if (sb.load) sb.load.position.x = sb.x;
      if (done) { sb.v = 0; sb.state = sb.mv.next; sb.mv = null; }
    });
    frameAnim.push(raw => { tex.offset.x += Math.max(-.12, Math.min(.12, sb.v * raw * state.speed / (2 * Math.PI * .036))); });
    sb.receiveOut = load => { staticG.attach(load); sb.load = load; sb.x = load.position.x; sb.state = 'outgoing'; sb.mv = { to: PBO, next: 'outReady' }; };
    sb.receiveIn = load => { staticG.attach(load); sb.load = load; sb.x = load.position.x; sb.state = 'inbound'; sb.mv = { to: PBX, next: 'in' }; };
    sb.take = () => { const l = sb.load; sb.load = null; sb.state = 'free'; return l; };
    return sb;
  }

  // ---- stacker crane: fetches pallets for the station, puts them back, stores new ones, sends empties out ----
  function makeCraneFor(a, st) {
    const cr = makeCrane(RACK_H); cr.position.set(PDX, 0, a.z); staticG.add(cr);
    const P = cr.userData.parts;
    const c = { a, st, mesh: cr, P, x: PDX, vx: 0, y: STY + .08, vy: 0, fz: 0, q: [], load: null, task: 'Iniciando', trips: 0, stored: 0 };
    P.carriage.position.y = c.y;
    const key = 'crane' + a.no;
    tag(cr, { title: `Transelevador ${nn(a.no)}`, type: 'Transelevador de 2 colunas', desc: `Anda no trilho do corredor ${nn(a.no)} a até 4 m/s, sobe ${LEVELS} níveis, busca os paletes de ${a.s.name} para a estação e guarda os paletes novos que chegam pelo fundo.`,
      status: () => halted(key) ? 'Parado' : c.task,
      metrics: () => [['Posição', `${fmt1(c.x)} m`], ['Altura', `${fmt1(c.y)} m`], ['Velocidade', `${fmt1(Math.abs(c.vx))} m/s`], ['Viagens', c.trips], ['Guardados', c.stored]],
      machine: key, follow: true,
      actions: [{ id: 'aisle-cam', label: 'Entrar no corredor', run: () => aisleView(a.z, Math.max(-1, c.x - 6)) }],
      followView: () => { const t = new THREE.Vector3(c.x + 1.5, Math.max(2.2, Math.min(7, c.y + 1)), a.z); return { target: t, pos: new THREE.Vector3(c.x - 9.5, t.y + 3.2, a.z + .6) }; } });
    state.cranes.push(c);
    state.anim.push((t, dt) => { if (!halted(key)) craneStep(c, dt); else c.vx = c.vy = 0; });
    return c;
  }
  function craneFetch(c) {
    const st = c.st, lim = state.levelMax == null ? LEVELS : Math.max(1, state.levelMax);
    const ok = it => Math.abs(it.aisleZ - c.a.z) < .1 && it.filled && !it.out && !it.reserved;
    let cands = state.inst.filter(it => ok(it) && it.level < lim);
    if (!cands.length) cands = state.inst.filter(ok);
    if (!cands.length) return false;
    const low = cands.filter(it => it.qty <= 6);
    const pool = low.length && Math.random() < .5 ? low : cands;
    const it = pool[Math.floor(Math.random() * pool.length)];
    const Y0 = .24 + it.level * LEVEL_H - .02, dzR = it.pos.z - c.a.z, dzS = st.z - c.a.z, P = c.P;
    it.out = true; st.state = 'incoming';
    c.q.push(
      { x: it.pos.x, y: Y0, task: `Indo buscar ${it.product.brand} em ${it.code}` },
      { fz: dzR, task: 'Estendendo os garfos' },
      { fn: () => { setInstVisible(it, false); const l = rackLoad(it); staticG.add(l); P.loadAt.attach(l); c.load = l; } },
      { dy: .1, task: 'Levantando o palete' },
      { fz: 0, task: 'Recolhendo os garfos' },
      { x: PDX, y: STY + .08, task: `Levando ${shortN(it.product.name)} para a estação` },
      { fz: dzS, task: 'Entregando na estação' },
      { dy: -.1 },
      { fn: () => { st.receive(c.load, it); c.load = null; c.trips++; } },
      { fz: 0, task: 'Livre para o próximo trabalho' },
    );
    return true;
  }
  function craneReturn(c) {
    const st = c.st, it = st.it, sb = c.a.stub, P = c.P, dzS = st.z - c.a.z;
    const empty = it.qty <= 0;
    st.state = 'collect';
    if (empty) sb.state = 'reserved-out';
    const take = [
      { x: PDX, y: STY - .02, task: empty ? 'Indo pegar o palete vazio na estação' : 'Indo pegar o palete na estação' },
      { fz: dzS, task: 'Pegando o palete de volta' },
      { fn: () => { c.load = st.giveBack(); P.loadAt.attach(c.load); st.it = null; } },
      { dy: .1 }, { fz: 0 },
    ];
    if (!empty) {
      const Y0 = .24 + it.level * LEVEL_H - .02, dzR = it.pos.z - c.a.z;
      c.q.push(...take,
        { x: it.pos.x, y: Y0 + .1, task: `Devolvendo o palete para ${it.code}` },
        { fz: dzR, task: 'Guardando o palete' },
        { dy: -.1 },
        { fn: () => { dropPallet(c.load); c.load = null; it.out = false; instMatrices(it); setInstVisible(it, true); c.trips++; } },
        { fz: 0, task: 'Recolhendo os garfos' });
    } else {
      const dzB = sb.z - c.a.z;
      c.q.push(...take,
        { fn: () => { it.filled = false; it.out = false; state.filledCount--; refreshSlot(it.product); c.load.userData.info = { title: 'Palete vazio', type: 'Palete', desc: 'Palete que acabou de esvaziar. Sai pelo fundo do corredor, o RGV leva para a volta de vazios e o empilhador monta pilhas de 8.', status: () => 'Indo para a volta dos vazios' }; c.load.userData.item = null; logEvent('estoque', `Palete de ${it.product.brand} acabou em ${it.code}: vai para reposição`); } },
        { x: state.PBX, y: STY + .08, task: 'Levando o palete vazio para o fundo do corredor' },
        { fz: dzB, task: 'Entregando o palete vazio' },
        { dy: -.1 },
        { fn: () => { sb.receiveOut(c.load); c.load = null; c.trips++; } },
        { fz: 0, task: 'Livre para o próximo trabalho' });
    }
  }
  function cranePutAway(c) {
    const sb = c.a.stub, P = c.P, dzB = sb.z - c.a.z;
    const free = state.inst.filter(it => Math.abs(it.aisleZ - c.a.z) < .1 && !it.filled && !it.out && !it.reserved);
    if (!free.length) return false;
    free.sort((p, q) => p.level - q.level || Math.abs(p.pos.x - 20) - Math.abs(q.pos.x - 20));
    const it = free[Math.floor(Math.random() * Math.min(6, free.length))];
    it.reserved = true; sb.state = 'pickup';
    const Y0 = .24 + it.level * LEVEL_H - .02, dzR = it.pos.z - c.a.z;
    let qty = 30;
    c.q.push(
      { x: state.PBX, y: STY - .02, task: 'Indo pegar o palete novo no fundo do corredor' },
      { fz: dzB, task: 'Pegando o palete novo' },
      { fn: () => { c.load = sb.take(); qty = c.load.userData.qty || 30; P.loadAt.attach(c.load); } },
      { dy: .1 }, { fz: 0 },
      { x: it.pos.x, y: Y0 + .1, task: `Guardando o palete novo em ${it.code}` },
      { fz: dzR, task: 'Colocando na prateleira' },
      { dy: -.1 },
      { fn: () => {
        dropPallet(c.load); c.load = null;
        it.filled = true; it.reserved = false; it.out = false; it.qty = qty; instMatrices(it); setInstVisible(it, true);
        state.filledCount++; state.inTransit = Math.max(0, state.inTransit - 1); state.restocked++; c.stored++; c.trips++;
        refreshSlot(it.product);
        logEvent('entrada', `Transelevador ${nn(c.a.no)} guardou ${qty} caixas de ${it.product.brand} em ${it.code}`);
      } },
      { fz: 0, task: 'Livre para o próximo trabalho' },
    );
    return true;
  }
  function planCrane(c) {
    const st = c.st, sb = c.a.stub;
    if (st.state === 'ready' && st.it) {
      if (st.it.qty > 0) return craneReturn(c);
      if (sb.state === 'free') return craneReturn(c);
      if (sb.state === 'in' && cranePutAway(c)) return;
      c.q.push({ wait: .5, task: 'Esperando o fundo do corredor liberar' }); return;
    }
    if (sb.state === 'in' && cranePutAway(c)) return;
    if (st.state === 'empty' && craneFetch(c)) return;
    c.q.push({ wait: .4, task: st.state === 'pick' ? 'Aguardando o operador separar' : 'Aguardando' });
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
  // ---- dock frame on the shipping wall (door, seals, bumpers, sign) ----
  function dockFrame(dz, no, info) {
    const { XW0 } = state;
    const door = section(info, () => {
      const frameM2 = mat('dockFrame', { color: 0x16181d, roughness: .6 });
      for (const ddz of [-1.75, 1.75]) staticG.add(mesh(new THREE.BoxGeometry(.3, 4.4, .25), frameM2, XW0, 2.2, dz + ddz));
      staticG.add(mesh(new THREE.BoxGeometry(.3, .4, 3.75), frameM2, XW0, 4.3, dz));
      staticG.add(mesh(new THREE.BoxGeometry(.7, .22, 3.9), mat('shelterTop', { color: 0xf1f5f9, roughness: .5 }), XW0 - .45, 4.45, dz));
      for (const ddz of [-1.82, 1.82]) staticG.add(mesh(new THREE.BoxGeometry(.6, 4.3, .14), frameM2, XW0 - .45, 2.2, dz + ddz));
      staticG.add(mesh(new THREE.BoxGeometry(1.4, 1.25, 3.2), mat('dockBlock', { color: 0x4b5563, roughness: .8 }), XW0 + .5, .625, dz));
      staticG.add(mesh(new THREE.BoxGeometry(.9, .06, 2.2), metal(), XW0 - .3, 1.25, dz, false));
      { const hl = hazardLine(XW0 + 1.18, dz - 1.6, XW0 + 1.18, dz + 1.6, .12); hl.position.y = 1.26; staticG.add(hl); }
      for (const ddz of [-1.35, 1.35]) staticG.add(mesh(new THREE.BoxGeometry(.18, .45, .3), mat('bumper', { color: 0x0b0c0f, roughness: .9 }), XW0 - .12, 1.0, dz + ddz));
      const doorTex = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#0f172a'; g.fillRect(0, 0, w, h); g.fillStyle = '#facc15'; g.font = '800 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`DOCA ${nn(no)}`, w / 2, h / 2 + 2); });
      const dsign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, .45), glow(new THREE.MeshStandardMaterial({ map: doorTex, emissiveMap: doorTex, emissive: 0xffffff, side: THREE.DoubleSide }), .2, 1)); dsign.rotation.y = Math.PI / 2; dsign.position.set(XW0 + .2, 4.9, dz); staticG.add(dsign);
      // roll-up door: scale.y 0.2 = open (rolled up), 1 = closed
      const d = mesh(new THREE.BoxGeometry(.06, 1, 3.3), new THREE.MeshStandardMaterial({ map: doorPanelTex(), roughness: .5, metalness: .2 }), XW0 + .12, 0, dz, false); staticG.add(d);
      return d;
    });
    const setDoor = k => { const h = 1.1 + (4.3 - 1.25 - 1.1) * k; door.scale.y = h; door.position.y = 4.35 - h / 2; };
    return setDoor;
  }
  function makeDockFrame(dz, no) {
    const info = { title: `Doca ${nn(no)}`, type: 'Doca de expedição', desc: 'Doca livre, com porta fechada, nivelador e para-choques. Recebe o próximo caminhão da rota.', status: () => 'Livre · porta fechada' };
    const setDoor = dockFrame(dz, no, info); setDoor(1);
  }

  // ---- shipping docks: a truck parked and loaded case by case by a robot; when full it leaves and an empty one comes ----
  const TCAP = 256;
  function truckSlot(k) { const r = Math.floor(k / 16), rem = k % 16, l = Math.floor(rem / 4), c = rem % 4; return { x: -4.37 + r * .54, y: 1.43 + l * .37, z: -.81 + c * .54 }; }
  function makeDock(k, dz, no) {
    const { XW0, XEND } = state;
    const side = k === 0 ? -1 : 1;
    const baseX = XW0 - .45 - 4.2;
    const dock = { k, no, z: dz, next: 0, sliding: [], loaded: 0, baseX, wait: 0, phase: 'docked', off: 0, v: 0, release: false, trucks: 0 };
    state.docks.push(dock);
    const phaseTxt = () => ({ docked: `Caminhão ${Math.round(dock.next / TCAP * 100)}% cheio`, leaving: 'Caminhão cheio saindo para a entrega', away: 'Esperando o próximo caminhão', arriving: 'Caminhão vazio encostando' })[dock.phase];
    const dInfo = { title: `Doca ${nn(no)}`, type: 'Doca de expedição', desc: 'Caminhão encostado sendo carregado pelo robô, caixa por caixa, com as caixas das estações de separação. Quando enche, ele sai e encosta outro vazio.',
      status: phaseTxt, metrics: () => [['Caixas no caminhão', dock.next], ['Capacidade', TCAP], ['Caminhões hoje', dock.trucks]],
      view: () => flyTo(new THREE.Vector3(XW0 - 1, 1.5, dz), new THREE.Vector3(XW0 + 7, 7, dz + side * 9)),
      actions: () => dock.phase === 'docked' && dock.next > 0 ? [{ id: 'dock-release', label: 'Liberar o caminhão agora', run: () => { dock.release = true; } }] : [] };
    const setDoor = dockFrame(dz, no, dInfo); setDoor(0);
    section(dInfo, () => {
      staticG.add(mesh(new THREE.BoxGeometry(1.3, .08, .7), mat('teleConv', { color: C.steel, roughness: .4, metalness: .4 }), XW0 - 1.3, 1.31, dz, false));
      for (const ddz of [-1.45, 1.45]) bBox(yellow(), XW0 - 3.2, .12, dz + ddz, 5.0, .14, .1, 0, null);
      stripes(XW0 + 2.4, dz + side * 2.3, 2.6, 1.0);
    });
    const t = makeTruck(k ? 0x0f172a : 0x1e3a8a); t.position.set(baseX, 0, dz); staticG.add(tag(t, { ...dInfo, title: `Caminhão da doca ${nn(no)}`, type: 'Caminhão sendo carregado', follow: true }));
    const im = new THREE.InstancedMesh(caseGeo, cardboardMat(), TCAP); im.frustumCulled = false; im.castShadow = true;
    for (let i = 0; i < TCAP; i++) im.setMatrixAt(i, ZM);
    staticG.add(tag(im, { ...dInfo, title: `Carga do caminhão ${nn(no)}` })); dock.im = im;
    const setSlot = i => { const s = truckSlot(i); im.setMatrixAt(i, composeM(baseX + s.x, s.y, dz + s.z, 1, 1, 1)); im.instanceMatrix.needsUpdate = true; };
    dock.next = 150 + Math.floor(Math.random() * 70) + k * 20; for (let i = 0; i < dock.next; i++) setSlot(i);
    // loading robot inside a fenced cell
    const rb = makeRobotArm(); rb.position.set(XW0 + 2.4, 0, dz + side * 1.3);
    const rkey = 'd' + k;
    const rInfo = { title: `Robô de carga · doca ${nn(no)}`, type: 'Braço robótico', desc: 'Pega cada caixa que para no fim da esteira e coloca no caminhão. A caixa desliza até a posição dela dentro do baú.', status: () => halted(rkey) ? 'Parado' : `${rs.task} · ${dock.loaded} caixas carregadas`, machine: rkey, metrics: () => [['Caixas hoje', dock.loaded], ['Ciclo', '2,9 s'], ['Carga máx.', '50 kg']] };
    staticG.add(tag(rb, rInfo));
    fenceLine(XW0 + 1.25, dz + side * 2.6, XW0 + 3.6, dz + side * 2.6, rInfo); fenceLine(XW0 + 3.6, dz + side * 2.6, XW0 + 3.6, dz + side * .7, rInfo);
    { const gt = makeFenceGate(); gt.position.set(XW0 + 4.15, 0, dz + side * 2.6); staticG.add(tag(gt, { title: 'Portão da célula robótica', type: 'Segurança', desc: 'Portão com intertravamento: se abrir, o robô para na hora.', status: () => 'Fechado e travado' })); }
    const E = new THREE.Vector3(XEND, BELT_Y + CASE.h / 2 + .01, dz);
    const P0 = new THREE.Vector3(XW0 + .55, 1.43, dz);
    const rs = robotRun(rb, () => {
      if (dock.phase !== 'docked' || dock.next >= TCAP || dock.wait > 0 || dock.release) return null;
      const f = arrivedAt(E); if (!f) return null;
      f.reserved = true;
      return { from: f.mesh.position.clone(), to: P0, period: 2.9, task: 'Carregando o caminhão', onPick: () => removeFlow(f), onPlace: () => {
        const i = dock.next++, s = truckSlot(i);
        const m = new THREE.Mesh(caseGeo, cardboardMat()); m.castShadow = true; m.position.copy(P0); staticG.add(m);
        const X = v => baseX + v;
        dock.sliding.push({ m, i, pts: [new THREE.Vector3(X(4.3), 1.43, dz), new THREE.Vector3(X(s.x + .6), 1.43, dz), new THREE.Vector3(X(s.x + .6), s.y, dz + s.z), new THREE.Vector3(X(s.x), s.y, dz + s.z)] });
      } };
    }, { idleYaw: Math.atan2(E.x - rb.position.x, E.z - rb.position.z), key: rkey, waitTask: () => dock.phase !== 'docked' ? 'Esperando o próximo caminhão' : dock.next >= TCAP ? 'Caminhão cheio' : 'Aguardando caixa na esteira' });
    state.anim.push((tt, dt) => {
      for (let j = dock.sliding.length - 1; j >= 0; j--) {
        const s = dock.sliding[j], tgt = s.pts[0];
        const d = s.m.position.distanceTo(tgt), sp = 1.0 * dt;
        if (d <= sp) { s.m.position.copy(tgt); s.pts.shift(); if (!s.pts.length) { setSlot(s.i); s.m.removeFromParent(); dock.sliding.splice(j, 1); dock.loaded++; state.shipped++; } }
        else s.m.position.addScaledVector(tmpV.subVectors(tgt, s.m.position).normalize(), sp);
      }
      if (dock.phase === 'docked') {
        if ((dock.next >= TCAP || dock.release) && !dock.sliding.length && rs.phase === 'idle') {
          dock.wait += dt;
          if (dock.wait > 3) { dock.phase = 'leaving'; dock.wait = 0; dock.release = false; dock.trucks++; logEvent('saida', `Caminhão da doca ${nn(no)} saiu para entrega com ${dock.next} caixas`); }
        }
      } else if (dock.phase === 'leaving') {
        if (axisStep(dock, 'off', 'v', -34, 3.2, .7, dt)) { dock.phase = 'away'; dock.wait = 0; for (let i = 0; i < TCAP; i++) im.setMatrixAt(i, ZM); im.instanceMatrix.needsUpdate = true; dock.next = 0; }
        setDoor(Math.min(1, -dock.off / 8));
      } else if (dock.phase === 'away') {
        dock.wait += dt; if (dock.wait > 10) { dock.phase = 'arriving'; dock.wait = 0; }
      } else if (dock.phase === 'arriving') {
        if (axisStep(dock, 'off', 'v', 0, 3.2, .7, dt)) { dock.phase = 'docked'; dock.wait = 0; logEvent('info', `Caminhão vazio encostou na doca ${nn(no)}`); }
        setDoor(Math.min(1, -dock.off / 8));
      }
      t.position.x = baseX + dock.off; im.position.x = dock.off;
    });
    return dock;
  }

  // ---- receiving docks on the left wall: trucks with 12 pallets on a moving floor ----
  const RROW = 1.3, RCAP = 6;
  function makeRecvDock(i, x, active) {
    const { ZW } = state, no = i + 1;
    const rv = { i, x, active, phase: active ? 'unload' : 'none', cols: [[], []], off: 0, v: 0, wait: 0, loadT: 0, empties: 0, trucks: 0, unloaded: 0 };
    const info = { title: `Doca de recebimento ${nn(no)}`, type: 'Doca de recebimento', desc: active ? 'O caminhão chega com 12 paletes. O piso móvel do baú empurra cada palete até a porta e a empilhadeira 01 tira um por vez e coloca na esteira de entrada.' : 'Doca livre, porta fechada. Recebe o próximo caminhão de fornecedor.',
      status: () => !active ? 'Livre · porta fechada' : ({ unload: `Descarregando · ${rv.cols[0].length + rv.cols[1].length} paletes no caminhão`, load: `Carregando paletes vazios (${rv.empties})`, leaving: 'Caminhão saindo', away: 'Esperando o próximo caminhão', arriving: 'Caminhão chegando com 12 paletes' })[rv.phase],
      metrics: () => active ? [['Paletes no caminhão', rv.cols[0].length + rv.cols[1].length], ['Descarregados hoje', rv.unloaded], ['Caminhões hoje', rv.trucks]] : null,
      view: () => flyTo(new THREE.Vector3(x, 1.2, ZW - 1), new THREE.Vector3(x - 7, 7.5, ZW - 10)) };
    let door;
    section(info, () => {
      const frameM2 = mat('dockFrame', { color: 0x16181d, roughness: .6 });
      for (const dx of [-1.75, 1.75]) staticG.add(mesh(new THREE.BoxGeometry(.25, 4.4, .3), frameM2, x + dx, 2.2, ZW));
      staticG.add(mesh(new THREE.BoxGeometry(3.75, .4, .3), frameM2, x, 4.3, ZW));
      staticG.add(mesh(new THREE.BoxGeometry(3.9, .22, .7), mat('shelterTop', { color: 0xf1f5f9, roughness: .5 }), x, 4.45, ZW + .45));
      for (const dx of [-1.82, 1.82]) staticG.add(mesh(new THREE.BoxGeometry(.14, 4.3, .6), frameM2, x + dx, 2.2, ZW + .45));
      for (const dx of [-1.35, 1.35]) staticG.add(mesh(new THREE.BoxGeometry(.3, .45, .18), mat('bumper', { color: 0x0b0c0f, roughness: .9 }), x + dx, 1.0, ZW + .12));
      const lightM = new THREE.MeshStandardMaterial({ color: active ? 0x22c55e : 0xef4444, emissive: active ? 0x22c55e : 0xef4444, emissiveIntensity: 1.5 });
      staticG.add(mesh(new THREE.BoxGeometry(.22, .22, .12), lightM, x + 1.9, 3.2, ZW - .15, false));
      const doorTex = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#0f172a'; g.fillRect(0, 0, w, h); g.fillStyle = '#facc15'; g.font = '800 30px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`RECEB. ${nn(no)}`, w / 2, h / 2 + 2); });
      const dsign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, .45), glow(new THREE.MeshStandardMaterial({ map: doorTex, emissiveMap: doorTex, emissive: 0xffffff, side: THREE.DoubleSide }), .2, 1)); dsign.rotation.y = Math.PI; dsign.position.set(x, 4.9, ZW - .2); staticG.add(dsign);
      door = mesh(new THREE.BoxGeometry(3.3, 1, .06), new THREE.MeshStandardMaterial({ map: doorPanelTex(), roughness: .5, metalness: .2 }), x, 0, ZW - .12, false); staticG.add(door);
      stripes(x, ZW - 2.2, 3.2, 1.4);
    });
    const setDoor = k => { const h = .9 + (4.3 - .9) * k; door.scale.y = h; door.position.y = 4.35 - h / 2; };
    setDoor(active ? 0 : 1);
    state.recv.push(rv);
    if (!active) return rv;
    // truck backed onto the wall (rear at the door)
    const t = makeTruck(i ? 0x14532d : 0x7c2d12); t.rotation.y = Math.PI / 2; const TZ = ZW + 4.65; t.position.set(x, 0, TZ); staticG.add(tag(t, { ...info, title: `Caminhão do recebimento ${nn(no)}`, type: 'Caminhão de fornecedor', follow: true }));
    const rowZ = r => ZW + 1.05 + r * RROW, colX = c => x + (c ? .6 : -.6);
    rv.spots = [0, 1].map(c => ({ p: new THREE.Vector3(colX(c), 0, rowZ(0)), n: new THREE.Vector3(0, 0, 1), y: 1.25, lane: new THREE.Vector3(colX(c), 0, ZW - 4.2), obj: null, res: false, label: `caminhão ${nn(no)}` }));
    const fill = n => {
      rv.cols = [[], []];
      for (let k = 0; k < n; k++) {
        const c = k % 2, r = Math.floor(k / 2), q = 24 + Math.floor(Math.random() * 30);
        const g = rackPallet(q, null); g.position.set(colX(c), 1.25, rowZ(r)); staticG.add(g); rv.cols[c].push(g);
      }
    };
    fill(active === true ? (i === 0 ? 7 : 12) : 0);
    // the moving floor: every pallet of a column slides to its row
    const target = (c, idx) => rv.phase === 'load' ? rowZ(idx + 1) : rowZ(idx);
    rv.busy = c => rv.cols[c].some((g, idx) => Math.abs(g.position.z - target(c, idx)) > .01);
    // spot.picking = the forklift has a job on this column (set when the job is chosen)
    const sync = () => { for (const c of [0, 1]) { const s = rv.spots[c]; if (s.picking) continue; const busy = rv.busy(c); s.res = busy; s.obj = !busy && rv.phase === 'unload' ? rv.cols[c][0] || null : null; } };
    rv.take = c => { rv.cols[c].shift(); rv.spots[c].picking = false; rv.spots[c].res = true; rv.unloaded++; };
    rv.put = (c, g) => { rv.cols[c].unshift(g); rv.spots[c].obj = null; rv.spots[c].picking = false; rv.spots[c].res = true; rv.empties++; };
    state.anim.push((tt, dt) => {
      if (rv.phase === 'unload' || rv.phase === 'load') {
        for (const c of [0, 1]) rv.cols[c].forEach((g, idx) => { linStep(g.position, 'z', target(c, idx), .9, dt); });
        if (rv.phase === 'unload' && !rv.cols[0].length && !rv.cols[1].length && !rv.spots.some(s => s.picking)) { rv.phase = 'load'; rv.loadT = 0; rv.empties = 0; }
        if (rv.phase === 'load') {
          rv.loadT += dt;
          const full = rv.cols.every(cl => cl.length >= 5);
          if (!rv.spots.some(s => s.picking) && !rv.busy(0) && !rv.busy(1) && (full || rv.empties >= 4 || rv.loadT > 50)) {
            rv.phase = 'leaving'; rv.trucks++;
            for (const cl of rv.cols) for (const g of cl) { t.attach(g); state.dynPick.delete(g); }
            logEvent('info', `Caminhão do recebimento ${nn(no)} saiu${rv.empties ? ` levando ${rv.empties} pilhas de paletes vazios` : ''}`);
          }
        }
        sync();
      } else if (rv.phase === 'leaving') {
        if (axisStep(rv, 'off', 'v', 34, 3.2, .7, dt)) { rv.phase = 'away'; rv.wait = 0; for (const cl of rv.cols) for (const g of cl) g.removeFromParent(); rv.cols = [[], []]; }
        setDoor(Math.min(1, rv.off / 8));
      } else if (rv.phase === 'away') {
        rv.wait += dt;
        if (rv.wait > 12) {
          rv.phase = 'arriving';
          fill(12); for (const cl of rv.cols) for (const g of cl) { g.position.z += rv.off; t.attach(g); }
        }
      } else if (rv.phase === 'arriving') {
        if (axisStep(rv, 'off', 'v', 0, 3.2, .7, dt)) {
          rv.phase = 'unload';
          for (const cl of rv.cols) for (const g of cl) { staticG.attach(g); state.dynPick.add(g); }
          logEvent('entrada', `Caminhão de fornecedor encostou no recebimento ${nn(no)} com 12 paletes`);
        }
        setDoor(Math.min(1, rv.off / 8));
      }
      t.position.z = TZ + rv.off;
    });
    return rv;
  }
  // ---------- pallets on the pallet conveyors: keep distance, wait at merges, stop at the end ----------
  const PSP = 1.35, PSPEED = .45;
  function pflowStart(obj, path, kind) {
    if (obj.parent !== staticG) staticG.attach(obj);
    obj.position.set(path[0].x, STY, path[0].z);
    const f = { mesh: obj, pts: path.map(v => new THREE.Vector3(v.x, STY, v.z)), keys: path.map(v => v.key || null), i: 1, done: false, reserved: false, lockKey: null, kind };
    state.pflows.push(f); return f;
  }
  // put a pallet somewhere along a path (used to start with pallets already moving)
  function pflowAt(obj, path, kind, dist) {
    const f = pflowStart(obj, path, kind);
    let left = dist;
    for (let i = 1; i < f.pts.length; i++) {
      const a = f.pts[i - 1], b = f.pts[i], len = a.distanceTo(b);
      if (left <= len) { obj.position.lerpVectors(a, b, left / Math.max(len, 1e-6)); f.i = i; return f; }
      left -= len;
    }
    obj.position.copy(f.pts[f.pts.length - 1]); f.i = f.pts.length; f.done = true; return f;
  }
  function removeP(f) {
    const i = state.pflows.indexOf(f); if (i >= 0) state.pflows.splice(i, 1);
    for (const k in state.plocks) if (state.plocks[k] === f) delete state.plocks[k];
  }
  function arrivedP(x, z) { return state.pflows.find(f => f.done && !f.reserved && Math.hypot(f.mesh.position.x - x, f.mesh.position.z - z) < .4); }
  function startFreeP(x, z) { return !state.pflows.some(f => Math.hypot(f.mesh.position.x - x, f.mesh.position.z - z) < PSP + .1); }
  function updatePFlows(dt) {
    if (halted('pallets')) return;
    const F = state.pflows, v = PSPEED * dt, L = state.plocks, S = PSP;
    for (const f of F) {
      if (f.done) continue;
      const m = f.mesh, tgt = f.pts[f.i];
      if (!tgt) { f.done = true; continue; }
      if (f.lockKey && f.i > f.lockIdx && Math.hypot(m.position.x - f.lockNode.x, m.position.z - f.lockNode.z) > S + .02) { if (L[f.lockKey] === f) delete L[f.lockKey]; f.lockKey = null; }
      const dx0 = tgt.x - m.position.x, dz0 = tgt.z - m.position.z, d = Math.hypot(dx0, dz0);
      const dx = d > 1e-5 ? dx0 / d : 0, dz = d > 1e-5 ? dz0 / d : 0;
      const key = f.keys[f.i];
      if (key && f.lockKey !== key && d < S + .5) {
        if (L[key] && L[key] !== f) continue;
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

  // ---------- models: RGV (rail-guided vehicle) and empty-pallet stacker ----------
  function makeRGV() {
    const g = new THREE.Group();
    const white = mat('craneWhite', { color: C.white, roughness: .4, metalness: .25 });
    const base = mat('craneBase', { color: 0x3a4048, roughness: .5, metalness: .4 });
    const blue = mat('craneBlue', { color: C.blue, roughness: .4, metalness: .2 });
    g.add(mesh(new THREE.BoxGeometry(1.5, .3, 1.7), base, 0, .2, 0));
    g.add(mesh(new THREE.BoxGeometry(1.46, .12, 1.66), white, 0, .41, 0));
    for (const z of [-.86, .86]) g.add(mesh(new THREE.BoxGeometry(1.5, .1, .04), blue, 0, .32, z, false));
    for (const x of [-.45, .45]) for (const z of [-.6, .6]) { const w = mesh(new THREE.CylinderGeometry(.11, .11, .08, 14), rubber(), x, .11, z); w.rotation.z = Math.PI / 2; g.add(w); }
    // roller deck: rollers turn along x (pallets go in and out sideways)
    const rm = mat('rgvRoll', { color: 0xc9d0d8, metalness: .6, roughness: .3 });
    for (let i = 0; i < 9; i++) { const r = mesh(new THREE.CylinderGeometry(.035, .035, 1.2, 10), rm, -.62 + i * .155, .52, 0, false); r.rotation.x = Math.PI / 2; g.add(r); }
    for (const z of [-.68, .68]) g.add(mesh(new THREE.BoxGeometry(1.46, .1, .05), white, 0, .5, z, false));
    // control box, beacon, scanners and bumpers
    g.add(mesh(new THREE.BoxGeometry(.5, .5, .3), white, 0, .7, -.95));
    g.add(mesh(new THREE.BoxGeometry(.32, .16, .02), mat('rgvScreen', { color: 0x0b1220, emissive: 0x2563eb, emissiveIntensity: .8 }), 0, .82, -1.11, false));
    const beacon = mesh(new THREE.CylinderGeometry(.06, .06, .14, 12), new THREE.MeshStandardMaterial({ color: 0xff8a00, emissive: 0xff7a00, emissiveIntensity: 1.5 }), .18, 1.02, -.95, false); g.add(beacon);
    for (const z of [-1.12, .9]) g.add(mesh(new THREE.BoxGeometry(1.2, .12, .08), mat('bumperY', { color: C.safety, roughness: .6 }), 0, .2, z, false));
    for (const z of [-1.0, .92]) g.add(mesh(new THREE.CylinderGeometry(.05, .05, .07, 12), mat('agvBlack', { color: 0x16181d, roughness: .55, metalness: .3 }), .55, .36, z, false));
    g.userData.parts = { beacon };
    return g;
  }
  function makeStackerModel() {
    const g = new THREE.Group();
    const blue = mat('craneBlue', { color: C.blue, roughness: .4, metalness: .2 });
    const white = mat('craneWhite', { color: C.white, roughness: .4, metalness: .25 });
    for (const x of [-.82, .82]) for (const z of [-.82, .82]) g.add(mesh(new THREE.BoxGeometry(.14, 2.7, .14), blue, x, 1.35, z));
    for (const x of [-.82, .82]) g.add(mesh(new THREE.BoxGeometry(.16, .16, 1.8), blue, x, 2.7, 0));
    for (const z of [-.82, .82]) g.add(mesh(new THREE.BoxGeometry(1.8, .16, .16), blue, 0, 2.7, z));
    g.add(mesh(new THREE.BoxGeometry(.5, .6, .3), white, .5, 2.2, -.95));
    const rm = mat('rgvRoll', { color: 0xc9d0d8, metalness: .6, roughness: .3 });
    for (let i = 0; i < 8; i++) { const r = mesh(new THREE.CylinderGeometry(.035, .035, 1.3, 10), rm, -.55 + i * .157, STY - .04, 0, false); r.rotation.x = Math.PI / 2; g.add(r); }
    for (const z of [-.68, .68]) g.add(mesh(new THREE.BoxGeometry(1.5, .12, .06), white, 0, STY - .08, z));
    const arms = new THREE.Group(); g.add(arms);
    for (const z of [-.6, .6]) arms.add(mesh(new THREE.BoxGeometry(1.0, .1, .08), mat('jackFork', { color: 0x6b7280, metalness: .5, roughness: .4 }), 0, 0, z));
    const lamp = mesh(new THREE.CylinderGeometry(.06, .06, .14, 12), new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.4 }), .8, 2.85, .8, false); g.add(lamp);
    g.userData.parts = { arms, lamp };
    return g;
  }
  function makeLiftTable() {
    const g = new THREE.Group();
    const dark = mat('jackDark', { color: 0x2b3038, roughness: .6 });
    g.add(mesh(new THREE.BoxGeometry(1.3, .06, 1.3), dark, 0, .03, 0));
    const plate = mesh(new THREE.BoxGeometry(1.25, .05, 1.25), mat('liftPlate', { color: C.safety, roughness: .5 }), 0, 0, 0); g.add(plate);
    const legs = [];
    for (const x of [-.5, .5]) for (const s of [-1, 1]) { const l = mesh(new THREE.BoxGeometry(.05, .05, 1.2), dark, x, 0, 0, false); g.add(l); legs.push({ l, s }); }
    g.userData.set = y => { plate.position.y = y - .025; const h = Math.max(.06, y - .06); for (const { l, s } of legs) { l.position.y = .06 + h / 2; l.rotation.x = s * Math.atan2(h, 1.1); l.scale.z = Math.hypot(h, 1.1) / 1.2; } };
    return g;
  }

  // ---------- pallet loop: infeeds -> main line -> RGV -> back stubs; empties -> stacker ----------
  function buildPalletLoop() {
    const { L, ZW, ZT, ZML, XBL, ZRL, XSTK, RX, ZIN, ZOUT } = state;
    state.plocks = {};
    const pTex = state.rollTex.clone(); pTex.needsUpdate = true;
    const pRoll = new THREE.MeshStandardMaterial({ map: pTex, roughness: .3, metalness: .55 });
    frameAnim.push(raw => { if (!halted('pallets')) pTex.offset.x += Math.min(.12, PSPEED * raw * state.speed / (2 * Math.PI * .036)); });
    const IFZ = ZW - 8.6, IFX = state.RECVX.map(x => x + 1.6);
    Object.assign(state, { IFX, IFZ });
    const nIn = () => state.pflows.filter(f => f.kind === 'in').length, nOut = () => state.pflows.filter(f => f.kind === 'empty').length;
    const inInfo = k => ({ title: `Esteira de entrada ${nn(k + 1)}`, type: 'Esteira de paletes (entrada)', desc: 'A empilhadeira do recebimento coloca aqui os paletes que chegaram dos fornecedores. Eles seguem sozinhos até o RGV, que leva cada um para o corredor certo.', status: () => halted('pallets') ? 'Parada' : `${nIn()} paletes cheios andando`, machine: 'pallets' });
    const mainInfo = { title: 'Esteira principal de paletes', type: 'Esteira de paletes', desc: 'Junta os paletes das esteiras de entrada e leva até o RGV atrás dos corredores. Nos cruzamentos um palete espera o outro passar.', status: () => halted('pallets') ? 'Parada' : `${nIn()} paletes cheios andando`, metrics: () => [['Paletes cheios', nIn()], ['Paletes vazios', nOut()], ['Velocidade', '0,45 m/s']], machine: 'pallets' };
    const emptyInfo = { title: 'Volta dos paletes vazios', type: 'Esteira de paletes', desc: 'Leva os paletes vazios que saem dos corredores até o empilhador, que monta pilhas de 8 para voltar ao fornecedor.', status: () => halted('pallets') ? 'Parada' : `${nOut()} paletes vazios voltando`, metrics: () => [['Paletes vazios', nOut()], ['Velocidade', '0,45 m/s']], machine: 'pallets' };
    const corner = (x, z, info) => {
      bBox(mat('convBed', { color: 0x30353d, roughness: .8 }), x, STY - .08, z, 1.3, .08, 1.3, 0, info);
      bCyl(mat('turnPlate', { color: 0x9aa3ae, metalness: .5, roughness: .35 }), x, STY - .03, z, .6, .04, info, { shadow: false });
      for (const dx of [-.55, .55]) for (const dz of [-.55, .55]) bBox(mat('convFrame', { color: C.steel, roughness: .45, metalness: .35 }), x + dx, (STY - .1) / 2, z + dz, .06, STY - .1, .06, 0, info);
    };
    IFX.forEach((x, k) => conveyor(x, IFZ + .75, x, ZML + .66, { info: inInfo(k), wide: true, rollMat: pRoll }));
    conveyor(IFX[0] - .66, ZML, XBL - .66, ZML, { info: mainInfo, wide: true, rollMat: pRoll });
    corner(XBL, ZML, mainInfo);
    conveyor(XBL, ZML - .66, XBL, ZIN + .66, { info: mainInfo, wide: true, rollMat: pRoll });
    corner(XBL, ZIN, mainInfo);
    conveyor(XBL - .66, ZIN, RX + .78, ZIN, { info: mainInfo, wide: true, rollMat: pRoll });
    conveyor(RX + .78, ZOUT, XBL - .66, ZOUT, { info: emptyInfo, wide: true, rollMat: pRoll });
    corner(XBL, ZOUT, emptyInfo);
    conveyor(XBL, ZOUT - .66, XBL, ZRL + .66, { info: emptyInfo, wide: true, rollMat: pRoll });
    corner(XBL, ZRL, emptyInfo);
    conveyor(XBL - .66, ZRL, XSTK + .8, ZRL, { info: emptyInfo, wide: true, rollMat: pRoll });
    state.inPath = k => [{ x: IFX[k], z: IFZ }, { x: IFX[k], z: ZML, key: k ? 'i' + k : null }, ...IFX.slice(k + 1).map((x, j) => ({ x, z: ZML, key: 'i' + (k + 1 + j) })), { x: XBL, z: ZML }, { x: XBL, z: ZIN }, { x: RX + 1.3, z: ZIN }];
    state.emptyPath = [{ x: RX + 1.3, z: ZOUT }, { x: XBL, z: ZOUT }, { x: XBL, z: ZRL }, { x: XSTK, z: ZRL }];
    // pallets already moving when the page opens
    const inLen = (() => { const p = state.inPath(0); let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); return s; })();
    for (const d of [14, 31, 52, 70, 96, inLen - 12]) { pflowAt(rackPallet(24 + Math.floor(Math.random() * 30)), state.inPath(0), 'in', d); state.inTransit++; }
    for (const d of [6, 30, 63]) pflowAt(rackPallet(0), state.emptyPath, 'empty', d);
    // conveyor floor labels and lines
    state.label('ESTEIRA DE PALETES', (IFX[3] + XBL) / 2, ZML + 1.6, 16, .9, '#cbd5e1', 0, 120);

    // ---- RGV on its rail behind the racks ----
    const zs = state.stubs.map(s => s.z), z0 = Math.min(...zs, ZOUT) - 2.2, z1 = Math.max(...zs, ZIN) + 2.2;
    const railM = mat('craneRail', { color: 0x3a4048, roughness: .5, metalness: .4 });
    const rgvInfo = { title: 'RGV · carro sobre trilho', type: 'Veículo guiado sobre trilho', desc: 'Anda no trilho atrás dos corredores. Leva cada palete cheio que chega da esteira até o fundo do corredor certo e traz os paletes vazios para a esteira de volta.', machine: 'rgv', follow: true };
    for (const dx of [-.45, .45]) bBox(railM, RX + dx, .04, (z0 + z1) / 2, .1, .08, z1 - z0, 0, rgvInfo);
    for (let z = z0; z <= z1; z += 1.2) bBox(railM, RX, .015, z, 1.2, .03, .14, 0, rgvInfo, { shadow: false });
    for (const z of [z0, z1]) bBox(yellow(), RX, .25, z, 1.3, .5, .2, 0, rgvInfo);
    state.paint(RX - 1.05, z0, RX - 1.05, z1, state.lineMat, .08); state.paint(RX + 1.05, z0, RX + 1.05, z1, state.lineMat, .08);
    const rgvM = makeRGV(); rgvM.position.set(RX, 0, ZIN); staticG.add(rgvM);
    const rg = { z: ZIN, vz: 0, q: [], load: null, task: 'Iniciando', trips: 0 };
    state.rgv = rg;
    tag(rgvM, { ...rgvInfo, status: () => halted('rgv') ? 'Parado' : rg.task, metrics: () => [['Posição', `${fmt1(rg.z)} m`], ['Velocidade', `${fmt1(Math.abs(rg.vz))} m/s`], ['Viagens', rg.trips], ['Carregando', rg.load ? (rg.load.userData.qty ? 'Palete cheio' : 'Palete vazio') : 'Nada']] });
    const planRGV = () => {
      const outs = state.stubs.filter(s => s.state === 'outReady').sort((p, q) => Math.abs(p.z - rg.z) - Math.abs(q.z - rg.z));
      // alterna: depois de um vazio, se tem palete cheio esperando e corredor livre, leva o cheio primeiro
      const fullWaiting = arrivedP(RX + 1.3, ZIN) && state.stubs.some(s => s.state === 'free' && aisleFree(s.a) > 0);
      if (outs.length && !(rg.lastEmpty && fullWaiting)) {
        rg.lastEmpty = true;
        const sb = outs[0]; sb.state = 'taking';
        rg.q.push(
          { z: sb.z, task: `Indo buscar o palete vazio do corredor ${nn(sb.a.no)}` },
          { fn: () => { rg.load = sb.load; sb.load = null; } },
          { slide: RX, task: 'Puxando o palete vazio' },
          { fn: () => { sb.state = 'free'; } },
          { z: ZOUT, task: 'Levando o palete vazio para a esteira de volta' },
          { until: () => startFreeP(RX + 1.3, ZOUT), task: 'Esperando a esteira de volta liberar' },
          { slide: RX + 1.3, task: 'Empurrando o palete para a esteira' },
          { fn: () => { pflowStart(rg.load, state.emptyPath, 'empty'); rg.load = null; rg.trips++; } },
        );
        return;
      }
      const f = arrivedP(RX + 1.3, ZIN);
      if (f) {
        const cands = state.stubs.filter(s => s.state === 'free' && aisleFree(s.a) > 0);
        if (cands.length) {
          const sb = cands[Math.floor(Math.random() * cands.length)]; sb.state = 'reserved'; f.reserved = true; rg.lastEmpty = false;
          rg.q.push(
            { z: ZIN, task: 'Indo pegar o palete que chegou' },
            { fn: () => { removeP(f); rg.load = f.mesh; } },
            { slide: RX, task: 'Puxando o palete cheio' },
            { z: sb.z, task: `Levando o palete para o corredor ${nn(sb.a.no)}` },
            { fn: () => { sb.receiveIn(rg.load); rg.load = null; rg.trips++; } },
            { wait: .8, task: 'Entregando no fundo do corredor' },
          );
          return;
        }
      }
      rg.q.push({ wait: .5, task: 'Aguardando palete' });
    };
    state.anim.push((t, dt) => {
      if (halted('rgv')) { rg.vz = 0; return; }
      if (!rg.q.length) planRGV();
      const s = rg.q[0]; if (!s) return;
      if (s.task) rg.task = s.task;
      let done = false;
      if (s.z !== undefined) done = axisStep(rg, 'z', 'vz', s.z, 3.2, 1.3, dt);
      else if (s.slide !== undefined) done = linStep(rg.load.position, 'x', s.slide, .65, dt);
      else if (s.until) done = s.until();
      else if (s.wait !== undefined) { s.t = (s.t || 0) + dt; done = s.t >= s.wait; }
      else if (s.fn) { s.fn(); done = true; }
      rgvM.position.z = rg.z; if (rg.load) rg.load.position.z = rg.z;
      rgvM.userData.parts.beacon.material.emissiveIntensity = Math.abs(rg.vz) > .05 && (t * 4 % 1) < .5 ? 2.2 : .5;
      if (done) rg.q.shift();
    });

    // ---- empty-pallet stacker at the end of the return line, lift table for the pallet jack ----
    const skM = makeStackerModel(); skM.position.set(XSTK, 0, ZRL); staticG.add(skM);
    const lift = makeLiftTable(); lift.position.set(XSTK, 0, ZRL - 2.6); staticG.add(lift);
    conveyor(XSTK, ZRL - .75, XSTK, ZRL - 1.95, { info: emptyInfo, wide: true, arrows: false, rollMat: pRoll });
    const sk = { n: 0, phase: 'wait', y: STY + .14, stack: null, ly: STY, lphase: 'top', z: ZRL, made: 0 };
    const pk = { p: new THREE.Vector3(XSTK, 0, ZRL - 2.6), n: new THREE.Vector3(0, 0, 1), y: .1, lane: new THREE.Vector3(XSTK, 0, ZRL - 6.5), obj: null, res: false, label: 'mesa do empilhador' };
    state.stackPick = pk; state.stackN = () => sk.n;
    const skInfo = { title: 'Empilhador de paletes vazios', type: 'Empilhador automático', desc: 'Cada palete vazio que chega entra por baixo da pilha. Com 8 paletes, a pilha desce na mesa elevatória para a paleteira levar ao recebimento.', status: () => halted('stacker') ? 'Parado' : sk.phase === 'push' ? 'Soltando a pilha na mesa' : `Pilha com ${sk.n} de 8 paletes`, metrics: () => [['Pilha atual', `${sk.n}/8`], ['Pilhas hoje', sk.made]], machine: 'stacker' };
    tag(skM, skInfo); tag(lift, { title: 'Mesa elevatória', type: 'Mesa pantográfica', desc: 'Desce a pilha de paletes vazios até o chão para a paleteira pegar.', status: () => pk.obj ? 'Pilha esperando a paleteira' : 'Livre' });
    state.paint(XSTK - 1.1, ZRL - 3.4, XSTK + 1.1, ZRL - 3.4, state.lineMat, .08);
    const stackInfo = { title: 'Pilha de paletes vazios', type: 'Paletes vazios', desc: '8 paletes de madeira vazios, prontos para voltar ao fornecedor no caminhão do recebimento.' };
    const newStack = n => { const g = new THREE.Group(); g.userData.info = stackInfo; state.dynPick.add(g); for (let i = 0; i < n; i++) { const p = new THREE.Mesh(state.palGeo, state.palMat); p.position.y = .06 + i * .12; p.castShadow = true; g.add(p); } g.userData.n = n; return g; };
    sk.stack = newStack(3); sk.n = 3; sk.stack.position.set(XSTK, sk.y, ZRL); staticG.add(sk.stack);
    // one finished stack already waiting on the lift table
    { const s0 = newStack(8); s0.position.set(XSTK, .1, ZRL - 2.6); staticG.add(s0); pk.obj = s0; sk.ly = .1; sk.lphase = 'occupied'; }
    lift.userData.set(sk.ly);
    state.anim.push((t, dt) => {
      if (halted('stacker')) return;
      const S = sk;
      if (S.phase === 'wait') {
        if (S.n < 8) { const f = arrivedP(XSTK, ZRL); if (f) { f.reserved = true; S.f = f; S.phase = 'lower'; } }
        else if (S.lphase === 'top') S.phase = 'settle';
      } else if (S.phase === 'lower') {
        if (linStep(S, 'y', STY + .12, .3, dt)) {
          removeP(S.f); dropPallet(S.f.mesh);
          for (const ch of S.stack.children) ch.position.y += .12;
          const p = new THREE.Mesh(state.palGeo, state.palMat); p.position.y = .06; p.castShadow = true; S.stack.add(p);
          S.y = STY; S.n++; S.f = null; S.phase = 'raise';
        }
      } else if (S.phase === 'raise') {
        if (linStep(S, 'y', STY + .14, .3, dt)) S.phase = 'wait';
      } else if (S.phase === 'settle') {
        if (linStep(S, 'y', STY, .3, dt)) S.phase = 'push';
      } else if (S.phase === 'push') {
        if (linStep(S, 'z', ZRL - 2.6, .45, dt)) {
          S.made++; S.phase = 'drop'; S.lphase = 'down';
        }
      } else if (S.phase === 'drop') {
        if (linStep(S, 'ly', .1, .25, dt)) {
          pk.obj = S.stack; S.stack.position.y = .1;
          S.stack = newStack(0); S.n = 0; S.y = STY + .14; S.z = ZRL; staticG.add(S.stack);
          S.lphase = 'occupied'; S.phase = 'wait';
          logEvent('vazios', 'Empilhador fechou uma pilha de 8 paletes vazios');
        } else S.stack.position.y = S.ly;
        lift.userData.set(S.ly);
      }
      if (S.lphase === 'occupied' && !pk.obj && !pk.res) S.lphase = 'up';
      if (S.lphase === 'up') { if (linStep(S, 'ly', STY, .25, dt)) S.lphase = 'top'; lift.userData.set(S.ly); }
      if (S.phase !== 'drop') S.stack.position.set(XSTK, S.y, S.z);
      skM.userData.parts.arms.position.y = (S.phase === 'drop' ? STY : S.y) + .2;
    });
  }

  // ---------- pallet movers: forklifts, pallet jacks and AGVs ----------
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
  // spot = { p, n (direction the vehicle faces when it reaches the pallet), y (height), lane (where it turns), obj, res, label }
  function moverSys(mesh, { choose, speed = 1.5, onTask, name }) {
    const P = mesh.userData.parts; P.lift.position.y = P.liftDown; P.load.clear();
    const key = 'veh:' + name;
    const v = { mesh, P, q: [], task: 'Começando o turno', trips: 0, speed, moving: false, load: null, name, key, dist: 0 };
    const setT = t => { if (v.task !== t) { v.task = t; onTask && onTask(t); } };
    const yawN = s => Math.atan2(s.n.x, s.n.z);
    const pose = s => new THREE.Vector3(s.p.x - s.n.x * P.reach, 0, s.p.z - s.n.z * P.reach);
    const V = p => new THREE.Vector3(p.x, 0, p.z);
    v.plan = () => {
      const j = choose(v);
      if (!j) { v.q.push({ wait: 1.2, task: v.idleTask || 'Aguardando o próximo palete' }); return; }
      if (j.park) { v.q.push({ go: j.park.map(V), task: j.task }, ...(j.face !== undefined ? [{ face: j.face }] : [])); return; }
      const { from, to } = j; from.res = to.res = true;
      const fy = from.y || 0, ty = to.y || 0, L1 = V(from.lane), L2 = V(to.lane);
      v.q.push(
        { go: [...(j.via1 || []).map(V), L1], task: j.task1 || `Indo buscar o palete em ${from.label}` },
        { face: yawN(from) }, { lift: fy + P.liftDown }, { go: [pose(from)], task: 'Encaixando os garfos no palete' },
        { fn: () => { P.load.attach(from.obj); v.load = from.obj; from.obj = null; from.res = false; j.onPick && j.onPick(); } },
        { lift: fy + P.liftUp, task: 'Levantando o palete' },
        { go: [L1], rev: true, task: 'Dando ré com o palete' },
        ...(fy > .3 ? [{ lift: P.liftUp, task: 'Baixando o palete para andar' }] : []),
        { go: [...(j.via2 || []).map(V), L2], task: j.task2 || `Levando o palete para ${to.label}` },
        { face: yawN(to) },
        ...(ty > .3 ? [{ lift: ty + P.liftUp, task: 'Subindo o palete' }] : []),
        { go: [pose(to)], task: `Posicionando em ${to.label}` },
        { lift: ty + P.liftDown, task: 'Baixando o palete' },
        { fn: () => { staticG.attach(v.load); to.obj = v.load; v.load = null; to.res = false; v.trips++; j.onDrop && j.onDrop(); } },
        { go: [L2], rev: true, task: 'Dando ré' },
        ...(ty > .3 ? [{ lift: P.liftDown }] : []),
        { wait: .4 + Math.random() * .6, task: 'Conferindo a posição' },
      );
    };
    state.movers.push(v);
    state.anim.push((T, dt) => {
      const m = v.mesh;
      if (halted(key)) { v.moving = false; if (P.beacon) P.beacon.material.emissiveIntensity = .3; return; }
      if (!v.q.length) v.plan();
      const s = v.q[0]; if (!s) return;
      if (s.task) setT(s.task);
      let done = false; v.moving = false;
      if (s.go) {
        const tg = s.go[0];
        if (!tg) done = true;
        else {
          const dx = tg.x - m.position.x, dz = tg.z - m.position.z, d = Math.hypot(dx, dz);
          if (d < 1e-3) s.go.shift();
          else {
            const yaw = s.rev ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz), diff = angD(m.rotation.y, yaw);
            if (Math.abs(diff) > .03 && d > .08) { const st = 1.6 * dt; m.rotation.y += Math.abs(diff) <= st ? diff : Math.sign(diff) * st; }
            else {
              const last = s.go.length === 1, sp = (s.rev ? .8 : v.speed) * (last ? Math.min(1, .25 + d / 1.2) : 1) * dt;
              if (d <= sp) { m.position.x = tg.x; m.position.z = tg.z; s.go.shift(); } else { m.position.x += dx / d * sp; m.position.z += dz / d * sp; }
              v.moving = true; v.dist += Math.min(d, sp); v.rev = !!s.rev;
            }
            setSensorDir(m, !!s.rev);
          }
          if (!s.go.length) done = true;
        }
      } else if (s.face !== undefined) {
        const diff = angD(m.rotation.y, s.face), st = 1.6 * dt;
        if (Math.abs(diff) <= st) { m.rotation.y = s.face; done = true; } else m.rotation.y += Math.sign(diff) * st;
      } else if (s.lift !== undefined) done = linStep(P.lift.position, 'y', s.lift, .4, dt);
      else if (s.wait !== undefined) { s.t = (s.t || 0) + dt; done = s.t >= s.wait; }
      else if (s.fn) { s.fn(); done = true; }
      if (P.beacon) P.beacon.material.emissiveIntensity = v.moving && (T * 4 % 1) < .5 ? 2.2 : .5;
      if (done) v.q.shift();
    });
    // wheels turn with the distance driven, the driver steers
    frameAnim.push(() => {
      if (P.wheels) for (const w of P.wheels) w.rotation.x = (v.rev ? -1 : 1) * v.dist / w.userData.r;
      if (P.steer) P.steer.rotation.z = v.moving ? Math.sin(v.dist * .8) * .5 : 0;
    });
    return v;
  }
  // an area = one vehicle lane with a row of pallet spots on each side
  function laneArea({ x0, x1, lane, axis = 'x', pitch = 1.8, off = 2.9, stands = false, fill = .5, code, vehicle, info, speed, seed = 1, title, name }) {
    const spots = [], r = rng(seed * 101 + 7);
    const spotM = state.spotM || (state.spotM = new THREE.MeshBasicMaterial({ color: 0xeab308, transparent: true, opacity: .75 }));
    const laneAt = p => axis === 'x' ? new THREE.Vector3(p.x, 0, lane) : new THREE.Vector3(lane, 0, p.z);
    let n = 0;
    for (const sg of [-1, 1]) for (let u = x0; u <= x1 + .01; u += pitch) {
      const p = axis === 'x' ? new THREE.Vector3(u, 0, lane + sg * off) : new THREE.Vector3(lane + sg * off, 0, u);
      const nrm = axis === 'x' ? new THREE.Vector3(0, 0, sg) : new THREE.Vector3(sg, 0, 0);
      const s = { p, n: nrm, obj: null, res: false, label: `${code}-${String(++n).padStart(2, '0')}`, y: stands ? .42 : 0, lane: laneAt(p) };
      spots.push(s);
      const w = axis === 'x' ? 1.3 : 1.5, d = axis === 'x' ? 1.5 : 1.3;
      for (const [cx, cz, sx, sz] of [[0, -d / 2, w, .05], [0, d / 2, w, .05], [-w / 2, 0, .05, d], [w / 2, 0, .05, d]]) bBox(spotM, p.x + cx, .013, p.z + cz, sx, .004, sz, 0, null, { shadow: false });
      if (stands) { const st = makeStand(); st.position.copy(p); st.rotation.y = Math.atan2(nrm.x, nrm.z); staticG.add(tag(st, { title: 'Base de palete', type: 'Estação do AGV', desc: 'O AGV compacto entra por baixo, levanta o palete e leva para outra base.' })); }
      if (r() < fill) { const l = floorLoad(1 + Math.floor(r() * 3)); l.position.set(p.x, s.y, p.z); l.rotation.y = Math.atan2(nrm.x, nrm.z); l.userData.info = { title: 'Palete', type: title, desc: `Palete na posição ${s.label}.` }; state.dynPick.add(l); staticG.add(l); s.obj = l; }
    }
    const lm = state.wLine;
    if (axis === 'x') { for (let u = x0 - .6; u < x1 + .6; u += 1.2) bBox(lm, u + .3, .012, lane, .6, .004, .08, 0, null, { shadow: false }); state.rect(x0 - 1.1, lane - off - .95, x1 + 1.1, lane + off + .95, state.lineMat, .1); }
    else { for (let u = x0 - .6; u < x1 + .6; u += 1.2) bBox(lm, lane, .012, u + .3, .08, .004, .6, 0, null, { shadow: false }); state.rect(lane - off - .95, x0 - 1.1, lane + off + .95, x1 + 1.1, state.lineMat, .1); }
    vehicle.position.copy(spots[0].lane); vehicle.rotation.y = axis === 'x' ? Math.PI / 2 : 0;
    if (!vehicle.parent) staticG.add(vehicle);
    const v = moverSys(vehicle, { speed, name, choose: () => {
      const full = spots.filter(s => s.obj && !s.res), empty = spots.filter(s => !s.obj && !s.res);
      if (!full.length || !empty.length) return null;
      const from = full[Math.floor(Math.random() * full.length)];
      const opp = empty.filter(s => s.n.dot(from.n) < 0), pool = opp.length ? opp : empty;
      const to = pool[Math.floor(Math.random() * pool.length)];
      return { from, to, onDrop: () => { to.obj.userData.info = { title: 'Palete', type: title, desc: `Palete na posição ${to.label}.` }; } };
    } });
    if (info) tag(vehicle, { ...info, status: () => halted(v.key) ? 'Parado' : v.task, metrics: () => [['Viagens', v.trips], ['Distância', `${Math.round(v.dist)} m`], ['Bateria', `${Math.max(35, 96 - Math.round(v.dist / 40))}%`]], follow: true, machine: v.key });
    return { spots, v };
  }
  // ---------- vehicles: receiving, empties, staging, production and palletizing ----------
  function buildYard() {
    const { zR, ZW, ZT, XW1, XSTK, ZRL, STAGEX = -22.6 } = state;
    const fkInfo = n => ({ title: `Empilhadeira ${n}`, type: 'Empilhadeira elétrica com sensores', desc: 'Empilhadeira elétrica com giroflex, luz azul de aviso no chão à frente, faixas vermelhas laterais e sensor de presença. Anda a no máximo 10 km/h.' });
    const pjInfo = n => ({ title: `Paleteira elétrica ${n}`, type: 'Paleteira elétrica com operador', desc: 'Paleteira de plataforma com operador em pé, sensor de obstáculo, luz azul no chão e giroflex.' });
    const V3 = (x, z) => new THREE.Vector3(x, 0, z);

    // ---- receiving: forklift 01 unloads the trucks onto the infeeds and loads empty stacks back ----
    const LZ = ZW - 4.2, IFX = state.IFX, IFZ = state.IFZ;
    for (let u = -16.5; u < 17; u += 1.2) bBox(state.wLine, u + .3, .012, LZ, .6, .004, .08, 0, null, { shadow: false });
    state.rect(-17.6, LZ - 2.1, 17.6, ZW - .9, state.lineMat, .1);
    const inSpots = IFX.map((x, k) => ({ p: V3(x, IFZ), n: new THREE.Vector3(0, 0, -1), y: STY, lane: V3(x, LZ), obj: null, res: false, label: `esteira de entrada ${nn(k + 1)}`, k }));
    // empty stacks wait here: the pallet jack drops them from the south, the forklift picks them from the north
    const EZ = ZW - 9.2, RZ = ZW - 11.7;
    const cells = [7, 9.4, 11.8, 14.2].map((x, i) => ({ p: V3(x, EZ), obj: null, res: false, label: `vazios ${nn(i + 1)}` }));
    const twin = (c, n, lane) => ({ p: c.p, n, y: 0, lane, label: c.label, get obj() { return c.obj; }, set obj(v) { c.obj = v; }, get res() { return c.res; }, set res(v) { c.res = v; } });
    const ePJ = cells.map(c => twin(c, new THREE.Vector3(0, 0, 1), V3(c.p.x, RZ)));
    const eFK = cells.map(c => twin(c, new THREE.Vector3(0, 0, -1), V3(c.p.x, LZ)));
    const spotM = state.spotM || (state.spotM = new THREE.MeshBasicMaterial({ color: 0xeab308, transparent: true, opacity: .75 }));
    for (const c of cells) for (const [cx, cz, sx, sz] of [[0, -.75, 1.3, .05], [0, .75, 1.3, .05], [-.65, 0, .05, 1.5], [.65, 0, .05, 1.5]]) bBox(spotM, c.p.x + cx, .013, c.p.z + cz, sx, .004, sz, 0, null, { shadow: false });
    state.label('VAZIOS', 10.6, EZ - 1.6, 4, .7, '#ffffff', 0, 120);
    const stackInfo = { title: 'Pilha de paletes vazios', type: 'Paletes vazios', desc: '8 paletes de madeira vazios esperando o caminhão do fornecedor.' };
    for (const c of cells.slice(0, 2)) { const g = new THREE.Group(); for (let i = 0; i < 8; i++) { const p = new THREE.Mesh(state.palGeo, state.palMat); p.position.y = .06 + i * .12; p.castShadow = true; g.add(p); } g.position.copy(c.p); g.userData.info = stackInfo; state.dynPick.add(g); staticG.add(g); c.obj = g; }
    const fk1 = makeForklift(C.safety, 'Rafa'); fk1.position.copy(V3(0, LZ)); fk1.rotation.y = -Math.PI / 2; staticG.add(fk1);
    const v1 = moverSys(fk1, { speed: 1.7, name: 'Empilhadeira 01', choose: v => {
      v.idleTask = 'Aguardando: estoque abastecido';
      if (stockNeed()) {
        const free = inSpots.filter(s => !s.res && startFreeP(s.p.x, s.p.z));
        if (free.length) for (const rv of state.recv) {
          if (rv.phase !== 'unload') continue;
          const cs = [0, 1].sort((a, b) => rv.cols[b].length - rv.cols[a].length);
          for (const c of cs) {
            const sp = rv.spots[c]; if (!sp.obj || sp.res || sp.picking) continue;
            const to = free.sort((p, q) => Math.abs(p.p.x - sp.p.x) - Math.abs(q.p.x - sp.p.x))[0];
            sp.picking = true;
            return { from: sp, to, task1: `Indo descarregar o caminhão do recebimento ${nn(rv.i + 1)}`, task2: `Levando o palete para a ${to.label}`,
              onPick: () => { rv.take(c); state.inTransit++; },
              onDrop: () => { const g = to.obj; to.obj = null; pflowStart(g, state.inPath(to.k), 'in'); logEvent('entrada', `Empilhadeira 01 descarregou um palete com ${g.userData.qty} caixas na ${to.label}`); } };
          }
        }
      }
      const st = eFK.find(s => s.obj && !s.res);
      if (st) for (const rv of state.recv) {
        if (rv.phase !== 'load') continue;
        for (const c of [0, 1]) {
          const sp = rv.spots[c]; if (sp.res || sp.picking || rv.cols[c].length >= 5) continue;
          sp.picking = true;
          return { from: st, to: sp, task1: 'Indo buscar a pilha de paletes vazios', task2: `Carregando os vazios no caminhão ${nn(rv.i + 1)}`, onDrop: () => rv.put(c, sp.obj) };
        }
      }
      return null;
    } });
    tag(fk1, { ...fkInfo('01'), title: 'Empilhadeira 01 · recebimento', status: () => halted(v1.key) ? 'Parada' : v1.task, metrics: () => [['Viagens', v1.trips], ['Distância', `${Math.round(v1.dist)} m`], ['Bateria', `${Math.max(35, 94 - Math.round(v1.dist / 40))}%`]], follow: true, machine: v1.key });

    // ---- pallet jack 01: takes empty stacks from the stacker to the receiving area along the perimeter route ----
    const RS = ZT + 5, RXR = XW1 - 8.4;
    const route = [V3(XSTK, RS), V3(RXR, RS), V3(RXR, RZ)];
    state.polyLine([[XSTK, ZRL - 6.5], [XSTK, RS], [RXR, RS], [RXR, RZ], [14.2, RZ]], state.wLine, .07, .6);
    const pj1 = makePalletJack('Nina'); pj1.position.copy(state.stackPick.lane); pj1.rotation.y = 0; staticG.add(pj1);
    // carregador encostado na parede: enquanto a pilha de vazios não fecha, a paleteira recarrega
    const CHG = V3(XSTK, ZT + 2.7);
    const chg = makeCharger(); chg.position.set(XSTK, 0, ZT + .45); staticG.add(chg);
    const v2 = moverSys(pj1, { speed: 1.9, name: 'Paleteira 01', choose: v => {
      const pk = state.stackPick, atChg = v.mesh.position.distanceTo(CHG) < .3;
      v.charging = false;
      if (!pk.obj || pk.res) {
        if (!atChg) { const north = v.mesh.position.z > 40; return { park: [...(north ? [V3(v.mesh.position.x, RZ), ...route.slice().reverse()] : [V3(XSTK, Math.min(v.mesh.position.z, RS))]), CHG], face: Math.PI, task: 'Indo para o carregador enquanto a pilha fecha' }; }
        v.charging = true; v.idleTask = `Carregando a bateria (${Math.round(v.bat)}%) · pilha com ${state.stackN ? state.stackN() : 0} de 8`; return null;
      }
      const to = ePJ.find(s => !s.obj && !s.res); if (!to) { v.idleTask = 'Área de vazios cheia: esperando a empilhadeira'; return null; }
      const north = v.mesh.position.z > 40;
      return { from: pk, to, via1: north ? [V3(v.mesh.position.x, RZ), ...route.slice().reverse()] : [V3(XSTK, Math.min(v.mesh.position.z, pk.lane.z))], via2: route, task1: 'Indo buscar a pilha de paletes vazios', task2: 'Levando a pilha para o recebimento', onDrop: () => logEvent('vazios', 'Paleteira 01 deixou uma pilha de paletes vazios no recebimento') };
    } });
    v2.bat = 88; let lastD = 0;
    state.anim.push((T, dt) => { const d = v2.dist - lastD; lastD = v2.dist; v2.bat = Math.max(25, v2.bat - d / 45); if (v2.charging && !halted(v2.key)) v2.bat = Math.min(100, v2.bat + dt * .35); });
    tag(chg, { title: 'Carregador da paleteira 01', type: 'Carregador de bateria', desc: 'Ponto de recarga ao lado do empilhador. A paleteira encosta aqui enquanto espera a próxima pilha de paletes vazios.', status: () => v2.charging ? `Carregando: ${Math.round(v2.bat)}%` : 'Livre', metrics: () => [['Tensão', '24 V'], ['Bateria da paleteira', `${Math.round(v2.bat)}%`]] });
    tag(pj1, { ...pjInfo('01'), title: 'Paleteira elétrica 01 · vazios', status: () => halted(v2.key) ? 'Parada' : v2.task, metrics: () => [['Viagens', v2.trips], ['Distância', `${Math.round(v2.dist)} m`], ['Bateria', `${Math.round(v2.bat)}%${v2.charging ? ' ⚡' : ''}`]], follow: true, machine: v2.key });

    // ---- staging next to the shipping docks: forklift 03 ----
    laneArea({ x0: 52, x1: 94, lane: STAGEX, axis: 'z', pitch: 2.2, code: 'EXP', vehicle: makeForklift(C.safety, 'Léo'), info: { ...fkInfo('03'), title: 'Empilhadeira 03 · pulmão da expedição' }, speed: 1.6, seed: 2, title: 'Pulmão da expedição', fill: .5, name: 'Empilhadeira 03' });
    state.label('PULMÃO EXPEDIÇÃO', STAGEX, 47, 7, .7, '#ffffff', Math.PI / 2, 110);
    // ---- production strip next to the production gate ----
    const PL = XW1 - 13.6;
    laneArea({ x0: 55, x1: 69, lane: PL, axis: 'z', stands: true, code: 'AGV', vehicle: makeAgvTurntable(), info: { title: 'AGV compacto 01', type: 'AGV de piso baixo', desc: 'Robô baixo que entra embaixo da base, levanta o palete e gira no lugar. A área vermelha no chão é o campo de segurança: se alguém entrar, ele para.' }, speed: 1.1, seed: 5, title: 'Produção', fill: .45, name: 'AGV compacto 01' });
    laneArea({ x0: 72, x1: 88, lane: PL, axis: 'z', pitch: 2.0, code: 'PRD', vehicle: makePalletJack('Caio'), info: { ...pjInfo('02'), title: 'Paleteira elétrica 02 · produção' }, speed: 1.3, seed: 4, title: 'Produção', fill: .5, name: 'Paleteira 02' });
    laneArea({ x0: 12, x1: 28, lane: PL, axis: 'z', code: 'BUF', vehicle: makeAgvSlim(1), info: { title: 'AGV de garfo 01', type: 'AGV autônomo de garfo', desc: 'Empilhadeira robô sem operador. O campo vermelho à frente é o scanner de segurança: qualquer obstáculo e ele freia.' }, speed: 1.2, seed: 6, title: 'Pulmão da produção', fill: .5, name: 'AGV de garfo 01' });
    laneArea({ x0: -11, x1: 7, lane: PL, axis: 'z', code: 'PUL', vehicle: makeAgvSlim(2), info: { title: 'AGV de garfo 02', type: 'AGV autônomo de garfo', desc: 'Organiza sozinho os paletes do pulmão lateral, com scanner de segurança à frente.' }, speed: 1.2, seed: 7, title: 'Pulmão lateral', fill: .45, name: 'AGV de garfo 02' });
    { const p = makePPE(); p.position.set(24, 0, ZW - .45); p.rotation.y = Math.PI; staticG.add(tag(p, { title: 'Estação de EPI', type: 'Segurança', desc: 'Capacetes, coletes refletivos, luvas e óculos. Ninguém entra na área sem EPI.' })); }
    { const f = makeFirstAid(); f.position.set(27, 0, ZW - .15); f.rotation.y = Math.PI; staticG.add(tag(f, { title: 'Primeiros socorros', type: 'Segurança', desc: 'Kit de primeiros socorros e lava-olhos de emergência.' })); }

    // ---- palletizing cell + Téo (forklift agent), in the strip between the racks and the pallet line ----
    const OX = 44, LANE1 = zR + 6.3, N1 = LANE1 - 2.9, S1 = LANE1 + 2.9;
    const Sx = [], Rx = [];
    for (let x = 5.5; x <= 21.6; x += 2.0) Sx.push(x + OX);
    for (let x = 14.6; x <= 21.9; x += 1.8) Rx.push(x + OX);
    const mk = (x, zz, sg, label) => { const s = { p: V3(x, zz), n: new THREE.Vector3(0, 0, sg), obj: null, res: false, label, y: 0, lane: V3(x, LANE1) }; for (const [cx, cz, sx, sz] of [[0, -.75, 1.3, .05], [0, .75, 1.3, .05], [-.65, 0, .05, 1.5], [.65, 0, .05, 1.5]]) bBox(spotM, x + cx, .013, zz + cz, sx, .004, sz, 0, null, { shadow: false }); return s; };
    const S = Sx.map((x, i) => mk(x, N1, -1, `EXP-${nn(i + 1)}`)), R = Rx.map((x, i) => mk(x, S1, 1, `ENT-${nn(i + 1)}`));
    const A = mk(8.0 + OX, S1, 1, 'entrada do robô'), B = mk(11.6 + OX, S1, 1, 'saída do robô');
    const palInfo = { title: 'Palete de caixas', type: 'Paletização', desc: 'Palete montado caixa por caixa pelo robô paletizador.' };
    const place = (s, l) => { l.position.set(s.p.x, 0, s.p.z); l.rotation.y = Math.atan2(s.n.x, s.n.z); l.userData.info = palInfo; state.dynPick.add(l); staticG.add(l); s.obj = l; };
    place(A, caseLoad(8)); place(B, caseLoad(0));
    R.slice(0, 3).forEach(s => place(s, caseLoad(8))); S.slice(0, 3).forEach(s => place(s, caseLoad(8)));
    for (let u = 4.2 + OX; u < 23 + OX; u += 1.2) bBox(state.wLine, u + .3, .012, LANE1, .6, .004, .08, 0, null, { shadow: false });
    state.rect(3.9 + OX, N1 - .95, 23.1 + OX, S1 + .95, state.lineMat, .1);
    state.label('PALETIZAÇÃO', 4.4 + OX, LANE1, 5.4, .7, '#ffffff', Math.PI / 2);
    const rInfo = { title: 'Robô paletizador', type: 'Braço robótico', desc: 'Tira as caixas do palete de entrada e monta o palete de saída, uma caixa por vez. Se a empilhadeira entra na cortina de luz, ele para.', status: () => halted('pal') ? 'Parado' : (A.res || B.res) ? 'Parado: empilhadeira na cortina de luz' : `${palRun.task} · ${state.robotCount.pal || 0} caixas`, machine: 'pal', metrics: () => [['Caixas hoje', state.robotCount.pal || 0], ['Palete de saída', `${B.obj && B.obj.userData.cases ? B.obj.userData.cases.length : 0}/8`]] };
    const fz = S1 - .8, bz = S1 + 2.3;
    fenceLine(6.4 + OX, fz, 7.35 + OX, fz, rInfo); fenceLine(8.65 + OX, fz, 10.95 + OX, fz, rInfo); fenceLine(12.25 + OX, fz, 13.2 + OX, fz, rInfo);
    fenceLine(6.4 + OX, fz, 6.4 + OX, bz, rInfo); fenceLine(13.2 + OX, fz, 13.2 + OX, bz - 1.2, rInfo); fenceLine(6.4 + OX, bz, 13.2 + OX, bz, rInfo);
    { const gt = makeFenceGate(); gt.position.set(13.2 + OX, 0, bz - .6); gt.rotation.y = Math.PI / 2; staticG.add(tag(gt, { title: 'Portão da célula robótica', type: 'Segurança', desc: 'Portão com intertravamento: se abrir, o robô para na hora.', status: () => 'Fechado e travado' })); }
    for (const x of [8.0 + OX, 11.6 + OX]) { const lc = makeLightCurtain(); lc.position.set(x, 0, fz); lc.rotation.y = Math.PI / 2; staticG.add(tag(lc, { title: 'Cortina de luz', type: 'Segurança', desc: 'Quando a empilhadeira entra para pegar ou deixar um palete, o robô para automaticamente.', status: () => (A.res || B.res) ? 'Interrompida · robô parado' : 'Livre' })); }
    const rb = makeRobotArm(); rb.position.set(9.8 + OX, 0, S1 + 1.15); staticG.add(tag(rb, rInfo));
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
    const teo = state.teoMesh || (state.teoMesh = makeForklift(C.safety, 'Téo'));
    teo.userData.parts.load.clear(); teo.userData.parts.lift.position.y = teo.userData.parts.liftDown;
    teo.position.set(Sx[0], 0, LANE1); teo.rotation.y = Math.PI / 2;
    if (!teo.parent) staticG.add(teo);
    state.teoMover = moverSys(teo, { speed: 1.7, name: 'Téo', onTask: t => { const ag = state.agents.find(x => x.mesh === teo); if (ag) setTask(ag, t); }, choose: () => {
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
  // ---------- Rooms along the bottom wall ----------
  // built in a local frame (x along the wall, z from the door side to the back) and turned to face the warehouse
  function buildRoom(rr) {
    const w = rr.zMax - rr.zMin, D = rr.depth, H = 2.7;
    const rg = new THREE.Group(); rg.position.set(rr.xDoor, 0, rr.zMax); rg.rotation.y = Math.PI / 2; staticG.add(rg);
    const put = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; rg.add(o); return o; };
    const toWorld = (x, z) => { rg.updateMatrixWorld(true); return rg.localToWorld(new THREE.Vector3(x, 0, z)); };
    const yawW = ly => ly + Math.PI / 2;
    const x0 = 0, x1 = w, z0 = 0, z1 = D, cx = w / 2, cz = D / 2;
    const posts = state.posts || (state.posts = {});
    const post = (key, lx, lz, ly) => { posts[key] = { pos: toWorld(lx, lz), yaw: yawW(ly), room: rr }; };
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, D), new THREE.MeshStandardMaterial({ color: rr.meet ? 0x8a6a4f : rr.office ? 0x6b7280 : 0x3a414c, roughness: .7 }));
    fl.rotation.x = -Math.PI / 2; fl.position.set(cx, .008, cz); rg.add(fl); fl.receiveShadow = true;
    const gl = new THREE.MeshStandardMaterial({ color: 0x9ec5ff, transparent: true, opacity: .13, roughness: .05, metalness: .1, side: THREE.DoubleSide, depthWrite: false });
    const frame = mat('frame', { color: 0x94a3b8, metalness: .3, roughness: .4 });
    const pane = (ax0, az0, ax1, az1) => {
      const len = Math.hypot(ax1 - ax0, az1 - az0); if (len < .1) return;
      const ry = -Math.atan2(az1 - az0, ax1 - ax0), mx = (ax0 + ax1) / 2, mz = (az0 + az1) / 2;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(len, H), gl); p.userData.seeThrough = true; p.renderOrder = 2; put(p, mx, H / 2, mz, ry);
      put(mesh(new THREE.BoxGeometry(len, .06, .06), frame, 0, 0, 0, false), mx, H, mz, ry);
      put(mesh(new THREE.BoxGeometry(len, .08, .08), frame, 0, 0, 0, false), mx, .04, mz, ry);
    };
    const door = 1.4;
    pane(x0, z0, door - .5, z0); pane(door + .5, z0, x1, z0);
    pane(x0, z0, x0, z1); pane(x1, z0, x1, z1); pane(x0, z1, x1, z1);
    for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [door - .5, z0], [door + .5, z0]]) put(mesh(new THREE.BoxGeometry(.08, H, .08), frame), px, H / 2, pz);
    put(mesh(new THREE.BoxGeometry(.95, .06, .08), frame, 0, 0, 0, false), door, H - .4, z0);
    { const t = textPlane(rr.name, { w: Math.min(w - .8, 7), h: .7, size: 120, color: '#cbd5e1', spacing: 8 }); t.position.set(cx + .6, .03, z0 + .55); rg.add(t); }
    const wood = mat('table', { color: 0xe7d8c3, roughness: .5 });
    if (rr.meet) {
      const mx = cx, mz = cz + .1;
      put(makeRingTable(), mx, 0, mz);
      const seats = [];
      for (const side of [-1, 1]) for (const dx of [-1.4, 0, 1.4]) {
        const sz = mz + side * 1.33, ly = side < 0 ? 0 : Math.PI;
        put(makeExecChair(), mx + dx, 0, sz + side * .12, ly);
        seats.push({ pos: toWorld(mx + dx, sz + side * .12), yaw: yawW(ly), out: toWorld(mx + dx, sz + side * .85), lx: mx + dx, lz: sz + side * .85 });
      }
      for (const s2 of [-1, 1]) put(makeExecChair(), mx + s2 * 2.95, 0, mz, s2 < 0 ? Math.PI / 2 : -Math.PI / 2);
      // CW (seat 1) and IK (seat 4) face each other; laptops open toward them with the screens on
      put(makeLaptop('cw'), mx, .79, mz - .66, Math.PI);
      put(makeLaptop('ik'), mx, .79, mz + .66, 0);
      const cup = mat('cup', { color: 0xf8fafc, roughness: .4 });
      for (const [x, z] of [[mx + .4, mz - .72], [mx - .4, mz + .72]]) put(mesh(new THREE.CylinderGeometry(.04, .033, .09, 12), cup), x, .835, z);
      for (const [x, z, r] of [[mx - .55, mz - .68, .2], [mx + .6, mz + .66, -.3], [mx + 1.4, mz - .7, .1]]) put(mesh(new THREE.BoxGeometry(.21, .004, .3), mat('paper', { color: 0xf8fafc }), 0, 0, 0, false), x, .792, z, r);
      put(mesh(new THREE.BoxGeometry(.075, .008, .15), glassM(), 0, 0, 0, false), mx + .65, .794, mz - .72, .4);
      for (const x of [mx - 1.9, mx + 1.9]) put(mesh(new THREE.CylinderGeometry(.035, .035, .22, 10), mat('bottle', { color: 0x93c5fd, transparent: true, opacity: .6, roughness: .1 })), x, .9, mz - .62);
      // TV with the goals on the far wall, whiteboard, credenza, plants, coffee
      const tvTex = canvasTex(640, 360, (g, W2, H2) => {
        const gr = g.createLinearGradient(0, 0, 0, H2); gr.addColorStop(0, '#0b1220'); gr.addColorStop(1, '#111c34'); g.fillStyle = gr; g.fillRect(0, 0, W2, H2);
        g.fillStyle = '#e2e8f0'; g.font = '800 32px Arial'; g.fillText('Metas da semana · Buy Club', 30, 50);
        const vals = [.62, .8, .45, .9, .7]; const names = ['PEP', 'COR', 'COS', 'PERF', 'CLÍN'];
        const cols = ['#3b82f6', '#ec4899', '#22c55e', '#a855f7', '#f59e0b'];
        vals.forEach((v, i) => { const x = 40 + i * 118, h = v * 220; g.fillStyle = 'rgba(148,163,184,.15)'; g.fillRect(x, 90, 80, 220); g.fillStyle = cols[i]; g.fillRect(x, 310 - h, 80, h); g.fillStyle = '#94a3b8'; g.font = '700 20px Arial'; g.fillText(names[i], x + 14, 340); });
      });
      const tvb = mat('tvb', { color: 0x0b0f17 });
      put(new THREE.Mesh(new THREE.BoxGeometry(.06, 1.2, 2.1), [tvb, new THREE.MeshBasicMaterial({ map: tvTex, toneMapped: false }), tvb, tvb, tvb, tvb]), x1 - .08, 1.55, mz);
      put(mesh(new THREE.BoxGeometry(.4, .6, 2.2), mat('credenza', { color: 0x3f3f46, roughness: .5 })), x1 - .25, .3, mz);
      const wbTex = canvasTex(512, 300, (g, W2, H2) => { g.fillStyle = '#f8fafc'; g.fillRect(0, 0, W2, H2); g.strokeStyle = '#1d4ed8'; g.lineWidth = 5; g.beginPath(); g.moveTo(40, 240); g.lineTo(150, 180); g.lineTo(260, 200); g.lineTo(380, 90); g.lineTo(470, 60); g.stroke(); g.fillStyle = '#0f172a'; g.font = '700 30px Arial'; g.fillText('Plano dezembro', 40, 50); g.fillStyle = '#dc2626'; g.font = '700 24px Arial'; g.fillText('+ clínicas parceiras', 40, 285); });
      const wbF = mat('wbFrame', { color: 0xcbd5e1 });
      put(new THREE.Mesh(new THREE.BoxGeometry(.04, 1.1, 1.8), [new THREE.MeshStandardMaterial({ map: wbTex, roughness: .4 }), wbF, wbF, wbF, wbF, wbF]), x0 + .06, 1.5, mz);
      for (const [px, pz] of [[x0 + .5, z0 + .5], [x1 - .5, z1 - .5], [x1 - .5, z0 + .5]]) put(makePlant(), px, 0, pz);
      put(mesh(new THREE.BoxGeometry(.5, .9, .5), darkMetal()), x0 + .45, .45, z1 - .5);
      put(mesh(new THREE.BoxGeometry(.3, .35, .3), mat('coffee', { color: 0x111827, roughness: .4 })), x0 + .45, 1.08, z1 - .5);
      const tvL = { x: x1 - 1.2, z: mz }, cornerL = { x: x0 + 1.1, z: z1 - .8 };
      state.meeting = {
        seats, tv: toWorld(tvL.x, tvL.z), tvYaw: yawW(-Math.PI / 2), corner: toWorld(cornerL.x, cornerL.z), cornerYaw: yawW(Math.PI),
        center: toWorld(mx, mz), cam: toWorld(x0 + .45, z1 - .4), camT: toWorld(mx + .3, mz),
        // walking routes inside the room, around the table
        route: (seat, where) => { const tg = where === 'tv' ? tvL : cornerL; return [seat.out.clone(), toWorld(tg.x, seat.lz), toWorld(tg.x, tg.z)]; },
        back: (seat, where) => { const tg = where === 'tv' ? tvL : cornerL; return [toWorld(tg.x, seat.lz), seat.out.clone(), seat.pos.clone()]; },
      };
      state.meetingRoom = rr;
      // secretary: spots where she organises things and a walking loop around the table
      const lx0 = .7, lx1 = w - .75, lz0 = Math.max(.75, mz - 2.25), lz1 = Math.min(D - .55, mz + 2.25);
      const ring = [[lx0, lz0], [lx1, lz0], [lx1, lz1], [lx0, lz1]];
      const spots = [
        { l: [x1 - .75, mz + 1.15], yaw: yawW(Math.PI / 2), task: 'Organizando os documentos no aparador', pose: 'place' },
        { l: [x0 + .9, z1 - .55], yaw: yawW(-Math.PI / 2), task: 'Preparando café para o CW e o IK', pose: 'place' },
        { l: [x0 + .75, mz], yaw: yawW(-Math.PI / 2), task: 'Atualizando o quadro com o plano do mês', pose: 'present' },
        { l: [mx - .6, mz - 2.05], yaw: yawW(0), task: 'Entregando um relatório para o CW', pose: 'place' },
        { l: [mx + .6, mz + 2.05], yaw: yawW(Math.PI), task: 'Levando os pedidos do dia para o IK', pose: 'place' },
        { l: [x1 - .75, mz - 1.15], yaw: yawW(Math.PI / 2), task: 'Arquivando contratos das clínicas', pose: 'place' },
      ].map(s3 => ({ ...s3, pos: toWorld(s3.l[0], s3.l[1]) }));
      const nearest = (x, z) => { let bi = 0, bd = 1e9; ring.forEach((c, i) => { const d = Math.hypot(c[0] - x, c[1] - z); if (d < bd) { bd = d; bi = i; } }); return bi; };
      state.secretary = { spots, start: toWorld(x0 + 1.4, z0 + 1.0),
        route: (fromW, spot) => { const f = rg.worldToLocal(fromW.clone()); const a2 = nearest(f.x, f.z), b2 = nearest(spot.l[0], spot.l[1]); const pts = [];
          let i = a2; const fw = (b2 - a2 + 4) % 4, dir = fw <= 2 ? 1 : -1; pts.push(toWorld(ring[i][0], ring[i][1]));
          while (i !== b2) { i = (i + dir + 4) % 4; pts.push(toWorld(ring[i][0], ring[i][1])); }
          pts.push(spot.pos.clone()); return pts; } };
      // two security guards outside the door, facing the warehouse
      post('guard0', door - .85, -.45, Math.PI); post('guard1', door + .85, -.45, Math.PI);
    } else if (rr.name.includes('CONTROLE')) {
      const scr = mat('screen', { color: 0x0b1220, emissive: 0x1d4ed8, emissiveIntensity: .55 });
      for (const dx of [-2.2, 0, 2.2]) {
        put(mesh(new THREE.BoxGeometry(1.6, .06, .75), mat('desk', { color: 0xe5e7eb, roughness: .5 })), cx + dx, .74, z1 - 1.2);
        for (const s of [-1, 1]) put(mesh(new THREE.BoxGeometry(.05, .72, .6), darkMetal()), cx + dx + s * .75, .37, z1 - 1.2);
        for (const s of [-.42, .42]) put(mesh(new THREE.BoxGeometry(.7, .42, .04), scr), cx + dx + s, 1.12, z1 - 1.45, -s * .5);
        put(makeChair(), cx + dx, 0, z1 - 2.0, 0); post('control' + Math.round(dx / 2.2 + 1), cx + dx, z1 - 2.0, 0);
      }
      put(mesh(new THREE.BoxGeometry(w - 1.2, 1.3, .05), mat('vwall', { color: 0x0b1220, emissive: 0x0e7490, emissiveIntensity: .45 })), cx, 1.7, z1 - .25);
      put(mesh(new THREE.BoxGeometry(.7, 2, .9), darkMetal()), x0 + .55, 1, z0 + 1.6);
    } else if (rr.office) {
      const scr = mat('screen', { color: 0x0b1220, emissive: 0x1d4ed8, emissiveIntensity: .55 });
      let di = 0;
      for (const [dx, dz] of [[-2.2, 2.2], [0, 2.2], [2.2, 2.2], [-2.2, 4.7], [0, 4.7], [2.2, 4.7]]) {
        post('office' + di++, cx + dx, dz - .65, 0);
        const wt = mat('deskWhite', { color: 0xf4f5f7, roughness: .5 }), gr = mat('screenGrey', { color: 0x8b9098, roughness: .9 }), blk = mat('monBlk', { color: 0x1b1d21, roughness: .5 }), redM = mat('taskRed', { color: 0xc4161c, roughness: .55 });
        put(mesh(new THREE.BoxGeometry(1.5, .04, .78), wt), cx + dx, .74, dz);
        for (const s4 of [-1, 1]) put(mesh(new THREE.BoxGeometry(.04, .72, .78), wt), cx + dx + s4 * .73, .36, dz);
        put(mesh(new THREE.BoxGeometry(.42, .56, .55), wt), cx + dx + .45, .3, dz + .05);
        put(mesh(new THREE.BoxGeometry(.4, .12, .01), redM, 0, 0, 0, false), cx + dx + .45, .5, dz - .23);
        for (const y of [.33, .13]) put(mesh(new THREE.BoxGeometry(.18, .015, .015), mat('chromeC', { color: 0xd4d8de, roughness: .35 }), 0, 0, 0, false), cx + dx + .45, y, dz - .235);
        put(mesh(new THREE.BoxGeometry(1.46, .36, .03), gr), cx + dx, .94, dz + .38);
        put(mesh(new THREE.CylinderGeometry(.03, .03, .32, 8), blk), cx + dx, .92, dz + .26);
        put(mesh(new THREE.BoxGeometry(.03, .03, .2), blk, 0, 0, 0, false), cx + dx, 1.05, dz + .18);
        put(mesh(new THREE.BoxGeometry(.58, .36, .03), blk), cx + dx, 1.08, dz + .08);
        put(mesh(new THREE.BoxGeometry(.54, .32, .005), scr, 0, 0, 0, false), cx + dx, 1.08, dz + .063);
        put(mesh(new THREE.BoxGeometry(.4, .015, .14), mat('keys', { color: 0x1f2329, roughness: .7 }), 0, 0, 0, false), cx + dx, .77, dz - .16);
        put(makeTaskChair(), cx + dx, 0, dz - .65, 0);
      }
      for (let i = 0; i < 4; i++) put(mesh(new THREE.BoxGeometry(.9, 1.9, .4), mat('shelf', { color: 0x475569, roughness: .5 })), x0 + .7 + i * 1.0, .95, z1 - .3);
      put(makePlant(), x1 - .5, 0, z1 - .5);
    } else {
      for (let i = 0; i < Math.floor((w - .8) / .5); i++) put(mesh(new THREE.BoxGeometry(.46, 1.9, .5), mat('locker', { color: i % 2 ? 0x64748b : 0x475569, roughness: .5, metalness: .3 })), x0 + .55 + i * .5, .95, z1 - .4);
      put(mesh(new THREE.BoxGeometry(w - 1.4, .08, .4), mat('bench', { color: 0xb07d4f })), cx, .45, cz);
    }
    return rg;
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
    // 2D and minimap: north (-x) is up, so the z extent is horizontal and the x extent vertical
    const hw = Math.max(b.d / 2, b.w / 2 * aspect), hd = hw / aspect;
    ortho.left = -hw; ortho.right = hw; ortho.top = hd; ortho.bottom = -hd; ortho.updateProjectionMatrix();
    const ma = miniEl ? miniEl.clientWidth / Math.max(1, miniEl.clientHeight) : 1.5;
    const iw = (state.XW1 - state.XW0) / 2 + 3, id = (state.ZW - state.ZT) / 2 + 3;
    const mw = Math.max(id, iw * ma), md = mw / ma;
    miniCam.left = -mw; miniCam.right = mw; miniCam.top = md; miniCam.bottom = -md; miniCam.updateProjectionMatrix();
    const cx = (state.XW0 + state.XW1) / 2, cz = (state.ZT + state.ZW) / 2;
    miniCam.position.set(cx, 120, cz); miniCam.lookAt(cx, 0, cz);
  }
  // default view: from the production side (+x) looking north, so the screen reads like the plan (shipping on top, receiving on the left)
  function homeView() {
    const c = state.content; const cw = c.x1 - c.x0, cd = c.z1 - c.z0;
    const target = new THREE.Vector3((c.x0 + c.x1) / 2 + cw * .04, 0, (c.z0 + c.z1) / 2 + cd * .06);
    const aspect = container.clientWidth / container.clientHeight;
    let pos;
    if (aspect < .9) { const dist = Math.max(cw * 1.5, cd * 2.1 / Math.max(.45, aspect)); pos = target.clone().add(new THREE.Vector3(dist * .28, dist * .95, dist * .02)); }
    else { const dist = Math.max(cw * 1.38, cd * 2.25 / Math.max(1, aspect)); pos = target.clone().add(new THREE.Vector3(dist * .6, dist * .78, dist * .03)); }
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
  // rooms: rr = { zMax, zMin, xDoor, depth } (door on the -x side)
  function roomView(r) {
    if (!r) return;
    const cx = r.xDoor + r.depth / 2, cz = (r.zMin + r.zMax) / 2;
    if (mode === '2d') { flyTo(new THREE.Vector3(cx, 0, cz), null, 7); return; }
    const portrait = container.clientWidth / container.clientHeight < .9;
    if (portrait) { flyTo(new THREE.Vector3(cx, .6, cz), new THREE.Vector3(cx - 6, 9.5, cz)); return; }
    if (r.meet && state.meeting) { const m = state.meeting; flyTo(new THREE.Vector3(m.center.x, .85, m.center.z), new THREE.Vector3(m.center.x - 1.2, 2.7, m.center.z + 3.9)); return; }
    flyTo(new THREE.Vector3(cx + .6, .8, cz), new THREE.Vector3(r.xDoor - 2.2, 4.2, cz + 2.6));
  }
  function setMode(m) {
    if (m === mode) return;
    mode = m; controls.dispose(); state.follow = null;
    if (m === '2d') {
      camera = ortho;
      controls = new THREE.OrbitControls(ortho, renderer.domElement); setupControls(controls);
      controls.enableRotate = false; controls.screenSpacePanning = true; controls.minZoom = .6; controls.maxZoom = 14; controls.minPolarAngle = 0; controls.maxPolarAngle = Math.PI;
      const c = state.content; controls.target.set((c.x0 + c.x1) / 2, 0, (c.z0 + c.z1) / 2);
      ortho.position.set(controls.target.x, 120, controls.target.z); ortho.zoom = 1; ortho.updateProjectionMatrix(); ortho.lookAt(controls.target);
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
    const fwd = new THREE.Vector3(-off.x, 0, -off.z).normalize(); if (mode === '2d') fwd.set(-1, 0, 0);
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
    const fwd = new THREE.Vector3(-off.x, 0, -off.z).normalize(); if (mode === '2d') fwd.set(-1, 0, 0);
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

  // ---------- action buttons for whatever is selected ----------
  function actionsFor(sel) {
    if (!sel) return [];
    const out = [];
    if (sel.kind === 'object' && sel.info) {
      const info = sel.info;
      const acts = typeof info.actions === 'function' ? info.actions() : (info.actions || []);
      out.push(...acts);
      if (info.machine) { const k = info.machine, on = !state.stopped[k]; out.push({ id: 'machine', label: on ? 'Parar' : 'Ligar', tone: on ? 'stop' : 'go', run: () => toggleMachine(k, info.title) }); }
      if (info.follow && state.selected && state.selected.obj) { const o = state.selected.obj; out.push({ id: 'follow', label: state.follow ? 'Parar de seguir' : 'Seguir com a câmera', run: () => { if (state.follow) state.follow = null; else setFollow(o); } }); }
    } else if (sel.kind === 'agent') {
      const a = sel.agent;
      out.push({ id: 'follow', label: state.follow && state.follow.mesh === a.mesh ? 'Parar de seguir' : 'Seguir com a câmera', run: () => { if (state.follow && state.follow.mesh === a.mesh) state.follow = null; else selectAgent(a, true); } });
      if ((a.kind === 'staff' || a.kind === 'guard') && state.posts && state.posts[a.post]) { const rm = state.posts[a.post].room; out.push({ id: 'room', label: a.kind === 'guard' ? 'Ver a sala de reunião' : 'Ver a sala dele', run: () => { state.follow = null; roomView(a.kind === 'guard' ? state.meetingRoom : rm); } }); }
      if (a.id === 's-paula') out.push({ id: 'room', label: 'Ver a sala de reunião', run: () => { state.follow = null; roomView(state.meetingRoom); } });
      if (a.kind === 'boss') out.push({ id: 'room', label: 'Ver a sala de reunião', run: () => { state.follow = null; roomView(state.meetingRoom); } });
      if (a.kind === 'worker' && a.stations && a.stations[0]) out.push({ id: 'aisle', label: 'Ver o corredor dele', run: () => { const st = a.stations.slice().sort((p, q) => Math.abs(p.z - a.mesh.position.z) - Math.abs(q.z - a.mesh.position.z))[0]; state.follow = null; aisleView(st.a.z, 1); } });
      if (a.kind === 'forklift') { const k = 'veh:Téo', on = !state.stopped[k]; out.push({ id: 'machine', label: on ? 'Parar a empilhadeira' : 'Ligar a empilhadeira', tone: on ? 'stop' : 'go', run: () => toggleMachine(k, 'Empilhadeira do Téo') }); }
    } else if (sel.kind === 'product' && sel.product) {
      const p = sel.product;
      if (state.slots.get(p.id)) out.push({ id: 'pick1', label: 'Separar 1 caixa agora', tone: 'go', run: () => { shipProduct(p, 1); logEvent('pedido', `Pedido manual: 1 caixa de ${shortN(p.name)} vai para a expedição`); } });
      if (state.slots.get(p.id)) out.push({ id: 'locate', label: 'Mostrar na prateleira', run: () => selectProduct(p.id, true) });
    }
    return out;
  }
  function runAction(sel, id) { const a = actionsFor(sel).find(x => x.id === id); if (a) { a.run(); return true; } return false; }
  function shipProduct(p, qty = 1) {
    const s = state.slots.get(p.id); if (!s) return false;
    const st = state.stations.find(x => Math.abs(x.a.z - s.aisleZ) < .1); if (!st) return false;
    for (let i = 0; i < Math.min(qty, 6); i++) state.shipQ.push({ st, p });
    highlightBlink(s); return true;
  }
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
      const next = here.find(s => s.state === 'out' || s.state === 'incoming') || here[0];
      if (a.mesh.position.distanceTo(next.pickPos) > .05) a.queue.push({ walk: [next.pickPos.clone()], task: `Indo para a estação ${nn(next.a.no)}` });
      a.queue.push({ wait: .8, face: Math.PI / 2, pose: 'stand', task: next.state === 'out' ? 'Esperando o palete chegar na estação' : 'Aguardando o transelevador trazer o palete' });
      return;
    }
    st.claimed = true;
    const p = st.product, n = st.n;
    if (a.mesh.position.distanceTo(st.pickPos) > .05) a.queue.push({ walk: [st.pickPos.clone()], task: `Indo para a estação ${nn(st.a.no)}` });
    for (let i = 0; i < n; i++) {
      a.queue.push(
        { wait: 1.7, task: `Separando ${i + 1} de ${n} caixas de ${shortName(p.name)}`, face: Math.PI / 2, pose: 'pick', end: () => { carryProduct(a, p); state.picked++; st.picked = i + 1; st.takeCase(); } },
        { walk: [st.putPos.clone()], task: 'Levando a caixa para a esteira' },
        { face: -Math.PI / 2, wait: .8, pose: 'place', until: () => startFree(st.beltStart), task: 'Colocando a caixa na esteira', end: () => { carryProduct(a, null); flowBox(st.path, p); } },
        { walk: [st.pickPos.clone()], task: i < n - 1 ? 'Voltando ao palete' : 'Liberando o palete' },
      );
    }
    a.queue.push({ wait: .4, face: Math.PI / 2, pose: 'stand', task: 'Liberando o palete para voltar à prateleira', end: () => {
      st.claimed = false; st.state = 'back';
      logEvent('saida', `${a.name} separou ${n} ${n > 1 ? 'caixas' : 'caixa'} de ${shortName(p.name)} (estação ${nn(st.a.no)})`);
    } });
  }

  const TOPICS = {
    CW: ['metas da semana', 'novas clínicas parceiras', 'preços e promoções', 'lançamentos de produtos', 'resultado do dia'],
    IK: ['pedidos do dia', 'reposição do estoque', 'entregas e transportadoras', 'clínicas em parceria', 'indicadores da equipe'],
  };
  const seatOf = a => state.meeting && state.meeting.seats[a.id === 'CW' ? 1 : 4];
  function planBoss(a) {
    const m = state.meeting; if (!m) { a.queue.push({ wait: 5, task: 'Em reunião' }); return; }
    a.cycle = (a.cycle || 0) + 1;
    const seat = seatOf(a);
    const topic = TOPICS[a.id][a.cycle % TOPICS[a.id].length];
    if (a.mesh.position.distanceTo(seat.pos) > .1) a.queue.push({ walk: [seat.out.clone(), seat.pos.clone()], task: 'Voltando para a mesa' });
    a.queue.push(
      { wait: 7 + Math.random() * 4, task: `Em reunião: ${topic}`, sit: seat, pose: 'meet' },
      { wait: 5 + Math.random() * 3, task: a.id === 'CW' ? 'Conferindo as metas no notebook' : 'Lançando pedidos no notebook', sit: seat, pose: 'type' },
    );
    if (a.id === 'CW' && a.cycle % 3 === 0) {
      a.queue.push(
        { walk: m.route(seat, 'tv'), task: 'Indo até a TV' },
        { wait: 8, task: 'Apresentando as metas da semana na TV', face: m.tvYaw, pose: 'present' },
        { walk: m.back(seat, 'tv'), task: 'Voltando para a mesa' },
      );
    }
    if (a.id === 'IK' && a.cycle % 4 === 0) {
      a.queue.push(
        { walk: m.route(seat, 'corner'), task: 'Indo ligar para uma clínica' },
        { wait: 7, task: 'Ligando para uma clínica parceira', face: m.cornerYaw, pose: 'phone' },
        { walk: m.back(seat, 'corner'), task: 'Voltando para a mesa' },
      );
    }
  }


  // ---------- office, control room and security staff ----------
  const STAFF = [
    { post: 'office0', avatar: 'Business_Female_03', height: 1.66,  id: 's-carla', name: 'Carla', role: 'Financeiro', place: 'Escritório', color: '#14b8a6', shirt: 0x7c3aed, skin: SKINS[4], hair: 0x5b3a1e, tasks: ['Conferindo os pagamentos do Mercado Pago', 'Lançando notas no financeiro', 'Conciliando o caixa do dia'], call: 'Falando com o banco', purpose: 'Cuida do financeiro: confere pagamentos, notas e o caixa do dia.' },
    { post: 'office1', avatar: 'Business_Male_01',  id: 's-rafael', name: 'Rafael', role: 'Pedidos', place: 'Escritório', color: '#6366f1', shirt: 0x0e7490, skin: SKINS[2], hair: 0x111111, tasks: ['Separando os pedidos do site', 'Gerando etiquetas de envio', 'Conferindo pedidos pagos'], call: 'Confirmando um pedido com o cliente', purpose: 'Recebe os pedidos do site e libera a separação e as etiquetas de envio.' },
    { post: 'office3', avatar: 'Business_Female_01', height: 1.66,  id: 's-juliana', name: 'Juliana', role: 'Atendimento às clínicas', place: 'Escritório', color: '#ec4899', shirt: 0xbe185d, skin: SKINS[0], hair: 0x2b1a0e, tasks: ['Respondendo clínicas no WhatsApp', 'Enviando tabela de preços', 'Cadastrando uma clínica nova'], call: 'Em ligação com uma clínica parceira', purpose: 'Atende as clínicas parceiras: dúvidas, tabelas de preço e novos cadastros.' },
    { post: 'office5', avatar: 'Business_Male_05',  id: 's-felipe', name: 'Felipe', role: 'Notas fiscais', place: 'Escritório', color: '#f97316', shirt: 0x334155, skin: SKINS[1], hair: 0x3b2314, beard: true, tasks: ['Emitindo notas fiscais', 'Conferindo o estoque no sistema', 'Arquivando documentos'], call: 'Falando com a contabilidade', purpose: 'Emite as notas fiscais e confere o estoque no sistema.' },
    { post: 'control0', avatar: 'Business_Male_06',  id: 's-marcos', name: 'Marcos', role: 'Controle das máquinas', place: 'Sala de controle', color: '#0ea5e9', shirt: 0x1e3a8a, skin: SKINS[3], hair: 0x111111, tasks: ['Monitorando os transelevadores', 'Acompanhando as esteiras', 'Checando alarmes das máquinas'], call: 'Falando com a manutenção', purpose: 'Monitora transelevadores, esteiras e robôs pelas telas da sala de controle.' },
    { post: 'control1', avatar: 'Business_Female_04', height: 1.66,  id: 's-patricia', name: 'Patrícia', role: 'Controle das docas', place: 'Sala de controle', color: '#22c55e', shirt: 0x166534, skin: SKINS[0], hair: 0x111111, tasks: ['Agendando caminhões nas docas', 'Acompanhando o carregamento', 'Atualizando o painel de entregas'], call: 'Falando com a transportadora', purpose: 'Agenda os caminhões e acompanha o carregamento nas docas.' },
    { post: 'control2', avatar: 'Business_Male_04',  id: 's-gustavo', name: 'Gustavo', role: 'Câmeras e segurança', place: 'Sala de controle', color: '#a855f7', shirt: 0x1f2937, skin: SKINS[1], hair: 0x2b1a0e, tasks: ['Olhando as câmeras do galpão', 'Conferindo o acesso das portas', 'Revisando a ronda da noite'], call: 'Falando com os seguranças pelo rádio', purpose: 'Acompanha as câmeras e o controle de acesso do galpão.' },
    { post: 'guard0', avatar: 'Security_Male_01',  id: 'g-roberto', name: 'Roberto', role: 'Segurança', place: 'Porta da sala de reunião', color: '#64748b', guard: true, skin: SKINS[3], hair: 0x111111, purpose: 'Segurança na porta da sala de reunião do CW e do IK: controla quem entra.' },
    { post: 'guard1', avatar: 'Police_Male_04',  id: 'g-sergio', name: 'Sérgio', role: 'Segurança', place: 'Porta da sala de reunião', color: '#475569', guard: true, skin: SKINS[1], hair: 0x1a1a1a, beard: true, purpose: 'Segurança na porta da sala de reunião do CW e do IK: controla quem entra.' },
  ];
  function planStaff(a) {
    const p = state.posts && state.posts[a.post]; if (!p) { a.queue.push({ wait: 5, task: 'Trabalhando' }); return; }
    a.cycle = (a.cycle || 0) + 1;
    if (a.kind === 'guard') {
      a.queue.push({ wait: 9 + Math.random() * 5, task: 'De guarda na porta da sala de reunião', start: () => { a.mesh.position.copy(p.pos); }, face: p.yaw, pose: 'guard' });
      if (a.cycle % 3 === 0) a.queue.push({ wait: 5, task: 'Falando no rádio com a sala de controle', face: p.yaw, pose: 'phone' });
      return;
    }
    a.queue.push({ wait: 12 + Math.random() * 8, task: a.tasks[a.cycle % a.tasks.length], sit: p, pose: 'type' });
    if (a.cycle % 3 === 0) a.queue.push({ wait: 6 + Math.random() * 3, task: a.call, sit: p, pose: 'meet' });
  }
  function planSecretary(a) {
    const S = state.secretary; if (!S) { a.queue.push({ wait: 5, task: 'Organizando a sala' }); return; }
    a.cycle = (a.cycle || 0) + 1;
    let spot; do { spot = S.spots[Math.floor(Math.random() * S.spots.length)]; } while (S.spots.length > 1 && spot === a.lastSpot);
    a.lastSpot = spot;
    a.queue.push({ walk: S.route(a.mesh.position, spot), task: 'Andando pela sala de reunião' });
    a.queue.push({ wait: 6 + Math.random() * 4, task: spot.task, face: spot.yaw, pose: spot.pose });
    if (a.cycle % 2 === 0) a.queue.push({ wait: 3, task: 'Conferindo a agenda do CW e do IK', face: spot.yaw, pose: 'stand' });
  }
  function addSecretary() {
    const S = state.secretary; if (!S) return;
    const mesh = makePerson({ avatar: 'Female_Adult_15', height: 1.66, shirt: 0xbfd2ee, pants: 0x111111, skin: SKINS[0], hair: 0x1a120c });
    const folder = new THREE.Mesh(new THREE.BoxGeometry(.06, .3, .24), mat('folder', { color: 0x2b2f36, roughness: .6 }));
    folder.position.set(.02, -.1, .07); folder.userData.keepVisible = true; mesh.userData.parts.handL.add(folder);
    addAgent({ id: 's-paula', kind: 'staff', name: 'Paula', role: 'Secretária', place: 'Sala de reunião', color: '#f43f5e', initials: 'P', holdFolder: true,
      purpose: 'Secretária do CW e do IK: organiza a sala de reunião, prepara o café, entrega relatórios e cuida da agenda.', post: null, mesh, start: S.start.clone(), plan: planSecretary });
  }
  function addStaff() {
    for (const s of STAFF) {
      const p = state.posts && state.posts[s.post]; if (!p) continue;
      const mesh = s.guard
        ? makePerson({ avatar: s.avatar, boss: true, shirt: 0x0b0d10, pants: 0x0b0d10, shoes: 0x050505, tie: 0x0b0d10, skin: s.skin, hair: s.hair, beard: s.beard })
        : makePerson({ avatar: s.avatar, height: s.height, shirt: s.shirt, pants: 0x1f2937, skin: s.skin, hair: s.hair, beard: s.beard });
      const a = { ...s, kind: s.guard ? 'guard' : 'staff', initials: s.name[0], idSeed: STAFF.indexOf(s) * 1.37, mesh, start: p.pos.clone(), plan: planStaff };
      addAgent(a); mesh.rotation.y = p.yaw;
    }
  }
  function initAgents() {
    const workers = [
      { name: 'Lucas', avatar: 'Construction_Male_02', sector: 'pep', skin: SKINS[0], hair: 0x3b2314 },
      { name: 'Bia', avatar: 'Construction_Female_01', height: 1.66, sector: 'kor', skin: SKINS[4], hair: 0x111111 },
      { name: 'Mohammad', avatar: 'Male_Adult_19', sector: 'cos', skin: SKINS[2], hair: 0x0f0f0f, beard: true },
      { name: 'Davi', avatar: 'Construction_Male_05', sector: 'perf', skin: SKINS[3], hair: 0x111111 },
    ];
    for (const w of workers) {
      const s = SECTORS.find(x => x.id === w.sector);
      const mesh = makePerson({ shirt: 0x1f2937, vest: C.orange, helmet: 0xf8fafc, skin: w.skin, hair: w.hair, beard: w.beard, pants: 0x27303f, gloves: true, avatar: w.avatar, height: w.height });
      const sts = state.stations.filter(st => st.a.s.id === w.sector);
      addAgent({ id: 'w-' + w.sector, kind: 'worker', name: w.name, role: `Operador de ${s.name}`, sector: w.sector, color: s.color, initials: w.name[0],
        mesh, start: sts[0] ? sts[0].pickPos.clone() : new THREE.Vector3(state.XL, 0, 0), plan: planWorker, stations: sts });
    }
    const m = state.meeting;
    const cw = { id: 'CW', kind: 'boss', name: 'CW', role: 'Chefe · sócio', color: '#0ea5e9', initials: 'CW', mesh: makePerson({ avatar: 'CW_Custom', boss: true, shirt: 0x0f172a, pants: 0x111827, skin: SKINS[1], hair: 0x1a1a1a, tie: 0x0ea5e9 }), plan: planBoss };
    const ik = { id: 'IK', kind: 'boss', name: 'IK', role: 'Chefe · sócio', color: '#f59e0b', initials: 'IK', mesh: makePerson({ avatar: 'IK2_Custom', boss: true, shirt: 0x374151, pants: 0x1f2937, skin: SKINS[0], hair: 0x4a3423, tie: 0xf59e0b }), plan: planBoss };
    for (const b of [cw, ik]) { const s = seatOf(b); b.start = s ? s.pos.clone() : new THREE.Vector3(); addAgent(b); if (s) b.mesh.rotation.y = s.yaw; }
    addStaff(); addSecretary();
    const teo = state.teoMesh;
    if (teo) addAgent({ id: 'forklift', kind: 'forklift', name: 'Téo', role: 'Empilhadeira · paletização', color: '#f97316', initials: 'T', mesh: teo, start: teo.position.clone(), task: state.teoMover ? state.teoMover.task : 'Começando o turno', plan: () => {} });
  }

  // ---------- body animation: every joint eases toward the pose of the current action ----------
  const JOINTS = [['rig', 'position', 'y'], ['hipL', 'rotation', 'x'], ['hipR', 'rotation', 'x'], ['kneeL', 'rotation', 'x'], ['kneeR', 'rotation', 'x'], ['spine', 'rotation', 'x'], ['spine', 'rotation', 'y'], ['shL', 'rotation', 'x'], ['shR', 'rotation', 'x'], ['shL', 'rotation', 'z'], ['shR', 'rotation', 'z'], ['elL', 'rotation', 'x'], ['elR', 'rotation', 'x'], ['head', 'rotation', 'x'], ['head', 'rotation', 'y'], ['handL', 'rotation', 'x'], ['handR', 'rotation', 'x']];
  function bodyTargets(a, pose, k, walkT) {
    const T = { rig: 0, hipL: 0, hipR: 0, kneeL: 0, kneeR: 0, spineX: .02, spineY: 0, shL: .05, shR: .05, shLz: -.07, shRz: .07, elL: -.18, elR: -.18, headX: 0, headY: 0, handL: 0, handR: 0 };
    const carry = a.mesh.userData.parts.carry.visible;
    const id = a.id === 'IK' ? 1.7 : a.id === 'CW' ? .4 : (a.walkT0 || a.idSeed || 0);
    if (pose === 'walk') {
      const sw = Math.sin(walkT);
      T.hipL = sw * .48; T.hipR = -sw * .48;
      T.kneeL = Math.max(0, -Math.sin(walkT - .9)) * .85 + .06; T.kneeR = Math.max(0, Math.sin(walkT - .9)) * .85 + .06;
      T.rig = Math.abs(Math.cos(walkT)) * .028 - .012; T.spineY = sw * .07; T.spineX = .05;
      if (carry) { T.shL = T.shR = -.78; T.elL = T.elR = -.9; T.shLz = .12; T.shRz = -.12; }
      else { T.shL = -sw * .55; T.shR = sw * .55; T.elL = -.3 - Math.max(0, -sw) * .3; T.elR = -.3 - Math.max(0, sw) * .3; }
      if (a.holdFolder && !carry) { T.shL = -.3; T.elL = -1.5; T.shLz = .05; T.handL = .1; }
      T.headY = -sw * .04;
    } else if (pose === 'sit' || pose === 'meet' || pose === 'type') {
      T.rig = -.4; T.hipL = T.hipR = -1.5; T.kneeL = T.kneeR = 1.45; T.spineX = .1;
      if (pose === 'type') {
        T.shL = T.shR = -1.0; T.elL = T.elR = -.45; T.shLz = .1; T.shRz = -.1;
        T.handL = .25 + Math.max(0, Math.sin(k * 9 + id)) * .25; T.handR = .25 + Math.max(0, Math.sin(k * 9 + id + 1.6)) * .25;
        T.headX = .28 + Math.sin(k * .9) * .04; T.headY = Math.sin(k * .5 + id) * .12; T.spineX = .16;
      } else {
        // conversation: one talks with the hands while the other listens and nods
        const talking = Math.floor(state.simT / 6 + id * 1.3) % 2 === 0;
        T.shL = -.55; T.elL = -1.0; T.shLz = .16; T.handL = .3;
        if (talking) {
          T.shR = -.7 + Math.sin(k * 2.3 + id) * .22; T.elR = -1.25 + Math.sin(k * 3.1) * .25; T.shRz = -.05 + Math.sin(k * 1.7) * .12;
          T.headY = Math.sin(k * .8 + id) * .2; T.headX = Math.sin(k * 2.2) * .05; T.spineX = .14 + Math.sin(k * .6) * .05;
        } else {
          T.shR = -.6; T.elR = -1.05; T.shRz = -.16; T.handR = .3;
          T.headX = .04 + Math.max(0, Math.sin(k * 2.6)) * .12; T.headY = Math.sin(k * .3 + id) * .08; T.spineX = -.02;
        }
      }
    } else if (pose === 'pick') {
      const w = Math.sin(k * 4.2);
      T.spineX = .52 + w * .06; T.hipL = T.hipR = -.32; T.kneeL = T.kneeR = .42; T.rig = -.06;
      T.shL = T.shR = -1.05 - w * .12; T.elL = T.elR = -.28; T.shLz = .14; T.shRz = -.14; T.headX = .3;
    } else if (pose === 'place') {
      T.spineX = .34; T.hipL = T.hipR = -.15; T.kneeL = T.kneeR = .2; T.rig = -.03;
      T.shL = T.shR = -.95; T.elL = T.elR = -.55; T.shLz = .12; T.shRz = -.12; T.headX = .3;
    } else if (pose === 'present') {
      T.shR = -1.55 + Math.sin(k * 1.4) * .18; T.shRz = .35 + Math.sin(k * .9) * .1; T.elR = -.15;
      T.shL = -.35; T.elL = -.9; T.shLz = .1;
      T.headY = Math.sin(k * .7) * .55; T.spineY = Math.sin(k * .7) * .12;
    } else if (pose === 'guard') {
      T.shL = T.shR = .04; T.elL = T.elR = -.12; T.shLz = -.05; T.shRz = .05; T.hipL = -.04; T.hipR = .04;
      T.headY = Math.sin(k * .35 + id) * .5; T.headX = -.03; T.spineX = -.02;
    } else if (pose === 'phone') {
      T.shR = -.55; T.shRz = .62; T.elR = -2.35; T.handR = -.3;
      T.shL = -.2 + Math.sin(k * 1.3) * .25; T.elL = -.5 - Math.max(0, Math.sin(k * 1.3)) * .5; T.headY = Math.sin(k * .4) * .4; T.headX = .05;
      T.hipL = Math.sin(k * .5) * .06; T.hipR = -T.hipL;
    } else {
      // standing still: small weight shifts and the head looks around
      if (carry) { T.shL = T.shR = -.78; T.elL = T.elR = -.9; T.shLz = .12; T.shRz = -.12; }
      T.hipL = Math.sin(k * .7 + id) * .05; T.hipR = -T.hipL; T.spineY = Math.sin(k * .45 + id) * .05;
      T.headY = Math.sin(k * .5 + id * 2) * .35; T.headX = Math.sin(k * .8) * .05;
    }
    return T;
  }
  function applyBody(a, T, dt, snap) {
    const P = a.mesh.userData.parts, f = snap ? 1 : 1 - Math.exp(-dt * 9);
    const v = [T.rig, T.hipL, T.hipR, T.kneeL, T.kneeR, T.spineX, T.spineY, T.shL, T.shR, T.shLz, T.shRz, T.elL, T.elR, T.headX, T.headY, T.handL, T.handR];
    JOINTS.forEach(([part, prop, ax], i) => { const o = P[part][prop]; o[ax] += (v[i] - o[ax]) * f; });
  }

  function updateAgent(a, dt) {
    if (a.kind === 'forklift') return; // driven by its pallet mover
    if (state.drillT > 0 && a.kind === 'worker') { setTask(a, 'Evacuação simulada: máquinas paradas, aguardando liberação'); applyBody(a, bodyTargets(a, 'stand', state.simT, 0), dt); return; }
    if (!a.queue.length) a.plan(a);
    const step = a.queue[0]; if (!step) return;
    if (step.task && a.task !== step.task) setTask(a, step.task);
    if (step.walk) {
      a.sitting = false;
      if (!step.walk.length) { step.after && step.after(); a.queue.shift(); return; }
      const target = step.walk[0];
      tmpV.subVectors(target, a.mesh.position); tmpV.y = 0;
      const d = tmpV.length(), v = 1.25 * dt;
      if (d <= v) { a.mesh.position.copy(target); a.mesh.position.y = 0; step.walk.shift(); }
      else {
        a.mesh.position.addScaledVector(tmpV.normalize(), v);
        a.mesh.rotation.y = lerpAngle(a.mesh.rotation.y, Math.atan2(tmpV.x, tmpV.z), Math.min(1, dt * 9));
      }
      a.walkT += dt * 7.2;
      applyBody(a, bodyTargets(a, 'walk', 0, a.walkT), dt);
      return;
    }
    let snap = false;
    if (step.t === undefined) {
      step.t = 0; step.start && step.start();
      if (step.sit) { a.mesh.position.copy(step.sit.pos); a.mesh.rotation.y = step.sit.yaw; snap = !a.sitting; a.sitting = true; }
    }
    if (step.face !== undefined) a.mesh.rotation.y = lerpAngle(a.mesh.rotation.y, step.face, Math.min(1, dt * 6));
    if (!step.until || step.until()) step.t += dt;
    applyBody(a, bodyTargets(a, step.pose || (a.sitting ? 'meet' : 'stand'), state.simT, 0), dt, snap);
    if (step.t >= step.wait) { step.end && step.end(); a.queue.shift(); }
  }
  const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
  function highlightBlink(slot) {
    const l = new THREE.LineSegments(hlGeo, new THREE.LineBasicMaterial({ color: 0x22c55e }));
    l.position.copy(slot.pos); dynamicG.add(l); setTimeout(() => dynamicG.remove(l), 2400 / state.speed);
  }
function soften(root) { const seen = new Set(); root.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { if (!m || seen.has(m) || !m.isMeshStandardMaterial || m.roughness < .2) continue; seen.add(m); m.metalness = Math.min(m.metalness, .18); m.roughness = Math.max(m.roughness, .6); } }); }
  // ---------- Conveyor flow: follow the arrows, keep distance, wait at merges, stop at the end ----------
  const FLOW_S = .62;
  function updateFlows(dt) {
    if (halted('cases')) return;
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
  const ray = new THREE.Raycaster(); ray.layers.enableAll(); ray.params.Line.threshold = .02; const ndc = new THREE.Vector2(); let downAt = null;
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
    if (h.object === boxMesh) { const it = state.inst[h.instanceId]; return it && it.filled && !it.out ? { inst: it } : null; }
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
    for (const g of state.dynPick) if (g.parent) objs.push(g);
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
    renderer.setSize(w, h); labelRenderer.setSize(w, h); post.setSize(w, h);
    persp.aspect = w / h; persp.updateProjectionMatrix(); fitCameras();
    miniRect = miniEl && getComputedStyle(miniEl).display !== 'none' && !document.body.classList.contains('clean') && !miniEl.classList.contains('folded') ? miniEl.getBoundingClientRect() : null;
  }
  addEventListener('resize', resize);
  const camMarker = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  camMarker.rotation.x = -Math.PI / 2; camMarker.position.y = 14; camMarker.layers.set(1); scene.add(camMarker);
  let paused = false;
  const mini = { rt: null, t: 99, scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1) };
  mini.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false })); mini.scene.add(mini.quad);
  mini.ring = new THREE.Mesh(new THREE.RingGeometry(.72, 1, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, toneMapped: false })); mini.scene.add(mini.ring);
  mini.dot = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0xef4444, depthTest: false, toneMapped: false })); mini.scene.add(mini.dot);
  mini.ring.renderOrder = 1; mini.dot.renderOrder = 2;
  function simulate(dt) {
    state.simT += dt;
    if (state.drillT > 0) { state.drillT = Math.max(0, state.drillT - dt); if (!state.drillT) logEvent('ok', 'Simulação de evacuação encerrada: máquinas liberadas'); }
    for (const a of state.agents) updateAgent(a, dt);
    updateFlows(dt);
    updatePFlows(dt);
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
    if (state.rollTex && !halted('cases')) state.rollTex.offset.x += Math.min(.12, BELT_SPEED * raw * state.speed / (2 * Math.PI * .036));
    for (const f of frameAnim) f(raw);
    batcher.tick(raw);
    if (atlas.dirty && performance.now() - atlas.last > 600) { atlas.dirty = false; atlas.last = performance.now(); atlas.tex.needsUpdate = true; }
    renderer.setViewport(0, 0, container.clientWidth, container.clientHeight); renderer.setScissorTest(false);
    updateAvatars();
    if (post.on) post.render(camera); else renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
    if (miniRect && miniRect.width > 0) {
      // o mapa é uma foto da planta atualizada a cada 3 s; só o marcador da câmera anda todo quadro
      const pr = renderer.getPixelRatio(), W = Math.max(1, Math.round(miniRect.width * pr)), Hh = Math.max(1, Math.round(miniRect.height * pr));
      if (!mini.rt || mini.rt.width !== W || mini.rt.height !== Hh) { if (mini.rt) mini.rt.dispose(); mini.rt = new THREE.WebGLRenderTarget(W, Hh, { type: post.rt.texture.type }); mini.quad.material.map = mini.rt.texture; mini.quad.material.needsUpdate = true; mini.t = 99; }
      mini.t += real; if (mini.dm !== state.dayMode) { mini.dm = state.dayMode; mini.t = 99; }
      if (mini.t > 3) {
        mini.t = 0; camMarker.visible = false;
        const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
        renderer.setRenderTarget(mini.rt); renderer.render(scene, miniCam); renderer.setRenderTarget(null);
        renderer.shadowMap.autoUpdate = sh; camMarker.visible = true;
      }
      const v = controls.target.clone().project(miniCam);
      mini.dot.position.set(v.x, v.y, 0); mini.dot.scale.set(10 / miniRect.width, 10 / miniRect.height, 1);
      mini.ring.position.copy(mini.dot.position); mini.ring.scale.set(16 / miniRect.width, 16 / miniRect.height, 1);
      const H = container.clientHeight;
      renderer.setScissorTest(true);
      renderer.setScissor(miniRect.left, H - miniRect.bottom, miniRect.width, miniRect.height);
      renderer.setViewport(miniRect.left, H - miniRect.bottom, miniRect.width, miniRect.height);
      renderer.render(mini.scene, mini.cam);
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
    const tm = state.tagMesh;
    state.inst.forEach((it, i) => { const show = it.filled && it.level < n && !it.out; bm.setMatrixAt(i, show ? it.m : Z); pm.setMatrixAt(i, show ? it.pm : Z); if (tm && it.lm) tm.setMatrixAt(i, show ? it.lm : Z); });
    bm.instanceMatrix.needsUpdate = true; pm.instanceMatrix.needsUpdate = true; if (tm) tm.instanceMatrix.needsUpdate = true; bm.computeBoundingSphere(); pm.computeBoundingSphere();
  }
  return {
    async init(products, opts = {}) {
      if (opts.dayMode) state.dayMode = opts.dayMode;
      build(products); initAgents(); soften(scene); flatten(scene); resize(); batcher.start();
      const v = homeView();
      if (mode === '3d') { controls.target.copy(v.target); camera.position.copy(v.target.clone().add(new THREE.Vector3(40, 210, 190))); flyTo(v.target, v.pos, null, false, 2.8); }
      else home(true);
      loop();
    },
    rebuild(products) {
      deselect(); clearHighlights(); batcher.reset();
      [...state.flows].forEach(removeFlow); state.locks = {};
      [...state.pflows].forEach(removeP);
      build(products);
      for (const a of state.agents) {
        a.queue = []; a.sitting = false;
        if (a.kind === 'worker') { a.stations = state.stations.filter(st => st.a.s.id === a.sector); if (a.stations[0]) a.mesh.position.copy(a.stations[0].pickPos); carryProduct(a, null); }
        if (a.kind === 'boss') { const s = seatOf(a); if (s) { a.mesh.position.copy(s.pos); a.mesh.rotation.y = s.yaw; } carryProduct(a, null); }
        if (a.id === 's-paula' && state.secretary) a.mesh.position.copy(state.secretary.start);
        if ((a.kind === 'staff' || a.kind === 'guard') && state.posts && state.posts[a.post]) { const p = state.posts[a.post]; a.mesh.position.copy(p.pos); a.mesh.rotation.y = p.yaw; }
        if (a.kind === 'forklift' && state.teoMesh && state.teoMesh.parent !== dynamicG) dynamicG.add(state.teoMesh);
      }
      soften(scene); flatten(scene); batcher.start();
    },
    setMode, nav, home: () => { state.follow = null; home(); },
    // clique no minimapa: leva a câmera para o ponto clicado
    goMini(cx, cy) {
      if (!miniRect || !miniRect.width) return false;
      const v = new THREE.Vector3((cx - miniRect.left) / miniRect.width * 2 - 1, -((cy - miniRect.top) / miniRect.height) * 2 + 1, 0).unproject(miniCam);
      state.follow = null; flyTo(new THREE.Vector3(v.x, controls.target.y, v.z), null); return true;
    },
    snapshot() { return renderer.domElement.toDataURL('image/png'); },
    setLevels(n) { state.levelMax = n; applyLevels(); },
    view(t, p) { state.follow = null; flyTo(new THREE.Vector3(...t), new THREE.Vector3(...p), null, true); },
    setSpeed(s) { state.speed = s; },
    advance(sec) { const n = Math.ceil(sec / .05); for (let i = 0; i < n; i++) { T += .05; simulate(.05); } return state.simT; },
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
    ship(p, qty = 1) { return shipProduct(p, qty); },
    actionsFor, runAction,
    get events() { return state.events; },
    setStopped(key, on) { state.stopped[key] = !!on; },
    setOutlines(on) { post.on = !!on; },
    get batchStats() { return batcher.stats; },
    batchDebug() { return batcher.debug(); },
    setBatching(on) { if (on) batcher.start(); else batcher.reset(); },
    pause(v) { paused = v; if (!v) clock.getDelta(); },
    refreshMini() { resize(); },
    resize, get agents() { return state.agents; }, get state() { return state; }, get camera() { return camera; }, get canvas() { return renderer.domElement; },
  };
}
