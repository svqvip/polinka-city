// =====================================================================
//  МАГАЗИН: пушки с эффектами, кейсы (шансы, гарантия), предложения дня, казино, события.
//  Здесь только данные, расчёты и модели. Экран магазина — в shopui.js, эффекты в бою — в game.js.
// =====================================================================
import * as THREE from 'three';

// редкость: base — прибавка к урону, back — кристаллы за повтор, когда у пушки уже 5 звёзд
export const RAR = {
  rare: { n: 'Редкая', c: '#3d9bff', base: 0.02, back: 5 },
  epic: { n: 'Эпическая', c: '#b05cff', base: 0.03, back: 15 },
  legend: { n: 'Легендарная', c: '#ffb52e', base: 0.04, back: 40 },
  mythic: { n: 'Мифическая', c: '#ff4470', base: 0.05, back: 80 },
};
export const MAX_STAR = 5;
const pc = (v) => Math.round(v * 100) + '%';
// v(s) — сила эффекта при s звёздах (1–5), col — цвет пуль
export const GUNS = [
  { id: 'confetti', n: 'Конфетти', r: 'rare', i: '🎉', col: 0xff4fc0, v: (s) => 0.06 + 0.02 * s, t: (v) => `Скорострельность +${pc(v)}, зомби лопаются в конфетти` },
  { id: 'ice', n: 'Ледышка', r: 'rare', i: '❄️', col: 0x3fc4ff, v: (s) => 0.3 + 0.04 * s, t: (v) => `Попадание замедляет зомби на ${pc(v)}` },
  { id: 'piggy', n: 'Копилка', r: 'rare', i: '🐷', col: 0xffd34a, v: (s) => 0.2 + 0.05 * s, t: (v) => `Монет за зомби больше на ${pc(v)}` },
  { id: 'toxic', n: 'Токсик', r: 'epic', i: '☣️', col: 0x66ff1f, v: (s) => 0.08 + 0.02 * s, t: (v) => `Яд ещё 2,5 секунды добавляет ${pc(v)} урона` },
  { id: 'ricochet', n: 'Рикошет', r: 'epic', i: '🪃', col: 0xff8a1a, v: (s) => 0.4 + 0.04 * s, t: (v) => `Каждая третья пуля отскакивает в соседа: ${pc(v)} урона` },
  { id: 'twins', n: 'Двойняшки', r: 'epic', i: '👯', col: 0xff3048, v: (s) => 0.1 + 0.02 * s, t: (v) => `Два ствола сразу: урон +${pc(v)}` },
  { id: 'tesla', n: 'Тесла', r: 'legend', i: '⚡', col: 0x4a8cff, v: (s) => 0.12 + 0.02 * s, t: (v) => `Молния бьёт ещё троих рядом: +${pc(v)} урона` },
  { id: 'dragon', n: 'Дракон', r: 'legend', i: '🐉', col: 0xff5a0a, v: (s) => 0.1 + 0.02 * s, t: (v) => `Поджигает зомби и соседей: +${pc(v)} урона огнём` },
  { id: 'rail', n: 'Рельса', r: 'legend', i: '🛰️', col: 0x12f0dc, v: (s) => 1.2 + 0.05 * s, t: (v) => `Каждый 5-й выстрел прошивает всю дорогу, первой цели урон ×${v.toFixed(2).replace('.', ',')}` },
  { id: 'hole', n: 'Чёрная дыра', r: 'mythic', i: '🌀', col: 0x9a48ff, v: (s) => 10 - 0.6 * s, t: (v) => `Раз в ${v.toFixed(1).replace('.', ',')} с стягивает зомби в кучу и взрывает` },
];
export const gunById = (id) => GUNS.find((g) => g.id === id) || null;
export const gunDmg = (g, s) => (g ? RAR[g.r].base + 0.005 * (s - 1) : 0);

// ---------------------------------------------------------------- Кейсы
export const PITY = 30; // легендарная или выше выпадет не позже этого по счёту неонового кейса
export const CASES = {
  street: { n: 'Уличный кейс', sub: 'монеты, кристаллы, иногда пушка', odds: { coins: 50, gems: 30, rare: 15, epic: 4, legend: 1 } },
  neon: { n: 'Неоновый кейс', sub: 'всегда пушка', odds: { rare: 60, epic: 28, legend: 10, mythic: 2 } },
};
export const ODD_N = { coins: 'монеты', gems: 'кристаллы', rare: 'редкая', epic: 'эпик', legend: 'легенда', mythic: 'мифик' };
function pickOdds(odds, r) { let k = r() * Object.values(odds).reduce((a, b) => a + b, 0), last; for (const id in odds) { last = id; if ((k -= odds[id]) < 0) return id; } return last; }
export function pickGun(rar, r) { const a = GUNS.filter((g) => g.r === rar); return a[Math.min(a.length - 1, Math.floor(r() * a.length))]; }
// pity — сколько неоновых кейсов подряд не было легендарной; mul — во сколько раз выросли награды
export function rollCase(kind, pity, mul, r = Math.random) {
  const sure = kind === 'neon' && pity >= PITY - 1, o = CASES[kind].odds;
  const k = pickOdds(sure ? { legend: o.legend, mythic: o.mythic } : o, r);
  const out = { kind, sure, pity: kind !== 'neon' ? pity : k === 'legend' || k === 'mythic' ? 0 : pity + 1 };
  if (k === 'coins') out.coins = Math.round((250 + r() * 350) * mul);
  else if (k === 'gems') out.gems = 3 + Math.floor(r() * 6);
  else out.gun = pickGun(k, r).id;
  return out;
}

// ---------------------------------------------------------------- Кристаллы и цены
export const levelGems = (L) => (L % 5 === 0 ? 15 : 4);                 // за первое прохождение
export const passedGems = (maxLevel) => { let n = 0; for (let L = 1; L < maxLevel; L++) n += levelGems(L); return n; };
export const REPEAT_FIT = 60; // образ события уже есть — вместо него кристаллы
export const DAILY_GEMS = [2, 2, 3, 3, 4, 5, 15];
export const MISS_GEMS = 4;
const WEEK_PRICE = { epic: 130, legend: 250, mythic: 450 };
export const nice = (v) => { const k = Math.pow(10, Math.max(1, Math.floor(Math.log10(v)) - 1)); return Math.round(v / k) * k; };
export const streetPrice = (mul) => nice(500 * mul);
export const NEON_PRICE = 30, NEON10_PRICE = 270;
// десять неоновых сразу: дешевле, и хотя бы одна пушка будет эпической или выше
export function rollNeon10(pity, mul, r = Math.random) {
  const a = []; for (let i = 0; i < 10; i++) { const o = rollCase('neon', pity, mul, r); pity = o.pity; a.push(o); }
  if (a.every((o) => gunById(o.gun).r === 'rare')) { const k = pickOdds({ epic: 28, legend: 10, mythic: 2 }, r), o = a[9]; o.gun = pickGun(k, r).id; o.sure10 = true; if (k !== 'epic') o.pity = 0; }
  return a;
}
// детали 🧩: из них собираешь (или усиливаешь) ту пушку, какую хочешь
export const CRAFT = { rare: 15, epic: 40, legend: 100, mythic: 200 };
export const CASE_SH = { street: 1, neon: 3 };
export const COLLECT = [{ n: 3, gems: 20 }, { n: 6, gems: 40 }, { n: 10, gems: 100 }]; // награда за коллекцию
// карты скидок: раз в день открываешь одну из трёх
export const SALE = { 20: 30, 30: 30, 40: 20, 50: 14, 70: 6 };
export const rollSale = (r = Math.random) => +pickOdds(SALE, r);
export const salePrice = (p) => Math.round(NEON_PRICE * (1 - p / 100));

// ---------------------------------------------------------------- Казино (только игровая валюта)
export const TICKET_PRICE = 12, PACK5 = 55, JP0 = 100, JP_PITY = 60; // билет на колесо; начальный банк; банк выпадет не позже 60-го вращения
// p — шанс в процентах, на колесе сектор ровно такой же ширины
export const WHEEL = [
  { p: 14, t: 'coins', k: 200, c: '#d98a12' }, { p: 10, t: 'gems', n: 5, c: '#1f8fd8' }, { p: 7, t: 'sh', n: 5, c: '#2fa35a' }, { p: 2, t: 'jp', c: '#ff2d55' },
  { p: 14, t: 'coins', k: 600, c: '#b8651a' }, { p: 8, t: 'tk', n: 2, c: '#c43a9c' }, { p: 9, t: 'gems', n: 15, c: '#1466c4' }, { p: 6, t: 'street', c: '#4a7a96' },
  { p: 10, t: 'coins', k: 200, c: '#d98a12' }, { p: 7, t: 'sh', n: 5, c: '#2fa35a' }, { p: 3, t: 'neon', c: '#7a34e0' }, { p: 10, t: 'gems', n: 5, c: '#1f8fd8' },
];
export function rollWheel(dry, r = Math.random) { // dry — вращений подряд без банка
  if (dry >= JP_PITY - 1) return 3; let k = r() * 100; for (let i = 0; i < WHEEL.length; i++) if ((k -= WHEEL[i].p) < 0) return i; return 0;
}
export const SLOT = [['🍒', 28], ['🍋', 24], ['🔔', 19], ['🧟', 14], ['💎', 9], ['7️⃣', 6]]; // символ и его шанс на барабане, %
export const SLOT_PAY = [6, 10, 14, 30, 90, 350]; // три одинаковых: во столько раз больше ставки
export const SLOT_TWO = 2;                       // ровно две вишни в любых местах
export const slotX = (a) => (a[0] === a[1] && a[1] === a[2] ? SLOT_PAY[a[0]] : a.filter((v) => v === 0).length === 2 ? SLOT_TWO : 0);
export function rollSlot(r = Math.random) { const one = () => { let k = r() * 100; for (let i = 0; i < 6; i++) if ((k -= SLOT[i][1]) < 0) return i; return 0; }; const a = [one(), one(), one()]; return { a, x: slotX(a) }; }
export const slotStakes = (mul) => [50, 200, 1000].map((v) => nice(v * mul));
// стиралка: три одинаковых — приз. k — монеты в долях цены
export const SCRATCH = [
  { p: 49, t: '' }, { p: 20, t: 'coins', k: 1, i: '🪙' }, { p: 12, t: 'coins', k: 3, i: '💰' }, { p: 8, t: 'sh', n: 4, i: '🧩' }, { p: 6, t: 'gems', n: 5, i: '💎' }, { p: 4, t: 'tk', n: 1, i: '🎟️' }, { p: 1, t: 'gems', n: 25, i: '👑' },
];
export const SCRATCH_MAX = 10, scratchPrice = (mul) => nice(150 * mul);
export function rollScratch(r = Math.random) {
  let k = r() * 100, w = 0; for (let i = 0; i < SCRATCH.length; i++) if ((k -= SCRATCH[i].p) < 0) { w = i; break; }
  const pool = []; for (let i = 1; i < SCRATCH.length; i++) if (i !== w) pool.push(i, i); // чужих символов не больше двух, чтобы не было ложной тройки
  const mix = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  mix(pool); const cells = mix(w ? [w, w, w, ...pool.slice(0, 6)] : pool.slice(0, 9)); return { w, cells };
}

// ---------------------------------------------------------------- События: каждую неделю своё, в праздники — праздничное
export const EVENTS = {
  ny: { n: 'Новый год в Polinka City', i: '🎄', tok: '❄️', tn: 'снежинки', c: '#3fb4ff', c2: '#d8262f', fit: 'snow', big: true, t: 'В городе пошёл снег. Копи снежинки в боях и забери образ Снегурочки!' },
  gold: { n: 'Золотая лихорадка', i: '🤠', tok: '⛏️', tn: 'кирки', c: '#f0a020', c2: '#7a3d0c', fit: 'sheriff', t: 'Под городом нашли золото. Копи кирки в боях, главный приз — образ Шерифа.' },
  toxic: { n: 'Токсичная неделя', i: '☢️', tok: '🧪', tn: 'пробирки', c: '#7be02a', c2: '#1d5a2a', fit: 'chem', t: 'Лаборатория зовёт на помощь. Копи пробирки в боях, главный приз — образ Химика.' },
  moon: { n: 'Кровавая луна', i: '🌕', tok: '🦇', tn: 'летучие мыши', c: '#e0304a', c2: '#3a0a24', fit: 'vamp', t: 'Ночь длиною в неделю. Лови летучих мышей в боях, главный приз — образ Вампирши.' },
  beach: { n: 'Пляжная вечеринка', i: '🏝️', tok: '🐚', tn: 'ракушки', c: '#18c4c0', c2: '#e8743a', fit: 'surf', t: 'Зомби тоже хотят на море. Копи ракушки в боях, главный приз — образ Сёрферши.' },
};
const WEEK_EV = ['gold', 'toxic', 'moon', 'beach'];
export function eventOf(day) { // day — номер дня; возвращает событие, его ключ и сколько дней осталось
  const at = (d) => { const q = new Date(d * 864e5), m = q.getUTCMonth(), n = q.getUTCDate(); return m === 11 && n >= 20 ? q.getUTCFullYear() : m === 0 && n <= 10 ? q.getUTCFullYear() - 1 : 0; };
  const y = at(day); let left = 1;
  if (y) { while (at(day + left)) left++; return { id: 'ny', key: 'ny' + y, left, ...EVENTS.ny }; }
  const w = weekOf(day), id = WEEK_EV[((w % 4) + 4) % 4]; while (left < weekLeft(day) && !at(day + left)) left++;
  return { id, key: id + w, left, ...EVENTS[id] };
}
const TRACK = [[10, { t: 'coins', k: 300 }], [30, { t: 'gems', n: 5 }], [60, { t: 'tk', n: 2 }], [100, { t: 'street' }], [150, { t: 'sh', n: 10 }], [210, { t: 'gems', n: 10 }], [280, { t: 'tk', n: 4 }], [350, { t: 'neon' }], [425, { t: 'sh', n: 20 }], [500, { t: 'fit' }]];
export const trackOf = (ev) => TRACK.map(([a, r]) => ({ at: a * (ev.big ? 2 : 1), ...r, n: r.n && ev.big ? Math.round(r.n * 1.5) : r.n, id: r.t === 'fit' ? ev.fit : undefined })); // праздник длится три недели, поэтому и путь длиннее
export const EV_TASKS = [{ id: 'f', n: 'Сыграй 3 боя', g: 3 }, { id: 'c', n: 'Набери комбо ×30', g: 30 }, { id: 's', n: 'Победи на 3 звезды', g: 1 }], EV_TASK_R = 15;
export const EV_SHOP = [{ id: 'st', t: 'street', c: 40, m: 5 }, { id: 'sh', t: 'sh', n: 10, c: 50, m: 4 }, { id: 'gm', t: 'gems', n: 8, c: 60, m: 3 }, { id: 'ne', t: 'neon', c: 110, m: 2 }];
export const battleTokens = (kills, won, L) => Math.min(40, Math.floor(kills / 8) + (won ? 10 : 0) + (won && L % 5 === 0 ? 10 : 0));

export const weekOf = (day) => Math.floor((day - 4) / 7); // неделя начинается в понедельник
export const weekLeft = (day) => 7 - ((((day - 4) % 7) + 7) % 7);
// предложения дня одинаковы весь день: зависят только от даты и прогресса
export function dayOffers(day, mul, rng) {
  const r = rng(day * 97 + 5), g = pickGun(r() < 0.65 ? 'rare' : 'epic', r), gems = r() < 0.5;
  return {
    pack: { gems: 30, tk: 3 },
    gift: gems ? { gems: 5 + Math.floor(r() * 4) } : { coins: nice(180 * mul) },
    gun: g.r === 'rare' ? { id: g.id, coins: nice(2500 * mul) } : { id: g.id, gems: WEEK_PRICE.epic - 10 },
    bag: { gems: 10, coins: nice(900 * mul) },
  };
}
export function weekOffer(day, rng) {
  const w = weekOf(day), a = GUNS.filter((g) => g.r === 'legend' || g.r === 'mythic'), sh = rng(Math.floor(w / a.length) * 131 + 17);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(sh() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } // каждые 4 недели проходят все крутые пушки
  const g = a[((w % a.length) + a.length) % a.length];
  return { id: g.id, gems: WEEK_PRICE[g.r] };
}

// ---------------------------------------------------------------- Модели пушек (ствол смотрит в −z, рукоять около нуля)
const mats = {};
const P = (c, s = 60) => mats['p' + c] || (mats['p' + c] = new THREE.MeshPhongMaterial({ color: c, shininess: s, specular: 0x2c2e33 }));
const G = (c) => mats['g' + c] || (mats['g' + c] = new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(1, 1, 1, 14).rotateX(Math.PI / 2), sph = new THREE.SphereGeometry(1, 14, 10), tor = new THREE.TorusGeometry(1, 0.2, 8, 20), con = new THREE.ConeGeometry(1, 1, 10).rotateX(-Math.PI / 2), flare = new THREE.CylinderGeometry(0.5, 1, 1, 16, 1, true).rotateX(Math.PI / 2), oct = new THREE.OctahedronGeometry(1);
export function buildSkin(group, id) {
  const put = (geo, m, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.scale.set(sx, sy, sz); q.rotation.set(rx, ry, rz); q.castShadow = true; group.add(q); return q; };
  const b = (sx, sy, sz, m, x, y, z, rx, ry, rz) => put(box, m, x, y, z, sx, sy, sz, rx, ry, rz);
  const c = (r, len, m, x, y, z) => put(cyl, m, x, y, z, r, r, len);
  const s = (r, m, x, y, z) => put(sph, m, x, y, z, r, r, r);
  const ring = (r, m, x, y, z, k = 1) => put(tor, m, x, y, z, r, r, r * k);
  const cone = (r, len, m, x, y, z, rx, ry, rz) => put(con, m, x, y, z, r, r, len, rx, ry, rz);
  const dark = P(0x1a1c22), steel = P(0x9aa4b2, 90), gold = P(0xf2b632, 100), white = P(0xf4f4f8, 80);
  const grip = (m = dark) => b(0.06, 0.2, 0.08, m, 0, -0.13, 0.04, -0.35);
  if (id === 'confetti') {
    const pink = P(0xff5fb8), dots = [0xffe14a, 0x5ad1ff, 0x8dff6a, 0xffffff];
    grip(P(0x7a3cff)); b(0.12, 0.15, 0.34, pink, 0, 0.03, -0.05); c(0.085, 0.36, pink, 0, 0.04, -0.38); put(flare, P(0xffe14a), 0, 0.04, -0.66, 0.17, 0.17, 0.24, 0, Math.PI, 0); ring(0.165, white, 0, 0.04, -0.77);
    for (let i = 0; i < 12; i++) { const a = i * 2.4; s(0.022, G(dots[i % 4]), Math.cos(a) * 0.086, 0.04 + Math.sin(a) * 0.086, -0.24 - (i / 12) * 0.28); }
    c(0.1, 0.13, P(0x7a3cff), 0, -0.12, -0.18); for (let i = 0; i < 5; i++) cone(0.02, 0.1, G(dots[i % 4]), Math.cos(i * 1.26) * 0.07, 0.04 + Math.sin(i * 1.26) * 0.07, -0.76);
    return 0.62;
  }
  if (id === 'ice') {
    const ice = P(0x9fe2ff, 120), deep = P(0x2f7fd0, 100);
    grip(deep); b(0.1, 0.14, 0.4, deep, 0, 0.03, -0.06); b(0.104, 0.05, 0.36, white, 0, 0.09, -0.06); c(0.045, 0.5, ice, 0, 0.04, -0.5); put(oct, G(0xc8f4ff), 0, 0.04, -0.82, 0.075, 0.075, 0.17);
    for (let i = 0; i < 6; i++) { const a = i * 1.05; cone(0.032, 0.19, ice, Math.cos(a) * 0.07, 0.04 + Math.sin(a) * 0.07, -0.66, Math.sin(a) * 0.45, -Math.cos(a) * 0.45, 0); }
    for (let i = 0; i < 4; i++) put(oct, i % 2 ? ice : G(0xc8f4ff), 0, 0.17 + (i % 2) * 0.03, 0.06 - i * 0.1, 0.03, 0.08 + (i % 2) * 0.03, 0.035); b(0.06, 0.1, 0.22, deep, 0, 0, 0.24, -0.1);
    return 0.72;
  }
  if (id === 'piggy') {
    const pig = P(0xff9fbd, 50), dk = P(0xe8708f, 50);
    grip(dk); put(sph, pig, 0, 0.03, -0.12, 0.15, 0.15, 0.24); c(0.085, 0.09, dk, 0, 0.03, -0.37); for (const x of [-0.032, 0.032]) s(0.018, dark, x, 0.035, -0.415);
    c(0.032, 0.3, gold, 0, -0.03, -0.52); ring(0.045, gold, 0, -0.03, -0.66); for (const x of [-0.075, 0.075]) { cone(0.045, 0.1, dk, x, 0.18, -0.2, 1.35, 0, 0); s(0.022, dark, x * 1.25, 0.09, -0.29); }
    b(0.09, 0.014, 0.02, dark, 0, 0.183, -0.06); const m = put(cyl, gold, 0, 0.24, -0.06, 0.075, 0.075, 0.016); m.rotation.y = Math.PI / 2; ring(0.035, dk, 0, 0.06, 0.13); for (const x of [-0.08, 0.08]) for (const z of [-0.22, -0.02]) b(0.045, 0.07, 0.05, dk, x, -0.13, z);
    return 0.6;
  }
  if (id === 'toxic') {
    const gr = P(0x2f5a34), gl = G(0x9dff3a), yl = P(0xf2d21f);
    grip(); b(0.1, 0.13, 0.48, gr, 0, 0.02, -0.08); s(0.105, gl, 0, 0.16, -0.02); ring(0.108, dark, 0, 0.16, -0.02); c(0.05, 0.05, dark, 0, 0.16, 0.1); b(0.06, 0.12, 0.24, dark, 0, 0, 0.26, -0.08);
    for (const x of [-0.045, 0.045]) { c(0.03, 0.46, dark, x, 0.04, -0.52); for (let i = 0; i < 3; i++) ring(0.036, gl, x, 0.04, -0.4 - i * 0.12, 0.8); c(0.036, 0.05, yl, x, 0.04, -0.76); }
    for (let i = 0; i < 4; i++) b(0.104, 0.03, 0.045, i % 2 ? dark : yl, 0, -0.04, -0.14 - i * 0.045); c(0.045, 0.2, gl, 0, -0.11, -0.2);
    return 0.72;
  }
  if (id === 'ricochet') {
    const or = P(0xff7a1f, 80), gl = G(0xffc04a);
    grip(P(0x5a3320)); b(0.09, 0.15, 0.3, dark, 0, 0.03, -0.03); c(0.1, 0.17, or, 0, 0.02, -0.2); for (let i = 0; i < 6; i++) { const a = i * 1.047; c(0.022, 0.175, gl, Math.cos(a) * 0.062, 0.02 + Math.sin(a) * 0.062, -0.2); }
    c(0.036, 0.46, steel, 0, 0.06, -0.5); b(0.03, 0.05, 0.42, or, 0, 0.12, -0.46); for (let i = 0; i < 3; i++) { ring(0.095 - i * 0.012, or, 0, 0.06, -0.42 - i * 0.13, 0.35); ring(0.066, gl, 0, 0.06, -0.42 - i * 0.13, 0.4); } b(0.03, 0.07, 0.04, or, 0, 0.13, 0.12, -0.5);
    return 0.72;
  }
  if (id === 'twins') {
    for (const x of [-0.1, 0.1]) { b(0.075, 0.1, 0.46, white, x, 0.05, -0.18); b(0.078, 0.03, 0.4, gold, x, 0.0, -0.16); c(0.022, 0.16, gold, x, 0.055, -0.46); ring(0.03, G(0xff4a5e), x, 0.055, -0.52); b(0.065, 0.22, 0.1, P(0xc42a48), x, -0.12, 0.02, -0.25); put(oct, G(0xff4a5e), x + Math.sign(x) * 0.04, 0.05, -0.12, 0.012, 0.03, 0.03); b(0.02, 0.03, 0.03, gold, x, 0.115, -0.36); }
    b(0.14, 0.03, 0.08, gold, 0, 0.04, -0.06);
    return 0.52;
  }
  if (id === 'tesla') {
    const bl = P(0x24356e, 80), cop = P(0xd0783a, 100), gl = G(0xa8d0ff);
    grip(); b(0.11, 0.15, 0.4, bl, 0, 0.02, -0.04); b(0.114, 0.03, 0.3, gl, 0, 0.03, -0.05); b(0.06, 0.13, 0.24, dark, 0, -0.01, 0.26, -0.08); c(0.03, 0.56, dark, 0, 0.04, -0.5);
    for (let i = 0; i < 6; i++) ring(0.085 - i * 0.007, i % 2 ? cop : gl, 0, 0.04, -0.3 - i * 0.075, 0.9); s(0.07, gl, 0, 0.04, -0.82); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.52; b(0.018, 0.018, 0.2, cop, Math.cos(a) * 0.085, 0.04 + Math.sin(a) * 0.085, -0.78); }
    for (const x of [-0.04, 0.04]) { c(0.022, 0.09, cop, x, 0.15, 0.06); s(0.032, gl, x, 0.15, 0); }
    return 0.86;
  }
  if (id === 'dragon') {
    const rd = P(0xb81f22, 70), eye = G(0xffe14a), hot = G(0xff7a1a);
    grip(P(0x4a1512)); b(0.12, 0.15, 0.44, rd, 0, 0.02, -0.08); b(0.07, 0.13, 0.26, P(0x4a1512), 0, 0, 0.26, -0.1); c(0.06, 0.3, gold, 0, 0.03, -0.4);
    b(0.15, 0.075, 0.34, rd, 0, 0.115, -0.66, 0.16); b(0.12, 0.05, 0.3, rd, 0, -0.045, -0.64, -0.2); s(0.055, hot, 0, 0.03, -0.62); b(0.1, 0.05, 0.1, gold, 0, 0.155, -0.79, 0.2);
    for (const x of [-0.052, 0.052]) { s(0.024, eye, x * 1.35, 0.155, -0.58); cone(0.026, 0.22, gold, x, 0.23, -0.42, 2.6, 0, 0); for (let i = 0; i < 3; i++) { cone(0.012, 0.05, white, x, 0.06, -0.72 - i * 0.045, -1.57, 0, 0); cone(0.012, 0.045, white, x, 0, -0.68 - i * 0.045, 1.57, 0, 0); } }
    for (let i = 0; i < 4; i++) cone(0.028, 0.11 - i * 0.012, gold, 0, 0.14, -0.2 + i * 0.1, 1.9, 0, 0);
    return 0.82;
  }
  if (id === 'rail') {
    const tl = P(0x1f6f78, 80), gl = G(0x5cfff0);
    grip(); b(0.09, 0.14, 0.44, white, 0, 0.02, -0.04); b(0.094, 0.04, 0.4, tl, 0, -0.02, -0.04); b(0.06, 0.15, 0.3, white, 0, -0.02, 0.3, -0.06); b(0.062, 0.03, 0.26, gl, 0, 0.0, 0.3, -0.06);
    for (const y of [0.1, -0.03]) b(0.07, 0.045, 0.86, white, 0, y, -0.66); b(0.03, 0.05, 0.84, gl, 0, 0.035, -0.65); for (let i = 0; i < 4; i++) b(0.085, 0.19, 0.045, tl, 0, 0.035, -0.36 - i * 0.2); c(0.036, 0.24, dark, 0, 0.2, -0.06); c(0.03, 0.01, gl, 0, 0.2, -0.186); b(0.03, 0.06, 0.05, dark, 0, 0.14, -0.06);
    return 1.08;
  }
  if (id === 'hole') {
    const vi = P(0x3a1f66, 90), gl = G(0xc07aff), core = G(0x08020f);
    grip(P(0x14101f)); b(0.11, 0.14, 0.38, P(0x14101f), 0, 0.02, -0.02); b(0.114, 0.025, 0.32, gl, 0, 0.05, -0.02); b(0.07, 0.13, 0.24, vi, 0, 0, 0.26, -0.1); c(0.06, 0.16, vi, 0, 0.03, -0.28);
    s(0.125, core, 0, 0.04, -0.54); put(tor, gl, 0, 0.04, -0.54, 0.17, 0.17, 0.09, 1.2, 0, 0); put(tor, G(0xff7ad0), 0, 0.04, -0.54, 0.2, 0.2, 0.06, 1.75, 0.5, 0); put(tor, gl, 0, 0.04, -0.54, 0.145, 0.145, 0.09, 0, 0.3, 0);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 1.57, x = Math.cos(a), y = Math.sin(a); b(0.035, 0.035, 0.3, vi, x * 0.16, 0.04 + y * 0.16, -0.46); cone(0.026, 0.14, gl, x * 0.14, 0.04 + y * 0.14, -0.68); }
    return 0.76;
  }
  return 0.6;
}
// кейсы: ящик с крышкой, полосами и замком
function buildCase(group, kind) {
  const neon = kind === 'neon', b = (sx, sy, sz, m, x, y, z) => { const q = new THREE.Mesh(box, m); q.scale.set(sx, sy, sz); q.position.set(x, y, z); group.add(q); };
  const body = P(neon ? 0x3b1c78 : 0x3f6a86, 80), lid = P(neon ? 0x562aa8 : 0x5488a8, 80), edge = P(neon ? 0x1a0d38 : 0x22323e), gl = neon ? G(0xff5ad8) : P(0xffc52e, 90), gl2 = neon ? G(0x5cf0ff) : P(0xffc52e, 90);
  b(1, 0.5, 1.5, body, 0, 0, 0); b(1.04, 0.26, 1.54, lid, 0, 0.39, 0); b(1.06, 0.035, 1.56, gl2, 0, 0.255, 0);
  for (const x of [-0.5, 0.5]) for (const z of [-0.75, 0.75]) b(0.12, 0.8, 0.12, edge, x, 0.13, z);
  for (const z of [-0.36, 0.36]) { b(1.08, 0.79, 0.07, gl, 0, 0.13, z); } b(0.08, 0.26, 0.26, edge, 0.53, 0.25, 0); b(0.1, 0.13, 0.13, gl2, 0.54, 0.25, 0);
}

// ---------------------------------------------------------------- Картинки пушек и кейсов: один раз снимаем 3D-модели в прозрачные PNG
const pics = {};
export function pic(id) {
  if (!pics.ready) {
    pics.ready = true; let rd = null;
    try {
      const W = 360, H = 220; rd = new THREE.WebGLRenderer({ antialias: true, alpha: true }); rd.setPixelRatio(1); rd.setSize(W, H); rd.toneMapping = THREE.ACESFilmicToneMapping; rd.toneMappingExposure = 1.25;
      const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, W / H, 0.1, 50), d1 = new THREE.DirectionalLight(0xfff2dc, 3.2), d2 = new THREE.DirectionalLight(0x9fb8ff, 1.4); d1.position.set(4, 5, -1); d2.position.set(2, -1, -5); sc.add(new THREE.HemisphereLight(0xffffff, 0x6a7080, 2), d1, d2);
      for (const k of [...GUNS.map((g) => g.id), 'street', 'neon']) {
        const g = new THREE.Group(); if (CASES[k]) buildCase(g, k); else buildSkin(g, k); sc.add(g); g.updateMatrixWorld(true);
        const bx = new THREE.Box3().setFromObject(g), o = bx.getCenter(new THREE.Vector3()), sz = bx.getSize(new THREE.Vector3()), dir = new THREE.Vector3(1, CASES[k] ? 0.5 : 0.28, CASES[k] ? 0.5 : -0.42).normalize();
        const wide = sz.z * 0.94 + sz.x * 0.4, high = sz.y + sz.x * 0.35, t = Math.tan((13 * Math.PI) / 180), dist = Math.max(high / (2 * t), wide / (2 * t * (W / H))) * 1.12 + sz.x / 2;
        cam.position.copy(o).addScaledVector(dir, dist); cam.lookAt(o); rd.render(sc, cam); pics[k] = rd.domElement.toDataURL('image/png'); sc.remove(g);
      }
    } catch (e) { console.warn('картинки пушек не нарисовались', e); }
    if (rd) { rd.dispose(); rd.forceContextLoss(); }
  }
  return pics[id] || '';
}
