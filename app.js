{
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SKIN = {tab:'sk-tab', blue:'sk-blue', pink:'sk-pink', green:'sk-green'};
const ORDER = [1,11,2,3,4,5,6,7,8,9,10,12,13,14];

let D, T = {}, CH = {}, aliasMap = new Map(), RX = null;
let seen = new Set(), visited = new Set();
try { seen = new Set(JSON.parse(localStorage.getItem('bi-seen') || '[]')); visited = new Set(JSON.parse(localStorage.getItem('bi-visited') || '[]')); } catch (e) {}
const save = () => { try { localStorage.setItem('bi-seen', JSON.stringify([...seen])); localStorage.setItem('bi-visited', JSON.stringify([...visited])); } catch (e) {} dispatchEvent(new Event('bi-change')); };

/* ---------- linking ---------- */
function buildIndex() {
  for (const t of D.terms) {
    T[t.id] = t;
    for (const a of t.link) {
      if (!aliasMap.has(a)) aliasMap.set(a, []);
      aliasMap.get(a).push(t.id);
    }
  }
  const al = [...aliasMap.keys()].sort((a, b) => b.length - a.length);
  const part = a => {
    const e = a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return /^[A-Za-z0-9]/.test(a) ? '(?<![A-Za-z0-9])' + e + '(?![A-Za-z0-9])' : e;
  };
  RX = new RegExp(al.map(part).join('|'), 'g');
}
const NOCROSS = new Set(['事實','分類','子集合','超集合','正規化','交易資料','整合','結合','品項','類別標籤','模型','評估階段','系統導入','採購績效']);
function pick(alias, ch) {
  const ids = aliasMap.get(alias) || [];
  const own = ids.find(i => T[i].ch === ch);
  if (own) return own;
  // links into other chapters only for specific words, so a common word is not sent to the wrong chapter
  if (NOCROSS.has(alias) || (!/^[A-Za-z0-9]/.test(alias) && alias.length < 3)) return null;
  return ids[0];
}
// ctx: {ch, used:Set (per block), first:Set (per chapter for anchors), self}
function linkText(raw, ctx) {
  let out = '', last = 0;
  raw.replace(RX, (m, off) => {
    const id = pick(m, ctx.ch);
    if (!id || id === ctx.self || ctx.used.has(id)) return m;
    ctx.used.add(id);
    let anchor = '';
    if (ctx.first && !ctx.first.has(id)) { ctx.first.add(id); anchor = ` id="at-${id}"`; }
    out += esc(raw.slice(last, off)) + `<a class="tl${seen.has(id) ? ' seen' : ''}" href="#" data-t="${id}"${anchor}>${esc(m)}</a>`;
    last = off + m.length;
    return m;
  });
  return out + esc(raw.slice(last));
}
function R(raw, ctx) {
  ctx.used = new Set();
  return raw.split(/\*\*(.+?)\*\*/).map((seg, i) => i % 2 ? '<b>' + linkText(seg, ctx) + '</b>' : linkText(seg, ctx)).join('');
}

/* ---------- blocks ---------- */
function fig(i, cap, note) {
  return `<figure><img src="fig/f${String(i).padStart(3, '0')}.webp" alt="${esc(cap)}" loading="lazy" data-cap="${esc(cap + (note ? '：' + note : ''))}"><figcaption><b>${esc(cap)}</b>${esc(note || '')}</figcaption></figure>`;
}
function list(items, ctx, tag) {
  return `<${tag}>` + items.map(it => `<li>${R(it.t, ctx)}${it.sub.length ? list(it.sub, ctx, 'ul') : ''}</li>`).join('') + `</${tag}>`;
}
function block(b, ctx) {
  if (b.k === 'p') return `<p>${R(b.t, ctx)}</p>`;
  if (b.k === 'ul' || b.k === 'ol') return list(b.items, ctx, b.k);
  if (b.k === 'fig') return fig(b.i, b.cap, b.note);
  if (b.k === 'code') return `<div class="math" data-tex="${esc(b.t)}"><code>${esc(b.t)}</code></div>`;
  if (b.k === 'table') {
    const [h, ...rows] = b.rows;
    return `<div class="scroll"><table class="stack"><thead><tr>${h.map(c => `<th>${R(c, ctx)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${R(c, ctx)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  return '';
}
function tree(items, ctx, depth) {
  return items.map(it => {
    const node = `<span class="node">${R(it.t, ctx)}</span>`;
    if (!it.sub.length) return `<li>${node}</li>`;
    const kids = `<ul>${tree(it.sub, ctx, depth + 1)}</ul>`;
    return depth === 0 ? `<li>${node}${kids}</li>` : `<li><details open><summary>${node}</summary>${kids}</details></li>`;
  }).join('');
}
function renderMath(root) {
  if (!window.katex) return;
  root.querySelectorAll('.math[data-tex]').forEach(el => {
    try { katex.render(el.dataset.tex, el, {displayMode: true, throwOnError: false}); el.removeAttribute('data-tex'); } catch (e) {}
  });
}

/* ---------- views ---------- */
const chTerms = n => CH[n].termIds;
const chSeen = n => chTerms(n).filter(i => seen.has(i)).length;
const short = t => t.replace(/[：:].*$/, '');

function home() {
  const z = D.zones.map((z, zi) => `
    <section class="pn ${SKIN[z.skin]} zone">
      <h3>${esc(z.name)}</h3><p class="zs">${esc(z.sub)}</p>
      ${z.chs.map((n, k) => {
        const c = CH[n], tot = chTerms(n).length, s = chSeen(n);
        return (k && zi === 1 ? '<img class="arrow" src="ui/au3.png" alt="">' : '') +
        `<a class="lv${s === tot ? ' done' : ''}" href="#ch-${n}"><span class="no">${n}</span><span style="flex:1">${esc(c.title)}<span class="bar" aria-label="看過 ${s} / ${tot} 個名詞"><i style="width:${tot ? 100 * s / tot : 0}%"></i></span></span></a>`;
      }).join('')}
    </section>`).join('');
  const next = ORDER.find(n => chSeen(n) < chTerms(n).length) || 1;
  return `
  <section class="hero">
    <div>
      <h1>商業智慧與<br>大數據分析</h1>
      <p>14 章、262 個專有名詞，全部用白話講一遍。先看地圖知道每章在哪一塊，再進章節讀重點；看到底線名詞，點一下就跳出解釋卡和圖解。</p>
      <div class="cta">
        <a class="btn" href="#ch-${next}"><img src="ui/i_play.png" alt="">${visited.size ? '繼續讀：第 ' + next + ' 章' : '從第 1 章開始'}</a>
        <a class="btn pink" href="#terms"><img src="ui/i_q.png" alt="">打開名詞圖鑑</a>
      </div>
    </div>
    <div class="still" aria-hidden="true">
      <div class="pn tag"><b>今天讀什麼？</b><br>跟著箭頭：基礎 → 怎麼建 → 各部門 → 分析技術</div>
      <img class="moka" src="ui/moka.png" alt=""><img class="cup" src="ui/cup.png" alt="">
    </div>
  </section>
  <div class="pn root"><h2>商業智慧 BI</h2><p>把公司的資料，變成做決定用的資訊</p></div>
  <div class="stem"></div>
  <div class="zones">${z}</div>
  <p class="order">讀法：先懂 BI 是什麼 → 學會建好資料 → 看各部門怎麼用 → 學找規律的方法</p>
  <section class="howto">
    <div class="pn"><img src="ui/i_play.png" alt=""><div><b>照階層讀</b><p>每章開頭有一棵知識樹：上層包含下層，箭頭是先後順序。先看樹，再讀內容。</p></div></div>
    <div class="pn sk-pink"><img src="ui/k_q.png" alt=""><div><b>點名詞</b><p>有黃色底線的字都是專有名詞，點一下右邊會打開名詞卡：白話解釋、圖解、相關名詞。</p></div></div>
    <div class="pn sk-green"><img src="ui/i_check.png" alt=""><div><b>自動記錄</b><p>看過的名詞會記在這台裝置上，地圖上每章的進度條會跟著長。</p></div></div>
  </section>
  <section class="bigfig"><h2>全書知識地圖</h2>${fig(D.mapFig, '全書知識地圖', D.mapNote)}</section>`;
}

function secExam(n) {
  const by = {}, put = (s, k, v) => { const o = by[s == null ? 'x' : s] = by[s == null ? 'x' : s] || {q: [], c: [], mc: [], qa: []}; o[k].push(v); };
  for (const [id, L] of Object.entries(D.exam.ql)) if (L.ch === n) put(L.keys.length ? L.keys[0].s : L.secs[0], 'q', id);
  for (const [id, c] of Object.entries(D.exam.cards)) if (c.ch === n) put(c.s, 'c', id);
  for (const k of ['mc', 'qa']) for (const [id, q] of Object.entries(D.exam.book[k])) if (q.ch === n) put(q.s, k, id);
  return by;
}
function secExamHTML(o, title) {
  if (!o) return '';
  const total = o.q.length + o.c.length + o.mc.length + o.qa.length;
  if (!total) return '';
  return `<details class="secx"><summary>${title}（${total}）</summary>
    ${group('BI 規劃師參考題', o.q.sort((a, b) => a - b), rqHTML, '題')}${group('重點填空卡', o.c.sort((a, b) => a - b), clozeHTML, '張')}${group('課本章末選擇題', o.mc, mcHTML, '題')}${group('課本章末問答題', o.qa, qaHTML, '題')}</details>`;
}
function chapter(n) {
  const c = CH[n], z = D.zones[c.zone], i = ORDER.indexOf(n);
  const ctx = {ch: n, first: new Set()};
  const prev = ORDER[i - 1], next = ORDER[i + 1];
  const SX = secExam(n);
  const secs = c.sections.map((s, si) => `
    <section class="pn sec" id="s${si}">
      ${s.title ? `<h2>${R(s.title, ctx)}</h2>` : (si === 0 ? '<h2>本章重點</h2>' : '')}
      ${s.blocks.map(b => block(b, ctx)).join('')}
      ${secExamHTML(SX[si], '本節考點')}
    </section>`).join('') + (SX.x ? `<section class="pn sec">${secExamHTML(SX.x, '本章其他考點')}</section>` : '');
  const terms = chTerms(n).map(id => tcard(T[id])).join('');
  return `
  <nav class="crumb" aria-label="位置"><a href="#home">全書地圖</a><span class="sep">›</span><span>${esc(z.name)}</span><span class="sep">›</span><span>第 ${n} 章</span></nav>
  <div class="chhead">
    <div><div class="k">第 ${n} 章 · ${esc(z.name)}</div><h1>${esc(c.title)}</h1>
    <div class="meta">本章 ${chTerms(n).length} 個名詞，看過 ${chSeen(n)} 個</div></div>
  </div>
  <div class="chgrid">
    <div>
      <section class="pn layer ${SKIN[z.skin]}">
        <h2>本章知識階層</h2>
        <p class="lead">上層的概念包含下層，箭頭 → 表示先後順序或因果。先把這棵樹看一遍，再往下讀。</p>
        <ul class="tree">${tree(c.tree, ctx, 0)}</ul>
        ${c.fig != null ? fig(c.fig, c.figCap || '本章總圖', c.figNote) : ''}
      </section>
      ${secs}
      <section class="pn sec" id="gloss"><h2>本章名詞（${chTerms(n).length}）</h2><p class="note">點卡片看白話解釋與圖解。打勾的是看過的。</p><div class="tgrid">${terms}</div></section>
      <div class="pager">
        ${prev ? `<a class="btn" href="#ch-${prev}"><img src="ui/ar0.png" alt="">第 ${prev} 章</a>` : '<span></span>'}
        ${next ? `<a class="btn" href="#ch-${next}">第 ${next} 章<img src="ui/ar1.png" alt=""></a>` : `<a class="btn" href="#home">回全書地圖</a>`}
      </div>
    </div>
    <aside class="toc pn"><h3>本章目錄</h3>
      <a href="#" data-go="top">知識階層</a>
      ${c.sections.map((s, si) => `<a href="#" data-go="s${si}">${esc((s.title || '本章重點').replace(/\*\*/g, '').replace(/[：:].*$/, ''))}</a>`).join('')}
      <a href="#" data-go="gloss">本章名詞</a>
    </aside>
  </div>`;
}

const xCount = t => t.exam ? t.exam.c.length + t.exam.mc.length + t.exam.qa.length : 0;
const xAll = t => xCount(t) + qOf(t.id).length;
function tcard(t) {
  const n = xAll(t);
  return `<button class="tcard" data-t="${t.id}"><b>${seen.has(t.id) ? '<img src="ui/i_check.png" alt="看過">' : ''}${esc(t.name)}</b><span>${esc(t.def)}</span>${n ? `<em class="xb">考點 ${n}</em>` : ''}</button>`;
}

let gFilter = 0;
function glossary() {
  const chs = gFilter ? [gFilter] : ORDER.slice().sort((a, b) => a - b);
  return `
  <div class="ghead"><div><h1>名詞圖鑑</h1><p>262 個名詞，依章節排列。看過 ${seen.size} 個。</p></div></div>
  <div class="chips" role="group" aria-label="章節篩選">
    <button class="chip${gFilter ? '' : ' on'}" data-f="0">全部</button>
    ${[...Array(14)].map((_, k) => `<button class="chip${gFilter === k + 1 ? ' on' : ''}" data-f="${k + 1}">第 ${k + 1} 章</button>`).join('')}
  </div>
  ${chs.map(n => `<section class="pn gch ${SKIN[D.zones[CH[n].zone].skin]}"><h2><a href="#ch-${n}">第 ${n} 章　${esc(CH[n].title)}</a></h2><div class="tgrid">${chTerms(n).map(id => tcard(T[id])).join('')}</div></section>`).join('')}`;
}

/* ---------- 重點與考點 ---------- */
const CLOZE = /github\.io$/.test(location.hostname) ? 'cloze/' : 'https://ntyr10086.github.io/BI_web/cloze/';
const secName = (n, s) => esc(short((CH[n].sections[s].title || '本章重點').replace(/\*\*/g, '')));
function keyHTML(t, ctx) {
  if (!t.key.length) {
    if (t.sec == null) return '';
    return `<p class="note">課本重點在第 ${t.ch} 章「${secName(t.ch, t.sec)}」這一節。</p><div class="dact"><button class="btn sm" data-sec="${t.ch}-${t.sec}"><img src="ui/i_play.png" alt="">看這一節重點</button></div>`;
  }
  return t.key.map(k => `<div class="kp"><p>${R(k.t, ctx)}</p><button class="klink" data-sec="${t.ch}-${k.s}">第 ${t.ch} 章 › ${secName(t.ch, k.s)}　看整節 →</button></div>`).join('');
}
const kpHTML = (ch, k) => k ? `<div class="xsrc"><b>相關重點　第 ${ch} 章 › ${secName(ch, k.s)}</b><p>${R(k.t, {ch})}</p><button class="klink" data-sec="${ch}-${k.s}">看整節 →</button></div>` : '';
const orgHTML = i => {
  if (i == null || !D.exam.org) return '';
  const o = D.exam.org[i], h = o.h.startsWith('第') ? o.h : `第 ${o.ch} 章 › ${o.h}`;
  return `<div class="xsrc org"><b>課本原文　${esc(h)}</b><p>${esc(o.t)}</p><small>由課本掃描轉成文字，少數字可能辨識有誤。</small></div>`;
};
const blanks = raw => esc(raw).replace(/\[\[(.+?)\]\]/g, (_, a) => `<button class="blank" aria-label="答案，點一下顯示">${a}</button>`);
function clozeHTML(id) {
  const c = D.exam.cards[id];
  const orig = c.src.map(n => { const q = D.exam.qs[n]; return `<div class="oq"><div class="xh">原題：參考題第 ${n} 題</div><p class="xs">${esc(q.q)}</p><ul class="xo">${Object.entries(q.o).map(([k, v]) => `<li${k === q.a ? ' data-ok' : ''}>(${k}) ${esc(v)}</li>`).join('')}</ul><div class="xbtn"><a class="mini" href="#exam-${n}">看這題的重點與考點</a></div>${bookBox(n)}</div>`; }).join('');
  return `<div class="xq"><div class="xh">填空卡 #${id} · 第 ${c.ch} 章</div><p class="xs">${blanks(c.t)}</p>
    <div class="xans" hidden><p class="xtip"><b>白話</b>${esc(c.tip)}</p>${kpHTML(c.ch, c.kp)}${orgHTML(c.org)}</div>
    <div class="xbtn"><button class="mini" data-xr>顯示答案</button><a class="mini" href="${CLOZE}#c${id}" target="_blank" rel="noopener">到填空練習做這張</a></div>${orig}</div>`;
}
function mcHTML(id, inner) {
  const q = D.exam.book.mc[id];
  return `<div class="xq"><div class="xh">課本第 ${q.ch} 章選擇題第 ${q.no} 題</div><p class="xs">${esc(q.q)}</p><ul class="xo">${q.o.map((o, k) => `<li${'ABCD'[k] === q.a ? ' data-ok' : ''}>${esc(o)}</li>`).join('')}</ul>
    <div class="xans" hidden><p class="xtip"><b>答案 ${esc(q.a)}${q.u ? '（較不確定）' : ''}</b>${esc(q.e)}</p>${kpHTML(q.ch, q.kp)}${orgHTML(q.org)}</div>
    <div class="xbtn"><button class="mini" data-xr>顯示答案</button></div>${inner ? '' : refLinks(q)}</div>`;
}
const bookOf = n => (D.exam.ql[n].book || []).map(b => b.k === 'mc' ? mcHTML(b.id, true) : qaHTML(b.id, true)).join('');
const refLinks = q => q.ref && q.ref.length ? `<div class="xbtn">${q.ref.map(n => `<a class="mini" href="#exam-${n}">對應參考題第 ${n} 題</a>`).join('')}</div>` : '';
function bookBox(n) {
  const b = D.exam.ql[n].book || [];
  return b.length ? `<details class="xmore"><summary>對應的課本章末題（${b.length}）</summary>${bookOf(n)}</details>` : '';
}
function rqHTML(n) {
  const q = D.exam.qs[n], L = D.exam.ql[n];
  return `<div class="xq"><div class="xh">參考題第 ${n} 題 · 第 ${L.ch} 章</div><p class="xs">${esc(q.q)}</p><ul class="xo">${Object.entries(q.o).map(([k, v]) => `<li${k === q.a ? ' data-ok' : ''}>(${k}) ${esc(v)}</li>`).join('')}</ul>
    <div class="xans" hidden><p class="xtip"><b>答案 ${q.a}</b>${L.doubt ? esc(L.doubt) : ''}</p>${kpHTML(L.ch, L.keys[0])}${orgHTML(L.org)}</div>
    <div class="xbtn"><button class="mini" data-xr>顯示答案</button><a class="mini" href="#exam-${n}">看這題的重點與考點</a></div>${bookBox(n)}</div>`;
}
function qaHTML(id, inner) {
  const q = D.exam.book.qa[id];
  return `<div class="xq"><div class="xh">課本第 ${q.ch} 章問答題第 ${q.no} 題</div><p class="xs">${esc(q.q)}</p>${q.kp || q.org != null ? `<details class="xmore"><summary>看答案要點（相關重點與課本原文）</summary>${kpHTML(q.ch, q.kp)}${orgHTML(q.org)}</details>` : ''}${inner ? '' : refLinks(q)}</div>`;
}
function group(title, ids, fn, more) {
  if (!ids.length) return '';
  const head = ids.slice(0, 3).map(fn).join(''), rest = ids.slice(3);
  return `<h4 class="xg">${title}（${ids.length}）</h4>${head}${rest.length ? `<details class="xmore"><summary>再看 ${rest.length} ${more}</summary>${rest.map(fn).join('')}</details>` : ''}`;
}
let QBY = null;
const qOf = id => {
  if (!QBY) { QBY = {}; for (const [n, L] of Object.entries(D.exam.ql)) for (const i of L.terms) (QBY[i] = QBY[i] || []).push(n); }
  return QBY[id] || [];
};
function examHTML(t) {
  const qn = qOf(t.id);
  return group('BI 規劃師參考題', qn, rqHTML, '題') + examHTML0(t);
}
function examHTML0(t) {
  if (!xCount(t)) return qOf(t.id).length ? '' : '<p class="note">這個名詞目前沒有對應的考題。先把上面的重點看懂就好。</p>';
  return group('重點填空卡（BI 規劃師參考題）', t.exam.c, clozeHTML, '張')
    + group('課本章末選擇題', t.exam.mc, mcHTML, '題')
    + group('課本章末問答題', t.exam.qa, qaHTML, '題')
    + (t.exam.qa.length ? '<p class="note">問答題的答案要點，就在上面「課本重點」和本章內容裡。</p>' : '');
}

/* ---------- 參考題 260 題 ---------- */
let xFilter = 0;
function qCard(n) {
  const q = D.exam.qs[n], L = D.exam.ql[n];
  return `<li class="pn qc" id="q${n}">
    <div class="xh">參考題第 ${n} 題 · 第 ${L.ch} 章 ${esc(CH[L.ch].title)}</div>
    <p class="qq">${esc(q.q)}</p>
    <ol class="qo">${Object.entries(q.o).map(([k, v]) => `<li data-k="${k}"${k === q.a ? ' data-ok' : ''}><b>${k}</b>${esc(v)}</li>`).join('')}</ol>
    <div class="xans" hidden><p class="xtip"><b>答案 ${q.a}</b>${L.doubt ? esc(L.doubt) : '答案在上面標成綠色了，對照下面的相關重點和課本原文理解原因。'}</p>${kpHTML(L.ch, L.keys[0])}${orgHTML(L.org)}</div>
    <div class="xbtn"><button class="mini" data-xr>顯示答案</button></div>
    ${qLinks(n)}
  </li>`;
}
function qLinks(n) {
  const L = D.exam.ql[n], ctx = {ch: L.ch};
  const keys = L.keys.length
    ? L.keys.map(k => `<div class="kp"><p>${R(k.t, ctx)}</p><button class="klink" data-sec="${L.ch}-${k.s}">第 ${L.ch} 章 › ${secName(L.ch, k.s)}　看整節 →</button></div>`).join('')
    : L.secs.length ? `<div class="dact">${L.secs.map(s => `<button class="mini" data-sec="${L.ch}-${s}">第 ${L.ch} 章 › ${secName(L.ch, s)} →</button>`).join('')}</div>`
    : `<div class="dact"><a class="mini" href="#ch-${L.ch}">第 ${L.ch} 章 ${esc(CH[L.ch].title)} →</a></div>`;
  const terms = L.terms.map(i => `<button class="tchip" data-t="${i}">${esc(T[i].name)}</button>`).join('');
  const cards = L.cards.map(c => `<button class="mini" data-cz="${c}" aria-expanded="false">填空卡 #${c}</button>`).join('');
  return `<div class="qlinks">
      <h4 class="xg">考點名詞卡</h4><div class="chipsx">${terms}</div>
      <h4 class="xg">課本重點</h4>${keys}
      ${cards ? `<h4 class="xg">填空卡</h4><div class="chipsx">${cards}</div><div class="czbox"></div>` : ''}
      ${L.book && L.book.length ? `<h4 class="xg">對應的課本章末題</h4>${bookOf(n)}` : ''}
    </div>`;
}
function examPage() {
  const all = Object.keys(D.exam.qs).sort((a, b) => a - b);
  const cnt = {}; all.forEach(n => cnt[D.exam.ql[n].ch] = (cnt[D.exam.ql[n].ch] || 0) + 1);
  const list = all.filter(n => !xFilter || D.exam.ql[n].ch === xFilter);
  return `
  <div class="ghead"><div><h1>參考題 ${all.length} 題</h1><p>BI 規劃師參考題逐題整理。每一題都連到課本重點和考點名詞，答案先藏起來，想好再按「顯示答案」。</p></div></div>
  <div class="chips" role="group" aria-label="章節篩選">
    <button class="chip${xFilter ? '' : ' on'}" data-xf="0">全部 ${all.length}</button>
    ${ORDER.map(k => `<button class="chip${xFilter === k ? ' on' : ''}" data-xf="${k}">第 ${k} 章 ${cnt[k] || 0}</button>`).join('')}
  </div>
  <ol class="qlist">${list.map(qCard).join('')}</ol>`;
}


/* ---------- 測驗：每次 20 題，答對移出，錯題插入直到答對，全部答對後新一輪 ---------- */
const QN = 20, QWRONG = 10, QH = 100;
let QZ = {round: 1, done: [], wrong: [], cur: null, hist: []};
try { Object.assign(QZ, JSON.parse(localStorage.getItem('bi-quiz') || '{}')); } catch (e) {}
const qzWrong = c => Object.fromEntries(c.qs.filter(n => !c.res[n]).map(n => [n, c.ans[n] || '']));
// 舊紀錄只有分數；最近交的那份考卷還留著作答，可以把錯題補進它的紀錄
function qzFill() {
  const c = QZ.cur; if (!c || !c.res) return;
  const s = c.qs.filter(n => c.res[n]).length;
  const h = QZ.hist.find(h => !h.w && (h.p ? h.p === c.t : h.t >= c.t && h.s === s && h.n === c.qs.length));
  if (h) { h.w = qzWrong(c); qzSave(); }
}
const qzSave = () => { try { localStorage.setItem('bi-quiz', JSON.stringify(QZ)); } catch (e) {} dispatchEvent(new Event('bi-change')); };
const allQ = () => Object.keys(D.exam.qs).sort((a, b) => a - b);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function qzDraw() {
  let left = allQ().filter(n => !QZ.done.includes(n));
  if (!left.length) { QZ.round++; QZ.done = []; QZ.wrong = []; left = allQ(); }
  const wrong = shuffle(left.filter(n => QZ.wrong.includes(n))), fresh = shuffle(left.filter(n => !QZ.wrong.includes(n)));
  const want = Math.min(QN, left.length);
  let pick = wrong.splice(0, Math.min(QWRONG, wrong.length));
  pick = pick.concat(fresh.splice(0, want - pick.length));
  if (pick.length < want) pick = pick.concat(wrong.splice(0, want - pick.length));
  QZ.cur = {qs: shuffle(pick), ans: {}, res: null, t: Date.now()}; qzSave();
}
function qzStats() {
  const total = allQ().length;
  return `<div class="qzstat">
    <div><b>第 ${QZ.round} 輪</b><span>這一輪已答對 ${QZ.done.length} / ${total}</span></div>
    <div class="qzbar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${QZ.done.length}"><i style="width:${(QZ.done.length / total * 100).toFixed(1)}%"></i></div>
    <div><span>待訂正的錯題 ${QZ.wrong.length} 題</span><span>還沒考過 ${total - QZ.done.length - QZ.wrong.length} 題</span></div>
  </div>`;
}
function quizPage() {
  const head = `<div class="ghead"><div><h1>參考題測驗</h1><p>每份考卷從 260 題抽 20 題。答對的題目這一輪不再出；答錯的會在之後的考卷裡隨機出現，直到答對為止。260 題全部答對後，自動開始新的一輪。</p></div></div>${qzStats()}`;
  const c = QZ.cur;
  if (!c) return head + `<div class="qzgo"><button class="btn" data-qz="new"><img src="ui/i_play.png" alt="">開始考試（${Math.min(QN, allQ().length - QZ.done.length) || QN} 題）</button></div>${qzHist()}`;
  if (c.res) return head + qzResult();
  const nAns = Object.keys(c.ans).length;
  return head + `<form class="qzform" id="qzform" onsubmit="return false">
    <div class="pn qzhead"><h2>考卷</h2><p>共 ${c.qs.length} 題，每題一個答案。作答會自動存起來，離開再回來也不會不見。</p>${QZ.hist.length ? '<p><a class="btn sm" href="#quiz-log">看填答紀錄</a></p>' : ''}</div>
    <ol class="qzlist">${c.qs.map((n, k) => { const q = D.exam.qs[n]; return `<li class="pn qzq" id="qz${n}">
      <div class="xh">第 ${k + 1} 題<span class="qzreq">*</span></div>
      <p class="qq">${esc(q.q)}</p>
      <div class="qzopts" role="radiogroup">${Object.entries(q.o).map(([o, v]) => `<label class="qzopt"><input type="radio" name="q${n}" value="${o}"${c.ans[n] === o ? ' checked' : ''}><span><b>${o}</b>${esc(v)}</span></label>`).join('')}</div>
    </li>`; }).join('')}</ol>
    <div class="pn qzsend"><p id="qzleft">${nAns < c.qs.length ? `還有 ${c.qs.length - nAns} 題沒作答` : '全部作答完成'}</p><p class="msg err" id="qzwarn" role="status"></p>
    <button class="btn" type="button" data-qz="submit"><img src="ui/i_check.png" alt="">提交</button></div>
  </form>`;
}
const qzTime = h => new Date(h.t).toLocaleString('zh-TW', {month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'});
function qzRows(hs) {
  return `<ol class="qzlog">${hs.map(h => `<li><a href="#quiz-${h.t}"><span>${qzTime(h)}</span><b>${h.s} / ${h.n} 分</b><em>${h.s === h.n ? '全部答對' : h.w ? `看錯題（${h.n - h.s}）` : '沒有存錯題'}</em></a></li>`).join('')}</ol>`;
}
function qzHist() {
  if (!QZ.hist.length) return '';
  return `<div class="pn qzhist"><h2>填答紀錄</h2><p>點一次練習，就能看那次的錯題。</p>${qzRows(QZ.hist.slice(-5).reverse())}${QZ.hist.length > 5 ? `<a class="btn sm" href="#quiz-log">看全部 ${QZ.hist.length} 次</a>` : ''}</div>`;
}
function qzLogPage() {
  return `<div class="ghead"><div><h1>填答紀錄</h1><p>每次交卷的成績都在這裡，點一次練習就能看那次的錯題。最多保留最近 ${QH} 次。</p></div></div>
  <p><a class="btn sm" href="#quiz">回到測驗</a></p>
  ${QZ.hist.length ? `<div class="pn qzhist">${qzRows([...QZ.hist].reverse())}</div>` : '<p class="note">還沒有紀錄，交出第一份考卷後就會出現。</p>'}`;
}
function qzPastPage(h) {
  const bad = Object.keys(h.w || {}).filter(n => D.exam.qs[n]);
  return `<div class="ghead"><div><h1>${qzTime(h)} 的練習</h1></div></div>
  <p><a class="btn sm" href="#quiz-log">回到填答紀錄</a></p>
  <div class="pn qzscore"><p>這次的成績</p><b>${h.s} / ${h.n}</b>
    <p>${h.s === h.n ? '全部答對！' : h.w ? `錯了 ${h.n - h.s} 題。` : '這次練習是在加入錯題紀錄之前做的，當時只存了分數，所以看不到錯題。'}</p></div>
  ${bad.length ? `<h2 class="qzh2">這次的錯題（${bad.length}）</h2><ol class="qlist">${bad.map(n => qzRev(n, h.w[n])).join('')}</ol>` : ''}`;
}
function qzSubmit(force) {
  const c = QZ.cur, miss = c.qs.filter(n => !c.ans[n]);
  if (miss.length && !force) {
    $('#qzwarn').textContent = `還有 ${miss.length} 題沒作答，沒作答的會算錯。確定要交卷就再按一次「提交」。`;
    miss.forEach(n => document.getElementById('qz' + n).classList.add('miss'));
    c.warned = true; document.getElementById('qz' + miss[0]).scrollIntoView({block: 'center'}); return;
  }
  const res = {}; let s = 0;
  for (const n of c.qs) {
    const ok = c.ans[n] === D.exam.qs[n].a; res[n] = ok; if (ok) s++;
    if (ok) { if (!QZ.done.includes(n)) QZ.done.push(n); QZ.wrong = QZ.wrong.filter(x => x !== n); }
    else if (!QZ.wrong.includes(n) && !QZ.done.includes(n)) QZ.wrong.push(n);
  }
  c.res = res; c.u = Date.now(); QZ.hist.push({t: Date.now(), p: c.t, s, n: c.qs.length, w: qzWrong(c)}); QZ.hist = QZ.hist.slice(-QH); qzSave();
  route();
}
// 一題錯題的檢討卡；me 是當時選的答案，沒作答是空的
function qzRev(n, me) {
  const q = D.exam.qs[n], L = D.exam.ql[n];
  return `<li class="pn qc qzrev" id="q${n}">
    <div class="xh">參考題第 ${n} 題 · 第 ${L.ch} 章 ${esc(CH[L.ch].title)}</div>
    <p class="qq">${esc(q.q)}</p>
    <ol class="qo">${Object.entries(q.o).map(([k, v]) => `<li class="${k === q.a ? 'ok' : k === me ? 'bad' : ''}"><b>${k}</b>${esc(v)}${k === q.a ? '<em>正確答案</em>' : k === me ? '<em>你的答案</em>' : ''}</li>`).join('')}</ol>
    ${me ? '' : '<p class="qzmiss">這題沒有作答。</p>'}
    <div class="xans"><p class="xtip"><b>答案 ${q.a}</b>${L.doubt ? esc(L.doubt) : '對照下面的相關重點和課本原文，想想為什麼是這個答案。'}</p>${kpHTML(L.ch, L.keys[0])}${orgHTML(L.org)}</div>
    ${qLinks(n)}
  </li>`;
}
function qzResult() {
  const c = QZ.cur, s = c.qs.filter(n => c.res[n]).length, bad = c.qs.filter(n => !c.res[n]);
  const finished = QZ.done.length === allQ().length;
  return `<div class="pn qzscore"><p>這份考卷</p><b>${s} / ${c.qs.length}</b>
    <p>${bad.length ? `錯了 ${bad.length} 題，已經放進錯題，之後的考卷會再出，答對為止。` : '全部答對！'}${finished ? '<br>260 題全部答對了，下一份考卷會開始新的一輪。' : ''}</p>
    <button class="btn" data-qz="new"><img src="ui/i_play.png" alt="">再考一份</button></div>
  ${bad.length ? `<h2 class="qzh2">錯題檢討（${bad.length}）</h2><ol class="qlist">${bad.map(n => qzRev(n, c.ans[n])).join('')}</ol>` : ''}
  <details class="secx"><summary>答對的題目（${s}）</summary><div class="chipsx">${c.qs.filter(n => c.res[n]).map(n => `<a class="mini" href="#exam-${n}">第 ${n} 題</a>`).join('')}</div></details>
  ${qzHist()}`;
}
document.addEventListener('change', e => {
  const r = e.target.closest('.qzopt input'); if (!r || !QZ.cur || QZ.cur.res) return;
  QZ.cur.ans[r.name.slice(1)] = r.value; QZ.cur.u = Date.now(); QZ.cur.warned = false; qzSave();
  r.closest('.qzq').classList.remove('miss');
  const left = QZ.cur.qs.length - Object.keys(QZ.cur.ans).length;
  $('#qzleft').textContent = left ? `還有 ${left} 題沒作答` : '全部作答完成'; $('#qzwarn').textContent = '';
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-qz]'); if (!b) return;
  if (b.dataset.qz === 'new') { qzDraw(); route(); }
  else if (b.dataset.qz === 'submit') qzSubmit(QZ.cur.warned);
});

/* ---------- drawer ---------- */
let stack = [];
function openTerm(id, push = true) {
  const t = T[id]; if (!t) return;
  if (push && stack[stack.length - 1] !== id) stack.push(id);
  seen.add(id); save(); updProg();
  document.querySelectorAll(`.tl[data-t="${id}"]`).forEach(a => a.classList.add('seen'));
  const c = CH[t.ch], z = D.zones[c.zone];
  const sec = t.sec != null ? c.sections[t.sec] : null;
  const ctx = {ch: t.ch, self: id};
  const path = t.path.length ? t.path : [c.title];
  const rungs = [`<div class="rung zone">${esc(z.name)} › 第 ${t.ch} 章 ${esc(c.title)}</div>`]
    .concat(path.map(p => `<div class="rung">${esc(p)}</div>`))
    .concat([`<div class="rung me">${esc(t.name)}</div>`]);
  const down = '<img class="down" src="ui/au3.png" alt="">';
  const rel = t.rel.map(r => `<button data-t="${r}">${esc(T[r].name)}${T[r].ch !== t.ch ? ' · 第' + T[r].ch + '章' : ''}</button>`).join('');
  const f = (() => {
    for (const s of c.sections) for (const b of s.blocks) if (b.k === 'fig' && b.i === t.fig) return b;
    return {i: t.fig, cap: c.figCap || '本章總圖', note: c.figNote};
  })();
  const same = t.same.map(s => `<button class="btn pink" data-t="${s}">第 ${T[s].ch} 章的「${esc(T[s].name)}」</button>`).join('');
  $('#dbody').innerHTML = `
    <div class="dcrumb"><a href="#home">全書</a> › ${esc(z.name)} › <a href="#ch-${t.ch}">第 ${t.ch} 章</a>${sec && sec.title ? ' › ' + esc(short(sec.title.replace(/\*\*/g, ''))) : ''}</div>
    <div class="dname">${esc(t.name)}</div>
    <span class="dch">第 ${t.ch} 章 · ${esc(c.title)}</span>
    <div class="dsec"><h3><img src="ui/i_q.png" alt="">白話解釋</h3><p class="def">${R(t.def, ctx)}</p></div>
    ${t.key.length || t.sec != null ? `<div class="dsec"><h3><img src="ui/i_check.png" alt="">課本重點</h3>${keyHTML(t, ctx)}</div>` : ''}
    <div class="dsec"><h3><img src="ui/k_q.png" alt="">考點${xAll(t) ? `（${xAll(t)}）` : ''}</h3>${examHTML(t)}</div>
    <div class="dsec"><h3><img src="ui/i_plus.png" alt="">它在知識樹的哪裡</h3>
      <div class="ladder">${rungs.join(down)}${rel ? `${down}<div class="fan" aria-label="相關名詞">${rel}</div>` : ''}</div>
      <p class="note">由上往下：區塊 → 章 → 本章知識階層 → 這個名詞${rel ? '；最下面是相關名詞，點了可以接著看' : ''}。</p>
    </div>
    <div class="dsec"><h3><img src="ui/i_play.png" alt="">${t.figStrong ? '圖解' : '這一節的圖解'}</h3>${fig(f.i, f.cap, f.note)}</div>
    ${same ? `<div class="dsec"><h3><img src="ui/i_coin.png" alt="">別的章也有這個詞</h3><div class="dact">${same}</div></div>` : ''}
    <div class="dact"><a class="btn" href="#ch-${t.ch}" data-jump="${id}"><img src="ui/i_play.png" alt="">到課文中看</a></div>`;
  $('#dback').hidden = stack.length < 2;
  const d = $('#drawer'); d.classList.add('open'); d.setAttribute('aria-hidden', 'false');
  $('#scrim').hidden = false;
  $('#dbody').scrollTop = 0;
  $('#dclose').focus({preventScroll: true});
}
function closeDrawer() {
  const d = $('#drawer'); d.classList.remove('open'); d.setAttribute('aria-hidden', 'true');
  $('#scrim').hidden = true; stack = [];
}
function updProg() { $('#prog').textContent = `已看 ${seen.size} / ${D.terms.length}`; }

/* ---------- router ---------- */
let pendingJump = null;
function route() {
  const h = location.hash.slice(1) || 'home';
  let html, m;
  document.querySelectorAll('.topnav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + h));
  if ((m = h.match(/^term-(t\d{3})$/)) && T[m[1]]) { history.replaceState(null, '', '#ch-' + T[m[1]].ch); route(); openTerm(m[1]); return; }
  if ((m = h.match(/^ch-(\d+)-s(\d+)$/)) && CH[+m[1]]) { pendingJump = {sec: +m[2]}; history.replaceState(null, '', '#ch-' + m[1]); route(); return; }
  if ((m = h.match(/^ch-(\d+)$/)) && CH[+m[1]]) { const n = +m[1]; visited.add(n); save(); html = chapter(n); document.title = `第 ${n} 章 ${CH[n].title}｜商業智慧學習地圖`; }
  else if ((m = h.match(/^exam(?:-(\d+))?$/))) {
    if (m[1] && D.exam.qs[m[1]] && xFilter && D.exam.ql[m[1]].ch !== xFilter) xFilter = 0;
    if (m[1]) pendingJump = {q: m[1]};
    html = examPage(); document.title = '參考題｜商業智慧學習地圖';
    document.querySelectorAll('.topnav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#exam'));
  }
  else if (h === 'quiz') { html = quizPage(); document.title = '測驗｜商業智慧學習地圖'; }
  else if ((m = h.match(/^quiz-(log|\d+)$/))) {
    const past = QZ.hist.find(x => x.t === +m[1]);
    html = past ? qzPastPage(past) : qzLogPage(); document.title = '填答紀錄｜商業智慧學習地圖';
    document.querySelectorAll('.topnav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#quiz'));
  }
  else if (h === 'terms') { html = glossary(); document.title = '名詞圖鑑｜商業智慧學習地圖'; }
  else { html = home(); document.title = '商業智慧學習地圖'; }
  const v = $('#view'); v.innerHTML = html; renderMath(v);
  if (pendingJump) { const id = pendingJump; pendingJump = null; jumpTo(id); }
  else window.scrollTo(0, 0);
}
function jumpTo(id) {
  const t = T[id];
  if (id.q) { const q = document.getElementById('q' + id.q); if (q) { q.scrollIntoView({block: 'start'}); q.classList.add('flash'); setTimeout(() => q.classList.remove('flash'), 3400); } return; }
  const el = id.sec != null ? document.getElementById('s' + id.sec) : document.getElementById('at-' + id) || (t.sec != null && document.getElementById('s' + t.sec)) || document.getElementById('gloss');
  if (!el) return;
  const det = el.closest('details'); if (det) det.open = true;
  const blk = id.sec != null ? 'start' : 'center';
  el.scrollIntoView({block: blk});
  setTimeout(() => el.scrollIntoView({block: blk}), 500); // 圖片載入後版面會變長，再對準一次
  el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 3400);
}

/* ---------- search ---------- */
let hits = [], hi = -1;
function search(q) {
  q = q.trim().toLowerCase();
  const box = $('#sugg');
  if (!q) { box.hidden = true; return; }
  const score = t => {
    if (t.name.toLowerCase() === q || t.al.some(a => a.toLowerCase() === q)) return 0;
    if (t.al.some(a => a.toLowerCase().startsWith(q))) return 1;
    if (t.al.some(a => a.toLowerCase().includes(q))) return 2;
    if (t.def.toLowerCase().includes(q)) return 3;
    return 9;
  };
  hits = D.terms.map(t => [score(t), t]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].ch - b[1].ch).slice(0, 12).map(x => x[1]);
  hi = -1;
  box.innerHTML = hits.length ? hits.map((t, k) => `<button data-t="${t.id}" data-k="${k}">${esc(t.name)}<small>第 ${t.ch} 章</small></button>`).join('') : '<button disabled>找不到這個名詞</button>';
  box.hidden = false;
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const z = e.target.closest('#zoom'); if (z) { z.hidden = true; return; }
  const img = e.target.closest('figure img');
  if (img) { const zz = $('#zoom'); zz.querySelector('img').src = img.src; zz.querySelector('p').textContent = img.dataset.cap || ''; zz.hidden = false; return; }
  const j = e.target.closest('[data-jump]');
  if (j) {
    e.preventDefault(); const id = j.dataset.jump; closeDrawer();
    if (location.hash === '#ch-' + T[id].ch) jumpTo(id); else { pendingJump = id; location.hash = 'ch-' + T[id].ch; }
    return;
  }
  const sj = e.target.closest('[data-sec]');
  if (sj) {
    const [n, s] = sj.dataset.sec.split('-').map(Number); closeDrawer();
    if (location.hash === '#ch-' + n) jumpTo({sec: s}); else { pendingJump = {sec: s}; location.hash = 'ch-' + n; }
    return;
  }
  const cz = e.target.closest('[data-cz]');
  if (cz) {
    const box = cz.closest('.qc').querySelector('.czbox'), id = cz.dataset.cz;
    const have = box.querySelector(`[data-czid="${id}"]`);
    if (have) { have.remove(); cz.setAttribute('aria-expanded', 'false'); cz.classList.remove('on'); }
    else { box.insertAdjacentHTML('beforeend', clozeHTML(id).replace('<div class="xq">', `<div class="xq" data-czid="${id}">`)); cz.setAttribute('aria-expanded', 'true'); cz.classList.add('on'); }
    return;
  }
  const bl = e.target.closest('.xq .blank');
  if (bl) { bl.classList.add('show'); const q = bl.closest('.xq'); if ([...q.querySelectorAll('.blank')].every(b => b.classList.contains('show'))) showAns(q, true); return; }
  const xr = e.target.closest('[data-xr]');
  if (xr) { const q = xr.closest('.xq, .qc'); showAns(q, q.querySelector('.xans').hidden); return; }
  const t = e.target.closest('[data-t]');
  if (t) { e.preventDefault(); $('#sugg').hidden = true; openTerm(t.dataset.t); return; }
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); const el = g.dataset.go === 'top' ? document.querySelector('.layer') : document.getElementById(g.dataset.go); if (el) el.scrollIntoView({block: 'start'}); return; }
  const xf = e.target.closest('[data-xf]');
  if (xf) { xFilter = +xf.dataset.xf; $('#view').innerHTML = examPage(); return; }
  const f = e.target.closest('[data-f]');
  if (f) { gFilter = +f.dataset.f; $('#view').innerHTML = glossary(); return; }
  if (e.target.closest('#dclose') || e.target.closest('#scrim')) { closeDrawer(); return; }
  if (e.target.closest('#dback')) { stack.pop(); openTerm(stack[stack.length - 1], false); return; }
  if (e.target.closest('#drawer a[href^="#"]')) closeDrawer();
  if (!e.target.closest('.search')) $('#sugg').hidden = true;
});
function showAns(q, on) {
  if (q.classList.contains('xq')) q.querySelectorAll('.blank').forEach(b => b.classList.toggle('show', on));
  q.querySelector('.xans').hidden = !on;
  q.querySelectorAll(':scope > .qo li[data-ok], :scope > .xo li[data-ok], :scope > .oq > .xo li[data-ok]').forEach(li => li.classList.toggle('ok', on));
  const b = q.querySelector('[data-xr]'); if (b) b.textContent = on ? '藏起答案' : '顯示答案';
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('#codeBox').hidden) $('#codeBox').hidden = true; else if (!$('#zoom').hidden) $('#zoom').hidden = true; else { closeDrawer(); $('#sugg').hidden = true; } }
});
$('#q').addEventListener('input', e => search(e.target.value));
$('#q').addEventListener('focus', e => search(e.target.value));
$('#q').addEventListener('keydown', e => {
  const bs = [...$('#sugg').querySelectorAll('button[data-t]')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); if (!bs.length) return;
    hi = (hi + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length;
    bs.forEach((b, k) => b.classList.toggle('on', k === hi));
  } else if (e.key === 'Enter' && bs.length) {
    e.preventDefault(); openTerm(bs[Math.max(hi, 0)].dataset.t); $('#sugg').hidden = true; e.target.blur();
  }
});
addEventListener('hashchange', () => { closeDrawer(); route(); });
addEventListener('claude:export', e => e.detail.setRows && e.detail.setRows('#view', D ? D.terms.map(t => ({'名詞': t.name, '章': '第 ' + t.ch + ' 章', '白話解釋': t.def})) : []));

/* ---------- progress code ---------- */
// BI2- + base64url of bitmap: 262 bits for terms (t000…), 14 bits for chapters 1…14,
// then quiz: 260 bits answered-right this round, 260 bits wrong-to-redo, 1 byte round. (BI1- = old code without quiz)
function makeCode() {
  const n = D.terms.length, qs = allQ(), m = qs.length, nb = Math.ceil((n + 14 + 2 * m) / 8);
  const bytes = new Uint8Array(nb + 1);
  const set = k => bytes[k >> 3] |= 1 << (k & 7);
  D.terms.forEach((t, k) => seen.has(t.id) && set(k));
  for (let c = 1; c <= 14; c++) if (visited.has(c)) set(n + c - 1);
  qs.forEach((q, k) => { if (QZ.done.includes(q)) set(n + 14 + k); if (QZ.wrong.includes(q)) set(n + 14 + m + k); });
  bytes[nb] = Math.min(QZ.round, 255);
  let b = ''; bytes.forEach(x => b += String.fromCharCode(x));
  return 'BI2-' + btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function readCode(code) {
  const m = code.replace(/\s+/g, '').match(/^BI([12])-([A-Za-z0-9_-]+)$/);
  if (!m) return null;
  let b;
  try { b = atob(m[2].replace(/-/g, '+').replace(/_/g, '/')); } catch (e) { return null; }
  const n = D.terms.length, qs = allQ(), M = qs.length;
  const nb = m[1] === '1' ? Math.ceil((n + 14) / 8) : Math.ceil((n + 14 + 2 * M) / 8) + 1;
  if (b.length !== nb) return null;
  const has = k => (b.charCodeAt(k >> 3) >> (k & 7)) & 1;
  const terms = D.terms.filter((t, k) => has(k)).map(t => t.id);
  const chs = []; for (let c = 1; c <= 14; c++) if (has(n + c - 1)) chs.push(c);
  const quiz = m[1] === '1' ? null : {round: b.charCodeAt(nb - 1), done: qs.filter((q, k) => has(n + 14 + k)), wrong: qs.filter((q, k) => has(n + 14 + M + k))};
  return {terms, chs, quiz};
}
function mergeQuiz(z) {
  if (!z || z.round < QZ.round) return;
  if (z.round > QZ.round) { QZ.round = z.round; QZ.done = z.done; QZ.wrong = z.wrong; }
  else { z.done.forEach(q => QZ.done.includes(q) || QZ.done.push(q)); z.wrong.forEach(q => QZ.wrong.includes(q) || QZ.wrong.push(q)); QZ.wrong = QZ.wrong.filter(q => !QZ.done.includes(q)); }
  qzSave();
}
function openCode() {
  $('#codeOut').value = makeCode(); $('#codeIn').value = ''; $('#codeMsg').textContent = '';
  $('#codeBox').hidden = false; $('#codeOut').focus(); $('#codeOut').select();
}
$('#codeBtn').addEventListener('click', () => D && openCode());
$('#codeClose').addEventListener('click', () => $('#codeBox').hidden = true);
$('#codeBox').addEventListener('click', e => { if (e.target.id === 'codeBox') $('#codeBox').hidden = true; });
$('#codeCopy').addEventListener('click', async () => {
  const out = $('#codeOut'), msg = $('#codeMsg'); msg.classList.remove('err');
  try { await navigator.clipboard.writeText(out.value); msg.textContent = '已複製，到另一台裝置貼上就好。'; }
  catch (e) { out.focus(); out.select(); msg.textContent = '這裡不能自動複製，代碼已經選取好了，請長按或按 Ctrl+C 複製。'; }
});
$('#codeLoad').addEventListener('click', () => {
  const msg = $('#codeMsg'), r = readCode($('#codeIn').value);
  msg.classList.toggle('err', !r);
  if (!r) { msg.textContent = '這串代碼看不懂，請確認是從「進度代碼」複製的完整內容（BI1- 或 BI2- 開頭）。'; return; }
  const before = seen.size;
  r.terms.forEach(id => seen.add(id)); r.chs.forEach(c => visited.add(c)); save(); updProg(); mergeQuiz(r.quiz);
  $('#codeOut').value = makeCode();
  msg.textContent = `還原好了：多了 ${seen.size - before} 個看過的名詞，現在共 ${seen.size} 個。` + (r.quiz ? `測驗進度：第 ${QZ.round} 輪已答對 ${QZ.done.length} 題、待訂正 ${QZ.wrong.length} 題。` : '');
  route();
});

/* ---------- 跨裝置同步（sync/sync.js）帶來新紀錄時，重讀並更新畫面 ---------- */
addEventListener('bi-remote', () => {
  if (!D) return;
  const before = JSON.stringify(QZ);
  try {
    JSON.parse(localStorage.getItem('bi-seen') || '[]').forEach(i => seen.add(i));
    JSON.parse(localStorage.getItem('bi-visited') || '[]').forEach(c => visited.add(c));
    Object.assign(QZ, JSON.parse(localStorage.getItem('bi-quiz') || '{}'));
    qzFill();
  } catch (e) {}
  updProg();
  document.querySelectorAll('.tl[data-t]').forEach(a => a.classList.toggle('seen', seen.has(a.dataset.t)));
  const h = location.hash.slice(1) || 'home';
  // 只重畫會顯示進度的頁面，並留在原本的捲動位置
  if (h === 'home' || h === 'terms' || (/^quiz/.test(h) && JSON.stringify(QZ) !== before)) { const y = scrollY; route(); scrollTo(0, y); }
});

/* ---------- boot ---------- */
fetch('data.json?v=20261224a').then(r => r.json()).then(d => {
  D = d;
  for (const c of D.chapters) CH[c.n] = c;
  buildIndex(); updProg(); qzFill(); route();
  if (!window.katex) addEventListener('load', () => renderMath($('#view')));
}).catch(() => { $('#view').innerHTML = '<p class="loading">課本資料載入失敗，請重新整理頁面。</p>'; });
}
