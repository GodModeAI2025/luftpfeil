// Aus Handpunkten werden Nehmen, Zielen und Werfen. Ohne Browser prüfbar.
export const STILL = 350;  // ms Ruhe, bis ein Ziel gilt
export const CALM = 12;    // mm Zittern, das noch als Ruhe zählt
export const KEEP = 650;   // ms, die das letzte ruhige Ziel den Wurfschwung überlebt
export const LOST = 900;   // ms, die eine Hand aus dem Bild sein darf
export const GONE = 80;    // ms ohne Hand, die nach einem offenen Bild als Wurf zählen
export const LIMIT = 205;  // mm, weiter außen lässt sich nicht zielen
const CLOSED = 0.36, OPEN = 0.62;

export class Aim {
  trail = []; target = null; x = 0; y = 0;
  move(t, x, y) {
    const { trail } = this;
    this.x = x; this.y = y;
    trail.push({ t, x, y });
    while (trail[1]?.t <= t - STILL) trail.shift();
    if (trail[0].t > t - STILL || trail.length < 4) return;
    const mx = trail.reduce((s, p) => s + p.x, 0) / trail.length, my = trail.reduce((s, p) => s + p.y, 0) / trail.length;
    if (trail.every((p) => Math.hypot(p.x - mx, p.y - my) <= CALM)) this.target = { t, x: mx, y: my };
  }
  ready(t) { return this.target && t - this.target.t <= KEEP ? this.target : null; }
}

// Lage und Griff einer Hand. Gespiegelt, beide Achsen in Bildhöhen.
// Gezielt wird mit dem Handteller: Er bleibt stehen, wenn sich die Finger öffnen.
export function measure(image, world, aspect) {
  const flat = (a, b) => Math.hypot((image[a].x - image[b].x) * aspect, image[a].y - image[b].y);
  const deep = (a, b) => Math.hypot(world[a].x - world[b].x, world[a].y - world[b].y, world[a].z - world[b].z);
  const palm = [0, 5, 17].map((i) => image[i]);
  return {
    x: (1 - palm.reduce((s, p) => s + p.x, 0) / 3) * aspect,
    y: palm.reduce((s, p) => s + p.y, 0) / 3,
    // Das Bild misst genauer, die Raumpunkte bleiben brauchbar, wenn die Hand zur Kamera zeigt.
    grip: (flat(4, 8) / flat(0, 9) + deep(4, 8) / deep(0, 9)) / 2,
  };
}

// One-Euro-Filter: ruhige Hand stark geglättet, schnelle Hand fast unverzögert.
function euro() {
  let x, dx = 0, last;
  return (v, t) => {
    if (last === undefined) { last = t; return (x = v); }
    const dt = Math.max((t - last) / 1000, 0.001), k = (cut) => 1 / (1 + 1 / (2 * Math.PI * cut * dt));
    last = t;
    dx += k(1) * ((v - x) / dt - dx);
    return (x += k(1.5 + 5 * Math.abs(dx)) * (v - x));
  };
}

export class Thrower {
  hands = []; held = null; aim = null; zone = null; aspect = 0;
  gain = 560; // mm auf der Scheibe je Bildhöhe Handweg
  grip = 1;   // größer: Finger müssen weniger eng zusammen

  frame(t, seen, aspect) {
    if (aspect !== this.aspect) { this.aspect = aspect; this.zone = { x: aspect / 2, y: 0.55 }; } // auch nach dem Drehen des Telefons
    this.match(t, seen);
    const h = this.held;
    if (!h) {
      const taker = this.hands.find((x) => x.taking);
      if (!taker) return null;
      this.held = taker; this.aim = new Aim(); this.fx = euro(); this.fy = euro();
      this.follow(taker, t);
      return { type: 'take' };
    }
    if (!this.hands.includes(h)) return this.release('lost');
    // Beim Werfen verlässt die offene Hand oft sofort das Bild.
    if (h.t < t) return h.next === 'open' && t - h.t >= GONE ? this.release('early', h.t) : null;
    if (h.back) { // Die Lücke zählt nicht gegen das gemerkte Ziel, viele kleine zusammen aber nur begrenzt.
      const { target } = this.aim, more = Math.min(h.back, LOST - (target?.lent ?? 0));
      if (target) { target.t += more; target.lent = (target.lent ?? 0) + more; }
      if (h.back > 150) this.aim.trail = [];
    }
    if (h.shape === 'open') return this.release('early', t);
    if (h.next !== 'open') this.follow(h, t);
    return null;
  }

  release(otherwise, t) {
    const target = t !== undefined && this.aim.ready(t);
    this.held = null; this.aim = null;
    return target ? { type: 'throw', x: target.x, y: target.y } : { type: otherwise };
  }

  follow(h, t) {
    const x = this.fx(h.x, t), y = this.fy(h.y, t), z = this.zone, reach = LIMIT / this.gain;
    // Wer über den Rand hinaus zielt, schiebt das Zielfeld mit. So passt es sich jeder Sitzposition an.
    z.x = Math.min(Math.max(z.x, x - reach), x + reach);
    z.y = Math.min(Math.max(z.y, y - reach), y + reach);
    this.aim.move(t, (x - z.x) * this.gain, (y - z.y) * this.gain);
  }

  match(t, seen) {
    const pairs = [], done = new Set();
    for (const h of this.hands) for (const s of seen) {
      const d = Math.hypot(h.x - s.x, h.y - s.y);
      // Eine rechte Hand wird keine linke. Nur wenn sie ohne Lücke fast am selben Ort bleibt, hat sich die Erkennung vertan.
      const other = h.side && s.side && h.side !== s.side;
      if (other ? !h.missed && d < 0.15 : d < Math.max(0.7, 0.35 + (t - h.t) / 1000)) pairs.push({ d, h, s });
    }
    for (const h of this.hands) h.taking = false;
    // Eben erst aufgetauchte Hände wählen zuletzt, sonst nimmt nach einem falsch erkannten Bild eine Scheinhand der echten den Platz weg.
    for (const { h, s } of pairs.sort((a, b) => !a.h.shape - !b.h.shape || a.d - b.d)) {
      if (done.has(h) || done.has(s)) continue;
      done.add(h).add(s);
      this.update(h, s, t);
    }
    for (const h of this.hands) if (!done.has(h)) h.missed = true;
    for (const s of seen) if (!done.has(s)) this.update(this.hands[this.hands.push({ t, count: 0, shape: null, next: null }) - 1], s, t);
    this.hands = this.hands.filter((h) => t - h.t <= LOST);
  }

  update(h, s, t) {
    const next = s.grip > OPEN * this.grip ? 'open' : s.grip < CLOSED * this.grip ? 'closed' : h.shape;
    h.back = h.missed ? t - h.t : 0;
    h.missed = false;
    h.count = next === h.next ? h.count + 1 : 1;
    h.x = s.x; h.y = s.y; h.t = t; h.next = next; h.side = s.side;
    // Erst das zweite gleiche Bild zählt, einzelne Ausreißer nicht.
    if (h.count < 2 || next === h.shape) return;
    // Nehmen kann nur eine Hand, die vorher offen zu sehen war. Eine Hand, die ein Telefon hält, greift nie.
    h.taking = next === 'closed' && h.shape === 'open';
    h.shape = next;
  }
}
