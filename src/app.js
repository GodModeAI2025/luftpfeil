import { hit, play } from './rules.js';
import { Aim, LIMIT, LOST, Thrower, measure } from './gesture.js';
import { SIZE, boardSvg, dartSvg } from './board.js';
import { BONES, camera, detect, forget, load } from './hand.js';

const $ = (id) => document.getElementById(id);
const board = $('board'), video = $('video'), canvas = $('hand'), pen = canvas.getContext('2d');
board.innerHTML = boardSvg() + '<div id="flash" aria-hidden="true"></div>';

// Gespeichert wird im Browser. Was dort steht, kann alt oder verbogen sein.
const KEY = 'luftpfeil';
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } })();
const pick = (value, allowed, otherwise) => (allowed.includes(value) ? value : otherwise);
const within = (value, low, high, otherwise) => (value >= low && value <= high ? Number(value) : otherwise);
const rules = (g) => ({ start: pick(g?.start, [101, 301, 501], 301), players: pick(g?.players, [1, 2, 3, 4], 1), out: g?.out === true });
let game = rules(saved.game), next = rules(saved.next ?? saved.game), cleared = false, timer = 0;
const list = (v) => (Array.isArray(v) && v.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) ? v : []);
let throws = list(saved.throws), previous = list(saved.previous?.throws).length ? { game: rules(saved.previous.game), throws: list(saved.previous.throws) } : null;
let wall = pick(saved.wall, ['kneipe', 'holz', 'neon', 'eigen'], 'kneipe');
let easy = saved.easy !== false, mirror = saved.mirror === true, spread = pick(saved.spread, [0, 5, 12, 22], 5), gain = within(saved.gain, 320, 1000, 560), grip = within(saved.grip, 0.7, 1.4, 1);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ game, next, throws, previous, easy, mirror, spread, gain, grip, wall })); } catch { /* Ohne Speicher spielt es sich genauso. */ } };

const text = (tag, content, cls) => { const e = document.createElement(tag); e.textContent = content; if (cls) e.className = cls; return e; };
const say = (message) => { if ($('status').textContent !== message) $('status').textContent = message; };
const name = (i) => `Spieler ${i + 1}`;
const KEYS = 'Pfeiltasten zielen, Leertaste wirft.';
const PINCH = 'Daumen und Zeigefinger zusammen: So nimmst du einen Pfeil.', SHOW = 'Zeig der Kamera deine offene Hand.', GONE = 'Hand aus dem Bild. Der Pfeil ist wieder da.';

function render(fresh = false) {
  const s = play(game, throws, cleared);
  const shown = s.turn.length ? throws.slice(-s.turn.length) : [];
  $('darts').innerHTML = shown.map(([x, y], i) => dartSvg(x, y, i, fresh && i === shown.length - 1)).join('');
  const turn = text('ol', '', 'turn');
  for (let i = 0; i < 3; i++) turn.append(s.turn[i] ? text('li', s.turn[i].short) : text('li', `Pfeil ${i + 1}`, 'open'));
  const parts = [text('p', name(s.who)), text('p', s.left[s.who], 'now'), turn];
  if (game.players > 1) {
    const others = text('ol', '', 'others');
    for (let i = 1; i < game.players; i++) {
      const who = (s.who + i) % game.players, row = text('li', name(who));
      row.append(text('b', s.left[who])); others.append(row);
    }
    parts.push(others);
  }
  $('score').replaceChildren(...parts);
  $('undo').disabled = !throws.length && !previous;
  clearTimeout(timer);
  if (s.over) timer = setTimeout(clear, 2400);
  save();
  return s;
}

// Pfeile ziehen, die nächste Aufnahme beginnt.
function clear() {
  if (!play(game, throws, cleared).over) return;
  cleared = true;
  const s = render();
  if (!holding()) say(game.players > 1 ? `${name(s.who)} ist dran.` : mode === 'keys' ? KEYS : idle());
}

function flash(big, small) {
  const box = $('flash');
  box.replaceChildren(text('span', big), ...(small ? [text('small', small)] : []));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  box.animate(calm ? [{ opacity: 1 }, { opacity: 1 }] : [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none', offset: 0.1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], small ? 2200 : 1300);
}

const over = () => play(game, throws, cleared).winner >= 0;

// Im Easy Mode landet der Pfeil genau da, wo er vorher zu sehen war.
const scatter = () => (easy ? 0 : spread);

const cent = (v) => Math.round(v * 100) / 100; // Vorschau und Wurf müssen gleich runden, sonst trennt sie eine Feldgrenze.

function land(x, y) {
  const far = scatter() * Math.sqrt(-2 * Math.log(1 - Math.random())), turn = Math.random() * 2 * Math.PI;
  if (play(game, throws, cleared).over) cleared = true;
  throws.push([x + far * Math.cos(turn), y + far * Math.sin(turn)].map(cent));
  cleared = false;
  const s = render(true), h = s.turn.at(-1), rest = `Rest ${s.left[s.who]}.`, dart = `${game.players > 1 ? name(s.who) + ', ' : ''}Pfeil ${s.turn.length}: ${h.name}.`;
  const big = h.short === 'Bull' ? 'Bull!' : h.points ? String(h.points) : 'Daneben';
  if (s.winner >= 0) { flash(big, `${name(s.who)} gewinnt`); say(`${dart} ${name(s.who)} gewinnt mit ${count(s.who)} Pfeilen.`); }
  else if (s.bust) { flash(big, 'Überworfen'); say(`${dart} Überworfen, zurück auf ${s.left[s.who]}.`); }
  else if (s.over) { flash(big, `Aufnahme ${s.sum}`); say(`${dart} Aufnahme ${s.sum}. ${rest}`); }
  else { flash(big); say(`${dart} ${rest}`); }
}

// Pfeile einer Person im ganzen Spiel, Aufnahme für Aufnahme gezählt.
function count(who) {
  let n = 0;
  for (let i = 1; i <= throws.length; i++) if (play(game, throws.slice(0, i)).who === who) n++;
  return n;
}

// Maus, Finger und Tastatur. Eine Maus zittert nicht, deshalb schwankt das Fadenkreuz je nach Streuung.
let mode = null, spot = { x: 0, y: 0 }, press = null;
const sway = (t) => ({ x: scatter() * (Math.sin(t / 430) + 0.5 * Math.sin(t / 190 + 1)), y: scatter() * (Math.cos(t / 510) + 0.5 * Math.sin(t / 230)) });
const reach = (v) => Math.min(Math.max(v, -LIMIT), LIMIT);
// Bleibt das Kamerabild stehen, sperrt die Hand Maus und Tasten nicht länger als eine verlorene Hand.
const holding = () => Boolean(press || (thrower?.held && performance.now() - thrower.held.t <= LOST));

function toSpot(e) {
  const r = board.getBoundingClientRect(), mm = SIZE / r.width;
  // Ein Finger verdeckt, worauf er zeigt. Deshalb liegt das Ziel ein Stück darüber.
  spot = { x: reach((e.clientX - r.left - r.width / 2) * mm), y: reach((e.clientY - r.top - r.height / 2) * mm - (e.pointerType === 'touch' ? 45 : 0)) };
}
function take(message) {
  for (const a of $('flash').getAnimations()) a.cancel();
  if (play(game, throws, cleared).over) clear();
  say(message);
}
board.addEventListener('pointerdown', (e) => {
  if (e.button || holding() || over()) return;
  board.setPointerCapture(e.pointerId);
  toSpot(e); gold = null; press = { id: e.pointerId, aim: new Aim() }; mode = 'pointer';
  take('Halte kurz still.'); loop();
});
board.addEventListener('pointermove', (e) => { if (press?.id === e.pointerId) toSpot(e); });
board.addEventListener('pointerup', (e) => {
  if (press?.id !== e.pointerId) return;
  const aimed = gold; // Es zählt, was zuletzt zu sehen war, nicht die Stelle des Loslassens.
  press = null; mode = null;
  if (over()) return say(idle()); // Inzwischen kann ein gewonnenes Spiel zurückgeholt worden sein.
  if (aimed) land(aimed.x, aimed.y); else say('Zu schnell. Drücken, kurz stillhalten, dann loslassen.');
});
// Kommt auch nach einem Abbruch durch das System und wenn das Loslassen ausbleibt.
board.addEventListener('lostpointercapture', (e) => { if (press?.id === e.pointerId) { press = null; mode = null; say(idle()); } });
board.addEventListener('contextmenu', (e) => e.preventDefault());
board.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], shoot = e.key === ' ' || e.key === 'Enter';
  if ((!step && !shoot) || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (over() || holding()) return;
  if (step) { const by = e.shiftKey ? 20 : 4; spot = { x: reach(spot.x + step[0] * by), y: reach(spot.y + step[1] * by) }; }
  if (shoot && mode === 'keys' && !e.repeat) { const s = sway(performance.now()); land(spot.x + s.x, spot.y + s.y); return; }
  if (mode !== 'keys') { mode = 'keys'; take(KEYS); loop(); }
  if (easy && (step || !e.repeat)) say(`${hit(cent(spot.x), cent(spot.y)).name}. Leertaste wirft.`);
});
board.addEventListener('blur', () => { if (mode === 'keys') mode = null; });

// Kamera
let thrower = null, stream = null, tracker = null, attempt = 0, wanted = false, image = true, counted = false, worked = false, shapes = [];
const idle = () => (over() ? 'Das Spiel ist aus. „Neues Spiel“ beginnt von vorn.' : stream ? (thrower?.hands.length ? PINCH : SHOW) : 'Schalte die Kamera an oder drücke auf die Scheibe, halte still und lass los.');
const WHY = {
  NotAllowedError: 'Die Kamera ist für diese Seite nicht freigegeben. Erlaube sie im Browser oder wirf mit Maus, Finger oder Tastatur.',
  NotFoundError: 'Keine Kamera gefunden. Mit Maus, Finger oder Tastatur geht es auch.',
  NotReadableError: 'Die Kamera lässt sich nicht öffnen. Vielleicht nutzt sie gerade ein anderes Programm.',
  NotSupportedError: 'Dieser Browser gibt die Kamera hier nicht frei. Öffne das Spiel über https oder http://localhost, oder wirf mit Maus, Finger oder Tastatur.',
};

const AWAY = 'Die Kamera ging aus, weil du den Tab gewechselt hast.';
const DEAD = 'Die Handerkennung ließ sich nicht starten. Mit Maus, Finger oder Tastatur geht es auch.', FELL = 'Die Handerkennung ist ausgefallen. Schalte die Kamera noch einmal an.';

// Nur neue Kamerabilder zählen. Die Laufzeit des Videos geht auch weiter, wenn dasselbe Bild stehen bleibt.
// shortcut: Solange sich keins meldet (Firefox bis 131 kann es nicht), wird jedes mehrfach ausgewertet, bei Bedarf dort Bilder vergleichen
video.requestVideoFrameCallback?.(function fresh() { image = counted = true; video.requestVideoFrameCallback(fresh); });

async function on() {
  const mine = ++attempt;
  wanted = true;
  let got = null;
  $('camera').textContent = 'Abbrechen';
  say('Gib die Kamera im Browser frei.');
  try {
    got = await camera();
    if (mine !== attempt) return;
    if (document.hidden) return off(AWAY); // Die Freigabe kam erst, als der Tab schon verdeckt war.
    stream = got;
    say('Die Handerkennung wird entpackt.');
    video.srcObject = got;
    got.getVideoTracks()[0].addEventListener('ended', () => { if (stream === got) off('Die Kamera wurde getrennt.'); });
    const [found] = await Promise.all([load(() => { if (wanted) off(FELL); }), video.play()]);
    if (mine !== attempt) return;
    tracker = found; worked = counted = false; image = true; thrower = new Thrower(); Object.assign(thrower, { gain, grip });
    $('view').hidden = $('self').hidden = false; $('camera').textContent = 'Kamera aus'; $('camera').classList.remove('main');
    say(idle()); loop();
  } catch (e) {
    if (mine === attempt) off(WHY[e?.name] ?? DEAD);
  } finally {
    if (stream !== got) got?.getTracks().forEach((t) => t.stop());
  }
}
function off(message) {
  attempt++; wanted = false;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null; tracker = null; thrower = null; shapes = []; video.srcObject = null;
  $('view').hidden = $('self').hidden = true; $('camera').textContent = 'Kamera an'; $('camera').classList.add('main');
  say(message ?? idle());
}
$('camera').addEventListener('click', () => (wanted ? off() : on()));
document.addEventListener('visibilitychange', () => { if (document.hidden && stream) off(AWAY); });

function look(now) {
  if (video.readyState < 2 || !image) return;
  image = !counted;
  const aspect = video.videoWidth / video.videoHeight;
  let result;
  try { result = detect(tracker, video); } catch { forget(); return off(worked ? FELL : DEAD); }
  worked = true;
  shapes = result.landmarks;
  const event = thrower.frame(now, shapes.map((h, i) => ({ ...measure(h, result.worldLandmarks[i], aspect), side: result.handedness[i][0].categoryName })), aspect);
  if (mirror) sketch(aspect);
  if (over() || press) return; // Solange Maus oder Finger zielen, hat die Hand Pause.
  if (event?.type === 'take') { if (mode === 'keys') mode = null; take('Ziele und halte kurz still.'); }
  else if (event?.type === 'throw') land(event.x, event.y);
  else if (event?.type === 'early') say('Losgelassen, bevor das Ziel stand. Der Pfeil ist wieder da.');
  else if (event?.type === 'lost') say(GONE);
  else if (thrower.held) say(thrower.aim.ready(thrower.held.t) ? 'Ziel steht. Wirf und öffne die Finger.' : 'Ziele und halte kurz still.');
  else if ([PINCH, SHOW, ...(thrower.hands.length ? [GONE] : [])].includes($('status').textContent)) say(idle());
}

// Handskelett und Zielfeld über dem Kamerabild. Das Bild ist per CSS gespiegelt, die Zeichnung ebenso.
function sketch(aspect) {
  const h = canvas.height = 360, w = canvas.width = Math.round(h * aspect), { zone, held } = thrower;
  pen.lineWidth = 1.5; pen.strokeStyle = '#ffffff90'; pen.setLineDash([5, 5]);
  pen.beginPath(); pen.arc(w - zone.x * h, zone.y * h, 170 / gain * h, 0, 7); pen.stroke(); pen.setLineDash([]);
  pen.lineWidth = 3; pen.lineCap = 'round';
  for (const hand of shapes) {
    const mine = held && Math.abs((1 - (hand[0].x + hand[5].x + hand[17].x) / 3) * aspect - held.x) < 0.001;
    pen.strokeStyle = pen.fillStyle = mine ? '#ffc247' : '#fff';
    pen.beginPath();
    for (const { start, end } of BONES) { pen.moveTo(hand[start].x * w, hand[start].y * h); pen.lineTo(hand[end].x * w, hand[end].y * h); }
    pen.stroke();
    for (const p of hand) { pen.beginPath(); pen.arc(p.x * w, p.y * h, 4, 0, 7); pen.fill(); }
  }
}

// Easy Mode: Feld, Pfeil und Punkte an der Stelle, auf die der Wurf gerade ginge.
let lit = null;
function preview(p, sure) {
  const h = p && hit(cent(p.x), cent(p.y)), field = h ? board.querySelector(`[data-field="${h.short}"]`) : null;
  if (field !== lit) { lit?.classList.remove('lit'); field?.classList.add('lit'); lit = field; }
  $('ghost').innerHTML = p ? dartSvg(p.x, p.y, play(game, throws, true).turn.length) : '';
  $('ghost').classList.toggle('sure', Boolean(sure));
  $('tip').textContent = !h ? '' : h.points && h.short !== String(h.points) ? `${h.short} = ${h.points}` : h.short;
  if (p) { $('tip').setAttribute('x', p.x.toFixed(1)); $('tip').setAttribute('y', (p.y - 30).toFixed(1)); }
}

const place = (id, p) => { $(id).setAttribute('visibility', p ? 'visible' : 'hidden'); if (p) $(id).setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`); };

let running = 0, gold = null;
function loop() { running ||= requestAnimationFrame(draw); }
function draw() {
  running = 0;
  const now = performance.now();
  if (tracker && stream) look(now);
  let live = null; gold = null;
  if (mode && !over()) {
    press?.aim.move(now, spot.x, spot.y);
    const s = sway(now); live = { x: spot.x + s.x, y: spot.y + s.y };
    if (press?.aim.ready(now)) { gold = live; live = null; say('Ruhig. Lass los, um zu werfen.'); }
    else if (press) say('Halte kurz still.');
  } else if (thrower?.held && !over()) {
    live = thrower.aim; gold = live.ready(thrower.held.t); // Ist die Hand kurz weg, bleibt ihr Ziel stehen.
    if (gold && Math.hypot(gold.x - live.x, gold.y - live.y) < 12) live = null;
  }
  place('cross', live); place('mark', gold);
  preview(easy ? gold ?? live : null, gold);
  if (mode || stream) loop();
}

// Wand hinter der Scheibe. Das eigene Bild liegt verkleinert unter einem eigenen Schlüssel, damit nicht jeder Wurf es neu schreibt.
const PICTURE = KEY + '-wand', root = document.documentElement;
const hang = (data) => { root.style.setProperty('--eigen', `url("${data}")`); $('mine').hidden = false; };
function paint(choice) {
  wall = choice; root.dataset.wall = wall;
  document.querySelector(`[name=wall][value=${wall}]`).checked = true;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--wall').trim();
}
$('walls').addEventListener('change', (e) => { paint(e.target.value); save(); });
$('own').addEventListener('click', () => $('file').click());
let picked = 0;
$('file').addEventListener('change', async () => {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file) return;
  const mine = ++picked;
  let data;
  try {
    const picture = await createImageBitmap(file);
    if (mine !== picked) return; // Inzwischen ist ein anderes Bild gewählt.
    const scale = Math.min(1, 1920 / Math.max(picture.width, picture.height));
    const sheet = Object.assign(document.createElement('canvas'), { width: Math.ceil(picture.width * scale), height: Math.ceil(picture.height * scale) }), brush = sheet.getContext('2d');
    brush.fillStyle = '#22262e'; brush.fillRect(0, 0, sheet.width, sheet.height);
    brush.drawImage(picture, 0, 0, sheet.width, sheet.height);
    // Längere Bilder nehmen Chromium und Firefox in einer CSS-Variable nicht an.
    for (let q = 0.82; (data = sheet.toDataURL('image/jpeg', q)).length > 2e6; q -= 0.1);
  } catch { return mine === picked && say('Dieses Bild kann der Browser nicht öffnen. JPEG, PNG und WebP gehen.'); }
  hang(data); paint('eigen'); save();
  try { localStorage.removeItem(PICTURE); localStorage.setItem(PICTURE, data); say('Dein Bild hängt.'); } catch { say('Dein Bild hängt, lässt sich hier aber nicht merken. Nach dem Neuladen ist es weg.'); }
});
{
  let mine = null;
  try { mine = localStorage.getItem(PICTURE); } catch { /* Ohne Speicher gibt es kein gemerktes Bild. */ }
  if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(mine)) hang(mine); else mine = null;
  paint(wall === 'eigen' && !mine ? 'kneipe' : wall);
}

// Knöpfe und Einstellungen
$('undo').addEventListener('click', () => {
  const what = throws.length ? `Wurf ${throws.length} zurückgenommen` : 'Altes Spiel zurückgeholt';
  if (throws.length) throws.pop(); else { ({ game, throws } = previous); previous = null; }
  cleared = false;
  const s = render();
  say(`${what}. ${name(s.who)}, Rest ${s.left[s.who]}.`);
});
$('fresh').addEventListener('click', () => {
  if (throws.length) previous = { game, throws };
  game = { ...next }; throws = []; cleared = false; render();
  say(previous ? 'Neues Spiel. „Pfeil zurück“ holt das alte wieder.' : 'Neues Spiel.');
});
for (const id of ['start', 'players']) { $(id).value = next[id]; $(id).addEventListener('change', () => { next[id] = Number($(id).value); save(); }); }
$('out').checked = next.out; $('out').addEventListener('change', () => { next.out = $('out').checked; save(); });
const swap = () => { easy = $('easy').checked; $('spread').disabled = easy; };
$('easy').checked = easy; swap(); $('easy').addEventListener('change', () => { swap(); save(); });
const reveal = () => { mirror = $('mirror').checked; $('view').classList.toggle('away', !mirror); };
$('mirror').checked = mirror; reveal(); $('mirror').addEventListener('change', () => { reveal(); save(); });
$('spread').value = spread; $('spread').addEventListener('change', () => { spread = Number($('spread').value); save(); });
$('gain').value = gain; $('gain').addEventListener('input', () => { gain = Number($('gain').value); if (thrower) thrower.gain = gain; save(); });
$('grip').value = grip; $('grip').addEventListener('input', () => { grip = Number($('grip').value); if (thrower) thrower.grip = grip; save(); });

render(); say(idle());
