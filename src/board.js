import { ORDER, RING } from './rules.js';

const f = (n) => n.toFixed(2);
const at = (r, turn) => `${f(r * Math.sin(turn * Math.PI / 10))} ${f(-r * Math.cos(turn * Math.PI / 10))}`;
const wedge = (r0, r1, i, cls, field) => `<path class="${cls}" data-field="${field}" d="M${at(r0, i - 0.5)}L${at(r1, i - 0.5)}A${r1} ${r1} 0 0 1 ${at(r1, i + 0.5)}L${at(r0, i + 0.5)}A${r0} ${r0} 0 0 0 ${at(r0, i - 0.5)}Z"/>`;
const cross = (id) => `<g id="${id}" visibility="hidden">${['under', 'over'].map((c) => `<path class="${c}" d="M-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M0-16V-5M0 16V5M-16 0H-5M16 0H5"/>`).join('')}</g>`;

export const SIZE = 480;
export const boardSvg = () => `<svg viewBox="-240 -240 480 480" aria-hidden="true" focusable="false">
<circle class="rim" r="233"/><circle class="wall" r="221"/>
${ORDER.map((n, i) => {
  const dark = i % 2 === 0, ring = dark ? 'red' : 'green';
  return wedge(RING.half, RING.double[1], i, dark ? 'dark' : 'light', n) + wedge(...RING.treble, i, ring, 'T' + n) + wedge(...RING.double, i, ring, 'D' + n)
    + `<text x="${f(195 * Math.sin(i * Math.PI / 10))}" y="${f(-195 * Math.cos(i * Math.PI / 10))}">${n}</text>`;
}).join('')}
<circle class="green" data-field="25" r="${RING.half}"/><circle class="red" data-field="Bull" r="${RING.bull}"/>
<g id="darts"></g><g id="ghost"></g>${cross('cross')}${cross('mark')}<text id="tip"></text></svg>`;

// Spitze im Nullpunkt, der Schaft hängt nach links unten.
export const dartSvg = (x, y, i, fresh) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${22 + 13 * i})"><g${fresh ? ' class="fresh"' : ''}>
<path class="tip" d="M0 0V13"/><path class="barrel" d="M0 12V34"/><path class="shaft" d="M0 34V46"/><path class="flight" d="M0 40L8 50V63L0 57L-8 63V50Z"/></g></g>`;
