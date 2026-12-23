// =====================================================================
//  ЛЮБОВЬ ПОЛИНКИ И РУСА: кто идёт в бой, сердечко, подарки и свидания.
//  Все цифры — здесь. Подключается из game.js.
//  Сердечко усиливает только пару: в одиночку оно ничего не даёт.
// =====================================================================
export const TEAMS = [{ id: 'pol', n: 'Полинка', i: '🎀' }, { id: 'rus', n: 'Рус', i: '💪' }, { id: 'duo', n: 'Вместе', i: '💞' }];
// какой уровень надо пройти, чтобы открылся герой: сначала Полинка одна, потом приходит Рус, потом они идут вместе
export const OPEN = { rus: 10, duo: 20 }; // после первой и после второй главы
// met — какие встречи уже были: у кого герой открылся по старым правилам (раньше Рус приходил после 5-го), у того он и остаётся
export const teamOpen = (t, maxLevel, met = 0) => !OPEN[t] || maxLevel > OPEN[t] || met >= (t === 'rus' ? 1 : 2);
export const openStage = (maxLevel, met) => (teamOpen('duo', maxLevel, met) ? 2 : teamOpen('rus', maxLevel, met) ? 1 : 0);
export const LOCK_T = { rus: `Рус придёт на помощь, когда Полинка победит босса ${OPEN.rus}-го уровня`, duo: `Вместе они пойдут после босса ${OPEN.duo}-го уровня. Тогда же откроется сердечко` };
export const MEET = [null,
  { t: 'Рус с тобой!', x: `Босс повержен, и Рус дошёл до рубежа. Теперь можно играть и за него: <b>+20% здоровья</b>. Победи босса ${OPEN.duo}-го уровня, и они пойдут в бой вдвоём.`, b: '💪 Играть за Руса', team: 'rus', go: '💪 ВСТРЕТИТЬ РУСА' },
  { t: 'Теперь вместе!', x: 'Полинка и Рус идут в бой плечом к плечу, и у них появилось <b>сердечко</b>. Побеждайте вдвоём и дарите подарки: чем оно полнее, тем сильнее пара.', b: '💞 Идти вместе', team: 'duo', go: '💞 ИДТИ ВМЕСТЕ' }];
const NEED = [15, 25, 40, 60, 80, 105, 135, 170, 210]; // сколько любви нужно, чтобы перейти с уровня 1 на 2, с 2 на 3 и так далее
export const LOVE_MAX = NEED.length + 1, LOVE_FULL = NEED.reduce((a, b) => a + b, 0), LOVE_STEP = 0.03; // каждый уровень: +3% урона и +3% здоровья
export const PERK = { volley: 3, cover: 6, heal: 10 };
export const PERKS = [
  { l: PERK.volley, i: '💘', n: 'Залп сердец', t: 'раз в 14 секунд сердечки бьют 5 ближайших зомби и босса' },
  { l: PERK.cover, i: '🛡️', n: 'Прикрою!', t: 'раз за бой при 25% здоровья: +30% ❤ и щит на 3 удара' },
  { l: PERK.heal, i: '💖', n: 'Одно сердце', t: 'залп сердец ещё и лечит пару на 5%' },
];
// подарки: c — монеты (растут вместе с наградами), g — кристаллы, max — сколько раз в день
const GIFTS = [
  { id: 'hug', i: '🤗', n: 'Обняться', t: 'Бесплатно, раз в день', p: 5, max: 1 },
  { id: 'rose', i: '🌹', n: 'Букет роз', t: 'Рус дарит Полинке', p: 4, max: 2, c: 300 },
  { id: 'cafe', i: '🍩', n: 'Кофе и пончики', t: 'Полинка приносит Русу', p: 8, max: 1, c: 900 },
  { id: 'date', i: '🌇', n: 'Свидание', t: 'Закат на крыше', p: 20, max: 1, g: 25 },
];
export const loveDef = () => ({ team: 'pol', met: 0, love: { xp: 0, day: '', got: {}, w: 0 } });
export function loveNorm(s, j) {
  const num = (v) => (typeof v === 'number' && isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  s.met = Math.min(2, num(j.met)); s.team = TEAMS.some((t) => t.id === j.team) && teamOpen(j.team, s.maxLevel, s.met) ? j.team : 'pol'; // met — какие встречи уже показали
  const l = j.love && typeof j.love === 'object' ? j.love : {}; s.love = { xp: Math.min(LOVE_FULL, num(l.xp)), day: typeof l.day === 'string' ? l.day : '', got: {}, w: num(l.w) };
  if (l.got && typeof l.got === 'object') for (const g of GIFTS) if (num(l.got[g.id])) s.love.got[g.id] = Math.min(g.max, num(l.got[g.id]));
}
// уровень сердечка, сколько набрано внутри уровня и сколько нужно
export function loveAt(xp) { let l = 1, a = xp; while (l < LOVE_MAX && a >= NEED[l - 1]) a -= NEED[l++ - 1]; return { l, a, need: l < LOVE_MAX ? NEED[l - 1] : 0 }; }
export const loveLv = (xp) => loveAt(xp).l;
export const loveFill = (xp) => { const { l, a, need } = loveAt(xp); return Math.min(1, (l - 1 + (need ? a / need : 0)) / (LOVE_MAX - 1)); }; // заливка идёт вровень с силой: половина сердца — половина бонуса
export const loveBonus = (xp) => (loveLv(xp) - 1) * LOVE_STEP;
// сколько любви даёт бой вдвоём; старые лёгкие уровни почти ничего не дают, чтобы сердечко нельзя было накрутить
export function loveForRun({ won, L, stars, kills, top }) { if (!won) return kills >= 20 ? 1 : 0; if (L < top - 5) return 2; return [0, 5, 7, 10][stars] + (L % 5 === 0 ? 5 : 0); }

// ---------------------------------------------------------------- Рисуем сердце: снизу вверх заливается цветом
const PATH = 'M50 88C20 64 5 47 5 28 5 13 17 4 29 4c9 0 17 5 21 13C54 9 62 4 71 4c12 0 24 9 24 24 0 19-15 36-45 60z';
let hid = 0;
export function heartSVG(k, size, txt = '') { // k — заполнение от 0 до 1
  const id = 'lh' + hid++, y = 88 - 84 * (k > 0 ? Math.max(0.07, k) : 0);
  return `<svg class="heart" viewBox="0 0 100 92" width="${size}" height="${Math.round(size * 0.92)}"><defs><clipPath id="${id}"><rect x="0" y="${y.toFixed(1)}" width="100" height="100"/></clipPath><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8fc0"/><stop offset="1" stop-color="#ff2f6e"/></linearGradient></defs><path d="${PATH}" fill="#3a1024" fill-opacity=".85"/><path d="${PATH}" fill="url(#${id}g)" clip-path="url(#${id})"/><path d="${PATH}" fill="none" stroke="#fff" stroke-width="6"/>${txt === '' ? '' : `<text x="50" y="55" text-anchor="middle" font-size="36" fill="#fff" stroke="#6a0f34" stroke-width="7" paint-order="stroke" font-family="Russo One,sans-serif">${txt}</text>`}</svg>`;
}
export function drawHeart(cv, k) { // то же сердце на холсте — для меню между героями
  const s = cv.width / 100, x = cv.getContext('2d'), p = new Path2D(PATH); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); x.setTransform(s, 0, 0, s, 0, 4 * s);
  x.fillStyle = 'rgba(58,16,36,.85)'; x.fill(p); if (k > 0) { x.save(); x.beginPath(); x.rect(0, 88 - 84 * Math.max(0.07, k), 100, 100); x.clip(); const g = x.createLinearGradient(0, 0, 0, 90); g.addColorStop(0, '#ff8fc0'); g.addColorStop(1, '#ff2f6e'); x.fillStyle = g; x.fill(p); x.restore(); } x.lineWidth = 5; x.strokeStyle = '#fff'; x.stroke(p);
}

// ---------------------------------------------------------------- Экран «Любовь»
export function initLove(A) { // A — то, что даёт game.js: S, fmt, sfx, haptic, save, refresh, rewardMul, todayStr, msg, setTeam, base (бонусы без любви), hearts, dev
  const L = () => A.S.love, pct = (v) => Math.round(v * 100);
  function today() { const l = L(), d = A.todayStr(); if (l.day !== d) { l.day = d; l.got = {}; } return l.got; }
  const price = (g) => (g.c ? Math.round((g.c * A.rewardMul()) / 10) * 10 : 0), left = (g) => g.max - (today()[g.id] || 0);
  function add(n) { const l = L(), was = loveLv(l.xp); l.xp = Math.min(LOVE_FULL, l.xp + n); const now = loveLv(l.xp); return now > was ? now : 0; }
  const upText = (lv) => { const p = PERKS.find((q) => q.l === lv); return `💖 Сердечко: уровень ${lv}!` + (p ? ` Новое: ${p.n}` : ''); };
  return {
    hearts: () => A.hearts(),
    dot: () => teamOpen('duo', A.S.maxLevel, A.S.met) && left(GIFTS[0]) > 0 && L().xp < LOVE_FULL,
    afterRun(o) { const n = loveForRun(o); if (o.won) L().w++; const full = L().xp >= LOVE_FULL, up = add(n); return full ? '💖 Сердечко заполнено полностью' : up ? upText(up) : n ? `💞 Любовь +${n} · сердечко ${pct(loveFill(L().xp))}%` : '💞 Победите вместе, чтобы сердечко росло'; },
    html() {
      const l = L(), a = loveAt(l.xp), b = A.base(), lo = loveBonus(l.xp), duo = A.S.team === 'duo', max = !a.need;
      let h = `<div class="lvTop">${heartSVG(loveFill(l.xp), 112, a.l)}<div><b>Сердечко ${a.l} из ${LOVE_MAX}</b><div class="mbar lvb"><i style="width:${max ? 100 : (a.a / a.need) * 100}%"></i></div><small class="sys">${max ? 'Заполнено полностью' : `${a.a} / ${a.need} до следующего уровня`}</small><p class="sys">Вместе: <b>+${pct(b.dmg + lo)}%</b> урон, <b>+${pct(b.hp + lo)}%</b> здоровье${max ? '' : `<br>Дальше: +${pct(b.dmg + lo + LOVE_STEP)}% и +${pct(b.hp + lo + LOVE_STEP)}%`}</p></div></div>`;
      h += duo ? '<div class="tip sys" style="margin:9px 2px">Сейчас идут в бой вместе. Больше всего любви дают победы на новых уровнях.</div>' : '<button class="bigBtn lvGo" data-lteam="duo">💞 Идти в бой вместе</button><div class="tip sys" style="margin:9px 2px">Сердечко усиливает только пару: по одному оно не работает.</div>';
      h += '<div class="lvPk">' + PERKS.map((p) => `<div class="${a.l >= p.l ? 'on' : ''}"><span>${a.l >= p.l ? p.i : '🔒'}</span><div><b>${p.n}</b><small class="sys">${p.t}</small></div><em>${a.l >= p.l ? '✓' : '💗 ' + p.l}</em></div>`).join('') + '</div>';
      h += '<div class="sHead">Подарки <small class="sys">обновляются каждый день</small></div><div class="sGrid lvG">';
      for (const g of GIFTS) { const n = left(g), c = price(g), can = g.g ? A.S.gems >= g.g : A.S.coins >= c, done = !n || max;
        h += `<button class="sCard ${done ? 'done' : ''}" style="--rc:#ff6aa8" data-gift="${g.id}"><div class="sBig" style="height:46px;line-height:46px;font-size:38px">${g.i}</div><div><b>${g.n}</b><small class="sys">${g.t}<br>💗 +${g.p}${g.max > 1 ? ` · осталось ${n}` : ''}</small></div><div class="sBuy ${done ? 'got' : g.g || c ? (can ? '' : 'off') : 'free'}">${max ? 'Полное' : !n ? 'Завтра' : g.g ? '💎 ' + g.g : c ? '🪙 ' + A.fmt(c) : 'ОБНЯТЬ'}</div></button>`; }
      h += '</div>'; if (A.dev) h += '<button class="secbtn" style="width:100%;margin-top:12px" data-ldev="1">🛠️ Для проверки: +1 уровень (по кругу)</button>';
      return h;
    },
    click(b) {
      if (b.dataset.lteam) { A.setTeam(b.dataset.lteam); return true; }
      if (b.dataset.ldev && A.dev) { const l = L(), a = loveAt(l.xp); l.xp = a.need ? l.xp - a.a + a.need : 0; A.sfx.lvl(); A.refresh(); return true; }
      const g = GIFTS.find((q) => q.id === b.dataset.gift); if (!g) return false;
      const c = price(g); if (left(g) < 1 || L().xp >= LOVE_FULL) return true;
      if (g.g ? A.S.gems < g.g : A.S.coins < c) { A.sfx.no(); A.haptic('err'); A.msg(g.g ? 'Не хватает кристаллов 💎' : 'Не хватает монет 🪙'); return true; }
      if (g.g) A.S.gems -= g.g; else A.S.coins -= c;
      const got = today(); got[g.id] = (got[g.id] || 0) + 1; const up = add(g.p); A.save(); (up ? A.sfx.lvl : A.sfx.buy)(); A.haptic('ok'); A.msg(up ? upText(up) : `${g.i} Любовь +${g.p}`); A.hearts(); A.refresh(); return true;
    },
  };
}
