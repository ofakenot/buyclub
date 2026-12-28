// Hub das empresas (IK e CW). Cada empresa tem a sua pasta em /hub e a sua linha
// na tabela `estoque` do Supabase (id "hub:<empresa>"), protegida pelo login.
// Este repositório é público: aqui só ficam nomes e endereços. Status, metas,
// tarefas e anotações ficam no banco.
(function () {
'use strict';
const SUPA = { url: 'https://dhtopokdbgkheqhuinfu.supabase.co', key: 'sb_publishable_g08dpAXIBPK32BCgyYgKZQ_qap0qaZD', dom: '@brxpharma.com' };
const MAPA_URL = 'https://mapa-operacao.vercel.app/';
const EMPRESAS = [
  { id: 'opro-ac', nome: 'OPRO.AC', grupo: 'opro', path: 'opro/opro-ac/', site: 'https://opro.ac', cor: '#0a84ff' },
  { id: 'rescate-py', nome: 'Rescate PY', grupo: 'opro', path: 'opro/rescate-py/', cor: '#ff453a' },
  { id: 'wupe', nome: 'Wupe', grupo: 'opro', path: 'opro/wupe/', cor: '#30d158' },
  { id: 'buyclub', nome: 'Buy Club', path: 'buyclub/', site: 'https://buyclub.us', cor: '#ff9f0a' },
  { id: 'new-life', nome: 'New Life', path: 'new-life/', site: 'https://newlifelabs.us', cor: '#64d2ff' },
  { id: 'elaplas', nome: 'Elaplas', path: 'elaplas/', site: 'https://elaplas.co', cor: '#ffd60a' },
  { id: 'fofy', nome: 'Fofy', path: 'fofy/', site: 'https://fofy.my', cor: '#ff375f' },
  { id: 'yiss', nome: 'Yiss', path: 'yiss/', site: 'https://yiss.my', cor: '#bf5af2' },
];
const STATUS = { ativa: 'Ativa', andamento: 'Em andamento', atencao: 'Precisa de atenção', planejada: 'Planejada', parada: 'Parada' };
const VARIAS = { ativa: 'ativas', andamento: 'em andamento', atencao: 'precisam de atenção', planejada: 'planejadas', parada: 'paradas' };
const byId = Object.fromEntries(EMPRESAS.map(e => [e.id, e]));
const PAGE = document.body.dataset.pagina || 'home';
const emp = byId[PAGE] || null;

const $ = (s, r) => (r || document).querySelector(s);
const app = $('#app');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = v => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(+v || 0);
const hoje = () => new Date().toLocaleDateString('sv-SE');
const dataBR = d => /^\d{4}-\d\d-\d\d$/.test(d || '') ? d.split('-').reverse().join('/') : '';
const webUrl = u => /^https?:\/\//i.test(u || '') ? u : '';
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

let sb = null, quem = '', userId = '', sync = 'ok';
const dados = {};           // id da empresa -> dados
let estoque = null;         // linha "buyclub" do /estoque, só leitura
let mapa = null, mapaErro = '';  // mapa mental ligado à empresa aberta
let vista = null;           // zoom do mapa

// ---------- dados ----------
const txt = (v, n) => String(v == null ? '' : v).slice(0, n);
const lista = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const data = v => dataBR(v) ? v : '';
const numOuNada = v => v === '' || v == null || !isFinite(+v) ? null : +v;
function limpar(d) {
  d = d && typeof d === 'object' ? d : {};
  return {
    status: STATUS[d.status] ? d.status : '', foco: txt(d.foco, 200), previsto: txt(d.previsto, 80), site: webUrl(d.site) ? txt(d.site, 300) : '',
    metas: lista(d.metas).map(g => ({ id: txt(g.id, 40) || uid(), nome: txt(g.nome, 200), atual: numOuNada(g.atual) || 0, alvo: numOuNada(g.alvo), unidade: txt(g.unidade, 30), prazo: data(g.prazo) })),
    tarefas: lista(d.tarefas).map(t => ({ id: txt(t.id, 40) || uid(), texto: txt(t.texto, 300), feita: !!t.feita, quem: txt(t.quem, 40), prazo: data(t.prazo) })),
    notas: txt(d.notas, 20000), mapaId: txt(d.mapaId, 80),
  };
}
const vazio = d => !d || !(d.status || d.foco || d.previsto || d.site || d.notas || d.mapaId || d.metas.length || d.tarefas.length);
const de = id => dados[id] || (dados[id] = limpar());

async function carregar() {
  const ids = EMPRESAS.map(e => 'hub:' + e.id).concat('buyclub');
  const { data: rows, error } = await sb.from('estoque').select('id,dados').in('id', ids);
  if (error) throw error;
  const novo = {}; estoque = null;
  for (const r of rows || []) { if (r.id === 'buyclub') estoque = r.dados; else novo[r.id.slice(4)] = limpar(r.dados); }
  for (const e of EMPRESAS) if (!(porSalvar[e.id] || []).length) dados[e.id] = novo[e.id] || limpar();
}
// Cada mudança é refeita em cima da versão mais nova do banco, para IK e CW não apagarem um ao outro.
// Se a internet cair, a mudança fica em `porSalvar` e é tentada de novo.
const porSalvar = {}; let fila = Promise.resolve();
const temPendente = () => Object.values(porSalvar).some(l => l.length);
function mudar(id, fn) {
  const local = limpar(de(id)); fn(local); dados[id] = local;
  (porSalvar[id] = porSalvar[id] || []).push(fn); setSync('saving');
  return enviar(id);
}
function enviar(id) {
  const p = fila.then(async () => {
    const fns = (porSalvar[id] || []).slice(); if (!fns.length) return;
    const r = await sb.from('estoque').select('dados').eq('id', 'hub:' + id).maybeSingle();
    if (r.error) throw r.error;
    const d = limpar(r.data && r.data.dados); fns.forEach(f => f(d));
    const w = await sb.from('estoque').upsert({ id: 'hub:' + id, dados: d, rev: uid(), atualizado_em: new Date().toISOString(), atualizado_por: quem });
    if (w.error) throw w.error;
    porSalvar[id] = porSalvar[id].filter(f => !fns.includes(f));
    if (!porSalvar[id].length) dados[id] = d;
  });
  fila = p.catch(() => {});
  return p.then(() => { if (!temPendente()) setSync('ok'); return true; },
    e => { console.error(e); setSync('err'); toast('Ainda não salvou. Vou tentar de novo; deixe esta página aberta.'); return false; });
}
const reenviar = () => Object.keys(porSalvar).forEach(id => { if (porSalvar[id].length) enviar(id); });
addEventListener('online', reenviar);
function setSync(k) { sync = k; const el = $('#sync'); if (el) { el.className = 'sync ' + k; $('span', el).textContent = { ok: 'Salvo', saving: 'Salvando…', err: 'Não salvou' }[k]; } }

// Metas do /estoque, com a mesma conta de lá (por marca ou setor depende do catálogo, então só mostra o alvo).
function metasEstoque() {
  if (!estoque) return [];
  const mov = lista(estoque.movements), cli = lista(estoque.clinics), agora = new Date(), t = hoje();
  const seg = new Date(agora); seg.setDate(agora.getDate() - (agora.getDay() + 6) % 7);
  const dom = new Date(seg); dom.setDate(seg.getDate() + 6);
  const a = seg.toLocaleDateString('sv-SE'), b = dom.toLocaleDateString('sv-SE');
  const no = (d, p) => { d = String(d || ''); return p === 'dia' ? d === t : p === 'semana' ? d >= a && d <= b : p === 'mes' ? d.slice(0, 7) === t.slice(0, 7) : p === 'ano' ? d.slice(0, 4) === t.slice(0, 4) : true; };
  return lista(estoque.goals).map(g => {
    const sabe = g.scope !== 'marca' && g.scope !== 'setor';
    const ms = mov.filter(m => no(m.date, g.period) && (g.scope === 'produto' ? +m.productId === +g.value : g.scope === 'clinica' ? m.clinicId === g.value
      : g.scope === 'socio' ? !!m.clinicId && (cli.find(c => c.id === m.clinicId) || {}).rep === g.value : true));
    const auto = g.metric === 'valor' ? ms.reduce((s, m) => s + (+m.unitPrice || 0) * (+m.qty || 0), 0) : g.metric === 'clinicas' ? new Set(ms.map(m => m.clinicId).filter(Boolean)).size : ms.reduce((s, m) => s + (+m.qty || 0), 0);
    const mao = lista(g.entries).filter(e => no(e.date, g.period)).reduce((s, e) => s + (+e.v || 0), 0);
    return { nome: g.name || 'Meta do estoque', atual: sabe ? auto + mao : null, alvo: +g.target || 0, unidade: g.metric === 'valor' ? 'R$' : g.metric === 'clinicas' ? 'clínicas' : 'un.', periodo: { dia: 'hoje', semana: 'esta semana', mes: 'este mês', ano: 'este ano' }[g.period] || '' };
  });
}

// ---------- pedaços de tela ----------
const pct = g => g.alvo > 0 && g.atual != null ? Math.min(100, Math.max(0, g.atual / g.alvo * 100)) : 0;
const comUn = (v, u) => u === 'R$' || u === 'US$' || u === '₲' ? `${u} ${num(v)}` : num(v) + (u ? ' ' + u : '');
const barra = g => `<div class="prog${pct(g) >= 100 ? ' done' : ''}"><i style="width:${pct(g).toFixed(1)}%"></i></div>`;
const valor = g => g.atual == null ? `Alvo: ${comUn(g.alvo, g.unidade)}` : g.alvo > 0 ? `${num(g.atual)} de ${comUn(g.alvo, g.unidade)}` : 'Sem número definido';
const pill = s => `<span class="pill ${s}">${STATUS[s] || 'Sem status'}</span>`;
const abertas = d => d.tarefas.filter(t => !t.feita);
const metasDe = e => { const m = de(e.id).metas; return e.id === 'buyclub' && !m.length ? metasEstoque() : m; };

function topo() {
  const g = emp && emp.grupo === 'opro';
  const trilha = PAGE === 'home' ? '' : `<span>/</span>${g ? '<a href="/hub/opro/">OPRO</a><span>/</span>' : ''}<b>${esc(emp ? emp.nome : 'OPRO')}</b>`;
  return `<header class="top glass"><a class="brand" href="/hub/">Hub</a><nav class="crumb" aria-label="Você está em">${trilha}</nav>
    <div class="sync ${sync}" id="sync" role="status"><i></i><span>${{ ok: 'Salvo', saving: 'Salvando…', err: 'Não salvou' }[sync]}</span></div>
    <button class="btn" data-a="sair" title="Sair da conta">${esc(quem)} · Sair</button></header>`;
}
function cartao(e) {
  const d = de(e.id), g = metasDe(e)[0], ab = abertas(d);
  return `<a class="co glass" href="/hub/${e.path}"><div class="hd"><h3>${esc(e.nome)}</h3>${pill(d.status)}</div>
    ${d.foco || d.previsto ? `<div class="foco">${esc(d.foco || 'Previsto: ' + d.previsto)}</div>` : ''}
    <div class="ft">${g ? `<div>${esc(g.nome)}<br>${esc(valor(g))}</div>${g.atual != null && g.alvo > 0 ? barra(g) : ''}` : '<div>Nenhuma meta ainda</div>'}
    ${ab.length ? `<div class="nx">Próximo: ${esc(ab[0].texto)}</div>` : ''}</div></a>`;
}
const caixaMapa = (titulo, extra) => `<section class="box glass"><div class="bh"><h2>${titulo}</h2><div class="acts">${extra || ''}</div></div>
  <div class="map" id="map"></div></section>`;

function telaHome() {
  const novo = EMPRESAS.every(e => vazio(de(e.id)));
  const n = {}; EMPRESAS.forEach(e => { const s = de(e.id).status; if (s) n[s] = (n[s] || 0) + 1; });
  const tarefas = EMPRESAS.reduce((s, e) => s + abertas(de(e.id)).length, 0);
  const resumo = Object.keys(STATUS).filter(s => n[s]).map(s => `${n[s]} ${n[s] > 1 ? VARIAS[s] : STATUS[s].toLowerCase()}`).concat(tarefas ? plural(tarefas, 'tarefa aberta', 'tarefas abertas') : []).join(' · ');
  const soltas = EMPRESAS.filter(e => !e.grupo);
  return `<div class="head"><div><h1>Empresas</h1><p>${resumo ? esc(resumo) : 'Clique em uma empresa para preencher status, metas e tarefas.'}</p></div></div>
    ${novo ? `<div class="start glass"><div><b>O hub ainda está vazio</b><p>Importe o arquivo com os dados iniciais ou abra uma empresa e preencha direto.</p></div><button class="btn pri" data-a="importar">Importar dados</button></div>` : ''}
    <div class="sect"><h2>Grupo OPRO</h2><a href="/hub/opro/">Abrir o grupo</a></div><div class="grid">${EMPRESAS.filter(e => e.grupo === 'opro').map(cartao).join('')}</div>
    <div class="sect"><h2>Outras empresas</h2></div><div class="grid">${soltas.map(cartao).join('')}</div>
    <div class="sect"></div>${caixaMapa('Mapa mental das empresas', `<a class="btn" href="${MAPA_URL}" target="_blank" rel="noopener">Abrir meus mapas</a>`)}
    <div class="acts" style="margin-top:18px"><button class="btn txt" data-a="exportar">Baixar cópia dos dados</button>${novo ? '' : '<button class="btn txt" data-a="importar">Importar dados</button>'}</div>`;
}
function telaGrupo() {
  return `<div class="head"><div><h1>OPRO</h1><p>As três frentes do grupo.</p></div></div>
    <div class="grid" style="margin-bottom:14px">${EMPRESAS.filter(e => e.grupo === 'opro').map(cartao).join('')}</div>${caixaMapa('Mapa mental do grupo')}`;
}
function telaEmpresa() {
  const d = de(emp.id), site = d.site || emp.site || '', ab = abertas(d), feitas = d.tarefas.filter(t => t.feita), me = emp.id === 'buyclub' ? metasEstoque() : [];
  const tarefa = t => `<div class="task${t.feita ? ' done' : ''}"><label><input type="checkbox" data-tarefa="${esc(t.id)}"${t.feita ? ' checked' : ''}><span>${esc(t.texto)}${t.quem || t.prazo ? `<small class="${!t.feita && t.prazo && t.prazo < hoje() ? 'late' : ''}">${esc([t.quem, t.prazo && 'até ' + dataBR(t.prazo)].filter(Boolean).join(' · '))}</small>` : ''}</span></label><button class="ic" data-a="tarefa" data-id="${esc(t.id)}" aria-label="Editar tarefa: ${esc(t.texto)}">Editar</button></div>`;
  const meta = g => `<div class="goal"><div class="r"><b>${esc(g.nome)}</b>${g.alvo > 0 && g.atual != null ? `<span>${pct(g).toFixed(0)}%</span>` : ''}</div>${g.alvo > 0 && g.atual != null ? barra(g) : ''}
    <div class="r"><div class="v">${esc(valor(g))}${g.prazo ? ` · até ${dataBR(g.prazo)}` : ''}${g.periodo ? ` · ${g.periodo}` : ''}</div>${g.id ? `<button class="ic" data-a="meta" data-id="${esc(g.id)}" aria-label="Atualizar meta: ${esc(g.nome)}">Atualizar</button>` : ''}</div></div>`;
  return `<div class="head"><div><h1>${esc(emp.nome)}</h1><p>${d.foco ? esc(d.foco) : 'Defina o foco desta empresa.'}</p></div>
      <div class="acts">${emp.id === 'buyclub' ? '<a class="btn" href="/estoque/">Abrir estoque</a>' : ''}<button class="btn pri" data-a="editar">Editar status e foco</button></div></div>
    <dl class="info glass"><div><dt>Status</dt><dd>${pill(d.status)}</dd></div><div><dt>Previsto para</dt><dd>${d.previsto ? esc(d.previsto) : 'Não definido'}</dd></div>
      <div><dt>Site</dt><dd>${webUrl(site) ? `<a href="${esc(site)}" target="_blank" rel="noopener">${esc(site.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : 'Não definido'}</dd></div></dl>
    <div class="cols"><div>
      <section class="box glass"><div class="bh"><h2>Metas</h2><button class="btn" data-a="meta">Nova meta</button></div>${d.metas.map(meta).join('') || '<div class="empty">Nenhuma meta ainda. Crie a primeira com um número para acompanhar.</div>'}</section>
      ${me.length ? `<section class="box glass"><div class="bh"><h2>Metas do estoque</h2><small>Só leitura, vem do /estoque</small></div>${me.map(meta).join('')}</section>` : ''}
    </div><div>
      <section class="box glass"><div class="bh"><h2>Tarefas</h2><small>${ab.length ? plural(ab.length, 'aberta', 'abertas') : ''}</small></div>
        ${ab.map(tarefa).join('') || '<div class="empty">Nenhuma tarefa aberta.</div>'}
        <form class="add" id="novaTarefa"><input name="t" maxlength="300" placeholder="Nova tarefa" aria-label="Nova tarefa" autocomplete="off"><button class="btn">Adicionar</button></form>
        ${feitas.length ? `<details style="margin-top:12px"><summary class="empty" style="cursor:pointer">${plural(feitas.length, 'concluída', 'concluídas')}</summary>${feitas.map(tarefa).join('')}</details>` : ''}</section>
      <section class="box glass"><div class="bh"><h2>Anotações</h2></div><textarea id="notas" maxlength="20000" aria-label="Anotações" placeholder="Escreva aqui. Salva sozinho.">${esc(d.notas)}</textarea></section>
    </div></div>
    <div style="height:14px"></div>${caixaMapa(d.mapaId && mapa ? 'Mapa mental: ' + esc(mapa.nome || 'sem nome') : 'Mapa mental', d.mapaId
      ? `<a class="btn pri" href="${MAPA_URL}#m-${encodeURIComponent(d.mapaId)}" target="_blank" rel="noopener">Abrir para editar</a><button class="btn" data-a="ligar">Trocar mapa</button>`
      : '<button class="btn pri" data-a="criarMapa">Criar mapa editável</button><button class="btn" data-a="ligar">Usar um mapa que já existe</button>')}
    ${mapaErro ? `<p class="empty">${esc(mapaErro)}</p>` : ''}`;
}
let adiado = false;
function render() {
  const f = document.activeElement;
  if (f && app.contains(f) && f.matches('input:not([type=checkbox]),textarea')) { adiado = true; return; }
  adiado = false;
  const aberto = $('details', app) && $('details', app).open, y = scrollY;
  app.innerHTML = topo() + (emp ? telaEmpresa() : PAGE === 'opro' ? telaGrupo() : telaHome());
  if (aberto && $('details', app)) $('details', app).open = true;
  desenharMapa(); scrollTo(0, y);
}
app.addEventListener('focusout', () => setTimeout(() => { if (adiado) render(); }, 350));

// ---------- mapa mental ----------
const corta = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
const no = (t, filhos, extra) => Object.assign({ t, filhos: filhos || [] }, extra);
function arvoreEmpresa(e, resumida) {
  const d = de(e.id), metas = metasDe(e), ab = abertas(d), ramos = [];
  if (resumida) {
    metas.slice(0, 2).forEach(g => ramos.push(no(g.nome)));
    if (!ramos.length && (d.foco || d.previsto)) ramos.push(no(d.foco || d.previsto));
    return no(e.nome, ramos, { cor: e.cor, href: '/hub/' + e.path });
  }
  if (d.status || d.previsto) ramos.push(no('Status', [d.status && no(STATUS[d.status]), d.previsto && no('Previsto: ' + d.previsto)].filter(Boolean)));
  if (d.foco) ramos.push(no('Foco', [no(d.foco)]));
  ramos.push(no('Metas', metas.map(g => no(g.nome))));
  ramos.push(no('Tarefas', ab.slice(0, 8).map(t => no(t.texto))));
  return no(e.nome, ramos, { cor: e.cor });
}
function arvore() {
  if (emp) return arvoreEmpresa(emp);
  const g = no('OPRO', EMPRESAS.filter(e => e.grupo === 'opro').map(e => arvoreEmpresa(e, true)), { cor: '#0a84ff', href: '/hub/opro/' });
  if (PAGE === 'opro') return Object.assign(g, { href: '' });
  return no('Empresas', [g].concat(EMPRESAS.filter(e => !e.grupo).map(e => arvoreEmpresa(e, true))), { cor: '#8e8e93' });
}
// Distribui a árvore para os dois lados do tópico central. x e y são o centro de cada tópico.
const CORES = ['#0a84ff', '#30d158', '#ff9f0a', '#bf5af2', '#ff375f', '#64d2ff'];
function posicionar(raiz) {
  const nodes = [], edges = [], larg = n => Math.max(70, corta(n.t, 38).length * 8.4 + 30);
  const folhas = n => n.filhos.length ? n.filhos.reduce((s, f) => s + folhas(f), 0) : 1;
  const add = (n, x, y, cor, pai) => { const o = { id: uid() + nodes.length, text: n.t, x, y, w: larg(n), color: cor, href: n.href || '', root: !pai }; nodes.push(o); if (pai) edges.push({ a: pai.id, b: o.id, color: cor }); return o; };
  const r = add(raiz, 0, 0, raiz.cor || '#0a84ff');
  const total = folhas(raiz), dir = [], esq = []; let ac = 0;
  raiz.filhos.forEach((f, i) => { f.cor = f.cor || CORES[i % CORES.length]; (ac < total / 2 ? dir : esq).push(f); ac += folhas(f); });
  for (const [lado, fs] of [[1, dir], [-1, esq]]) {
    const maior = []; const mede = (n, p) => { maior[p] = Math.max(maior[p] || 0, larg(n)); n.filhos.forEach(f => mede(f, p + 1)); }; fs.forEach(f => mede(f, 0));
    const borda = p => { let x = r.w / 2 + 60; for (let i = 0; i < p; i++) x += maior[i] + 56; return x; };
    let linha = 0; const n = fs.reduce((s, f) => s + folhas(f), 0);
    const poe = (f, p, cor, pai) => {
      const ini = linha, qtd = folhas(f), y = (ini + qtd / 2 - n / 2) * 50;
      const o = add(f, lado * (borda(p) + larg(f) / 2), y, cor, pai);
      if (f.filhos.length) f.filhos.forEach(k => poe(k, p + 1, k.cor || cor, o)); else linha++;
    };
    fs.forEach(f => poe(f, 0, f.cor, r));
  }
  return { nodes, edges };
}
const corOk = (c, p) => /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : p;
function desenharMapa() {
  const box = $('#map'); if (!box) return;
  let g;
  if (emp && de(emp.id).mapaId && mapa && mapa.dados && lista(mapa.dados.nodes).length) {
    g = { nodes: lista(mapa.dados.nodes).map(n => ({ id: String(n.id), text: String(n.text || ''), x: +n.x || 0, y: +n.y || 0, w: Math.max(70, corta(n.text, 38).length * 8.4 + 30), color: corOk(n.color, '#0a84ff'), root: !!n.root, done: !!n.done })), edges: lista(mapa.dados.edges).map(e => ({ a: String(e.a), b: String(e.b), color: corOk(e.color, '') })) };
  } else g = posicionar(arvore());
  const N = new Map(g.nodes.map(n => [n.id, n]));
  const linhas = g.edges.map(e => { const a = N.get(e.a), b = N.get(e.b); if (!a || !b) return ''; const mx = (a.x + b.x) / 2; return `<path d="M${a.x} ${a.y}C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}" fill="none" stroke="${e.color || b.color}" stroke-opacity=".6" stroke-width="2"/>`; }).join('');
  const caixas = g.nodes.map(n => { const h = n.root ? 46 : 36;
    return `<g${n.href ? ` data-go="${esc(n.href)}" style="cursor:pointer"` : ''}><title>${esc(n.text)}</title><rect x="${n.x - n.w / 2}" y="${n.y - h / 2}" width="${n.w}" height="${h}" rx="${h / 2}" fill="${n.root ? '#f8fafc' : '#151c28'}" stroke="${n.color}" stroke-width="1.5"/><text x="${n.x}" y="${n.y + 5}" text-anchor="middle" fill="${n.root ? '#0f172a' : '#e5e7eb'}"${n.done ? ' text-decoration="line-through" opacity=".6"' : ''}>${esc(corta(n.text, 38))}</text></g>`; }).join('');
  const x0 = Math.min(...g.nodes.map(n => n.x - n.w / 2)) - 24, x1 = Math.max(...g.nodes.map(n => n.x + n.w / 2)) + 24, y0 = Math.min(...g.nodes.map(n => n.y)) - 40, y1 = Math.max(...g.nodes.map(n => n.y)) + 40;
  box.style.height = Math.round(Math.max(300, Math.min(innerHeight * .62, 560, (y1 - y0) * Math.max(.7, Math.min(1.15, box.clientWidth / (x1 - x0))) + 80))) + 'px';
  box.innerHTML = `<svg role="img" aria-label="Mapa mental"><g>${linhas}${caixas}</g></svg><div class="zoom"><button class="btn" data-z="1.3" aria-label="Aproximar">+</button><button class="btn" data-z=".77" aria-label="Afastar">−</button><button class="btn" data-z="0">Ver tudo</button></div>`;
  const svg = $('svg', box), cam = svg.firstElementChild, W = box.clientWidth, H = box.clientHeight;
  const tudo = () => { const k = Math.min(1.15, W / (x1 - x0), H / (y1 - y0)); return { k, x: W / 2 - k * (x0 + x1) / 2, y: H / 2 - k * (y0 + y1) / 2 }; };
  // no celular abre legível, centrado no tópico principal
  const inicio = () => { const t = tudo(); if (t.k >= .55) return t; const r = g.nodes.find(n => n.root) || g.nodes[0]; return { k: .7, x: W / 2 - .7 * r.x, y: H / 2 - .7 * r.y }; };
  if (!vista) vista = inicio();
  const aplica = () => cam.setAttribute('transform', `translate(${vista.x} ${vista.y}) scale(${vista.k})`); aplica();
  const zoom = (f, cx, cy) => { const k = Math.min(3, Math.max(.1, vista.k * f)), r = k / vista.k; vista = { k, x: cx - (cx - vista.x) * r, y: cy - (cy - vista.y) * r }; aplica(); };
  box.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { if (+b.dataset.z) zoom(+b.dataset.z, W / 2, H / 2); else { vista = tudo(); aplica(); } });
  svg.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(e.deltaY > 0 ? .9 : 1.11, e.offsetX, e.offsetY); }, { passive: false });
  const dedos = new Map(); let andou = 0;
  svg.onpointerdown = e => { if (!dedos.size) andou = 0; dedos.set(e.pointerId, [e.clientX, e.clientY]); svg.setPointerCapture(e.pointerId); svg.classList.add('drag'); };
  svg.onpointermove = e => {
    const p = dedos.get(e.pointerId); if (!p) return;
    const outro = [...dedos].find(([i]) => i !== e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1]; andou += Math.abs(dx) + Math.abs(dy);
    if (outro) { const o = outro[1], r = svg.getBoundingClientRect(), d = q => Math.hypot(q[0] - o[0], q[1] - o[1]); if (d(p) > 0) zoom(d([e.clientX, e.clientY]) / d(p), (e.clientX + o[0]) / 2 - r.left, (e.clientY + o[1]) / 2 - r.top); }
    else { vista = { k: vista.k, x: vista.x + dx, y: vista.y + dy }; aplica(); }
    dedos.set(e.pointerId, [e.clientX, e.clientY]);
  };
  svg.onpointerup = svg.onpointercancel = e => {
    dedos.delete(e.pointerId); if (!dedos.size) svg.classList.remove('drag');
    if (e.type === 'pointerup' && andou < 6) { const alvo = document.elementFromPoint(e.clientX, e.clientY), go = alvo && alvo.closest('[data-go]'); if (go) location.href = go.dataset.go; }
  };
}
async function lerMapa() {
  mapa = null; mapaErro = ''; const id = emp && de(emp.id).mapaId; if (!id) return;
  const r = await sb.from('mapas').select('id,nome,dados').eq('id', id).maybeSingle();
  if (r.data) mapa = r.data; else mapaErro = r.error ? 'Não consegui abrir o mapa ligado. Mostrando o resumo da empresa.' : 'O mapa ligado é privado do outro sócio ou foi apagado. Mostrando o resumo da empresa.';
}
async function criarMapa(btn) {
  btn.disabled = true;
  const g = posicionar(arvoreEmpresa(emp));
  const s = { v: 1, title: emp.nome, cfg: { rate: 5.75, pyg: 7000, show: 'BRL', wall: 'aurora', line: 'curve', w: 2.5, lc: '', flow: true },
    nodes: g.nodes.map(n => ({ id: n.id, x: Math.round(n.x * 1.15), y: Math.round(n.y * 1.5), text: n.text, note: '', color: n.color, style: n.root ? 'solid' : 'glass', shape: 'pill', size: n.root ? 'l' : 'm', amt: null, photos: [], who: '', when: '', done: false, col: false, root: n.root, prog: null })),
    edges: g.edges.map(e => ({ id: uid(), a: e.a, b: e.b, color: '', line: '', w: 0, dash: false, arrow: true, start: false, bx: 0, by: 0, label: '', tree: true })) };
  const r = await sb.from('mapas').insert({ nome: emp.nome, dados: s, rev: 'novo', dono: userId, dono_nome: quem, visibilidade: 'privado', n_topicos: s.nodes.length }).select('id').single();
  if (r.error) { console.error(r.error); btn.disabled = false; toast('Não consegui criar o mapa'); return; }
  await ligar(r.data.id); toast('Mapa criado, privado para você. Toque em "Abrir para editar".');
}
async function ligar(id) { await mudar(emp.id, d => { d.mapaId = id; }); await lerMapa(); vista = null; render(); }

// ---------- janelas ----------
let voltaFoco = null;
function modal(html, pronto) {
  fechar(); voltaFoco = document.activeElement;
  const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<form class="form glass" role="dialog" aria-modal="true">${html}</form>`;
  document.body.append(m); app.inert = true;
  m.addEventListener('pointerdown', e => { if (e.target === m) fechar(); });
  m.addEventListener('click', e => { if (e.target.closest('[data-fechar]')) fechar(); });
  const f = $('form', m); f.onsubmit = e => { e.preventDefault(); }; pronto(f);
  const p = $('[autofocus]', f) || $('input,select,button', f); if (p) p.focus();
}
function fechar() { const m = $('.modal'); if (!m) return; m.remove(); app.inert = false; if (voltaFoco && voltaFoco.isConnected) voltaFoco.focus(); }
addEventListener('keydown', e => { if (e.key === 'Escape') fechar(); });
const campo = (rot, nome, v, attr) => `<div class="f"><label for="c-${nome}">${rot}</label><input id="c-${nome}" name="${nome}" value="${esc(v)}" ${attr || ''}></div>`;
const botoes = (apaga, ok) => `<p class="err" role="alert"></p><div class="row">${apaga ? '<button type="button" class="btn red" data-apagar style="margin-right:auto">Apagar</button>' : ''}<button type="button" class="btn" data-fechar>Cancelar</button><button class="btn pri">${ok || 'Salvar'}</button></div>`;
const salvar = fn => { fechar(); mudar(emp.id, fn).then(render); render(); };
const numero = s => { s = String(s).replace(/[^\d.,-]/g, ''); if (!s) return null; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); return isFinite(+s) ? +s : NaN; };
const mostraNum = v => v == null ? '' : String(v).replace('.', ',');

function editarEmpresa() {
  const d = de(emp.id);
  modal(`<h2>${esc(emp.nome)}</h2><div class="f"><label for="c-status">Status</label><select id="c-status" name="status"><option value="">Sem status</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}"${d.status === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
    ${campo('Foco', 'foco', d.foco, 'maxlength="200" placeholder="Ex.: vendas e captação de leads"')}${campo('Previsto para', 'previsto', d.previsto, 'maxlength="80" placeholder="Ex.: fevereiro e março"')}${campo('Site', 'site', d.site || emp.site || '', 'maxlength="300" placeholder="https://"')}${botoes()}`, f => {
    f.onsubmit = e => { e.preventDefault(); let s = f.site.value.trim(); if (s && !/^https?:\/\//i.test(s)) s = 'https://' + s;
      const n = { status: f.status.value, foco: f.foco.value.trim(), previsto: f.previsto.value.trim(), site: s }; salvar(x => Object.assign(x, n)); };
  });
}
function editarMeta(id) {
  const g = de(emp.id).metas.find(x => x.id === id) || { nome: '', atual: 0, alvo: null, unidade: '', prazo: '' }, nova = !g.id, gid = g.id || uid();
  modal(`<h2>${nova ? 'Nova meta' : 'Atualizar meta'}</h2>${campo('Meta', 'nome', g.nome, 'required maxlength="200" placeholder="Ex.: orçamentos aprovados"' + (nova ? ' autofocus' : ''))}
    <div class="f2">${campo('Quanto já temos', 'atual', mostraNum(g.atual), 'inputmode="decimal"' + (nova ? '' : ' autofocus'))}${campo('Alvo', 'alvo', mostraNum(g.alvo), 'inputmode="decimal"')}</div>
    <div class="f2">${campo('Unidade', 'unidade', g.unidade, 'maxlength="30" placeholder="R$, leads, pedidos"')}${campo('Prazo', 'prazo', g.prazo, 'type="date"')}</div>${botoes(!nova)}`, f => {
    f.onsubmit = e => { e.preventDefault(); const at = numero(f.atual.value), al = numero(f.alvo.value);
      if (Number.isNaN(at) || Number.isNaN(al)) { $('.err', f).textContent = 'Use só números em "Quanto já temos" e "Alvo".'; return; }
      const n = { id: gid, nome: f.nome.value.trim(), atual: at || 0, alvo: al, unidade: f.unidade.value.trim(), prazo: f.prazo.value }; if (!n.nome) return;
      salvar(d => { const i = d.metas.findIndex(x => x.id === gid); if (i < 0) d.metas.push(n); else d.metas[i] = n; }); };
    if (!nova) $('[data-apagar]', f).onclick = () => { if (apagarDuplo(f)) salvar(d => { d.metas = d.metas.filter(x => x.id !== gid); }); };
  });
}
function editarTarefa(id) {
  const t = de(emp.id).tarefas.find(x => x.id === id); if (!t) return;
  modal(`<h2>Editar tarefa</h2>${campo('Tarefa', 'texto', t.texto, 'required maxlength="300"')}<div class="f2">${campo('Responsável', 'quem', t.quem, 'maxlength="40" placeholder="IK ou CW"')}${campo('Prazo', 'prazo', t.prazo, 'type="date"')}</div>${botoes(true)}`, f => {
    f.onsubmit = e => { e.preventDefault(); const n = { texto: f.texto.value.trim(), quem: f.quem.value.trim(), prazo: f.prazo.value }; if (!n.texto) return; salvar(d => { const x = d.tarefas.find(k => k.id === id); if (x) Object.assign(x, n); }); };
    $('[data-apagar]', f).onclick = () => { if (apagarDuplo(f)) salvar(d => { d.tarefas = d.tarefas.filter(x => x.id !== id); }); };
  });
}
function apagarDuplo(f) { const b = $('[data-apagar]', f); if (b.dataset.sim) return true; b.dataset.sim = '1'; b.textContent = 'Apagar mesmo?'; return false; }
async function escolherMapa() {
  const r = await sb.from('mapas').select('id,nome,dono_nome').order('atualizado_em', { ascending: false }).limit(60);
  if (r.error) { toast('Não consegui ler os seus mapas'); return; }
  const atual = de(emp.id).mapaId;
  modal(`<h2>Mapa mental de ${esc(emp.nome)}</h2><div class="f"><label for="c-mapa">Mapa</label><select id="c-mapa" name="mapa"><option value="">Nenhum, usar o resumo da empresa</option>${(r.data || []).map(m => `<option value="${esc(m.id)}"${String(m.id) === atual ? ' selected' : ''}>${esc(m.nome || 'Sem nome')}${m.dono_nome ? ' · ' + esc(m.dono_nome) : ''}</option>`).join('')}</select></div>${botoes(false, 'Usar este mapa')}`, f => {
    f.onsubmit = e => { e.preventDefault(); const v = f.mapa.value; fechar(); ligar(v); };
  });
}
function exportar() {
  const o = { hub: 1, empresas: {} }; EMPRESAS.forEach(e => { if (!vazio(de(e.id))) o.empresas[e.id] = de(e.id); });
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(o, null, 2)], { type: 'application/json' })); a.download = `hub-${hoje()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function importar() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = async () => {
    let o; try { o = JSON.parse(await i.files[0].text()); } catch (_) { o = null; }
    if (!o || o.hub !== 1 || !o.empresas || typeof o.empresas !== 'object') { toast('Este arquivo não é do hub'); return; }
    // só preenche empresa vazia: importar nunca apaga o que já foi escrito
    await carregar().catch(() => {});
    const quais = EMPRESAS.filter(e => o.empresas[e.id] && vazio(de(e.id)));
    const ok = await Promise.all(quais.map(e => mudar(e.id, d => { if (vazio(d)) Object.assign(d, limpar(o.empresas[e.id])); })));
    render(); if (ok.every(Boolean)) toast(quais.length ? `${plural(quais.length, 'empresa preenchida', 'empresas preenchidas')}` : 'Nada mudou: todas já tinham dados');
  };
  i.click();
}
function toast(m) { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast glass'; t.setAttribute('role', 'status'); document.body.append(t); } t.textContent = m; clearTimeout(toast.t); toast.t = setTimeout(() => t.remove(), 3600); }

// ---------- eventos ----------
app.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const id = b.dataset.id;
  ({ sair: async () => { await fila; await sb.auth.signOut(); location.reload(); }, editar: editarEmpresa, meta: () => editarMeta(id), tarefa: () => editarTarefa(id), ligar: escolherMapa, criarMapa: () => criarMapa(b), importar, exportar })[b.dataset.a]();
});
app.addEventListener('change', e => { const id = e.target.dataset.tarefa; if (!id) return; const v = e.target.checked; mudar(emp.id, d => { const t = d.tarefas.find(x => x.id === id); if (t) t.feita = v; }).then(render); render(); });
app.addEventListener('submit', e => {
  if (e.target.id !== 'novaTarefa') return; e.preventDefault(); const i = e.target.t, texto = i.value.trim(); if (!texto) return;
  const t = { id: uid(), texto, feita: false, quem: '', prazo: '' }; i.blur();
  mudar(emp.id, d => { d.tarefas.push(t); }).then(render); render(); $('#novaTarefa input').focus();
});
let notaT = null;
const salvarNota = () => { if (!notaT) return; clearTimeout(notaT); notaT = null; const el = $('#notas'); if (el) { const v = el.value; mudar(emp.id, d => { d.notas = v; }); } };
app.addEventListener('input', e => { if (e.target.id === 'notas') { clearTimeout(notaT); setSync('saving'); notaT = setTimeout(salvarNota, 900); } });
app.addEventListener('focusout', e => { if (e.target.id === 'notas') salvarNota(); });
addEventListener('beforeunload', e => { if (notaT || temPendente()) { salvarNota(); e.preventDefault(); } });
let larg = innerWidth; addEventListener('resize', () => { if (quem && Math.abs(innerWidth - larg) > 40) { larg = innerWidth; vista = null; desenharMapa(); } });

// ---------- entrada ----------
function telaLogin(aviso) {
  app.innerHTML = `<form class="login glass"><h1>Hub</h1><p>Entre com o mesmo usuário e senha do estoque e do mapa mental.</p>
    <div class="f"><label for="u">Usuário</label><input id="u" autocomplete="username" autocapitalize="none" required></div><div class="f"><label for="p">Senha</label><input id="p" type="password" autocomplete="current-password" required></div>
    <p class="err" role="alert">${esc(aviso || '')}</p><button class="btn pri">Entrar</button></form>`;
  const f = $('form', app); $('#u').focus();
  f.onsubmit = async e => {
    e.preventDefault(); const u = $('#u').value.trim().toLowerCase(), b = $('.btn', f); b.disabled = true; b.textContent = 'Entrando…';
    const r = await sb.auth.signInWithPassword({ email: u.includes('@') ? u : u + SUPA.dom, password: $('#p').value }).catch(x => ({ error: x }));
    if (r.error) { b.disabled = false; b.textContent = 'Entrar'; $('.err', f).textContent = r.error.status === 400 ? 'Usuário ou senha não conferem.' : 'Não consegui entrar agora. Confira a internet e tente de novo.'; return; }
    entrar(r.data.session);
  };
}
async function atualizar() { if (temPendente()) { if (sync === 'err') reenviar(); return; } if (notaT || document.hidden) return; try { const antes = JSON.stringify([dados, estoque]); await carregar(); if (!temPendente() && !notaT && JSON.stringify([dados, estoque]) !== antes) render(); } catch (_) {} }
async function entrar(s) {
  userId = s.user.id; quem = (s.user.email || '').split('@')[0].toUpperCase();
  app.innerHTML = '<p class="empty" style="text-align:center;margin-top:30vh">Carregando as empresas…</p>';
  try { await carregar(); await lerMapa(); } catch (e) {
    console.error(e); app.innerHTML = '<div class="login glass"><h1>Hub</h1><p>Não consegui ler o banco. Confira a internet e tente de novo.</p><button class="btn pri" id="denovo">Tentar de novo</button></div>'; $('#denovo').onclick = () => location.reload(); return;
  }
  render();
  let t; const ouvir = () => { clearTimeout(t); t = setTimeout(atualizar, 500); };
  sb.channel('hub-' + uid()).on('postgres_changes', { event: '*', schema: 'public', table: 'estoque' }, ouvir).subscribe();
  setInterval(atualizar, 30000); document.addEventListener('visibilitychange', atualizar);
}
(async () => {
  if (!window.supabase) { app.innerHTML = '<p class="empty" style="text-align:center;margin-top:30vh">Não consegui carregar o hub. Recarregue a página.</p>'; return; }
  sb = window.supabase.createClient(SUPA.url, SUPA.key);
  const { data: d } = await sb.auth.getSession();
  if (d && d.session) entrar(d.session); else telaLogin();
})();
})();
