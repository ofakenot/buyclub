// Gera um link de compartilhamento para cada produto: p/<id>.html
// Cada página tem a prévia (foto + nome + preço) que o WhatsApp, Instagram e Facebook mostram,
// e manda o visitante direto para o produto no site (/?produto=<id>).
//
// Uso: node scripts/gerar-links-produtos.js   (precisa do Playwright com Chromium)
// Roda sozinho no GitHub Actions sempre que o index.html ou as imagens mudam.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://buyclub.us';
const OUT = path.join(ROOT, 'p');
const IMG = path.join(OUT, 'img');
const BRANDS = { newlife: 'New Life', synedica: 'Synedica', zphc: 'ZPHC', tg: 'TG', dysport: 'Dysport', alluvi: 'Alluvi', elevia: 'Elevia', mounjaro: 'Mounjaro', cosmeticos: 'Medicube', tirzec: 'TIRZEC', lipoless: 'Lipoless', gluconex: 'Gluconex', celimax: 'Celimax', estetica: 'Estética injetável' };

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const brl = n => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
function dataUri(file) {
  try { return `data:${MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'};base64,${fs.readFileSync(file.split('?')[0]).toString('base64')}`; }
  catch (e) { return ''; }
}
const FALLBACK = () => dataUri(path.join(ROOT, 'images', 'favicon.png'));

function cardHtml(p) {
  const img = /^(https?|data):/i.test(p.image) ? p.image : dataUri(path.join(ROOT, p.image));
  const price = p.price != null ? `<div class="pr"><small>R$</small>${brl(p.price)}</div>` : '<div class="pr cons">Preço sob consulta</div>';
  const promo = !p.promo ? '' : p.promo.active
    ? `<div class="promo">PROMOÇÃO ${esc(p.promo.label)}</div><div class="old">de <s>R$ ${brl(p.promo.old)}</s></div>`
    : `<div class="promo">PROMOÇÃO ${esc(p.promo.label)} · R$ ${brl(p.promo.price)}</div>`;
  const font = (w, f) => `@font-face{font-family:'BC';font-weight:${w};src:url('${dataUri(path.join(__dirname, 'fonts', `InterDisplay-${f}.woff2`))}') format('woff2')}`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${font(300, 'Light')}${font(500, 'Medium')}${font(700, 'Bold')}${font(800, 'ExtraBold')}${font(900, 'Black')}
*{box-sizing:border-box;margin:0;padding:0}
body{width:1200px;height:630px;overflow:hidden;font-family:'BC',Arial,sans-serif;-webkit-font-smoothing:antialiased;background:#fff;display:flex}
.ph{position:relative;width:600px;height:630px;background:radial-gradient(80% 70% at 50% 45%,#ffffff 0%,#eef2f8 70%,#e3e9f3 100%);display:grid;place-items:center}
.ph img{max-width:520px;max-height:520px;object-fit:contain;filter:drop-shadow(0 26px 30px rgba(15,23,42,.22))}
.tx{width:600px;height:630px;padding:64px 60px 56px 56px;background:linear-gradient(160deg,#0b1430,#060912);color:#fff;display:flex;flex-direction:column}
.logo{display:flex;align-items:center;gap:10px;font-weight:900;font-size:34px;letter-spacing:.04em}
.logo span{font-weight:300;letter-spacing:.3em;font-size:22px;margin-top:4px}
.logo svg{width:24px;height:24px;margin-top:3px}
.br{margin-top:auto;display:inline-block;align-self:flex-start;padding:9px 18px;border-radius:99px;background:rgba(59,130,246,.18);border:1px solid rgba(96,165,250,.5);color:#bfdbfe;font-size:22px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
h1{margin-top:22px;font-size:${p.name.length > 26 ? 50 : 60}px;line-height:1.05;font-weight:800;letter-spacing:-.02em}
.pr{margin-top:26px;font-size:76px;font-weight:800;letter-spacing:-.02em;color:#fff}
.pr small{font-size:34px;font-weight:700;margin-right:8px;color:#93c5fd}
.pr.cons{font-size:40px;color:#93c5fd}
.promo{margin-top:22px;align-self:flex-start;padding:10px 20px;border-radius:99px;background:#c8102e;color:#fff;font-size:26px;font-weight:800;letter-spacing:.03em}
.old{margin-top:14px;font-size:28px;font-weight:600;color:rgba(226,232,240,.7)}
.promo+.pr,.old+.pr{margin-top:6px}
.pay{margin-top:18px;font-size:24px;color:rgba(226,232,240,.75);font-weight:500}
</style></head><body>
<div class="ph"><img src="${esc(img || FALLBACK())}"${img ? '' : ' data-fb="1"'} onerror="this.onerror=null;this.dataset.fb=1;this.src='${FALLBACK()}'"></div>
<div class="tx"><div class="logo">BUY<span>CLUB</span><svg viewBox="0 0 24 24"><path fill="#3b82f6" d="M12 1.5l2.6 1.9 3.2-.2 1 3.1 2.6 1.9-1 3.1 1 3.1-2.6 1.9-1 3.1-3.2-.2L12 22.5l-2.6-1.9-3.2.2-1-3.1-2.6-1.9 1-3.1-1-3.1 2.6-1.9 1-3.1 3.2.2z"/><path d="M7.5 12.3l3 3 6-6.4" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
${p.brand ? `<div class="br">${esc(p.brand)}</div>` : ''}<h1>${esc(p.name)}</h1>${promo}${price}
<div class="pay">Pix ou até 12x no cartão · Todo o Brasil</div></div>
</body></html>`;
}

function pageHtml(p, imgName) {
  const title = p.promo && !p.promo.active ? `${p.name} · Promoção ${p.promo.label} por R$ ${brl(p.promo.price)}`
    : p.promo ? `${p.name} · Promoção R$ ${brl(p.price)}`
    : p.price != null ? `${p.name} · R$ ${brl(p.price)}` : `${p.name} · Preço sob consulta`;
  const desc = `${p.brand ? p.brand + ' · ' : ''}Buy Club. Pix ou cartão em até 12x, entrega para todo o Brasil.`;
  const target = `/?produto=${p.id}`;
  const url = `${SITE}/p/${p.id}`;
  const image = `${SITE}/p/img/${imgName}`;
  return `<!doctype html>
<html lang="pt-BR"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | Buy Club</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="product">
<meta property="og:site_name" content="Buy Club">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:secure_url" content="${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(p.name)}">
${p.price != null ? `<meta property="product:price:amount" content="${p.price.toFixed(2)}">\n<meta property="product:price:currency" content="BRL">\n` : ''}<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:image" content="${image}">
<link rel="icon" type="image/png" href="/images/favicon.png">
<script>location.replace(${JSON.stringify(target)} + location.hash);</script>
</head><body style="font-family:sans-serif;text-align:center;padding:40px">
<noscript><meta http-equiv="refresh" content="0; url=${target}"></noscript>
<p><a href="${target}">Abrir ${esc(p.name)} na Buy Club</a></p>
</body></html>
`;
}

function groupCardHtml(g) {
  const src = i => /^(https?|data):/i.test(i) ? i : dataUri(path.join(ROOT, i));
  const font = (w, f) => `@font-face{font-family:'BC';font-weight:${w};src:url('${dataUri(path.join(__dirname, 'fonts', `InterDisplay-${f}.woff2`))}') format('woff2')}`;
  const imgs = g.imgs.length ? g.imgs : ['images/favicon.png'];
  const cells = imgs.map(i => `<div class="c"><img src="${esc(src(i))}" onerror="this.parentNode.remove()"></div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${font(300, 'Light')}${font(500, 'Medium')}${font(700, 'Bold')}${font(800, 'ExtraBold')}${font(900, 'Black')}
*{box-sizing:border-box;margin:0;padding:0}
body{width:1200px;height:630px;overflow:hidden;font-family:'BC',Arial,sans-serif;-webkit-font-smoothing:antialiased;background:#fff;display:flex}
.ph{width:600px;height:630px;padding:22px;background:radial-gradient(80% 70% at 50% 45%,#ffffff 0%,#eef2f8 70%,#e3e9f3 100%);display:grid;gap:14px;grid-template-columns:${imgs.length > 1 ? '1fr 1fr' : '1fr'};grid-auto-rows:1fr}
.c{background:#fff;border-radius:22px;display:grid;place-items:center;overflow:hidden;box-shadow:0 10px 24px -14px rgba(15,23,42,.35)}
.c img{max-width:92%;max-height:92%;object-fit:contain}
${imgs.length === 3 ? '.c:first-child{grid-row:span 2}' : ''}
.tx{width:600px;height:630px;padding:64px 60px 56px 56px;background:linear-gradient(160deg,#0b1430,#060912);color:#fff;display:flex;flex-direction:column}
.logo{display:flex;align-items:center;gap:10px;font-weight:900;font-size:34px;letter-spacing:.04em}
.logo span{font-weight:300;letter-spacing:.3em;font-size:22px;margin-top:4px}
.k{margin-top:auto;display:inline-block;align-self:flex-start;padding:9px 18px;border-radius:99px;background:rgba(59,130,246,.18);border:1px solid rgba(96,165,250,.5);color:#bfdbfe;font-size:22px;font-weight:700}
h1{margin-top:22px;font-size:${g.title.length > 22 ? 50 : 64}px;line-height:1.05;font-weight:800;letter-spacing:-.02em}
.sub{margin-top:18px;font-size:22px;line-height:1.35;color:rgba(226,232,240,.8);font-weight:500;max-height:90px;overflow:hidden}
.pay{margin-top:22px;font-size:24px;color:rgba(226,232,240,.75);font-weight:500}
</style></head><body>
<div class="ph">${cells}</div>
<div class="tx"><div class="logo">BUY<span>CLUB</span></div>
<div class="k">${g.n} ${g.n === 1 ? 'produto' : 'produtos'}</div><h1>${esc(g.title)}</h1>${g.sub ? `<div class="sub">${esc(g.sub)}</div>` : ''}
<div class="pay">Pix ou até 12x no cartão · Todo o Brasil</div></div>
</body></html>`;
}

function groupPageHtml(g, imgName) {
  const title = `${g.title} · ${g.n} ${g.n === 1 ? 'produto' : 'produtos'}`;
  const desc = `${g.sub ? g.sub + '. ' : ''}Buy Club: produtos originais, Pix ou cartão em até 12x, entrega para todo o Brasil.`;
  const target = `/?${g.query}`;
  const url = `${SITE}/c/${g.slug}`;
  const image = `${SITE}/c/img/${imgName}`;
  return `<!doctype html>
<html lang="pt-BR"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | Buy Club</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Buy Club">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:secure_url" content="${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(g.title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:image" content="${image}">
<link rel="icon" type="image/png" href="/images/favicon.png">
<script>location.replace(${JSON.stringify(target)} + location.hash);</script>
</head><body style="font-family:sans-serif;text-align:center;padding:40px">
<noscript><meta http-equiv="refresh" content="0; url=${target}"></noscript>
<p><a href="${target}">Abrir ${esc(g.title)} na Buy Club</a></p>
</body></html>
`;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.route(/^https?:\/\//, r => r.abort()); // só precisamos dos dados dos produtos
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForFunction(() => typeof products !== 'undefined' && products.length > 0);
  const list = await page.evaluate(() => products.map(p => ({
    id: p.id, name: p.name, category: p.category,
    image: (p.images && p.images[0]) || 'images/favicon.png',
    price: typeof getCartPriceValue === 'function' ? getCartPriceValue(p, 'varejo') : (typeof p.priceVarejo === 'number' ? p.priceVarejo : null),
    // promoção com data: ativa agora (p.promo) ou ainda por começar
    promo: p.promo ? { label: p.promo.label, price: p.promo.price, old: p.priceOriginal, active: true }
      : (typeof upcomingPricePromo === 'function' && upcomingPricePromo(p.id)) ? (pr => ({ label: pr.label, price: pr.price, active: false }))(upcomingPricePromo(p.id)) : null
  })));
  // abas (Peptídeos, Estética...) e categorias: c/<slug>.html
  const groups = await page.evaluate(() => {
    const S = window.BUYCLUB_SHARE; if (!S) return [];
    const T = { pep: 'Peptídeos', est: 'Estética', kor: 'Cosméticos coreanos', cos: 'Cosméticos', perf: 'Perfumes árabes' };
    const cats = getCategories();
    const local = arr => arr.slice().sort((x, y) => (/^https?:/.test(x.images[0]) ? 1 : 0) - (/^https?:/.test(y.images[0]) ? 1 : 0));
    const pick = ps => local(ps.filter(p => p.images && p.images[0])).slice(0, 4).map(p => p.images[0]);
    const out = [];
    Object.keys(S.DEPT_SLUG).forEach(d => {
      const mine = cats.filter(c => S.deptOf(c.id) === d);
      // uma foto de cada categoria primeiro, para a prévia mostrar a variedade da aba
      const ps = products.filter(p => mine.some(c => c.id === p.category));
      const firsts = mine.map(c => local(ps.filter(p => p.category === c.id && p.images && p.images[0]))[0]).filter(Boolean);
      const imgs = [...new Set([...firsts.map(p => p.images[0]), ...pick(ps)])].slice(0, 4);
      out.push({ slug: S.DEPT_SLUG[d], query: 'aba=' + S.DEPT_SLUG[d], title: T[d], n: ps.length, sub: mine.length > 1 ? mine.map(c => getCategoryLabel(c)).join(' · ') : '', imgs });
    });
    cats.forEach(c => {
      const slug = S.CAT_SLUG[c.id] || c.id;
      if (out.some(o => o.slug === slug)) return;
      const ps = products.filter(p => p.category === c.id);
      if (!ps.length) return;
      out.push({ slug, query: 'categoria=' + slug, title: getCategoryLabel(c), n: ps.length, sub: '', imgs: pick(ps) });
    });
    return out;
  });
  await page.close();
  list.forEach(p => { p.brand = BRANDS[p.category] || ''; });

  fs.mkdirSync(IMG, { recursive: true });
  const keep = new Set();
  const card = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const p of list) {
    await card.setContent(cardHtml(p), { waitUntil: 'load', timeout: 20000 }).catch(() => {});
    await card.evaluate(() => document.fonts.ready);
    await card.waitForFunction(() => document.querySelector('.ph img').complete, null, { timeout: 15000 }).catch(() => {});
    const ok = await card.evaluate(() => { const i = document.querySelector('.ph img'); return i.naturalWidth > 0 && !i.dataset.fb; });
    const buf = await card.screenshot({ type: 'jpeg', quality: 86 });
    // nome com hash: quando o preço/foto muda, o WhatsApp busca a imagem nova
    const imgName = `${p.id}-${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8)}.jpg`;
    fs.writeFileSync(path.join(IMG, imgName), buf);
    fs.writeFileSync(path.join(OUT, `${p.id}.html`), pageHtml(p, imgName));
    keep.add(imgName); keep.add(`${p.id}.html`);
    if (!ok) console.warn(`aviso: foto do produto ${p.id} não carregou (${String(p.image).slice(0, 80)})`);
  }
  // apaga páginas e imagens de produtos que saíram do catálogo ou mudaram
  for (const f of fs.readdirSync(IMG)) if (!keep.has(f)) fs.unlinkSync(path.join(IMG, f));
  for (const f of fs.readdirSync(OUT)) if (f.endsWith('.html') && !keep.has(f)) fs.unlinkSync(path.join(OUT, f));
  // páginas das abas e categorias
  const COUT = path.join(ROOT, 'c'), CIMG = path.join(COUT, 'img');
  fs.mkdirSync(CIMG, { recursive: true });
  const ckeep = new Set();
  for (const g of groups) {
    await card.setContent(groupCardHtml(g), { waitUntil: 'load', timeout: 20000 }).catch(() => {});
    await card.evaluate(() => document.fonts.ready);
    await card.waitForFunction(() => [...document.images].every(i => i.complete), null, { timeout: 15000 }).catch(() => {});
    const buf = await card.screenshot({ type: 'jpeg', quality: 86 });
    const imgName = `${g.slug}-${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8)}.jpg`;
    fs.writeFileSync(path.join(CIMG, imgName), buf);
    fs.writeFileSync(path.join(COUT, `${g.slug}.html`), groupPageHtml(g, imgName));
    ckeep.add(imgName); ckeep.add(`${g.slug}.html`);
  }
  for (const f of fs.readdirSync(CIMG)) if (!ckeep.has(f)) fs.unlinkSync(path.join(CIMG, f));
  for (const f of fs.readdirSync(COUT)) if (f.endsWith('.html') && !ckeep.has(f)) fs.unlinkSync(path.join(COUT, f));
  await browser.close();
  console.log(`${list.length} links gerados em p/ e ${groups.length} em c/`);
})();
