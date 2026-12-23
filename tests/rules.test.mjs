import assert from 'node:assert/strict';
import test from 'node:test';
import { ORDER, hit, play } from '../src/rules.js';

const at = (n, r) => { const a = ORDER.indexOf(n) * Math.PI / 10; return [r * Math.sin(a), -r * Math.cos(a)]; };
const S = (n) => at(n, 130), D = (n) => at(n, 166), T = (n) => at(n, 103), BULL = [0, 0], OUT = [0, 200];
const g = (start, players = 1, out = false) => ({ start, players, out });

test('jedes Feld zählt an der richtigen Stelle', () => {
  for (const n of ORDER) {
    assert.deepEqual([S(n), at(n, 50), D(n), T(n)].map((p) => hit(...p).points), [n, n, 2 * n, 3 * n]);
    assert.equal(hit(...D(n)).double, true); assert.equal(hit(...T(n)).double, false);
  }
  assert.equal(hit(0, -130).points, 20); assert.equal(hit(130, 0).points, 6); assert.equal(hit(0, 130).points, 3); assert.equal(hit(-130, 0).points, 11);
});
test('Ringgrenzen', () => {
  const points = (r) => hit(0, -r).points;
  assert.deepEqual([0, 6.35, 6.36, 15.9, 15.91, 98.9, 99, 107, 107.1, 161.9, 162, 170, 170.1].map(points), [50, 50, 25, 25, 20, 20, 60, 60, 20, 20, 40, 40, 0]);
});
test('drei Pfeile, dann die nächste Person', () => {
  let s = play(g(301, 2), [S(20), S(1), OUT]);
  assert.deepEqual([s.left, s.who, s.over, s.sum], [[280, 301], 0, true, 21]);
  s = play(g(301, 2), [S(20), S(1), OUT], true);
  assert.deepEqual([s.who, s.turn.length, s.over], [1, 0, false]);
  s = play(g(301, 2), [S(20), S(1), OUT, T(20)]);
  assert.deepEqual([s.left, s.who, s.turn.length], [[280, 241], 1, 1]);
});
test('überworfen setzt auf den Stand vor der Aufnahme und beendet sie', () => {
  const start = [T(20), S(20)]; // 101 - 80 = 21
  let s = play(g(101), [...start, S(1), S(19), S(5)]); // 20, dann 1, dann zu viel
  assert.deepEqual([s.left[0], s.bust, s.over, s.turn.length], [20, true, true, 2]);
  s = play(g(101, 2), [...start, S(1), S(19), S(5)]);
  assert.deepEqual([s.left, s.who], [[20, 77], 1]);
});
test('genau null gewinnt, danach zählt nichts mehr', () => {
  const s = play(g(101), [T(20), S(20), S(1), S(20), S(20)]);
  assert.deepEqual([s.left[0], s.winner, s.turn.length, s.over], [0, 0, 1, false]);
});
test('mit Doppel beenden', () => {
  const to20 = [T(20), S(20), S(1)];
  assert.equal(play(g(101, 1, true), [...to20, S(20)]).bust, true);
  assert.equal(play(g(101, 1, true), [...to20, S(19)]).bust, true); // Rest 1 ist nicht mehr zu schaffen
  assert.equal(play(g(101, 1, true), [...to20, S(18)]).bust, false);
  assert.equal(play(g(101, 1, true), [...to20, D(10)]).winner, 0);
  assert.equal(play(g(101, 1, true), [T(17), OUT, OUT, BULL]).winner, 0);
});
