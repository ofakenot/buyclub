// Galpão 3D da Buy Club: setores, prateleiras, caixas por produto, esteira,
// empilhadeira e equipe trabalhando o tempo todo.
import * as THREE from './vendor/three-bundle.min.js';

const BAY_L = 2.7, LEVELS = 4, PER_LEVEL = 3, SLOTS_PER_BAY = LEVELS * PER_LEVEL;
const LEVEL_H = 0.95, RACK_D = 1.1, AISLE = 2.5, ROW_PITCH = RACK_D + AISLE;
const RACK_FRONT_Z = -1, CORR_Z = 2.2, DROP_Z = 4.35, BELT_Z = 5.25, BELT_Y = 0.86;
const REPL_Z = 8.4, LANE_Z = 10.6, FLOOR_TEXT_Z = 14.2;
const CARDBOARD = 0xc79a62;

export const SECTORS = [
  { id: 'pep', name: 'Peptídeos', color: '#2563eb' },
  { id: 'kor', name: 'Coreanos', color: '#db2777' },
  { id: 'cos', name: 'Cosméticos', color: '#16a34a' },
  { id: 'perf', name: 'Perfumes', color: '#9333ea' },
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

// ---------- People ----------
function makePerson(shirt, opts = {}) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: opts.skin || 0xe0b48c, roughness: .8 });
  const shirtM = new THREE.MeshStandardMaterial({ color: shirt, roughness: .7 });
  const pants = new THREE.MeshStandardMaterial({ color: opts.pants || 0x1f2937, roughness: .8 });
  const vest = new THREE.MeshStandardMaterial({ color: opts.vest || 0xfacc15, roughness: .6 });
  const mk = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; return m; };
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-.1, .82, 0); legR.position.set(.1, .82, 0);
  legL.add(mk(new THREE.BoxGeometry(.14, .8, .16), pants, -.4)); legR.add(mk(new THREE.BoxGeometry(.14, .8, .16), pants, -.4));
  const torso = mk(new THREE.BoxGeometry(.42, .6, .24), shirtM, 1.13);
  const vestM = mk(new THREE.BoxGeometry(.44, .36, .26), opts.boss ? shirtM : vest, 1.2);
  const head = mk(new THREE.SphereGeometry(.15, 16, 12), skin, 1.6);
  const hat = opts.boss ? null : mk(new THREE.SphereGeometry(.16, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: opts.helmet || 0xf8fafc }), 1.64);
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-.27, 1.38, 0); armR.position.set(.27, 1.38, 0);
  armL.add(mk(new THREE.BoxGeometry(.11, .55, .12), shirtM, -.27)); armR.add(mk(new THREE.BoxGeometry(.11, .55, .12), shirtM, -.27));
  g.add(legL, legR, torso, vestM, head, armL, armR); if (hat) g.add(hat);
  if (opts.tablet) { const t = mk(new THREE.BoxGeometry(.22, .3, .02), new THREE.MeshStandardMaterial({ color: 0x111827 }), 1.12); t.position.z = .22; t.rotation.x = -.6; g.add(t); }
  const carry = new THREE.Group(); carry.position.set(0, 1.1, .32); carry.visible = false; g.add(carry);
  g.userData.parts = { legL, legR, armL, armR, carry, head };
  return g;
}

function makeForklift(color = 0xf59e0b) {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color, roughness: .5, metalness: .1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: .7 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  add(new THREE.BoxGeometry(1.1, .7, 1.6), body, 0, .55, -.1);
  add(new THREE.BoxGeometry(1.0, .5, .5), dark, 0, .75, -.75); // counterweight
  for (const [x, z] of [[-.55, .45], [.55, .45], [-.55, -.6], [.55, -.6]]) { const w = add(new THREE.CylinderGeometry(.24, .24, .2, 16), dark, x, .24, z); w.rotation.z = Math.PI / 2; }
  // cage
  for (const [x, z] of [[-.48, .45], [.48, .45], [-.48, -.55], [.48, -.55]]) add(new THREE.BoxGeometry(.06, 1.1, .06), dark, x, 1.45, z);
  add(new THREE.BoxGeometry(1.05, .06, 1.1), dark, 0, 2.0, -.05);
  // mast + forks
  add(new THREE.BoxGeometry(.1, 2.2, .1), dark, -.36, 1.1, .86); add(new THREE.BoxGeometry(.1, 2.2, .1), dark, .36, 1.1, .86);
  const forks = new THREE.Group(); forks.position.set(0, .18, 0.95); g.add(forks);
  const fm = new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: .4, roughness: .4 });
  [-.25, .25].forEach(x => { const f = new THREE.Mesh(new THREE.BoxGeometry(.1, .05, 1.0), fm); f.position.set(x, 0, .5); forks.add(f); });
  const load = new THREE.Group(); load.position.set(0, .05, .55); load.visible = false; forks.add(load);
  load.add(makePalletStack(2));
  const driver = makePerson(0xea580c, { helmet: 0xfacc15 }); driver.scale.setScalar(.85); driver.position.set(0, .45, -.25); g.add(driver);
  g.userData.parts = { forks, load, driver };
  return g;
}

let sharedCard;
function cardboardMat() { return sharedCard || (sharedCard = new THREE.MeshStandardMaterial({ color: CARDBOARD, roughness: .9 })); }
function makePalletStack(layers = 2) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0xa47148, roughness: .9 });
  const p = new THREE.Mesh(new THREE.BoxGeometry(1.0, .12, 1.0), wood); p.position.y = .06; p.castShadow = true; g.add(p);
  const bx = new THREE.BoxGeometry(.46, .36, .46);
  for (let l = 0; l < layers; l++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const b = new THREE.Mesh(bx, cardboardMat()); b.position.set(-.24 + i * .48, .12 + .18 + l * .37, -.24 + j * .48); b.castShadow = true; g.add(b);
  }
  return g;
}

function makeTruck(text = 'BUY CLUB') {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: .5 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: .5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: .7 });
  const side = canvasTex(1024, 256, (g2, W, H) => {
    g2.fillStyle = '#f8fafc'; g2.fillRect(0, 0, W, H);
    g2.fillStyle = '#0f172a'; g2.font = '800 120px Arial'; g2.textBaseline = 'middle'; g2.textAlign = 'center'; g2.fillText(text, W / 2, H / 2 - 10);
    g2.fillStyle = '#2563eb'; g2.fillRect(0, H - 34, W, 34);
  });
  const sideM = new THREE.MeshStandardMaterial({ map: side, roughness: .5 });
  const trailer = new THREE.Mesh(new THREE.BoxGeometry(7.5, 2.7, 2.5), [white, white, white, white, sideM, sideM]);
  trailer.position.set(0, 1.85, 0); trailer.castShadow = true; g.add(trailer);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.2, 2.4), blue); cab.position.set(-4.9, 1.6, 0); cab.castShadow = true; g.add(cab);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(.05, .9, 2.0), new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: .1, metalness: .3 })); glass.position.set(-5.92, 2.0, 0); g.add(glass);
  for (const x of [-4.8, 1.8, 3.0]) for (const z of [-1.1, 1.1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.48, .48, .35, 18), dark); w.rotation.x = Math.PI / 2; w.position.set(x, .48, z); g.add(w); }
  return g;
}

// ================= Main =================
export function createWarehouse({ container, labelsEl, miniEl, onSelect, onAgents, onStats }) {
  const isMobile = matchMedia('(max-width: 760px)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.75 : 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = !isMobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setScissorTest(false);
  container.appendChild(renderer.domElement);

  const labelRenderer = new THREE.CSS2DRenderer({ element: labelsEl });
  labelRenderer.setSize(container.clientWidth, container.clientHeight);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe8edf1);
  scene.fog = new THREE.Fog(0xe8edf1, 120, 260);

  const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.6); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-30, 60, 40); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = .02;
  scene.add(sun); scene.add(sun.target);

  const persp = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, .5, 600);
  const ortho = new THREE.OrthographicCamera(-50, 50, 30, -30, .1, 400);
  ortho.up.set(0, 0, -1);
  const miniCam = new THREE.OrthographicCamera(-50, 50, 30, -30, .1, 400);
  miniCam.up.set(0, 0, -1); miniCam.layers.enable(1);
  let camera = persp, mode = '3d';
  let controls = new THREE.OrbitControls(persp, renderer.domElement);
  setupControls(controls);
  function setupControls(c) {
    c.enableDamping = true; c.dampingFactor = .08; c.maxPolarAngle = Math.PI * .47; c.minDistance = 4; c.maxDistance = 160;
    c.zoomToCursor = true; c.screenSpacePanning = false;
  }

  const world = new THREE.Group(); scene.add(world);
  const staticG = new THREE.Group(); world.add(staticG);
  const dynamicG = new THREE.Group(); world.add(dynamicG);

  const state = {
    products: [], bySector: {}, slots: new Map(), boxes: [], bounds: null, sectorInfo: {},
    beltBoxes: [], agents: [], speed: 1, selected: null, highlights: [], beltStart: 0, beltEnd: 0,
    shipDock: null, inbound: null, frontMats: new Map(), shipped: 0, picked: 0, restocked: 0,
  };

  // ---------- Build ----------
  function clearGroup(g) {
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    while (g.children.length) g.remove(g.children[0]);
  }

  function build(products) {
    clearGroup(staticG);
    state.products = products; state.slots.clear(); state.boxes = []; state.sectorInfo = {}; state.frontMats.clear();
    state.bySector = Object.fromEntries(SECTORS.map(s => [s.id, products.filter(p => p.sector === s.id).sort((a, b) => (a.brand || '').localeCompare(b.brand || '', 'pt') || a.name.localeCompare(b.name, 'pt'))]));

    let x = 0;
    const rackParts = [];
    for (const s of SECTORS) {
      const list = state.bySector[s.id];
      const bays = Math.max(1, Math.ceil(list.length / SLOTS_PER_BAY));
      const rows = Math.max(1, Math.min(bays, Math.max(2, Math.ceil(bays / 5))));
      const perRow = Math.ceil(bays / rows);
      const x0 = x, width = rows * ROW_PITCH + 1.2;
      const info = { sector: s, x0, x1: x0 + width, cx: x0 + width / 2, rows, perRow, aisles: [], depth: perRow * BAY_L };
      state.sectorInfo[s.id] = info;
      let bayIdx = 0, slot = 0;
      for (let r = 0; r < rows; r++) {
        const rackX = x0 + .9 + r * ROW_PITCH + RACK_D / 2;
        const aisleX = rackX + RACK_D / 2 + AISLE / 2;
        info.aisles.push(aisleX);
        for (let b = 0; b < perRow; b++, bayIdx++) {
          const zc = RACK_FRONT_Z - BAY_L * (b + .5);
          const bayBrands = [...new Set(list.slice(slot, slot + SLOTS_PER_BAY).map(p => p.brand))];
          rackParts.push({ x: rackX, z: zc, brands: bayBrands, code: `${s.name[0]}${r + 1}-${b + 1}` });
          for (let l = 0; l < LEVELS; l++) for (let j = 0; j < PER_LEVEL; j++) {
            const p = list[slot++]; if (!p) continue;
            const pos = new THREE.Vector3(rackX + .1, .17 + l * LEVEL_H + .31, zc + (j - 1) * .86);
            state.slots.set(p.id, { pos, aisleX, z: pos.z, level: l, sector: s.id, rackX });
          }
        }
      }
      x += width + 3.2;
    }
    const totalW = x - 3.2;
    const minX = -2, maxX = totalW + 2;
    const maxDepth = Math.max(...Object.values(state.sectorInfo).map(i => i.depth));
    state.beltStart = minX - 1; state.beltEnd = maxX + 5;
    const fx0 = minX - 17, fx1 = state.beltEnd + 17, fz0 = RACK_FRONT_Z - maxDepth - 7, fz1 = FLOOR_TEXT_Z + 7;
    state.bounds = { x0: fx0, x1: fx1, z0: fz0, z1: fz1, cx: (fx0 + fx1) / 2, cz: (fz0 + fz1) / 2, w: fx1 - fx0, d: fz1 - fz0 };
    state.content = { x0: minX - 13, x1: state.beltEnd + 11, z0: RACK_FRONT_Z - maxDepth - 1, z1: FLOOR_TEXT_Z + 1 };

    // floor
    const grid = canvasTex(512, 512, (g, W, H) => {
      g.fillStyle = '#eef2f5'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(100,116,139,.16)'; g.lineWidth = 1;
      for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * W / 4 + .5, 0); g.lineTo(i * W / 4 + .5, H); g.stroke(); g.beginPath(); g.moveTo(0, i * H / 4 + .5); g.lineTo(W, i * H / 4 + .5); g.stroke(); }
      g.strokeStyle = 'rgba(100,116,139,.32)'; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, H - 2);
    }, { repeat: [state.bounds.w / 8, state.bounds.d / 8] });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(state.bounds.w, state.bounds.d), new THREE.MeshStandardMaterial({ map: grid, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(state.bounds.cx, 0, state.bounds.cz); floor.receiveShadow = true; staticG.add(floor);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshBasicMaterial({ color: 0xe2e8ee }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -.02; staticG.add(ground);

    // perimeter line + axis bubbles
    const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(state.bounds.w - 1, .01, state.bounds.d - 1)), new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: .55 }));
    outline.position.set(state.bounds.cx, .02, state.bounds.cz); staticG.add(outline);
    const nAx = Math.floor(state.bounds.w / 10);
    for (let i = 0; i <= nAx; i++) {
      const lbl = textPlane(String(i + 1), { w: 1.6, h: 1.6, size: 300, color: '#64748b', spacing: 0 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(.7, .78, 32), new THREE.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: .7 }));
      ring.rotation.x = -Math.PI / 2;
      const px = state.bounds.x0 + 1.5 + i * ((state.bounds.w - 3) / nAx);
      for (const z of [state.bounds.z0 - 1.2, state.bounds.z1 + 1.2]) { const a = lbl.clone(); a.position.set(px, .03, z); const r = ring.clone(); r.position.set(px, .03, z); staticG.add(a, r); }
    }
    const dash = new THREE.LineDashedMaterial({ color: 0x64748b, dashSize: 1, gapSize: .8, transparent: true, opacity: .55 });
    const addLine = (pts) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(p[0], .03, p[1]))), dash); l.computeLineDistances(); staticG.add(l); };
    addLine([[fx0 + 2, LANE_Z - 1.4], [fx1 - 2, LANE_Z - 1.4]]); addLine([[fx0 + 2, LANE_Z + 1.4], [fx1 - 2, LANE_Z + 1.4]]);
    addLine([[minX, CORR_Z + 1.1], [maxX, CORR_Z + 1.1]]);

    // sectors: floor tint, painted name, racks, boxes
    for (const s of SECTORS) {
      const info = state.sectorInfo[s.id];
      const zoneD = info.depth + 2.2;
      const tint = new THREE.Mesh(new THREE.PlaneGeometry(info.x1 - info.x0, zoneD), new THREE.MeshBasicMaterial({ color: s.color, transparent: true, opacity: .07, depthWrite: false }));
      tint.rotation.x = -Math.PI / 2; tint.position.set(info.cx, .01, RACK_FRONT_Z + 1 - zoneD / 2); staticG.add(tint);
      const border = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(info.x1 - info.x0, zoneD)), new THREE.LineBasicMaterial({ color: s.color, transparent: true, opacity: .6 }));
      border.rotation.x = -Math.PI / 2; border.position.copy(tint.position); border.position.y = .02; staticG.add(border);
      const name = textPlane(s.name.toUpperCase(), { w: Math.max(8, info.x1 - info.x0 + 2), h: 2.6, color: s.color, size: 190, spacing: 24 });
      name.position.set(info.cx, .03, FLOOR_TEXT_Z); staticG.add(name);
      const back = textPlane(s.name.toUpperCase(), { w: Math.max(6, info.x1 - info.x0), h: 1.6, color: '#475569', size: 150, spacing: 20, alpha: .55 });
      back.position.set(info.cx, .03, RACK_FRONT_Z - info.depth - 2.2); staticG.add(back);
      // replenishment area
      const rep = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.8), new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: .35 }));
      rep.rotation.x = -Math.PI / 2; rep.position.set(info.cx, .015, REPL_Z); staticG.add(rep);
      info.repl = new THREE.Vector3(info.cx, 0, REPL_Z);
      info.drop = new THREE.Vector3(info.cx, 0, DROP_Z);
      const stack = makePalletStack(1); stack.position.set(info.cx + 1.6, 0, REPL_Z); staticG.add(stack);
    }

    // racks via instancing
    const upG = new THREE.BoxGeometry(.08, LEVELS * LEVEL_H + .35, .08);
    const beamG = new THREE.BoxGeometry(.07, .1, BAY_L);
    const deckG = new THREE.BoxGeometry(RACK_D, .035, BAY_L - .06);
    const upM = new THREE.InstancedMesh(upG, new THREE.MeshStandardMaterial({ color: 0x2f5fb3, roughness: .5, metalness: .2 }), rackParts.length * 4);
    const beamM = new THREE.InstancedMesh(beamG, new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: .5, metalness: .1 }), rackParts.length * LEVELS * 2);
    const deckM = new THREE.InstancedMesh(deckG, new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: .8 }), rackParts.length * LEVELS);
    const mtx = new THREE.Matrix4(); let iu = 0, ib = 0, id = 0;
    for (const r of rackParts) {
      for (const dx of [-RACK_D / 2, RACK_D / 2]) for (const dz of [-BAY_L / 2, BAY_L / 2]) { mtx.makeTranslation(r.x + dx, (LEVELS * LEVEL_H + .35) / 2, r.z + dz); upM.setMatrixAt(iu++, mtx); }
      for (let l = 0; l < LEVELS; l++) {
        const y = .15 + l * LEVEL_H;
        for (const dx of [-RACK_D / 2, RACK_D / 2]) { mtx.makeTranslation(r.x + dx, y, r.z); beamM.setMatrixAt(ib++, mtx); }
        mtx.makeTranslation(r.x, y + .05, r.z); deckM.setMatrixAt(id++, mtx);
      }
    }
    [upM, beamM, deckM].forEach(m => { m.castShadow = true; m.receiveShadow = true; staticG.add(m); });

    // boxes
    const boxGeo = new THREE.BoxGeometry(.72, .62, .78);
    const card = cardboardMat();
    const sectorById = Object.fromEntries(SECTORS.map(s => [s.id, s]));
    const brandFirst = new Map();
    for (const p of products) {
      const slot = state.slots.get(p.id); if (!slot) continue;
      const mat = frontMaterial(p, sectorById[p.sector]);
      const box = new THREE.Mesh(boxGeo, [mat, card, card, card, card, card]);
      box.position.copy(slot.pos); box.castShadow = true; box.receiveShadow = true;
      box.userData = { product: p, kind: 'box' };
      staticG.add(box); state.boxes.push(box); slot.mesh = box;
      const key = p.sector + '|' + p.brand;
      if (!brandFirst.has(key)) brandFirst.set(key, slot);
    }
    // brand signs on top of each bay (facing the aisle)
    for (const r of rackParts) {
      if (!r.brands.length) continue;
      const txt = r.brands.join(' · ').toUpperCase();
      const tex = canvasTex(1024, 170, (g, W, H) => {
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
        g.fillStyle = '#0f172a'; g.fillRect(0, 0, 150, H);
        g.fillStyle = '#fff'; g.font = '800 64px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(r.code, 75, H / 2);
        let fs = 86; g.font = `800 ${fs}px Arial`;
        while (g.measureText(txt).width > W - 190 && fs > 30) { fs -= 4; g.font = `800 ${fs}px Arial`; }
        g.fillStyle = '#0f172a'; g.textAlign = 'left'; g.fillText(txt, 170, H / 2 + 3);
      });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(BAY_L - .1, (BAY_L - .1) * 170 / 1024), new THREE.MeshBasicMaterial({ map: tex }));
      sign.rotation.y = Math.PI / 2;
      sign.position.set(r.x + RACK_D / 2 + .05, LEVELS * LEVEL_H + .15, r.z);
      staticG.add(sign);
    }

    // conveyor
    const len = state.beltEnd - state.beltStart, bx = (state.beltStart + state.beltEnd) / 2;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(len, .18, 1.05), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: .4, roughness: .4 }));
    frame.position.set(bx, BELT_Y - .12, BELT_Z); frame.castShadow = true; frame.receiveShadow = true; staticG.add(frame);
    state.beltTex = canvasTex(64, 64, (g, W, H) => { g.fillStyle = '#334155'; g.fillRect(0, 0, W, H); g.fillStyle = '#475569'; g.fillRect(0, 0, 10, H); }, { repeat: [len * 3, 1] });
    const belt = new THREE.Mesh(new THREE.BoxGeometry(len, .03, .9), new THREE.MeshStandardMaterial({ map: state.beltTex, roughness: .9 }));
    belt.position.set(bx, BELT_Y, BELT_Z); belt.receiveShadow = true; staticG.add(belt);
    const legG = new THREE.BoxGeometry(.08, BELT_Y - .2, .08), legMat = new THREE.MeshStandardMaterial({ color: 0x64748b });
    for (let lx = state.beltStart + .5; lx < state.beltEnd; lx += 2.4) for (const dz of [-.45, .45]) { const l = new THREE.Mesh(legG, legMat); l.position.set(lx, (BELT_Y - .2) / 2, BELT_Z + dz); staticG.add(l); }
    const rail = new THREE.MeshStandardMaterial({ color: 0xfacc15 });
    for (const dz of [-.53, .53]) { const r = new THREE.Mesh(new THREE.BoxGeometry(len, .08, .04), rail); r.position.set(bx, BELT_Y + .07, BELT_Z + dz); staticG.add(r); }
    const lbl = textPlane('ESTEIRA DE SEPARAÇÃO  →  EXPEDIÇÃO', { w: 16, h: 1.1, size: 110, color: '#475569', spacing: 10, alpha: .7 });
    lbl.position.set(bx, .03, BELT_Z + 1.4); staticG.add(lbl);

    // shipping (right) and receiving (left)
    const shipX = state.beltEnd + 8;
    state.shipDock = [new THREE.Vector3(shipX, 0, BELT_Z - 3.2), new THREE.Vector3(shipX, 0, BELT_Z + 3.2)];
    for (const [i, p] of state.shipDock.entries()) {
      const t = makeTruck('BUY CLUB'); t.rotation.y = Math.PI; t.position.set(p.x + 5, 0, p.z); staticG.add(t);
      stripes(p.x, p.z, 3.4, 3.0);
      const n = textPlane(`DOCA 0${i + 1}`, { w: 4, h: .9, size: 120, color: '#334155', alpha: .8 }); n.position.set(p.x - 2.6, .03, p.z); staticG.add(n);
    }
    const shipTable = new THREE.Mesh(new THREE.BoxGeometry(2.4, .85, 2.2), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: .6 }));
    shipTable.position.set(state.beltEnd + 1.4, .43, BELT_Z); shipTable.castShadow = true; staticG.add(shipTable);
    const st = textPlane('EXPEDIÇÃO', { w: 12, h: 2.4, size: 190, color: '#0f172a', spacing: 26, alpha: .75 }); st.position.set(shipX - 1, .03, FLOOR_TEXT_Z); staticG.add(st);

    const inX = minX - 12;
    state.inbound = [new THREE.Vector3(inX + 3, 0, LANE_Z - 3), new THREE.Vector3(inX + 3, 0, LANE_Z + 3)];
    for (const p of state.inbound) {
      const t = makeTruck('BUY CLUB'); t.position.set(p.x - 9, 0, p.z); staticG.add(t);
      stripes(p.x - 4.2, p.z, 3.4, 3.0);
      for (let k = 0; k < 3; k++) { const s = makePalletStack(2); s.position.set(p.x + 1.4 + k * 1.2, 0, p.z - 1.6); staticG.add(s); }
    }
    const rt = textPlane('RECEBIMENTO', { w: 12, h: 2.4, size: 190, color: '#0f172a', spacing: 26, alpha: .75 }); rt.position.set(inX + 1, .03, FLOOR_TEXT_Z); staticG.add(rt);
    const title = textPlane('BUY CLUB · CENTRO DE DISTRIBUIÇÃO', { w: 34, h: 2.4, size: 170, color: '#334155', spacing: 18, alpha: .55 });
    title.position.set((minX + maxX) / 2, .03, state.bounds.z0 + 2.6); staticG.add(title);

    // offices (control room / lockers)
    const room = (x, z, w, d, label) => {
      const g = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, d)), new THREE.LineBasicMaterial({ color: 0x334155 }));
      g.rotation.x = -Math.PI / 2; g.position.set(x, .03, z); staticG.add(g);
      const t = textPlane(label, { w: w - .6, h: .9, size: 110, color: '#334155', spacing: 6 }); t.position.set(x, .04, z); staticG.add(t);
      const desk = new THREE.Mesh(new THREE.BoxGeometry(w * .5, .75, .7), new THREE.MeshStandardMaterial({ color: 0xffffff })); desk.position.set(x, .38, z - d / 4); desk.castShadow = true; staticG.add(desk);
    };
    room(shipX - 2, state.bounds.z0 + 6, 7, 5, 'SALA DE CONTROLE');
    room(inX + 2, state.bounds.z0 + 6, 7, 5, 'ESCRITÓRIO CW · IK');

    // sun covers bounds
    const sc = sun.shadow.camera; const half = Math.max(state.bounds.w, state.bounds.d) / 2 + 4;
    sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 1; sc.far = 220; sc.updateProjectionMatrix();
    sun.target.position.set(state.bounds.cx, 0, state.bounds.cz); sun.position.set(state.bounds.cx - 30, 70, state.bounds.cz + 40);

    fitCameras();
  }

  function stripes(x, z, w, d) {
    const tex = canvasTex(128, 128, (g, W, H) => { g.fillStyle = '#facc15'; g.fillRect(0, 0, W, H); g.fillStyle = '#111827'; for (let i = -W; i < W * 2; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 - H, H); g.lineTo(i - H, H); g.fill(); } }, { repeat: [w / 1.5, d / 1.5] });
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .55 }));
    frame.rotation.x = -Math.PI / 2; frame.position.set(x, .012, z); staticG.add(frame);
  }

  function frontMaterial(p, sector) {
    if (state.frontMats.has(p.id)) return state.frontMats.get(p.id);
    const tex = canvasTex(256, 224, (g, W, H) => drawBoxFront(g, W, H, p, sector, null));
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .85 });
    state.frontMats.set(p.id, mat);
    queueImage(imageUrl(p.image, 200), img => {
      if (!img) return;
      const c = tex.userData.canvas; drawBoxFront(c.getContext('2d'), c.width, c.height, p, sector, img); tex.needsUpdate = true;
    });
    return mat;
  }

  // ---------- Cameras ----------
  const tw = { active: false };
  function fitCameras() {
    const b = state.bounds; if (!b) return;
    const aspect = container.clientWidth / container.clientHeight;
    const halfW = b.w / 2 + 2, halfD = b.d / 2 + 2;
    const hw = Math.max(halfW, halfD * aspect), hd = hw / aspect;
    ortho.left = -hw; ortho.right = hw; ortho.top = hd; ortho.bottom = -hd; ortho.updateProjectionMatrix();
    const miniAspect = miniEl ? miniEl.clientWidth / Math.max(1, miniEl.clientHeight) : 1.5;
    const mw = Math.max(halfW, halfD * miniAspect), md = mw / miniAspect;
    miniCam.left = -mw; miniCam.right = mw; miniCam.top = md; miniCam.bottom = -md; miniCam.updateProjectionMatrix();
    miniCam.position.set(b.cx, 100, b.cz); miniCam.lookAt(b.cx, 0, b.cz);
  }
  function home(instant) {
    const c = state.content;
    const cw = c.x1 - c.x0, cd = c.z1 - c.z0;
    const target = new THREE.Vector3((c.x0 + c.x1) / 2, 0, (c.z0 + c.z1) / 2);
    if (mode === '2d') { flyTo(target, null, 1, instant); return; }
    const aspect = container.clientWidth / container.clientHeight;
    let pos;
    if (aspect < .9) {
      const dist = Math.max(cw * .95, cd * 1.6);
      pos = target.clone().add(new THREE.Vector3(dist * .62, dist * .78, dist * .3));
    } else {
      const dist = Math.max(cw * .9, cd * 1.6); target.x -= cw * .06;
      pos = target.clone().add(new THREE.Vector3(-dist * .18, dist * .62, dist * .66));
    }
    flyTo(target, pos, null, instant);
  }
  function flyTo(target, pos, zoom, instant) {
    if (mode === '2d') {
      pos = new THREE.Vector3(target.x, 100, target.z);
      if (instant) { controls.target.copy(target); ortho.position.copy(pos); if (zoom) { ortho.zoom = zoom; ortho.updateProjectionMatrix(); } return; }
    }
    if (!pos) { const off = camera.position.clone().sub(controls.target); pos = target.clone().add(off); }
    if (instant) { controls.target.copy(target); camera.position.copy(pos); return; }
    Object.assign(tw, { active: true, t: 0, fromT: controls.target.clone(), toT: target.clone(), fromP: camera.position.clone(), toP: pos.clone(), fromZ: ortho.zoom, toZ: zoom || ortho.zoom });
  }
  function focusPoint(p, closeness = 1) {
    if (mode === '2d') { flyTo(new THREE.Vector3(p.x, 0, p.z), null, 3.2 * closeness); return; }
    const t = new THREE.Vector3(p.x, 1.2, p.z);
    const pos = t.clone().add(new THREE.Vector3(9 / closeness, 6 / closeness, 6 / closeness));
    flyTo(t, pos);
  }

  function setMode(m) {
    if (m === mode) return;
    mode = m;
    controls.dispose();
    if (m === '2d') {
      camera = ortho;
      ortho.position.set(controls.target.x, 100, controls.target.z); ortho.zoom = 1; ortho.updateProjectionMatrix();
      controls = new THREE.OrbitControls(ortho, renderer.domElement);
      setupControls(controls); controls.enableRotate = false; controls.screenSpacePanning = true; controls.minZoom = .6; controls.maxZoom = 12;
      controls.target.set(state.bounds.cx, 0, state.bounds.cz);
      ortho.position.set(state.bounds.cx, 100, state.bounds.cz); ortho.lookAt(controls.target);
      controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
      controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
    } else {
      camera = persp;
      controls = new THREE.OrbitControls(persp, renderer.domElement);
      setupControls(controls);
      home(true);
    }
    controls.update();
  }

  function nav(cmd) {
    const off = camera.position.clone().sub(controls.target);
    const fwd = new THREE.Vector3(-off.x, 0, -off.z).normalize(); if (mode === '2d') fwd.set(0, 0, -1);
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const step = mode === '2d' ? 8 / ortho.zoom : Math.max(4, off.length() * .18);
    const t = controls.target.clone();
    switch (cmd) {
      case 'home': home(); return;
      case 'in': if (mode === '2d') { flyTo(t, null, Math.min(12, ortho.zoom * 1.4)); } else flyTo(t, t.clone().add(off.multiplyScalar(.7))); return;
      case 'out': if (mode === '2d') { flyTo(t, null, Math.max(.6, ortho.zoom / 1.4)); } else flyTo(t, t.clone().add(off.multiplyScalar(1.4))); return;
      case 'rotl': case 'rotr': { if (mode === '2d') return; const a = cmd === 'rotl' ? .45 : -.45; off.applyAxisAngle(new THREE.Vector3(0, 1, 0), a); flyTo(t, t.clone().add(off)); return; }
      case 'left': t.addScaledVector(right, -step); break;
      case 'right': t.addScaledVector(right, step); break;
      case 'up': t.addScaledVector(fwd, step); break;
      case 'down': t.addScaledVector(fwd, -step); break;
    }
    flyTo(t, mode === '2d' ? null : t.clone().add(off));
  }

  // ---------- Selection / highlights ----------
  const selBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.86, .76, .92)), new THREE.LineBasicMaterial({ color: 0x2563eb }));
  selBox.visible = false; dynamicG.add(selBox);
  const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(.8, .7, .86));
  const hlMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: .95 });
  function clearHighlights() { state.highlights.forEach(h => dynamicG.remove(h)); state.highlights = []; }
  function highlight(ids) {
    clearHighlights();
    for (const id of ids) { const s = state.slots.get(id); if (!s) continue; const l = new THREE.LineSegments(hlGeo, hlMat); l.position.copy(s.pos); dynamicG.add(l); state.highlights.push(l); }
  }
  function selectProduct(id, fly = true) {
    const s = state.slots.get(id); if (!s) return;
    selBox.position.copy(s.pos); selBox.visible = true; state.selected = { kind: 'box', id };
    if (fly) focusPoint(s.pos, 1.15);
    onSelect && onSelect({ kind: 'product', product: s.mesh.userData.product });
  }
  function deselect() { selBox.visible = false; state.selected = null; }

  // ---------- Agents ----------
  const tmpV = new THREE.Vector3();
  function route(from, to, laneZ = CORR_Z) {
    const pts = [];
    const inRacks = v => v.z < RACK_FRONT_Z + .6;
    if (inRacks(from) && inRacks(to) && Math.abs(from.x - to.x) < .05) return [to.clone()];
    if (Math.abs(from.z - laneZ) > .05) pts.push(new THREE.Vector3(from.x, 0, laneZ));
    pts.push(new THREE.Vector3(to.x, 0, laneZ));
    pts.push(to.clone());
    return pts;
  }
  function label(agent) {
    const el = document.createElement('div'); el.className = 'lbl';
    el.innerHTML = `<i style="background:${agent.color}">${agent.initials}</i><span>${agent.name}</span><small></small>`;
    const obj = new THREE.CSS2DObject(el); obj.position.set(0, agent.kind === 'forklift' ? 2.6 : 2.05, 0);
    agent.mesh.add(obj); agent.labelEl = el.querySelector('small'); agent.labelObj = obj;
  }
  function addAgent(a) {
    a.mesh.position.copy(a.start); a.mesh.traverse(o => { if (o.isMesh) o.userData.agent = a; });
    dynamicG.add(a.mesh); label(a); a.queue = []; a.task = 'Começando o turno'; a.walkT = Math.random() * 10;
    state.agents.push(a);
  }
  function setTask(a, t) { a.task = t; if (a.labelEl) a.labelEl.textContent = t; }

  function carryProduct(a, p) {
    const c = a.mesh.userData.parts.carry; c.clear();
    if (p) { const s = SECTORS.find(x => x.id === p.sector); const b = new THREE.Mesh(new THREE.BoxGeometry(.42, .36, .42), [frontMaterial(p, s), cardboardMat(), cardboardMat(), cardboardMat(), cardboardMat(), cardboardMat()]); b.rotation.y = -Math.PI / 2; b.castShadow = true; c.add(b); }
    c.visible = !!p;
  }

  function spawnBelt(p, x, special) {
    const s = SECTORS.find(q => q.id === p.sector);
    const m = new THREE.Mesh(new THREE.BoxGeometry(.5, .42, .5), [cardboardMat(), cardboardMat(), cardboardMat(), cardboardMat(), frontMaterial(p, s), cardboardMat()]);
    m.position.set(x, BELT_Y + .23, BELT_Z); m.castShadow = true; m.userData = { product: p, kind: 'belt' };
    dynamicG.add(m);
    const item = { mesh: m, product: p, stage: 0, dock: state.shipDock[Math.random() < .5 ? 0 : 1] };
    if (special) { const ring = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.6, .52, .6)), new THREE.LineBasicMaterial({ color: 0x22c55e })); m.add(ring); }
    state.beltBoxes.push(item);
    if (state.beltBoxes.length > 70) { const old = state.beltBoxes.shift(); dynamicG.remove(old.mesh); }
  }

  const rnd = arr => arr[Math.floor(Math.random() * arr.length)];

  function planWorker(a) {
    const list = state.bySector[a.sector] || [];
    const info = state.sectorInfo[a.sector];
    if (!list.length || !info) { a.queue.push({ walk: route(a.mesh.position, info ? info.drop : a.start) }, { wait: 3, task: 'Organizando o setor' }); return; }
    const p = rnd(list); const slot = state.slots.get(p.id);
    const stand = new THREE.Vector3(slot.aisleX - .45, 0, slot.z);
    a.queue.push(
      { walk: route(a.mesh.position, stand), task: `Indo até ${p.brand}` },
      { wait: 2.2, task: `Separando ${shortName(p.name)}`, face: Math.PI * 1.5, start: () => { highlightBlink(slot); }, end: () => { carryProduct(a, p); state.picked++; } },
      { walk: route(stand, info.drop), task: 'Levando para a esteira' },
      { wait: .9, task: 'Colocando na esteira', face: 0, end: () => { carryProduct(a, null); spawnBelt(p, info.drop.x); } },
    );
  }
  function planBoss(a) {
    if (a.id === 'CW') {
      a.cycle = (a.cycle || 0) + 1;
      const s = SECTORS[a.cycle % SECTORS.length]; const info = state.sectorInfo[s.id];
      const aisle = rnd(info.aisles); const z = RACK_FRONT_Z - Math.random() * (info.depth - 1) - .5;
      const p = new THREE.Vector3(aisle, 0, z);
      a.queue.push(
        { walk: route(a.mesh.position, p), task: `Indo inspecionar ${s.name}` },
        { wait: 3.2, task: `Inspecionando ${s.name}`, face: Math.PI * 1.5 },
        { walk: route(p, new THREE.Vector3(info.cx + 1.5, 0, CORR_Z)), task: 'Conferindo metas no tablet' },
        { wait: 2.2, task: 'Conferindo metas no tablet', face: 0 },
      );
    } else {
      const end = new THREE.Vector3(state.beltEnd + 1.4, 0, BELT_Z - 1.6);
      const dock = rnd(state.shipDock).clone().add(new THREE.Vector3(1.6, 0, 0));
      a.queue.push(
        { walk: route(a.mesh.position, end, BELT_Z - 1.6), task: 'Conferindo pedidos na expedição' },
        { wait: 3, task: 'Conferindo pedidos na expedição', face: Math.PI / 2 },
        { walk: route(end, dock, BELT_Z - 1.6), task: 'Liberando caminhão' },
        { wait: 2.4, task: 'Liberando caminhão', face: Math.PI / 2 },
      );
      if (Math.random() < .35) {
        const s = rnd(SECTORS), info = state.sectorInfo[s.id];
        const pt = new THREE.Vector3(info.cx - 1.2, 0, CORR_Z);
        a.queue.push({ walk: route(dock, pt, BELT_Z - 1.6).concat([pt]), task: `Alinhando com a equipe de ${s.name}` }, { wait: 2.5, task: `Alinhando com a equipe de ${s.name}`, face: Math.PI });
      }
    }
  }
  function planForklift(a) {
    a.cycle = (a.cycle || 0) + 1;
    const s = SECTORS[a.cycle % SECTORS.length]; const info = state.sectorInfo[s.id];
    const pick = rnd(state.inbound).clone().add(new THREE.Vector3(2.6, 0, 0));
    const drop = info.repl.clone().add(new THREE.Vector3(-1.8, 0, 0));
    const load = a.mesh.userData.parts.load;
    a.queue.push(
      { walk: route(a.mesh.position, pick, LANE_Z), task: 'Indo ao recebimento' },
      { wait: 2, task: 'Pegando palete no recebimento', face: Math.PI / 2, lift: true, end: () => { load.visible = true; } },
      { walk: route(pick, drop, LANE_Z), task: `Levando reposição para ${s.name}` },
      { wait: 2, task: `Repondo ${s.name}`, face: Math.PI / 2, lift: false, end: () => { load.visible = false; state.restocked++; } },
    );
  }

  function highlightBlink(slot) {
    if (!slot.mesh) return; const l = new THREE.LineSegments(hlGeo, new THREE.LineBasicMaterial({ color: 0x22c55e }));
    l.position.copy(slot.pos); dynamicG.add(l); setTimeout(() => dynamicG.remove(l), 2200 / state.speed);
  }
  const shortName = n => n.length > 26 ? n.slice(0, 25) + '…' : n;

  function initAgents() {
    const workers = [
      { id: 'pep', name: 'Lucas', sector: 'pep' }, { id: 'kor', name: 'Bia', sector: 'kor' },
      { id: 'cos', name: 'Ana', sector: 'cos' }, { id: 'perf', name: 'Davi', sector: 'perf' },
    ];
    for (const w of workers) {
      const s = SECTORS.find(x => x.id === w.sector); const info = state.sectorInfo[w.sector];
      addAgent({ id: 'w-' + w.id, kind: 'worker', name: w.name, role: `Operador de ${s.name}`, sector: w.sector, color: s.color, initials: w.name[0],
        mesh: makePerson(new THREE.Color(s.color)), start: new THREE.Vector3(info.cx, 0, CORR_Z), plan: planWorker });
    }
    addAgent({ id: 'CW', kind: 'boss', name: 'CW', role: 'Chefe do estoque', color: '#0f172a', initials: 'CW', mesh: makePerson(0x0f172a, { boss: true, tablet: true, pants: 0x334155 }), start: new THREE.Vector3(state.sectorInfo.pep.cx, 0, CORR_Z), plan: planBoss });
    addAgent({ id: 'IK', kind: 'boss', name: 'IK', role: 'Chefe do estoque', color: '#334155', initials: 'IK', mesh: makePerson(0x334155, { boss: true, tablet: true, pants: 0x0f172a }), start: new THREE.Vector3(state.beltEnd, 0, BELT_Z - 1.6), plan: planBoss });
    addAgent({ id: 'forklift', kind: 'forklift', name: 'Téo', role: 'Empilhadeira · reposição', color: '#ea580c', initials: 'T', mesh: makeForklift(), start: state.inbound[0].clone().add(new THREE.Vector3(2.6, 0, 0)), plan: planForklift, speedMul: 1.9 });
  }

  function updateAgent(a, dt) {
    if (!a.queue.length) a.plan(a);
    const step = a.queue[0];
    if (step.task && a.task !== step.task) setTask(a, step.task);
    const parts = a.mesh.userData.parts;
    if (step.walk) {
      if (!step.walk.length) { a.queue.shift(); return; }
      const target = step.walk[0];
      tmpV.subVectors(target, a.mesh.position); tmpV.y = 0;
      const d = tmpV.length(), v = 1.35 * (a.speedMul || 1) * dt;
      if (d <= v) { a.mesh.position.copy(target); step.walk.shift(); }
      else {
        a.mesh.position.addScaledVector(tmpV.normalize(), v);
        const yaw = Math.atan2(tmpV.x, tmpV.z);
        a.mesh.rotation.y = lerpAngle(a.mesh.rotation.y, yaw, Math.min(1, dt * 10));
      }
      a.walkT += dt * 7 * (a.kind === 'forklift' ? 0 : 1);
      if (a.kind !== 'forklift') {
        const sw = Math.sin(a.walkT) * .55;
        parts.legL.rotation.x = sw; parts.legR.rotation.x = -sw;
        const carrying = parts.carry.visible;
        parts.armL.rotation.x = carrying ? -1.2 : -sw * .8; parts.armR.rotation.x = carrying ? -1.2 : sw * .8;
      }
    } else {
      if (step.t === undefined) { step.t = 0; step.start && step.start(); }
      step.t += dt;
      if (step.face !== undefined) a.mesh.rotation.y = lerpAngle(a.mesh.rotation.y, step.face, Math.min(1, dt * 6));
      if (a.kind !== 'forklift') {
        parts.legL.rotation.x *= .8; parts.legR.rotation.x *= .8;
        const working = Math.sin(step.t * 6) * .35;
        parts.armL.rotation.x = parts.carry.visible ? -1.2 : -.6 + working; parts.armR.rotation.x = parts.carry.visible ? -1.2 : -.6 - working;
      } else {
        const f = parts.forks; const tgt = step.lift === undefined ? .18 : (step.lift ? Math.min(.9, .18 + step.t * .5) : Math.max(.18, .9 - step.t * .5));
        f.position.y = tgt;
      }
      if (step.t >= step.wait) { step.end && step.end(); a.queue.shift(); }
    }
  }
  const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

  function updateBelt(dt) {
    if (state.beltTex) state.beltTex.offset.x -= dt * 1.2 * 3 / 1;
    for (let i = state.beltBoxes.length - 1; i >= 0; i--) {
      const b = state.beltBoxes[i], m = b.mesh;
      if (b.stage === 0) { m.position.x += dt * 1.25; if (m.position.x >= state.beltEnd + .4) { b.stage = 1; } }
      else {
        tmpV.set(b.dock.x + 3, 1.1, b.dock.z).sub(m.position); const d = tmpV.length();
        if (d < .2) { dynamicG.remove(m); state.beltBoxes.splice(i, 1); state.shipped++; continue; }
        m.position.addScaledVector(tmpV.normalize(), Math.min(d, dt * 2.2));
        m.scale.multiplyScalar(1 - dt * .25);
      }
    }
  }

  // ---------- Picking ----------
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); let downAt = null;
  renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const hit = pick(e); if (!hit) { deselect(); onSelect && onSelect(null); return; }
    if (hit.agent) { deselect(); onSelect && onSelect({ kind: 'agent', agent: hit.agent }); focusPoint(hit.agent.mesh.position, 1.3); return; }
    if (hit.product) {
      if (hit.kind === 'box') selectProduct(hit.product.id, false);
      else onSelect && onSelect({ kind: 'product', product: hit.product, moving: true });
    }
  });
  renderer.domElement.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const h = pick(e); renderer.domElement.style.cursor = h ? 'pointer' : ''; });
  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const objs = [...state.boxes, ...state.beltBoxes.map(b => b.mesh)];
    state.agents.forEach(a => a.mesh.traverse(o => { if (o.isMesh) objs.push(o); }));
    const hit = ray.intersectObjects(objs, false)[0]; if (!hit) return null;
    if (hit.object.userData.agent) return { agent: hit.object.userData.agent };
    return hit.object.userData;
  }

  // ---------- Loop ----------
  const clock = new THREE.Clock(); let miniRect = null, fpsAcc = 0, frames = 0, agentsAcc = 0;
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h); labelRenderer.setSize(w, h);
    persp.aspect = w / h; persp.updateProjectionMatrix(); fitCameras();
    miniRect = miniEl && getComputedStyle(miniEl).display !== 'none' ? miniEl.getBoundingClientRect() : null;
  }
  addEventListener('resize', resize);
  const camMarker = new THREE.Mesh(new THREE.CircleGeometry(2.2, 24), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  camMarker.rotation.x = -Math.PI / 2; camMarker.position.y = .5; camMarker.layers.set(1); scene.add(camMarker);

  let paused = false;
  function loop() {
    requestAnimationFrame(loop);
    const raw = Math.min(clock.getDelta(), .1);
    if (paused) return;
    const dt = raw * state.speed;
    if (tw.active) {
      tw.t = Math.min(1, tw.t + raw / .9); const k = 1 - Math.pow(1 - tw.t, 3);
      controls.target.lerpVectors(tw.fromT, tw.toT, k);
      if (mode === '2d') { ortho.position.set(controls.target.x, 100, controls.target.z); ortho.zoom = tw.fromZ + (tw.toZ - tw.fromZ) * k; ortho.updateProjectionMatrix(); }
      else camera.position.lerpVectors(tw.fromP, tw.toP, k);
      if (tw.t >= 1) tw.active = false;
    }
    controls.update();
    for (const a of state.agents) updateAgent(a, dt);
    updateBelt(dt);
    if (selBox.visible) selBox.material.opacity = 1;
    renderer.setViewport(0, 0, container.clientWidth, container.clientHeight);
    renderer.setScissorTest(false);
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
    if (miniRect && miniRect.width > 0) {
      camMarker.position.set(controls.target.x, .5, controls.target.z);
      const H = container.clientHeight;
      renderer.setScissorTest(true);
      renderer.setScissor(miniRect.left, H - miniRect.bottom, miniRect.width, miniRect.height);
      renderer.setViewport(miniRect.left, H - miniRect.bottom, miniRect.width, miniRect.height);
      const bg = scene.background; scene.background = new THREE.Color(0xf1f5f9);
      renderer.render(scene, miniCam); scene.background = bg;
      renderer.setScissorTest(false);
    }
    frames++; fpsAcc += raw; agentsAcc += raw;
    if (agentsAcc > .35) { agentsAcc = 0; onAgents && onAgents(state.agents); }
    if (fpsAcc > 1) {
      onStats && onStats({ fps: Math.round(frames / fpsAcc), boxes: state.boxes.length, moving: state.beltBoxes.length, picked: state.picked, shipped: state.shipped, restocked: state.restocked, draw: renderer.info.render.calls });
      frames = 0; fpsAcc = 0;
    }
  }

  return {
    async init(products) { build(products); initAgents(); resize(); home(true); loop(); },
    rebuild(products) {
      deselect(); clearHighlights();
      state.beltBoxes.forEach(b => dynamicG.remove(b.mesh)); state.beltBoxes = [];
      build(products);
      for (const a of state.agents) { a.queue = []; if (a.sector && !state.sectorInfo[a.sector]) continue; }
    },
    setMode, nav, home: () => home(),
    setSpeed(s) { state.speed = s; },
    toggleLabels(on) { labelsEl.classList.toggle('hide-labels', !on); },
    focusSector(id) { const i = state.sectorInfo[id]; if (!i) return; highlight([]); if (mode === '2d') flyTo(new THREE.Vector3(i.cx, 0, RACK_FRONT_Z - i.depth / 2), null, 2.2); else { const t = new THREE.Vector3(i.cx, 1, RACK_FRONT_Z - i.depth / 2 + 2); flyTo(t, t.clone().add(new THREE.Vector3(i.x1 - i.x0 + 8, 16, 18))); } },
    focusBrand(sector, brand) {
      const ids = (state.bySector[sector] || []).filter(p => p.brand === brand).map(p => p.id); highlight(ids);
      const s = state.slots.get(ids[0]); if (s) focusPoint(s.pos, .8);
    },
    selectProduct, deselect,
    focusAgent(id) { const a = state.agents.find(x => x.id === id); if (a) { focusPoint(a.mesh.position, 1.3); onSelect && onSelect({ kind: 'agent', agent: a }); } },
    ship(p, qty = 1) {
      const info = state.sectorInfo[p.sector]; if (!info) return;
      for (let i = 0; i < Math.min(qty, 6); i++) setTimeout(() => spawnBelt(p, info.drop.x - i * .7, true), i * 450);
      const s = state.slots.get(p.id); if (s) highlightBlink(s);
    },
    pause(v) { paused = v; if (!v) clock.getDelta(); },
    resize, get agents() { return state.agents; }, get state() { return state; },
  };
}
