// «Polinka City» — содержимое ворот: усиления и задачки. Здесь только данные и генератор, рисование — в game.js.

// Усиления. t — сколько секунд действуют, a и b — светлый и тёмный цвет ворот
export const BUFFS = {
  fire: { icon: '⚡', name: 'СКОРОСТРЕЛ', sub: 'огонь ×2', t: 10, a: '#ffe27a', b: '#e08a00' },
  dmg: { icon: '💥', name: 'УРОН ×2', sub: 'бьёт вдвое', t: 10, a: '#ffb08a', b: '#dd3a10' },
  triple: { icon: '🔱', name: 'ТРОЙНОЙ', sub: 'три пули', t: 12, a: '#9affea', b: '#009a88' },
  pierce: { icon: '🏹', name: 'НАСКВОЗЬ', sub: 'пробивает ряд', t: 12, a: '#c8ff9a', b: '#3f9a10' },
  bomb: { icon: '🧨', name: 'ВЗРЫВНЫЕ', sub: 'пули с бабахом', t: 9, a: '#ff9ab0', b: '#c8103c' },
  shield: { icon: '🛡️', name: 'ЩИТ', sub: 'держит 8 ударов', t: 0, a: '#a8dcff', b: '#1668c8' },
  freeze: { icon: '❄️', name: 'ЗАМОРОЗКА', sub: 'все замерли', t: 5, a: '#e0f8ff', b: '#38a0d8' },
  heal: { icon: '💚', name: 'ЛЕЧЕНИЕ', sub: '+40% здоровья', t: 8, a: '#a8ffb8', b: '#0c9a3c' },
  coins: { icon: '🪙', name: 'МОНЕТЫ ×2', sub: 'за каждого', t: 15, a: '#fff0a0', b: '#c89000' },
  air: { icon: '💣', name: 'АВИАУДАР', sub: 'прямо сейчас', t: 0, a: '#d8c0ff', b: '#6a30c8' },
};
export const SLOW = { icon: '🐌', name: 'ЗАТОР', t: 6 }; // штраф: оружие стреляет медленнее

// Фигуры для кодового замка: отличаются и цветом, и формой
export const SHAPES = [
  { s: '●', c: '#ff5a5a', a: '#ffb0a8', b: '#c01828' }, { s: '■', c: '#4db4ff', a: '#a8dcff', b: '#1060d0' },
  { s: '▲', c: '#5fe07a', a: '#b0ffc0', b: '#0c9038' }, { s: '★', c: '#ffd34a', a: '#fff0a0', b: '#c88a00' },
];

const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const pick = (r, a) => a[Math.floor(r() * a.length)];
export function shuffle(r, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// правильный ответ и похожие неправильные
function numOpts(r, v, n) {
  const bad = shuffle(r, [v - 1, v + 1, v - 2, v + 2, v + 3, v + 10].filter((x) => x >= 0 && x !== v)).slice(0, n - 1);
  return shuffle(r, [{ txt: String(v), ok: true }, ...bad.map((x) => ({ txt: String(x), ok: false }))]);
}
// from — с какого уровня встречается, f(r, n, L) → вопрос и варианты
const QUIZ = [
  { from: 1, f: (r, n, L) => { const m = 6 + Math.min(14, L), a = ri(r, 2, m), b = ri(r, 2, m); return { text: `${a} + ${b} = ?`, opts: numOpts(r, a + b, n) }; } },
  { from: 1, f: (r, n, L) => { const b = ri(r, 2, 6 + Math.min(9, L)), v = ri(r, 1, 9); return { text: `${b + v} − ${b} = ?`, opts: numOpts(r, v, n) }; } },
  { from: 1, f: (r, n) => { const e = pick(r, ['🧟', '🪖', '💣', '🍒']), v = ri(r, 4, 7); return { text: `Сколько? ${e.repeat(v)}`, opts: numOpts(r, v, n) }; } },
  { from: 1, f: (r, n) => { const big = r() < 0.5, set = new Set(); while (set.size < n) set.add(ri(r, 11, 98)); const a = [...set], v = big ? Math.max(...a) : Math.min(...a); return { text: big ? 'Где число БОЛЬШЕ?' : 'Где число МЕНЬШЕ?', opts: a.map((x) => ({ txt: String(x), ok: x === v })) }; } },
  { from: 8, f: (r, n) => { const d = ri(r, 2, 5), a = ri(r, 1, 6); return { text: `${a}, ${a + d}, ${a + 2 * d}, … что дальше?`, opts: numOpts(r, a + 3 * d, n) }; } },
  { from: 8, f: (r, n) => { const a = ri(r, 3, 12), v = ri(r, 2, 9); return { text: `${a} + ? = ${a + v}`, opts: numOpts(r, v, n) }; } },
  { from: 10, f: (r, n) => { const even = r() < 0.5, a = [ri(r, 5, 40) * 2 + (even ? 0 : 1)]; while (a.length < n) { const x = ri(r, 5, 40) * 2 + (even ? 1 : 0); if (!a.includes(x)) a.push(x); } const v = a[0]; return { text: even ? 'Где ЧЁТНОЕ число?' : 'Где НЕЧЁТНОЕ число?', opts: shuffle(r, a).map((x) => ({ txt: String(x), ok: x === v })) }; } },
  { from: 12, f: (r, n) => { // слово написано чужим цветом: смотреть надо на цвет
    const C = [['КРАСНЫЙ', '#ff4d4d'], ['СИНИЙ', '#4db4ff'], ['ЗЕЛЁНЫЙ', '#4fe070'], ['ЖЁЛТЫЙ', '#ffd83a']], a = shuffle(r, C.slice()).slice(0, n), k = ri(r, 0, n - 1);
    return { text: `Ищи ЦВЕТ: ${a[k][0]}`, sub: 'смотри на цвет букв, а не на слово', opts: a.map((q, i) => ({ txt: a[(i + 1) % n][0], col: q[1], ok: i === k })) }; } },
  { from: 14, f: (r, n) => { const a = ri(r, 2, 9), b = ri(r, 2, 9), v = a * b, o = shuffle(r, [v + a, v - b, v + 1, v + 10].filter((x) => x > 0 && x !== v)).slice(0, n - 1); return { text: `${a} × ${b} = ?`, opts: shuffle(r, [{ txt: String(v), ok: true }, ...o.map((x) => ({ txt: String(x), ok: false }))]) }; } },
  { from: 14, f: (r, n) => { const v = ri(r, 6, 20), ex = (x) => { const k = ri(r, 1, x - 1 > 0 ? x - 1 : 1); return r() < 0.5 ? `${x - k}+${k}` : `${x + k}−${k}`; }, o = shuffle(r, [v - 1, v + 1, v + 2, v - 2]).slice(0, n - 1); return { text: `Где получится ${v}?`, opts: shuffle(r, [{ txt: ex(v), ok: true }, ...o.map((x) => ({ txt: ex(x), ok: false }))]) }; } },
];
let lastQ = -1;
export function makeQuiz(r, L) {
  const n = L < 12 ? 2 : r() < 0.65 ? 3 : 2, list = QUIZ.filter((q) => L >= q.from); let i = Math.floor(r() * list.length);
  if (i === lastQ) i = (i + 1) % list.length; lastQ = i; // два раза подряд один и тот же вид вопроса не выпадает
  return list[i].f(r, n, L);
}
// Пример вместо готового числа: сколько бойцов дадут (или заберут) ворота
function expr(r, v) {
  const a = Math.abs(v), k = r();
  if (v < 0) { const b = ri(r, 1, 6); return `${b}−${b + a}`; }
  if (k < 0.35 && a > 3 && a % 2 === 0) return `2×${a / 2}`;
  if (k < 0.5 && a > 3 && a % 3 === 0) return `3×${a / 3}`;
  if (k < 0.65) return `${a * 2}÷2`;
  if (k < 0.82 && a > 1) { const q = ri(r, 1, a - 1); return `${q}+${a - q}`; }
  const b = ri(r, 2, 9); return `${a + b}−${b}`;
}
export function makeExpr(r, L) {
  const neg = L >= 12 && r() < 0.25, a = ri(r, 2, 5 + Math.min(3, Math.floor(L / 10))); let b = a + (r() < 0.5 ? 1 : -1) * ri(r, 1, 3); if (b < 1) b = a + 2;
  const s = neg ? -1 : 1; return { neg, opts: [a, b].map((v) => ({ val: v * s, txt: expr(r, v * s) })) };
}
