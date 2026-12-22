// =====================================================================
//  ОБРАЗЫ ПОЛИНКИ: перекраска текстуры по кускам и аксессуары на костях головы и спины.
//  Только внешний вид, на силу не влияет.
// =====================================================================
import * as THREE from 'three';

// hair — волосы, top — блузка, skirt — юбка, lace — кружево, boots — ботинки, sock — чулки, bow — бант, eye — глаза, acc — аксессуары
// how: { coins } — множитель монет, { gems } — кристаллы, { ev } — событие, { jp } — банк колеса
export const FITS = [
  { id: 'classic', n: 'Классика', r: 'rare', i: '🎀', how: {}, t: 'Та самая Полинка', acc: [] },
  { id: 'cherry', n: 'Вишенка', r: 'rare', i: '🍒', how: { coins: 2500 }, t: 'Рыжие волосы и красная юбка', hair: '#e0703a', skirt: '#c4203a', bow: '#c4203a', eye: '#3fae5a', boots: '#5a1a22', acc: [] },
  { id: 'mint', n: 'Мятная', r: 'rare', i: '🌸', how: { coins: 3500 }, t: 'Мятная юбка и цветок в волосах', hair: '#ffe3c0', skirt: '#3fc7a4', bow: '#ff7ab0', sock: '#f2f2f6', eye: '#26a88c', boots: '#f0dfe4', acc: ['flower'] },
  { id: 'cat', n: 'Ночная кошка', r: 'epic', i: '🐈‍⬛', how: { gems: 140 }, t: 'Чёрные волосы и кошачьи ушки', hair: '#3a3350', skirt: '#6a2fc4', top: '#e8dcff', bow: '#6a2fc4', eye: '#ffc21f', acc: ['cat'] },
  { id: 'neon', n: 'Неон', r: 'epic', i: '🕶️', how: { gems: 160 }, t: 'Розовые волосы и светящийся визор', hair: '#ff6ac8', top: '#3a3f58', skirt: '#1f8fd8', lace: '#4ff0ff', bow: '#4ff0ff', sock: '#2a1f4a', eye: '#d04aff', boots: '#e0e6f4', acc: ['visor'] },
  { id: 'angel', n: 'Ангел', r: 'legend', i: '😇', how: { gems: 300 }, t: 'Нимб и белые крылья', hair: '#fff2d0', skirt: '#f0e6d0', bow: '#ffce54', sock: '#f6f4f0', eye: '#4ab4ff', boots: '#f4ecd8', acc: ['halo', 'wings'], fx: 0xfff0b0 },
  { id: 'demon', n: 'Демоница', r: 'legend', i: '😈', how: { gems: 300 }, t: 'Рожки и тёмные крылья', hair: '#8a1420', top: '#4a4048', skirt: '#a8101c', lace: '#5a1a24', bow: '#ff3a2a', sock: '#2c0a10', eye: '#ff2a1a', acc: ['horns', 'bat'], fx: 0xff4a1a },
  { id: 'queen', n: 'Королева города', r: 'mythic', i: '👑', how: { gems: 500 }, t: 'Золотая корона и золотая пыль вокруг', hair: '#ffd98a', top: '#fff0d0', skirt: '#e0a020', lace: '#ffe9a8', bow: '#d02040', sock: '#5a1030', eye: '#b050e0', boots: '#e8b030', acc: ['crown'], fx: 0xffd34a },
  { id: 'snow', n: 'Снегурочка', r: 'legend', i: '⛄', how: { ev: 'ny' }, t: 'Новогодний образ: шапка и снежинки вокруг', hair: '#dfeaff', skirt: '#d01c2a', bow: '#d01c2a', eye: '#58c8ff', boots: '#e8eef6', sock: '#f4f4f8', acc: ['santa'], fx: 0xe8f6ff },
  { id: 'sheriff', n: 'Шериф', r: 'legend', i: '🤠', how: { ev: 'gold' }, t: 'Шляпа, кожаная юбка и звезда', hair: '#c88a4a', top: '#f0dcb8', skirt: '#8a5226', lace: '#e8d0a0', bow: '#c42a2a', sock: '#5a3a22', eye: '#6a9a3a', boots: '#8a4a20', acc: ['cowboy', 'badge'] },
  { id: 'chem', n: 'Химик', r: 'legend', i: '🥽', how: { ev: 'toxic' }, t: 'Зелёные волосы и защитные очки', hair: '#8fe03a', skirt: '#2a3a30', top: '#f4fff0', lace: '#a8e87a', bow: '#7be02a', eye: '#7be02a', acc: ['goggles'], fx: 0x8cff4a },
  { id: 'vamp', n: 'Вампирша', r: 'legend', i: '🧛‍♀️', how: { ev: 'moon' }, t: 'Серебряные волосы и крылья летучей мыши', hair: '#d8d4e6', top: '#5a1426', skirt: '#1f1a26', lace: '#a01830', bow: '#e01838', eye: '#ff1a3a', sock: '#3a0c18', acc: ['bat'] },
  { id: 'surf', n: 'Сёрферша', r: 'legend', i: '🏄‍♀️', how: { ev: 'beach' }, t: 'Очки от солнца и цветок', hair: '#ffe08a', top: '#fff6e0', skirt: '#14b8c0', lace: '#ffd0b0', bow: '#ff7a3a', sock: '#f2d8c0', eye: '#18b0b8', boots: '#ff9a5a', acc: ['shades', 'flower'] },
  { id: 'fortuna', n: 'Леди Фортуна', r: 'mythic', i: '🎩', how: { jp: 1 }, t: 'Только за банк колеса удачи', hair: '#6a2a8a', top: '#f4e8ff', skirt: '#14824a', lace: '#ffd34a', bow: '#ffd34a', sock: '#1a1424', eye: '#ffc21f', acc: ['tophat'], fx: 0xffd34a },
];
export const fitById = (id) => FITS.find((f) => f.id === id) || FITS[0];

// ---------------------------------------------------------------- Перекраска. Координаты кусков — на картинке 1932×1932
const REG = {
  hair: [[389, 966, 777, 1420], [1731, 1426, 1882, 1577]], top: [[777, 966, 1606, 1377], [1428, 1688, 1562, 1737], [1766, 1688, 1902, 1737]],
  lace: [[0, 1426, 617, 1668]], skirt: [[1221, 1424, 1727, 1615]], boots: [[0, 966, 389, 1420]], bow: [[0, 1676, 135, 1815], [270, 1816, 340, 1875]],
  sock: [[966, 586, 1197, 966], [1702, 586, 1932, 966]], eye: [[632, 1438, 751, 1609], [887, 1438, 1007, 1609]],
};
// ref — обычная яркость куска; у тёмных тканей складки усиливаем, иначе новый цвет выглядит плоским
const REF = { hair: [216, 1.05, 0], top: [238, 1, 0], lace: [214, 0.6, 0], skirt: [58, 0, 3.2], boots: [40, 0, 2.4], bow: [28, 0, 2.2], sock: [18, 0, 2], eye: [92, 1, 0] };
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export function paintFit(img, f, size) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, size, size); const q = size / 1932;
  for (const part in REG) {
    if (!f[part]) continue; const [cr, cg, cb] = hex(f[part]), [ref, mul, add] = REF[part];
    for (const [x0, y0, x1, y1] of REG[part]) {
      const X = Math.round(x0 * q), Y = Math.round(y0 * q), d = x.getImageData(X, Y, Math.min(size - X, Math.round(x1 * q) - X), Math.min(size - Y, Math.round(y1 * q) - Y)), a = d.data;
      for (let i = 0; i < a.length; i += 4) {
        if (!a[i + 3]) continue; const l = a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11;
        const k = mul ? 1 + (l / ref - 1) * mul : 0.95 + ((l - ref) / 255) * add, w = mul && part !== 'eye' ? Math.max(0, l - 246) * 1.2 : part === 'eye' && l > 200 ? 160 : 0;
        a[i] = Math.min(255, cr * k + w); a[i + 1] = Math.min(255, cg * k + w); a[i + 2] = Math.min(255, cb * k + w);
      }
      x.putImageData(d, X, Y);
    }
  }
  return cv;
}

// ---------------------------------------------------------------- Аксессуары. Размеры в метрах при росте 2 м, ноль — кость головы (темя на +0,24, лицо смотрит в +z) или верх спины
const cache = {};
const L = (c) => cache['l' + c] || (cache['l' + c] = new THREE.MeshToonMaterial({ color: c, side: THREE.DoubleSide }));
const E = (c, o = 1) => cache['e' + c + o] || (cache['e' + c + o] = new THREE.MeshBasicMaterial({ color: c, toneMapped: false, transparent: o < 1, opacity: o, side: THREE.DoubleSide, depthWrite: o === 1 }));
const sph = new THREE.SphereGeometry(1, 18, 12), cyl = new THREE.CylinderGeometry(1, 1, 1, 22), con = new THREE.ConeGeometry(1, 1, 16), box = new THREE.BoxGeometry(1, 1, 1), tor = (k) => cache['t' + k] || (cache['t' + k] = new THREE.TorusGeometry(1, k, 10, 30));
function shape(key, pts, depth = 0.012) { // плоская деталь по точкам
  if (!cache[key]) { const s = new THREE.Shape(); pts.forEach((p, i) => (i ? (p.length > 2 ? s.quadraticCurveTo(p[2], p[3], p[0], p[1]) : s.lineTo(p[0], p[1])) : s.moveTo(p[0], p[1]))); cache[key] = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 }); }
  return cache[key];
}
const HAT = [0, 0.142, -0.02]; // где садятся шапки
const ACC = {
  flower(p) { const g = new THREE.Group(); g.position.set(0.135, 0.15, 0.06); g.rotation.set(0, 0.75, -0.2); for (let i = 0; i < 6; i++) { const a = i * 1.047; p(sph, L(0xff8ac0), Math.cos(a) * 0.036, Math.sin(a) * 0.036, 0, 0.028, 0.028, 0.012, 0, 0, 0, g); } p(sph, L(0xffd34a), 0, 0, 0.01, 0.02, 0.02, 0.012, 0, 0, 0, g); return g; },
  cat(p) { for (const s of [-1, 1]) { p(con, L(0x2a2438), s * 0.092, 0.262, 0, 0.056, 0.13, 0.034, 0.05, 0, -s * 0.32); p(con, L(0xff9ac8), s * 0.09, 0.255, 0.018, 0.034, 0.09, 0.02, 0.05, 0, -s * 0.32); } },
  visor(p) { const g = cache.vis || (cache.vis = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true, -1.15, 2.3)); p(g, E(0x28f0ff, 0.62), 0, 0.09, 0.0, 0.142, 0.06, 0.14); p(g, E(0xff4ad0), 0, 0.122, 0.0, 0.144, 0.008, 0.142); p(g, E(0xff4ad0), 0, 0.058, 0.0, 0.144, 0.008, 0.142); for (const s of [-1, 1]) p(cyl, L(0x20243a), s * 0.148, 0.09, -0.01, 0.034, 0.03, 0.034, 0, 0, 1.57); },
  halo(p) { p(tor(0.09), E(0xffe680), 0, 0.36, -0.01, 0.13, 0.13, 0.13, 1.45); p(tor(0.22), E(0xffd34a, 0.28), 0, 0.36, -0.01, 0.13, 0.13, 0.13, 1.45); },
  horns(p) { for (const s of [-1, 1]) { let x = s * 0.07, y = 0.235, a = s * -0.5; for (let i = 0; i < 12; i++) { const r = 0.027 - i * 0.0019; p(sph, L(i > 7 ? 0xff5a3a : 0x35141a), x, y, 0.02, r, r * 1.15, r, 0.1, 0, a); x += Math.sin(-a) * 0.013; y += Math.cos(a) * 0.0135; a += s * 0.13; } } },
  crown(p) { const g = L(0xf2b632), y = 0.262; p(cyl, g, 0, y - 0.012, -0.02, 0.098, 0.034, 0.098); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, c = Math.cos(a), s = Math.sin(a); p(con, g, c * 0.09, y + 0.036, -0.02 + s * 0.09, 0.024, 0.07, 0.024); p(sph, i % 2 ? E(0xff3a5a) : E(0x5ae0ff), c * 0.09, y + 0.076, -0.02 + s * 0.09, 0.012, 0.012, 0.012); } p(sph, E(0xff3a5a), 0, y - 0.01, 0.08, 0.017, 0.017, 0.01); },
  santa(p) { const r = L(0xd01c2a), w = L(0xffffff); p(tor(0.24), w, 0, HAT[1] + 0.035, HAT[2], 0.138, 0.138, 0.13, 1.57 - 0.12); let x = 0, y = HAT[1] + 0.075, a = 0; for (let i = 0; i < 7; i++) { const q = 0.132 - i * 0.0165; p(sph, r, x, y, HAT[2] - i * 0.006, q, q * 0.62, q, 0, 0, a); a += 0.2; x += Math.sin(a) * 0.045; y += Math.cos(a) * 0.038; } p(sph, w, x + 0.012, y - 0.03, HAT[2] - 0.045, 0.043, 0.043, 0.043); },
  cowboy(p) { const b = L(0x8a5226), d = L(0x4a2a14); const g = cache.brim || (cache.brim = (() => { const q = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), a = q.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i); a.setY(i, x * x * 0.34); } q.computeVertexNormals(); return q; })()); p(g, b, 0, HAT[1] + 0.05, HAT[2], 0.25, 0.25, 0.22); p(cyl, d, 0, HAT[1] + 0.068, HAT[2], 0.129, 0.034, 0.129); p(cyl, b, 0, HAT[1] + 0.115, HAT[2], 0.124, 0.075, 0.12); for (const s of [-1, 1]) p(sph, b, s * 0.052, HAT[1] + 0.152, HAT[2], 0.07, 0.036, 0.108); },
  tophat(p) { const b = L(0x1a1426); p(cyl, b, 0.03, HAT[1] + 0.082, HAT[2], 0.19, 0.012, 0.19, 0, 0, -0.16); p(cyl, L(0xffd34a), 0.037, HAT[1] + 0.112, HAT[2], 0.112, 0.045, 0.112, 0, 0, -0.16); p(cyl, b, 0.056, HAT[1] + 0.2, HAT[2], 0.11, 0.17, 0.11, 0, 0, -0.16); p(box, E(0xffffff), 0.02, HAT[1] + 0.16, HAT[2] + 0.116, 0.05, 0.07, 0.006, 0, 0, 0.18); p(sph, E(0xff2a4a), 0.02, HAT[1] + 0.16, HAT[2] + 0.121, 0.014, 0.017, 0.004); },
  goggles(p) { p(tor(0.09), L(0x3a2a20), 0, 0.172, -0.005, 0.127, 0.134, 0.16, 1.36); for (const s of [-1, 1]) { p(cyl, L(0xb8862a), s * 0.052, 0.19, 0.118, 0.044, 0.036, 0.044, 1.25, 0, 0); p(cyl, E(0x8cff4a, 0.85), s * 0.052, 0.196, 0.135, 0.034, 0.012, 0.034, 1.25, 0, 0); } },
  shades(p) { for (const s of [-1, 1]) { p(sph, L(0x15161c), s * 0.052, 0.2, 0.1, 0.046, 0.034, 0.014, -0.5, s * 0.3, 0); p(box, L(0xff7a3a), s * 0.12, 0.196, 0.04, 0.008, 0.01, 0.13, 0.05, s * -0.25, 0); } p(box, L(0xff7a3a), 0, 0.206, 0.108, 0.03, 0.01, 0.01); },
};
const BACK = {
  wings(p) { const g = shape('wing', [[0, 0], [0.62, 0.4, 0.2, 0.42], [0.55, 0.16, 0.66, 0.26], [0.46, 0.0, 0.54, 0.06], [0.35, -0.14, 0.44, -0.08], [0.22, -0.22, 0.32, -0.2], [0, -0.1, 0.1, -0.22]]); return [g, 0xffffff, 0xffe9b0]; },
  bat(p) { const g = shape('bat', [[0, 0], [0.24, 0.32, 0.08, 0.26], [0.66, 0.36], [0.56, 0.06, 0.52, 0.22], [0.4, 0.04, 0.48, 0.12], [0.3, -0.1, 0.38, 0.0], [0.16, -0.06, 0.24, 0.02], [0, -0.14, 0.1, -0.12]]); return [g, 0x2a1220, 0xa01830]; },
};
function addAcc(unit, bone, build, off) { // держатель выравниваем по миру в исходной позе, дальше он ходит вместе с костью
  const h = new THREE.Group(), q = new THREE.Quaternion(), s = new THREE.Vector3(); bone.getWorldQuaternion(q); bone.getWorldScale(s); h.quaternion.copy(q.invert()); h.scale.setScalar(1 / s.x); h.position.set(0, 0, 0); bone.add(h);
  const inner = new THREE.Group(); inner.position.set(...off); h.add(inner);
  const put = (geo, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, to = inner) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); m.frustumCulled = false; m.castShadow = !mat.transparent; to.add(m); return m; };
  const r = build(put, inner); if (r && r.isGroup) inner.add(r); unit.acc.push(h); return inner;
}
// исходная поза костей запоминается при создании модели
export function prepFit(unit) { // вызывать сразу после создания, пока анимация не сдвинула кости
  unit.acc = []; unit.fit = ''; unit.fitTex = null; unit.baseMap = (unit.mats.find((m) => m.map) || {}).map; unit.rest = {}; unit.g.updateMatrixWorld(true);
  unit.model.traverse((o) => { if (!o.isBone) return; const k = /Head$/.test(o.name) ? 'head' : /Spine2$/.test(o.name) ? 'back' : ''; if (k && !unit.rest[k]) unit.rest[k] = { o, q: o.quaternion.clone() }; });
  unit.restAll = []; unit.model.traverse((o) => { if (o.isBone) unit.restAll.push([o, o.position.clone(), o.quaternion.clone()]); });
}
export function applyFit(unit, id, size = 2048) {
  if (!unit || !unit.baseMap || unit.fit === id) return; const f = fitById(id); unit.fit = id;
  for (const a of unit.acc) a.parent && a.parent.remove(a); unit.acc = []; unit.wings = null;
  const old = unit.fitTex; let map = unit.baseMap; unit.fitTex = null;
  if (Object.keys(REG).some((k) => f[k])) { const t = new THREE.CanvasTexture(paintFit(unit.baseMap.image, f, size)); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = unit.baseMap.wrapS; t.wrapT = unit.baseMap.wrapT; t.anisotropy = unit.baseMap.anisotropy; map = unit.fitTex = t; }
  for (const m of unit.mats) if (m.map) m.map = map; if (old) old.dispose();
  if (!f.acc.length) return;
  const now = unit.restAll.map(([o]) => [o, o.position.clone(), o.quaternion.clone()]); for (const [o, p, q] of unit.restAll) { o.position.copy(p); o.quaternion.copy(q); } // на миг ставим исходную позу, чтобы аксессуар встал ровно
  const ry = unit.g.rotation.y; unit.g.rotation.y = 0; unit.g.updateMatrixWorld(true);
  for (const a of f.acc) {
    if (ACC[a]) addAcc(unit, unit.rest.head.o, ACC[a], [0, 0, 0]);
    else if (a === 'badge') addAcc(unit, unit.rest.back.o, (p) => { const g = shape('star', Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.018 : 0.042, q = (i / 10) * 6.283 + 1.57; return [Math.cos(q) * r, Math.sin(q) * r]; }), 0.008); p(g, L(0xffc93a), 0.075, 0.02, 0.152, 1, 1, 1, -0.1, 0.3, 0); }, [0, 0, 0]);
    else if (BACK[a]) { unit.wings = []; addAcc(unit, unit.rest.back.o, (p, to) => { const [g, c, c2] = BACK[a](); for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * 0.05, 0.03, -0.17); to.add(w); p(g, L(c), 0, 0, 0, s, 1, 1, 0, 0, 0, w); p(g, L(c2), 0, 0, -0.012, s * 0.72, 0.72, 1, 0, 0, 0, w); unit.wings.push([w, s]); } }, [0, 0, 0]); }
  }
  for (const [o, p, q] of now) { o.position.copy(p); o.quaternion.copy(q); } unit.g.rotation.y = ry; unit.g.updateMatrixWorld(true);
}
export function animFit(unit, t) { if (unit && unit.wings) for (const [w, s] of unit.wings) w.rotation.y = s * (0.42 + Math.sin(t * 2.6) * 0.2); }
