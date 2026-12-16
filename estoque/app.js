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
    if (!this.data.hudSeeded) {
      // metas de exemplo para aparecer no galpão; o valor é editável na aba Metas ou tocando no card
      this.data.hudSeeded = true;
      this.data.goals.push(
        { id: uid(), name: 'Distribuir Synedica ampola', period: 'semana', metric: 'unidades', scope: 'produto', value: '234', target: 40, hud: true },
        { id: uid(), name: 'Faturamento do dia', period: 'dia', metric: 'valor', scope: 'total', value: null, target: 10000, hud: true });
      this.save();
    }
    if (!this.data.mapaSeeded) {
      // metas trazidas do mapa mental "Planejamento Geral — Empresas" (New Life: Meta Anual e Operação X1)
      this.data.mapaSeeded = true;
      this.data.goals.push(
        { id: 'mapa-anual-100', name: 'Meta anual: 100 clínicas', period: 'ano', metric: 'clinicas', scope: 'total', value: null, target: 100, hud: true, from: 'mapa' },
        { id: 'mapa-anual-ik-clinicas', name: '50 clínicas do IK', period: 'ano', metric: 'clinicas', scope: 'socio', value: 'IK', target: 50, hud: false, from: 'mapa' },
        { id: 'mapa-anual-cw-clinicas', name: '50 clínicas do CW', period: 'ano', metric: 'clinicas', scope: 'socio', value: 'CW', target: 50, hud: false, from: 'mapa' },
        { id: 'mapa-anual-ik-pecas', name: 'IK: mil peças no ano (R$ 50 mil)', period: 'ano', metric: 'unidades', scope: 'socio', value: 'IK', target: 1000, hud: false, from: 'mapa' },
        { id: 'mapa-anual-cw-pecas', name: 'CW: mil peças no ano (R$ 50 mil)', period: 'ano', metric: 'unidades', scope: 'socio', value: 'CW', target: 1000, hud: false, from: 'mapa' },
        { id: 'mapa-x1-cw', name: 'Operação X1 · CW: 50 peças (R$ 16 mil)', period: 'mes', metric: 'unidades', scope: 'socio', value: 'CW', target: 50, hud: false, from: 'mapa' },
        { id: 'mapa-x1-ik', name: 'Operação X1 · IK: 50 peças (R$ 16 mil)', period: 'mes', metric: 'unidades', scope: 'socio', value: 'IK', target: 50, hud: false, from: 'mapa' });
      this.save();
    }
  },
  save() { localStorage.setItem(KEY, JSON.stringify(this.data)); queueSync(); queueMapaProgress(); },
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
    onSelect: showSelection, onAgents: renderTeam, onStats: renderStats, onEvent: pushFeed,
  });
  window.bcWarehouse = wh;
  await wh.init(products, { dayMode: dayMode });
  updateDayBtn();
  renderTree(); renderTopValue(); renderTeam(wh.agents); renderHud();
  const S = wh.state; pushFeed({ kind: 'info', text: `Galpão ligado: ${wh.agents.length} pessoas, ${S.cranes.length} transelevadores e ${S.movers.length} veículos trabalhando` });
  setTimeout(() => $('#loading').classList.add('out'), 200);
  const t0 = tabFromHash(); if (t0 && t0 !== 'galpao') openTab(t0);
  addEventListener('hashchange', () => { const t = tabFromHash(); if (!t) return; if (t === 'mapa') { const ifr = $('#page-mapa iframe'); if (ifr) ifr.src = MAPA_URL + mapaHash; } openTab(t); });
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

// ---------------- Card de detalhes (status ao vivo, números e botões de ação) ----------------
const ICONS = {
  crane: '<path d="M4 21V4h3v17M17 21V4h3v17M4 4h16M7 11h10M10 11v6h4v-6"/>',
  truck: '<path d="M2 16V6h11v10M13 9h4l4 4v3h-8"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  forklift: '<path d="M3 17V9h6l3 4v4M17 3v15h4M12 14h5"/><circle cx="5.5" cy="18" r="1.8"/><circle cx="11" cy="18" r="1.8"/>',
  agv: '<rect x="3" y="9" width="18" height="7" rx="2"/><circle cx="7" cy="17.5" r="1.5"/><circle cx="17" cy="17.5" r="1.5"/><path d="M7 6h10"/>',
  belt: '<rect x="2" y="10" width="20" height="6" rx="3"/><circle cx="6" cy="13" r="1"/><circle cx="12" cy="13" r="1"/><circle cx="18" cy="13" r="1"/><path d="M8 5h8M13 3l3 2-3 2"/>',
  robot: '<path d="M4 21h9M8.5 21v-6l6-6M14.5 9l4 1M14.5 9l1-4"/><circle cx="8.5" cy="15" r="1.6"/>',
  rack: '<path d="M4 3v18M20 3v18M4 8h16M4 13h16M4 18h16"/>',
  room: '<path d="M3 21V4h12v17M15 9h6v12M7 8h4M7 12h4M7 16h4"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  pallet: '<path d="M3 15h18M3 19h18M5 15v4M12 15v4M19 15v4"/><rect x="5" y="6" width="14" height="9" rx="1"/>',
  box: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
};
const svgIcon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS[k] || ICONS.box}</svg>`;
function iconFor(info) {
  const t = ((info.type || '') + ' ' + (info.title || '')).toLowerCase();
  if (/transelevador/.test(t)) return ['crane', '#38bdf8'];
  if (/caminh|doca|recebimento/.test(t)) return ['truck', '#f59e0b'];
  if (/empilhadeira|paleteira/.test(t)) return ['forklift', '#fb923c'];
  if (/agv|rgv|carro/.test(t)) return ['agv', '#a78bfa'];
  if (/esteira|rolete|empilhador|mesa|coletor/.test(t)) return ['belt', '#22c55e'];
  if (/robô|braço|paletizador/.test(t)) return ['robot', '#f472b6'];
  if (/prateleira|corredor|porta-palete|estação/.test(t)) return ['rack', '#60a5fa'];
  if (/elétric|quadro|painel|recarga|carregador/.test(t)) return ['bolt', '#facc15'];
  if (/segurança|extintor|hidrante|saída|emergência|epi|socorro|espelho|cortina|placa|rota|incêndio/.test(t)) return ['shield', '#f87171'];
  if (/sala|escritório|vestiário|banheiro|refeitório|controle|portão|parede|piso|estrutura/.test(t)) return ['room', '#94a3b8'];
  if (/palete/.test(t)) return ['pallet', '#d6a35c'];
  return ['box', '#93c5fd'];
}
const stClass = s => /^parad|parado:|parada:|^desligad/i.test(s) ? 'stop' : /aguard|esperando|sem caminhão|fora/i.test(s) ? 'warn' : '';
const kpiHtml = rows => (rows || []).filter(Boolean).map(([l, v]) => `<div><small>${esc(l)}</small><b>${esc(v)}</b></div>`).join('');

let cardSel = null, cardSig = '', cardTimer = null;
function showSelection(sel) {
  const card = $('#card'); cardSel = sel; cardSig = ''; clearInterval(cardTimer);
  if (!sel) { card.classList.remove('show'); return; }
  card.innerHTML = cardHtml(sel);
  updateCard(); card.classList.add('show'); card.scrollTop = 0;
  cardTimer = setInterval(updateCard, 400);
}
function closeCard() { $('#card').classList.remove('show'); clearInterval(cardTimer); cardSel = null; wh && wh.deselect(); }
function cardHtml(sel) {
  const x = '<button class="x" aria-label="Fechar">×</button>';
  if (sel.kind === 'product') {
    const p = sel.product, s = SECTOR[p.sector];
    return `${x}<div class="ph" style="background-image:url('${esc(imageUrl(p.image, 600))}')"></div>
      <div class="ck-head" style="padding-right:0"><div class="ck-ic" style="background:${s.color}2e;color:${s.color}">${svgIcon('box')}</div><div><div class="ck-type">Produto · ${s.name} · ${esc(p.brand)}</div><h3>${esc(p.name)}</h3></div></div>
      <div class="price">${p.price ? fmtBRL(p.price) : 'Sob consulta'}${p.price ? `<small>${fmtUSD(p.price)} · cotação ${Store.s.rate.toFixed(2).replace('.', ',')}</small>` : '<small>Preço a consultar no site</small>'}</div>
      <div class="ck-st" id="ckSt"><i></i><span></span></div><div class="ck-kpis" id="ckKpis"></div>
      <div class="ck-sec">Ações</div><div class="ck-acts" id="ckActs"></div>`;
  }
  if (sel.kind === 'agent') {
    const a = sel.agent;
    return `${x}<div class="ck-head"><div class="av" style="width:44px;height:44px;font-size:.95rem;background:${a.color}">${esc(a.initials)}</div><div><div class="ck-type">Equipe · ${esc(a.role)}</div><h3>${esc(a.name)}</h3></div></div>
      ${a.sector ? `<div style="margin-top:8px"><span class="chip"><span class="dot" style="background:${SECTOR[a.sector].color}"></span>Setor ${SECTOR[a.sector].name}</span></div>` : ''}
      <div class="ck-st" id="ckSt"><i></i><span></span></div><div class="ck-kpis" id="ckKpis"></div>
      <p class="ck-desc">${esc(agentPurpose(a))}</p>
      <div class="ck-sec">Ações</div><div class="ck-acts" id="ckActs"></div>`;
  }
  const o = sel.info, [ic, col] = iconFor(o);
  return `${x}<div class="ck-head"><div class="ck-ic" style="background:${col}2e;color:${col}">${svgIcon(ic)}</div><div><div class="ck-type">${esc(o.type || 'Equipamento')}</div><h3>${esc(o.title)}</h3></div></div>
    ${o.status ? '<div class="ck-st" id="ckSt"><i></i><span></span></div>' : ''}<div class="ck-kpis" id="ckKpis"></div>
    ${o.desc ? `<p class="ck-desc">${esc(o.desc)}</p>` : ''}
    <div class="ck-sec" id="ckActsT">Ações</div><div class="ck-acts" id="ckActs"></div>`;
}
function liveOf(sel) {
  const S = wh.state;
  if (sel.kind === 'product') {
    const p = sel.product, pals = S.inst.filter(i => i.filled && i.product.id === p.id), it = S.slots.get(p.id);
    const out = pals.find(i => i.out), boxes = pals.reduce((t, i) => t + i.qty, 0);
    const status = sel.moving ? 'Caixa na esteira, indo para a expedição' : out ? `Palete na estação de separação (${out.code})` : it ? `Guardado no endereço ${it.code}` : 'Sem palete na prateleira agora';
    return { status, kpis: [['Endereço', it ? it.code : '—'], ['Paletes', pals.length], ['Caixas guardadas', num(boxes)], ['Unidades', '∞ sempre']] };
  }
  if (sel.kind === 'agent') {
    const a = sel.agent, k = [];
    if (a.kind === 'worker') { const sts = a.stations || []; k.push(['Separadas hoje', num(sts.reduce((t, s) => t + (s.total || 0), 0))], ['Estações', sts.length]); }
    else if (a.kind === 'boss') k.push(['Local', 'Sala de reunião'], ['Sócio', a.id === 'CW' ? 'IK' : 'CW']);
    else if (a.kind === 'staff' || a.kind === 'guard') k.push(['Local', a.place], ['Função', a.role]);
    else if (S.teoMover) k.push(['Viagens', S.teoMover.trips || 0], ['Distância', `${Math.round(S.teoMover.dist || 0)} m`]);
    return { status: 'Agora: ' + a.task, kpis: k };
  }
  const o = sel.info; let kpis = null; try { kpis = o.metrics ? o.metrics() : null; } catch (_) { }
  let status = ''; try { status = o.status ? o.status() : ''; } catch (_) { }
  return { status, kpis };
}
function updateCard() {
  if (!cardSel || !wh) return;
  const card = $('#card'); if (!card.classList.contains('show')) return;
  const live = liveOf(cardSel);
  const st = $('#ckSt'); if (st) { st.className = 'ck-st ' + stClass(live.status); st.lastChild.textContent = live.status; }
  const kp = $('#ckKpis'); if (kp) { const h = kpiHtml(live.kpis); if (kp.innerHTML !== h) kp.innerHTML = h; kp.style.display = h ? '' : 'none'; }
  const acts = wh.actionsFor(cardSel).map(a => ({ id: a.id, label: a.label, tone: a.tone || '' }));
  if (cardSel.kind === 'product') { acts.push({ id: 'app:out', label: 'Registrar saída', tone: 'main' }); acts.push({ id: 'app:site', label: 'Ver no site', href: `../?produto=${cardSel.product.id}` }); }
  const sig = JSON.stringify(acts);
  if (sig !== cardSig) {
    cardSig = sig; const el = $('#ckActs'); if (!el) return;
    el.innerHTML = acts.map(a => a.href ? `<a class="btn" href="${a.href}" target="_blank" rel="noopener">${esc(a.label)}</a>` : `<button class="btn ${a.tone}" data-act="${esc(a.id)}">${esc(a.label)}</button>`).join('');
    el.style.display = acts.length ? '' : 'none'; const t = $('#ckActsT'); if (t) t.style.display = acts.length ? '' : 'none';
  }
}
$('#card').addEventListener('click', e => {
  if (e.target.closest('.x')) { closeCard(); return; }
  const b = e.target.closest('[data-act]'); if (!b || !cardSel) return;
  const id = b.dataset.act, sel = cardSel;
  if (id === 'app:out') { openMovement({ productId: sel.product.id }); return; }
  const a = wh.actionsFor(sel).find(x => x.id === id);
  wh.runAction(sel, id); cardSig = ''; updateCard();
  if (a && !/seguir|ver |entrar|mostrar/i.test(a.label)) toast(a.label + ': feito');
});
function agentPurpose(a) {
  if (a.id === 'CW') return 'Chefe e sócio. Fica na sala de reunião com o IK definindo metas, clínicas parceiras e promoções. De vez em quando levanta e apresenta os números na TV.';
  if (a.id === 'IK') return 'Chefe e sócio. Fica na sala de reunião com o CW acompanhando pedidos, reposição e entregas, e atende ligações das clínicas parceiras.';
  if (a.purpose) return a.purpose;
  if (a.kind === 'forklift') return 'Opera a empilhadeira da célula de paletização: leva paletes de entrada para o robô, tira os paletes prontos e organiza a área.';
  return `Trabalha nas estações de separação de ${SECTOR[a.sector].name}: o transelevador traz o palete até a estação, ele separa as caixas e coloca na esteira que vai para as docas.`;
}
function renderTeam(agents) {
  $('#teamCount').textContent = `${agents.length} pessoas`;
  $('#teamList').innerHTML = agents.map(a => `<button class="member" data-agent="${a.id}"><span class="av" style="background:${a.color}">${esc(a.initials)}</span><span><b>${esc(a.name)} · <span style="font-weight:600;color:#64748b">${esc(a.role)}</span></b><small>${esc(a.task)}</small></span></button>`).join('');
}
$('#teamList').addEventListener('click', e => { const b = e.target.closest('[data-agent]'); if (b) { wh.focusAgent(b.dataset.agent); $('#team').classList.remove('open'); } });
function renderStats(s) {
  $('#stats').innerHTML = `<span>FPS <b>${s.fps}</b></span><span>Caixas <b>${s.boxes}</b></span><span>Na esteira <b>${s.moving}</b></span><span>Separados <b>${num(s.picked)}</b></span><span>Expedidos <b>${num(s.shipped)}</b></span><span>Reposições <b>${s.restocked}</b></span>`;
}

// ---------------- Feed ao vivo ----------------
const KIND_LABEL = { alerta: 'Alerta', ok: 'Liberado', estoque: 'Reposição', entrada: 'Entrada', saida: 'Saída', info: 'Info', vazios: 'Vazios', pedido: 'Pedido', meta: 'Meta' };
const feed = []; let feedTotal = 0;
function pushFeed(e) { feed.unshift({ kind: e.kind, text: e.text, t: e.t || Date.now(), fresh: true }); feedTotal++; if (feed.length > 40) feed.pop(); renderFeed(); }
const ago = t => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 5 ? 'agora' : s < 60 ? s + ' s' : Math.round(s / 60) + ' min'; };
function renderFeed() {
  const el = $('#feedList'); if (!el) return;
  el.innerHTML = feed.length ? feed.slice(0, 5).map(e => `<div class="fe${e.fresh ? ' new' : ''}"><span class="k k-${e.kind}">${KIND_LABEL[e.kind] || 'Info'}</span><span class="tx" title="${esc(e.text)}">${esc(e.text)}</span><span class="tm" data-t="${e.t}">${ago(e.t)}</span></div>`).join('')
    : '<div class="fe"><span class="k k-info">Info</span><span class="tx">Acompanhando o galpão…</span><span class="tm"></span></div>';
  feed.forEach(e => e.fresh = false);
  $('#feedCount').textContent = feedTotal ? `${num(feedTotal)} eventos` : '';
}
setInterval(() => $$('#feedList .tm[data-t]').forEach(x => x.textContent = ago(+x.dataset.t)), 1000);

// ---------------- Metas no galpão (usam as saídas registradas) ----------------
const PER_LABEL = { dia: 'Meta de hoje', semana: 'Meta da semana', mes: 'Meta do mês', ano: 'Meta do ano' };
const fmtShort = v => Store.s.currency === 'USD' ? fmtUSD(v) : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const goalDone = {};
function renderHud() {
  const el = $('#hud'); if (!el) return;
  const list = Store.data.goals.filter(g => g.hud).slice(0, 3);
  el.classList.toggle('folded', folds.has('hud'));
  el.innerHTML = `<button class="hfold glass" data-fold="hud" title="${folds.has('hud') ? 'Mostrar as metas' : 'Encolher as metas'}"><span class="fold"></span>Metas${list.length ? ' · ' + list.length : ''}</button>` + (list.length ? list.map(g => {
    const { cur, pct } = goalProgress(g); const f = v => goalFmt(g, v, true);
    if (goalDone[g.id] === false && pct >= 100) pushFeed({ kind: 'meta', text: `Meta batida: ${g.name || scopeLabel(g)} (${f(cur)})` });
    goalDone[g.id] = pct >= 100;
    return `<button class="g glass" data-hud-goal="${g.id}" title="Toque para editar a meta"><div class="gl"><span>${PER_LABEL[g.period] || 'Meta'}</span><b>${pct.toFixed(0)}%</b></div><div class="gn">${esc(g.name || scopeLabel(g))}</div><div class="gv"><b>${f(cur)}</b> de ${f(g.target)}</div><div class="prog ${pct >= 100 ? 'done' : ''}"><i style="width:${pct}%"></i></div></button>`;
  }).join('') : '<button class="g glass" data-hud-new="1"><div class="gl"><span>Metas</span></div><div class="gn">Defina uma meta para ver aqui</div><div class="gv">Toque para criar</div></button>')
    + '<button class="add glass" id="hudMov" title="Registrar saída do estoque"><span>＋</span>Saída</button>';
}
$('#hud').addEventListener('click', e => {
  if (e.target.closest('[data-fold]')) return;
  const g = e.target.closest('[data-hud-goal]'); if (g) { openGoal(Store.data.goals.find(x => x.id === g.dataset.hudGoal)); return; }
  if (e.target.closest('[data-hud-new]')) { openGoal({ period: 'semana', scope: 'total', metric: 'unidades', target: 100, hud: true }); return; }
  if (e.target.closest('#hudMov')) openMovement({});
});
setInterval(renderHud, 30000);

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
// ---------------- Cards que encolhem um a um (lembrado neste aparelho) ----------------
var folds = new Set(JSON.parse(localStorage.getItem('bcEstoque.fold') || (innerWidth < 760 ? '["team","hud"]' : '["team"]')));
function applyFolds() {
  ['side', 'team', 'feed', 'mini'].forEach(id => { const el = $('#' + id); if (!el) return; const f = folds.has(id); el.classList.toggle('folded', f); document.body.classList.toggle('f-' + id, f); const b = el.querySelector('.fold'); if (b) b.title = f ? 'Mostrar' : 'Encolher'; });
}
function toggleFold(id) {
  if (folds.has(id)) folds.delete(id); else folds.add(id);
  localStorage.setItem('bcEstoque.fold', JSON.stringify([...folds]));
  applyFolds(); if (id === 'hud') renderHud(); if (wh && id === 'mini') wh.refreshMini();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-fold]'); if (b) { e.stopPropagation(); toggleFold(b.dataset.fold); } }, true);
applyFolds();
// clique no minimapa leva a câmera até o ponto
$('#mini').addEventListener('click', e => { if (e.target.closest('.fold') || $('#mini').classList.contains('folded') || !wh) return; wh.goMini(e.clientX, e.clientY); });
// novas funções do mapa
function setMode(m) { $$('#viewBar [data-mode]').forEach(x => x.classList.toggle('on', x.dataset.mode === m)); if (wh) wh.setMode(m); }
function goHome() { if (wh) wh.home(); }
function toggleFull() { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => toast('Seu navegador não liberou a tela cheia')); }
document.addEventListener('fullscreenchange', () => $('#tFull').classList.toggle('on', !!document.fullscreenElement));
function savePhoto() {
  if (!wh) return;
  try { const a = document.createElement('a'); a.href = wh.snapshot(); a.download = `galpao-buyclub-${today()}.png`; a.click(); toast('Foto do galpão salva'); } catch (_) { toast('Não consegui salvar a foto'); }
}
$('#tHome').onclick = goHome; $('#tFull').onclick = toggleFull; $('#tPhoto').onclick = savePhoto;
$('#tHelp').onclick = () => { const p = $('#helpPop'); p.hidden = !p.hidden; $('#tHelp').classList.toggle('on', !p.hidden); if (!p.hidden) { $('#lvlPop').hidden = true; $('#tLvl').classList.toggle('on', +$('#lvlRange').value < 10); } };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || /input|textarea|select/i.test(e.target.tagName) || currentTab !== 'galpao') return;
  if ($('#modal').classList.contains('show')) { if (e.key === 'Escape') closeModal(); return; }
  const k = e.key.toLowerCase();
  if (k === 'h') goHome(); else if (k === 'f') toggleFull(); else if (k === 'p') savePhoto();
  else if (k === '2') setMode('2d'); else if (k === '3') setMode('3d');
  else if (k === 'n') $('#tLabels').click(); else if (k === 'c') $('#tClean').click(); else if (k === 'l') $('#tDay').click();
  else if (k === '?') $('#tHelp').click();
  else if (k === 'escape') { if (!$('#helpPop').hidden) $('#tHelp').click(); else closeCard(); }
});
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
  if (!is3d) closeCard();
  $('#labels').style.display = is3d ? '' : 'none';
  wh && wh.pause(!is3d);
  if (is3d && wh) wh.resize();
  rerenderPage();
}
function rerenderPage() {
  renderHud();
  if (currentTab === 'dashboard') renderDashboard();
  if (currentTab === 'metas') renderGoals();
  if (currentTab === 'clinicas') renderClinics();
  if (currentTab === 'relatorios') renderReports();
  if (currentTab === 'mapa') renderMapa();
}
// mapa mental dentro do estoque (mesmo login do mapa; abre no mapa indicado depois do #)
function renderMapa() {
  const pg = $('#page-mapa'); if (pg.querySelector('iframe')) return;
  pg.innerHTML = `<iframe src="${MAPA_URL}${mapaHash || ''}" title="Mapa mental" allow="clipboard-write; fullscreen"></iframe><a class="btn sm lt mapa-out" href="${MAPA_URL}" target="_blank" rel="noopener">Abrir em nova aba</a>`;
}
var mapaHash = '';
function tabFromHash() {
  const h = location.hash.slice(1);
  if (h === 'mapa' || h.startsWith('mapa/')) { mapaHash = h.startsWith('mapa/') ? '#' + h.slice(5) : ''; return 'mapa'; }
  return ['galpao', 'dashboard', 'metas', 'clinicas', 'relatorios'].includes(h) ? h : null;
}

// ---------------- Períodos e cálculos ----------------
let dashPeriod = 'mes';
function weekRange(ref = new Date()) {
  const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 12); const a = new Date(d); a.setDate(d.getDate() - (d.getDay() + 6) % 7);
  const b = new Date(a); b.setDate(a.getDate() + 6); return [a.toLocaleDateString('sv-SE'), b.toLocaleDateString('sv-SE')];
}
function inPeriod(dateStr, period, ref = new Date()) {
  const d = dateStr; const t = ref.toLocaleDateString('sv-SE');
  if (period === 'dia') return d === t;
  if (period === 'semana') { const [a, b] = weekRange(ref); return d >= a && d <= b; }
  if (period === 'mes') return d.slice(0, 7) === t.slice(0, 7);
  if (period === 'ano') return d.slice(0, 4) === t.slice(0, 4);
  return true;
}
const periodName = { dia: 'hoje', semana: 'esta semana', mes: 'este mês', ano: 'este ano', tudo: 'todo o período' };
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
  } else if (period === 'semana') {
    const start = new Date(weekRange()[0] + 'T12:00:00');
    ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].forEach((l, i) => { const d = new Date(start); d.setDate(start.getDate() + i); buckets.push({ k: d.toLocaleDateString('sv-SE'), l }); });
    movs.forEach(m => { const b = buckets.find(x => x.k === m.date); if (b) b.v = (b.v || 0) + movValue(m); });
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
      <div style="display:flex;gap:8px;flex-wrap:wrap"><div class="seg" id="dashSeg">${['dia', 'semana', 'mes', 'ano'].map(p => `<button data-p="${p}" class="${p === dashPeriod ? 'on' : ''}">${{ dia: 'Diário', semana: 'Semanal', mes: 'Mensal', ano: 'Anual' }[p]}</button>`).join('')}</div>
      <button class="btn" id="newMov">+ Registrar saída</button></div></div>
    <div class="grid g4">
      <div class="kpi glass"><div class="l">Valor do estoque</div><div class="v">${fmtBRL(stockValue())}</div><div class="s">${fmtUSD(stockValue())} · ${Store.s.upb} un. por caixa</div></div>
      <div class="kpi glass"><div class="l">Produtos em estoque</div><div class="v">${products.length} <span class="inf" style="font-size:1.1rem">∞</span></div><div class="s">${priced} com preço · ${products.length - priced} sob consulta</div></div>
      <div class="kpi glass"><div class="l">Saídas ${periodName[dashPeriod]}</div><div class="v">${num(units)} un.</div><div class="s">${movs.length} registros</div></div>
      <div class="kpi glass"><div class="l">Faturamento ${periodName[dashPeriod]}</div><div class="v">${money(revenue)}</div><div class="s">${Store.s.currency === 'USD' ? fmtBRL(revenue) : fmtUSD(revenue)}</div></div>
    </div>
    <div class="grid g2">
      <div class="box glass"><h3>Faturamento ${periodName[dashPeriod]}</h3>${timeline(movs, dashPeriod)}</div>
      <div class="box glass"><h3>Metas ${{ dia: 'diárias', semana: 'semanais', mes: 'mensais', ano: 'anuais' }[dashPeriod]}</h3>${goals.length ? goals.map(goalCard).join('') : '<div class="empty">Nenhuma meta para este período. Crie na aba Metas.</div>'}</div>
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
      pushFeed({ kind: 'pedido', text: `Saída registrada: ${qty} × ${p ? p.name : '#' + pid}${c ? ' para ' + c.name : ''}${m.unitPrice ? ' · ' + fmtBRL(m.unitPrice * qty) : ''}` });
      toast(`Saída registrada: ${qty} × ${p ? p.name : pid}`); renderTopValue(); rerenderPage();
    };
  });
}

// ---------------- Metas ----------------
function clinicRep(id) { const c = Store.data.clinics.find(x => x.id === id); return c ? c.rep || '' : ''; }
const METRIC_LABEL = { unidades: 'Unidades', valor: 'Faturamento', clinicas: 'Clínicas atendidas' };
function goalFmt(g, v, short) {
  if (g.metric === 'valor') return short ? fmtShort(v) : money(v);
  if (g.metric === 'clinicas') return num(v) + (v === 1 ? ' clínica' : ' clínicas');
  return num(v) + ' un.';
}
function goalMatches(g, m) {
  if (g.scope === 'socio') return !!m.clinicId && clinicRep(m.clinicId) === g.value;
  const p = byId.get(m.productId); if (!p) return g.scope === 'total';
  if (g.scope === 'setor') return p.sector === g.value;
  if (g.scope === 'marca') return p.brand === g.value;
  if (g.scope === 'produto') return p.id === +g.value;
  if (g.scope === 'clinica') return m.clinicId === g.value;
  return true;
}
function goalProgress(g) {
  const movs = Store.data.movements.filter(m => inPeriod(m.date, g.period) && goalMatches(g, m));
  const cur = g.metric === 'valor' ? movs.reduce((s, m) => s + movValue(m), 0)
    : g.metric === 'clinicas' ? new Set(movs.filter(m => m.clinicId).map(m => m.clinicId)).size
    : movs.reduce((s, m) => s + m.qty, 0);
  const man = manualSum(g);
  return { cur: cur + man, auto: cur, man, pct: g.target > 0 ? Math.min(100, (cur + man) / g.target * 100) : 0 };
}
// registros feitos à mão na meta ("ir batendo a meta"), somados às saídas do período
function manualSum(g) { return (g.entries || []).filter(e => inPeriod(e.date, g.period)).reduce((s, e) => s + (+e.v || 0), 0); }
function addGoalEntry(g, v, date, note) {
  g.entries = g.entries || [];
  g.entries.push({ id: uid(), date: date || today(), v, note: note || '', by: typeof syncWho === 'string' ? syncWho : '', ts: Date.now() });
  Store.save();
  const { pct } = goalProgress(g);
  toast(pct >= 100 ? `Meta batida: ${g.name || scopeLabel(g)}!` : `Registrado: ${goalFmt(g, v)} em ${g.name || scopeLabel(g)}`);
  if (pct >= 100) pushFeed({ kind: 'meta', text: `Meta batida: ${g.name || scopeLabel(g)}` });
  rerenderPage();
}
function openGoalEntry(g) {
  const unit = g.metric === 'valor' ? 'Valor (R$)' : g.metric === 'clinicas' ? 'Clínicas' : 'Peças';
  const quick = g.metric === 'valor' ? [500, 1000, 5000] : [1, 5, 10];
  const list = (g.entries || []).slice().sort((a, b) => (b.date + b.ts).localeCompare(a.date + a.ts)).slice(0, 12);
  const { cur, auto, man } = goalProgress(g);
  openModal(`<h3>Registrar na meta</h3>
    <p style="margin:-6px 0 12px;font-size:.85rem;color:#94a3b8"><b style="color:#e5e7eb">${esc(g.name || scopeLabel(g))}</b><br>${goalFmt(g, cur)} de ${goalFmt(g, g.target)}${man ? ` · ${goalFmt(g, auto)} pelas saídas e ${goalFmt(g, man)} registrados à mão` : ''}</p>
    <div class="f"><label>Registro rápido</label><div class="row" style="margin:0">${quick.map(q => `<button class="btn sm lt" data-quick="${q}">+ ${goalFmt(g, q)}</button>`).join('')}</div></div>
    <div class="f2"><div class="f"><label>${unit}</label><input id="eV" type="number" step="any" value="${quick[0]}"></div>
    <div class="f"><label>Data</label><input id="eD" type="date" value="${today()}"></div></div>
    <div class="f"><label>Observação (opcional)</label><input id="eN" placeholder="Ex.: Clínica Vida Plena fechou"></div>
    <div class="row" style="justify-content:flex-end"><button class="btn lt" data-close>Fechar</button><button class="btn" id="eSave">Registrar</button></div>
    ${list.length ? `<div class="f" style="margin-top:14px"><label>Últimos registros</label><table><tbody>${list.map(e => `<tr><td>${e.date.split('-').reverse().join('/')}</td><td><b>${goalFmt(g, +e.v)}</b></td><td style="color:#94a3b8">${esc(e.note || '')}${e.by ? ' · ' + esc(e.by) : ''}</td><td style="text-align:right"><button class="btn sm red" data-del-entry="${e.id}">Desfazer</button></td></tr>`).join('')}</tbody></table></div>` : ''}`, body => {
    body.querySelectorAll('[data-quick]').forEach(b => b.onclick = () => { addGoalEntry(g, +b.dataset.quick, today(), ''); openGoalEntry(g); });
    body.querySelector('#eSave').onclick = () => {
      const v = parseFloat(body.querySelector('#eV').value); if (!v) { body.querySelector('#eV').focus(); return; }
      addGoalEntry(g, v, body.querySelector('#eD').value, body.querySelector('#eN').value.trim()); closeModal();
    };
    body.querySelectorAll('[data-del-entry]').forEach(b => b.onclick = () => { g.entries = g.entries.filter(e => e.id !== b.dataset.delEntry); Store.save(); rerenderPage(); openGoalEntry(g); toast('Registro desfeito'); });
  });
}
function scopeLabel(g) {
  if (g.scope === 'setor') return 'Setor ' + (SECTOR[g.value]?.name || g.value);
  if (g.scope === 'marca') return 'Marca ' + g.value;
  if (g.scope === 'produto') return byId.get(+g.value)?.name || 'Produto #' + g.value;
  if (g.scope === 'clinica') return 'Clínica ' + clinicName(g.value);
  if (g.scope === 'socio') return 'Clínicas do ' + g.value;
  return 'Todo o estoque';
}
function goalCard(g) {
  const { cur, pct } = goalProgress(g); const f = v => goalFmt(g, v);
  return `<div class="goal" style="padding:10px 0"><div class="hd"><div><b>${esc(g.name || scopeLabel(g))}</b><div style="font-size:.74rem;color:#64748b">${scopeLabel(g)}</div></div><b>${pct.toFixed(0)}%</b></div>
    <div class="prog ${pct >= 100 ? 'done' : ''}"><i style="width:${pct}%"></i></div><div style="font-size:.76rem;color:#475569">${f(cur)} de ${f(g.target)}</div></div>`;
}
function renderGoals() {
  const groups = [['dia', 'Metas diárias'], ['semana', 'Metas semanais'], ['mes', 'Metas mensais'], ['ano', 'Metas anuais']];
  $('#page-metas').innerHTML = `<div class="pagewrap">
    <div class="ph-h glass"><div><h2>Metas de distribuição</h2><p>Defina metas diárias, semanais, mensais e anuais por produto, marca, setor, clínica ou sócio (CW e IK). O progresso soma as saídas registradas e o que você registrar à mão em "+ Registrar"; para contar por sócio, marque na clínica qual sócio a atende. As metas marcadas "No galpão 3D" aparecem no topo do galpão.</p></div><button class="btn" id="newGoal">+ Nova meta</button></div>
    ${groups.map(([p, t]) => { const list = Store.data.goals.filter(g => g.period === p); return `<div class="box glass"><h3>${t}</h3>
      ${list.length ? `<div class="grid g3">${list.map(g => { const { cur, pct } = goalProgress(g); const f = v => goalFmt(g, v); return `<div class="goal glass"><div class="hd"><div><b>${esc(g.name || scopeLabel(g))}</b><div style="font-size:.74rem;color:#64748b">${scopeLabel(g)} · ${METRIC_LABEL[g.metric] || 'Unidades'}${g.hud ? ' · No galpão 3D' : ''}${g.mapaRef ? ` · No mapa${mapaNodeOf(g) ? ': ' + esc(mapaNodeOf(g).text) : ''}` : ''}</div></div><span style="font-weight:800">${pct.toFixed(0)}%</span></div>
        <div class="prog ${pct >= 100 ? 'done' : ''}"><i style="width:${pct}%"></i></div><div style="font-size:.78rem;color:#475569">${f(cur)} de ${f(g.target)} · faltam ${f(Math.max(0, g.target - cur))}</div>
        <div class="row" style="margin-top:4px"><button class="btn sm" data-add-goal="${g.id}" title="Somar o que já foi feito">+ Registrar</button>${g.metric !== 'valor' ? `<button class="btn sm lt" data-plus1="${g.id}" title="Somar 1">+1</button>` : ''}<button class="btn sm lt" data-edit-goal="${g.id}">Editar</button><button class="btn sm red" data-del-goal="${g.id}">Excluir</button></div></div>`; }).join('')}</div>` : '<div class="empty">Nenhuma meta ainda.</div>'}</div>`; }).join('')}
    ${mapaGoalsHTML()}
  </div>`;
  $('#newGoal').onclick = () => openGoal();
  $$('[data-edit-goal]').forEach(b => b.onclick = () => openGoal(Store.data.goals.find(g => g.id === b.dataset.editGoal)));
  $$('[data-add-goal]').forEach(b => b.onclick = () => openGoalEntry(Store.data.goals.find(g => g.id === b.dataset.addGoal)));
  $$('[data-plus1]').forEach(b => b.onclick = () => addGoalEntry(Store.data.goals.find(g => g.id === b.dataset.plus1), 1, today(), ''));
  $$('[data-del-goal]').forEach(b => b.onclick = () => { if (!confirmInline(b)) return; Store.data.goals = Store.data.goals.filter(g => g.id !== b.dataset.delGoal); Store.save(); renderGoals(); });
}
function scopeValueField(scope, value) {
  if (scope === 'setor') return `<select id="gVal">${SECTORS.map(s => `<option value="${s.id}" ${s.id === value ? 'selected' : ''}>${s.name}</option>`).join('')}</select>`;
  if (scope === 'marca') { const brands = [...new Set(products.map(p => p.brand))].sort((a, b) => a.localeCompare(b, 'pt')); return `<select id="gVal">${brands.map(b => `<option ${b === value ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`; }
  if (scope === 'produto') return `<select id="gVal">${productOptions(value)}</select>`;
  if (scope === 'clinica') return Store.data.clinics.length ? `<select id="gVal">${Store.data.clinics.map(c => `<option value="${c.id}" ${c.id === value ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : '<input disabled value="Cadastre uma clínica primeiro">';
  if (scope === 'socio') return `<select id="gVal">${['CW', 'IK'].map(s => `<option ${s === value ? 'selected' : ''}>${s}</option>`).join('')}</select>`;
  return '<input disabled value="Todos os produtos">';
}
function mapaLinkOptions(g) {
  const cur = g.mapaRef ? g.mapaRef.m + '|' + g.mapaRef.n : '';
  let found = false;
  const opts = (mapaGoals || []).map(mg => `<optgroup label="${esc(mg.mapa + ' · ' + mg.title)}">${[{ id: mg.nodeId, text: mg.title, d: 0 }, ...mg.items.map(i => ({ ...i, d: i.d + 1 }))].map(i => { const v = mg.mapaId + '|' + i.id; if (v === cur) found = true; return `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${'  '.repeat(i.d)}${esc(i.text)}</option>`; }).join('')}</optgroup>`).join('');
  return opts + (cur && !found ? `<option value="${esc(cur)}" selected>Tópico ligado (entre para ver o nome)</option>` : '');
}
function mapaRefFrom(v, g) {
  if (!v) return (g.mapaRef || g.mapaUnlinked) && SEED_LINKS[g.id] ? { mapaUnlinked: true } : {};
  const [m, n] = v.split('|'); return { mapaRef: { m, n } };
}
function openGoal(g) {
  g = g || { period: 'mes', scope: 'total', metric: 'unidades', target: 100 };
  openModal(`<h3>${g.id ? 'Editar meta' : 'Nova meta'}</h3>
    <div class="f"><label>Nome da meta (opcional)</label><input id="gName" value="${esc(g.name || '')}" placeholder="Ex.: Retatrutide no mês"></div>
    <div class="f2"><div class="f"><label>Período</label><select id="gPer"><option value="dia">Diária</option><option value="semana">Semanal</option><option value="mes">Mensal</option><option value="ano">Anual</option></select></div>
    <div class="f"><label>Medir por</label><select id="gMet"><option value="unidades">Unidades</option><option value="valor">Faturamento (R$)</option><option value="clinicas">Clínicas atendidas</option></select></div></div>
    <div class="f2"><div class="f"><label>Aplicar a</label><select id="gScope"><option value="total">Todo o estoque</option><option value="setor">Setor</option><option value="marca">Marca</option><option value="produto">Produto</option><option value="clinica">Clínica</option><option value="socio">Sócio (CW ou IK)</option></select></div>
    <div class="f"><label>Seleção</label><div id="gValWrap">${scopeValueField(g.scope, g.value)}</div></div></div>
    <div class="f"><label>Meta</label><input id="gTarget" type="number" min="1" step="1" value="${g.target}"></div>
    <div class="f"><label>Mostrar o progresso no mapa mental</label><select id="gMapa"><option value="">Não mostrar</option>${mapaLinkOptions(g)}</select></div>
    <label style="display:flex;gap:8px;align-items:center;font-size:.85rem;font-weight:700;margin:-2px 0 8px;cursor:pointer"><input type="checkbox" id="gHud" ${g.hud ? 'checked' : ''} style="width:18px;height:18px;accent-color:#3b82f6"> Mostrar no topo do galpão 3D</label>
    <div class="row" style="justify-content:flex-end"><button class="btn lt" data-close>Cancelar</button><button class="btn" id="gSave">Salvar meta</button></div>`, body => {
    body.querySelector('#gPer').value = g.period; body.querySelector('#gMet').value = g.metric; body.querySelector('#gScope').value = g.scope;
    body.querySelector('#gScope').onchange = e => body.querySelector('#gValWrap').innerHTML = scopeValueField(e.target.value);
    body.querySelector('#gSave').onclick = () => {
      const scope = body.querySelector('#gScope').value; const vEl = body.querySelector('#gVal');
      const ng = { id: g.id || uid(), name: body.querySelector('#gName').value.trim(), period: body.querySelector('#gPer').value, metric: body.querySelector('#gMet').value, scope, value: vEl && !vEl.disabled ? vEl.value : null, target: Math.max(1, parseFloat(body.querySelector('#gTarget').value) || 1), hud: body.querySelector('#gHud').checked, ...(g.from ? { from: g.from } : {}), ...(g.entries ? { entries: g.entries } : {}), ...mapaRefFrom(body.querySelector('#gMapa').value, g) };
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
      return `<div class="box glass"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div><h3 style="margin:0 0 2px">${esc(c.name)}</h3><div style="font-size:.8rem;color:#475569">Responsável: <b>${esc(c.owner || '—')}</b>${c.rep ? ` · Sócio: <b>${esc(c.rep)}</b>` : ''}</div>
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
    <div class="f"><label>Sócio que atende</label><select id="cRep"><option value="">Nenhum</option><option>CW</option><option>IK</option></select></div></div>
    <div class="f2">
    <div class="f"><label>Modo</label><select id="cMode"><option value="compra">Compra (a clínica compra, nós entregamos)</option><option value="parceria">Parceria (a clínica prescreve, nós entregamos)</option></select></div></div>
    <div class="f"><label>Produtos com a clínica</label><div class="items" id="cItems">${(c.items || []).map(itemRow).join('')}</div><button class="btn sm lt" type="button" id="cAdd" style="margin-top:6px;align-self:flex-start">+ Adicionar produto</button></div>
    <div class="f"><label>Observações</label><textarea id="cNotes" rows="2">${esc(c.notes || '')}</textarea></div>
    <div class="row" style="justify-content:flex-end"><button class="btn lt" data-close>Cancelar</button><button class="btn" id="cSave">Salvar clínica</button></div>`, body => {
    body.querySelector('#cMode').value = c.mode; body.querySelector('#cRep').value = c.rep || '';
    body.querySelector('#cAdd').onclick = () => body.querySelector('#cItems').insertAdjacentHTML('beforeend', itemRow());
    body.querySelector('#cItems').onclick = e => { if (e.target.closest('[data-rm]')) e.target.closest('.item').remove(); };
    body.querySelector('#cSave').onclick = () => {
      const name = body.querySelector('#cName').value.trim(); if (!name) { body.querySelector('#cName').focus(); return; }
      const items = [...body.querySelectorAll('.item')].map(r => ({ productId: +r.querySelector('.iProd').value, qty: Math.max(1, parseInt(r.querySelector('.iQty').value) || 1) }));
      const nc = { id: c.id || uid(), createdAt: c.createdAt || Date.now(), name, owner: body.querySelector('#cOwner').value.trim(), phone: body.querySelector('#cPhone').value.trim(), city: body.querySelector('#cCity').value.trim(), mode: body.querySelector('#cMode').value, rep: body.querySelector('#cRep').value, items, notes: body.querySelector('#cNotes').value.trim() };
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
      pushFeed({ kind: 'pedido', text: `Entrega registrada: ${n} unidade(s) para ${c.name}` });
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
      <div class="seg" id="repSeg">${[['dia', 'Hoje'], ['semana', 'Semana'], ['mes', 'Mês'], ['ano', 'Ano'], ['tudo', 'Tudo']].map(([k, l]) => `<button data-p="${k}" class="${k === repPeriod ? 'on' : ''}">${l}</button>`).join('')}</div></div>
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
    Store.data.goals.forEach(g => { const { cur, pct } = goalProgress(g); rows.push([g.name || scopeLabel(g), { dia: 'Diária', semana: 'Semanal', mes: 'Mensal', ano: 'Anual' }[g.period], scopeLabel(g), g.metric === 'valor' ? 'Faturamento R$' : METRIC_LABEL[g.metric] || 'Unidades', g.target, g.metric === 'valor' ? br(cur) : cur, pct.toFixed(0) + '%']); });
    download(`metas-${d}.csv`, csv(rows));
  }
  toast('Planilha exportada');
}

// ---------------- Banco compartilhado (Supabase do mapa mental, login IK/CW) ----------------
// Tudo o que o estoque guarda (saídas, metas, clínicas, configurações) fica numa linha da tabela `estoque`.
// A aba Metas também lê, ao vivo, as metas escritas nos mapas mentais (tabela `mapas`).
const SUPA = { url: 'https://dhtopokdbgkheqhuinfu.supabase.co', key: 'sb_publishable_g08dpAXIBPK32BCgyYgKZQ_qap0qaZD', dom: '@brxpharma.com', row: 'buyclub' };
const MAPA_URL = 'https://mapa-operacao.vercel.app/';
const CID = uid(), myRevs = new Set();
var sb = null, syncUser = null, syncWho = '', saveT = null, writing = false, again = false, dirty = false, lastAt = null, canal = null;
var mapaGoals = null, mapaErr = '', mapaT = null;
const SYNC_TXT = { local: ['Entrar', 'Os dados estão só neste aparelho. Entre para sincronizar.'], wait: ['Conectando…', ''], saving: ['Salvando…', ''], ok: ['Sincronizado', 'Salvo no banco. Toque para sair.'], err: ['Erro ao salvar', 'Não consegui salvar no banco. Tentarei de novo na próxima alteração.'] };
function setSync(k) {
  const b = $('#syncBtn'); if (!b) return; const [t, tip] = SYNC_TXT[k];
  b.className = 'ib sync ' + k; b.title = tip; b.innerHTML = `<i></i>${t}${k === 'ok' && syncWho ? ' · ' + esc(syncWho) : ''}`;
}
function queueSync() {
  if (!syncUser) return; dirty = true; setSync('saving'); clearTimeout(saveT); saveT = setTimeout(flushSync, 700);
}
async function pushRemote(body) {
  const { data, error } = await sb.from('estoque').upsert({ id: SUPA.row, dados: body, rev: body.rev, atualizado_em: new Date().toISOString(), atualizado_por: syncWho }).select('atualizado_em').single();
  if (error) throw error; lastAt = data.atualizado_em;
}
async function flushSync() {
  saveT = null; if (!syncUser) return; if (writing) { again = true; return; } writing = true;
  const body = JSON.parse(JSON.stringify(Store.data)); body.rev = CID + ':' + Date.now(); myRevs.add(body.rev);
  try { await pushRemote(body); setSync('ok'); }
  catch (e) { await new Promise(r => setTimeout(r, 900)); try { await pushRemote(body); setSync('ok'); } catch (e2) { console.error(e2); setSync('err'); } }
  writing = false; if (again) { again = false; flushSync(); } else if (!saveT) dirty = false;
}
const goalSig = g => [g.name, g.period, g.metric, g.scope, g.value, g.target].join('|');
function mergeData(local, remote) {
  // primeira vez deste aparelho no banco: junta o que já estava aqui com o que está no banco
  const out = JSON.parse(JSON.stringify(remote));
  for (const k of ['movements', 'clinics', 'goals']) {
    const list = out[k] = out[k] || []; const ids = new Set(list.map(x => x.id));
    const sigs = new Set(k === 'goals' ? list.map(goalSig) : []);
    for (const x of local[k] || []) if (!ids.has(x.id) && !(k === 'goals' && sigs.has(goalSig(x)))) list.push(x);
  }
  out.hudSeeded = true; out.mapaSeeded = out.mapaSeeded || local.mapaSeeded;
  return out;
}
function applyData(d) {
  d = Object.assign({}, d); delete d.rev;
  localStorage.setItem(KEY, JSON.stringify(d)); Store.load(); renderTopValue(); rerenderPage(); queueMapaProgress();
}
function onRemote(row) {
  if (!row || !row.dados) return;
  if (row.atualizado_em) lastAt = row.atualizado_em;
  if (myRevs.has(row.rev) || dirty || writing) return;
  applyData(row.dados); setSync('ok');
}
async function startSync(session) {
  syncUser = session.user; syncWho = (syncUser.email || '').split('@')[0].toUpperCase(); setSync('wait');
  const { data, error } = await sb.from('estoque').select('dados,rev,atualizado_em').eq('id', SUPA.row).maybeSingle();
  if (error) { console.error(error); setSync('err'); toast('Não consegui ler o banco do estoque'); return; }
  const firstKey = 'bcEstoque.synced:' + syncUser.id;
  if (data && data.dados) {
    const merged = localStorage.getItem(firstKey) ? data.dados : mergeData(Store.data, data.dados);
    localStorage.setItem(firstKey, '1'); lastAt = data.atualizado_em;
    if (merged !== data.dados) { applyData(merged); flushSync(); } else { applyData(merged); setSync('ok'); }
  } else { localStorage.setItem(firstKey, '1'); flushSync(); }
  if (canal) sb.removeChannel(canal);
  canal = sb.channel('estoque-' + CID)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'estoque', filter: 'id=eq.' + SUPA.row }, p => onRemote(p.new))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'mapas' }, () => { clearTimeout(mapaT); mapaT = setTimeout(loadMapaGoals, 800); })
    .subscribe();
  loadMapaGoals();
}
setInterval(async () => {
  if (!syncUser || dirty || writing || document.hidden) return;
  const { data, error } = await sb.from('estoque').select('dados,rev,atualizado_em').eq('id', SUPA.row).maybeSingle();
  if (!error && data && data.atualizado_em !== lastAt) onRemote(data);
}, 20000);

// metas escritas no mapa mental: tópicos com "meta" no nome e tudo o que está abaixo deles
const semAcento = t => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
async function loadMapaGoals() {
  if (!sb || !syncUser) return;
  const { data, error } = await sb.from('mapas').select('id,nome,dono_nome,dados').order('atualizado_em', { ascending: false }).limit(60);
  if (error) { mapaErr = 'Não consegui ler os mapas mentais.'; mapaGoals = []; }
  else {
    mapaErr = ''; mapaGoals = []; mapaRaw = data || [];
    for (const m of data || []) {
      const S = m.dados; if (!S || !Array.isArray(S.nodes)) continue;
      const N = id => S.nodes.find(n => n.id === id);
      const kids = id => (S.edges || []).filter(e => e.tree && e.a === id).map(e => N(e.b)).filter(Boolean);
      for (const n of S.nodes) {
        if (n.root || !/\bmetas?\b/.test(semAcento(n.text))) continue;
        const items = []; const walk = (x, d) => kids(x.id).forEach(k => { items.push({ id: k.id, text: k.text, amt: k.amt, done: !!k.done, who: k.who, when: k.when, prog: k.prog, d }); walk(k, d + 1); });
        walk(n, 0); mapaGoals.push({ mapaId: m.id, mapa: m.nome, nodeId: n.id, title: n.text, items });
      }
    }
    linkSeedGoals();
  }
  if (currentTab === 'metas') renderGoals();
  queueMapaProgress();
}

// ---------------- Progresso das metas escrito no mapa mental ----------------
// cada meta pode estar ligada a um tópico do mapa (goal.mapaRef = { m: id do mapa, n: id do tópico });
// o estoque grava ali o progresso (node.prog) e o mapa mostra a barra no próprio tópico.
var mapaRaw = [], progT = null, progBusy = false;
const SEED_LINKS = {
  'mapa-anual-100': n => /^100 clinicas/.test(n.t),
  'mapa-anual-ik-clinicas': n => /^50 clinicas ik/.test(n.t),
  'mapa-anual-cw-clinicas': n => /^50 clinicas cw/.test(n.t),
  'mapa-anual-ik-pecas': n => /mil pecas/.test(n.t) && /^50 clinicas ik/.test(n.p),
  'mapa-anual-cw-pecas': n => /mil pecas/.test(n.t) && /^50 clinicas cw/.test(n.p),
  'mapa-x1-cw': n => /^cw: ?50 pecas/.test(n.t),
  'mapa-x1-ik': n => /^ik: ?50 pecas/.test(n.t),
};
function linkSeedGoals() {
  let changed = false;
  for (const g of Store.data.goals) {
    const test = SEED_LINKS[g.id]; if (!test || g.mapaRef || g.mapaUnlinked) continue;
    for (const m of mapaRaw) {
      const S = m.dados; if (!S || !Array.isArray(S.nodes)) continue;
      const parent = id => { const e = (S.edges || []).find(e => e.tree && e.b === id); return e ? S.nodes.find(x => x.id === e.a) : null; };
      const hit = S.nodes.find(n => test({ t: semAcento(n.text).trim(), p: semAcento(parent(n.id)?.text || '').trim() }));
      if (hit) { g.mapaRef = { m: m.id, n: hit.id }; changed = true; break; }
    }
  }
  if (changed) Store.save();
}
function mapaNodeOf(g) {
  if (!g.mapaRef) return null; const m = mapaRaw.find(x => x.id === g.mapaRef.m);
  return m && m.dados && Array.isArray(m.dados.nodes) ? m.dados.nodes.find(n => n.id === g.mapaRef.n) || null : null;
}
function progOf(g) {
  const { cur } = goalProgress(g);
  return { cur: Math.round(cur * 100) / 100, target: g.target, unit: g.metric === 'valor' ? 'R$' : g.metric === 'clinicas' ? 'clínicas' : 'un.', meta: g.name || scopeLabel(g) };
}
function queueMapaProgress() { if (!syncUser) return; clearTimeout(progT); progT = setTimeout(pushMapaProgress, 1500); }
async function pushMapaProgress() {
  if (!sb || !syncUser || progBusy) return; progBusy = true;
  try {
    const byMapa = {};
    for (const g of Store.data.goals) if (g.mapaRef) (byMapa[g.mapaRef.m] = byMapa[g.mapaRef.m] || []).push(g);
    for (const [mid, goals] of Object.entries(byMapa)) {
      const { data, error } = await sb.from('mapas').select('dados').eq('id', mid).maybeSingle();
      if (error || !data || !data.dados || !Array.isArray(data.dados.nodes)) continue;
      const d = data.dados; let changed = false;
      for (const g of goals) {
        const n = d.nodes.find(x => x.id === g.mapaRef.n); if (!n) continue;
        const pr = progOf(g), old = n.prog || {};
        if (old.cur !== pr.cur || old.target !== pr.target || old.unit !== pr.unit || old.meta !== pr.meta) { n.prog = { ...pr, at: new Date().toISOString() }; changed = true; }
      }
      if (!changed) continue;
      d.rev = 'estoque:' + CID + ':' + Date.now();
      const { error: e2 } = await sb.from('mapas').update({ dados: d, rev: d.rev, atualizado_em: new Date().toISOString() }).eq('id', mid);
      if (e2) console.error('mapa', e2);
    }
  } catch (e) { console.error(e); }
  progBusy = false;
}
const amtTxt = a => !a || a.v == null ? '' : a.c === 'USD' ? fmtUSD(a.v * Store.s.rate) : a.c === 'PYG' ? '₲ ' + num(a.v) : fmtBRL(a.v);
function mapaGoalsHTML() {
  const head = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3 style="margin:0">Metas do mapa mental</h3><button class="btn sm lt" data-open-mapa>Abrir mapa mental</button></div>`;
  let body;
  if (!syncUser) body = `<div class="empty">Entre com seu usuário (IK ou CW) para sincronizar o estoque e ver aqui, ao vivo, as metas do mapa mental. <button class="btn sm" data-login>Entrar</button></div>`;
  else if (mapaGoals === null) body = '<div class="empty">Carregando metas do mapa mental…</div>';
  else if (mapaErr) body = `<div class="empty">${esc(mapaErr)}</div>`;
  else if (!mapaGoals.length) body = '<div class="empty">Nenhum tópico com "Meta" no nome nos seus mapas. Crie um tópico como "Metas do mês" no mapa e as metas abaixo dele aparecem aqui.</div>';
  else body = `<div class="grid g3">${mapaGoals.map(g => `<div class="goal glass"><div class="hd"><div><b>${esc(g.title)}</b><div style="font-size:.74rem;color:#64748b">${esc(g.mapa)}</div></div><button class="btn sm lt" data-open-mapa="${esc(g.mapaId)}">Ver no mapa</button></div>
    ${g.items.length ? `<ul style="list-style:none;margin:6px 0 0;padding:0;font-size:.82rem">${g.items.map(i => `<li style="padding:3px 0 3px ${i.d * 14}px;${i.done ? 'text-decoration:line-through;opacity:.6' : ''}">${i.d ? '↳ ' : '• '}${esc(i.text)}${i.amt ? ` <b>${amtTxt(i.amt)}</b>` : ''}${i.who ? ` <span style="color:#64748b">· ${esc(i.who)}</span>` : ''}</li>`).join('')}</ul>` : '<div class="empty" style="padding:6px 0">Sem itens abaixo deste tópico</div>'}</div>`).join('')}</div>`;
  return `<div class="box glass">${head}${body}</div>`;
}
function openLogin() {
  if (syncUser) {
    openModal(`<h3>Banco do estoque</h3><p style="font-size:.85rem;color:#475569">Conectado como <b>${esc(syncWho)}</b>. Saídas, metas e clínicas são salvas no mesmo banco do mapa mental e aparecem em todos os aparelhos.</p>
      <div class="row" style="justify-content:flex-end"><button class="btn lt" data-close>Fechar</button><button class="btn red" id="lOut">Sair</button></div>`, body => {
      body.querySelector('#lOut').onclick = async () => { await sb.auth.signOut(); location.reload(); };
    });
    return;
  }
  if (!sb) { toast('Não consegui carregar a conexão com o banco. Recarregue a página.'); return; }
  openModal(`<h3>Entrar para sincronizar</h3><p style="font-size:.85rem;color:#475569">Use o mesmo usuário e senha do mapa mental.</p>
    <div class="f"><label>Usuário</label><input id="lUser" placeholder="IK ou CW" autocomplete="username"></div>
    <div class="f"><label>Senha</label><input id="lPass" type="password" autocomplete="current-password"></div>
    <p id="lErr" style="color:#ef4444;font-size:.8rem;min-height:1em;margin:0"></p>
    <div class="row" style="justify-content:flex-end"><button class="btn lt" data-close>Cancelar</button><button class="btn" id="lGo">Entrar</button></div>`, body => {
    const go = async () => {
      const u = body.querySelector('#lUser').value.trim().toLowerCase(), pw = body.querySelector('#lPass').value; if (!u || !pw) return;
      const btn = body.querySelector('#lGo'); btn.disabled = true; btn.textContent = 'Entrando…';
      const { data, error } = await sb.auth.signInWithPassword({ email: u.includes('@') ? u : u + SUPA.dom, password: pw });
      btn.disabled = false; btn.textContent = 'Entrar';
      if (error) { body.querySelector('#lErr').textContent = 'Usuário ou senha não conferem.'; return; }
      closeModal(); toast('Conectado. Sincronizando…'); startSync(data.session);
    };
    body.querySelector('#lGo').onclick = go; body.querySelector('#lPass').onkeydown = e => { if (e.key === 'Enter') go(); };
    setTimeout(() => body.querySelector('#lUser').focus(), 50);
  });
}
$('#syncBtn').onclick = openLogin;
$('#page-metas').addEventListener('click', e => {
  if (e.target.closest('[data-login]')) openLogin();
  const m = e.target.closest('[data-open-mapa]');
  if (m) { const id = m.dataset.openMapa; const pg = $('#page-mapa'); const ifr = pg.querySelector('iframe'); mapaHash = id ? '#m-' + id : ''; if (ifr) ifr.src = MAPA_URL + mapaHash; openTab('mapa'); }
});
setSync('local');
(async () => {
  if (!window.supabase) return;
  sb = window.supabase.createClient(SUPA.url, SUPA.key);
  const { data } = await sb.auth.getSession();
  if (data && data.session) startSync(data.session);
})();

boot();
