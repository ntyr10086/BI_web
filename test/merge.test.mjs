// 執行：node --test test/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {merge, canon} from '../sync/merge.js';

let s = 7; const rnd = n => (s = (s * 1103515245 + 12345) & 0x7fffffff) % n;
const some = (n, k) => [...new Set(Array.from({length: rnd(k)}, () => String(1 + rnd(n))))];
const state = () => ({
  seen: some(9, 6), visited: some(5, 4).map(Number),
  quiz: rnd(5) ? {round: 1 + rnd(2), done: some(9, 6), wrong: some(9, 4),
    cur: rnd(3) ? {t: rnd(4), u: rnd(6), qs: ['1', '2'], ans: {1: 'ABCD'[rnd(4)]}, res: rnd(2) ? {1: true} : null} : null,
    hist: Array.from({length: rnd(4)}, () => ({t: rnd(9), p: rnd(4), s: rnd(3), n: 2, ...(rnd(2) ? {w: {1: 'ABCD'[rnd(4)]}} : {})}))} : null,
  cloze: Object.fromEntries(some(6, 5).map(i => [i, [['done', 'again', ''][rnd(3)], rnd(4)]])),
});
const same = (a, b) => assert.equal(canon(a), canon(b));

test('順序不影響結果，重複合併不會變', () => {
  for (let i = 0; i < 20000; i++) {
    const a = state(), b = state(), m = merge(a, b);
    same(m, merge(b, a)); same(m, merge(m, a)); same(m, merge(m, b)); same(m, merge(m, m));
  }
});
test('兩台的紀錄都保留', () => {
  const m = merge({seen: ['t001'], visited: [1], cloze: {1: ['done', 1]}}, {seen: ['t002'], visited: [2], cloze: {2: ['again', 1]}});
  assert.deepEqual(m.seen, ['t001', 't002']); assert.deepEqual(m.visited, [1, 2]); assert.deepEqual(Object.keys(m.cloze), ['1', '2']);
});
test('測驗：答對優先於答錯，較新的輪次優先', () => {
  const q = (round, done, wrong) => ({quiz: {round, done, wrong, cur: null, hist: []}});
  let m = merge(q(1, ['3'], ['4']), q(1, ['4'], ['5'])).quiz;
  assert.deepEqual([m.done, m.wrong], [['3', '4'], ['5']]);
  m = merge(q(2, ['1'], []), q(1, ['8', '9'], ['7'])).quiz;
  assert.deepEqual([m.round, m.done, m.wrong], [2, ['1'], []]);
});
test('別台已交卷的考卷不會回到作答中；作答中的考卷不會被舊成績蓋掉', () => {
  const paper = (t, u, res) => ({t, u, qs: ['1'], ans: {}, res});
  const q = (cur, hist = []) => ({quiz: {round: 1, done: [], wrong: [], cur, hist}});
  assert.equal(merge(q(paper(5, 99, null)), q(paper(5, 50, {1: true}), [{t: 50, p: 5, s: 1, n: 1}])).quiz.cur.u, 50);
  assert.equal(merge(q(paper(5, 60, null)), q(paper(3, 90, {1: true}))).quiz.cur.t, 5);
});
test('填答紀錄：同一次練習保留有錯題的那份', () => {
  const q = h => ({quiz: {round: 1, done: [], wrong: [], cur: null, hist: [h]}});
  const old = {t: 5, p: 4, s: 1, n: 2}, full = {...old, w: {7: 'B'}};
  assert.deepEqual(merge(q(old), q(full)).quiz.hist, [full]); assert.deepEqual(merge(q(full), q(old)).quiz.hist, [full]);
});
test('填空標記以較晚的更改為準，包含清除', () => {
  assert.deepEqual(merge({cloze: {1: ['done', 5]}}, {cloze: {1: ['', 9]}}).cloze[1], ['', 9]);
});
