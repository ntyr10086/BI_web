// 合併兩台裝置的學習紀錄。順序不影響結果、重複合併也不會變，所以哪台先同步都一樣。
// 狀態：{seen:[名詞id], visited:[章], quiz:{round,done,wrong,cur,hist}, cloze:{卡片id:['done'|'again'|'', 時間]}}
const union = (a = [], b = []) => [...new Set([...a, ...b])].sort((x, y) => x < y ? -1 : x > y ? 1 : 0);
// 鍵的順序固定，才能用字串比較兩份紀錄是否相同
export const canon = v => JSON.stringify(v, (k, x) =>
  x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(i => [i, x[i]])) : x);

function best(list, rank) {
  return list.reduce((a, b) => {
    const x = rank(a), y = rank(b);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i] ? a : b;
    return canon(a) >= canon(b) ? a : b;
  });
}

export function mergeQuiz(a, b) {
  const qs = [a, b].filter(q => q && q.round);
  if (!qs.length) return null;
  const round = Math.max(...qs.map(q => q.round)), same = qs.filter(q => q.round === round);
  const done = same.reduce((s, q) => union(s, q.done), []);
  const wrong = same.reduce((s, q) => union(s, q.wrong), []).filter(n => !done.includes(n));
  const byT = new Map();
  qs.flatMap(q => q.hist || []).forEach(h => byT.set(h.t, byT.has(h.t) ? best([byT.get(h.t), h], () => []) : h));
  const hist = [...byT.values()].sort((x, y) => x.t - y.t).slice(-30);
  // 考卷：還在作答的優先（最近動過的那份）；已經在別台交卷的同一份不再算作答中
  const curs = qs.map(q => q.cur).filter(Boolean);
  const handed = new Set([...hist.map(h => h.p), ...curs.filter(c => c.res).map(c => c.t)]);
  const live = curs.filter(c => c.res || !handed.has(c.t));
  const cur = live.length ? best(live, c => [c.res ? 0 : 1, c.u || c.t, c.t]) : null;
  return {round, done, wrong, cur, hist};
}

export function merge(a, b) {
  const cloze = {...a.cloze};
  for (const [id, m] of Object.entries(b.cloze || {})) cloze[id] = cloze[id] ? best([cloze[id], m], x => [x[1]]) : m;
  return {seen: union(a.seen, b.seen), visited: union(a.visited, b.visited), quiz: mergeQuiz(a.quiz, b.quiz), cloze};
}
