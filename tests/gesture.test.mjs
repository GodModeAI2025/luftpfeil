import assert from 'node:assert/strict';
import test from 'node:test';
import { Thrower, measure } from '../src/gesture.js';

// Spielt Bildfolgen ab: [Dauer in ms, Funktion(Anteil 0..1) -> Hände].
function run(steps, { fps = 30, thrower = new Thrower() } = {}) {
  let t = 1000; const events = [];
  for (const [ms, hands] of steps) for (const end = t + ms, from = t; t < end; t += 1000 / fps) {
    const e = thrower.frame(t, hands((t - from) / ms), 4 / 3);
    if (e) events.push(e);
  }
  return { events, types: events.map((e) => e.type).join(' '), thrower };
}
const hand = (x, y, grip) => ({ x, y, grip }), cx = 2 / 3, cy = 0.55, OPEN = 1, SHUT = 0.2;
const still = (ms, grip, x = cx, y = cy) => [ms, () => [hand(x, y, grip)]], none = (ms) => [ms, () => []];
const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} statt ${b}`);

test('nehmen, zielen, werfen trifft das ruhige Ziel', () => {
  for (const fps of [12, 30, 60]) {
    const { events, types } = run([still(300, OPEN), still(900, SHUT, cx + 0.1, cy - 0.2), still(200, OPEN, cx + 0.1, cy - 0.2)], { fps });
    assert.equal(types, 'take throw', `${fps} Bilder`);
    near(events[1].x, 56, 4); near(events[1].y, -112, 4);
  }
});
test('der Schwung verschiebt das Ziel nicht', () => {
  const { events, types } = run([still(300, OPEN), still(900, SHUT), [300, (p) => [hand(cx + p * 0.1, cy + p * 0.4, SHUT)]], still(150, OPEN, cx + 0.1, cy + 0.4)]);
  assert.equal(types, 'take throw'); near(events[1].x, 0, 8); near(events[1].y, 0, 12);
});
test('ohne ruhiges Ziel fliegt kein Pfeil', () => {
  assert.equal(run([still(300, OPEN), still(150, SHUT), still(300, OPEN)]).types, 'take early');
  assert.equal(run([still(300, OPEN), [1500, (p) => [hand(cx - 0.3 + p * 0.6, cy, SHUT)]], still(300, OPEN, cx + 0.3)]).types, 'take early');
  assert.equal(run([still(300, OPEN), still(900, SHUT), [900, (p) => [hand(cx + p * 0.35, cy, SHUT)]], still(300, OPEN, cx + 0.35)]).types, 'take early', 'altes Ziel verfällt');
});
test('zittern stört nicht', () => {
  let i = 0; const shake = () => 0.006 * Math.sin(i++ * 2.3);
  const { events, types } = run([still(300, OPEN), [900, () => [hand(cx + shake(), cy + shake(), SHUT)]], still(200, OPEN)]);
  assert.equal(types, 'take throw'); near(events[1].x, 0, 4);
});
test('eine Hand, die von Anfang an zu ist, nimmt keinen Pfeil', () => {
  assert.equal(run([still(900, SHUT), still(100, SHUT)]).types, '');
  assert.equal(run([still(900, SHUT), still(200, OPEN), still(200, SHUT)]).types, 'take');
});
test('einzelne Fehlmessungen lösen nichts aus', () => {
  assert.equal(run([still(300, OPEN), [33, () => [hand(cx, cy, SHUT)]], still(300, OPEN)]).types, '');
  assert.equal(run([still(300, OPEN), still(600, SHUT), [33, () => [hand(cx, cy, OPEN)]], still(300, SHUT)]).types, 'take');
});
test('Hand beim Werfen aus dem Bild', () => {
  const open = [34, () => [hand(cx, cy + 0.2, OPEN)]];
  assert.equal(run([still(300, OPEN), still(900, SHUT), [33, () => [hand(cx, cy + 0.2, OPEN)]], none(100)]).types, 'take throw', 'ein offenes Bild, dann weg');
  assert.equal(run([still(300, OPEN), still(900, SHUT), none(400), open, open, open]).types, 'take throw', 'offen wieder da');
  assert.equal(run([still(300, OPEN), still(900, SHUT), none(1200)]).types, 'take lost');
  assert.equal(run([still(300, OPEN), still(900, SHUT), none(300), still(900, SHUT), still(200, OPEN)]).types, 'take throw', 'zu wieder da: hält weiter');
});
test('die andere Hand mit dem Telefon bleibt außen vor', () => {
  const phone = hand(cx + 0.45, 0.7, 0.3), both = (ms, x, y, grip) => [ms, () => [phone, hand(x, y, grip)]];
  const { events, types } = run([both(300, cx, cy, OPEN), both(900, cx, cy, SHUT), [300, () => [phone]], both(200, cx, cy + 0.1, OPEN)]);
  assert.equal(types, 'take throw'); near(events[1].x, 0, 4);
});
test('wer außerhalb sitzt, schiebt das Zielfeld mit', () => {
  const { events, types, thrower } = run([still(300, OPEN, 0.1, 0.9), still(900, SHUT, 0.1, 0.9), still(200, OPEN, 0.1, 0.9)]);
  assert.equal(types, 'take throw'); near(events[1].x, -205, 1); near(events[1].y, 196, 10);
  const more = run([[0, () => []], still(300, OPEN, 0.1 + 205 / 560, 0.9)], { thrower });
  near(more.thrower.zone.x, 0.1 + 205 / 560, 0.01);
});
test('schneller Wurf: Die Hand springt weit, während sie verwischt ist', () => {
  const { events, types } = run([still(300, OPEN, cx, 0.38), still(900, SHUT, cx, 0.38), none(66), still(200, OPEN, cx, 0.88)]);
  assert.equal(types, 'take throw'); near(events[1].y, -95, 6);
});
test('eine fremde offene Hand wirft den Pfeil nicht', () => {
  const side = (s, x, grip) => ({ ...hand(x, cy, grip), side: s }), mine = [[300, () => [side('Right', cx, OPEN)]], [900, () => [side('Right', cx, SHUT)]]];
  assert.equal(run([...mine, none(300), [200, () => [side('Left', cx + 0.4, OPEN)]], [300, () => [side('Right', cx, SHUT)]]]).types, 'take', 'taucht daneben auf');
  assert.equal(run([...mine, [900, (p) => [...(p > 0.3 && p < 0.7 ? [] : [side('Right', cx, SHUT)]), side('Left', cx + 0.6 - 1.2 * p, OPEN)]]]).types, 'take', 'zieht davor vorbei');
  assert.equal(run([...mine, [200, () => [side('Left', cx, SHUT)]], [200, () => [side('Left', cx, OPEN)]]]).types, 'take throw', 'Seite falsch erkannt, Hand ohne Lücke da');
});
test('ein Bild mit falsch erkannter Seite im Schwung kostet den Wurf nicht', () => {
  for (const fps of [12, 24, 30, 60]) {
    const one = (y, grip, side) => [1000 / fps - 0.1, () => [{ ...hand(cx, y, grip), side }]], calm = (ms, grip) => [ms, () => [{ ...hand(cx, 0.4, grip), side: 'Left' }]];
    const { events, types } = run([calm(400, OPEN), calm(900, SHUT), one(0.45, SHUT, 'Left'), one(0.65, SHUT, 'Right'), one(0.75, OPEN, 'Left'), one(0.8, OPEN, 'Left'), one(0.8, OPEN, 'Left')], { fps });
    assert.equal(types, 'take throw', `${fps} Bilder`); near(events[1].y, -84, 10);
  }
});
test('ein Ausreißer zählt nicht weiter, wenn der Griff danach unklar ist', () => {
  assert.equal(run([still(300, OPEN), still(900, SHUT), [33, () => [hand(cx, cy, OPEN)]], still(300, 0.5)]).types, 'take');
});
test('flackernde Erkennung', () => {
  const blink = (ms, x = () => cx) => { let i = 0; return [ms, (p) => (i++ % 2 ? [] : [hand(x(p), cy, SHUT)])]; };
  assert.equal(run([still(300, OPEN), blink(1200), still(200, OPEN)]).types, 'take throw', 'jedes zweite Bild fehlt, Ziel steht trotzdem');
  assert.equal(run([still(300, OPEN), still(900, SHUT), blink(3000, (p) => cx + 0.3 * Math.sin(12 * p)), still(200, OPEN, cx + 0.3 * Math.sin(12))]).types, 'take early', 'altes Ziel verfällt auch dann');
  assert.equal(run([still(300, OPEN), still(900, SHUT), [33, () => [hand(cx, cy, OPEN)]], none(33), still(300, SHUT)]).types, 'take', 'Ausreißer und Lücke sind kein Wurf');
});
test('gedrehtes Telefon: Das Zielfeld liegt wieder in der Mitte', () => {
  const { thrower } = run([still(300, OPEN)]); thrower.frame(9000, [], 3 / 4);
  assert.deepEqual(thrower.zone, { x: 3 / 8, y: 0.55 });
});
test('mehrere Würfe hintereinander', () => {
  const one = [still(250, OPEN), still(800, SHUT)];
  assert.equal(run([...one, ...one, ...one, still(200, OPEN)]).types, 'take throw take throw take throw');
});
test('Messung: gespiegelt, in Bildhöhen, Griff aus Bild und Raum', () => {
  const image = Array.from({ length: 21 }, () => ({ x: 0.25, y: 0.5 })), world = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  image[9] = { x: 0.25, y: 0.3 }; world[9] = { x: 0, y: -0.1, z: 0 };
  image[8] = { x: 0.35, y: 0.5 }; world[8] = { x: 0, y: 0, z: 0.05 };
  const m = measure(image, world, 2);
  near(m.x, 1.5, 1e-9); near(m.y, 0.5, 1e-9); near(m.grip, (1 + 0.5) / 2, 1e-9);
});
