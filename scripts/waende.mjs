// Malt die drei Wände nach wand/*.webp. Nur nötig, wenn sich eine Wand ändern soll.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const shared = `#version 300 es
precision highp float; out vec4 color; uniform vec2 size;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
float height(vec2 p);
vec3 normal(vec2 p, float strength) { float e = .0012; return normalize(vec3(height(p - vec2(e, 0)) - height(p + vec2(e, 0)), height(p - vec2(0, e)) - height(p + vec2(0, e)), 2. * e / strength)); }
vec3 paint(vec2 p);
void main() { vec2 p = gl_FragCoord.xy / size.x; p.y = size.y / size.x - p.y; vec3 c = paint(p); color = vec4(pow(clamp(c + (hash(gl_FragCoord.xy) - .5) * .012, 0., 1.), vec3(1. / 2.2)), 1); }
`;
const walls = {
  // Backstein im Läuferverband, jeder Stein mit eigenem Ton
  kneipe: `const vec2 B = vec2(.185, .062);
vec4 brick(vec2 p) { p += (vec2(fbm(p * 26.), fbm(p * 26. + 9.)) - .5) * .006; float row = floor(p.y / B.y); vec2 q = vec2(p.x / B.x + .5 * mod(row, 2.) + (hash(vec2(row, 3.)) - .5) * .12, p.y / B.y); vec2 id = floor(q); vec2 f = (fract(q) - .5) * B; vec2 d = abs(f) - B * .5 + .0068; return vec4(length(max(d, 0.)) + min(max(d.x, d.y), 0.), id, 0); }
float height(vec2 p) { vec4 b = brick(p); float stone = 1. - smoothstep(-.004, .004, b.x); return stone * (.0085 + .004 * hash(b.yz) + .007 * (fbm(p * 60. + b.yz * 7.) - .5)) + (1. - stone) * .004 * fbm(p * 110.); }
vec3 paint(vec2 p) { vec4 b = brick(p); float stone = 1. - smoothstep(-.002, .003, b.x), r = hash(b.yz + 2.), g = hash(b.yz + 11.);
  vec3 clay = mix(vec3(.23, .058, .033), vec3(.42, .125, .06), r); clay = mix(clay, vec3(.10, .035, .03), step(.84, g) * .75); clay = mix(clay, vec3(.46, .2, .11), step(g, .12) * .7);
  clay *= .62 + .8 * fbm(p * 34. + b.yz * 5.); clay = mix(clay, vec3(.5, .4, .32), .28 * smoothstep(.56, .8, fbm(p * 14. + 4.)));
  vec3 c = mix(vec3(.2, .165, .135) * (.6 + .7 * fbm(p * 90.)), clay, stone); vec3 n = normal(p, 1.), l = normalize(vec3(-.35, -.75, .62));
  float shade = smoothstep(-.006, .006, -brick(p - vec2(-.0022, -.0045)).x) * (1. - stone); return c * (.22 + 1.25 * max(dot(n, l), 0.)) * (1. - .45 * shade) * vec3(.62, .55, .49); }`,
  // Senkrechte Dielen mit Maserung und Ästen
  holz: `const float W = .118;
vec3 plank(vec2 p) { float id = floor(p.x / W); return vec3((fract(p.x / W) - .5) * W, id, hash(vec2(id, 5.))); }
float grain(vec2 p, out float knot) { vec3 k = plank(p); vec2 q = vec2(k.x, p.y + k.z * 7.); knot = 0.; float bend = 0.;
  for (int i = -1; i < 2; i++) { float cell = floor(q.y / .33) + float(i); float h = hash(vec2(cell, k.y + 20.)); if (h > .42) continue; vec2 c = vec2((hash(vec2(cell, k.y)) - .5) * W * .55, (cell + .5 + .5 * (h - .2)) * .33); vec2 d = (q - c) * vec2(1., .55); float r = length(d); knot = max(knot, 1. - smoothstep(.004, .0105, r)); bend += .03 * exp(-r * r / .00055) * sign(d.x + .0001) * smoothstep(0., .01, abs(d.x)); }
  float x = q.x - bend + (fbm(vec2(q.x * 9., q.y * 2.2) + k.z * 30.) - .5) * .05; float rings = .5 + .5 * sin(x * 520. + 9. * fbm(vec2(x * 30., q.y * 1.3) + k.z * 9.)); return mix(rings, fbm(vec2(x * 420., q.y * 9.)), .5); }
float height(vec2 p) { float knot, g = grain(p, knot); vec3 k = plank(p); return .0022 * g - .0015 * knot + .012 * smoothstep(0., .0045, W * .5 - abs(k.x)); }
vec3 paint(vec2 p) { float knot, g = grain(p, knot); vec3 k = plank(p); vec3 c = mix(vec3(.052, .021, .009), vec3(.27, .125, .05), g * .75 + .25 * fbm(vec2(k.x * 40., p.y * 3.) + k.z * 50.)); c *= .62 + .75 * k.z; c = mix(c, c * vec3(1.18, .93, .78), hash(vec2(k.y, 8.)));
  c = mix(c, vec3(.03, .012, .006), knot * .85); c *= smoothstep(0., .0028, W * .5 - abs(k.x)) * .93 + .07; vec3 n = normal(p, 1.), l = normalize(vec3(-.55, -.5, .7)); float s = pow(max(dot(n, normalize(l + vec3(0, 0, 1))), 0.), 46.);
  return c * (.2 + .85 * max(dot(n, l), 0.)) + vec3(1., .85, .65) * s * .014; }`,
  // Sichtbeton im Licht von drei Leuchtröhren
  neon: `const vec2 S = vec2(.34, .23);
float height(vec2 p) { vec2 f = abs(fract(p / S) - .5) * S; float joint = min(S.x * .5 - f.x, S.y * .5 - f.y); vec2 h = abs(f - vec2(S.x * .5 - .045, S.y * .5 - .042)); float hole = smoothstep(.0075, .0095, length(h)); float pores = smoothstep(.0035, .0015, length((fract(p * 45.) - .5) / 45. + (hash(floor(p * 45.)) - .5) * .009)) * step(.86, hash(floor(p * 45.) + 3.));
  return .012 * smoothstep(0., .0028, joint) + .008 * hole + .006 * fbm(p * 22.) + .0022 * fbm(p * 160.) - .004 * pores; }
float tube(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
vec3 lit(vec2 p, vec3 n, float dist, vec2 a, vec2 b, vec3 c, out vec3 glow) { vec2 d = b - a, at = a + d * clamp(dot(p - a, d) / dot(d, d), 0., 1.); vec3 l = normalize(vec3(at - p, .035)); glow = c * (.9 * exp(-dist * 60.) + .12 * exp(-dist * 13.)) + mix(c, vec3(1), .82) * smoothstep(.0052, .0034, dist) * 1.3; return c * max(dot(n, l), 0.) * .05 / (.012 + dist * dist * 2.2 + dist * .1); }
vec3 paint(vec2 p) { vec3 n = normal(p, .8); float stain = fbm(p * vec2(5., 3.)) * .7 + .5 * fbm(p * 30.); vec3 base = vec3(.105, .11, .135) * (.45 + .9 * stain); vec3 sum = vec3(.10, .11, .19), g1, g2, g3;
  vec2 a = vec2(-.02, .2), b = vec2(.34, -.02), c = vec2(.66, .645), d = vec2(1.02, .43), e = vec2(-.02, .53), f = vec2(.16, .645);
  sum += lit(p, n, tube(p, a, b), a, b, vec3(1., .06, .42), g1) * .62; sum += lit(p, n, tube(p, c, d), c, d, vec3(.03, .62, 1.), g2) * .62; sum += lit(p, n, tube(p, e, f), e, f, vec3(.38, .12, 1.), g3) * .5;
  return base * sum * 1.5 + g1 + g2 + g3; }`,
};
const browser = await chromium.launch(), page = await browser.newPage();
for (const [name, body] of Object.entries(walls)) {
  const url = await page.evaluate(([source, w, h]) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true }), program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0, 1); }'], [gl.FRAGMENT_SHADER, source]]) {
      const shader = gl.createShader(type); gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    }
    gl.linkProgram(program); gl.useProgram(program); gl.uniform2f(gl.getUniformLocation(program, 'size'), w, h); gl.drawArrays(gl.TRIANGLES, 0, 3);
    return canvas.toDataURL('image/webp', 0.8);
  }, [shared + body, 2048, 1280]);
  const data = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(new URL(`../wand/${name}.webp`, import.meta.url), data);
  console.log(name, Math.round(data.length / 1024) + ' KB');
}
await browser.close();
