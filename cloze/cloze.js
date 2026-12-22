(() => {
  const KEY = 'bi-cloze-v1';
  const $ = s => document.querySelector(s);
  const esc = s => s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  let D, marks = {}, ch = 0, filt = 'all', order = null, allShown = false;
  try { marks = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  // 學習地圖網址：在 BI_web/cloze 底下用相對路徑，其他地方（BI_word_web、預覽）用 GitHub Pages 網址
  const MAP = /\/BI_web\/cloze\//i.test(location.pathname) ? '../' : 'https://ntyr10086.github.io/BI_web/';
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(marks)); } catch (e) {} dispatchEvent(new Event('bi-change')); };

  function sentence(c) {
    let i = 0;
    return esc(c.t).replace(/\[\[(.+?)\]\]/g, (_, a) =>
      `<button class="blank" data-i="${i++}" aria-label="第 ${i} 格答案，點一下顯示">${a}</button>`);
  }

  function cardHTML(c) {
    const m = marks[c.id];
    return `<li class="card ${m || ''}" data-id="${c.id}">
      <div class="chead"><span class="no">#${c.id}</span><span>第 ${c.ch} 章・${esc(D.ch[c.ch])}</span>
        <span class="st">${m === 'done' ? '<img src="img/b_check.png" alt="">已會' : m === 'again' ? '<img src="img/b_x.png" alt="">再練' : ''}</span></div>
      <p class="sent">${sentence(c)}</p>
      <p class="tip" hidden><b>白話</b>${esc(c.tip)}</p>
      <div class="acts">
        <button class="pbtn" data-a="reveal"><img src="img/b_q.png" alt="">顯示答案</button>
        <button class="pbtn" data-a="done"><img src="img/b_check.png" alt="">會了</button>
        <button class="pbtn" data-a="again"><img src="img/b_x.png" alt="">再練</button>
        <button class="src" data-a="orig" aria-expanded="false">看原題（第 ${c.src.join('、')} 題）</button>
      </div>
      <div class="orig" hidden></div>
      ${linksHTML(c)}
    </li>`;
  }

  function linksHTML(c) {
    const ts = (c.terms || []).map(i => `<a class="lk" href="${MAP}#term-${i}" target="_blank" rel="noopener">${esc(D.tn[i])}</a>`).join('');
    const k = c.key ? `<a class="lk key" href="${MAP}#ch-${c.ch}-s${c.key.s}" target="_blank" rel="noopener">第 ${c.ch} 章重點：${esc(c.key.title)} →</a>` : '';
    if (!ts && !k) return '';
    return `<div class="links">${k ? `<span class="lt">課本重點</span>${k}` : ''}${ts ? `<span class="lt">名詞卡</span>${ts}` : ''}</div>`;
  }

  function origHTML(c) {
    return c.src.map(n => {
      const q = D.qs[n];
      return `<h4>參考題第 ${n} 題　<a class="lk" href="${MAP}#exam-${n}" target="_blank" rel="noopener">看這題的課本重點與考點 →</a></h4><p>${esc(q.q)}</p><ul>${
        Object.entries(q.o).map(([k, v]) => `<li class="${k === q.a ? 'ok' : ''}">${k}. ${esc(v)}${k === q.a ? '　← 正解' : ''}</li>`).join('')}</ul>`;
    }).join('');
  }

  function list() {
    let cs = D.cards.filter(c => (!ch || c.ch === ch) &&
      (filt === 'all' || (filt === 'todo' ? marks[c.id] !== 'done' : marks[c.id] === filt)));
    if (order) cs.sort((a, b) => order[a.id] - order[b.id]);
    return cs;
  }

  function render() {
    const cs = list();
    $('#cards').innerHTML = cs.map(cardHTML).join('');
    $('#empty').hidden = cs.length > 0;
    $('#count').textContent = `共 ${cs.length} 張卡片`;
    allShown = false; $('#toggleAll').lastChild.textContent = '全部顯示';
    meter();
  }

  function meter() {
    const n = D.cards.length, d = D.cards.filter(c => marks[c.id] === 'done').length;
    $('#barFill').style.width = (d / n * 100) + '%';
    $('#meterTxt').textContent = `已會 ${d} / ${n}`;
  }

  function chips() {
    const cnt = {};
    D.cards.forEach(c => cnt[c.ch] = (cnt[c.ch] || 0) + 1);
    $('#chips').innerHTML = `<button data-c="0" class="on">全部<small>${D.cards.length}</small></button>` +
      Object.keys(D.ch).map(k => `<button data-c="${k}" title="${esc(D.ch[k])}">Ch${k} ${esc(D.ch[k])}<small>${cnt[k] || 0}</small></button>`).join('');
  }

  function revealCard(li, show) {
    li.querySelectorAll('.blank').forEach(b => b.classList.toggle('show', show));
    li.querySelector('.tip').hidden = !show;
    const btn = li.querySelector('[data-a=reveal]');
    btn.lastChild.textContent = show ? '藏起答案' : '顯示答案';
  }

  function setMark(li, m) {
    const id = +li.dataset.id;
    marks[id] = marks[id] === m ? undefined : m;
    if (!marks[id]) delete marks[id];
    save();
    paintMark(li);
    meter();
  }

  function paintMark(li) {
    const id = +li.dataset.id;
    li.classList.remove('done', 'again');
    if (marks[id]) li.classList.add(marks[id]);
    li.querySelector('.st').innerHTML = marks[id] === 'done' ? '<img src="img/b_check.png" alt="">已會' : marks[id] === 'again' ? '<img src="img/b_x.png" alt="">再練' : '';
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('button');
    if (!t) return;
    const li = t.closest('.card');
    if (t.classList.contains('blank')) {
      if (!t.classList.contains('show')) {
        t.classList.add('show');
        if ([...li.querySelectorAll('.blank')].every(b => b.classList.contains('show'))) revealCard(li, true);
      }
      return;
    }
    if (li && t.dataset.a) {
      const a = t.dataset.a;
      if (a === 'reveal') revealCard(li, li.querySelector('.tip').hidden);
      else if (a === 'orig') {
        const o = li.querySelector('.orig');
        if (!o.innerHTML) o.innerHTML = origHTML(D.cards.find(c => c.id === +li.dataset.id));
        o.hidden = !o.hidden; t.setAttribute('aria-expanded', String(!o.hidden));
      } else setMark(li, a);
      return;
    }
    if (t.dataset.c !== undefined) {
      ch = +t.dataset.c;
      document.querySelectorAll('#chips button').forEach(b => b.classList.toggle('on', b === t));
      render();
    } else if (t.dataset.f) {
      filt = t.dataset.f;
      document.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b === t));
      render();
    } else if (t.id === 'shuffle') {
      if (order) { order = null; t.classList.remove('on'); t.lastChild.textContent = '隨機順序'; }
      else { order = {}; D.cards.forEach(c => order[c.id] = Math.random()); t.classList.add('on'); t.lastChild.textContent = '照原順序'; }
      render();
    } else if (t.id === 'toggleAll') {
      allShown = !allShown;
      document.querySelectorAll('.card').forEach(li => revealCard(li, allShown));
      t.lastChild.textContent = allShown ? '全部藏起' : '全部顯示';
    } else if (t.id === 'reset') {
      if (!Object.keys(marks).length) return;
      if (t.dataset.arm) { marks = {}; save(); render(); delete t.dataset.arm; t.textContent = '清除紀錄'; }
      else { t.dataset.arm = 1; t.textContent = '再按一次確認清除'; }
    }
  });

  // #c12 → 直接跳到第 12 張卡
  function goCard() {
    const m = location.hash.match(/^#c(\d+)$/); if (!m) return;
    const c = D.cards.find(x => x.id === +m[1]); if (!c) return;
    if (!list().some(x => x.id === c.id)) {
      ch = 0; filt = 'all';
      document.querySelectorAll('#chips button').forEach(b => b.classList.toggle('on', b.dataset.c === '0'));
      document.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b.dataset.f === 'all'));
      render();
    }
    const li = document.querySelector(`.card[data-id="${c.id}"]`);
    li.scrollIntoView({block: 'center'}); li.classList.add('hl'); setTimeout(() => li.classList.remove('hl'), 3000);
  }
  addEventListener('hashchange', goCard);

  // 跨裝置同步（BI_web/sync/sync.js）帶來新標記時，只更新標記，不重排卡片，正在看的答案也不會被收起來
  addEventListener('bi-remote', () => {
    try { marks = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
    if (!D) return;
    document.querySelectorAll('.card').forEach(paintMark);
    meter();
  });

  fetch('data.json?v=20261222a').then(r => r.json()).then(d => { D = d; chips(); render(); goCard(); });
})();
