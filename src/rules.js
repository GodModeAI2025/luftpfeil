// Maße einer Turnierscheibe in Millimetern, Nullpunkt in der Mitte, y zeigt nach unten.
export const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
export const RING = { bull: 6.35, half: 15.9, treble: [99, 107], double: [162, 170] };

export function hit(x, y) {
  const r = Math.hypot(x, y);
  if (r <= RING.bull) return { points: 50, double: true, short: 'Bull', name: 'Bull' };
  if (r <= RING.half) return { points: 25, double: false, short: '25', name: 'Halbes Bull' };
  if (r > RING.double[1]) return { points: 0, double: false, short: 'Daneben', name: 'Daneben' };
  const n = ORDER[Math.floor(((Math.atan2(x, -y) * 180 / Math.PI + 369) % 360) / 18)];
  if (r >= RING.double[0]) return { points: 2 * n, double: true, short: 'D' + n, name: 'Doppel ' + n };
  if (r >= RING.treble[0] && r <= RING.treble[1]) return { points: 3 * n, double: false, short: 'T' + n, name: 'Dreifach ' + n };
  return { points: n, double: false, short: String(n), name: String(n) };
}

// Der Spielstand folgt allein aus den Würfen. Einen Pfeil zurücknehmen heißt: letzten Wurf streichen, neu rechnen.
// cleared: Die Pfeile der fertigen Aufnahme sind schon gezogen, die nächste Person steht am Strich.
export function play({ start, players, out }, throws, cleared = false) {
  const left = Array(players).fill(start), turn = [];
  let who = 0, before = start, bust = false, winner = -1;
  const next = () => { who = (who + 1) % players; before = left[who]; turn.length = 0; bust = false; };
  for (const [x, y] of throws) {
    if (winner >= 0) break;
    if (bust || turn.length === 3) next();
    const h = hit(x, y), rest = left[who] - h.points;
    turn.push(h);
    if (rest === 0 && (!out || h.double)) { left[who] = 0; winner = who; }
    else if (rest < (out ? 2 : 0)) { left[who] = before; bust = true; }
    else left[who] = rest;
  }
  if (cleared && winner < 0 && (bust || turn.length === 3)) next();
  return { left, who, turn, bust, winner, over: winner < 0 && (bust || turn.length === 3), sum: turn.reduce((s, h) => s + h.points, 0) };
}
