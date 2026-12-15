// Estoque 3D Buy Club: catálogo lido do site, galpão 3D, dashboard, metas, clínicas e relatórios.
import { createWarehouse, SECTORS, imageUrl } from './warehouse.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const SECTOR = Object.fromEntries(SECTORS.map(s => [s.id, s]));
const sectorOf = cat => cat === 'coreanos' ? 'kor' : cat === 'cosmeticos' ? 'cos' : cat === 'perfumes' ? 'perf' : 'pep';

// ---------------- Catálogo (lido do index.html do site) ----------------
function parseCatalog(html) {
  const start = html.indexOf('const productData = {');
  const ptStart = html.indexOf('pt: [', start), ptEnd = html.indexOf('\n  en: [', ptStart);
  if (start < 0 || ptStart < 0 || ptEnd < 0) throw new Error('Catálogo não encontrado no site');
  const section = html.slice(ptStart, ptEnd);
  const rm = html.match(/const REMOVED_CATEGORIES\s*=\s*\[([^\]]*)\]/);
  const removed = rm ? [...rm[1].matchAll(/['"]([^'"]+)['"]/g)].map(m => m[1]) : [];
  const str = String.raw`"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'`;
  const tpl = '`(?:[^`\\\\]|\\\\.)*`';
  const val = String.raw`-?\d+(?:\.\d+)?|null|undefined|${str}`;
  const re = new RegExp(String.raw`makeProduct\(\s*(\d+)\s*,\s*(${str})\s*,\s*(?:[A-Za-z_$][\w$]*|${str}|${tpl})\s*,\s*(${str})\s*,\s*(${str})\s*,\s*\[([^\]]*)\]\s*,\s*(${val})`, 'g');
  const unq = s => { s = s.trim(); if (s[0] === '"') return JSON.parse(s); if (s[0] === "'") return s.slice(1, -1).replace(/\\(.)/g, '$1'); return s; };
  const out = [], seen = new Set();
  for (const m of section.matchAll(re)) {
    const id = +m[1]; if (seen.has(id)) continue;
    const category = unq(m[4]); if (removed.includes(category)) continue; seen.add(id);
    const img = (m[5].match(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/) || [])[0];
    const pv = m[6].trim(); let price = null;
    if (/^-?\d/.test(pv)) price = +pv;
    else if (/^["']\s*\d/.test(pv)) price = parseFloat(unq(pv).replace(/\./g, '').replace(',', '.')) || null;
    out.push({ id, name: unq(m[2]), brand: unq(m[3]) || 'Sem marca', category, sector: sectorOf(category), image: img ? unq(img) : '', price: price > 0 ? price : null });
  }
  return out;
}
async function loadCatalog() {
  const r = await fetch('../index.html', { cache: 'no-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return parseCatalog(await r.text());
}

// ---------------- Dados (localStorage por enquanto; pronto para trocar por banco) ----------------
const KEY = 'bcEstoque.v1';
const Store = {
  data: null,
  load() {
    try { this.data = JSON.parse(localStorage.getItem(KEY)); } catch (_) { this.data = null; }
    this.data = Object.assign({ settings: {}, movements: [], goals: [], clinics: [] }, this.data || {});
    this.data.settings = Object.assign({ rate: 5.8, upb: 10, currency: 'BRL' }, this.data.settings);
  },
  save() { localStorage.setItem(KEY, JSON.stringify(this.data)); },
  get s() { return this.data.settings; },
};
Store.load();

let products = [];
const byId = new Map();
const priceOf = p => p ? p.price : null;

// ---------------- Formatação ----------------
const fmtBRL = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtUSD = v => (v / Store.s.rate).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const money = v => Store.s.currency === 'USD' ? fmtUSD(v) : fmtBRL(v);
const both = v => `${fmtBRL(v)} · ${fmtUSD(v)}`;
const num = v => v.toLocaleString('pt-BR');
const today = () => new Date().toLocaleDateString('sv-SE');
const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3200); };

function stockValue(list = products) {
  return list.reduce((s, p) => s + (p.price || 0) * Store.s.upb, 0);
}
function renderTopValue() { $('#stockValue').textContent = money(stockValue()); $$('#curSeg button').forEach(b => b.classList.toggle('on', b.dataset.cur === Store.s.currency)); }

// ---------------- Galpão ----------------
let wh;
async function boot() {
  try {
    products = await loadCatalog();
  } catch (e) {
    $('#loadingText').textContent = 'Não consegui ler os produtos do site (' + e.message + '). Usando a última versão salva.';
    products = JSON.parse(localStorage.getItem('bcEstoque.catalog') || '[]');
  }
  products.forEach(p => byId.set(p.id, p));
  diffCatalog(products, true);
  $('#loadingText').textContent = 'Montando o galpão 3D…';
  wh = createWarehouse({
    container: $('#scene'), labelsEl: $('#labels'), miniEl: $('#mini'),
    onSelect: showSelection, onAgents: renderTeam, onStats: renderStats,
  });
  window.bcWarehouse = wh;
  await wh.init(products, { dayMode: dayMode });
  updateDayBtn();
  renderTree(); renderTopValue(); renderTeam(wh.agents);
  setTimeout(() => $('#loading').classList.add('out'), 200);
  setInterval(refreshCatalog, 3 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshCatalog(); });
}

function diffCatalog(list, first) {
  const prev = JSON.parse(localStorage.getItem('bcEstoque.catalog') || 'null');
  localStorage.setItem('bcEstoque.catalog', JSON.stringify(list));
  if (!prev) return null;
  const a = new Set(prev.map(p => p.id)), b = new Set(list.map(p => p.id));
  const added = list.filter(p => !a.has(p.id)), removed = prev.filter(p => !b.has(p.id));
  const changed = list.filter(p => { const o = prev.find(x => x.id === p.id); return o && (o.price !== p.price || o.name !== p.name); });
  if (added.length || removed.length || changed.length) {
    const parts = [];
    if (added.length) parts.push(`${added.length} produto(s) novo(s)`);
    if (removed.length) parts.push(`${removed.length} removido(s)`);
    if (changed.length) parts.push(`${changed.length} atualizado(s)`);
    setTimeout(() => toast('Estoque sincronizado com o site: ' + parts.join(', ')), first ? 1500 : 0);
    return true;
  }
  return false;
}
async function refreshCatalog() {
  try {
    const list = await loadCatalog();
    if (diffCatalog(list)) {
      products = list; byId.clear(); products.forEach(p => byId.set(p.id, p));
      wh.rebuild(products); renderTree(); renderTopValue(); rerenderPage();
    }
  } catch (_) { /* tenta de novo depois */ }
}

function renderTree(filter = '') {
  const tree = $('#tree');
  tree.innerHTML = SECTORS.map(s => {
    const list = products.filter(p => p.sector === s.id);
    const brands = {}; list.forEach(p => brands[p.brand] = (brands[p.brand] || 0) + 1);
    return `<div class="sec"><button class="sec-h" data-sec="${s.id}"><span class="dot" style="background:${s.color}"></span>${s.name}<span class="n">${list.length} produtos</span></button>
      <div class="brands">${Object.entries(brands).sort((a, b) => a[0].localeCompare(b[0], 'pt')).map(([b, n]) => `<button class="br" data-sec="${s.id}" data-brand="${esc(b)}"><span>${esc(b)}</span><span>${n}</span></button>`).join('')}</div></div>`;
  }).join('');
}
$('#tree').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  $$('.br.on').forEach(x => x.classList.remove('on'));
  if (b.dataset.brand) { b.classList.add('on'); wh.focusBrand(b.dataset.sec, b.dataset.brand); }
  else wh.focusSector(b.dataset.sec);
  if (innerWidth <= 760) $('#side').classList.remove('open');
});
$('#search').addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase(); const box = $('#results');
  if (q.length < 2) { box.innerHTML = ''; return; }
  const hits = products.filter(p => (p.name + ' ' + p.brand).toLowerCase().includes(q)).slice(0, 8);
  box.innerHTML = hits.length ? hits.map(p => `<button data-id="${p.id}"><b>${esc(p.name)}</b><br><small>${esc(p.brand)} · ${SECTOR[p.sector].name}</small></button>`).join('') : '<div class="empty">Nada encontrado</div>';
});
$('#results').addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (!b) return; wh.selectProduct(+b.dataset.id); if (innerWidth <= 760) $('#side').classList.remove('open'); });

// Selection card
let cardAgent = null, cardObj = null;
function showSelection(sel) {
  const card = $('#card'); cardAgent = null; cardObj = null;
  if (!sel) { card.classList.remove('show'); return; }
  if (sel.kind === 'product') {
    const p = sel.product, s = SECTOR[p.sector];
    const img = imageUrl(p.image, 600);
    card.innerHTML = `<button class="x" aria-label="Fechar">×</button>
      <div class="ph" style="background-image:url('${esc(img)}')"></div>
      <span class="chip"><span class="dot" style="background:${s.color}"></span>${s.name}</span><span class="chip">${esc(p.brand)}</span>${sel.moving ? '<span class="chip" style="background:rgba(34,197,94,.15);color:#15803d">Na esteira</span>' : ''}
      <h3>${esc(p.name)}</h3>
      <div class="price">${p.price ? fmtBRL(p.price) : 'Sob consulta'}${p.price ? `<small>${fmtUSD(p.price)} · cotação ${Store.s.rate.toFixed(2).replace('.', ',')}</small>` : '<small>Preço a consultar no site</small>'}</div>
      <div style="display:flex;align-items:center;gap:8px;margin-top:8px;font-size:.8rem;color:#475569"><span class="inf">∞</span> Em estoque, sempre disponível · caixa #${p.id}${sel.code ? ` · endereço ${esc(sel.code)}` : ''}</div>
      <div class="row"><button class="btn" data-act="out">Registrar saída</button><a class="btn lt" href="../?produto=${p.id}" target="_blank" rel="noopener">Ver no site</a></div>`;
    card.querySelector('[data-act=out]').onclick = () => openMovement({ productId: p.id });
  } else if (sel.kind === 'object') {
    const o = sel.info; cardObj = o;
    card.innerHTML = `<button class="x" aria-label="Fechar">×</button>
      <span class="chip">${esc(o.type || 'Equipamento')}</span>
      <h3>${esc(o.title)}</h3>
      <div style="font-size:.84rem;line-height:1.45;color:#475569;margin-top:4px">${esc(o.desc || '')}</div>
      ${o.follow ? '<span class="chip" style="margin-top:8px;background:rgba(37,99,235,.14);color:#1d4ed8">Câmera acompanhando</span>' : ''}
      ${o.status ? `<div style="margin-top:10px;font-size:.7rem;font-weight:800;letter-spacing:.12em;color:#64748b;text-transform:uppercase">Agora</div><div id="objStatus" style="font-weight:700;margin-top:3px"><span class="chip" style="background:rgba(34,197,94,.14);color:#15803d">● ${esc(o.status())}</span></div>` : ''}`;
  } else {
    cardAgent = sel.agent; renderAgentCard();
  }
  card.querySelector('.x').onclick = () => { card.classList.remove('show'); wh.deselect(); cardAgent = null; cardObj = null; };
  card.classList.add('show');
}
function renderAgentCard() {
  const a = cardAgent; if (!a) return;
  const card = $('#card');
  const sectorTxt = a.sector ? `<span class="chip"><span class="dot" style="background:${SECTOR[a.sector].color}"></span>Setor ${SECTOR[a.sector].name}</span>` : '';
  const html = `<button class="x" aria-label="Fechar">×</button>
    <div style="display:flex;gap:12px;align-items:center;margin-bottom:10px"><div class="av" style="width:48px;height:48px;font-size:1rem;background:${a.color}">${esc(a.initials)}</div>
    <div><h3 style="margin:0">${esc(a.name)}</h3><div style="font-size:.8rem;color:#64748b">${esc(a.role)}</div></div></div>
    ${sectorTxt}<span class="chip" style="background:rgba(34,197,94,.14);color:#15803d">● Trabalhando</span>
    <div style="margin-top:10px;font-size:.7rem;font-weight:800;letter-spacing:.12em;color:#64748b;text-transform:uppercase">Agora</div>
    <div id="agentTask" style="font-weight:700;margin-top:3px">${esc(a.task)}</div>
    <div style="margin-top:10px;font-size:.78rem;color:#64748b">${agentPurpose(a)}</div>`;
  card.innerHTML = html;
  card.querySelector('.x').onclick = () => { card.classList.remove('show'); cardAgent = null; wh.deselect(); };
}
function agentPurpose(a) {
  if (a.id === 'CW') return 'Chefe e sócio. Fica na sala de reunião com o IK definindo metas, clínicas parceiras e promoções, e apresenta os resultados na TV.';
  if (a.id === 'IK') return 'Chefe e sócio. Fica na sala de reunião com o CW acompanhando pedidos, reposição e entregas, e liga para as clínicas parceiras.';
  if (a.kind === 'forklift') return 'Opera a empilhadeira da paletização: leva paletes de entrada para o robô, tira os paletes prontos e organiza a área.';
  return `Trabalha na estação de separação de ${SECTOR[a.sector].name}: o transelevador traz o palete, ele separa as caixas e coloca na esteira que vai até o caminhão.`;
}
function renderTeam(agents) {
  $('#teamCount').textContent = `${agents.length} pessoas`;
  $('#teamList').innerHTML = agents.map(a => `<button class="member" data-agent="${a.id}"><span class="av" style="background:${a.color}">${esc(a.initials)}</span><span><b>${esc(a.name)} · <span style="font-weight:600;color:#64748b">${esc(a.role)}</span></b><small>${esc(a.task)}</small></span></button>`).join('');
  if (cardAgent) { const el = $('#agentTask'); if (el) el.textContent = cardAgent.task; }
  if (cardObj && cardObj.status) { const el = $('#objStatus .chip'); if (el) el.textContent = '● ' + cardObj.status(); }
}
$('#teamList').addEventListener('click', e => { const b = e.target.closest('[data-agent]'); if (b) { wh.focusAgent(b.dataset.agent); $('#team').classList.remove('open'); } });
function renderStats(s) {
  $('#stats').innerHTML = `<span>FPS <b>${s.fps}</b></span><span>Caixas <b>${s.boxes}</b></span><span>Na esteira <b>${s.moving}</b></span><span>Separados <b>${num(s.picked)}</b></span><span>Expedidos <b>${num(s.shipped)}</b></span><span>Reposições <b>${s.restocked}</b></span>`;
}

// View controls
$('#viewBar').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.mode) { $$('#viewBar [data-mode]').forEach(x => x.classList.toggle('on', x === b)); wh.setMode(b.dataset.mode); }
});
let dayMode = localStorage.getItem('bcEstoque.dn') === 'day' ? 'day' : 'night';
function updateDayBtn() { const b = $('#tDay'); if (!b) return; b.classList.toggle('on', dayMode === 'day'); b.title = dayMode === 'day' ? 'Mudar para noite' : 'Mudar para dia'; b.innerHTML = dayMode === 'day' ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>'; }
$('#tLvl').onclick = () => { const p = $('#lvlPop'); p.hidden = !p.hidden; $('#tLvl').classList.toggle('on', !p.hidden || +$('#lvlRange').value < 10); };
$('#tClean').onclick = () => { const on = document.body.classList.toggle('clean'); $('#tClean').classList.toggle('on', on); $('#tClean').title = on ? 'Mostrar os cards' : 'Esconder os cards para ver o mapa'; if (wh) wh.refreshMini(); };
$('#lvlRange').oninput = e => { const n = +e.target.value; $('#lvlVal').textContent = n >= 10 ? 'Todos os níveis' : n === 0 ? 'Só o piso (sem paletes)' : `Até o nível ${n} (${(n * 1.15 + .2).toFixed(1).replace('.', ',')} m)`; if (wh) wh.setLevels(n); };
$('#tDay').onclick = () => { dayMode = dayMode === 'day' ? 'night' : 'day'; localStorage.setItem('bcEstoque.dn', dayMode); if (wh) wh.setDayNight(dayMode); updateDayBtn(); };
updateDayBtn();
let labelsOn = false;
$('#tLabels').onclick = () => { labelsOn = !labelsOn; $('#tLabels').classList.toggle('on', labelsOn); wh.toggleLabels(labelsOn); };
const speeds = [1, 2, 5, 10, 20, 50]; let si = 0;
$('#tSpeed').onclick = () => { si = (si + 1) % speeds.length; wh.setSpeed(speeds[si]); $('#tSpeed').textContent = speeds[si] + '×'; };
$('#navPad').addEventListener('click', e => { const b = e.target.closest('[data-nav]'); if (b) wh.nav(b.dataset.nav); });
$('#openSide').onclick = () => { $('#team').classList.remove('open'); $('#side').classList.toggle('open'); };
$('#openTeam').onclick = () => { $('#side').classList.remove('open'); $('#team').classList.toggle('open'); };
$('#curSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; Store.s.currency = b.dataset.cur; Store.save(); renderTopValue(); rerenderPage(); });

// ---------------- Tabs ----------------
let currentTab = 'galpao';
$('#tabs').addEventListener('click', e => { const b = e.target.closest('.tab'); if (b) openTab(b.dataset.tab); });
function openTab(t) {
  currentTab = t;
  $$('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('.page').forEach(p => p.classList.toggle('show', p.id === 'page-' + t));
  const is3d = t === 'galpao';
  $$('.panel').forEach(p => p.style.display = is3d ? '' : 'none');
  $('#card').classList.toggle('show', false);
  $('#labels').style.display = is3d ? '' : 'none';
  wh && wh.pause(!is3d);
  if (is3d && wh) wh.resize();
  rerenderPage();
}
function rerenderPage() {
  if (currentTab === 'dashboard') renderDashboard();
  if (currentTab === 'metas') renderGoals();
  if (currentTab === 'clinicas') renderClinics();
  if (currentTab === 'relatorios') renderReports();
}

// ---------------- Períodos e cálculos ----------------
let dashPeriod = 'mes';
function inPeriod(dateStr, period, ref = new Date()) {
  const d = dateStr; const t = ref.toLocaleDateString('sv-SE');
  if (period === 'dia') return d === t;
  if (period === 'mes') return d.slice(0, 7) === t.slice(0, 7);
  if (period === 'ano') return d.slice(0, 4) === t.slice(0, 4);
  return true;
}
const periodName = { dia: 'hoje', mes: 'este mês', ano: 'este ano', tudo: 'todo o período' };
const movValue = m => (m.unitPrice || 0) * m.qty;
function clinicName(id) { const c = Store.data.clinics.find(x => x.id === id); return c ? c.name : '—'; }
function modeLabel(m) { return m === 'compra' ? 'Compra' : m === 'parceria' ? 'Parceria' : 'Venda direta'; }

function barList(rows, color = 'var(--blue)', fmt = money) {
  if (!rows.length) return '<div class="empty">Sem saídas registradas no período</div>';
  const max = Math.max(...rows.map(r => r[1])) || 1;
  return `<div class="bars">${rows.map(r => `<div class="bar"><span class="nm" title="${esc(r[0])}">${esc(r[0])}</span><span class="t"><i style="width:${Math.max(2, r[1] / max * 100)}%;background:${r[2] || color}"></i></span><span class="vv">${fmt(r[1])}</span></div>`).join('')}</div>`;
}
function groupSum(list, keyFn, valFn) { const m = new Map(); list.forEach(x => { const k = keyFn(x); m.set(k, (m.get(k) || 0) + valFn(x)); }); return [...m.entries()].sort((a, b) => b[1] - a[1]); }

function timeline(movs, period) {
  const now = new Date(); let buckets = [];
  if (period === 'ano' || period === 'tudo') {
    for (let i = 0; i < 12; i++) buckets.push({ k: `${now.getFullYear()}-${String(i + 1).padStart(2, '0')}`, l: ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'][i] });
    movs.forEach(m => { const b = buckets.find(x => m.date.startsWith(x.k)); if (b) b.v = (b.v || 0) + movValue(m); });
  } else if (period === 'mes') {
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(); const ym = now.toLocaleDateString('sv-SE').slice(0, 7);
    for (let i = 1; i <= days; i++) buckets.push({ k: `${ym}-${String(i).padStart(2, '0')}`, l: i % 5 === 1 ? String(i) : '' });
    movs.forEach(m => { const b = buckets.find(x => x.k === m.date); if (b) b.v = (b.v || 0) + movValue(m); });
  } else {
    for (let h = 0; h < 24; h++) buckets.push({ k: h, l: h % 4 === 0 ? h + 'h' : '' });
    movs.forEach(m => { const h = new Date(m.ts || Date.now()).getHours(); buckets[h].v = (buckets[h].v || 0) + movValue(m); });
  }
  const max = Math.max(1, ...buckets.map(b => b.v || 0));
  const W = 640, H = 150, bw = W / buckets.length;
  return `<svg viewBox="0 0 ${W} ${H + 18}" style="width:100%;height:auto">
    ${buckets.map((b, i) => { const h = (b.v || 0) / max * H; return `<rect x="${i * bw + 2}" y="${H - h}" width="${bw - 4}" height="${Math.max(h, 1.5)}" rx="3" fill="${b.v ? '#2563eb' : 'rgba(15,23,42,.08)'}"><title>${b.k}: ${money(b.v || 0)}</title></rect><text x="${i * bw + bw / 2}" y="${H + 14}" font-size="10" text-anchor="middle" fill="#64748b">${b.l}</text>`; }).join('')}
  </svg>`;
}

// ---------------- Dashboard ----------------
function renderDashboard() {
  const movs = Store.data.movements.filter(m => inPeriod(m.date, dashPeriod));
  const units = movs.reduce((s, m) => s + m.qty, 0), revenue = movs.reduce((s, m) => s + movValue(m), 0);
  const clinics = Store.data.clinics;
  const priced = products.filter(p => p.price).length;
  const bySector = SECTORS.map(s => { const list = products.filter(p => p.sector === s.id); return { s, n: list.length, v: stockValue(list) }; });
  const secRows = groupSum(movs, m => byId.get(m.productId)?.sector || 'pep', movValue).map(([k, v]) => [SECTOR[k].name, v, SECTOR[k].color]);
  const prodRows = groupSum(movs, m => byId.get(m.productId)?.name || ('#' + m.productId), m => m.qty).slice(0, 8);
  const clinicRows = groupSum(movs.filter(m => m.clinicId), m => clinicName(m.clinicId), movValue).slice(0, 8);
  const modeRows = groupSum(movs, m => modeLabel(m.mode), movValue).map(r => [r[0], r[1], r[0] === 'Parceria' ? '#9333ea' : r[0] === 'Compra' ? '#2563eb' : '#16a34a']);
  const goals = Store.data.goals.filter(g => g.period === dashPeriod);
  $('#page-dashboard').innerHTML = `<div class="pagewrap">
    <div class="ph-h glass"><div><h2>Dashboard</h2><p>Métricas de ${periodName[dashPeriod]} a partir das saídas registradas. Estoque sincronizado com o site.</p></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><div class="seg" id="dashSeg">${['dia', 'mes', 'ano'].map(p => `<button data-p="${p}" class="${p === dashPeriod ? 'on' : ''}">${{ dia: 'Diário', mes: 'Mensal', ano: 'Anual' }[p]}</button>`).join('')}</div>
      <button class="btn" id="newMov">+ Registrar saída</button></div></div>
    <div class="grid g4">
      <div class="kpi glass"><div class="l">Valor do estoque</div><div class="v">${fmtBRL(stockValue())}</div><div class="s">${fmtUSD(stockValue())} · ${Store.s.upb} un. por caixa</div></div>
      <div class="kpi glass"><div class="l">Produtos em estoque</div><div class="v">${products.length} <span class="inf" style="font-size:1.1rem">∞</span></div><div class="s">${priced} com preço · ${products.length - priced} sob consulta</div></div>
      <div class="kpi glass"><div class="l">Saídas ${periodName[dashPeriod]}</div><div class="v">${num(units)} un.</div><div class="s">${movs.length} registros</div></div>
      <div class="kpi glass"><div class="l">Faturamento ${periodName[dashPeriod]}</div><div class="v">${money(revenue)}</div><div class="s">${Store.s.currency === 'USD' ? fmtBRL(revenue) : fmtUSD(revenue)}</div></div>
    </div>
    <div class="grid g2">
      <div class="box glass"><h3>Faturamento ${periodName[dashPeriod]}</h3>${timeline(movs, dashPeriod)}</div>
      <div class="box glass"><h3>Metas ${{ dia: 'diárias', mes: 'mensais', ano: 'anuais' }[dashPeriod]}</h3>${goals.length ? goals.map(goalCard).join('') : '<div class="empty">Nenhuma meta para este período. Crie na aba Metas.</div>'}</div>
    </div>
    <div class="grid g3">
      <div class="box glass"><h3>Por setor</h3>${barList(secRows)}</div>
      <div class="box glass"><h3>Produtos mais distribuídos</h3>${barList(prodRows, '#7c3aed', v => num(v) + ' un.')}</div>
      <div class="box glass"><h3>Compra × Parceria</h3>${barList(modeRows)}</div>
    </div>
    <div class="grid g2">
      <div class="box glass"><h3>Clínicas (${clinics.length}) · ${clinics.filter(c => c.mode === 'compra').length} compra · ${clinics.filter(c => c.mode === 'parceria').length} parceria</h3>${barList(clinicRows, '#0891b2')}</div>
      <div class="box glass"><h3>Valor do estoque por setor</h3><table><thead><tr><th>Setor</th><th>Caixas</th><th>Valor</th></tr></thead><tbody>
        ${bySector.map(r => `<tr><td><span class="dot" style="display:inline-block;background:${r.s.color};margin-right:6px"></span>${r.s.name}</td><td>${r.n}</td><td>${both(r.v)}</td></tr>`).join('')}
        <tr><td><b>Total</b></td><td><b>${products.length}</b></td><td><b>${both(stockValue())}</b></td></tr></tbody></table>
        <p style="font-size:.74rem;color:#64748b;margin:.6rem 0 0">O estoque não acaba (quantidade infinita). O valor considera ${Store.s.upb} unidades por caixa, com o preço do site. Produtos "sob consulta" não entram na soma. Ajuste em Relatórios.</p></div>
    </div>
    <div class="box glass"><h3>Últimas saídas</h3>${movTable(movs.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 40))}</div>
  </div>`;
  $('#dashSeg').onclick = e => { const b = e.target.closest('button'); if (b) { dashPeriod = b.dataset.p; renderDashboard(); } };
  $('#newMov').onclick = () => openMovement({});
  bindMovDeletes($('#page-dashboard'));
}
function movTable(list) {
  if (!list.length) return '<div class="empty">Nenhuma saída registrada ainda. Use "Registrar saída" ou registre uma entrega em uma clínica.</div>';
  return `<div style="overflow:auto"><table><thead><tr><th>Data</th><th>Produto</th><th>Qtd</th><th>Valor</th><th>Clínica</th><th>Modo</th><th></th></tr></thead><tbody>
    ${list.map(m => { const p = byId.get(m.productId); return `<tr><td>${m.date.split('-').reverse().join('/')}</td><td>${esc(p ? p.name : '#' + m.productId)}</td><td>${m.qty}</td><td>${m.unitPrice ? money(movValue(m)) : 'Sob consulta'}</td><td>${esc(m.clinicId ? clinicName(m.clinicId) : '—')}</td><td>${modeLabel(m.mode)}</td><td><button class="btn sm red" data-del-mov="${m.id}">Excluir</button></td></tr>`; }).join('')}
  </tbody></table></div>`;
}
function bindMovDeletes(root) {
  root.querySelectorAll('[data-del-mov]').forEach(b => b.onclick = () => { if (!confirmInline(b)) return; Store.data.movements = Store.data.movements.filter(m => m.id !== b.dataset.delMov); Store.save(); rerenderPage(); });
}
function confirmInline(b) { if (b.dataset.armed) return true; b.dataset.armed = 1; b.textContent = 'Confirmar?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Excluir'; } }, 3000); return false; }

// ---------------- Formulários ----------------
function productOptions(sel) {
  return SECTORS.map(s => `<optgroup label="${s.name}">${products.filter(p => p.sector === s.id).sort((a, b) => a.brand.localeCompare(b.brand, 'pt') || a.name.localeCompare(b.name, 'pt')).map(p => `<option value="${p.id}" ${+sel === p.id ? 'selected' : ''}>${esc(p.brand)} · ${esc(p.name)}${p.price ? ' · ' + fmtBRL(p.price) : ''}</option>`).join('')}</optgroup>`).join('');
}
function openModal(html, onMount) { $('#modalBody').innerHTML = html; $('#modal').classList.add('show'); onMount && onMount($('#modalBody')); }
function closeModal() { $('#modal').classList.remove('show'); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });

function openMovement({ productId, clinicId }) {
  openModal(`<h3>Registrar saída do estoque</h3>
    <div class="f"><label>Produto</label><select id="mProd">${productOptions(productId)}</select></div>
    <div class="f2"><div class="f"><label>Quantidade</label><input id="mQty" type="number" min="1" value="1"></div>
    <div class="f"><label>Data</label><input id="mDate" type="date" value="${today()}"></div></div>
    <div class="f2"><div class="f"><label>Preço unitário (R$)</label><input id="mPrice" type="number" min="0" step="0.01"></div>
    <div class="f"><label>Clínica (opcional)</label><select id="mClinic"><option value="">Venda direta</option>${Store.data.clinics.map(c => `<option value="${c.id}" ${c.id === clinicId ? 'selected' : ''}>${esc(c.name)} · ${modeLabel(c.mode)}</option>`).join('')}</select></div></div>
    <div class="f"><label>Observação</label><input id="mNote" placeholder="Pedido, nota, etc."></div>
    <div class="row" style="justify-content:flex-end"><button class="btn lt" data-close>Cancelar</button><button class="btn" id="mSave">Registrar</button></div>`, body => {
    const setPrice = () => { const p = byId.get(+body.querySelector('#mProd').value); body.querySelector('#mPrice').value = p && p.price ? p.price : ''; body.querySelector('#mPrice').placeholder = p && !p.price ? 'Sob consulta: informe o valor' : ''; };
    body.querySelector('#mProd').onchange = setPrice; setPrice();
    body.querySelector('#mSave').onclick = () => {
      const pid = +body.querySelector('#mProd').value, qty = Math.max(1, parseInt(body.querySelector('#mQty').value) || 1);
      const cid = body.querySelector('#mClinic').value || null; const c = Store.data.clinics.find(x => x.id === cid);
      const m = { id: uid(), ts: Date.now(), date: body.querySelector('#mDate').value || today(), productId: pid, qty, unitPrice: parseFloat(body.querySelector('#mPrice').value) || 0, clinicId: cid, mode: c ? c.mode : 'venda', note: body.querySelector('#mNote').value.trim() };
      Store.data.movements.push(m); Store.save(); closeModal();
      const p = byId.get(pid); if (p && wh) wh.ship(p, qty);
      toast(`Saída registrada: ${qty} × ${p ? p.name : pid}`); renderTopValue(); rerenderPage();
    };
  });
}

// ---------------- Metas ----------------
function goalMatches(g, m) {
  const p = byId.get(m.productId); if (!p) return g.scope === 'total';
  if (g.scope === 'setor') return p.sector === g.value;
  if (g.scope === 'marca') return p.brand === g.value;
  if (g.scope === 'produto') return p.id === +g.value;
  if (g.scope === 'clinica') return m.clinicId === g.value;
  return true;
}
function goalProgress(g) {
  const movs = Store.data.movements.filter(m => inPeriod(m.date, g.period) && goalMatches(g, m));
  const cur = g.metric === 'valor' ? movs.reduce((s, m) => s + movValue(m), 0) : movs.reduce((s, m) => s + m.qty, 0);
  return { cur, pct: g.target > 0 ? Math.min(100, cur / g.target * 100) : 0 };
}
function scopeLabel(g) {
  if (g.scope === 'setor') return 'Setor ' + (SECTOR[g.value]?.name || g.value);
  if (g.scope === 'marca') return 'Marca ' + g.value;
  if (g.scope === 'produto') return byId.get(+g.value)?.name || 'Produto #' + g.value;
  if (g.scope === 'clinica') return 'Clínica ' + clinicName(g.value);
  return 'Todo o estoque';
}
function goalCard(g) {
  const { cur, pct } = goalProgress(g); const f = v => g.metric === 'valor' ? money(v) : num(v) + ' un.';
  return `<div class="goal" style="padding:10px 0"><div class="hd"><div><b>${esc(g.name || scopeLabel(g))}</b><div style="font-size:.74rem;color:#64748b">${scopeLabel(g)}</div></div><b>${pct.toFixed(0)}%</b></div>
    <div class="prog ${pct >= 100 ? 'done' : ''}"><i style="width:${pct}%"></i></div><div style="font-size:.76rem;color:#475569">${f(cur)} de ${f(g.target)}</div></div>`;
}
function renderGoals() {
  const groups = [['dia', 'Metas diárias'], ['mes', 'Metas mensais'], ['ano', 'Metas anuais']];
  $('#page-metas').innerHTML = `<div class="pagewrap">
    <div class="ph-h glass"><div><h2>Metas de distribuição</h2><p>Defina metas diárias, mensais e anuais por produto, marca, setor ou clínica. O progresso usa as saídas registradas.</p></div><button class="btn" id="newGoal">+ Nova meta</button></div>
    ${groups.map(([p, t]) => { const list = Store.data.goals.filter(g => g.period === p); return `<div class="box glass"><h3>${t}</h3>
      ${list.length ? `<div class="grid g3">${list.map(g => { const { cur, pct } = goalProgress(g); const f = v => g.metric === 'valor' ? money(v) : num(v) + ' un.'; return `<div class="goal glass"><div class="hd"><div><b>${esc(g.name || scopeLabel(g))}</b><div style="font-size:.74rem;color:#64748b">${scopeLabel(g)} · ${g.metric === 'valor' ? 'Faturamento' : 'Unidades'}</div></div><span style="font-weight:800">${pct.toFixed(0)}%</span></div>
        <div class="prog ${pct >= 100 ? 'done' : ''}"><i style="width:${pct}%"></i></div><div style="font-size:.78rem;color:#475569">${f(cur)} de ${f(g.target)} · faltam ${f(Math.max(0, g.target - cur))}</div>
        <div class="row" style="margin-top:4px"><button class="btn sm lt" data-edit-goal="${g.id}">Editar</button><button class="btn sm red" data-del-goal="${g.id}">Excluir</button></div></div>`; }).join('')}</div>` : '<div class="empty">Nenhuma meta ainda.</div>'}</div>`; }).join('')}
  </div>`;
  $('#newGoal').onclick = () => openGoal();
  $$('[data-edit-goal]').forEach(b => b.onclick = () => openGoal(Store.data.goals.find(g => g.id === b.dataset.editGoal)));
  $$('[data-del-goal]').forEach(b => b.onclick = () => { if (!confirmInline(b)) return; Store.data.goals = Store.data.goals.filter(g => g.id !== b.dataset.delGoal); Store.save(); renderGoals(); });
}
function scopeValueField(scope, value) {
  if (scope === 'setor') return `<select id="gVal">${SECTORS.map(s => `<option value="${s.id}" ${s.id === value ? 'selected' : ''}>${s.name}</option>`).join('')}</select>`;
  if (scope === 'marca') { const brands = [...new Set(products.map(p => p.brand))].sort((a, b) => a.localeCompare(b, 'pt')); return `<select id="gVal">${brands.map(b => `<option ${b === value ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`; }
  if (scope === 'produto') return `<select id="gVal">${productOptions(value)}</select>`;
  if (scope === 'clinica') return Store.data.clinics.length ? `<select id="gVal">${Store.data.clinics.map(c => `<option value="${c.id}" ${c.id === value ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : '<input disabled value="Cadastre uma clínica primeiro">';
  return '<input disabled value="Todos os produtos">';
}
function openGoal(g) {
  g = g || { period: 'mes', scope: 'total', metric: 'unidades', target: 100 };
  openModal(`<h3>${g.id ? 'Editar meta' : 'Nova meta'}</h3>
    <div class="f"><label>Nome da meta (opcional)</label><input id="gName" value="${esc(g.name || '')}" placeholder="Ex.: Retatrutide no mês"></div>
    <div class="f2"><div class="f"><label>Período</label><select id="gPer"><option value="dia">Diária</option><option value="mes">Mensal</option><option value="ano">Anual</option></select></div>
    <div class="f"><label>Medir por</label><select id="gMet"><option value="unidades">Unidades</option><option value="valor">Faturamento (R$)</option></select></div></div>
    <div class="f2"><div class="f"><label>Aplicar a</label><select id="gScope"><option value="total">Todo o estoque</option><option value="setor">Setor</option><option value="marca">Marca</option><option value="produto">Produto</option><option value="clinica">Clínica</option></select></div>
    <div class="f"><label>Seleção</label><div id="gValWrap">${scopeValueField(g.scope, g.value)}</div></div></div>
    <div class="f"><label>Meta</label><input id="gTarget" type="number" min="1" step="1" value="${g.target}"></div>
    <div class="row" style="justify-content:flex-end"><button class="btn lt" data-close>Cancelar</button><button class="btn" id="gSave">Salvar meta</button></div>`, body => {
    body.querySelector('#gPer').value = g.period; body.querySelector('#gMet').value = g.metric; body.querySelector('#gScope').value = g.scope;
    body.querySelector('#gScope').onchange = e => body.querySelector('#gValWrap').innerHTML = scopeValueField(e.target.value);
    body.querySelector('#gSave').onclick = () => {
      const scope = body.querySelector('#gScope').value; const vEl = body.querySelector('#gVal');
      const ng = { id: g.id || uid(), name: body.querySelector('#gName').value.trim(), period: body.querySelector('#gPer').value, metric: body.querySelector('#gMet').value, scope, value: vEl && !vEl.disabled ? vEl.value : null, target: Math.max(1, parseFloat(body.querySelector('#gTarget').value) || 1) };
      const i = Store.data.goals.findIndex(x => x.id === ng.id); if (i >= 0) Store.data.goals[i] = ng; else Store.data.goals.push(ng);
      Store.save(); closeModal(); rerenderPage(); toast('Meta salva');
    };
  });
}

// ---------------- Clínicas ----------------
let clinicFilter = 'todas';
function renderClinics() {
  const list = Store.data.clinics.filter(c => clinicFilter === 'todas' || c.mode === clinicFilter);
  $('#page-clinicas').innerHTML = `<div class="pagewrap">
    <div class="ph-h glass"><div><h2>Clínicas parceiras</h2><p><b>Modo compra:</b> a clínica compra o produto e a Buy Club entrega para ela. <b>Modo parceria:</b> a clínica prescreve e a Buy Club cuida da entrega ao paciente.</p></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><div class="seg" id="cliSeg">${[['todas', 'Todas'], ['compra', 'Compra'], ['parceria', 'Parceria']].map(([k, l]) => `<button data-f="${k}" class="${k === clinicFilter ? 'on' : ''}">${l}</button>`).join('')}</div><button class="btn" id="newClinic">+ Nova clínica</button></div></div>
    ${list.length ? `<div class="grid g3">${list.map(c => {
      const items = (c.items || []).map(it => ({ it, p: byId.get(it.productId) }));
      const val = items.reduce((s, x) => s + (x.p?.price || 0) * x.it.qty, 0);
      const delivered = Store.data.movements.filter(m => m.clinicId === c.id);
      return `<div class="box glass"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div><h3 style="margin:0 0 2px">${esc(c.name)}</h3><div style="font-size:.8rem;color:#475569">Responsável: <b>${esc(c.owner || '—')}</b></div>
        <div style="font-size:.75rem;color:#64748b">${esc([c.phone, c.city].filter(Boolean).join(' · '))}</div></div><span class="mode ${c.mode}">${c.mode === 'compra' ? 'Modo compra' : 'Modo parceria'}</span></div>
        <div style="margin:10px 0 4px;font-size:.66rem;font-weight:800;letter-spacing:.12em;color:#64748b;text-transform:uppercase">Produtos com a clínica</div>
        ${items.length ? `<table><tbody>${items.map(x => `<tr><td>${esc(x.p ? x.p.name : '#' + x.it.productId)}</td><td style="text-align:right;white-space:nowrap">${x.it.qty} un.</td></tr>`).join('')}</tbody></table>` : '<div class="empty" style="padding:6px 0">Nenhum produto ainda</div>'}
        <div style="font-size:.78rem;margin-top:8px;color:#475569">Valor dos produtos: <b>${money(val)}</b> · ${delivered.length} entrega(s) registrada(s)</div>
        ${c.notes ? `<div style="font-size:.76rem;color:#64748b;margin-top:6px">${esc(c.notes)}</div>` : ''}
        <div class="row"><button class="btn sm" data-deliver="${c.id}">Registrar entrega</button><button class="btn sm lt" data-edit-cli="${c.id}">Editar</button><button class="btn sm red" data-del-cli="${c.id}">Excluir</button></div></div>`;
    }).join('')}</div>` : '<div class="box glass"><div class="empty">Nenhuma clínica cadastrada. Clique em "Nova clínica".</div></div>'}
  </div>`;
  $('#cliSeg').onclick = e => { const b = e.target.closest('button'); if (b) { clinicFilter = b.dataset.f; renderClinics(); } };
  $('#newClinic').onclick = () => openClinic();
  $$('[data-edit-cli]').forEach(b => b.onclick = () => openClinic(Store.data.clinics.find(c => c.id === b.dataset.editCli)));
  $$('[data-del-cli]').forEach(b => b.onclick = () => { if (!confirmInline(b)) return; Store.data.clinics = Store.data.clinics.filter(c => c.id !== b.dataset.delCli); Store.save(); renderClinics(); });
  $$('[data-deliver]').forEach(b => b.onclick = () => deliverClinic(Store.data.clinics.find(c => c.id === b.dataset.deliver)));
}
function itemRow(it = {}) { return `<div class="item"><select class="iProd">${productOptions(it.productId)}</select><input class="iQty" type="number" min="1" value="${it.qty || 1}"><button class="btn sm red" type="button" data-rm>×</button></div>`; }
function openClinic(c) {
  c = c || { mode: 'compra', items: [] };
  openModal(`<h3>${c.id ? 'Editar clínica' : 'Nova clínica parceira'}</h3>
    <div class="f"><label>Nome da clínica</label><input id="cName" value="${esc(c.name || '')}" placeholder="Ex.: Clínica Vida Plena"></div>
    <div class="f2"><div class="f"><label>Responsável</label><input id="cOwner" value="${esc(c.owner || '')}" placeholder="Nome do responsável"></div>
    <div class="f"><label>Telefone / WhatsApp</label><input id="cPhone" value="${esc(c.phone || '')}"></div></div>
    <div class="f2"><div class="f"><label>Cidade</label><input id="cCity" value="${esc(c.city || '')}"></div>
    <div class="f"><label>Modo</label><select id="cMode"><option value="compra">Compra (a clínica compra, nós entregamos)</option><option value="parceria">Parceria (a clínica prescreve, nós entregamos)</option></select></div></div>
    <div class="f"><label>Produtos com a clínica</label><div class="items" id="cItems">${(c.items || []).map(itemRow).join('')}</div><button class="btn sm lt" type="button" id="cAdd" style="margin-top:6px;align-self:flex-start">+ Adicionar produto</button></div>
    <div class="f"><label>Observações</label><textarea id="cNotes" rows="2">${esc(c.notes || '')}</textarea></div>
    <div class="row" style="justify-content:flex-end"><button class="btn lt" data-close>Cancelar</button><button class="btn" id="cSave">Salvar clínica</button></div>`, body => {
    body.querySelector('#cMode').value = c.mode;
    body.querySelector('#cAdd').onclick = () => body.querySelector('#cItems').insertAdjacentHTML('beforeend', itemRow());
    body.querySelector('#cItems').onclick = e => { if (e.target.closest('[data-rm]')) e.target.closest('.item').remove(); };
    body.querySelector('#cSave').onclick = () => {
      const name = body.querySelector('#cName').value.trim(); if (!name) { body.querySelector('#cName').focus(); return; }
      const items = [...body.querySelectorAll('.item')].map(r => ({ productId: +r.querySelector('.iProd').value, qty: Math.max(1, parseInt(r.querySelector('.iQty').value) || 1) }));
      const nc = { id: c.id || uid(), createdAt: c.createdAt || Date.now(), name, owner: body.querySelector('#cOwner').value.trim(), phone: body.querySelector('#cPhone').value.trim(), city: body.querySelector('#cCity').value.trim(), mode: body.querySelector('#cMode').value, items, notes: body.querySelector('#cNotes').value.trim() };
      const i = Store.data.clinics.findIndex(x => x.id === nc.id); if (i >= 0) Store.data.clinics[i] = nc; else Store.data.clinics.push(nc);
      Store.save(); closeModal(); rerenderPage(); toast('Clínica salva');
    };
  });
}
function deliverClinic(c) {
  if (!c) return;
  if (!(c.items || []).length) { openMovement({ clinicId: c.id }); return; }
  openModal(`<h3>Registrar entrega · ${esc(c.name)}</h3><p style="font-size:.85rem;color:#475569;margin-top:-6px">${c.mode === 'compra' ? 'Modo compra: a clínica comprou e nós entregamos.' : 'Modo parceria: a clínica prescreveu e nós entregamos.'}</p>
    <div class="items" id="dItems">${c.items.map(itemRow).join('')}</div>
    <div class="f" style="margin-top:12px"><label>Data</label><input id="dDate" type="date" value="${today()}"></div>
    <div class="row" style="justify-content:flex-end"><button class="btn lt" data-close>Cancelar</button><button class="btn" id="dSave">Registrar entrega</button></div>`, body => {
    body.querySelector('#dItems').onclick = e => { if (e.target.closest('[data-rm]')) e.target.closest('.item').remove(); };
    body.querySelector('#dSave').onclick = () => {
      const date = body.querySelector('#dDate').value || today(); let n = 0;
      body.querySelectorAll('.item').forEach(r => {
        const p = byId.get(+r.querySelector('.iProd').value); const qty = Math.max(1, parseInt(r.querySelector('.iQty').value) || 1);
        Store.data.movements.push({ id: uid(), ts: Date.now(), date, productId: p ? p.id : +r.querySelector('.iProd').value, qty, unitPrice: p?.price || 0, clinicId: c.id, mode: c.mode, note: 'Entrega para clínica' });
        if (p && wh) wh.ship(p, qty); n += qty;
      });
      Store.save(); closeModal(); rerenderPage(); toast(`Entrega registrada: ${n} unidade(s) para ${c.name}`);
    };
  });
}

// ---------------- Relatórios ----------------
let repPeriod = 'mes';
function csv(rows) { return '﻿' + rows.map(r => r.map(v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(';')).join('\r\n'); }
function download(name, content, type = 'text/csv;charset=utf-8') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
const br = v => v == null ? '' : v.toFixed(2).replace('.', ',');
function renderReports() {
  const s = Store.s;
  $('#page-relatorios').innerHTML = `<div class="pagewrap">
    <div class="ph-h glass"><div><h2>Relatórios</h2><p>Exporte planilhas (abrem no Excel e no Google Planilhas) ou imprima/salve em PDF.</p></div>
      <div class="seg" id="repSeg">${[['dia', 'Hoje'], ['mes', 'Mês'], ['ano', 'Ano'], ['tudo', 'Tudo']].map(([k, l]) => `<button data-p="${k}" class="${k === repPeriod ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div class="grid g4">
      ${[['estoque', 'Estoque completo', 'Produtos por setor e marca, preço em R$ e US$ e valor por caixa'], ['saidas', 'Saídas', 'Distribuição do período escolhido, com clínica e modo'], ['clinicas', 'Clínicas', 'Clínicas, responsáveis, modo e produtos com cada uma'], ['metas', 'Metas', 'Metas e progresso atual']].map(([k, t, d]) => `<div class="kpi glass"><div class="l">${t}</div><p style="font-size:.8rem;color:#475569;min-height:38px">${d}</p><button class="btn sm" data-exp="${k}">Exportar CSV</button></div>`).join('')}
    </div>
    <div class="grid g2">
      <div class="box glass"><h3>Configurações do estoque</h3>
        <div class="f2"><div class="f"><label>Cotação do dólar (R$ por US$)</label><input id="sRate" type="number" step="0.01" min="0.1" value="${s.rate}"></div>
        <div class="f"><label>Unidades por caixa (para o valor do estoque)</label><input id="sUpb" type="number" step="1" min="1" value="${s.upb}"></div></div>
        <button class="btn sm" id="sSave">Salvar configurações</button></div>
      <div class="box glass"><h3>Backup e impressão</h3><p style="font-size:.8rem;color:#475569;margin-top:-4px">Os dados ficam salvos neste navegador até conectarmos o banco de dados. Faça backup para passar ao seu sócio ou guardar.</p>
        <div class="row" style="flex-wrap:wrap"><button class="btn sm" id="bExp">Baixar backup</button><label class="btn sm lt" style="cursor:pointer">Restaurar backup<input type="file" id="bImp" accept="application/json" hidden></label><button class="btn sm lt" id="bPrint">Imprimir / PDF do dashboard</button></div></div>
    </div>
  </div>`;
  $('#repSeg').onclick = e => { const b = e.target.closest('button'); if (b) { repPeriod = b.dataset.p; renderReports(); } };
  $$('[data-exp]').forEach(b => b.onclick = () => exportCsv(b.dataset.exp));
  $('#sSave').onclick = () => { s.rate = parseFloat($('#sRate').value) || 5.8; s.upb = Math.max(1, parseInt($('#sUpb').value) || 1); Store.save(); renderTopValue(); toast('Configurações salvas'); };
  $('#bExp').onclick = () => download(`buyclub-estoque-backup-${today()}.json`, JSON.stringify(Store.data, null, 2), 'application/json');
  $('#bImp').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const d = JSON.parse(await f.text()); if (!d || !Array.isArray(d.movements)) throw 0; localStorage.setItem(KEY, JSON.stringify(d)); Store.load(); rerenderPage(); renderTopValue(); toast('Backup restaurado'); } catch (_) { toast('Arquivo de backup inválido'); } };
  $('#bPrint').onclick = () => { openTab('dashboard'); const p = $('#page-dashboard'); p.classList.add('print'); setTimeout(() => { print(); p.classList.remove('print'); }, 300); };
}
function exportCsv(kind) {
  const rate = Store.s.rate, d = today();
  if (kind === 'estoque') {
    const rows = [['ID', 'Setor', 'Marca', 'Produto', 'Quantidade', 'Preço R$', 'Preço US$', `Valor caixa (${Store.s.upb} un.) R$`, 'Valor caixa US$']];
    products.slice().sort((a, b) => a.sector.localeCompare(b.sector) || a.brand.localeCompare(b.brand, 'pt')).forEach(p => rows.push([p.id, SECTOR[p.sector].name, p.brand, p.name, 'Infinito', p.price ? br(p.price) : 'Sob consulta', p.price ? br(p.price / rate) : '', p.price ? br(p.price * Store.s.upb) : '', p.price ? br(p.price * Store.s.upb / rate) : '']));
    rows.push([], ['', '', '', 'TOTAL', '', '', '', br(stockValue()), br(stockValue() / rate)]);
    download(`estoque-buyclub-${d}.csv`, csv(rows));
  } else if (kind === 'saidas') {
    const rows = [['Data', 'Produto', 'Marca', 'Setor', 'Quantidade', 'Preço unit. R$', 'Total R$', 'Total US$', 'Clínica', 'Modo', 'Observação']];
    Store.data.movements.filter(m => inPeriod(m.date, repPeriod)).sort((a, b) => a.date.localeCompare(b.date)).forEach(m => { const p = byId.get(m.productId); rows.push([m.date.split('-').reverse().join('/'), p ? p.name : '#' + m.productId, p?.brand || '', p ? SECTOR[p.sector].name : '', m.qty, br(m.unitPrice), br(movValue(m)), br(movValue(m) / rate), m.clinicId ? clinicName(m.clinicId) : '', modeLabel(m.mode), m.note || '']); });
    download(`saidas-${repPeriod}-${d}.csv`, csv(rows));
  } else if (kind === 'clinicas') {
    const rows = [['Clínica', 'Responsável', 'Telefone', 'Cidade', 'Modo', 'Produto', 'Quantidade', 'Valor R$']];
    Store.data.clinics.forEach(c => { const items = c.items?.length ? c.items : [{}]; items.forEach(it => { const p = byId.get(it.productId); rows.push([c.name, c.owner, c.phone, c.city, modeLabel(c.mode), p ? p.name : '', it.qty || '', p?.price ? br(p.price * it.qty) : '']); }); });
    download(`clinicas-${d}.csv`, csv(rows));
  } else {
    const rows = [['Meta', 'Período', 'Aplicada a', 'Medida', 'Alvo', 'Atual', '%']];
    Store.data.goals.forEach(g => { const { cur, pct } = goalProgress(g); rows.push([g.name || scopeLabel(g), { dia: 'Diária', mes: 'Mensal', ano: 'Anual' }[g.period], scopeLabel(g), g.metric === 'valor' ? 'Faturamento R$' : 'Unidades', g.target, g.metric === 'valor' ? br(cur) : cur, pct.toFixed(0) + '%']); });
    download(`metas-${d}.csv`, csv(rows));
  }
  toast('Planilha exportada');
}

boot();
