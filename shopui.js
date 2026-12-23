// =====================================================================
//  ЭКРАН МАГАЗИНА: витрина, событие, казино, кейсы, образы, пушки.
//  Шансы и цены — в shop.js, образы — в skins.js. Любая награда сначала сохраняется, а уже потом
//  крутится анимация: закрыть игру посреди вращения не страшно.
// =====================================================================
import * as THREE from 'three';
import { GUNS, RAR, MAX_STAR, CASES, ODD_N, NEON_PRICE, NEON10_PRICE, ROYAL_PRICE, casePrice, rollParty, REPEAT_FIT, CRAFT, CASE_SH, COLLECT, TICKET_PRICE, PACK5, JP0, JP_PITY, WHEEL, SLOT, SLOT_PAY, SLOT_TWO, ZS, ZM, ZR, ZS_PAY, ZS_FREE, ZS_MORE, ZS_MUL, rollZs, SCRATCH, SCRATCH_MAX, EV_TASKS, EV_TASK_R, EV_SHOP, NY_OLD, gunById, gunDmg, rollCase, rollNeon10, rollSale, salePrice, rollWheel, rollSlot, slotStakes, scratchPrice, rollScratch, eventOf, trackOf, battleTokens, levelGems, streetPrice, nice, dayOffers, weekOffer, weekOf, weekLeft, pic } from './shop.js';
import { FITS, fitById, applyFit } from './skins.js';

export const SHOP_TABS = ['shop', 'event', 'casino', 'cases', 'fits', 'guns'];
const RARM = { rare: 'Редкий', epic: 'Эпический', legend: 'Легендарный', mythic: 'Мифический' };
const plural = (n, a, b, c) => { const q = n % 100, w = n % 10; return q > 10 && q < 20 ? c : w === 1 ? a : w > 1 && w < 5 ? b : c; };
const days = (n) => (n === 1 ? 'последний день' : 'ещё ' + n + ' ' + plural(n, 'день', 'дня', 'дней'));

// новые поля сохранения и их проверка (старые сохранения просто получают значения по умолчанию)
export const shopDef = () => ({ sh: 0, tk: 0, fits: [], fit: 'classic', coll: [], cas: { d: '', w: 0, s: 0, f: 0, jp: JP0, jn: 0, b1: 0, b2: 0 }, ev: { k: '', id: '', tot: 0, bal: 0, got: [], buy: {}, d: '', f: 0, c: 0, s: 0, tg: [], v: 0 } });
export function shopNorm(s, j) {
  const num = (v) => (typeof v === 'number' && isFinite(v) ? Math.max(0, Math.floor(v)) : 0), str = (v) => (typeof v === 'string' ? v : '');
  s.sh = num(j.sh); s.tk = num(j.tk); if (Array.isArray(j.fits)) s.fits = FITS.filter((f) => f.id !== 'classic' && j.fits.includes(f.id)).map((f) => f.id);
  if (s.fits.includes(j.fit)) s.fit = j.fit; if (Array.isArray(j.coll)) s.coll = COLLECT.map((c) => c.n).filter((n) => j.coll.includes(n));
  if (j.cas && typeof j.cas === 'object') s.cas = { d: str(j.cas.d), w: num(j.cas.w), s: num(j.cas.s), f: num(j.cas.f), jp: Math.max(JP0, num(j.cas.jp)), jn: Math.min(JP_PITY - 1, num(j.cas.jn)), b1: num(j.cas.b1), b2: num(j.cas.b2) }; // b1, b2 — лучшие выигрыши на автоматах, во сколько раз больше ставки
  const e = j.ev; if (e && typeof e === 'object') { s.ev = { k: str(e.k), id: str(e.id), tot: num(e.tot), bal: num(e.bal), got: Array.isArray(e.got) ? e.got.map(num) : [], buy: {}, d: str(e.d), f: num(e.f), c: num(e.c), s: num(e.s), tg: Array.isArray(e.tg) ? e.tg.map(String) : [], v: num(e.v) }; for (const q of EV_SHOP) if (e.buy && e.buy[q.id]) s.ev.buy[q.id] = num(e.buy[q.id]); }
}

export function initShop(A) {
  const { $, sfx, tone, noise, haptic, fmt, rng, clamp } = A, S = () => A.S;
  const today = () => A.dayNum(A.todayStr()), mul = () => A.rewardMul();

  // ---------------------------------------------------------------- Состояние дня, недели и события
  function shopState() { // новый день — новые предложения, новая неделя — новая пушка недели
    const d = A.todayStr(), w = weekOf(today()), q = S().shop;
    if (q.day !== d) { q.day = d; q.sale = 0; q.got = q.got.filter((x) => x === 'week'); }
    if (q.week !== w) { q.week = w; q.got = q.got.filter((x) => x !== 'week'); }
    return q;
  }
  function cas() { const c = S().cas, d = A.todayStr(); if (c.d !== d) { c.d = d; c.w = 0; c.s = 0; c.f = 0; } return c; }
  let evC = null, evD = -1; const evNow = () => { const d = today(); if (d !== evD) { evD = d; evC = eventOf(d); } return evC; };
  function ev() {
    const E = evNow(), e = S().ev;
    if (e.k !== E.key) { // событие сменилось: заработанное, но не забранное, не пропадает
      if (e.k) { const old = trackOf({ big: e.id === 'ny', fit: '' }); let n = 0; old.forEach((r, i) => { if (e.tot >= (!e.v && e.id === 'ny' ? NY_OLD[i] : r.at) && !e.got.includes(i) && (r.t !== 'fit' || e.id)) { if (r.t === 'fit') r.id = (FITS.find((f) => f.how.ev === e.id) || {}).id; if (r.t !== 'fit' || r.id) { give(r); n++; } } }); if (n) setTimeout(() => { A.save(); A.refresh(); msg('Награды прошлого события зачислены: ' + n); }, 600); }
      S().ev = { ...shopDef().ev, k: E.key, id: E.id, v: 1 };
    } else if (!e.v) { // праздничный путь стал длиннее: что уже набрано по-старому, но не забрано, зачисляем
      e.v = 1; if (e.id === 'ny') { const tr = trackOf(E); let n = 0; NY_OLD.forEach((at, i) => { if (e.tot >= at && !e.got.includes(i)) { e.got.push(i); give(tr[i]); n++; } }); if (n) setTimeout(() => { A.save(); A.refresh(); msg('Награды, которые ты уже заработал, зачислены: ' + n); }, 600); }
    }
    const x = S().ev, d = A.todayStr(); if (x.d !== d) { x.d = d; x.f = x.c = x.s = 0; x.tg = []; } return x;
  }
  const taskOk = (e, t) => e[t.id] >= t.g && !e.tg.includes(t.id);
  function dots() {
    const q = shopState(), c = cas(), e = ev(), n = GUNS.filter((w) => S().guns[w.id]).length;
    const o = { shop: !q.got.includes('gift') || !q.sale, event: trackOf(evNow()).some((r, i) => e.tot >= r.at && !e.got.includes(i)) || EV_TASKS.some((t) => taskOk(e, t)), casino: !c.w || !c.f, guns: COLLECT.some((k) => n >= k.n && !S().coll.includes(k.n)) };
    o.any = o.shop || o.event || o.casino || o.guns; return o;
  }
  const offers = () => ({ ...dayOffers(today(), mul(), rng), week: weekOffer(today(), rng), fit: dayFit() });
  function dayFit() { const a = FITS.filter((f) => f.how.coins || f.how.gems), f = a[Math.floor(rng(today() * 53 + 9)() * a.length)], p = fitPrice(f); return { id: f.id, ...(p.gems ? { gems: Math.round(p.gems * 0.75) } : { coins: nice(p.coins * 0.75) }) }; }
  const fitPrice = (f) => (f.how.gems ? { gems: f.how.gems } : { coins: nice((f.how.coins || 0) * mul()) });
  const hasFit = (id) => id === 'classic' || S().fits.includes(id);

  // ---------------------------------------------------------------- Деньги и награды
  const price = (o) => (o.gems ? '💎 ' + fmt(o.gems) : '🪙 ' + fmt(o.coins)), canPay = (o) => (o.gems ? S().gems >= o.gems : S().coins >= o.coins);
  let msgT = 0;
  function msg(t) { const e = $('shopMsg'); e.textContent = t; e.classList.remove('hidden'); e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; clearTimeout(msgT); msgT = setTimeout(() => e.classList.add('hidden'), 1900); }
  const no = (t) => { sfx.no(); haptic('err'); msg(t); return false; };
  function pay(o) { if (!canPay(o)) return no(o.gems ? 'Не хватает 💎: их дают за новые уровни, задания и событие' : 'Не хватает 🪙: сыграй ещё уровень'); if (o.gems) S().gems -= o.gems; else S().coins -= o.coins; return true; }
  function giveGun(id) { // новая пушка, плюс звезда или кристаллы, если звёзд уже 5
    const s = S(), w = gunById(id), had = s.guns[id] || 0; if (had >= MAX_STAR) { s.gems += RAR[w.r].back; return { id, had, back: RAR[w.r].back }; }
    s.guns[id] = had + 1; if (!had && !s.gun) { s.gun = id; A.gunChanged(); } return { id, had };
  }
  function take(o) { const s = S(); s.pity = o.pity; s.coins += o.coins || 0; s.gems += o.gems || 0; if (o.gun) o.res = giveGun(o.gun); o.sh = CASE_SH[o.kind]; s.sh += o.sh; return o; }
  function takeParty(o) { for (const q of o.multi) if (q.gun) q.res = giveGun(q.gun); else give(q); o.sh = CASE_SH.party; S().sh += o.sh; return o; }
  function give(it) { // выдаёт награду и возвращает то, что показать
    const s = S(), n = it.k ? nice(it.k * mul()) : it.n || 0;
    if (it.t === 'coins') s.coins += n; else if (it.t === 'gems') s.gems += n; else if (it.t === 'sh') s.sh += n; else if (it.t === 'tk') s.tk += n;
    else if (it.t === 'fit') { if (hasFit(it.id)) { s.gems += REPEAT_FIT; return { t: 'gems', n: REPEAT_FIT, dup: it.id }; } s.fits.push(it.id); s.fit = it.id; fitSel = ''; A.fitChanged(); return { t: 'fit', id: it.id }; }
    else return { t: 'case', o: take(rollCase(it.t, s.pity, mul())) };
    return { t: it.t, n };
  }
  const ICON = { coins: '🪙', gems: '💎', sh: '🧩', tk: '🎟️', fit: '👗', jp: '🏆' };
  const NAME = { coins: 'Монеты', gems: 'Кристаллы', sh: 'Детали для сборки пушек', tk: 'Билеты на колесо удачи' };
  const icoOf = (it, h = 34) => (it.t === 'street' || it.t === 'neon' ? `<img src="${pic(it.t)}" style="height:${h}px" alt="">` : it.t === 'fit' ? `<span>${fitById(it.id).i}</span>` : `<span>${ICON[it.t]}</span>`);
  const amt = (it) => (it.k ? fmt(nice(it.k * mul())) : it.n ? '+' + it.n : it.t === 'fit' ? 'образ' : it.t === 'jp' ? 'БАНК' : 'кейс');
  function present(r, big) { // мелочь показываем строкой, крупное — на весь экран
    if (r.t === 'case') { showCase({ ...r.o, free: true }); return; }
    if (r.t === 'fit' || big) { showCase({ kind: 'item', it: r }); return; }
    sfx.buy(); haptic('ok'); msg('+' + fmt(r.n) + ' ' + ICON[r.t] + (r.dup ? ' вместо повторного образа' : ''));
  }
  const done = () => { A.save(); A.refresh(); };

  // ---------------------------------------------------------------- Окно награды: кейс трясётся, светится цветом редкости, вспышка
  let caseT = [], O = null, open = false;
  const colOf = (o) => (o.multi ? (o.multi.some((q) => q.gun) ? RAR[best(o.multi.filter((q) => q.gun))].c : '#ff5ab4') : o.gun ? RAR[gunById(o.gun).r].c : o.it ? (o.it.t === 'fit' ? RAR[fitById(o.it.id).r].c : o.it.t === 'coins' ? '#ffc52e' : o.it.t === 'sh' ? '#3ddc84' : o.it.t === 'tk' ? '#ff6ad0' : '#5fe0ff') : o.list ? RAR[best(o.list)].c : o.gems ? '#5fe0ff' : '#ffc52e');
  const ORDER = ['rare', 'epic', 'legend', 'mythic'], best = (l) => l.map((x) => gunById(x.gun).r).sort((a, b) => ORDER.indexOf(b) - ORDER.indexOf(a))[0];
  function showCase(o) {
    O = o; open = false; caseT.forEach(clearTimeout); caseT = []; const box = $('caseBox'), direct = o.kind === 'buy' || o.kind === 'item';
    box.style.setProperty('--rc', '#8fa3b8'); box.className = 'overlay'; $('caseCard').classList.add('hidden'); $('caseTap').classList.remove('hidden');
    if (direct) { reveal(); return; }
    $('caseImg').src = pic(o.kind === 'ten' ? 'neon' : o.kind); box.classList.add('shk1'); sfx.click(); const at = (ms, f) => caseT.push(setTimeout(f, ms));
    for (let i = 0; i < 7; i++) at(180 + i * 190 - i * i * 6, () => { tone(260 + i * 70, 0.09, 'square', 0.04); haptic('light'); });
    at(750, () => { box.style.setProperty('--rc', colOf(o)); box.classList.add('shk2'); tone(180, 0.9, 'sawtooth', 0.05, 900); }); at(1650, reveal);
  }
  const stars = (n) => '★'.repeat(n) + '<s>' + '★'.repeat(MAX_STAR - n) + '</s>';
  function reveal() {
    if (!O || open) return; open = true; caseT.forEach(clearTimeout); caseT = []; const o = O, s = S(), box = $('caseBox'); let h = '', top = false, btn = '';
    if (o.list) { // десять кейсов
      top = ['legend', 'mythic'].includes(best(o.list));
      h = '<div class="cName">10 кейсов</div><div class="ten">' + o.list.map((x, i) => { const w = gunById(x.gun); return `<div style="--rc:${RAR[w.r].c};animation-delay:${i * 90}ms"><img src="${pic(w.id)}" alt=""><b>${w.n}</b><small class="sys">${!x.res.had ? 'НОВАЯ' : x.res.back ? '+' + x.res.back + ' 💎' : '+1 ⭐'}</small></div>`; }).join('') + `</div><div class="cTxt sys">и ещё +${o.sh} 🧩 деталей</div>`;
      btn = `<button class="buy" data-case="ten">ЕЩЁ 10 · 💎 ${NEON10_PRICE}</button>`;
      o.list.forEach((x, i) => caseT.push(setTimeout(() => tone(520 + i * 60, 0.08, 'triangle', 0.06), i * 90)));
    } else if (o.multi) { // хлопушка: три приза в ряд
      h = '<div class="cName">ТРИ ПРИЗА!</div><div class="ten tri">' + o.multi.map((x, i) => { const w = x.gun && gunById(x.gun); return `<div style="--rc:${w ? RAR[w.r].c : colOf({ it: x })};animation-delay:${i * 260}ms">${w ? `<img src="${pic(w.id)}" alt=""><b>${w.n}</b><small class="sys">${!x.res.had ? 'НОВАЯ' : x.res.back ? '+' + x.res.back + ' 💎' : '+1 ⭐'}</small>` : `<span>${ICON[x.t]}</span><b>+${fmt(x.n)}</b><small class="sys">${{ coins: 'монеты', gems: 'кристаллы', sh: 'детали', tk: 'билет' }[x.t]}</small>`}</div>`; }).join('') + `</div><div class="cTxt sys">и ещё +${o.sh} 🧩</div>`;
      top = true; o.multi.forEach((x, i) => caseT.push(setTimeout(() => { tone(620 + i * 160, 0.12, 'triangle', 0.08); haptic('light'); }, i * 260)));
    } else if (o.gun) {
      const w = gunById(o.gun), R = RAR[w.r], n = s.guns[o.gun] || 1; top = w.r === 'legend' || w.r === 'mythic';
      h = `<div class="cRar">${R.n}</div><img src="${pic(o.gun)}" alt=""><div class="cName">${w.i} ${w.n}</div><div class="gst">${stars(n)}</div><div class="cTxt sys">${w.t(w.v(n))}</div><div class="cNew">${!o.res.had ? 'НОВАЯ ПУШКА!' : o.res.back ? 'Уже 5 звёзд: +' + o.res.back + ' 💎' : 'ПОВТОР: +1 ⭐, пушка сильнее'}</div>${o.sh ? `<div class="cTxt sys">и ещё +${o.sh} 🧩</div>` : ''}`;
      if (s.gun !== o.gun) btn = '<button class="buy pick" data-case="wear">НАДЕТЬ</button>';
    } else if (o.it && o.it.t === 'fit') {
      const f = fitById(o.it.id); top = true; const url = fitPic(f.id);
      h = `<div class="cRar">${RARM[f.r]} образ</div><img class="fp" data-fp="${f.id}" src="${url || BLANK}" alt=""><div class="cName">${f.i} ${f.n}</div><div class="cTxt sys">${f.t}</div><div class="cNew">${o.bank ? 'И БАНК: +' + o.bank + ' 💎' : 'НОВЫЙ ОБРАЗ, уже надет!'}</div>`;
    } else { const it = o.it || (o.gems ? { t: 'gems', n: o.gems } : { t: 'coins', n: o.coins }); top = !!o.bank; h = `${o.bank ? '<div class="cRar">БАНК СОРВАН!</div>' : ''}<div class="cBig">${ICON[it.t]}</div><div class="cName">+${fmt(it.n)}</div><div class="cTxt sys">${NAME[it.t]}${it.dup ? ' вместо повторного образа' : ''}</div>${o.sh ? `<div class="cTxt sys">и ещё +${o.sh} 🧩</div>` : ''}`; }
    if (!o.free && CASES[o.kind]) btn += `<button class="buy" data-case="more">ЕЩЁ · ${price(casePrice(o.kind, mul()))}</button>`;
    box.style.setProperty('--rc', colOf(o)); box.className = 'overlay open' + (top ? ' top' : ''); $('caseTap').classList.add('hidden');
    $('caseCard').innerHTML = h + '<div class="cBtns">' + btn + '<button class="buy grey" data-case="ok">ЗАБРАТЬ</button></div>'; $('caseCard').classList.remove('hidden');
    if (top) { sfx.win(); sfx.boom(); haptic('heavy'); confetti(); } else { sfx.crate(); sfx.lvl(); haptic('ok'); }
  }
  function closeCase() { O = null; caseT.forEach(clearTimeout); $('caseBox').className = 'overlay hidden'; A.refresh(); }
  $('caseBox').addEventListener('click', (e) => {
    const b = e.target.closest('[data-case]'); if (!b) { if (!open) reveal(); return; } const o = O; if (!o) return; sfx.click(); const c = b.dataset.case;
    if (c === 'wear') wearGun(o.gun); closeCase(); if (c === 'more') openCase(o.kind); if (c === 'ten') openTen();
  });
  function confetti() { const box = $('caseBox'); box.querySelectorAll('.cft').forEach((q) => q.remove()); for (let i = 0; i < 36; i++) { const q = document.createElement('i'); q.className = 'cft'; q.style.cssText = `left:${Math.random() * 100}%;background:${['#ffd34a', '#ff5fb8', '#5ad1ff', '#8dff6a', '#fff'][i % 5]};animation-delay:${Math.random() * 0.7}s;animation-duration:${1.6 + Math.random() * 1.4}s;--r:${Math.random() * 900 - 450}deg;--x:${Math.random() * 120 - 60}px`; box.append(q); setTimeout(() => q.remove(), 4000); } }

  // ---------------------------------------------------------------- Покупки
  function openCase(kind, sale) {
    const q = shopState(); if (sale && (!q.sale || q.got.includes('sale'))) return;
    if (!pay(sale ? { gems: salePrice(q.sale) } : casePrice(kind, mul()))) return; if (sale) q.got.push('sale');
    const o = kind === 'party' ? takeParty(rollParty(mul())) : take(rollCase(kind, S().pity, mul())); done(); showCase(o);
  }
  function openTen() { if (!pay({ gems: NEON10_PRICE })) return; const list = rollNeon10(S().pity, mul()).map((o) => take(o)); done(); showCase({ kind: 'ten', list, sh: list.length * CASE_SH.neon }); }
  let cards = null; // что было под остальными картами (только показать)
  function pickCard(i) { const q = shopState(); if (q.sale) return; const v = [rollSale(), rollSale(), rollSale()]; q.sale = v[i]; cards = { i, v }; sfx.crate(); haptic('medium'); done(); if (v[i] >= 50) { sfx.win(); msg('Вот это карта! −' + v[i] + '%'); } }
  function buyOffer(id) {
    const q = shopState(), o = offers(), s = S(); if (q.got.includes(id) || !o[id]) return;
    if (id === 'gift') { q.got.push(id); const r = give(o.gift.gems ? { t: 'gems', n: o.gift.gems } : { t: 'coins', n: o.gift.coins }); sfx.lvl(); done(); present(r); return; }
    if (id === 'bag') { if (!pay({ gems: o.bag.gems })) return; q.got.push(id); const r = give({ t: 'coins', n: o.bag.coins }); done(); present(r); return; }
    if (id === 'pack') { if (!pay({ gems: o.pack.gems })) return; q.got.push(id); const r = give({ t: 'tk', n: o.pack.tk }); done(); present(r); return; }
    if (id === 'fit') { if (hasFit(o.fit.id) || !pay(o.fit)) return; q.got.push(id); const r = give({ t: 'fit', id: o.fit.id }); done(); present(r); return; }
    const w = o[id]; if ((s.guns[w.id] || 0) >= MAX_STAR) return no('У этой пушки уже 5 звёзд'); if (!pay(w)) return; q.got.push(id); const res = giveGun(w.id); done(); showCase({ kind: 'buy', gun: w.id, res });
  }
  function craft(id) { const s = S(), w = gunById(id), c = CRAFT[w.r]; if ((s.guns[id] || 0) >= MAX_STAR) return; if (s.sh < c) return no('Нужно ' + c + ' 🧩, а у тебя ' + s.sh); s.sh -= c; const res = giveGun(id); done(); showCase({ kind: 'buy', gun: id, res }); }
  function wearGun(id) { S().gun = S().guns[id] ? id : ''; A.save(); A.gunChanged(); A.refresh(); }
  function claimColl(n) { const c = COLLECT.find((q) => q.n === n), s = S(); if (!c || s.coll.includes(n) || GUNS.filter((w) => s.guns[w.id]).length < n) return; s.coll.push(n); const r = give({ t: 'gems', n: c.gems }); done(); present(r, true); }
  // событие
  function claimStep(i) { const e = ev(), r = trackOf(evNow())[i]; if (!r || e.tot < r.at || e.got.includes(i)) return; e.got.push(i); const g = give(r); done(); present(g); }
  function claimTask(id) { const e = ev(), t = EV_TASKS.find((q) => q.id === id); if (!t || !taskOk(e, t)) return; e.tg.push(id); e.tot += EV_TASK_R; e.bal += EV_TASK_R; sfx.buy(); haptic('ok'); done(); msg('+' + EV_TASK_R + ' ' + evNow().tok); }
  function buyEv(id) { const e = ev(), q = EV_SHOP.find((x) => x.id === id); if (!q || (e.buy[id] || 0) >= q.m) return; if (e.bal < q.c) return no('Нужно ' + q.c + ' ' + evNow().tok + ', а у тебя ' + e.bal); e.bal -= q.c; e.buy[id] = (e.buy[id] || 0) + 1; const r = give(q); done(); present(r); }
  function afterRun(o) { // вызывается после каждого боя; возвращает строку для экрана итогов
    const E = evNow(), e = ev(), n = battleTokens(o.kills, o.won, o.L); e.tot += n; e.bal += n; e.f++; e.c = Math.max(e.c, o.combo); if (o.won && o.stars === 3) e.s++;
    const next = trackOf(E).find((r) => r.at > e.tot); return `${E.i} +${n} ${E.tok}   ·   ${next ? 'до награды ещё ' + (next.at - e.tot) : 'все награды собраны'}`;
  }

  // ---------------------------------------------------------------- Портреты образов: снимаем 3D-модель по одному кадру за раз
  const fps = {}, queue = []; let rd = null, sc = null, cam = null, unit = null, rdT = 0; const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  function fitPic(id) { if (fps[id]) return fps[id]; if (!queue.includes(id)) { queue.push(id); if (!rdT) rdT = setTimeout(shoot, 60); } return ''; }
  function shoot() {
    rdT = 0; const id = queue[0]; if (!id) return;
    try {
      if (!rd) {
        rd = new THREE.WebGLRenderer({ antialias: true, alpha: true }); rd.setPixelRatio(1); rd.setSize(240, 320); rd.toneMapping = THREE.ACESFilmicToneMapping; rd.toneMappingExposure = 1.2; sc = new THREE.Scene(); cam = new THREE.PerspectiveCamera(24, 0.75, 0.1, 20);
        const d = new THREE.DirectionalLight(0xfff0dc, 2.6), d2 = new THREE.DirectionalLight(0xffffff, 1.2); d.position.set(-2, 3, 3); d2.position.set(3, 1, 4); sc.add(new THREE.HemisphereLight(0xffffff, 0x9a8a80, 1.7), d, d2); unit = A.makeHero(); if (!unit) throw new Error('нет модели'); sc.add(unit.g); unit.mixer.update(0.4);
      }
      applyFit(unit, id, 1024); unit.g.rotation.y = -0.18; if (unit.wings) for (const [w, s] of unit.wings) w.rotation.y = s * 0.3; const wide = /wings|bat/.test(fitById(id).acc.join()); cam.position.set(0, 1.62, wide ? 3.9 : 3.1); cam.lookAt(0, wide ? 1.42 : 1.44, 0); rd.render(sc, cam); fps[id] = rd.domElement.toDataURL('image/png'); queue.shift();
      document.querySelectorAll('[data-fp="' + id + '"]').forEach((q) => { q.src = fps[id]; });
    } catch (e) { console.warn('портрет образа не нарисовался', e); queue.length = 0; }
    if (queue.length) rdT = setTimeout(shoot, 40); else if (rd) { applyFit(unit, 'classic'); rd.dispose(); rd.forceContextLoss(); rd = unit = null; }
  }
  const fpImg = (id, cls = 'fp') => `<img class="${cls}" data-fp="${id}" src="${fitPic(id) || BLANK}" alt="">`;

  // ---------------------------------------------------------------- Витрина
  const DONE = '<div class="sBuy got">КУПЛЕНО</div>', btnOf = (p, t) => `<div class="sBuy ${canPay(p) ? '' : 'off'}">${t || price(p)}</div>`;
  const plate = (o, c, col, body, foot, cls = '') => `<button class="sCard ${cls} ${o ? 'done' : ''}" style="--rc:${col}" ${c}>${body}${foot}</button>`;
  function evBanner(big) {
    const E = evNow(), e = ev(), tr = trackOf(E), last = tr[tr.length - 1], next = tr.find((r) => r.at > e.tot) || last, f = fitById(E.fit);
    return `<${big ? 'div' : 'button data-tab="event"'} class="evBan ${big ? 'big' : ''}" style="--c1:${E.c};--c2:${E.c2}"><div class="evTx"><small class="sys">СОБЫТИЕ · ${days(E.left)}</small><b>${E.i} ${E.n}</b>${big ? `<p class="sys">${E.t}</p>` : `<p class="sys">Главный приз: образ «${f.n}»</p>`}<div class="mbar"><i style="width:${Math.min(100, (e.tot / next.at) * 100)}%"></i></div><small class="sys">${E.tok} ${e.tot} / ${next.at} ${e.tot >= last.at ? '· путь пройден!' : 'до награды'}</small></div>${fpImg(E.fit, 'evFit')}<span class="evDeco">${E.tok}</span></${big ? 'div' : 'button'}>`;
  }
  function frontHTML() {
    const q = shopState(), o = offers(), s = S(), got = (id) => q.got.includes(id), wd = weekLeft(today()), f = fitById(o.fit.id), own = hasFit(f.id);
    const gun = (id, cls) => { const w = gunById(o[id].id), n = s.guns[w.id] || 0, mx = n >= MAX_STAR; return plate(got(id), `data-offer="${id}"`, RAR[w.r].c, `<em>${RAR[w.r].n}</em><img src="${pic(w.id)}" alt=""><div><b>${w.i} ${w.n}</b><small class="sys">${w.t(w.v(Math.min(MAX_STAR, n + 1)))}</small>${n ? '<div class="gst">' + stars(n) + '</div>' : ''}</div>`, got(id) ? DONE : mx ? '<div class="sBuy got">МАКС. ЗВЁЗД</div>' : btnOf(o[id]), cls); };
    const cardsBox = !q.sale ? `<div class="cards"><div><b>🃏 Карта скидок</b><small class="sys">Вытяни одну: скидка на неоновый кейс сегодня, от 20% до 70%</small></div><div class="row3">${[0, 1, 2].map((i) => `<button data-card="${i}"><span>?</span></button>`).join('')}</div></div>`
      : `<div class="cards"><div><b>🃏 Твоя скидка: −${q.sale}%</b><small class="sys">${got('sale') ? 'Использована. Завтра новые карты' : 'На один неоновый кейс, до конца дня'}</small></div>${cards ? `<div class="row3 sm">${cards.v.map((v, i) => `<div class="${i === cards.i ? 'me' : ''}">−${v}%</div>`).join('')}</div>` : ''}${got('sale') ? '' : `<button class="saleBtn" data-sale="1"><img src="${pic('neon')}" alt=""><span>Неоновый кейс <s>30</s></span><div class="sBuy ${s.gems >= salePrice(q.sale) ? '' : 'off'}">💎 ${salePrice(q.sale)}</div></button>`}</div>`;
    return evBanner() + `<div class="sHead"><span>🎁 Каждый день</span><small class="sys">⏳ <span id="shopLeft">${leftTxt()}</span></small></div>
      <button class="gift ${got('gift') ? 'done' : ''}" data-offer="gift"><span>🎁</span><div><b>Подарок дня</b><small class="sys">${o.gift.gems ? o.gift.gems + ' ' + plural(o.gift.gems, 'кристалл', 'кристалла', 'кристаллов') : fmt(o.gift.coins) + ' монет'}</small></div>${got('gift') ? '<div class="sBuy got">ЗАВТРА ЕЩЁ</div>' : '<div class="sBuy free">ЗАБРАТЬ</div>'}</button>${cardsBox}
      <div class="quick"><button data-tab="casino"><span>🎡</span>Колесо${cas().w ? '' : '<i>бесплатно</i>'}</button><button data-tab="cases"><span>📦</span>Кейсы</button><button data-tab="guns"><span>🧩</span>Сборка<i class="g">${s.sh}</i></button></div>
      <div class="sHead"><span>🔥 Предложения дня</span></div><div class="sGrid">${gun('gun', '')}
      ${plate(got('fit') || own, 'data-offer="fit"', RAR[f.r].c, `<em class="red">−25%</em>${fpImg(f.id)}<div><b>${f.i} ${f.n}</b><small class="sys">Образ дня</small></div>`, got('fit') || own ? '<div class="sBuy got">УЖЕ ТВОЙ</div>' : btnOf(o.fit))}
      ${plate(got('bag'), 'data-offer="bag"', '#ffc52e', `<div class="sBig">💰</div><div><b>Мешок монет</b><small class="sys">${fmt(o.bag.coins)} монет</small></div>`, got('bag') ? DONE : btnOf({ gems: o.bag.gems }))}
      ${plate(got('pack'), 'data-offer="pack"', '#ff6ad0', `<div class="sBig">🎟️</div><div><b>${o.pack.tk} билета</b><small class="sys">На колесо удачи, вместо ${o.pack.tk * TICKET_PRICE} 💎</small></div>`, got('pack') ? DONE : btnOf({ gems: o.pack.gems }))}</div>
      <div class="sHead"><span>👑 Пушка недели</span><small class="sys">⏳ ${days(wd)}</small></div>${gun('week', 'wide')}`;
  }
  function leftTxt() { const n = new Date(), e = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1), m = Math.max(1, Math.ceil((e - n) / 6e4)); return m >= 60 ? Math.floor(m / 60) + ' ч ' + (m % 60) + ' мин' : m + ' мин'; }

  // ---------------------------------------------------------------- Событие
  function eventHTML() {
    const E = evNow(), e = ev(), tr = trackOf(E);
    return evBanner(true) + `<div class="evBal sys"><span>${E.tok} <b>${fmt(e.bal)}</b> можно потратить</span><span>всего собрано <b>${fmt(e.tot)}</b></span></div>
      <div class="sHead"><span>🏁 Путь наград</span><small class="sys">листай вбок</small></div><div class="trk" id="trk">${tr.map((r, i) => { const ok = e.tot >= r.at, g = e.got.includes(i); return `<button class="${g ? 'got' : ok ? 'ok' : ''} ${r.t === 'fit' ? 'main' : ''}" data-step="${i}"><div class="ti">${g ? '<span>✅</span>' : r.t === 'fit' ? fpImg(r.id) : icoOf(r, 40)}</div><b>${r.t === 'fit' ? fitById(r.id).n : amt(r)}</b><small class="sys">${g ? 'забрано' : ok ? 'ЗАБРАТЬ' : E.tok + ' ' + r.at}</small></button>`; }).join('')}</div>
      <div class="sHead"><span>📋 Задания события</span><small class="sys">каждый день новые</small></div>${EV_TASKS.map((t) => { const v = Math.min(t.g, e[t.id]), g = e.tg.includes(t.id); return `<div class="upg"><div class="uInfo"><div class="uName" style="font-size:14px">${t.n}</div><div class="mbar"><i style="width:${(v / t.g) * 100}%"></i></div><div class="uVal sys">${v} / ${t.g}</div></div><button class="buy ${g ? 'sel' : v >= t.g ? '' : 'off'}" ${g ? 'disabled' : ''} data-task="${t.id}">${g ? 'ГОТОВО' : '+' + EV_TASK_R + ' ' + E.tok}</button></div>`; }).join('')}
      <div class="sHead"><span>🛍️ Обмен</span><small class="sys">только до конца события</small></div><div class="sGrid four">${EV_SHOP.map((q) => { const n = q.m - (e.buy[q.id] || 0); return `<button class="sCard ${n ? '' : 'done'}" style="--rc:${E.c}" data-evbuy="${q.id}"><div class="ti">${icoOf(q, 52)}</div><div><b>${q.t === 'street' ? 'Уличный кейс' : q.t === 'neon' ? 'Неоновый кейс' : q.n + (q.t === 'sh' ? ' деталей' : ' кристаллов')}</b><small class="sys">осталось ${n}</small></div><div class="sBuy ${n && e.bal >= q.c ? '' : 'off'}">${E.tok} ${q.c}</div></button>`; }).join('')}</div>
      <div class="tip sys" style="margin-top:14px">${E.tok} дают за каждый бой: 1 за 8 убитых зомби, +10 за победу, ещё +10 за главного босса, не больше 40 за бой. Когда событие кончится, ${E.tn} сгорят, а незабранные награды пути зачислятся сами.</div>`;
  }

  // ---------------------------------------------------------------- Казино
  let sub = 'wheel', busy = false, wAng = 0, stake = 0, slotLast = [5, 5, 5], slotTxt = '', dbl = null, scr = null, onLeave = null;
  let zG = [0, 0, 4, 1, 4, 4, 5, 3, 7, 6, 4, 4, 5, 4, 4, 1, 1, 2, 2, 5], zHit = [], zTxt = '', odd = false, hintN = 0;
  // ---- надписи под автоматами: только правда, из правил и из сохранения игрока
  function hints() {
    const c = cas();
    if (sub === 'wheel') return ['Каждый день одно вращение бесплатно', 'Поймай 🏆 и забери весь банк', 'Каждое вращение добавляет в банк 1 💎'];
    if (sub === 'slot') return ['Две 🍒 в любых местах удваивают ставку', `Три семёрки дают ×${SLOT_PAY[5]}`, 'После выигрыша можно рискнуть и удвоить', c.b1 ? `🏆 Твой рекорд здесь: ×${c.b1}` : 'Поставь свой первый рекорд'];
    if (sub === 'zs') return ['Играют все одинаковые картинки сразу', 'Чем больше одинаковых на экране, тем крупнее выигрыш', `Три 🌕 где угодно: ${ZS_FREE} бесплатных вращений`, '🎀 Полинки заменяет любую картинку, кроме 🌕', `В бонусе все выигрыши ×${ZS_MUL}`, c.b2 ? `🏆 Твой рекорд здесь: ×${c.b2}` : 'Поставь свой первый рекорд'];
    const n = Math.max(0, SCRATCH_MAX - c.s); return ['Каждый день одна карта бесплатно', 'Три 👑 дают 25 кристаллов', `Сегодня осталось карт за монеты: ${n}`];
  }
  const hintBox = () => { const a = hints(); return `<div class="casHint" id="casHint">${a[hintN % a.length]}</div>`; };
  setInterval(() => { const e = $('casHint'); if (!e || !e.offsetParent) return; const a = hints(); hintN++; e.textContent = a[hintN % a.length]; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; }, 4200);
  function oddsBox() { // проценты не лезут в глаза, но открываются одним нажатием
    const b = `<button class="oddBtn sys" data-odds="1">${odd ? 'Скрыть шансы' : 'ⓘ Шансы'}</button>`; if (!odd) return b;
    const list = sub === 'wheel' ? wheelOdds() : sub === 'slot' ? SLOT.map((q) => `<span>${q[0]} ${q[1]}%</span>`).join('') : sub === 'zs' ? ZS.map((q, i) => `<span>${q[0]} ${ZSHARE[i]}%</span>`).join('') : SCRATCH.map((q, i) => `<span>${i ? q.i + ' ' + scrName(i) : 'пусто'}: <b>${q.p}%</b></span>`).join('');
    return b + `<div class="oddL sys">${list}</div>`;
  }
  const zMul = (v) => '×' + String(v / 10).replace('.', ',');
  const ZSHARE = [19.9, 18.8, 17.7, 15.5, 13.2, 8.8, 2.1, 4]; // доля картинок на экране, %, замер
  const zCell = (v, on) => `<span class="z${v}${on ? ' hit' : ''}"><i>${ZS[v][0]}</i></span>`;
  const zOn = (hits) => { const m = new Set(); for (const h of hits) for (const c of h.cells) m.add(c); return m; };
  const zList = (hits) => hits.map((h) => ZS[h.s][0] + '×' + h.n).join(' '), ROWS = Array.from({ length: ZR }, (_, i) => i);
  // линии выигрыша: простые, по одной клетке на барабан; их столько, чтобы через каждую сыгравшую картинку прошла хотя бы одна
  const zSvg = (hits) => { let o = '', w = 0; for (const h of hits) {
    const by = [0, 1, 2, 3, 4].map((c) => h.cells.filter((v) => Math.floor(v / ZR) === c)).filter((q) => q.length), n = Math.max(...by.map((q) => q.length));
    for (let k = 0; k < n; k++) o += `<polyline points="${by.map((q) => { const v = q[n < 2 ? 0 : Math.round((k * (q.length - 1)) / (n - 1))]; return (Math.floor(v / ZR) * 20 + 10) + ',' + ((v % ZR) * 20 + 10 + (k - (n - 1) / 2) * 2).toFixed(1); }).join(' ')}" style="stroke:${['#ffe14a', '#5ad1ff', '#ff6ad0', '#8dff6a', '#ff9a3a'][w++ % 5]}"/>`; // сдвиг, чтобы линии в одной клетке шли рядом, а не сливались
  } return o; };
  function zsHTML() {
    const st = slotStakes(mul()), s = S(), on = zOn(zHit);
    return `<div class="casBox slot zs"><div class="jpot"><small class="sys">13 И БОЛЬШЕ 👑</small><b>🪙 ${fmt((ZS_PAY[5][3] / 10) * st[stake])}</b></div><div class="bulbs">${'<i></i>'.repeat(9)}</div><div class="zpar" id="zPar"></div>
      <div class="zreels ${on.size ? 'show' : ''}" id="zR">${[0, 1, 2, 3, 4].map((c) => `<div class="zr"><div class="zst">${ROWS.map((r) => zCell(zG[c * ZR + r], on.has(c * ZR + r))).join('')}</div></div>`).join('')}<svg class="zln" id="zSvg" viewBox="0 0 100 80" preserveAspectRatio="none">${zSvg(zHit)}</svg><div class="zfx" id="zFx"></div></div><div class="slotTx" id="slotTx">${zTxt || 'Собери побольше одинаковых'}</div>
      <div class="stk">${st.map((v, i) => `<button class="${i === stake ? 'on' : ''}" data-stake="${i}">🪙 ${fmt(v)}</button>`).join('')}</div><button class="bigBtn ${s.coins >= st[stake] ? '' : 'off'}" id="zBtn" data-zs="1">КРУТИТЬ · 🪙 ${fmt(st[stake])}</button></div>${hintBox()}
      <div class="oddT">Сколько одинаковых сыграло</div><div class="payZ sys"><div class="hd"><i></i><b>7–8</b><b>9–10</b><b>11–12</b><b>13+</b></div>${ZS_PAY.map((p, i) => [p, i]).reverse().map(([p, i]) => `<div><i>${ZS[i][0]}</i>${p.map((v) => `<b>${zMul(v)}</b>`).join('')}</div>`).join('')}</div><div class="payX sys"><div><i>🧟🧟🧟</i>от 9 одинаковых играют где угодно, а 7 и 8 — если стоят на соседних барабанах, начиная с левого</div><div><i>🎀</i>заменяет любую картинку, кроме 🌕</div><div><i>🌕🌕🌕</i>${ZS_FREE} вращений бесплатно, всё ×${ZS_MUL}</div></div>${oddsBox()}`;
  }
  // ---- украшения слота: двигаются только сдвигом и прозрачностью, чтобы телефон не тормозил
  const zPop = (h, ms) => { const f = $('zFx'); if (!f) return; const e = document.createElement('div'); e.className = 'zpop'; e.innerHTML = h; f.append(e); setTimeout(() => e.classList.add('out'), ms); setTimeout(() => e.remove(), ms + 320); return e; };
  function zCoins(cells) { // из сыгравших картинок вылетают монеты
    const f = $('zFx'); if (!f) return; const a = [...cells], k = Math.max(1, Math.ceil(a.length / 12)); a.filter((_, i) => i % k === 0).forEach((c, i) => { const e = document.createElement('i'), col = Math.floor(c / ZR), row = c % ZR; e.className = 'fly'; e.textContent = '🪙'; e.style.cssText = `left:${col * 20 + 10}%;top:${row * 25 + 12}%;--x:${(2 - col) * 34 + (Math.random() * 40 - 20)}px;--y:${(ZR - row) * 50}px;animation-delay:${i * 45}ms;font-style:normal`; f.append(e); setTimeout(() => e.remove(), 1100 + i * 45); });
  }
  function zCount(el, to, ms) { const t0 = performance.now(), step = () => { if (!el || !el.isConnected) return; const k = Math.min(1, (performance.now() - t0) / ms); el.textContent = '🪙 ' + fmt(Math.round(to * (1 - Math.pow(1 - k, 2)))); if (k < 1) requestAnimationFrame(step); }; step(); }
  function spinZs() {
    if (busy) return; const st = slotStakes(mul())[stake], s = S(), c = cas(); if (!pay({ coins: st })) return;
    const o = rollZs(), win = Math.round(o.x * st), N = o.spins.length; s.coins += win; c.b2 = Math.max(c.b2 || 0, Math.floor(o.x)); A.save(); busy = true; A.wallet(win);
    const box = document.querySelector('.casBox.zs'), tx = $('slotTx'), zr = $('zR'), fx = $('zFx'), par = $('zPar'), btn = $('zBtn'), cols = [...document.querySelectorAll('.zst')]; let cur = zG, fin = false, sum = 0; const T = [], at = (ms, f) => T.push(setTimeout(() => { if (!fin) f(); }, ms));
    document.querySelectorAll('[data-zs],[data-stake]').forEach((b) => b.classList.add('off')); if (box) box.classList.remove('won');
    const end = () => {
      if (fin) return; fin = true; T.forEach(clearTimeout); busy = false; onLeave = null; const q = o.spins[N - 1]; zG = q.g; zHit = q.hits;
      const big = o.x >= 100 ? 'КУШ!' : o.x >= 30 ? 'МЕГАВЫИГРЫШ!' : o.x >= 10 ? 'КРУПНЫЙ ВЫИГРЫШ!' : N > 1 ? 'Бонус принёс' : 'Выигрыш', plus = win > st, l = N > 1 ? '' : ' · ' + zList(q.hits);
      zTxt = !win ? (N > 1 ? 'Бонус пустой, бывает' : 'Мимо') : plus ? `${big} <b>🪙 ${fmt(win)}</b>${l}` : `Вернулось <b>🪙 ${fmt(win)}</b>${l}`; // меньше ставки — это не выигрыш, не празднуем
      if (plus) { o.x >= 10 ? sfx.win() : sfx.lvl(); haptic(o.x >= 10 ? 'heavy' : 'ok'); } A.refresh();
      const m = document.querySelector('.casBox.zs'); if (m && plus) { m.classList.add('won'); zCoins(zOn(zHit)); if (o.x >= 10 && o.x < 30) { const e = zPop(`<b>${N > 1 ? 'БОНУС УДАЛСЯ!' : 'КРУПНЫЙ ВЫИГРЫШ!'}</b><em></em>`, 1900); if (e) zCount(e.lastChild, win, 1200); } } if (o.x >= 30) { showCase({ kind: 'item', it: { t: 'coins', n: win } }); confetti(); }
    };
    onLeave = end;
    const zombies = (n) => { while (par.querySelectorAll('i:not(.ko)').length < n) { const e = document.createElement('i'); e.textContent = '🧟'; par.append(e); } };
    const play = (i) => {
      const q = o.spins[i], free = i > 0, moons = [0, 1, 2, 3, 4].map((k) => q.g.slice(k * ZR, k * ZR + ZR).filter((v) => v === ZM).length); let t = free ? 0.45 : 0.7, seen = 0; const H = zr.querySelector('.zr').clientHeight / ZR, go = [], ln = $('zSvg'); zr.classList.remove('show'); fx.innerHTML = ''; if (ln) ln.innerHTML = '';
      tx.innerHTML = free ? `🌕 Осталось: <b>${q.left - (q.more || 0)}</b> · собрано <b>🪙 ${fmt(Math.round(sum * st))}</b>` : 'Крутим…';
      if (free) { const g = par.querySelector('u'), z = par.querySelector('i:not(.ko)'); if (g) { g.classList.remove('sh'); void g.offsetWidth; g.classList.add('sh'); } if (z) { z.classList.add('ko'); at(520, () => z.remove()); } noise(0.06, 0.09, 1500, 1); } // каждое вращение Полинка снимает одного зомби: сколько их осталось, столько и вращений
      cols.forEach((el, k) => {
        if (k) t += (free ? 0.13 : 0.22) + (seen >= 2 ? 0.55 : 0); const wait = seen >= 2, dur = t, n = Math.round(dur * 11), stop = moons[k]; seen += moons[k];
        el.innerHTML = [...q.g.slice(k * ZR, k * ZR + ZR), ...Array.from({ length: n }, () => Math.floor(Math.random() * 8)), ...cur.slice(k * ZR, k * ZR + ZR)].map((v) => zCell(v)).join('');
        el.style.transition = 'none'; el.style.transform = `translateY(${-(n + ZR) * H}px)`; go.push(() => { el.style.transition = `transform ${dur}s cubic-bezier(.2,.7,.25,1.02)`; el.style.transform = 'translateY(0)'; }); el.parentNode.classList.toggle('hot', wait);
        at(dur * 1000 - 40, () => { el.parentNode.classList.remove('hot'); tone(stop ? 880 : 260 + k * 60, stop ? 0.2 : 0.07, stop ? 'triangle' : 'square', 0.07); if (!stop) noise(0.04, 0.06, 900, 1); haptic('light'); });
      });
      void zr.offsetWidth; go.forEach((f) => f()); // раскладку считаем один раз на все барабаны
      at(t * 1000 + 90, () => {
        cur = q.g; sum += q.x; const on = zOn(q.hits); if (q.moon) q.g.forEach((v, j) => { if (v === ZM) on.add(j); }); cols.forEach((el, k) => { el.style.transition = 'none'; el.style.transform = ''; el.innerHTML = ROWS.map((r) => zCell(q.g[k * ZR + r], on.has(k * ZR + r))).join(''); }); zr.classList.toggle('show', on.size > 0);
        if (N === 1) { end(); return; }
        if (ln) ln.innerHTML = zSvg(q.hits);
        if (!i) {
          tx.innerHTML = `<b>🌕 БОНУС! ${ZS_FREE} бесплатных вращений</b>`; sfx.win(); haptic('heavy'); if (btn) { btn.dataset.zs = ''; btn.dataset.zskip = '1'; btn.classList.remove('off'); btn.textContent = 'СРАЗУ К ИТОГУ'; }
          at(800, () => { box.classList.add('free'); par.innerHTML = '<u>🔫</u>'; zombies(ZS_FREE); for (let b = 0; b < 3; b++) { const e = document.createElement('i'); e.className = 'zbat'; e.textContent = '🦇'; e.style.cssText = `font-style:normal;top:${14 + b * 26}px;animation-delay:${b * 1.6}s`; box.append(e); } zPop(`<div class="mo">🌕🌕🌕</div><b>БОНУС</b><em>${ZS_FREE} вращений · всё ×${ZS_MUL}</em>`, 1500); [392, 523, 659, 784].forEach((f, k) => tone(f, 0.14 + k * 0.1, 'triangle', 0.07)); }); at(2700, () => play(1)); return;
        }
        if (q.x) { sfx.coin(); zCoins(zOn(q.hits)); tx.innerHTML = `+<b>🪙 ${fmt(Math.round(q.x * st))}</b> · ${zList(q.hits)}${q.more ? ' и ещё вращений: ' + q.more : ''}`; } else if (q.more) { sfx.lvl(); tx.innerHTML = `<b>🌕 Ещё вращений: ${q.more}</b>`; }
        if (q.more) { zombies(q.left); zPop(`<b>+${q.more} 🌕</b>`, 800); }
        at(q.more ? 1250 : q.x ? 1100 : 260, () => (i + 1 < N ? play(i + 1) : end()));
      });
    };
    if (!cols.length || !tx || !fx || !par) { end(); return; } play(0);
  }
  function casinoHTML() {
    const c = cas(), s = S(), t = (id, n) => `<button class="${sub === id ? 'on' : ''}" data-sub="${id}">${n}</button>`; let h = `<div class="cSub">${t('wheel', '🎡 Колесо')}${t('slot', '🍒 Фрукты')}${t('zs', '🧟 Куш')}${t('scr', '🎫 Скретч')}</div>`;
    if (sub === 'wheel') h += `<div class="casBox"><div class="jpot"><small class="sys">БАНК КОЛЕСА</small><b>💎 ${c.jp}</b><small class="sys">${hasFit('fortuna') ? 'растёт с каждым вращением' : '+ образ «Леди Фортуна»'}</small></div><div class="whl"><div class="whlR" id="whlR"><canvas id="whlC" width="640" height="640"></canvas>${wheelIcons()}</div><b class="whlH">🎀</b><i class="ptr" id="whlP"></i></div>
      <button class="bigBtn ${!c.w || s.tk ? '' : 'off'}" data-spin="1">${!c.w ? 'КРУТИТЬ БЕСПЛАТНО' : 'КРУТИТЬ · 🎟️ 1'}</button><div class="tks"><span class="sys">Билеты: <b>🎟️ ${s.tk}</b></span><button class="buy" data-tk="1">+1 · 💎 ${TICKET_PRICE}</button><button class="buy" data-tk="5">+5 · 💎 ${PACK5}</button></div></div>${hintBox()}${oddsBox()}`;
    else if (sub === 'zs') h += zsHTML();
    else if (sub === 'slot') { const st = slotStakes(mul());
      h += `<div class="casBox slot"><div class="jpot"><small class="sys">КУШ ЗА ТРИ СЕМЁРКИ</small><b>🪙 ${fmt(SLOT_PAY[5] * st[stake])}</b></div><div class="bulbs">${'<i></i>'.repeat(9)}</div><div class="reels">${slotLast.map((v) => `<div class="reel"><div class="strip"><span>${SLOT[v][0]}</span></div></div>`).join('')}</div><div class="slotTx" id="slotTx">${slotTxt || 'Три одинаковых — выигрыш'}</div>${dbl ? `<div class="dbl"><small class="sys">Удвоить? Угадай цвет карты</small><div><button data-dbl="r">🔴 Красное</button><button data-dbl="b">⚫ Чёрное</button><button class="ok" data-dbl="0">Забрать</button></div></div>` : ''}
      <div class="stk">${st.map((v, i) => `<button class="${i === stake ? 'on' : ''}" data-stake="${i}">🪙 ${fmt(v)}</button>`).join('')}</div><button class="bigBtn ${s.coins >= st[stake] ? '' : 'off'}" data-slot="1">КРУТИТЬ · 🪙 ${fmt(st[stake])}</button></div>${hintBox()}
      <div class="oddT">Во сколько раз больше ставки</div><div class="payT sys">${SLOT.map((q, i) => `<span><i>${q[0]}${q[0]}${q[0]}</i><b>×${SLOT_PAY[i]}</b></span>`).reverse().join('')}<span><i>🍒🍒</i><b>×${SLOT_TWO}</b></span></div>${oddsBox()}`; }
    else { const left = SCRATCH_MAX - c.s, pr = scratchPrice(mul());
      h += `<div class="casBox scr"><div class="scrB">${(scr ? scr.cells : [1, 4, 3, 5, 6, 1, 3, 2, 4]).map((v) => `<div class="${scr && scr.done && scr.w === v ? 'win' : ''}">${SCRATCH[v].i}</div>`).join('')}<canvas id="scrC" class="${scr && scr.done ? 'hidden' : ''}" width="540" height="540"></canvas></div><div class="slotTx">${!scr ? 'Найди три одинаковых' : scr.done ? (scr.w ? 'Есть! ' + scrName(scr.w) : 'Мимо. Повезёт в следующий раз') : 'Сотри пальцем'}</div>
      ${scr && !scr.done ? '<button class="bigBtn" data-scrall="1">СТЕРЕТЬ ВСЁ</button>' : !c.f ? '<button class="bigBtn" data-scr="1">КАРТА БЕСПЛАТНО</button>' : left > 0 ? `<button class="bigBtn ${s.coins >= pr ? '' : 'off'}" data-scr="1">ЕЩЁ КАРТА · 🪙 ${fmt(pr)}</button>` : '<button class="bigBtn off" data-scr="1">НА СЕГОДНЯ ВСЁ</button>'}</div>${hintBox()}${oddsBox()}`; }
    return h;
  }
  const scrName = (i) => { const q = SCRATCH[i]; return q.t === 'coins' ? fmt(Math.round(q.k * scratchPrice(mul()))) + ' монет' : q.n + ' ' + (q.t === 'gems' ? plural(q.n, 'кристалл', 'кристалла', 'кристаллов') : q.t === 'sh' ? plural(q.n, 'деталь', 'детали', 'деталей') : 'билет'); };
  function wheelOdds() { const m = new Map(); for (const q of WHEEL) { const k = q.t + (q.k || q.n || ''); const o = m.get(k) || { q, p: 0 }; o.p += q.p; m.set(k, o); } return [...m.values()].sort((a, b) => b.p - a.p).map(({ q, p }) => `<span>${q.t === 'street' || q.t === 'neon' ? '📦 ' + (q.t === 'street' ? 'уличный' : 'неоновый') : ICON[q.t] + ' ' + (q.t === 'jp' ? 'банк' : amt(q).replace('+', ''))} — <b>${p}%</b></span>`).join(''); }
  // значки и числа — обычный текст поверх рисунка: на айфоне эмодзи, нарисованные переливающейся краской, сливались с сектором
  function wheelIcons() { let a = 0; return WHEEL.map((q) => { const m = (a + q.p / 2) * 3.6; a += q.p; return `<span class="${q.p < 5 ? 'thin' : ''}" style="transform:rotate(${m}deg)"><i>${q.t === 'jp' ? '🏆' : q.t === 'street' || q.t === 'neon' ? '📦' : ICON[q.t]}</i>${q.p < 5 ? '' : `<b>${q.k ? fmt(nice(q.k * mul())) : q.n ? '×' + q.n : 'кейс'}</b>`}</span>`; }).join(''); }
  function drawWheel(ang) { // рисунок делаем один раз, дальше колесо просто поворачивается
    const cv = $('whlC'), box = $('whlR'); if (!cv || !box) return; box.style.transform = `rotate(${ang}rad)`; if (cv.dataset.ok) return; cv.dataset.ok = 1; const x = cv.getContext('2d'), R = 320; x.clearRect(0, 0, 640, 640); x.save(); x.translate(R, R);
    const g0 = x.createRadialGradient(0, 0, 250, 0, 0, 318); g0.addColorStop(0, '#7a4a08'); g0.addColorStop(0.5, '#ffd873'); g0.addColorStop(1, '#8a5208'); x.fillStyle = g0; x.beginPath(); x.arc(0, 0, 316, 0, 7); x.fill();
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; x.fillStyle = i % 2 ? '#fff6c8' : '#ff8a2a'; x.beginPath(); x.arc(Math.cos(a) * 299, Math.sin(a) * 299, 8, 0, 7); x.fill(); }
    x.rotate(-Math.PI / 2); let a = 0;
    for (const q of WHEEL) { const w = (q.p / 100) * 6.2832; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 282, a, a + w); x.closePath(); const g = x.createRadialGradient(0, 0, 40, 0, 0, 282); g.addColorStop(0, '#0e1420'); g.addColorStop(0.35, q.c); g.addColorStop(1, q.c); x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(255,240,190,.75)'; x.lineWidth = 3; x.stroke(); a += w; }
    x.restore(); const g1 = x.createRadialGradient(R - 14, R - 16, 4, R, R, 52); g1.addColorStop(0, '#fff3b8'); g1.addColorStop(1, '#c27a10'); x.fillStyle = g1; x.beginPath(); x.arc(R, R, 50, 0, 7); x.fill();
  }
  function spinWheel() {
    if (busy) return; const c = cas(), s = S(); if (c.w && s.tk < 1) return no('Нет билетов. Купи за 💎 или получи в событии');
    if (!c.w) c.w = 1; else s.tk--; const i = rollWheel(c.jn); c.jp++; let r, bank = 0;
    if (i === 3) { bank = c.jp; c.jp = JP0; c.jn = 0; s.gems += bank; r = hasFit('fortuna') ? { t: 'gems', n: bank } : give({ t: 'fit', id: 'fortuna' }); } else { c.jn++; r = give(WHEEL[i]); }
    A.save(); busy = true; const btn = document.querySelector('[data-spin]'); if (btn) btn.classList.add('off');
    let a0 = 0; for (let k = 0; k < i; k++) a0 += WHEEL[k].p; const mid = ((a0 + WHEEL[i].p * (0.18 + Math.random() * 0.64)) / 100) * 6.2832, from = wAng % 6.2832, to = 6.2832 * 6 - mid, t0 = performance.now(), T = 4600; let lastS = -1;
    let fin = false; const end = () => { if (fin) return; fin = true; busy = false; onLeave = null; wAng = to; if (r.t === 'case') showCase({ ...r.o, free: true }); else if (bank) showCase({ kind: 'item', it: r, bank }); else present(r, WHEEL[i].n >= 15 || WHEEL[i].k >= 600); A.refresh(); };
    onLeave = end;
    const step = () => { if (fin) return; const k = Math.min(1, (performance.now() - t0) / T), e = 1 - Math.pow(1 - k, 3.4); wAng = from + (to - from) * e; drawWheel(wAng); const at = (((-wAng % 6.2832) + 6.2832) % 6.2832) / 6.2832 * 100; let q = 0, z = 0; while (q < WHEEL.length - 1 && (z += WHEEL[q].p) < at) q++; if (q !== lastS) { lastS = q; tone(900, 0.03, 'square', 0.03); const p = $('whlP'); if (p) { p.style.animation = 'none'; void p.offsetWidth; p.style.animation = 'tickp .12s'; } } if (k < 1) requestAnimationFrame(step); else setTimeout(end, 350); };
    requestAnimationFrame(step); setTimeout(end, T + 1200); // если игру свернули и кадров нет, вращение всё равно закончится
  }
  function buyTk(n) { if (busy || !pay({ gems: n === 5 ? PACK5 : TICKET_PRICE })) return; S().tk += n; sfx.buy(); haptic('ok'); done(); }
  function spinSlot() {
    if (busy) return; const st = slotStakes(mul())[stake], s = S(); if (!pay({ coins: st })) return; dbl = null; const o = rollSlot(), win = Math.round(o.x * st); s.coins += win; cas().b1 = Math.max(cas().b1 || 0, o.x); A.save(); busy = true;
    const reels = [...document.querySelectorAll('.reel .strip')], tx = $('slotTx'); if (tx) tx.textContent = 'Крутим…'; document.querySelectorAll('[data-slot],[data-dbl],[data-stake]').forEach((b) => b.classList.add('off')); A.wallet(win);
    let fin = false; const end = () => { if (fin) return; fin = true; busy = false; onLeave = null; slotLast = o.a; if (win) { slotTxt = `Выигрыш <b>🪙 ${fmt(win)}</b> (×${o.x})`; dbl = { sum: win, n: 0 }; o.x >= 30 ? sfx.win() : sfx.lvl(); haptic('ok'); if (o.x >= 30) { $('caseBox').className = 'overlay'; showCase({ kind: 'item', it: { t: 'coins', n: win } }); confetti(); } } else { slotTxt = 'Мимо'; } A.refresh(); const m = document.querySelector('.casBox.slot'); if (m && win) m.classList.add('won'); };
    onLeave = end; reels.forEach((el, i) => {
      const n = 14 + i * 7, H = el.parentNode.clientHeight; el.innerHTML = [slotLast[i], ...Array.from({ length: n - 1 }, () => Math.floor(Math.random() * 6)), o.a[i]].map((v) => `<span>${SLOT[v][0]}</span>`).join('');
      el.style.transition = 'none'; el.style.transform = 'translateY(0)'; void el.offsetWidth; el.style.transition = `transform ${0.9 + i * 0.55}s cubic-bezier(.15,.75,.25,1.03)`; el.style.transform = `translateY(${-n * H}px)`; setTimeout(() => { if (!fin) { tone(300 + i * 90, 0.09, 'square', 0.07); noise(0.05, 0.08, 900, 1); haptic('light'); } }, 880 + i * 550);
    });
    for (let i = 0; i < 16; i++) setTimeout(() => { if (!fin) sfx.tick(); }, i * 115); setTimeout(end, 2250);
  }
  function doDouble(c) {
    if (busy || !dbl) return; const s = S(); if (c === '0' || s.coins < dbl.sum) { dbl = null; slotTxt = ''; A.refresh(); return; }
    const red = Math.random() < 0.5, ok = red === (c === 'r'); if (ok) { s.coins += dbl.sum; dbl.sum *= 2; dbl.n++; sfx.up(); sfx.coin(); haptic('ok'); slotTxt = `${red ? '🔴' : '⚫'} Угадал! Теперь <b>🪙 ${fmt(dbl.sum)}</b>`; if (dbl.n >= 3) { dbl = null; } } else { s.coins -= dbl.sum; dbl = null; sfx.no(); haptic('err'); slotTxt = `${red ? '🔴' : '⚫'} Не угадал, выигрыш сгорел`; } done();
  }
  function buyScratch() {
    if (busy || (scr && !scr.done)) return; const c = cas(); if (!c.f) c.f = 1; else { if (c.s >= SCRATCH_MAX) return no('На сегодня карты кончились'); if (!pay({ coins: scratchPrice(mul()) })) return; c.s++; }
    const pr = scratchPrice(mul()); scr = { ...rollScratch(), done: false, clear: 0 }; const q = SCRATCH[scr.w]; scr.r = scr.w ? give(q.t === 'coins' ? { t: 'coins', n: Math.round(q.k * pr) } : q) : null; A.save(); sfx.click(); onLeave = endScratch; A.refresh(); // сам приз уже на счету, показываем его, когда сотрёшь
  }
  function endScratch() { if (!scr || scr.done) return; scr.done = true; onLeave = null; if (scr.r) { const big = scr.w === 6; present(scr.r, big); if (!big) sfx.lvl(); } else sfx.no(); A.refresh(); }
  function setupScratch() {
    const cv = $('scrC'); if (!cv) return; const x = cv.getContext('2d'); const g = x.createLinearGradient(0, 0, 540, 540); g.addColorStop(0, '#aab4c4'); g.addColorStop(0.5, '#e8edf4'); g.addColorStop(1, '#8c97a8'); x.fillStyle = g; x.fillRect(0, 0, 540, 540); x.fillStyle = 'rgba(60,74,96,.35)'; x.font = '30px "Russo One", Arial'; x.textAlign = 'center'; x.save(); x.rotate(-0.4); for (let i = -2; i < 9; i++) for (let k = 0; k < 14; k++) x.fillText('🎀 POLINKA', i * 210 - 60, k * 62); x.restore();
    if (!scr || scr.done) { cv.style.pointerEvents = 'none'; return; } const seen = new Set(), my = scr; let last = null, on = false, full = false, snd = 0;
    const fin = () => { if (scr === my) endScratch(); }, stop = () => { on = false; last = null; if (full) setTimeout(fin, 30); };
    const rub = (e) => {
      const r = cv.getBoundingClientRect(); if (full || scr !== my || my.done || !cv.isConnected || r.width < 1) { on = false; return; } // айфон шлёт касания и убранному холсту, у него ширина 0: считать по нему нельзя
      const px = ((e.clientX - r.left) / r.width) * 540, py = ((e.clientY - r.top) / r.height) * 540, a = last || [px, py]; x.globalCompositeOperation = 'destination-out'; x.lineWidth = 86; x.lineCap = 'round'; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(px + 0.1, py); x.stroke();
      const n = clamp(Math.round(Math.hypot(px - a[0], py - a[1]) / 20), 1, 60); for (let i = 0; i <= n; i++) { const qx = a[0] + ((px - a[0]) * i) / n, qy = a[1] + ((py - a[1]) * i) / n; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const u = Math.floor((qx + dx * 26) / 45), v = Math.floor((qy + dy * 26) / 45); if (u >= 0 && v >= 0 && u < 12 && v < 12) seen.add(u + v * 12); } }
      last = [px, py]; const t = performance.now(); if (t - snd > 70) { snd = t; noise(0.03, 0.04, 3500, 1); }
      if (seen.size > 95) { full = true; cv.style.transition = 'opacity .25s'; cv.style.opacity = 0; setTimeout(fin, 700); } // приз показываем, когда палец поднят, или через 0,7 с
    };
    cv.addEventListener('pointerdown', (e) => { last = null; on = true; rub(e); }); cv.addEventListener('pointermove', (e) => { if (on) rub(e); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) cv.addEventListener(n, stop);
  }

  // ---------------------------------------------------------------- Кейсы
  const oddsRow = (k) => '<div class="odds sys">' + Object.entries(CASES[k].odds).map(([id, v]) => `<span style="--rc:${RAR[id] ? RAR[id].c : id === 'gems' ? '#5fe0ff' : '#ffc52e'}"><b>${v}%</b>${ODD_N[id]}</span>`).join('') + '</div>';
  function casesHTML() {
    const s = S(), sp = { coins: streetPrice(mul()) };
    return `<div class="caseB" style="--rc:#ff5ad8"><img src="${pic('neon')}" alt=""><div class="caseI"><b>${CASES.neon.n}</b><small class="sys">Всегда пушка и +${CASE_SH.neon} 🧩. Может выпасть легендарная и даже мифическая</small></div><div class="two"><button data-open="neon"><span>Открыть 1</span><div class="sBuy ${s.gems >= NEON_PRICE ? '' : 'off'}">💎 ${NEON_PRICE}</div></button><button data-ten="1"><em>выгоднее</em><span>Открыть 10</span><div class="sBuy ${s.gems >= NEON10_PRICE ? '' : 'off'}">💎 ${NEON10_PRICE}</div></button></div></div>
      <div class="caseB" style="--rc:#ff3a5e"><img src="${pic('royal')}" alt=""><div class="caseI"><b>${CASES.royal.n}</b><small class="sys">Только эпические, легендарные и мифические пушки. И +${CASE_SH.royal} 🧩</small></div><div class="two"><button data-open="royal"><span>Открыть</span><div class="sBuy ${s.gems >= ROYAL_PRICE ? '' : 'off'}">💎 ${ROYAL_PRICE}</div></button></div></div>
      <div class="caseB" style="--rc:#33c7ff"><img src="${pic('party')}" alt=""><div class="caseI"><b>${CASES.party.n}</b><small class="sys">Три приза сразу: монеты, кристаллы, билеты, детали, а то и пушка. И +${CASE_SH.party} 🧩</small></div><div class="two"><button data-open="party"><span>Открыть</span><div class="sBuy ${canPay(casePrice('party', mul())) ? '' : 'off'}">${price(casePrice('party', mul()))}</div></button></div></div>
      <div class="caseB" style="--rc:#ffc52e"><img src="${pic('street')}" alt=""><div class="caseI"><b>${CASES.street.n}</b><small class="sys">Монеты, кристаллы, иногда пушка. И всегда +${CASE_SH.street} 🧩</small></div><div class="two"><button data-open="street"><span>Открыть</span><div class="sBuy ${canPay(sp) ? '' : 'off'}">${price(sp)}</div></button></div></div>
      <div class="tip sys">Повтор пушки даёт звезду (до ${MAX_STAR}), и она становится сильнее. Если звёзд уже ${MAX_STAR}, вместо повтора будут кристаллы: ${['rare', 'epic', 'legend', 'mythic'].map((r) => RAR[r].back).join(', ')} по редкости. Из 🧩 деталей можно собрать ту пушку, какую хочешь: вкладка «Пушки».</div>`;
  }

  // ---------------------------------------------------------------- Образы: живая Полинка сверху, карточки снизу
  let fitSel = '';
  function fitsHTML() {
    const s = S(); if (!fitSel) fitSel = s.fit; const f = fitById(fitSel), own = hasFit(f.id), on = s.fit === f.id, p = f.how.coins || f.how.gems ? fitPrice(f) : null, E = evNow(), d = offers().fit, sale = d.id === f.id && !own && !shopState().got.includes('fit');
    const how = own ? (on ? '<button class="buy sel" disabled>НАДЕТ</button>' : '<button class="buy pick" data-fitwear="1">НАДЕТЬ</button>') : p ? `<button class="buy ${canPay(sale ? d : p) ? '' : 'off'}" data-fitbuy="1">${price(sale ? d : p)}</button>` : f.how.ev ? (f.how.ev === E.id ? '<button class="buy pick" data-tab="event">К СОБЫТИЮ</button>' : '<button class="buy sel" disabled>ЖДЁТ СОБЫТИЯ</button>') : '<button class="buy pick" data-tab="casino">К КОЛЕСУ</button>';
    return `<div class="fitRow" id="fitRow">${FITS.map((q) => `<button class="${q.id === f.id ? 'on' : ''} ${hasFit(q.id) ? '' : 'no'}" style="--rc:${RAR[q.r].c}" data-fit="${q.id}">${fpImg(q.id)}<b>${q.n}</b>${s.fit === q.id ? '<i>✔</i>' : hasFit(q.id) ? '' : '<i class="lk">🔒</i>'}</button>`).join('')}</div>
      <div class="fitInf" style="--rc:${RAR[f.r].c}"><div><div class="gRar">${RARM[f.r]} образ${sale ? ' · −25% сегодня' : ''}</div><b>${f.i} ${f.n}</b><small class="sys">${f.t}${!own && f.how.ev && f.how.ev !== E.id ? '. Приз события, оно вернётся' : ''}</small></div>${how}</div><div class="tip sys" style="margin:8px 2px 0">Собрано ${s.fits.length + 1} из ${FITS.length}. Образы меняют только внешний вид. Полинку можно крутить пальцем.</div>`;
  }
  function buyFit() { const f = fitById(fitSel); if (hasFit(f.id)) return; const d = offers().fit, sale = d.id === f.id && !shopState().got.includes('fit'); if (sale) return buyOffer('fit'); if (!(f.how.coins || f.how.gems) || !pay(fitPrice(f))) return; const r = give({ t: 'fit', id: f.id }); done(); present(r); }

  // ---------------------------------------------------------------- Мои пушки
  function gunsHTML() {
    const s = S(), n = GUNS.filter((w) => s.guns[w.id]).length;
    let t = `<div class="collB"><b>Коллекция ${n} / ${GUNS.length}</b><div class="coll">${COLLECT.map((c) => { const g = s.coll.includes(c.n); return `<button class="${g ? 'got' : n >= c.n ? 'ok' : ''}" data-coll="${c.n}"><span>${g ? '✅' : '💎 ' + c.gems}</span><small class="sys">${c.n} ${plural(c.n, 'пушка', 'пушки', 'пушек')}</small></button>`; }).join('')}</div></div>
      <div class="tip sys">Надетая пушка работает на любом уровне, а ворота и бочки с оружием усиливают именно её: II, III, IV, V. Детали 🧩 (у тебя <b>${s.sh}</b>) падают из кейсов: собери пушку или добавь ей звезду.</div>`;
    for (const w of GUNS) {
      const k = s.guns[w.id] || 0, on = s.gun === w.id, c = CRAFT[w.r];
      t += `<div class="gRow ${k ? '' : 'no'} ${on ? 'on' : ''}" style="--rc:${RAR[w.r].c}"><img src="${pic(w.id)}" alt=""><div class="uInfo"><div class="uName">${w.i} ${w.n}</div><div class="gRar">${RAR[w.r].n}${k ? ' · урон +' + (Math.round(gunDmg(w, k) * 1000) / 10 + '').replace('.', ',') + '%' : ''}</div><div class="uVal sys">${w.t(w.v(k || 1))}</div>${k ? '<div class="gst">' + stars(k) + '</div>' : ''}</div><div class="gBt">${k ? `<button class="buy ${on ? 'sel' : 'pick'}" data-wear="${on ? '-' : w.id}">${on ? 'СНЯТЬ' : 'НАДЕТЬ'}</button>` : ''}${k < MAX_STAR ? `<button class="buy ${s.sh >= c ? '' : 'off'}" data-craft="${w.id}">${k ? '+⭐ ' : 'СОБРАТЬ '}🧩${c}</button>` : ''}</div></div>`;
    }
    return t;
  }

  // ---------------------------------------------------------------- Сборка экрана и нажатия
  const TAB = { shop: ['🏪', 'Витрина'], event: ['', 'Событие'], casino: ['🎰', 'Казино'], cases: ['📦', 'Кейсы'], fits: ['👗', 'Образы'], guns: ['🔫', 'Пушки'] };
  function html(p) {
    const d = dots(); TAB.event[0] = evNow().i;
    return `<div class="tabs six">${SHOP_TABS.map((k) => `<button class="${p === k ? 'on' : ''}" data-tab="${k}"><span>${TAB[k][0]}</span>${TAB[k][1]}${d[k] && p !== k ? '<i class="dot">!</i>' : ''}</button>`).join('')}</div>` + ({ shop: frontHTML, event: eventHTML, casino: casinoHTML, cases: casesHTML, fits: fitsHTML, guns: gunsHTML })[p]();
  }
  let lastP = '';
  function after(p) { // после вставки разметки: рисуем колесо, стирашку, прокручиваем ленты
    if (p === 'casino' && sub === 'wheel') drawWheel(wAng); if (p === 'casino' && sub === 'scr') setupScratch(); const fresh = lastP !== p; lastP = p;
    if (p === 'event') { const t = $('trk'), e = ev(), i = trackOf(evNow()).findIndex((r, k) => !e.got.includes(k)); if (t && i > 0 && t.children[i]) t.scrollLeft = t.children[i].offsetLeft - 60; }
    if (p === 'fits') { const r = $('fitRow'), b = r && r.querySelector('.on'); if (b) { if (fresh) fitX = Math.max(0, b.offsetLeft - r.clientWidth / 2 + b.clientWidth / 2); r.scrollLeft = fitX; r.addEventListener('scroll', () => { fitX = r.scrollLeft; }, { passive: true }); } }
  }
  let fitX = 0;
  function leave() { lastP = ''; if (onLeave) { const f = onLeave; onLeave = null; f(); } dbl = null; slotTxt = ''; fitSel = ''; A.preview(''); }
  function click(b) { // true — нажатие обработано
    const d = b.dataset; if (busy && !d.scrall && !d.zskip) { if (!d.tab) return true; }
    if (d.tab) { if (onLeave) { const f = onLeave; onLeave = null; f(); } dbl = null; slotTxt = ''; A.open(d.tab); }
    else if (d.offer) buyOffer(d.offer); else if (d.open) openCase(d.open); else if (d.ten) openTen(); else if (d.sale) openCase('neon', true); else if (d.card) pickCard(+d.card);
    else if (d.wear) { sfx.buy(); haptic('light'); wearGun(d.wear); } else if (d.craft) craft(d.craft); else if (d.coll) claimColl(+d.coll);
    else if (d.step) { const e = ev(), r = trackOf(evNow())[+d.step]; if (e.got.includes(+d.step)) return true; e.tot >= r.at ? claimStep(+d.step) : no('Нужно ещё ' + (r.at - e.tot) + ' ' + evNow().tok); } else if (d.task) claimTask(d.task); else if (d.evbuy) buyEv(d.evbuy);
    else if (d.sub) { if (onLeave) { const f = onLeave; onLeave = null; f(); } sub = d.sub; dbl = null; slotTxt = zTxt = ''; zHit = []; odd = false; hintN = 0; sfx.click(); A.refresh(); } else if (d.odds) { odd = !odd; sfx.click(); A.refresh(); } else if (d.zskip) { if (onLeave) { const f = onLeave; onLeave = null; f(); } } else if (d.zs) spinZs(); else if (d.spin) spinWheel(); else if (d.tk) buyTk(+d.tk); else if (d.slot) spinSlot(); else if (d.stake) { stake = +d.stake; dbl = null; slotTxt = zTxt = ''; zHit = []; sfx.click(); A.refresh(); } else if (d.dbl) doDouble(d.dbl); else if (d.scr) buyScratch(); else if (d.scrall) endScratch();
    else if (d.fit) { fitSel = d.fit; sfx.click(); A.preview(fitSel); A.refresh(); } else if (d.fitwear) { S().fit = fitSel; A.fitChanged(); sfx.buy(); haptic('ok'); done(); } else if (d.fitbuy) buyFit();
    else return false; return true;
  }
  const wallet = (hold = 0) => `🪙 <b>${fmt(S().coins - hold)}</b> · 💎 <b>${fmt(S().gems)}</b> · 🎟️ <b>${S().tk}</b> · 🧩 <b>${S().sh}</b>`;
  setInterval(() => { if (busy || O) return; const p = A.panel(); if (p === 'shop' && $('shopLeft')) { if (S().shop.day !== A.todayStr()) A.refresh(); else $('shopLeft').textContent = leftTxt(); } }, 15000);
  return { html, after, click, leave, dots, wallet, afterRun, msg, openCase, showCase, giveGun, give, evNow, ev, busy: () => busy, dbg: { fps, queue, spinWheel, spinSlot, spinZs, rollZs, buyScratch, endScratch, setSub: (v) => { sub = v; }, scr: () => scr, openTen, closeCase, shopState, cas, get dbl() { return dbl; }, doDouble, setEv: (d) => { evD = today(); evC = eventOf(d); } } };
}
