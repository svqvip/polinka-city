// =====================================================================
//  POLINKA CITY — окружение (версия 4): улицы, дома, машины, деревья, небо.
//  Всё рисуется кодом: ни одной чужой текстуры. Каждая локация собирается
//  один раз при первом показе и склеивается в несколько больших сеток,
//  поэтому телефону почти всё равно, сколько на улице деталей.
// =====================================================================
import * as THREE from 'three';
import { moreWorlds } from './world2.js'; // горы, цветочная поляна и луна-парк

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
let rnd = Math.random; // на время сборки подменяется генератором с постоянным зерном
const rr = (a, b) => a + rnd() * (b - a);
const pick = (a) => a[Math.floor(rnd() * a.length)];

// ---------------------------------------------------------------- шум и холсты
const NS = 256, NOISE = new Float32Array(NS * NS); // бесшовный «облачный» шум
(function () {
  let s = 1234567; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let amp = 0.5;
  for (let cell = 64; cell >= 2; cell >>= 1, amp *= 0.55) {
    const n = NS / cell, g = new Float32Array(n * n).map(r);
    for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) {
      const gx = x / cell, gy = y / cell, x0 = gx | 0, y0 = gy | 0; let fx = gx - x0, fy = gy - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
      NOISE[y * NS + x] += amp * lerp(lerp(g[y0 * n + x0], g[y0 * n + x1], fx), lerp(g[y1 * n + x0], g[y1 * n + x1], fx), fy);
    }
  }
  let mn = 9, mx = -9; for (const v of NOISE) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
  for (let i = 0; i < NOISE.length; i++) NOISE[i] = (NOISE[i] - mn) / (mx - mn);
})();
const nz = (x, y) => NOISE[((y | 0) & (NS - 1)) * NS + ((x | 0) & (NS - 1))];

function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), w, h); return c; }
function tex(w, h, draw, o = {}) {
  const t = new THREE.CanvasTexture(canvas(w, h, draw));
  t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (o.wrap !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (o.rep) t.repeat.set(o.rep[0], o.rep[1]);
  t.anisotropy = o.aniso || 8; return t;
}
// грязь и зерно поверх рисунка: dirt — крупные пятна, grain — мелкая крошка
function weather(x, w, h, dirt, grain, sc = 1, ox = 0) {
  const im = x.getImageData(0, 0, w, h), d = im.data;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = (j * w + i) * 4, n = 1 - dirt * nz(i * sc * NS / w + ox, j * sc * NS / h) + dirt * 0.45, g = (Math.random() - 0.5) * grain;
    d[k] = d[k] * n + g; d[k + 1] = d[k + 1] * n + g; d[k + 2] = d[k + 2] * n * 0.99 + g;
  }
  x.putImageData(im, 0, 0);
}
const rgb = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

// ---------------------------------------------------------------- сборщик сеток
const LC = new Map();
const C = (hex, k = 1) => { const key = hex; if (!LC.has(key)) { const c = new THREE.Color(hex); LC.set(key, [c.r, c.g, c.b]); } const c = LC.get(key); return k === 1 ? c : [c[0] * k, c[1] * k, c[2] * k]; };
const tv = new THREE.Vector3(), tn = new THREE.Vector3(), nm = new THREE.Matrix3();
class GB {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.i = []; }
  vert(x, y, z, nx, ny, nz2, u, v, c) { this.p.push(x, y, z); this.n.push(nx, ny, nz2); this.t.push(u, v); this.c.push(c[0], c[1], c[2]); return this.p.length / 3 - 1; }
  // четырёхугольник: a низ-лево, b низ-право, c верх-право, d верх-лево (если смотреть снаружи)
  quad(a, b, c, d, uv, col, colTop) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nq = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nq) || 1; nx /= l; ny /= l; nq /= l;
    const q = colTop || col, s = this.vert(a[0], a[1], a[2], nx, ny, nq, uv[0], uv[1], col);
    this.vert(b[0], b[1], b[2], nx, ny, nq, uv[2], uv[1], col); this.vert(c[0], c[1], c[2], nx, ny, nq, uv[2], uv[3], q); this.vert(d[0], d[1], d[2], nx, ny, nq, uv[0], uv[3], q);
    this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  // коробка; низ и задняя грань (от камеры) не рисуются
  box(x, y, z, sx, sy, sz, col, k = 0.5, back = false) {
    const x0 = x - sx / 2, x1 = x + sx / 2, y0 = y - sy / 2, y1 = y + sy / 2, z0 = z - sz / 2, z1 = z + sz / 2, dk = [col[0] * 0.82, col[1] * 0.82, col[2] * 0.82];
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, sx * k, sy * k], dk, col);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [0, 0, sz * k, sy * k], dk, col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [0, 0, sz * k, sy * k], dk, col);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 0, sx * k, sz * k], col);
    if (back) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, sx * k, sy * k], dk, col);
    if (y0 > 2) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, 0, sx * k, sz * k], [col[0] * 0.6, col[1] * 0.6, col[2] * 0.6]);
  }
  add(geo, m, col) {
    const p = geo.attributes.position, n = geo.attributes.normal, t = geo.attributes.uv, base = this.p.length / 3; nm.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) { tv.fromBufferAttribute(p, i).applyMatrix4(m); tn.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); this.vert(tv.x, tv.y, tv.z, tn.x, tn.y, tn.z, t ? t.getX(i) : 0, t ? t.getY(i) : 0, col); }
    if (geo.index) for (const k of geo.index.array) this.i.push(base + k); else for (let i = 0; i < p.count; i++) this.i.push(base + i);
  }
  mesh(mat, cast, recv) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = !!cast; m.receiveShadow = !!recv; m.matrixAutoUpdate = false; return m;
  }
}
const mat4 = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
const G_CYL = new THREE.CylinderGeometry(1, 1, 1, 10), G_CYLs = new THREE.CylinderGeometry(1, 1, 1, 7), G_CONE = new THREE.ConeGeometry(1, 1, 10), G_SPH = new THREE.SphereGeometry(1, 10, 7);
const cyl = (gb, x, y, z, r, h, col, thin) => gb.add(thin ? G_CYLs : G_CYL, mat4(x, y + h / 2, z, 0, r, h, r), col);

// ---------------------------------------------------------------- текстуры
const TX = {}; const T = (k, f) => TX[k] || (TX[k] = f());
const asphalt = (lines) => tex(1024, 1024, (x, w, h) => {
  x.fillStyle = '#6b6b6e'; x.fillRect(0, 0, w, h);
  for (const [cx, a] of [[0.17, 0.10], [0.36, 0.10], [0.64, 0.10], [0.83, 0.10]]) { const g = x.createLinearGradient((cx - 0.075) * w, 0, (cx + 0.075) * w, 0); g.addColorStop(0, 'rgba(20,20,22,0)'); g.addColorStop(0.5, rgb(22, 22, 24, a * 2.2)); g.addColorStop(1, 'rgba(20,20,22,0)'); x.fillStyle = g; x.fillRect((cx - 0.08) * w, 0, 0.16 * w, h); } // накатанные колеи
  for (const [px, py, pw, ph, v] of [[90, 610, 190, 150, 96], [600, 140, 150, 260, 100]]) { x.fillStyle = rgb(v, v, v + 2); x.fillRect(px, py, pw, ph); x.strokeStyle = 'rgba(44,44,46,.45)'; x.lineWidth = 3; x.strokeRect(px, py, pw, ph); } // заплатки
  weather(x, w, h, 0.34, 30, 1); weather(x, w, h, 0.10, 14, 4, 40);
  x.lineCap = 'round';
  for (let i = 0; i < 9; i++) { let px = Math.random() * w, py = Math.random() * h * 0.7, a = Math.random() * TAU; for (let k = 0; k < 16; k++) { const nx = px + Math.cos(a) * 17, ny = py + Math.sin(a) * 17; x.strokeStyle = 'rgba(22,22,24,.62)'; x.lineWidth = 1 + Math.random() * 1.8; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny; a += (Math.random() - 0.5) * 1.2; } }
  { const mx = 700, my = 700; x.fillStyle = '#3f4043'; x.beginPath(); x.arc(mx, my, 40, 0, 7); x.fill(); x.strokeStyle = '#8a8a88'; x.lineWidth = 5; x.stroke(); x.strokeStyle = '#26272a'; x.lineWidth = 3; for (let k = -28; k <= 28; k += 9) { const q = Math.sqrt(34 * 34 - k * k); x.beginPath(); x.moveTo(mx - q, my + k); x.lineTo(mx + q, my + k); x.stroke(); } } // люк
  if (lines) {
    const paint = (px, py, pw, ph, c) => { x.save(); x.globalAlpha = 0.88; x.fillStyle = c; x.fillRect(px, py, pw, ph); x.globalAlpha = 1; for (let i = 0; i < (pw * ph) / 38; i++) { x.fillStyle = 'rgba(88,88,90,.55)'; x.fillRect(px + Math.random() * pw, py + Math.random() * ph, 1 + Math.random() * 4, 1 + Math.random() * 7); } x.restore(); };
    paint(504, 0, 16, 256, '#efe6cf'); paint(504, 512, 16, 256, '#efe6cf'); paint(28, 0, 13, h, '#e8c25a'); paint(w - 41, 0, 13, h, '#e8c25a');
  }
});
const sidewalk = () => tex(512, 512, (x, w, h) => {
  x.fillStyle = '#b3ada2'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const v = Math.random() * 16 - 8; x.fillStyle = rgb(178 + v, 172 + v, 161 + v); x.fillRect(i * 256 + 3, j * 256 + 3, 250, 250); x.strokeStyle = 'rgba(255,252,240,.25)'; x.lineWidth = 3; x.strokeRect(i * 256 + 6, j * 256 + 6, 244, 244); }
  weather(x, w, h, 0.32, 20, 1, 90);
  x.strokeStyle = 'rgba(62,56,48,.8)'; x.lineWidth = 5; for (const q of [0, 256, 512]) { x.beginPath(); x.moveTo(q, 0); x.lineTo(q, h); x.moveTo(0, q); x.lineTo(w, q); x.stroke(); }
  for (let i = 0; i < 26; i++) { x.fillStyle = 'rgba(52,48,44,.4)'; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 0, 7); x.fill(); }
});
const grain = () => tex(256, 256, (x, w, h) => { x.fillStyle = '#e4e2de'; x.fillRect(0, 0, w, h); weather(x, w, h, 0.36, 24, 1); for (let i = 0; i < 26; i++) { x.fillStyle = 'rgba(90,78,62,.13)'; x.fillRect(Math.random() * w, Math.random() * h * 0.6, 2 + Math.random() * 4, 40 + Math.random() * 90); } });
const concreteWall = () => tex(512, 256, (x, w, h) => {
  x.fillStyle = '#b9b4a8'; x.fillRect(0, 0, w, h); weather(x, w, h, 0.4, 22, 1, 30);
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0.55, 'rgba(60,50,38,0)'); g.addColorStop(1, 'rgba(50,42,32,.6)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(30,27,24,.85)'; x.fillRect(0, 0, 6, h); x.fillStyle = 'rgba(255,255,255,.2)'; x.fillRect(6, 0, 4, h);
  for (let i = 0; i < 12; i++) { x.fillStyle = 'rgba(40,36,30,.35)'; x.fillRect(30 + Math.random() * 460, 90 + Math.random() * 60, 20 + Math.random() * 60, 2 + Math.random() * 3); }
});

// фасад: 4 окна × 4 этажа, 12 × 12 метров
const facade = (st) => tex(512, 512, (x, w, h) => {
  const B = 128, P = { brick: '#9a5a44', tan: '#c2a57f', deco: '#ece4d6', office: '#a5a59f', old: '#d2bd98' }[st];
  x.fillStyle = P; x.fillRect(0, 0, w, h);
  if (st === 'brick' || st === 'tan') {
    for (let j = 0; j < 64; j++) for (let i = -1; i < 26; i++) { const v = (Math.random() - 0.5) * 34, o = j % 2 ? 10 : 0; x.fillStyle = st === 'brick' ? rgb(150 + v, 84 + v * 0.7, 64 + v * 0.6) : rgb(196 + v * 0.8, 168 + v * 0.8, 130 + v * 0.7); x.fillRect(i * 20.48 + o + 1, j * 8 + 1, 18.6, 6.4); }
  }
  weather(x, w, h, 0.26, 14, 1, 20);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const X = i * B, Y = j * B;
    if (st === 'office') {
      x.fillStyle = 'rgba(255,255,255,.10)'; x.fillRect(X, Y, B, 4); x.fillStyle = '#4b5055'; x.fillRect(X + 6, Y + 26, B - 12, 78);
    } else if (st === 'deco') {
      x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(X, Y + 112, B, 5); x.fillStyle = 'rgba(70,60,60,.32)'; x.fillRect(X, Y + 117, B, 4);
      x.fillStyle = 'rgba(80,70,70,.14)'; x.fillRect(X + 2, Y, 8, B);
    } else if (st === 'old') { x.fillStyle = 'rgba(90,70,45,.24)'; x.fillRect(X, Y + 118, B, 6); }
    const wx = st === 'office' ? X + 10 : X + 32, ww = st === 'office' ? B - 20 : 64, wy = Y + (st === 'office' ? 30 : 24), wh = st === 'office' ? 70 : 80;
    if (st !== 'office') { // наличник, тень и подоконник
      x.fillStyle = st === 'brick' ? '#cbbca4' : st === 'tan' ? '#8d7355' : '#f7f1e6'; x.fillRect(wx - 7, wy - 11, ww + 14, 10); x.fillRect(wx - 9, wy + wh + 1, ww + 18, 8);
      x.fillStyle = 'rgba(25,18,14,.5)'; x.fillRect(wx - 9, wy + wh + 9, ww + 18, 5);
      x.fillStyle = st === 'deco' ? '#f8f8f6' : '#ddd5c6'; x.fillRect(wx - 4, wy - 2, ww + 8, wh + 4);
      const g = x.createLinearGradient(0, wy + wh + 14, 0, wy + wh + 44); g.addColorStop(0, 'rgba(50,38,28,.3)'); g.addColorStop(1, 'rgba(50,38,28,0)'); x.fillStyle = g; x.fillRect(wx - 6, wy + wh + 14, 9, 30); x.fillRect(wx + ww - 4, wy + wh + 14, 9, 30);
    }
    const g = x.createLinearGradient(wx, wy, wx + ww * 0.7, wy + wh), lit = Math.random() < 0.10; // стекло с отражением неба
    if (lit) { g.addColorStop(0, '#ffe2a0'); g.addColorStop(1, '#c98f48'); } else { const k = Math.random() * 0.35; g.addColorStop(0, rgb(136 - 60 * k, 172 - 60 * k, 196 - 50 * k)); g.addColorStop(0.42, rgb(70, 92, 110)); g.addColorStop(0.5, rgb(36, 47, 58)); g.addColorStop(1, rgb(24, 31, 39)); }
    x.fillStyle = g; x.fillRect(wx, wy, ww, wh);
    if (Math.random() < 0.55) { const cc = pick2(['#e9dfcc', '#c9b7a2', '#b9c4c9', '#d9b9a4']); x.globalAlpha = 0.75; x.fillStyle = cc; const cw = 8 + Math.random() * 13; if (Math.random() < 0.4) x.fillRect(wx, wy, ww, 14 + Math.random() * 36); else { x.fillRect(wx, wy, cw, wh); x.fillRect(wx + ww - cw, wy, cw, wh); } x.globalAlpha = 1; }
    x.fillStyle = 'rgba(0,0,0,.42)'; x.fillRect(wx, wy, ww, 7); x.fillRect(wx, wy, 5, wh);
    x.fillStyle = st === 'office' ? '#33383d' : '#f0ebe0'; if (st === 'office') { x.fillRect(wx + ww / 2 - 2, wy, 4, wh); } else { x.fillRect(wx + ww / 2 - 2, wy, 4, wh); x.fillRect(wx, wy + wh * 0.42, ww, 4); }
    if (st === 'old') { x.fillStyle = '#4f7263'; for (const q of [wx - 25, wx + ww + 5]) { x.fillRect(q, wy - 2, 20, wh + 4); x.fillStyle = 'rgba(0,0,0,.22)'; for (let k = 0; k < 14; k++) x.fillRect(q + 2, wy + 2 + k * 6, 16, 2); x.fillStyle = '#4f7263'; } }
    if (st !== 'office' && st !== 'deco' && Math.random() < 0.28) { x.fillStyle = '#d5d3cb'; x.fillRect(wx + 10, wy + wh - 27, 44, 27); x.fillStyle = '#77787a'; for (let k = 0; k < 6; k++) x.fillRect(wx + 13, wy + wh - 23 + k * 4, 28, 2); x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(wx + 10, wy + wh, 44, 5); } // кондиционер
  }
}, { aniso: 8 });
const pick2 = (a) => a[Math.floor(Math.random() * a.length)];
const tower = () => tex(256, 512, (x, w, h) => { // дальние стеклянные башни
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#9fc0d4'); g.addColorStop(0.5, '#5f8299'); g.addColorStop(1, '#456377'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let j = 0; j < 32; j++) for (let i = 0; i < 16; i++) { const v = Math.random(); x.fillStyle = v < 0.05 ? 'rgba(255,226,160,.8)' : rgb(20, 40, 56, 0.1 + v * 0.34); x.fillRect(i * 16 + 1, j * 16 + 3, 14, 11); }
  x.fillStyle = 'rgba(220,232,238,.5)'; for (let j = 0; j < 32; j++) x.fillRect(0, j * 16, w, 2);
});
const SHOPS = [['КОФЕЙНЯ', '#4a2c1c', '#ffd9a0'], ['ЦВЕТЫ', '#b83a68', '#fff0f5'], ['АПТЕКА', '#1f8a56', '#ffffff'], ['ПЕКАРНЯ', '#c8842a', '#fff6dc'], ['КНИГИ', '#28456e', '#f3e6c4'], ['ДИНЕР 24', '#c23030', '#fff3d8'], ['МУЗЫКА', '#5a3590', '#ffd84a'], ['САЛОН', '#1b8f9b', '#ffffff']];
const shops = () => tex(1024, 512, (x) => { // 8 витрин, каждая 6 × 4 метра
  SHOPS.forEach(([name, bg, fg], n) => {
    const X = (n % 4) * 256, Y = (n >> 2) * 256; x.save(); x.beginPath(); x.rect(X, Y, 256, 256); x.clip();
    x.fillStyle = pick2(['#6d6258', '#57595c', '#7a6a55', '#84796c']); x.fillRect(X, Y, 256, 256);
    const door = n % 3 === 0 ? 178 : 20, wx = n % 3 === 0 ? 14 : 86;
    const g = x.createLinearGradient(X, Y + 70, X + 150, Y + 236); g.addColorStop(0, '#a9c3cd'); g.addColorStop(0.35, '#6f8894'); g.addColorStop(0.42, '#3d3730'); g.addColorStop(1, '#2a241e');
    x.fillStyle = '#26221f'; x.fillRect(X + wx - 5, Y + 73, 166, 150); x.fillStyle = g; x.fillRect(X + wx, Y + 78, 156, 140);
    x.globalAlpha = 0.5; x.fillStyle = '#ffcf87'; x.fillRect(X + wx + 4, Y + 150, 148, 66); x.globalAlpha = 1;
    for (let k = 0; k < 15; k++) { x.fillStyle = `hsl(${Math.random() * 360},46%,${40 + Math.random() * 28}%)`; const q = 8 + Math.random() * 16, s = 10 + Math.random() * 32; x.fillRect(X + wx + 6 + Math.random() * 130, Y + 216 - s, q, s); }
    x.globalAlpha = 0.2; x.fillStyle = '#fff'; x.beginPath(); x.moveTo(X + wx + 20, Y + 78); x.lineTo(X + wx + 62, Y + 78); x.lineTo(X + wx + 12, Y + 218); x.lineTo(X + wx, Y + 218); x.lineTo(X + wx, Y + 134); x.fill(); x.globalAlpha = 1;
    x.fillStyle = '#26221f'; x.fillRect(X + wx + 76, Y + 78, 4, 140); x.fillRect(X + door - 4, Y + 73, 62, 173); x.fillStyle = '#4b5a62'; x.fillRect(X + door + 4, Y + 82, 46, 112); x.fillStyle = bg; x.fillRect(X + door + 4, Y + 198, 46, 44); x.fillStyle = '#e8d08a'; x.fillRect(X + door + 42, Y + 160, 4, 22);
    x.fillStyle = 'rgba(30,24,20,.75)'; x.fillRect(X, Y + 246, 256, 10);
    x.fillStyle = bg; x.fillRect(X + 6, Y + 12, 244, 48); x.strokeStyle = fg; x.globalAlpha = 0.6; x.lineWidth = 3; x.strokeRect(X + 11, Y + 17, 234, 38); x.globalAlpha = 1;
    x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(X + 6, Y + 60, 244, 9);
    x.fillStyle = fg; x.font = '31px "Russo One", Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, X + 128, Y + 38);
    x.restore();
  });
  weather(x, 1024, 512, 0.2, 10, 2);
});
const leaves = (pink) => tex(256, 256, (x, w, h) => { // гроздь листвы с прозрачным фоном
  x.clearRect(0, 0, w, h);
  for (let i = 0; i < 520; i++) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * 108, px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d, k = 0.55 + 0.45 * (1 - py / h) + Math.random() * 0.25; x.save(); x.translate(px, py); x.rotate(Math.random() * TAU); x.fillStyle = pink ? rgb(255 * Math.min(1, k + 0.12), 178 * k + 20, 206 * k + 16) : rgb(98 * k, 148 * k, 54 * k); x.beginPath(); if (pink) { for (let q = 0; q < 5; q++) x.ellipse(Math.cos(q * 1.257) * 5, Math.sin(q * 1.257) * 5, 5, 4, q * 1.257, 0, 7); } else x.ellipse(0, 0, 11, 5, 0, 0, 7); x.fill(); x.restore(); }
}, { wrap: false, aniso: 2 });
const frond = () => tex(128, 512, (x, w, h) => { // пальмовый лист: v = 0 у ствола
  x.clearRect(0, 0, w, h); x.lineCap = 'round';
  for (let y = 8; y < h - 4; y += 6) { const t = y / h, len = 60 * Math.pow(Math.sin(Math.min(1, t * 1.35 + 0.12) * Math.PI * 0.5), 0.8) * (0.55 + 0.45 * Math.min(1, (1 - (1 - t)) * 3)); for (const s of [-1, 1]) { const k = 0.7 + Math.random() * 0.4; x.strokeStyle = rgb(92 * k, 140 * k, 50 * k); x.lineWidth = 4.6; x.beginPath(); x.moveTo(64, y); x.quadraticCurveTo(64 + s * len * 0.6, y - 12, 64 + s * len, y - 34); x.stroke(); } }
  x.strokeStyle = '#a5a860'; x.lineWidth = 6; x.beginPath(); x.moveTo(64, h); x.lineTo(64, 6); x.stroke();
}, { wrap: false, aniso: 4 });
const bark = () => tex(64, 256, (x, w, h) => { x.fillStyle = '#a58d6c'; x.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { x.fillStyle = 'rgba(70,52,34,.6)'; x.fillRect(0, y, w, 4); x.fillStyle = 'rgba(255,240,210,.2)'; x.fillRect(0, y + 5, w, 3); } weather(x, w, h, 0.4, 26, 1); });
const grass = (petals) => tex(512, 512, (x, w, h) => { x.fillStyle = '#6f9443'; x.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const k = 0.7 + Math.random() * 0.5; x.strokeStyle = rgb(108 * k, 146 * k, 62 * k, 0.8); x.lineWidth = 1.5; const px = Math.random() * w, py = Math.random() * h; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (Math.random() - 0.5) * 6, py - 4 - Math.random() * 7); x.stroke(); } weather(x, w, h, 0.45, 10, 1); if (petals) for (let i = 0; i < 620; i++) { x.fillStyle = rgb(255, 190 + Math.random() * 40, 214 + Math.random() * 20, 0.9); x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 3.4, 2, Math.random() * 3, 0, 7); x.fill(); } });
const sand = () => tex(512, 512, (x, w, h) => { x.fillStyle = '#e2cb98'; x.fillRect(0, 0, w, h); weather(x, w, h, 0.24, 20, 1); weather(x, w, h, 0.16, 8, 3, 60); for (let i = 0; i < 130; i++) { x.fillStyle = 'rgba(120,96,60,.20)'; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 8, 4, Math.random() * 3, 0, 7); x.fill(); } });
const waterNormal = () => tex(256, 256, (x, w, h) => { const im = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const f = (a, b) => nz(a * 2, b * 3) * 0.7 + nz(a * 4 + 50, b * 5) * 0.4, dx = f(i + 1, j) - f(i - 1, j), dy = f(i, j + 1) - f(i, j - 1), k = (j * w + i) * 4; im.data[k] = 128 - dx * 520; im.data[k + 1] = 128 - dy * 520; im.data[k + 2] = 235; im.data[k + 3] = 255; } x.putImageData(im, 0, 0); }, { linear: true });

// небо: градиент, солнце и настоящие объёмные облака из шума
function skyCanvas(top, hor, cover, tint) {
  const a = new THREE.Color(top), b = new THREE.Color(hor), ac = [a.r, a.g, a.b].map((v) => Math.pow(v, 1 / 2.2) * 255), bc = [b.r, b.g, b.b].map((v) => Math.pow(v, 1 / 2.2) * 255);
  return canvas(1024, 512, (x, w, h) => {
    const im = x.createImageData(w, h), d = im.data;
    const fb = (u, v) => { const xf = (q, r) => { const x0 = Math.floor(q), y0 = Math.floor(r), fx = q - x0, fy = r - y0; return lerp(lerp(nz(x0, y0), nz(x0 + 1, y0), fx), lerp(nz(x0, y0 + 1), nz(x0 + 1, y0 + 1), fx), fy); }; return xf(u, v) * 0.66 + xf(u * 3 + 31, v * 3 + 7) * 0.24 + xf(u * 8, v * 8 + 90) * 0.1; };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const el = clamp(1 - j / (h * 0.5)), k = (j * w + i) * 4, t = Math.pow(el, 0.42); let c = [0, 1, 2].map((q) => lerp(bc[q], ac[q], t));
      if (el > 0.015) { // облака: сплющиваются к горизонту
        const u = (i / w) * NS * 2, v = Math.log(el + 0.09) * 46 + 200, n = fb(u, v), dn = clamp((n - (1 - cover)) * 6) * clamp(el * 7), lit = clamp(0.90 + (n - fb(u - 2.5, v + 3.5)) * 1.5, 0.74, 1.08);
        c = c.map((q, m) => lerp(q, Math.min(255, tint[m] * lit), dn * 0.93));
      }
      d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
    }
    x.putImageData(im, 0, 0);
  });
}

// листва и волосы: изнанка освещается так же, как лицо, иначе кроны выглядят грязными
export function noFlip(m) { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'); }; return m; }

// =====================================================================
export function createWorld({ scene, renderer, env, R, SL_X, rng }) {
  const M = {}; // материалы
  const mk = (k, f) => M[k] || (M[k] = f());
  const lam = (o) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  const paint = () => mk('paint', () => lam({ map: T('grain', grain) }));
  const plain = () => mk('plain', () => lam({}));
  const fac = (s) => mk('f_' + s, () => lam({ map: T('f_' + s, () => facade(s)) }));
  const skies = {};
  const dome = new THREE.Mesh(new THREE.SphereGeometry(205, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome);
  const gloss = (k, o) => mk(k, () => new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x666666, ...o }));

  // ---------------------------------------------------------------- машины
  // профиль сбоку: [z, y, полуширина]; кабина отдельно
  const CARS = {
    sedan: { L: 2.25, body: [[-2.25, 0.62, 0.78], [-2.18, 0.76, 0.82], [-1.95, 0.84, 0.84], [-0.95, 0.95, 0.86], [1.45, 0.98, 0.86], [2.05, 0.93, 0.83], [2.22, 0.80, 0.80], [2.25, 0.62, 0.78]], cab: [-1.05, 1.62, -0.42, 1.02, 1.43], w: [-1.42, 1.38] },
    wagon: { L: 2.3, body: [[-2.3, 0.66, 0.80], [-2.22, 0.84, 0.86], [-1.95, 0.93, 0.88], [-1.05, 1.04, 0.90], [2.2, 1.07, 0.90], [2.3, 0.90, 0.88], [2.3, 0.66, 0.84]], cab: [-1.12, 2.22, -0.55, 1.98, 1.66], w: [-1.45, 1.42] },
    sport: { L: 2.2, body: [[-2.2, 0.5, 0.80], [-2.1, 0.62, 0.86], [-1.7, 0.70, 0.89], [-0.7, 0.82, 0.90], [1.4, 0.86, 0.90], [2.1, 0.88, 0.88], [2.2, 0.72, 0.86], [2.2, 0.5, 0.82]], cab: [-0.85, 1.5, 0.05, 0.85, 1.20], w: [-1.38, 1.36] },
    van: { L: 2.5, body: [[-2.5, 0.7, 0.88], [-2.42, 1.0, 0.94], [-2.05, 1.16, 0.96], [2.45, 1.18, 0.96], [2.5, 0.95, 0.96], [2.5, 0.7, 0.92]], cab: [-2.05, 2.42, -1.4, 2.34, 2.1], w: [-1.6, 1.55], cargo: true },
  };
  function car(gp, gg, gd, type, x, z, ry, hex) {
    const K = CARS[type], m = mat4(x, 0, z, ry), v = (a, b, c) => { tv.set(a, b, c).applyMatrix4(m); return [tv.x, tv.y, tv.z]; }, col = C(hex), dk = C(hex, 0.62), uv = [0, 0, 1, 1], blk = C(0x17181a), gl = C(0x1c2830);
    const B = K.body, y0 = 0.34;
    for (let i = 0; i < B.length - 1; i++) {
      const [az, ay, aw] = B[i], [bz, by, bw] = B[i + 1], ys = 0.62, sh = 0.05;
      gp.quad(v(aw - sh, ay, az), v(-aw + sh, ay, az), v(-bw + sh, by, bz), v(bw - sh, by, bz), uv, col); // капот, крыша багажника
      for (const s of [1, -1]) { // борт: скос у верхней кромки + дверь
        const A = [v(s * aw, Math.min(ys, ay - 0.04) * 1, az), v(s * bw, Math.min(ys, by - 0.04), bz), v(s * (bw - sh), by, bz), v(s * (aw - sh), ay, az)], D = [v(s * (aw - 0.05), y0, az), v(s * (bw - 0.05), y0, bz), v(s * bw, Math.min(ys, by - 0.04), bz), v(s * aw, Math.min(ys, ay - 0.04), az)];
        if (s > 0) { gp.quad(A[1], A[0], A[3], A[2], uv, col); gp.quad(D[1], D[0], D[3], D[2], uv, dk, col); } else { gp.quad(A[0], A[1], A[2], A[3], uv, col); gp.quad(D[0], D[1], D[2], D[3], uv, dk, col); }
      }
    }
    const f = B[0], b = B[B.length - 1];
    gp.quad(v(f[2] - 0.05, y0, f[0]), v(-f[2] + 0.05, y0, f[0]), v(-f[2] + 0.05, f[1], f[0]), v(f[2] - 0.05, f[1], f[0]), uv, dk, col);
    gp.quad(v(-b[2] + 0.05, y0, b[0]), v(b[2] - 0.05, y0, b[0]), v(b[2] - 0.05, b[1], b[0]), v(-b[2] + 0.05, b[1], b[0]), uv, dk, col);
    // кабина: стёкла + стойки + крыша
    const [c0, c1, r0, r1, rh] = K.cab, by = type === 'van' ? 1.16 : type === 'wagon' ? 1.05 : type === 'sport' ? 0.84 : 0.96, lw = type === 'van' ? 0.93 : 0.80, uw = type === 'van' ? 0.84 : 0.62;
    const P = { a: [lw, by, c0], b: [lw, by, c1], c: [uw, rh, r1], d: [uw, rh, r0] }, mir = (q) => [-q[0], q[1], q[2]], V = (q) => v(q[0], q[1], q[2]);
    const pane = (q0, q1, q2, q3, solid) => { // стекло чуть меньше проёма, вокруг — рама в цвет кузова
      gp.quad(V(q0), V(q1), V(q2), V(q3), uv, col); if (solid) return;
      const cx = [0, 1, 2].map((k) => (q0[k] + q1[k] + q2[k] + q3[k]) / 4), e1 = new THREE.Vector3(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]), e2 = new THREE.Vector3(q3[0] - q0[0], q3[1] - q0[1], q3[2] - q0[2]), nn = e1.cross(e2).normalize().multiplyScalar(0.012);
      const s = (q) => V([0, 1, 2].map((k) => lerp(cx[k], q[k], 0.88) + [nn.x, nn.y, nn.z][k])); gg.quad(s(q0), s(q1), s(q2), s(q3), uv, gl);
    };
    const mid = (p, q, t) => [0, 1, 2].map((k) => lerp(p[k], q[k], t)), sp = K.cargo ? 0.3 : 0.5;
    pane(P.a, mir(P.a), mir(P.d), P.d); pane(mir(P.b), P.b, P.c, mir(P.c), K.cargo);
    const lm = mid(P.a, P.b, sp), um = mid(P.d, P.c, sp);
    pane(lm, P.a, P.d, um); pane(P.b, lm, um, P.c, K.cargo); pane(mir(P.a), mir(lm), mir(um), mir(P.d)); pane(mir(lm), mir(P.b), mir(P.c), mir(um), K.cargo);
    gp.quad(V(P.d), V(mir(P.d)), V(mir(P.c)), V(P.c), uv, col);
    // колёса, арки, бамперы, фары
    const wr = type === 'van' ? 0.37 : 0.33, put = (geo, px, py, pz, sx, sy, sz, c, rz = 0) => gd.add(geo, new THREE.Matrix4().multiplyMatrices(m, mat4(px, py, pz, 0, sx, sy, sz, 0, rz)), c), box = G_BOX;
    for (const wz of K.w) for (const s of [1, -1]) { put(G_CYL, s * 0.80, wr + 0.03, wz, wr + 0.09, 0.19, wr + 0.09, C(0x0c0c0d), Math.PI / 2); put(G_CYL, s * 0.83, wr, wz, wr, 0.2, wr, C(0x1d1d1f), Math.PI / 2); put(G_CYLs, s * 0.84, wr, wz, wr * 0.58, 0.2, wr * 0.58, C(0xb4b8bb), Math.PI / 2); }
    put(box, 0, 0.44, -K.L - 0.03, 1.66, 0.2, 0.16, blk); put(box, 0, 0.44, K.L + 0.03, 1.66, 0.2, 0.16, blk);
    for (const s of [1, -1]) { put(box, s * 0.58, f[1] - 0.05, f[0] - 0.01, 0.34, 0.15, 0.06, C(0xfff7dc, 1.1)); put(box, s * 0.62, b[1] - 0.04, b[0] + 0.01, 0.3, 0.15, 0.06, C(0xc01818)); put(box, s * 0.98, by + 0.08, c0 + 0.22, 0.16, 0.12, 0.09, col); }
    put(box, 0, 0.62, -K.L - 0.005, 0.7, 0.12, 0.04, blk); put(box, 0, 0.5, K.L + 0.12, 0.5, 0.12, 0.02, C(0xf2f2ee));
    if (hex === 0xf2b705) { put(box, 0, rh + 0.08, (r0 + r1) / 2, 0.5, 0.16, 0.2, C(0xfff4c8)); for (let k = 0; k < 9; k++) for (const s of [1, -1]) put(box, s * 0.875, 0.72 + (k % 2) * 0.05, -0.9 + k * 0.24, 0.02, 0.05, 0.12, blk); }
  }
  const CAR_COL = [0xb3202a, 0x1f4f8f, 0xe9e7e1, 0x22262b, 0xf2b705, 0x2f7f78, 0xd77a2b, 0x7f8a92, 0x7d2f4d, 0xf2b705];

  // ---------------------------------------------------------------- деревья
  function palm(gt, gf, x, z, h, y = 0) {
    const a = rnd() * TAU, bend = rr(0.2, 0.9), seg = 7, sides = 7, ring = []; const cx = (t) => x + Math.cos(a) * bend * t * t, cz = (t) => z + Math.sin(a) * bend * t * t;
    for (let s = 0; s <= seg; s++) { const t = s / seg, r = lerp(0.24, 0.13, t) + (s === 0 ? 0.07 : 0); const row = []; for (let k = 0; k <= sides; k++) { const q = (k / sides) * TAU; row.push(gt.vert(cx(t) + Math.cos(q) * r, y + h * t, cz(t) + Math.sin(q) * r, Math.cos(q), 0.1, Math.sin(q), k / sides * 2, h * t * 0.55, C(0xffffff, 0.75 + 0.3 * t))); } ring.push(row); }
    for (let s = 0; s < seg; s++) for (let k = 0; k < sides; k++) { const p = ring[s][k], q = ring[s][k + 1], u = ring[s + 1][k], w = ring[s + 1][k + 1]; gt.i.push(p, u, q, q, u, w); }
    const tx = cx(1), tz = cz(1), ty = y + h, n = 15;
    for (let f = 0; f < n; f++) {
      const q = (f / n) * TAU * 2.0 + rr(-0.15, 0.15), low = f / n, L = rr(2.3, 3.0), up = lerp(1.15, -0.1, low), dx = Math.cos(q), dz = Math.sin(q), W = 0.52, S = 5, k0 = lerp(1.15, 0.72, low), rows = [];
      for (let s = 0; s <= S; s++) { const t = s / S, d = L * (t - 0.12 * t * t), yy = ty + up * L * 0.55 * t - (1.35 + low * 0.7) * L * 0.42 * t * t, px = tx + dx * d, pz = tz + dz * d, c = C(0xffffff, k0 * (0.85 + 0.3 * t)); rows.push([gf.vert(px - dz * W, yy - 0.16, pz + dx * W, dx * 0.2, 0.9, dz * 0.2, 0, t, c), gf.vert(px, yy, pz, dx * 0.2, 0.95, dz * 0.2, 0.5, t, c), gf.vert(px + dz * W, yy - 0.16, pz - dx * W, dx * 0.2, 0.9, dz * 0.2, 1, t, c)]); }
      for (let s = 0; s < S; s++) for (const k of [0, 1]) { const A = rows[s][k], B2 = rows[s][k + 1], D = rows[s + 1][k], E = rows[s + 1][k + 1]; gf.i.push(A, D, B2, B2, D, E); }
    }
  }
  function tree(gt, gl, x, z, h, cr, y = 0, n = 34, flat = 0.8) {
    gt.add(G_CYLs, mat4(x, y + h * 0.36, z, 0, 0.13 * cr, h * 0.72, 0.13 * cr), C(0x8a7460));
    for (let k = 0; k < 3; k++) { const a = rnd() * TAU; gt.add(G_CYLs, mat4(x + Math.cos(a) * 0.3 * cr, y + h * 0.72, z + Math.sin(a) * 0.3 * cr, -a, 0.06 * cr, h * 0.35, 0.06 * cr, 0, -0.5), C(0x7a6450)); }
    const cy = y + h * 0.86;
    for (let k = 0; k < n; k++) {
      const a = rnd() * TAU, u = rr(-0.75, 1), s = Math.sqrt(1 - u * u), d = cr * rr(0.35, 0.92), dx = Math.cos(a) * s, dz = Math.sin(a) * s, px = x + dx * d, py = cy + u * d * flat, pz = z + dz * d, S = cr * rr(0.42, 0.62), t1 = rnd() * TAU, tilt = rr(-0.5, 0.5);
      const X = [Math.cos(t1) * S, Math.sin(tilt) * S * 0.4, Math.sin(t1) * S], Y = [-Math.sin(tilt) * S * 0.6, S, Math.cos(tilt) * S * 0.3], c = C(0xffffff, 0.62 + 0.42 * clamp((u + 0.75) / 1.6) + rr(-0.06, 0.08)), nx = dx * 0.7, ny = 0.45 + u * 0.55, nq = dz * 0.7;
      const v = (i, j, q, w) => gl.vert(px + X[0] * i + Y[0] * j, py + X[1] * i + Y[1] * j, pz + X[2] * i + Y[2] * j, nx, ny, nq, q, w, c), b = v(-1, -1, 0, 0); v(1, -1, 1, 0); v(1, 1, 1, 1); v(-1, 1, 0, 1); gl.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }

  // ---------------------------------------------------------------- дома
  const signGB = () => new GB();
  function building(S, side, zf, len, h, style, tint, opt = {}) { // side: -1 слева, 1 справа; zf — ближний к камере край
    const xf = side < 0 ? -(R + 4.6) : SL_X + 5.4, dep = opt.dep || 12, xb = xf + side * dep, z1 = zf, z0 = zf - len, gf = S.fac[style] || (S.fac[style] = new GB()), base = opt.shop === false ? 0 : 4, W = tint, W2 = W.map((v) => v * 0.55), gp = S.paint;
    const wall = (a, b, y0, y1, width, c0, c1) => gf.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [0, (y0 - base) / 12, width / 12, (y1 - base) / 12], c0, c1);
    const F = side < 0 ? [[xf, z1], [xf, z0]] : [[xf, z0], [xf, z1]]; // к дороге
    const E = side < 0 ? [[xb, z1], [xf, z1]] : [[xf, z1], [xb, z1]]; // к камере
    const lo = W.map((v) => v * 0.8);
    wall(F[0], F[1], base, h, len, lo, W); wall(E[0], E[1], 0, h, dep, W2, W);
    if (base) for (let k = 0; k < len / 6; k++) { // витрины
      const n = Math.floor(rnd() * 8), u0 = (n % 4) / 4 + 0.002, v0 = 1 - ((n >> 2) + 1) / 2, a = side < 0 ? z1 - k * 6 : z0 + k * 6, b = side < 0 ? a - 6 : a + 6;
      S.shop.quad([xf, 0, a], [xf, 0, b], [xf, 4, b], [xf, 4, a], [u0, v0 + 0.004, u0 + 0.246, v0 + 0.496], C(0xffffff, 0.72), C(0xffffff));
      if (rnd() < 0.6) { const cc = pick([0xc23a34, 0x2f6fa8, 0x2f8a5a, 0xd98a2a, 0x7a3f8f]), zc = (a + b) / 2, ww = 4.6, nS = 8; for (let q = 0; q < nS; q++) { const s0 = lerp(-ww / 2, ww / 2, q / nS), s1 = lerp(-ww / 2, ww / 2, (q + 1) / nS), c = q % 2 ? C(cc) : C(0xf4efe4), p = (s, x, y) => [x, y, zc + (side < 0 ? -s : s)], X = xf - side * 1.25; gp.quad(p(s0, X, 2.45), p(s1, X, 2.45), p(s1, xf, 3.05), p(s0, xf, 3.05), [0, 0, 0.3, 0.6], c); gp.quad(p(s0, X, 2.2), p(s1, X, 2.2), p(s1, X, 2.45), p(s0, X, 2.45), [0, 0, 0.3, 0.1], c.map((v) => v * 0.85)); } } // маркиза
    }
    const mx = (xf + xb) / 2, mz = (z0 + z1) / 2, trim = opt.trim || [W[0] * 1.15 + 0.05, W[1] * 1.12 + 0.05, W[2] * 1.08 + 0.05];
    gp.box(mx, h + 0.1, mz, dep + 0.8, 0.45, len + 0.7, trim, 0.3); gp.box(mx, h + 0.55, mz, dep + 0.1, 0.6, len, W, 0.3);
    if (base) gp.box(mx, 4.12, mz, dep + 0.5, 0.28, len + 0.3, trim, 0.3);
    if (style === 'deco') { gp.box(xf, h * 0.5 + 2.5, mz, 0.7, h - 4, 1.3, trim, 0.3); gp.box(xf, h + 1.2, mz, 0.8, 2.4, 1.5, trim, 0.3); for (let y = 7; y < h; y += 3) gp.box(xf - side * 0.3, y + 0.28, mz, 0.6, 0.12, len - 0.6, trim, 0.3); }
    if ((style === 'brick' || style === 'old') && rnd() < 0.75) { const bz = mz + rr(-len / 4, len / 4); for (let y = 7; y < h - 1; y += 3) { gp.box(xf - side * 0.55, y, bz, 1.1, 0.1, 3.4, C(0x2b2d30), 0.3); for (let q = -1.6; q <= 1.61; q += 0.4) gp.box(xf - side * 1.05, y + 0.45, bz + q, 0.04, 0.8, 0.04, C(0x2b2d30), 1); gp.box(xf - side * 1.05, y + 0.87, bz, 0.06, 0.06, 3.4, C(0x2b2d30), 1); } } // балконы-лестницы
    // крыша: вентиляция, бак, антенна
    for (let k = 0; k < 2; k++) gp.box(mx + rr(-3, 3), h + 1.3, mz + rr(-len / 3, len / 3), rr(1, 2), 1, rr(1, 1.8), C(0xa9adae), 0.6);
    if (h < 17 && rnd() < 0.45) { const tx = xf + side * 3.2, tz = mz + rr(-2, 2); for (const [a, b] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) cyl(gp, tx + a, h + 0.8, tz + b, 0.07, 1.4, C(0x3b3430), true); cyl(gp, tx, h + 2.1, tz, 1.1, 1.8, C(0x7d5a40)); gp.add(G_CONE, mat4(tx, h + 4.3, tz, 0, 1.25, 0.8, 1.25), C(0x4e4a48)); }
    if (opt.board) { const [t, bg, fg] = opt.board, w = 9, y = h + 3.6, X = xf + side * 2.2, m = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.6), new THREE.MeshLambertMaterial({ map: tex(512, 208, (x) => { x.fillStyle = bg; x.fillRect(0, 0, 512, 208); const g = x.createRadialGradient(256, 104, 10, 256, 104, 280); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(0,0,0,.25)'); x.fillStyle = g; x.fillRect(0, 0, 512, 208); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '64px "Russo One", Arial'; x.fillText(t[0], 256, 82); x.font = '30px "Russo One", Arial'; x.fillText(t[1], 256, 150); weather(x, 512, 208, 0.22, 10, 1); }, { wrap: false }) }));
      m.position.set(X, y, zf - 1.2); S.extra.push(m); for (const q of [-3.5, 0, 3.5]) gp.box(X + q * 0.94, y - 2.6, zf - 1.5, 0.14, 2.4, 0.14, C(0x35383b), 1); gp.box(X, y, zf - 1.42, w * 0.9, 3.5, 0.1, C(0x35383b), 1); }
  }

  // ---------------------------------------------------------------- уличная мелочь
  function lamp(gp, x, z, side, y = 0.16) { const c = C(0x35403c); cyl(gp, x, y, z, 0.16, 0.5, c); cyl(gp, x, y, z, 0.075, 6.4, c, true); gp.box(x - side * 0.8, y + 6.4, z, 1.8, 0.09, 0.09, c, 1); gp.box(x - side * 1.6, y + 6.33, z, 0.7, 0.13, 0.26, C(0x4a5551), 1); gp.box(x - side * 1.6, y + 6.24, z, 0.55, 0.06, 0.2, C(0xfff4d0, 1.4), 1); }
  function hydrant(gp, x, z) { const c = C(0xc23326); cyl(gp, x, 0.16, z, 0.14, 0.6, c); gp.add(G_SPH, mat4(x, 0.78, z, 0, 0.15), c); gp.box(x, 0.56, z, 0.44, 0.13, 0.13, c, 1); }
  function bin(gp, x, z) { cyl(gp, x, 0.16, z, 0.29, 0.85, C(0x3d5a46)); cyl(gp, x, 1.0, z, 0.32, 0.08, C(0x26342b)); }
  function bench(gp, x, z, ry) { const m = mat4(x, 0.16, z, ry), b = (px, py, pz, sx, sy, sz, c) => gp.add(G_BOX, new THREE.Matrix4().multiplyMatrices(m, mat4(px, py, pz, 0, sx, sy, sz)), c); for (let k = 0; k < 3; k++) { b(0, 0.46, -0.17 + k * 0.17, 1.7, 0.05, 0.14, C(0x9a6b3e)); b(0, 0.62 + k * 0.17, 0.27, 1.7, 0.13, 0.05, C(0x9a6b3e)); } for (const s of [-0.7, 0.7]) b(s, 0.24, 0.05, 0.07, 0.48, 0.5, C(0x2c2f31)); }
  function newsbox(gp, x, z, c) { gp.box(x, 0.72, z, 0.5, 0.8, 0.45, C(c), 1); gp.box(x, 0.28, z, 0.12, 0.3, 0.12, C(0x333638), 1); gp.box(x, 0.86, z + 0.23, 0.36, 0.34, 0.02, C(0xe9ecec), 1); }
  function trafficLight(gp, x, z, side) { const c = C(0x2d3330); cyl(gp, x, 0.16, z, 0.09, 5.6, c, true); gp.box(x - side * 1.2, 5.6, z, 2.5, 0.1, 0.1, c, 1); const X = x - side * 2.2; gp.box(X, 5.2, z, 0.36, 1.0, 0.3, C(0x1d2220), 1); [0xe03a2a, 0xe8b020, 0x3fd06a].forEach((q, k) => gp.add(G_SPH, mat4(X, 5.52 - k * 0.31, z + 0.14, 0, 0.11), C(q, k === 2 ? 1.6 : 0.55))); }
  const G_BOX = new THREE.BoxGeometry(1, 1, 1);

  // ---------------------------------------------------------------- общие части: дорога, отбойники, боковая дорожка
  const LEN = 240, road = new THREE.Mesh(new THREE.PlaneGeometry(R * 2 + 0.2, LEN), new THREE.MeshLambertMaterial({ map: T('road', () => asphalt(true)) }));
  TX.road.repeat.set(1, LEN / 12); road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -100); road.receiveShadow = true; scene.add(road); env.roadMat = road.material;
  function barrier(gb, x, lanes) { // бетонный отбойник, секции по 4 м
    const prof = [[0.31, 0], [0.31, 0.12], [0.16, 0.36], [0.11, 0.86], [-0.11, 0.86], [-0.16, 0.36], [-0.31, 0.12], [-0.31, 0]];
    for (let k = 0; k < 47; k++) { const z1 = 14 - k * 4, z0 = z1 - 4, warn = k % 6 === 3; for (let i = 0; i < prof.length - 1; i++) { const a = prof[i], b = prof[i + 1], c = warn && (i === 1 || i === 2 || i === 4 || i === 5) ? C(0xf0b93a) : C(0xffffff); gb.quad([x + a[0], a[1], z1], [x + a[0], a[1], z0], [x + b[0], b[1], z0], [x + b[0], b[1], z1], [0, a[1] / 0.9, 1, Math.max(b[1], a[1] + 0.05) / 0.9], c); } gb.quad([x - 0.31, 0, z1 - 0.02], [x + 0.31, 0, z1 - 0.02], [x + 0.11, 0.86, z1 - 0.02], [x - 0.11, 0.86, z1 - 0.02], [0.1, 0, 0.3, 1], C(0xffffff, 0.8)); if (k % 3 === 0) gb.box(x, 0.93, z1 - 2, 0.12, 0.12, 0.05, C(0xff8a1c, 1.5), 1); }
  }
  const barMat = lam({ map: T('conc', concreteWall) });
  const bar = (x) => { const g = new GB(); barrier(g, x); const m = g.mesh(barMat, true, true); scene.add(m); return m; };
  const leftBar = bar(-(R + 0.38)); env.sep = [bar(R + 0.38)]; const laneWall = bar(SL_X + 1.85);
  const laneTex = T('lane', () => asphalt(false)); laneTex.repeat.set(0.52, LEN / 12); env.laneTex = laneTex;
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(4.5, LEN), new THREE.MeshLambertMaterial({ map: laneTex, color: 0xd9d4cc })); lane.rotation.x = -Math.PI / 2; lane.position.set(SL_X - 0.65, 0.004, -100); lane.receiveShadow = true; scene.add(lane);
  env.laneMat = lane.material;
  const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, LEN).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xffb340 })); line.position.set(SL_X - 1.45, 0.012, -100); line.receiveShadow = true; scene.add(line);
  const arrows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.2, 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex(64, 96, (x) => { x.fillStyle = 'rgba(255,196,84,0.85)'; x.beginPath(); x.moveTo(32, 4); x.lineTo(60, 44); x.lineTo(42, 44); x.lineTo(42, 92); x.lineTo(22, 92); x.lineTo(22, 44); x.lineTo(4, 44); x.closePath(); x.fill(); }, { wrap: false }), transparent: true, depthWrite: false }), 12);
  for (let i = 0; i < 12; i++) arrows.setMatrixAt(i, new THREE.Matrix4().makeTranslation(SL_X, 0.016, 6 - i * 16)); scene.add(arrows);
  env.arrows = arrows; env.laneParts = [lane, laneWall, line, arrows];
  env.sepPosts = new THREE.Group(); scene.add(env.sepPosts); // видно, когда боковой дорожки нет: парковка справа

  // ---------------------------------------------------------------- сборка локаций
  const groups = {};
  const flat = (S, map, rep, x0, x1, y, col = 0xffffff, z0 = -215, z1 = 18) => { map.wrapS = map.wrapT = THREE.RepeatWrapping; const g = new GB(), n = 8; for (let k = 0; k < n; k++) { const a = lerp(z1, z0, k / n), b = lerp(z1, z0, (k + 1) / n); g.quad([x0, y, a], [x1, y, a], [x1, y, b], [x0, y, b], [x0 / rep, -a / rep, x1 / rep, -b / rep], C(col)); } S.g.add(g.mesh(lam({ map }), false, true)); };
  const walk = (S, x0, x1) => { flat(S, T('walk', sidewalk), 3, x0, x1, 0.16); const c = C(0xc9c4b8), out = Math.abs(x0) < Math.abs(x1) ? x0 : x1; S.paint.box(out, 0.08, -98, 0.24, 0.18, 232, c, 0.2); };
  const parked = (S, list) => { for (const [t, x, z, ry, c] of list) car(S.carP, S.carG, S.dark, t, x, z, ry, c); };
  const LX = -(R + 1.75), RX = SL_X + 2.95; // линии деревьев и столбов на тротуарах

  const build = {
    city(S) {
      walk(S, -(R + 4.7), -(R + 0.62)); walk(S, SL_X + 2.2, SL_X + 5.5);
      flat(S, T('walk', sidewalk), 3, -90, -(R + 4.7), 0.02, 0xb9b2a6); flat(S, T('walk', sidewalk), 3, SL_X + 5.5, 90, 0.02, 0xb9b2a6);
      const styles = ['brick', 'deco', 'tan', 'old', 'brick', 'office', 'deco', 'old'], tint = { brick: [0xffffff, 0xf2d9c8, 0xe6e0da], tan: [0xffffff, 0xffeed8], deco: [0xffd6c9, 0xbfe6e0, 0xfff0c4, 0xd3dcf5, 0xf8c9d6], office: [0xffffff, 0xdfe8ec], old: [0xffffff, 0xffe2c8, 0xe6eed8] };
      const ads = [[['ПОЛИНКА', 'сок, который спасает'], '#e2577a', '#fff6e8'], [['СОЛНЕЧНЫЙ', 'радио 101.7'], '#f0a02c', '#3a1c08'], [['НЕ СПИ!', 'кофе «Рубеж»'], '#2c5f7a', '#ffe7b0'], [['ТАКСИ', 'довезём живым'], '#f2c21a', '#1c1c1c']];
      for (const side of [-1, 1]) { let z = side < 0 ? 12 : 6, k = side < 0 ? 0 : 3, ad = side < 0 ? 0 : 1; while (z > -178) { const len = pick([12, 12, 18, 18, 24]), st = styles[k % styles.length], h = 4 + 3 * Math.round(rr(2, st === 'office' ? 7 : 5)); building(S, side, z, len, h, st, C(pick(tint[st])), { board: k % 3 === 1 && z < -14 && z > -100 && ads[ad] ? ads[ad] : null }); if (k % 3 === 1 && z < -14 && z > -100) ad += 2; z -= len + (rnd() < 0.3 ? rr(3, 5) : 0.05); k++; } }
      skyline(S, 26);
      for (let k = 0; k < 13; k++) { const z = 4 - k * 13; if (k % 2) { palm(S.bark, S.frond, LX, z, rr(6, 7.6), 0.16); tree(S.bark, S.leaf, RX + 0.3, z - 4, 4.6, 1.5, 0.16); } else { tree(S.bark, S.leaf, LX - 0.1, z - 3, 4.4, 1.45, 0.16); palm(S.bark, S.frond, RX, z, rr(6, 7.6), 0.16); } lamp(S.paint, -(R + 1.0), z - 6.5, -1); lamp(S.paint, SL_X + 2.5, z - 1, 1); }
      for (let k = 0; k < 12; k++) { const z = 2 - k * 14 - rr(0, 5); hydrant(S.paint, k % 2 ? -(R + 1.0) : SL_X + 2.6, z); bin(S.paint, k % 2 ? RX + 1 : LX - 1.2, z - 3); newsbox(S.paint, k % 2 ? LX - 1.6 : RX + 1.4, z - 5, pick([0xb8322a, 0x2a62a0, 0xe0a92e])); if (k % 2) bench(S.paint, LX - 1.3, z + 3, Math.PI / 2); else bench(S.paint, RX + 1.2, z + 3, -Math.PI / 2); }
      for (const z of [-26, -70]) { trafficLight(S.paint, -(R + 0.95), z, -1); trafficLight(S.paint, SL_X + 2.4, z, 1); }
    },
    sea(S) {
      // слева набережная, пляж и океан; справа — отели в стиле ар-деко
      walk(S, -(R + 3.4), -(R + 0.62)); walk(S, SL_X + 2.2, SL_X + 5.5); flat(S, T('sand', sand), 6, SL_X + 5.5, 90, 0.01);
      { const g = new GB(), n = 40, u = (x, z) => [x / 6, -z / 6]; for (let k = 0; k < n; k++) { const a = 18 - k * 6, b = a - 6, xa = -(R + 17) + Math.sin(a * 0.06) * 2.4, xb = -(R + 17) + Math.sin(b * 0.06) * 2.4, i = -(R + 3.4); const s = g.vert(xa, -0.42, a, 0, 1, 0, ...u(xa, a), C(0xb99f72)); g.vert(i, 0.1, a, 0, 1, 0, ...u(i, a), C(0xffffff)); g.vert(i, 0.1, b, 0, 1, 0, ...u(i, b), C(0xffffff)); g.vert(xb, -0.42, b, 0, 1, 0, ...u(xb, b), C(0xb99f72)); g.i.push(s, s + 1, s + 2, s, s + 2, s + 3); } S.g.add(g.mesh(lam({ map: T('sand', sand) }), false, true)); }
      const wn = T('wn', waterNormal); wn.repeat.set(34, 40); env.waterTex = wn;
      const water = new THREE.Mesh(new THREE.PlaneGeometry(240, 260), new THREE.MeshPhongMaterial({ color: 0x1c86a8, normalMap: wn, normalScale: new THREE.Vector2(0.5, 0.5), shininess: 90, specular: 0xbfd8e6, envMap: S.env, reflectivity: 0.42, transparent: true, opacity: 0.93 })); water.rotation.x = -Math.PI / 2; water.position.set(-(R + 12.5 + 120), -0.26, -110); S.g.add(water);
      { const g = new GB(); for (let k = 0; k < 40; k++) { const a = 18 - k * 6, b = a - 6, f = (z) => -(R + 13.4) + Math.sin(z * 0.06) * 2.0; const s = g.vert(f(a) - 1.5, -0.2, a, 0, 1, 0, 0, a / 6, C(0xffffff)); g.vert(f(a) + 0.6, -0.2, a, 0, 1, 0, 1, a / 6, C(0xffffff)); g.vert(f(b) + 0.6, -0.2, b, 0, 1, 0, 1, b / 6, C(0xffffff)); g.vert(f(b) - 1.5, -0.2, b, 0, 1, 0, 0, b / 6, C(0xffffff)); g.i.push(s, s + 1, s + 2, s, s + 2, s + 3); }
        const ft = T('foam', () => tex(128, 256, (x, w, h) => { const im = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 4, e = i / w, n = nz(i * 2, j * 2); im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = 255 * clamp((n - 0.35) * 2.4) * clamp(e * 2) * clamp((1 - e) * 6); } x.putImageData(im, 0, 0); })); env.foam = g.mesh(new THREE.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false }), false, false); S.g.add(env.foam); }
      const pastel = [0xffd2c6, 0xbdeae2, 0xfff0bd, 0xcfdcf8, 0xf9c6d8, 0xffffff]; let z = 8, k = 0; while (z > -176) { const len = pick([12, 18, 18]); building(S, 1, z, len, 4 + 3 * Math.round(rr(2, 5)), k % 4 === 3 ? 'old' : 'deco', C(pastel[k % 6]), { board: k === 2 ? [['ОТЕЛЬ «ЛАГУНА»', 'номера с видом на закат'], '#1d8f9c', '#fff3d6'] : null }); z -= len + rr(0.5, 4); k++; }
      for (let i = 0; i < 17; i++) { const q = 4 - i * 10.5; palm(S.bark, S.frond, -(R + 2.2), q, rr(6, 8), 0.16); palm(S.bark, S.frond, RX, q - 5, rr(6, 8), 0.16); if (i % 2) { palm(S.bark, S.frond, -(R + rr(5, 9)), q - 4, rr(4.5, 7), 0); lamp(S.paint, SL_X + 2.5, q, 1); lamp(S.paint, -(R + 1.0), q - 3, -1); } if (i % 3 === 0) bench(S.paint, -(R + 2.9), q - 2, Math.PI / 2); }
      // перила набережной
      for (let i = 0; i < 90; i++) S.paint.box(-(R + 3.35), 0.62, 12 - i * 2, 0.09, 0.95, 0.09, C(0xf4f4f0), 1); S.paint.box(-(R + 3.35), 1.1, -80, 0.1, 0.08, 190, C(0xf4f4f0), 0.3); S.paint.box(-(R + 3.35), 0.68, -80, 0.06, 0.06, 190, C(0xf4f4f0), 0.3);
      // зонтики с клиньями и шезлонги
      for (let i = 0; i < 26; i++) { const x = -(R + rr(5, 11)), q = 2 - i * 6 - rr(0, 3), c1 = pick([0xd8433a, 0x2f7fc0, 0xf0b52c, 0x2f9a78, 0xe0608c]); cyl(S.paint, x, -0.1, q, 0.045, 2.4, C(0xefefe9), true); for (let s = 0; s < 10; s++) { const a = (s / 10) * TAU, b = ((s + 1) / 10) * TAU, r = 1.45, c = s % 2 ? C(c1) : C(0xf7f3e8), nn = new THREE.Vector3(Math.cos((a + b) / 2), 1.5, Math.sin((a + b) / 2)).normalize(), v0 = S.paint.vert(x, 2.55, q, nn.x, nn.y, nn.z, 0, 0, c); S.paint.vert(x + Math.cos(a) * r, 1.98, q + Math.sin(a) * r, nn.x, nn.y, nn.z, 0.3, 0, c); S.paint.vert(x + Math.cos(b) * r, 1.98, q + Math.sin(b) * r, nn.x, nn.y, nn.z, 0.3, 0.3, c); S.paint.i.push(v0, v0 + 2, v0 + 1); } for (const s of [-1, 1]) { const m = mat4(x + s * 0.9, 0.18, q + 0.4, 0.2 * s); S.paint.add(G_BOX, new THREE.Matrix4().multiplyMatrices(m, mat4(0, 0.1, 0.2, 0, 0.6, 0.08, 1.3)), C(0xf4f0e4)); S.paint.add(G_BOX, new THREE.Matrix4().multiplyMatrices(m, mat4(0, 0.32, -0.62, 0, 0.6, 0.07, 0.75, 0.75)), C(c1)); } }
      // парусники: корпус, мачта, парус
      env.boats = []; for (let i = 0; i < 9; i++) { const g = new GB(), hull = C(pick([0xf5f3ec, 0x23405f, 0xb8372c])), L = 2.6, pts = [[-L, 0], [-1.6, 0.8], [0.6, 0.95], [L, 0.7]]; for (let q = 0; q < 3; q++) for (const s of [1, -1]) { const [az, aw] = pts[q], [bz, bw] = pts[q + 1], a = [s * aw * 0.6, 0, az], b = [s * bw * 0.6, 0, bz], c = [s * bw, 0.8, bz], d = [s * aw, 0.85, az]; s > 0 ? g.quad(b, a, d, c, [0, 0, 1, 1], hull) : g.quad(a, b, c, d, [0, 0, 1, 1], hull); } g.quad([0.7, 0.78, L], [0.7, 0.78, -1.6], [-0.7, 0.78, -1.6], [-0.7, 0.78, L], [0, 0, 1, 1], C(0xc79a62)); cyl(g, 0, 0.7, -0.2, 0.05, 6, C(0xe6e2d6), true); const sl = C(0xfbf8ee), v0 = g.vert(0, 6.4, -0.2, 1, 0.2, 0.3, 0, 1, sl); g.vert(0, 1.4, -0.1, 1, 0.2, 0.3, 0, 0, sl); g.vert(0.3, 1.4, 2.5, 1, 0.2, 0.3, 1, 0, sl); g.i.push(v0, v0 + 1, v0 + 2); const m = g.mesh(mk('sail', () => lam({ side: THREE.DoubleSide })), false, false); m.matrixAutoUpdate = true; m.position.set(-(R + 24 + rnd() * 45), -0.2, -20 - i * 15); m.rotation.y = rr(0, TAU); m.scale.setScalar(rr(0.9, 1.5)); S.g.add(m); env.boats.push(m); }
      hills(S, [[-120, -170, 60, 13, 0x5f8f7a], [-70, -185, 40, 9, 0x6f9c86]]);
    },
    sakura(S) {
      const gr = T('grassP', () => grass(true)); flat(S, gr, 7, -90, -(R + 2.6), 0.06); flat(S, gr, 7, SL_X + 4.6, 90, 0.06); walk(S, -(R + 2.6), -(R + 0.62)); walk(S, SL_X + 2.2, SL_X + 4.6);
      for (let i = 0; i < 24; i++) { const z = 6 - i * 7.6; tree(S.bark, S.pink, -(R + rr(3.4, 4.4)), z, rr(4.2, 5.2), rr(1.9, 2.4), 0, 40, 0.62); tree(S.bark, S.pink, SL_X + rr(5.2, 6.4), z - 3.5, rr(4.2, 5.2), rr(1.9, 2.4), 0, 40, 0.62); if (i % 2) { tree(S.bark, S.pink, -(R + rr(9, 14)), z, rr(5, 6), 2.6, 0, 34, 0.65); tree(S.bark, S.leaf, SL_X + rr(11, 17), z, rr(5, 7), 2.6, 0, 34); } }
      const st = C(0xb1aca0); for (let i = 0; i < 18; i++) for (const s of [-1, 1]) { if (i % 2 === (s > 0 ? 1 : 0)) continue; const x = s < 0 ? -(R + 1.15) : SL_X + 2.75, z = 2 - i * 9; S.paint.box(x, 0.28, z, 0.7, 0.24, 0.7, st, 1); cyl(S.paint, x, 0.4, z, 0.15, 0.85, st); S.paint.box(x, 1.3, z, 0.62, 0.12, 0.62, st, 1); S.paint.box(x, 1.55, z, 0.4, 0.4, 0.4, C(0xffdf9a, 1.25), 1); S.paint.add(G_PYR, mat4(x, 1.96, z, 0, 0.58, 0.42, 0.58), st); } // каменные фонари
      const red = C(0xc4372a), blk = C(0x26262a), cx = (SL_X + 1.95 - R - 0.95) / 2, wd = SL_X + 1.95 + R + 0.95; for (const z of [-20, -44, -70, -98]) { for (const x of [-(R + 0.95), SL_X + 2.4]) { cyl(S.paint, x, 0, z, 0.3, 6.6, red); cyl(S.paint, x, 0, z, 0.36, 0.7, blk); } S.paint.box(cx, 5.35, z, wd + 0.8, 0.42, 0.36, red, 0.4); S.paint.box(cx, 6.0, z, 0.4, 0.95, 0.3, red, 0.4); S.paint.box(cx, 6.65, z, wd + 2.2, 0.36, 0.55, red, 0.4); S.paint.box(cx, 6.92, z, wd + 2.8, 0.2, 0.8, blk, 0.4); for (const s of [-1, 1]) S.paint.add(G_BOX, mat4(cx + s * (wd / 2 + 1.7), 7.05, z, 0, 1.6, 0.2, 0.8, 0, s * 0.22), blk); }
      // домики с загнутыми крышами и пагода
      const house = (x, z, w, d, h, n = 1) => { let y = 0.05; for (let k = 0; k < n; k++) { const q = 1 - k * 0.17; S.paint.box(x, y + h / 2, z, w * q, h, d * q, C(0xf0e8d6), 0.3); for (const s of [-1, -0.33, 0.33, 1]) { S.paint.box(x + s * w * q / 2 * 0.98, y + h / 2, z + d * q / 2, 0.2, h, 0.16, C(0x5a3424), 0.5); S.paint.box(x + s * w * q / 2, y + h / 2, z + s * d * q / 2 * 0.9, 0.16, h, 0.2, C(0x5a3424), 0.5); } S.paint.box(x, y + h * 0.5, z + d * q / 2 + 0.03, w * q * 0.5, h * 0.62, 0.06, C(0xffe9b8, 1.05), 0.5); roof(S.paint, x, y + h, z, w * q + 2, d * q + 2, 1.5, C(0x39505a)); y += h + 1.1; } if (n > 1) cyl(S.paint, x, y, z, 0.09, 2.4, C(0xd9b04a), true); };
      house(SL_X + 13, -34, 8, 7, 3.4); house(-(R + 13), -26, 7, 7, 3.4); house(SL_X + 15, -76, 9, 8, 3.4); house(-(R + 17), -66, 8.5, 8.5, 3.6, 5); house(-(R + 14), -106, 8, 8, 3.4); house(SL_X + 22, -118, 9, 9, 3.6, 4);
      for (let i = 0; i < 14; i++) bench(S.paint, i % 2 ? -(R + 2.1) : SL_X + 3.9, -6 - i * 11, i % 2 ? Math.PI / 2 : -Math.PI / 2);
      hills(S, [[-70, -185, 55, 26, 0x7f9db0], [10, -195, 80, 40, 0x93abc0], [85, -185, 55, 24, 0x7f9db0]]);
      const sn = new THREE.Mesh(new THREE.ConeGeometry(23, 15, 24, 1, true), new THREE.MeshLambertMaterial({ color: 0xf6f8fc, fog: false })); sn.position.set(10, 34.2, -196); S.g.add(sn);
    },
  };
  const NEW = moreWorlds({ GB, C, T, tex, weather, rgb, nz, rr, pick, lerp, clamp, TAU, mat4, cyl, lam, noFlip, G_CYL, G_CYLs, G_CONE, G_SPH, G_BOX, R, SL_X, env, walk, flat, tree, lamp, bench, texs: { waterNormal }, hills: (S, l) => hills(S, l) });
  Object.assign(build, NEW.build);
  const strips = {}, anims = {}; let parking = null, curKey = ''; // strips — что справа вместо парковки, anims — что движется
  const G_PYR = new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4);
  function roof(gb, x, y, z, w, d, h, c) { const N = 6, ring = (t) => { const k = 1 - t, lift = 0.32 * Math.pow(1 - t, 3); return [w / 2 * (k * 0.86 + 0.14 * k * k), d / 2 * (k * 0.86 + 0.14 * k * k), y + h * Math.pow(t, 1.35), lift]; }; const dk = c.map((v) => v * 0.7); for (let i = 0; i < N; i++) { const a = ring(i / N), b = ring((i + 1) / N), P = (r, sx, sz) => [x + r[0] * sx, r[2] + r[3], z + r[1] * sz]; const cc = i % 2 ? c : c.map((v) => v * 1.12); gb.quad(P(a, -1, 1), P(a, 1, 1), P(b, 1, 1), P(b, -1, 1), [0, 0, 4, 0.5], cc); gb.quad(P(a, 1, 1), P(a, 1, -1), P(b, 1, -1), P(b, 1, 1), [0, 0, 4, 0.5], cc); gb.quad(P(a, -1, -1), P(a, -1, 1), P(b, -1, 1), P(b, -1, -1), [0, 0, 4, 0.5], cc); } gb.box(x, y + 0.1, z, w * 0.96, 0.16, d * 0.96, dk, 0.4); }
  function hills(S, list) { for (const [x, z, r, h, c] of list) { const g = new THREE.ConeGeometry(r, h, 28, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.36 * nz(p.getX(i) * 3 + x * 7 + 900, p.getZ(i) * 3 + p.getY(i) * 5 + 900); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: c, fog: false })); m.position.set(x, h / 2 - 1, z); S.g.add(m); } }
  function skyline(S, n) { const g = new GB(); for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, w = 12 + rnd() * 12, h = 20 + rnd() * 34, x = s * (30 + rnd() * 46), z = -46 - rnd() * 120, c = C(pick([0xffffff, 0xd8e4ea, 0xf0dcc8, 0xc4d2dc])), lo = c.map((v) => v * 0.6); g.quad([x - w / 2, 0, z], [x + w / 2, 0, z], [x + w / 2, h, z], [x - w / 2, h, z], [0, 0, w / 24, h / 48], lo, c); const X = x - s * w / 2; s > 0 ? g.quad([X, 0, z - w], [X, 0, z], [X, h, z], [X, h, z - w], [0, 0, w / 24, h / 48], lo, c) : g.quad([X, 0, z], [X, 0, z - w], [X, h, z - w], [X, h, z], [0, 0, w / 24, h / 48], lo, c); } S.g.add(g.mesh(lam({ map: T('tower', tower) }), false, false)); }

  function make(key, sky) {
    const S = { g: new THREE.Group(), strip: new THREE.Group(), anim: [], bench, fac: {}, extra: [], env: sky.env }; for (const k of ['paint', 'shop', 'bark', 'leaf', 'pink', 'frond', 'carP', 'carG', 'dark', 'pine', 'flora', 'shopB', 'glow', 'blink']) S[k] = new GB();
    const nm2 = (k) => mk(k, NEW.mats[k]); S.glowMat = nm2('glow');
    S.stripPut = (P) => { for (const [k, gb] of Object.entries(P)) if (gb.i.length) S.strip.add(gb.mesh(k === 'paint' ? paint() : k === 'bark' ? mk('bark', () => lam({ map: T('bark', bark) })) : nm2(k), k !== 'glow' && k !== 'flora', k !== 'glow')); };
    S.stripFlat = (map, rep, x0, x1, y, col) => flat({ g: S.strip }, map, rep, x0, x1, y, col);
    const old = rnd; rnd = rng({ city: 4242, sea: 777, sakura: 99, mount: 2024, meadow: 515, park: 88 }[key]); build[key](S);
    const cutout = (k, map) => mk(k, () => noFlip(lam({ map, alphaTest: 0.45, side: THREE.DoubleSide })));
    const put = (gb, mat, cast, recv) => { if (gb.i.length) S.g.add(gb.mesh(mat, cast, recv)); };
    for (const [k, gb] of Object.entries(S.fac)) put(gb, fac(k), true, true);
    put(S.paint, paint(), true, true); put(S.shop, mk('shop', () => lam({ map: T('shops', shops) })), false, true); put(S.bark, mk('bark', () => lam({ map: T('bark', bark) })), true, true);
    put(S.leaf, cutout('leaf', T('leaf', () => leaves(false))), true, false); put(S.pink, cutout('pink', T('pink', () => leaves(true))), true, false); put(S.frond, cutout('frond', T('frond', frond)), true, false);
    for (const k of ['pine', 'flora', 'shopB', 'glow', 'blink']) if (S[k].i.length) put(S[k], nm2(k), k === 'pine', k !== 'glow' && k !== 'blink');
    if (S.strip.children.length) { strips[key] = S.strip; env.sepPosts.add(S.strip); } anims[key] = S.anim;
    for (const m of S.extra) S.g.add(m);
    rnd = old; S.g.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !env.boats?.includes(o)) o.updateMatrix(); });
    scene.add(S.g); return S.g;
  }
  { // парковка справа (общая для всех локаций, видна без боковой дорожки)
    const S = { carP: new GB(), carG: new GB(), dark: new GB() }, old = rnd; rnd = rng(31337);
    const types = ['sedan', 'sport', 'wagon', 'sedan', 'van', 'sport', 'sedan', 'wagon']; for (let i = 0; i < 22; i++) if (i % 7 !== 5) car(S.carP, S.carG, S.dark, types[i % 8], SL_X + 0.75 + rr(-0.08, 0.08), 2.5 - i * 6.6 + rr(-0.4, 0.4), (rnd() < 0.8 ? 0 : Math.PI) + rr(-0.03, 0.03), CAR_COL[(i * 7 + 4) % CAR_COL.length]);
    rnd = old; env.carMats = [gloss('carP', { reflectivity: 0.2 }), gloss('carG', { reflectivity: 0.62, shininess: 120 })];
    const pk = new THREE.Mesh(new THREE.PlaneGeometry(4.5, LEN), new THREE.MeshLambertMaterial({ map: T('lane2', () => { const t = T('lane', null).clone(); t.repeat.set(0.52, LEN / 12); t.needsUpdate = true; return t; }), color: 0xe6e1d8 })); pk.rotation.x = -Math.PI / 2; pk.position.set(SL_X - 0.65, 0.004, -100); pk.receiveShadow = true; const g2 = new GB(); for (let i = 0; i < 24; i++) g2.box(SL_X + 0.65, 0.012, 5.8 - i * 6.6, 2.2, 0.01, 0.12, C(0xf0ece0), 1); // разметка мест
    parking = new THREE.Group(); env.sepPosts.add(parking);
    parking.add(pk, S.carP.mesh(env.carMats[0], true, false), S.carG.mesh(env.carMats[1], false, false), S.dark.mesh(plain(), true, false), g2.mesh(plain(), false, true));
  }

  return {
    show(loc) {
      const s = skies[loc.key] || (skies[loc.key] = (() => { const c = skyCanvas(loc.top, loc.sky, loc.cover, loc.cloud), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; const e = new THREE.CanvasTexture(c); e.colorSpace = THREE.SRGBColorSpace; e.mapping = THREE.EquirectangularReflectionMapping; return { t, env: e }; })());
      dome.material.map = s.t; dome.material.needsUpdate = true;
      for (const m of env.carMats) { m.envMap = s.env; m.needsUpdate = true; }
      if (!groups[loc.key]) groups[loc.key] = make(loc.key, s);
      for (const [k, g] of Object.entries(groups)) g.visible = k === loc.key;
      curKey = loc.key; for (const [k, g] of Object.entries(strips)) g.visible = k === loc.key; parking.visible = !strips[loc.key];
      env.noBar = loc.key === 'meadow'; leftBar.visible = !env.noBar; for (const m of env.sep) m.visible = !env.laneOn && !env.noBar; // на поляне вместо бетона — белый забор
      road.material.color.setHex(loc.road || 0xffffff); lane.material.color.setHex(0xd9d4cc).multiply(road.material.color);
    },
    tick(t) { dome.rotation.y = 1.2 + t * 0.0016; const a = anims[curKey]; if (a) for (const f of a) f(t); if (M.blink) M.blink.color.setScalar(0.72 + 0.55 * Math.max(0, Math.sin(t * 5))); },
    dome,
  };
}
