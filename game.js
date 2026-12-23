// =====================================================================
//  POLINKA CITY (раньше «Последний рубеж») — версия 4 (старая — в папке backup_v3).
//  Модели Mixamo (game/models/mx). Зомби и солдаты отряда «запекаются»
//  в кадры и рисуются пачками (InstancedMesh) — так айфон тянет толпы.
//  Все цифры баланса — в блоке «Баланс».
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createWorld, noFlip } from './world.js';

import { PATHS, levelOf, compile } from './levels.js';
import { BUFFS, SLOW, SHAPES, makeQuiz, makeExpr, shuffle } from './gates.js';
import { GUNS, MAX_STAR, PITY, DAILY_GEMS, MISS_GEMS, gunById, gunDmg, levelGems, passedGems, buildSkin, pic } from './shop.js';
import { fitById, prepFit, applyFit, animFit } from './skins.js';
import { SHOP_TABS, shopDef, shopNorm, initShop } from './shopui.js';
import { TEAMS, PERK, OPEN, LOCK_T, MEET, teamOpen, openStage, loveDef, loveNorm, loveLv, loveFill, loveBonus, heartSVG, drawHeart, initLove } from './love.js';
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const fmt = (n) => { n = Math.round(n); return n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : String(n); };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const QS = new URLSearchParams(location.search);
// Режим разработчика: открыты все уровни, сила сразу подходит под выбранный. Работает только на своём компьютере (localhost) и на телефоне по домашней ссылке (адреса домашних сетей 10.*, 192.168.*, 172.16–31.*), в онлайн-версии его включить нельзя
const LOCAL = /^(localhost|127\.0\.0\.1|10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2})$/.test(location.hostname), DEV = LOCAL && QS.has('dev');
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3();

// ---------------------------------------------------------------- Telegram
const tg = window.Telegram && window.Telegram.WebApp;
const inTG = !!(tg && tg.initData);
const tgv = (v) => { try { return inTG && tg.isVersionAtLeast(v); } catch (e) { return false; } };
if (inTG) {
  try { tg.ready(); tg.expand(); } catch (e) {}
  try { if (tgv('7.7')) tg.disableVerticalSwipes(); } catch (e) {}
  try { if (tgv('6.1')) { tg.setHeaderColor('#14181d'); tg.setBackgroundColor('#14181d'); } } catch (e) {}
}
function haptic(k) {
  if (!tgv('6.1')) return;
  try {
    if (k === 'ok') tg.HapticFeedback.notificationOccurred('success');
    else if (k === 'err') tg.HapticFeedback.notificationOccurred('error');
    else tg.HapticFeedback.impactOccurred(k);
  } catch (e) {}
}

// ---------------------------------------------------------------- Баланс
const CFG = {
  roadHalf: 4.2, heroLimit: 3.4, spawnZ: -80, scroll: 6.5,
  bulletSpeed: 75, maxBarrels: 5,
  zombieHp: 0.3, bossHp: 26, bossSpeed: 2.5, levelCount: 60,
  gateMax: 15, gateBonusStep: 0.04,
  maxSquad: 30,         // максимум солдат в отряде
  squadDmg: 0.1,        // солдат бьёт на 10% урона героя (после 8 бойцов — ещё меньше, см. стрельбу отряда)
  squadRate: 2.0,       // выстрелов в секунду у солдата
};
// Монеты подобраны так, чтобы сила росла вровень с уровнями (проверено ботом, который играет с нуля: tools/test_career.js)
const killCoinAt = (L) => Math.max(1, Math.round(0.6 * Math.pow(1.08, L - 1))); // за одного зомби
const winCoins = (L) => Math.round(40 * Math.pow(1.09, L - 1));                  // за победу
const INCOME = 0.05;                                                             // одна ступень «Дохода»
const recPower = (L) => Math.round(30 * Math.pow(1.13, L - 1));
const recShow = (L) => Math.round(recPower(L) * (L % 5 === 0 ? 1.3 : 1)); // что показываем игроку: на уровнях с главным боссом нужно больше
const baseDmg = (k) => 10 * Math.pow(1.12, k);
const baseRate = (k) => 3 * Math.pow(1.08, k);
const baseHp = (k) => 100 + 20 * k;
const WEAPONS = [
  { name: 'Пистолет', rate: 1.0, dmg: 1.0, range: 30, spread: 0.05, color: 0x3a3f47, len: 0.45 },
  { name: 'ПП', rate: 1.5, dmg: 0.9, range: 45, spread: 0.04, color: 0x4a5a3a, len: 0.6 },
  { name: 'Автомат', rate: 1.6, dmg: 1.25, range: 65, spread: 0.02, color: 0x5b4632, len: 0.85 },
  { name: 'Пулемёт', rate: 2.2, dmg: 1.3, range: 80, spread: 0.018, color: 0x2f3d55, len: 1.0 },
  { name: 'Миниган', rate: 3.0, dmg: 1.35, range: 85, spread: 0.03, color: 0x7a2b2b, len: 1.1 },
];
const wDps = (t) => WEAPONS[t].rate * WEAPONS[t].dmg;
const HEROES = [
  // остальные герои убраны до переделки; их модели лежат в models/mx, старый список — в backup_v3
  // h — рост в метрах игры, ground — на сколько опустить фигуру, чтобы подошвы касались земли (замерено для каждой анимации)
  { id: 'H_Polinka', name: 'Полинка', role: 'Героиня', icon: '🎀', b: { dmg: 0.1 }, cost: 0, h: 2.0, ground: { Idle: 0.021, FiringRifle: 0.043, Hit: 0.105, Dying: 0.035 } },
  { id: 'H_Rus', name: 'Рус', role: 'Герой', icon: '💪', b: { hp: 0.2 }, cost: 0, h: 2.25, ground: { Idle: 0.022, FiringRifle: 0.044, Hit: 0.105, Dying: 0.033 } },
];
// за убранных героев игроку один раз возвращаются монеты
const OLD_HERO_COST = { M_Swat: 1500, W_Soldier: 3500, W_Punk: 6000, M_Adventurer: 10000, W_SciFi: 18000, M_Punk: 30000, W_Casual: 45000, M_Beach: 70000, H_Swat: 1500, H_Kachujin: 3500, H_Claire: 6000, H_Survivor: 10000, H_Akai: 18000, H_Jennifer: 30000, H_GasMask: 45000 };
const heroById = (id) => HEROES.find((h) => h.id === id) || HEROES[0];
// бонус героя; когда идут вместе — бонусы обоих плюс сердечко (оно усиливает только урон и здоровье пары)
const duoB = (k) => HEROES.reduce((a, h) => a + (h.b[k] || 0), 0);
const hb = (k) => (S.team === 'duo' ? duoB(k) + (k === 'dmg' || k === 'hp' ? loveBonus(S.love.xp) : 0) : heroById(S.hero).b[k] || 0);
function bonusText(h) {
  const n = { dmg: 'урон', rate: 'скорострельность', hp: 'здоровье', coins: 'монеты', range: 'дальность' };
  return Object.entries(h.b).map(([k, v]) => '+' + Math.round(v * 100) + '% ' + n[k]).join(', ');
}
// надетая пушка из магазина: gunOn — её данные, gunS — звёзды, gunV — сила эффекта
const gunOn = () => gunById(S.gun), gunS = () => S.guns[S.gun] || 1, gunV = (id) => (S.gun === id ? gunOn().v(gunS()) : 0);
const ROM = ['I', 'II', 'III', 'IV', 'V']; // ступень пушки в бою: ворота и бочки поднимают её от I до V
const powerBase = () => Math.round(baseDmg(S.upg.dmg) * baseRate(S.upg.rate) * wDps(S.upg.weapon) * (1 + hb('dmg')) * (1 + hb('rate')));
const powerOf = () => Math.round(powerBase() * (1 + gunDmg(gunOn(), gunS())) * (1 + gunV('confetti')) * (1 + gunV('twins')) * (1 + 2 * gunV('sniper')));
const UPG = [
  { id: 'dmg', name: 'Урон', icon: '💥', max: 60, cost: (k) => Math.round(40 * Math.pow(1.2, k)), val: (k) => fmt(baseDmg(k)) + ' за пулю' },
  { id: 'rate', name: 'Скорострельность', icon: '⚡', max: 60, cost: (k) => Math.round(45 * Math.pow(1.2, k)), val: (k) => baseRate(k).toFixed(1) + ' выстр./сек' },
  { id: 'hp', name: 'Здоровье', icon: '❤️', max: 50, cost: (k) => Math.round(30 * Math.pow(1.18, k)), val: (k) => baseHp(k) + ' HP' },
  { id: 'squad', name: 'Стартовый отряд', icon: '👥', max: 10, cost: (k) => Math.round(150 * Math.pow(1.45, k)), val: (k) => k + ' бойцов в начале' },
  { id: 'income', name: 'Доход', icon: '💰', max: 40, cost: (k) => Math.round(80 * Math.pow(1.3, k)), val: (k) => '+' + Math.round(k * INCOME * 100) + '% монет' },
  { id: 'weapon', name: 'Стартовое оружие', icon: '🔫', max: 3, cost: (k) => [600, 4000, 20000][k], val: (k) => (S.gun ? gunOn().n + ' ' + ROM[k] : WEAPONS[k].name) + ' (' + WEAPONS[k].range + ' м)' },
];
const LOCS = [
  // top — цвет неба вверху, sky — у горизонта (он же дымка), cover — сколько облаков, sun — цвет и сила солнца
  { key: 'city', name: 'Город', icon: '🏙️', top: 0x2f74c8, sky: 0xf0d9bd, cover: 0.47, cloud: [255, 246, 232], arch: 0x4d5a63, hemi: [0xc9dcf5, 0xa08a6c, 1.75], sun: [0xffe2b4, 3.5], fog: [58, 215], key0: 1 },
  { key: 'sea', name: 'Побережье', icon: '🏖️', top: 0x1f78cf, sky: 0xffdcc0, cover: 0.42, cloud: [255, 240, 226], arch: 0xf2f2f2, hemi: [0xcfe6f9, 0xc4a878, 1.8], sun: [0xffe6bd, 3.5], fog: [62, 230], key0: 1.335 },
  { key: 'sakura', name: 'Сакура-парк', icon: '🌸', top: 0x5c9ade, sky: 0xffe6e2, cover: 0.45, cloud: [255, 244, 246], arch: 0xd4382c, hemi: [0xeae6f8, 0x90996a, 1.8], sun: [0xffeccd, 3.2], fog: [55, 210], key0: 1.122, noArch: true },
  { key: 'mount', name: 'Горы', icon: '🏔️', top: 0x1a62c4, sky: 0xd6e6f6, cover: 0.4, cloud: [255, 255, 255], arch: 0x6b4a30, hemi: [0xd6e8ff, 0x9aa0a4, 1.75], sun: [0xfff2dc, 3.5], fog: [90, 420], key0: 0.944, road: 0xe2e8f0 },
  { key: 'meadow', name: 'Цветочная поляна', icon: '🌷', top: 0x1f7ee0, sky: 0xdcefff, cover: 0.42, cloud: [255, 252, 244], arch: 0x7a5a3a, hemi: [0xdcecff, 0xa8b878, 1.95], sun: [0xfff0cc, 3.4], fog: [75, 300], key0: 1.26, noArch: true, road: 0xfff0da },
  { key: 'park', name: 'Луна-парк', icon: '🎡', top: 0x221c86, sky: 0xff947c, cover: 0.42, cloud: [255, 176, 190], arch: 0x8a4ad0, hemi: [0xd9c4ff, 0x9a6a90, 1.75], sun: [0xffb48a, 2.7], fog: [70, 300], key0: 1.189, road: 0xd6c8ea },
];
const locOf = (L) => LOCS[Math.floor((L - 1) / 10) % LOCS.length];
// Уровни описаны в levels.js. Здесь — особое оружие на уровень и кнопки-способности.
const featsOf = (L) => levelOf(L).f;
// k — во сколько раз оружие сильнее обычного оружия игрока; pierce — сколько зомби пробивает пуля; multi — пуль за выстрел
const WP = {
  mini: { name: 'Миниган', tier: 4, rate: 5, k: 1.7, range: 55, spread: 0.07 },
  shot: { name: 'Дробовик', tier: 2, rate: 0.6, k: 2.1, multi: 6, range: 26, spread: 0.1 },
  snipe: { name: 'Снайперка', tier: 3, rate: 0.45, k: 1, range: 90, spread: 0.002, pierce: 7 },
  flame: { name: 'Огнемёт', tier: 3, rate: 4, k: 0.75, range: 17, spread: 0.07, pierce: 6, burn: true },
  rocket: { name: 'Фейерверк', tier: 3, rate: 0.4, k: 1, range: 60, spread: 0.004, splash: 2.4 }, // каждый залп взрывается салютом и задевает соседей
};
const ABIL = {
  air: { icon: '💣', name: 'АВИАУДАР', ready: '💣 АВИАУДАР ГОТОВ!', need: 30 },
  freeze: { icon: '❄️', name: 'ЗАМОРОЗКА', ready: '❄️ ЗАМОРОЗКА ГОТОВА!', need: 28 },
  rage: { icon: '⚡', name: 'ЯРОСТЬ', ready: '⚡ ЯРОСТЬ ГОТОВА!', need: 26 },
};
const BOSS_NAMES = ['МЯСНИК', 'МУТАНТ-7', 'ПОЖИРАТЕЛЬ', 'ГРОМИЛА', 'КОШМАР', 'ВАРРОК'];

// ---------------------------------------------------------------- Сохранения
const KEY = 'polinka_v3'; // новая игра — новая ячейка: прогресс из старой версии (lastline_v1 и lastline_v2) не читаем и не трогаем, все начинают с 1-го уровня
const DEF = () => ({
  coins: 0, maxLevel: 1, cur: 1, xp: 0, sound: true, t: 0,
  upg: { dmg: 0, rate: 0, hp: 0, squad: 0, income: 0, weapon: 0 },
  hero: 'H_Polinka', heroes: ['H_Polinka', 'H_Rus'], amy: true, ...loveDef(), // кто идёт в бой (team) и сердечко (love)
  daily: { last: '', streak: 0 }, miss: { day: '', list: [] },
  gems: 0, guns: {}, gun: '', pity: 0, shop: { day: '', week: 0, got: [], sale: 0 }, // магазин: кристаллы, пушки (id → звёзды), надетая пушка, счётчик гарантии, что уже куплено сегодня, скидка с карты
  pend: null, // заработок в бою, который ещё не закончен: если игру закрыли посреди боя, зачислим при следующем входе
  ...shopDef(), // детали, билеты, образы, казино, событие
});
function norm(j) {
  const s = DEF();
  if (!j || typeof j !== 'object') return s;
  for (const k of ['coins', 'maxLevel', 'cur', 't', 'xp']) if (typeof j[k] === 'number' && isFinite(j[k])) s[k] = j[k];
  if (typeof j.sound === 'boolean') s.sound = j.sound;
  if (j.upg) for (const k in s.upg) if (typeof j.upg[k] === 'number') s.upg[k] = j.upg[k];
  if (Array.isArray(j.heroes)) {
    // герои из прошлой версии заменены — возвращаем потраченные на них монеты
    for (const id of j.heroes) if (OLD_HERO_COST[id]) s.coins += OLD_HERO_COST[id];
    s.heroes = j.heroes.filter((id) => HEROES.some((h) => h.id === id));
  }
  s.heroes = ['H_Polinka', 'H_Rus']; loveNorm(s, j); s.hero = s.team === 'rus' ? 'H_Rus' : 'H_Polinka';
  s.amy = true;
  if (j.daily && typeof j.daily.last === 'string') s.daily = { last: j.daily.last, streak: j.daily.streak | 0 };
  if (j.miss && Array.isArray(j.miss.list)) s.miss = j.miss;
  s.maxLevel = Math.max(1, s.maxLevel); s.cur = clamp(s.cur, 1, s.maxLevel);
  const num = (v) => (typeof v === 'number' && isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  s.gems = j.gems === undefined ? passedGems(s.maxLevel) : num(j.gems); // за уровни, пройденные до появления магазина, кристаллы даём сразу
  if (j.guns && typeof j.guns === 'object') for (const w of GUNS) if (j.guns[w.id]) s.guns[w.id] = clamp(num(j.guns[w.id]), 1, MAX_STAR);
  if (s.guns[j.gun]) s.gun = j.gun; s.pity = Math.min(PITY - 1, num(j.pity));
  if (j.shop && Array.isArray(j.shop.got)) s.shop = { day: String(j.shop.day || ''), week: num(j.shop.week), got: j.shop.got.map(String), sale: num(j.shop.sale) };
  if (j.pend && typeof j.pend === 'object') s.pend = { c: num(j.pend.c), x: num(j.pend.x) };
  shopNorm(s, j);
  return s;
}
let S = (() => {
  if (DEV) return { ...DEF(), maxLevel: 100, coins: 3e7, gems: 5000, sh: 500, tk: 20 }; // свой отдельный прогресс, настоящий не читаем и не трогаем
  try {
    const v = localStorage.getItem(KEY);
    if (v) { const s = norm(JSON.parse(v)); return s; }
  } catch (e) {}
  return DEF();
})();
// Сохранение: сразу в память телефона, а следом в облако Telegram, чтобы прогресс был и на другом устройстве.
// Главное правило: сначала ПРОЧИТАТЬ облако и только потом туда писать, иначе новый телефон затрёт прогресс пустой игрой.
const bootT = S.t, KEEP = !DEV && !QS.has('nosave'), CLOUD = KEEP && tgv('6.9'); // bootT — время сохранения на этом устройстве при запуске (0 — его ещё не было)
let cloudOk = false, cloudT = 0, cloudTry = 0, cloudDone = () => {};
const cloudWait = CLOUD ? new Promise((r) => (cloudDone = r)) : Promise.resolve();
const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
function pushCloud() {
  clearTimeout(cloudT); cloudT = 0; if (!cloudOk) return;
  try { tg.CloudStorage.setItem(KEY, JSON.stringify(S), (err) => { if (err && !cloudT) cloudT = setTimeout(pushCloud, 5000); }); } catch (e) {}
}
let lastStr = ''; const bare = () => JSON.stringify({ ...S, t: 0 }); // чтобы простое сворачивание без новых событий не считалось свежим сохранением
function save(now) { // now === true — выходим из игры, в облако отправить немедленно; иначе частые сохранения собираются в одно
  if (!KEEP) return; // режим разработчика и тесты: ничего не записываем
  const str = bare(); if (str !== lastStr) { lastStr = str; S.t = Date.now(); lsSet(KEY, JSON.stringify(S)); } else if (now !== true || !cloudT) return;
  if (now === true) pushCloud(); else if (cloudOk && !cloudT) cloudT = setTimeout(pushCloud, 700);
}
function takeCloud(c) { S = c; lsSet(KEY, JSON.stringify(c)); lastStr = bare(); if (mode === 'menu' && hero) { syncHero(); payPend(); refreshMenu(); meet(); } }
// вернулись в игру: вдруг за это время играли на другом устройстве
function recheckCloud() {
  if (cloudOk) try { tg.CloudStorage.getItem(KEY, (err, val) => { if (err || !val) return; try { const c = norm(JSON.parse(val)); if (c.t > S.t) takeCloud(c); } catch (e) {} }); } catch (e) {}
}
function readCloud() {
  let got = false; const again = () => { if (got || cloudOk) return; got = true; if (++cloudTry < 10) setTimeout(readCloud, Math.min(15000, 500 * 2 ** cloudTry)); };
  setTimeout(again, 6000); // Telegram не ответил — спросим ещё раз
  try {
    tg.CloudStorage.getItem(KEY, (err, val) => {
      if (cloudOk) return; if (err) { again(); return; }
      let c = null; try { if (val) c = norm(JSON.parse(val)); } catch (e) {}
      // это устройство уже работало с облаком — берём то, что новее; первый раз — то, где игрок прошёл дальше
      const cloudBetter = c && (lsGet(KEY + '_c') ? c.t > bootT : !bootT || c.maxLevel > S.maxLevel || (c.maxLevel === S.maxLevel && c.xp >= S.xp));
      cloudOk = true; lsSet(KEY + '_c', '1');
      if (cloudBetter) takeCloud(c); else pushCloud();
      cloudDone();
    });
  } catch (e) { again(); }
}
lastStr = bare(); if (CLOUD) readCloud();

// ---------------------------------------------------------------- Звук (синтез)
let ac = null, noiseBuf = null;
const lastS = {};
function audio() {
  if (!ac) {
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const len = Math.floor(ac.sampleRate * 1.0);
      noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ac = null; }
  }
  if (ac && ac.state === 'suspended') ac.resume();
  if (ac && !musicTimer) { musicT = ac.currentTime + 0.15; musicTimer = setInterval(musicTick, 60); }
}
// ---- весёлая фоновая музыка (синтез, 4 такта по кругу: C – G – Am – F)
let musicTimer = null, musicT = 0, musicStep = 0;
const CHORDS = [[130.81, [261.63, 329.63, 392.0, 523.25]], [98.0, [196.0, 246.94, 293.66, 392.0]], [110.0, [220.0, 261.63, 329.63, 440.0]], [87.31, [174.61, 220.0, 261.63, 349.23]]];
const ARP = [0, 1, 2, 3, 2, 1, 2, 3];
const MELODY = [7, -1, 5, -1, 4, 5, 7, -1, 6, -1, 4, -1, 2, 4, 5, -1, 4, -1, 2, -1, 0, 2, 4, -1, 3, -1, 2, -1, 0, -1, 1, -1]; // ступени лада, -1 — пауза
const SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77, 1046.5];
function musicTick() {
  if (!ac) return;
  const play = mode === 'play' || mode === 'pause';
  const spb = 60 / (play ? 138 : 108) / 2; // восьмые
  if (musicT < ac.currentTime - 0.5) musicT = ac.currentTime + 0.05;
  while (musicT < ac.currentTime + 0.25) {
    if (S.sound && mode !== 'pause' && mode !== 'loading') {
      const k = curLoc ? curLoc.key0 : 1, bar = Math.floor(musicStep / 8) % 4, st = musicStep % 8, [root, ch] = CHORDS[bar], d = musicT - ac.currentTime;
      if (st % 2 === 0) tone(root * k, spb * 1.6, 'triangle', 0.05, 0, d);                 // бас
      tone(ch[ARP[st]] * k, spb * 0.8, 'square', play ? 0.014 : 0.01, 0, d);              // арпеджио
      const m = MELODY[musicStep % 32]; if (m >= 0 && play) tone(SCALE[m] * k, spb * 1.4, 'triangle', 0.03, 0, d); // мелодия в бою
      if (play && st % 2 === 1) noise(0.04, 0.025, 8000, 1, d);                         // хай-хэт
      if (play && st % 4 === 0) tone(110, 0.12, 'sine', 0.08, 45, d);                      // бочка
    }
    musicT += spb; musicStep = (musicStep + 1) % 32;
  }
}
const thr = (k, ms) => { const n = performance.now(); if (n - (lastS[k] || 0) < ms) return false; lastS[k] = n; return true; };
function tone(f, dur, type = 'sine', vol = 0.08, f2 = 0, delay = 0) {
  if (!S.sound || !ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol, freq, q = 1, delay = 0) {
  if (!S.sound || !ac) return;
  const t = ac.currentTime + delay, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(ac.destination); src.start(t); src.stop(t + dur);
}
const sfx = {
  shot() { if (thr('shot', 55)) noise(0.07, 0.09, 2200, 0.7); },
  volley() { if (thr('volley', 90)) noise(0.09, 0.05, 1500, 0.5); },
  kill() { if (thr('kill', 90)) noise(0.12, 0.12, 400, 1.5); },
  tick() { if (thr('tick', 70)) tone(1300, 0.04, 'square', 0.025); },
  up() { tone(660, 0.08, 'triangle', 0.1, 990); },
  flip() { [523, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.12, 0, i * 0.06)); },
  gate(good) { if (good) { tone(520, 0.12, 'triangle', 0.12); tone(880, 0.18, 'triangle', 0.12, 0, 0.08); } else tone(300, 0.3, 'sawtooth', 0.08, 120); },
  unlock() { noise(0.2, 0.15, 3000, 2); tone(900, 0.15, 'square', 0.06, 1400, 0.05); },
  crack() { if (thr('crack', 75)) noise(0.05, 0.07, 4200, 3); }, // пуля оставила трещину
  glass() { noise(0.4, 0.3, 5200, 1.2); noise(0.14, 0.24, 1700, 1); [2100, 2750, 3400].forEach((f, i) => tone(f, 0.16, 'triangle', 0.05, 0, 0.03 + i * 0.05)); }, // стекло разлетелось
  crate() { noise(0.3, 0.2, 500); tone(400, 0.12, 'square', 0.06); tone(800, 0.2, 'square', 0.06, 0, 0.1); },
  boom() { noise(0.9, 0.35, 120, 0.6); noise(0.4, 0.2, 900, 0.8); tone(70, 0.6, 'sawtooth', 0.12, 35); },
  hurt() { tone(160, 0.2, 'sawtooth', 0.1, 70); },
  recruit() { [440, 554, 660, 880].forEach((f, i) => tone(f, 0.12, 'triangle', 0.09, 0, i * 0.05)); },
  lvl() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.18, 'triangle', 0.1, 0, i * 0.07)); },
  roar() { noise(0.9, 0.25, 180, 0.8); tone(90, 0.9, 'sawtooth', 0.08, 50); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.12, 0, i * 0.12)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, 0, i * 0.16)); },
  click() { tone(900, 0.05, 'sine', 0.06); },
  buy() { tone(700, 0.08, 'triangle', 0.1); tone(1100, 0.12, 'triangle', 0.1, 0, 0.07); },
  coin() { if (thr('coin', 80)) tone(1500, 0.06, 'triangle', 0.04, 2000); },
  no() { tone(180, 0.15, 'square', 0.06); },
};

// ---------------------------------------------------------------- Сцена (вечер, тёплый свет, туман)
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.22;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; // настоящие тени от солнца
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x4a4038);
scene.fog = new THREE.Fog(0x4a4038, 26, 95);
const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 260);
const hemi = new THREE.HemisphereLight(0xc4cee0, 0x4a3828, 1.7); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffb97a, 2.4); sun.position.set(-34, 62, 26); sun.target.position.set(0, 0, -22); scene.add(sun, sun.target); // тёплое солнце слева из-за спины
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 42, bottom: -30, near: 10, far: 150 });
const fill = new THREE.DirectionalLight(0x9fc0ff, 0.45); fill.position.set(6, 5, -12); scene.add(fill);   // холодный контровой спереди
const muzzleLight = new THREE.PointLight(0xffa040, 0, 8, 2); scene.add(muzzleLight);
const boomLight = new THREE.PointLight(0xff7a20, 0, 16, 2); scene.add(boomLight);

const matCache = new Map();
const M = (c) => { if (!matCache.has(c)) matCache.set(c, new THREE.MeshLambertMaterial({ color: c })); return matCache.get(c); };
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const m4 = new THREE.Matrix4();
const tmpC = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1);
function setIM(mesh, i, x, y, z, sx, sy, sz) { m4.makeScale(sx, sy, sz); m4.elements[12] = x; m4.elements[13] = y; m4.elements[14] = z; mesh.setMatrixAt(i, m4); }
function IM(geo, mat, n) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < n; i++) m.setMatrixAt(i, ZERO);
  scene.add(m); return m;
}
const R = CFG.roadHalf;
const canvasTex = (w, h, draw, rep) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  t.anisotropy = 4; return t;
};

const shadowTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const shadowGeo = new THREE.PlaneGeometry(1.2, 1.2).rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
const makeShadow = (s) => { const m = new THREE.Mesh(shadowGeo, shadowMat); m.position.y = 0.03; m.scale.setScalar(s); m.renderOrder = 1; return m; };
const glowTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.3, 'rgba(255,170,60,0.8)'); g.addColorStop(1, 'rgba(255,100,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });

// ---------------------------------------------------------------- Окружение
// Всё окружение «едет» навстречу: экземпляры (дома, столбы, разметка...) сдвигаются по z и
// заворачиваются в начало, когда уходят за камеру. Шов — далеко в тумане (z = -175).
const env = {}, scrollers = [];
const SL_X = R + 2.7;        // центр боковой дорожки справа
const WZ0 = -175, WSPAN = 187.2;
let worldZ = 0;
function addScroller(im) {
  const base = [];
  for (let i = 0; i < im.count; i++) { const m = new THREE.Matrix4(); im.getMatrixAt(i, m); base.push(m); }
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false;
  scrollers.push({ im, base });
  return base;
}
const wrapZ = (z) => ((((z - WZ0) % WSPAN) + WSPAN) % WSPAN) + WZ0;
function updateScrollers() {
  for (const s of scrollers) {
    for (let i = 0; i < s.base.length; i++) { m4.copy(s.base[i]); m4.elements[14] = wrapZ(m4.elements[14] + worldZ); s.im.setMatrixAt(i, m4); }
    s.im.instanceMatrix.needsUpdate = true;
  }
  env.laneTex.offset.y = worldZ / 12;
}
// боковая дорожка есть только на некоторых уровнях: показываем её и убираем ограждение, чтобы герой мог перейти
function setLane(on) {
  env.laneOn = on;
  for (const m of env.sep) m.visible = !on && !env.noBar;
  env.sepPosts.visible = !on;
  for (const m of env.laneParts) m.visible = on;
}
// живое окружение (и в меню тоже): небо, волны, лепестки сакуры
let envT = 0;
function updateAmbient(dt) {
  envT += dt; world.tick(envT);
  if (rain.visible) rain.position.y = -((envT * 24) % RAIN_H);
  if (snow.visible) { snow.position.y = -((envT * 1.5) % RAIN_H); snow.position.x = Math.sin(envT * 0.5) * 0.7; }
  if (boltT > 0 && curLoc) { boltT -= dt; hemi.intensity = curLoc.hemi[2] * (0.72 + Math.max(0, boltT) * 9); if (boltT <= 0) setMood(run ? run.feats : []); }
  if (curLoc && curLoc.key === 'mount') env.waterTex.offset.set(envT * 0.006, envT * 0.008);
  if (curLoc && curLoc.key === 'sea') {
    env.waterTex.offset.set(envT * 0.012, envT * 0.02);
    env.foam.material.opacity = 0.6 + Math.sin(envT * 0.9) * 0.3; env.foam.position.x = Math.sin(envT * 0.9) * 0.7; env.foam.updateMatrix();
    env.boats.forEach((b, i) => { b.position.y = -0.25 + Math.sin(envT * 1.1 + i) * 0.1; b.rotation.z = Math.sin(envT * 0.8 + i * 2) * 0.05; });
  }
  if (curLoc && (curLoc.key === 'sakura' || curLoc.key === 'meadow') && Math.random() < dt * 14) petal();
}
const world = createWorld({ scene, renderer, env, R, SL_X, rng }); // улица, дома, машины, деревья, небо — в world.js
(function buildProps() {
  const r = rng(12345); addScroller(env.arrows); // едет только боковая дорожка; основная дорога и город стоят на месте
  // ядовитые лужи (пул)
  env.toxic = [];
  const toxTex = canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(160,255,90,0.85)'); g.addColorStop(0.6, 'rgba(70,200,40,0.6)'); g.addColorStop(1, 'rgba(40,120,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 14; i++) { x.fillStyle = 'rgba(220,255,160,0.5)'; x.beginPath(); x.arc(30 + Math.random() * 68, 30 + Math.random() * 68, 3 + Math.random() * 6, 0, 7); x.fill(); } });
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: toxTex, transparent: true, depthWrite: false, toneMapped: false }));
    m.position.y = 0.02; m.visible = false; scene.add(m); env.toxic.push({ m, on: false, x: 0, z: 0 });
  }
  // рама с указателем над дорогой: две фермы и щит
  env.archM = new THREE.MeshLambertMaterial({ color: 0x5d6d80 });
  env.arch = new THREE.Group(); scene.add(env.arch);
  const bar = (x, y, z, sx, sy, sz, rz = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), env.archM); m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = true; env.arch.add(m); };
  const xl = -(R + 1.0), xr = SL_X + 2.4, cx = (xl + xr) / 2, wd = xr - xl;
  for (const x of [xl, xr]) for (const z of [-0.35, 0.35]) bar(x, 4.4, z, 0.16, 8.8, 0.16);
  for (const y of [7.6, 8.7]) for (const z of [-0.35, 0.35]) bar(cx, y, z, wd, 0.12, 0.12);
  for (let i = 0; i < 12; i++) bar(xl + ((i + 0.5) * wd) / 12, 8.15, 0.35, 0.07, 1.42, 0.07, i % 2 ? 0.76 : -0.76);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
  env.signCtx = cv.getContext('2d'); env.signTex = new THREE.CanvasTexture(cv); env.signTex.colorSpace = THREE.SRGBColorSpace; env.signTex.anisotropy = 8;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 1.65), new THREE.MeshLambertMaterial({ map: env.signTex }));
  sign.position.set(0, 8.15, 0.45); env.arch.add(sign); env.arch.position.z = -52;
  // мешки с песком — рубеж
  const bagTex = canvasTex(64, 64, (x) => { x.fillStyle = '#c2ab7c'; x.fillRect(0, 0, 64, 64); for (let i = 0; i < 64; i += 4) { x.fillStyle = 'rgba(80,62,34,' + (0.12 + Math.random() * 0.16) + ')'; x.fillRect(i, 0, 1.6, 64); x.fillRect(0, i, 64, 1.6); } }, [2, 2]);
  const bags = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10).scale(0.33, 0.165, 0.22), new THREE.MeshLambertMaterial({ map: bagTex }), 40);
  let k = 0;
  { const p = bags.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const f = (v, a) => Math.sign(v) * Math.pow(Math.abs(v / a), 0.62) * a; p.setXYZ(i, f(p.getX(i), 0.33), f(p.getY(i), 0.165), f(p.getZ(i), 0.22)); } bags.geometry.computeVertexNormals(); } // мешок, а не шар
  for (const s of [-1, 1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 6 - row; i++) {
    const x = s * (1.55 + i * 0.6 + row * 0.3); if (Math.abs(x) > R - 0.2) continue;
    m4.makeRotationY((r() - 0.5) * 0.35); m4.setPosition(x, 0.16 + row * 0.27, -1.6 + (r() - 0.5) * 0.12); bags.setMatrixAt(k, m4); bags.setColorAt(k++, tmpC.setHSL(0.11, 0.2, 0.68 + r() * 0.3));
  }
  bags.count = k; bags.castShadow = bags.receiveShadow = true; bags.frustumCulled = false; scene.add(bags);
  // подиум героя в меню
  env.podium = new THREE.Group();
  const pd = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.25, 40), new THREE.MeshLambertMaterial({ color: 0x3a4048 })); pd.position.y = 0.125; pd.receiveShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.035, 8, 64), new THREE.MeshBasicMaterial({ color: 0xffa630 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.25;
  env.podium.add(pd, ring); env.podium.position.set(0, 0, 0.3); scene.add(env.podium);
  // линия дальности
  const rTex = canvasTex(512, 64, (x) => {
    const gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,170,60,0)'); gr.addColorStop(0.55, 'rgba(255,170,60,0.85)'); gr.addColorStop(1, 'rgba(255,170,60,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 512, 64);
    x.font = '30px "Russo One", Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(60,25,0,0.85)'; x.fillText('◄ ДАЛЬНОСТЬ ►', 256, 36);
  });
  env.rangeMat = new THREE.MeshBasicMaterial({ map: rTex, transparent: true, depthWrite: false });
  env.range = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, 1.1).rotateX(-Math.PI / 2), env.rangeMat);
  env.range.position.y = 0.03; env.range.visible = false; scene.add(env.range);
})();
function drawSign(text) { // дорожный указатель
  const c = env.signCtx; c.fillStyle = '#e9efe9'; c.fillRect(0, 0, 512, 128); c.fillStyle = '#14694a'; c.fillRect(6, 6, 500, 116);
  c.strokeStyle = '#e9efe9'; c.lineWidth = 4; c.strokeRect(14, 14, 484, 100);
  c.fillStyle = '#f4f8f2'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '46px "Russo One", Arial, sans-serif'; c.fillText(text, 256, 52); c.font = '24px "Russo One", Arial, sans-serif'; c.fillText('РУБЕЖ · 50 м', 256, 94); env.signTex.needsUpdate = true;
}
// лепестки сакуры медленно падают
function petal() {
  pPtr = (pPtr + 1) % MAXP; const p = ps[pPtr];
  Object.assign(p, { on: true, x: (Math.random() * 2 - 1) * 9, y: 8 + Math.random() * 3, z: -2 - Math.random() * 40, vx: 0.4 + Math.random() * 0.6, vy: -0.6, vz: 0.3, g: 0.15, life: 6, max: 6, s: 0.55 });
  pMesh.setColorAt(p.i, tmpC.setHex(curLoc.key === 'meadow' ? [0xff8ac0, 0xffe066, 0xffffff, 0xc79bff][Math.floor(Math.random() * 4)] : Math.random() < 0.5 ? 0xffb7d5 : 0xffd6e7)); pColorDirty = true;
}
let curLoc = null;
function applyLoc(L) {
  const loc = locOf(L);
  if (loc === curLoc) return; curLoc = loc;
  scene.background = null; scene.fog.color.setHex(loc.sky); world.show(loc);
  env.archM.color.setHex(loc.arch); env.arch.visible = !loc.noArch;
  hemi.color.setHex(loc.hemi[0]); hemi.groundColor.setHex(loc.hemi[1]); hemi.intensity = loc.hemi[2];
  sun.color.setHex(loc.sun[0]); sun.intensity = loc.sun[1];
  drawSign(loc.name.toUpperCase());
}
// настроение уровня: туман, ночь или гроза. Меняем только цвет и силу уже стоящего света — новых ламп не добавляем (так быстрее на телефоне)
let mood = '';
function setMood(F) {
  const loc = curLoc || LOCS[0]; mood = F.includes('night') ? 'night' : F.includes('storm') ? 'storm' : F.includes('fog') ? 'fog' : '';
  const m = { night: { fog: [10, 85], col: 0x16244a, hemi: 0.5, hc: 0x7f9be0, sun: 0.3, sc: 0x8fb0ff }, storm: { fog: [24, 130], col: 0x6d7a88, hemi: 0.72, hc: 0xb4c2d4, sun: 0.22, sc: 0xcfe0ff }, fog: { fog: [14, 72], col: loc.sky } }[mood];
  scene.fog.near = m ? m.fog[0] : loc.fog[0]; scene.fog.far = m ? m.fog[1] : loc.fog[1]; scene.fog.color.setHex(m ? m.col : loc.sky);
  hemi.color.setHex((m && m.hc) || loc.hemi[0]); hemi.intensity = loc.hemi[2] * ((m && m.hemi) || 1);
  sun.color.setHex((m && m.sc) || loc.sun[0]); sun.intensity = loc.sun[1] * ((m && m.sun) || 1);
  world.dome.visible = !m; scene.background = m ? scene.fog.color : null; muzzleLight.distance = mood === 'night' ? 22 : 8;
  rain.visible = mood === 'storm'; snow.visible = !rain.visible && (ui.evNow().id === 'ny' || loc.key === 'mount'); // в горах снег идёт всегда
}
// дождь: один объект из палочек, который едет вниз по кругу
const RAIN_H = 16, rain = (() => {
  const p = []; for (let i = 0; i < 420; i++) { const x = (Math.random() * 2 - 1) * 13, y = Math.random() * RAIN_H, z = 8 - Math.random() * 46; for (const k of [0, RAIN_H]) p.push(x, y + k, z, x + 0.05, y + k + 0.75, z); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const m = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xcfe2f5, transparent: true, opacity: 0.42, fog: false })); m.frustumCulled = false; m.visible = false; scene.add(m); return m;
})();
// снег на новогоднем событии
const snow = (() => {
  const p = []; for (let i = 0; i < 320; i++) { const x = (Math.random() * 2 - 1) * 13, y = Math.random() * RAIN_H, z = 3 - Math.random() * 34; for (const k of [0, RAIN_H]) p.push(x, y + k, z); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const tex = canvasTex(32, 32, (x) => { const g = x.createRadialGradient(16, 16, 1, 16, 16, 15); g.addColorStop(0, '#fff'); g.addColorStop(0.55, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); });
  const m = new THREE.Points(geo, new THREE.PointsMaterial({ map: tex, size: 0.14, transparent: true, opacity: 0.9, depthWrite: false, fog: false, toneMapped: false })); m.frustumCulled = false; m.visible = false; scene.add(m); return m;
})();
let boltT = 0; // вспышка молнии


// ---------------------------------------------------------------- Загрузка моделей и анимаций
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const GL = {}, glP = {}, CLIPS = {};
// аниме-свет: две ступени тени вместо плавной; глаза рисуются поверх лица без теней
const polRamp = new THREE.DataTexture(new Uint8Array([110, 120, 225, 255]), 4, 1, THREE.RedFormat); polRamp.minFilter = polRamp.magFilter = THREE.LinearFilter; polRamp.needsUpdate = true;
function polinkaMat(o) {
  const m = o.material, eyes = /_eyes$/.test(m.name); o.frustumCulled = false; o.castShadow = !eyes;
  if (eyes) { o.material = new THREE.MeshBasicMaterial({ map: m.map, transparent: true, depthWrite: false, side: THREE.DoubleSide }); o.renderOrder = 2; return; }
  o.material = new THREE.MeshToonMaterial({ color: 0xbdb2ae, map: m.map, gradientMap: polRamp, alphaTest: 0.5, side: THREE.DoubleSide }); noFlip(o.material);
}
function loadGLB(name) {
  const me = HEROES.find((h) => h.id === name); // Полинка и Рус
  if (!glP[name]) {
    glP[name] = new Promise((res, rej) => loader.load('models/mx/' + name + '.glb', (g) => {
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        const conv = (m) => new THREE.MeshLambertMaterial({ color: m.color ? m.color.clone() : 0xffffff, map: m.map || null, alphaTest: me ? m.alphaTest : 0.35, side: me ? m.side : THREE.DoubleSide });
        if (/^(Pol|Rus)_/.test(o.material.name)) { polinkaMat(o); return; } // аниме-герои: свой мягкий свет
        o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
        o.frustumCulled = false; o.castShadow = true;
      });
      g.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g.scene);
      g.unitScale = 1 / Math.max(0.001, box.max.y - box.min.y);
      let hips = null; g.scene.traverse((o) => { if (!hips && o.isBone && /Hips$/.test(o.name)) hips = o; });
      g.hipsY = hips ? hips.position.y : 0;
      g.anime = !!me; g.me = me; GL[name] = g; res(g);
    }, undefined, rej));
  }
  return glP[name];
}
async function loadClip(name) { const g = await loadGLB('A_' + name); CLIPS[name] = g.animations[0]; CLIPS[name].restHips = g.hipsY; CLIPS[name].key = name; }
// подгоняем анимацию под рост персонажа (анимации сняты на эталонной фигуре)
function fitClip(clip, gl) {
  const out = clip.clone();
  out.tracks = out.tracks.filter((t) => !t.name.endsWith('.position') || /Hips\.position$/.test(t.name));
  const ht = out.tracks.find((t) => /Hips\.position$/.test(t.name));
  if (ht && gl.hipsY) {
    const k = gl.hipsY / ((gl.anime && clip.restHips) || ht.values[1] || 1); // героям рост считаем от спокойной стойки, чтобы стояли на земле
    if (isFinite(k) && k > 0.2 && k < 5) { ht.values = ht.values.slice(); for (let i = 0; i < ht.values.length; i++) ht.values[i] *= k; }
    const gr = gl.me && gl.me.ground[clip.key]; if (gr) for (let i = 1; i < ht.values.length; i += 3) ht.values[i] -= (gr / (gl.me.h * gl.unitScale)) * clamp(ht.values[i] / gl.hipsY, 0, 1);
  }
  return out;
}

// персонаж со скелетом (герой, босс)
class Unit {
  constructor(gltf, height, clips, skirt) {
    this.g = new THREE.Group();
    this.model = SkeletonUtils.clone(gltf.scene);
    this.model.scale.multiplyScalar(gltf.unitScale * height);
    this.g.add(this.model);
    if (skirt) this.addSkirt(skirt, height);
    this.g.add(makeShadow(height * 0.7));
    this.mixer = new THREE.AnimationMixer(this.model);
    this.acts = {};
    for (const [key, name] of Object.entries(clips)) if (CLIPS[name]) this.acts[key] = this.mixer.clipAction(fitClip(CLIPS[name], gltf));
    this.base = 'idle'; this.cur = null; this.dead = false;
    this.wrist = null; this.model.traverse((o) => { if (!this.wrist && /RightHand$/.test(o.name)) this.wrist = o; });
    this.gun = new THREE.Group(); this.gun.scale.setScalar(0.72); this.g.add(this.gun);
    this.muzzle = new THREE.Object3D();
    this.tier = -1; this.aim = 0;
    this.mats = [];
    this.model.traverse((o) => { if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); this.mats.push(...[].concat(o.material)); } });
    this.mixer.addEventListener('finished', (e) => { if (e.action === this.cur && !this.dead) this.play(this.base, 0.15); });
  }
  // плиссированная юбка: конус с «гармошкой», крепится к кости таза и двигается вместе с ней
  addSkirt(o, height) {
    let hips = null; this.model.traverse((b) => { if (!hips && b.isBone && /Hips$/.test(b.name)) hips = b; });
    if (!hips) return;
    const seg = 28, top = o.top * height, bot = o.bottom * height, len = o.len * height;
    const geo = new THREE.CylinderGeometry(top, bot, len, seg, 3, true);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { // складки: чередуем радиус по кругу, внизу сильнее
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
      const k = 1 + Math.cos(a * seg / 2) * 0.06 * (0.5 - y / len);
      p.setXYZ(i, x * k, y, z * k);
    }
    geo.computeVertexNormals();
    geo.translate(0, -len / 2, 0);
    const mat = new THREE.MeshLambertMaterial({ color: o.color, side: THREE.DoubleSide });
    const sk = new THREE.Mesh(geo, mat); sk.frustumCulled = false;
    // кость живёт в масштабе модели — компенсируем, чтобы размеры были в метрах сцены
    this.model.updateMatrixWorld(true);
    const ws = new THREE.Vector3(); hips.getWorldScale(ws);
    sk.scale.setScalar(1 / ws.y);
    sk.position.set(0, (o.y * height) / ws.y, 0);
    hips.add(sk);
    this.skirt = sk;
  }
  setGun(tier) {
    const skin = mode === 'play' && run && run.wp ? '' : S.gun; // на уровнях с особым оружием в руках именно оно
    if ((tier === this.tier && skin === this.skin) || !this.wrist) return;
    this.tier = tier; this.skin = skin;
    let len;
    if (skin) { for (let i = this.gun.children.length - 1; i >= 0; i--) this.gun.remove(this.gun.children[i]); const q = new THREE.Group(), k = 1.1 + tier * 0.09; len = buildSkin(q, skin) * k; q.scale.setScalar(k); this.gun.add(q); }
    else len = buildGun(this.gun, tier);
    this.muzzle.position.set(0, 0.02, -len - 0.3); this.gun.add(this.muzzle);
  }
  play(key, fade = 0.2, once = false) {
    const a = this.acts[key] || this.acts.idle; if (!a) return;
    if (this.cur === a && !once) return;
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; a.enabled = true; a.setEffectiveWeight(1); a.play();
    if (this.cur && this.cur !== a) this.cur.crossFadeTo(a, fade, false);
    this.cur = a;
  }
  flash(v) { for (const m of this.mats) if (m.emissive) m.emissive.setScalar(v); }
  update(dt) {
    this.mixer.update(dt); if (this.pose) this.pose(this);
    if (this.wrist && this.tier >= 0) {
      this.g.updateMatrixWorld(true);
      this.wrist.getWorldPosition(V1); this.g.worldToLocal(V1);
      this.gun.position.copy(V1);
      this.gun.rotation.set(this.aim, Math.PI, 0);
    }
  }
  dispose() { scene.remove(this.g); }
}
const HERO_CLIPS = { idle: 'Idle', fire: 'FiringRifle', hit: 'Hit', die: 'Dying', wave: 'Idle' };
const BOSS_CLIPS = { idle: 'MWalk', walk: 'MWalk', punch: 'MPunch', die: 'MDie' };

// оружие в руке: собирается из деталей (ствольная коробка, цевьё, магазин, приклад, прицел)
const gunCyl = new THREE.CylinderGeometry(1, 1, 1, 10).rotateX(Math.PI / 2), gunBox = new THREE.BoxGeometry(1, 1, 1);
const gunM = {}; const GM = (c, s = 40) => gunM[c] || (gunM[c] = new THREE.MeshPhongMaterial({ color: c, shininess: s, specular: 0x55585c }));
function buildGun(group, tier) {
  for (let i = group.children.length - 1; i >= 0; i--) group.remove(group.children[i]);
  const w = WEAPONS[tier], L = w.len, steel = GM(0x2b2e33, 70), dark = GM(0x17181a, 30), body = GM([0x3a3f47, 0x33383c, 0x2f3236, 0x3b4238, 0x454b52][tier], 60), furn = GM([0x22201e, 0x1f2124, 0x6b4528, 0x2c3128, 0x7a2b2b][tier], 25);
  const b = (sx, sy, sz, m, x, y, z, rx = 0) => { const q = new THREE.Mesh(gunBox, m); q.scale.set(sx, sy, sz); q.position.set(x, y, z); q.rotation.x = rx; q.castShadow = true; group.add(q); };
  const c = (r, len, m, x, y, z) => { const q = new THREE.Mesh(gunCyl, m); q.scale.set(r, r, len); q.position.set(x, y, z); q.castShadow = true; group.add(q); };
  if (tier === 0) { b(0.075, 0.09, 0.42, steel, 0, 0.05, -0.16); b(0.07, 0.05, 0.36, body, 0, -0.015, -0.13); c(0.018, 0.1, dark, 0, 0.05, -0.4); b(0.07, 0.24, 0.11, furn, 0, -0.13, 0.03, -0.25); b(0.02, 0.03, 0.03, dark, 0, 0.11, -0.34); return L; }
  const z0 = 0.12, rl = L * 0.5; // казённая часть и длина ствольной коробки
  b(0.085, 0.13, rl, body, 0, 0.02, z0 - rl / 2); b(0.09, 0.035, rl * 0.9, steel, 0, 0.1, z0 - rl / 2);
  b(0.06, 0.2, 0.08, furn, 0, -0.13, 0.04, -0.35);                                    // рукоять
  if (tier < 4) { b(0.08, 0.095, L * 0.42, furn, 0, 0.015, z0 - rl - L * 0.2); c(0.022, L * 0.5, steel, 0, 0.03, -L - 0.02); c(0.034, 0.09, dark, 0, 0.03, -L - 0.26); b(0.018, 0.07, 0.02, dark, 0, 0.085, -L - 0.08); }
  if (tier === 1) { b(0.05, 0.3, 0.075, dark, 0, -0.17, -0.12, 0.06); b(0.03, 0.05, 0.3, steel, 0, 0.05, 0.26); b(0.05, 0.16, 0.03, dark, 0, 0.01, 0.42); }
  if (tier === 2) { b(0.055, 0.17, 0.1, dark, 0, -0.13, -0.17, 0.2); b(0.055, 0.15, 0.09, dark, 0, -0.25, -0.22, 0.45); b(0.065, 0.12, 0.34, furn, 0, -0.02, 0.3, -0.08); b(0.05, 0.05, 0.16, dark, 0, 0.145, -0.08); c(0.03, 0.14, steel, 0, 0.17, -0.08); }
  if (tier === 3) { b(0.2, 0.2, 0.22, GM(0x4d5638, 20), -0.05, -0.16, -0.16); b(0.07, 0.14, 0.34, furn, 0, -0.01, 0.31); c(0.034, L * 0.42, dark, 0, 0.03, -L * 0.82); for (const s of [-1, 1]) b(0.02, 0.26, 0.02, steel, s * 0.07, -0.1, -L * 0.95, 0.3); b(0.03, 0.06, 0.2, steel, 0, 0.16, -0.1); for (let i = 0; i < 5; i++) c(0.014, 0.1, GM(0xd9a93e, 90), 0.02 + i * 0.022, -0.02 - i * 0.012, -0.16); }
  if (tier === 4) { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; c(0.02, L * 0.85, steel, Math.cos(a) * 0.06, 0.02 + Math.sin(a) * 0.06, -L * 0.78); } for (const z of [-L * 0.45, -L * 0.8, -L * 1.15]) c(0.095, 0.035, dark, 0, 0.02, z); c(0.11, 0.3, body, 0, 0.02, -0.18); b(0.24, 0.24, 0.26, furn, -0.12, -0.16, -0.02); b(0.04, 0.12, 0.05, dark, 0, 0.17, -0.06); }
  return w.len;
}

// ---------------------------------------------------------------- «Запекание» анимаций в кадры для толпы
const allBakedIM = [];
function bake(name, clipName, nf, height, max) {
  const gl = GL[name], root = gl.scene, mixer = new THREE.AnimationMixer(root);
  const clip = fitClip(CLIPS[clipName], gl), act = mixer.clipAction(clip); act.reset().play();
  const skinned = []; root.traverse((o) => { if (o.isSkinnedMesh) skinned.push(o); });
  const mats = skinned.map((sm) => { const m = [].concat(sm.material)[0]; return new THREE.MeshLambertMaterial({ map: m.map, color: m.color, alphaTest: 0.35 }); });
  const scale = gl.unitScale * height, frames = [];
  for (let f = 0; f < nf; f++) {
    mixer.setTime((clip.duration * f) / nf);
    root.updateMatrixWorld(true);
    const geos = skinned.map((sm) => {
      sm.skeleton.update();
      const src = sm.geometry, pos = src.attributes.position, uv = src.attributes.uv, n = pos.count;
      const P = new Float32Array(n * 3), U = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        V1.fromBufferAttribute(pos, i); sm.applyBoneTransform(i, V1); V1.applyMatrix4(sm.matrixWorld).multiplyScalar(scale);
        P[i * 3] = V1.x; P[i * 3 + 1] = V1.y; P[i * 3 + 2] = V1.z;
        if (uv) { U[i * 2] = uv.getX(i); U[i * 2 + 1] = uv.getY(i); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      geo.setIndex(Array.from(src.index.array));
      return geo;
    });
    const merged = mergeGeometries(geos, true);
    merged.computeVertexNormals();
    const im = IM(merged, mats, max); im.castShadow = true; im.setColorAt(0, WHITE); im.count = 0; im.visible = false;
    allBakedIM.push(im); frames.push(im);
  }
  act.stop(); mixer.stopAllAction();
  return { nf, dur: clip.duration, im: frames };
}

// ---------------------------------------------------------------- Зомби
const ZT = [
  { model: 'Z_Warzombie', anim: 'walk', s: 1.0, hp: 1, spd: 1, tint: [1.5, 1.5, 1.35], dmg: 1 },       // обычный
  { model: 'Z_Parasite', anim: 'run', s: 1.0, hp: 0.5, spd: 1.7, tint: [1.45, 1.3, 1.25], dmg: 1 },     // бегун
  { model: 'Z_Copzombie', anim: 'walk', s: 1.5, hp: 4, spd: 0.75, tint: [1.4, 0.75, 0.7], dmg: 3 }, // громила
  { model: 'Z_Zombiegirl', anim: 'walk', s: 0.95, hp: 0.8, spd: 1.15, tint: [1.35, 1.35, 1.3], dmg: 1 }, // зомби-девушка
  { model: 'Z_Warzombie', anim: 'walk', s: 1.1, hp: 0.7, spd: 1.05, tint: [0.5, 1.9, 0.45], dmg: 2, boom: true }, // зомби-бомба
  { model: 'Z_Copzombie', anim: 'walk', s: 2.1, hp: 15, spd: 0.8, tint: [1.9, 1.35, 0.45], dmg: 6, elite: true }, // элита: золотой громила, за него — награда
  { model: 'Z_Copzombie', anim: 'walk', s: 1.12, hp: 1.3, spd: 0.92, tint: [0.95, 1.15, 1.6], dmg: 1.5, shield: 2.2 },  // 6 щитоносец: сначала сломай щит (взрыв снимает сразу)
  { model: 'Z_Warzombie', anim: 'walk', s: 1.4, hp: 2.2, spd: 0.85, tint: [1.7, 0.75, 1.5], dmg: 2, split: 3 },          // 7 матрёшка: из неё выскакивают трое мелких
  { model: 'Z_Parasite', anim: 'run', s: 0.68, hp: 0.3, spd: 1.55, tint: [1.8, 0.9, 1.6], dmg: 1 },                      // 8 мелкий из матрёшки
  { model: 'Z_Zombiegirl', anim: 'walk', s: 1.12, hp: 1.8, spd: 1.2, tint: [1.0, 1.7, 0.5], dmg: 1, spit: true },         // 9 плевун: останавливается и плюёт
  { model: 'Z_Zombiegirl', anim: 'walk', s: 1.28, hp: 3, spd: 1.1, tint: [1.25, 0.7, 1.9], dmg: 2, shaman: true },        // 10 шаман: поднимает мёртвых
  { model: 'Z_Parasite', anim: 'run', s: 0.95, hp: 0.55, spd: 1.45, tint: [1.9, 1.05, 0.4], dmg: 1, zig: true },          // 11 прыгун: мечется из стороны в сторону
  { model: 'Z_Warzombie', anim: 'walk', s: 1.05, hp: 2.6, spd: 2.0, tint: [2.6, 1.9, 0.35], dmg: 0, gold: true },         // 12 золотой: убегает с монетами
];
const zShieldIM = IM(new THREE.CylinderGeometry(0.85, 0.85, 1.05, 8, 1, true, -0.5, 1.0).translate(0, 0.72, -0.32), new THREE.MeshPhongMaterial({ side: THREE.DoubleSide, shininess: 90, map: canvasTex(128, 192, (x) => { x.fillStyle = '#3d4d63'; x.fillRect(0, 0, 128, 192); x.strokeStyle = '#a9c0d8'; x.lineWidth = 9; x.strokeRect(6, 6, 116, 180); x.fillStyle = 'rgba(180,220,245,.8)'; x.fillRect(26, 24, 76, 34); x.fillStyle = '#d8372c'; x.fillRect(18, 104, 92, 16); }) }), 90);
const orbIM = IM(new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 90); // метка над головой у особых врагов
orbIM.setColorAt(0, WHITE);
const MAXZ = 220;
const ZB = {};
let zShadow = null;
const zs = [];
for (let i = 0; i < MAXZ; i++) zs.push({ i, on: false, type: 0, x: 0, z: 0, hp: 0, max: 0, spd: 0, dmg: 0, at: 0, dying: false, dt: 0, flash: 0, burn: 0, yaw: 0 });
let zPtr = 0, zActive = 0;
function spawnZombie(x, zz, type, hp, spd, dmg) {
  for (let n = 0; n < MAXZ; n++) {
    zPtr = (zPtr + 1) % MAXZ; const z = zs[zPtr];
    if (z.on) continue;
    Object.assign(z, { on: true, type, x, z: zz, hp, max: hp, spd, dmg, at: Math.random() * 2, dying: false, dt: 0, flash: 0, burn: 0, slowT: 0, danceT: 0, pushT: 0, pushD: 0, dotT: 0, dotD: 0, dotC: 0, yaw: 0, rich: !!run && run.richT > 0, sh: (ZT[type].shield || 0) * hp / ZT[type].hp, ct: 1 + Math.random() * 1.5, ph: Math.random() * 6 });
    z.shMax = z.sh; zActive++; return z;
  }
  return null;
}

// ---------------------------------------------------------------- Отряд (запечённые солдаты)
let SQ = null; // { fire: {...}, die: {...} }
const sqShadowN = 40;
let sqShadow = null;
const squad = []; // { x, z, shotT, ph }
const dyingSq = []; // { x, z, t }
const recruitsVis = []; // золотые фигурки на бочках, пересчитываются каждый кадр
function slotPos(i) {
  const row = Math.floor(i / 6), col = i % 6;
  const off = (col - 2.5) * 0.58 + (row % 2 ? 0.29 : 0);
  return { x: off, z: 0.9 + row * 0.55 };
}
// роли: каждый 4-й — щитовик (принимает один удар на щит), каждый 6-й — медик (лечит Полинку)
function roleOf() { const k = run ? ++run.recruits : 1; return k % 6 === 0 ? 'medic' : k % 4 === 0 ? 'shield' : ''; }
let shieldIM = null, medIM = null;
function initRoles() {
  const sg = new THREE.CylinderGeometry(0.42, 0.42, 1.05, 10, 1, true, -0.75, 1.5).translate(0, 0, -0.32);
  shieldIM = IM(sg, new THREE.MeshPhongMaterial({ side: THREE.DoubleSide, shininess: 80, map: canvasTex(128, 192, (x) => { x.fillStyle = '#2c3a4c'; x.fillRect(0, 0, 128, 192); x.strokeStyle = '#8fa6bd'; x.lineWidth = 7; x.strokeRect(5, 5, 118, 182); x.fillStyle = 'rgba(170,215,240,.75)'; x.fillRect(30, 26, 68, 30); x.fillStyle = '#ffc52e'; x.fillRect(20, 112, 88, 12); }) }), CFG.maxSquad);
  medIM = IM(new THREE.BoxGeometry(0.36, 0.42, 0.18), new THREE.MeshLambertMaterial({ map: canvasTex(64, 64, (x) => { x.fillStyle = '#f3f3ee'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#d82a2a'; x.fillRect(25, 10, 14, 44); x.fillRect(10, 25, 44, 14); }) }), CFG.maxSquad);
  shieldIM.castShadow = true;
}
function addSoldiers(n, fromX, fromZ) {
  let added = 0;
  if (run && run.feats.includes('solo')) return 0;
  for (let k = 0; k < n && squad.length < CFG.maxSquad; k++) {
    squad.push({ x: fromX !== undefined ? fromX + (Math.random() - 0.5) : heroX, z: fromZ !== undefined ? fromZ : 1.5, shotT: Math.random() * 0.5, ph: Math.random(), role: roleOf() });
    added++;
  }
  return added;
}
function killSoldier(gate) { // gate — отняли ворота: от этого щит не спасает
  if (!gate && run.shieldN > 0) { shieldHit(); return true; }
  const sh = !gate && squad.find((q) => q.role === 'shield'); // первым удар принимает щит
  if (sh) { sh.role = ''; burst(sh.x, 1.1, sh.z - 0.4, 0x9fb6cc, 10, 5); floater('🛡 ЩИТ!', sh.x, 2.6, sh.z, 'w'); sfx.tick(); return true; }
  const s = squad.pop(); if (!s) return false;
  dyingSq.push({ x: s.x, z: s.z, t: 0 });
  burst(s.x, 1, s.z, 0x9a1c1c, 6, 4);
  return true;
}
function renderCrowds() {
  for (const im of allBakedIM) im.count = 0;
  let sc = 0, orb = 0; zShieldIM.count = 0;
  const cold = run && run.freeze > 0, putOrb = (x, y, z, c) => { if (orb >= 90) return; const q = 1 + Math.sin(envT * 6 + x) * 0.15; setIM(orbIM, orb, x, y + Math.sin(envT * 4 + z) * 0.08, z, q, q, q); orbIM.setColorAt(orb++, tmpC.setHex(c)); };
  // зомби
  for (const z of zs) {
    if (!z.on) continue;
    const T = ZT[z.type], B = ZB[T.model], s = T.s;
    let an, f;
    if (z.dying) { an = B.die; f = Math.min(an.nf - 1, ((z.dt / 0.9) * an.nf) | 0); }
    else { an = B[T.anim]; f = (((z.at / an.dur) * an.nf) | 0) % an.nf; }
    const im = an.im[f], k = im.count++;
    m4.makeRotationY(z.yaw); m4.scale(V1.set(s, s, s)); m4.setPosition(z.x, 0, z.z);
    im.setMatrixAt(k, m4);
    if (z.flash > 0) tmpC.setRGB(3, 3, 3);
    else if (z.danceT > 0) tmpC.setHSL((envT * 1.4 + z.ph * 0.16) % 1, 1, 0.62).multiplyScalar(2);
    else if (z.burn > 0) tmpC.setRGB(2.2, 1.1, 0.5);
    else if (z.dotT > 0 && z.dotC) tmpC.setRGB(0.55, 2.2, 0.4);
    else if (cold || z.slowT > 0) tmpC.setRGB(0.6, 1.3, 2.4);
    else tmpC.setRGB(T.tint[0], T.tint[1], T.tint[2]);
    im.setColorAt(k, tmpC);
    if (!z.dying) {
      if (z.sh > 0 && zShieldIM.count < 90) { m4.makeRotationY(z.yaw); m4.scale(V1.set(s, s, s)); m4.setPosition(z.x, 0, z.z); zShieldIM.setMatrixAt(zShieldIM.count++, m4); }
      if (T.shaman) putOrb(z.x, 2.7, z.z, 0xc060ff); else if (T.spit) putOrb(z.x, 2.4, z.z, 0x9dff3a); else if (T.gold) putOrb(z.x, 2.4, z.z, 0xffd21f);
    }
    if (sc < MAXZ) setIM(zShadow, sc++, z.x, 0.03, z.z, s, 1, s);
  }
  zShadow.count = sc; zShadow.instanceMatrix.needsUpdate = true;
  // солдаты отряда (смотрят вперёд, то есть поворот π)
  let ss = 0; shieldIM.count = medIM.count = 0;
  const putS = (an, f, x, z, col, sc2 = 1, ry = Math.PI, y = 0) => {
    const im = an.im[f], k = im.count++;
    m4.makeRotationY(ry); m4.scale(V1.set(sc2, sc2, sc2)); m4.setPosition(x, y, z);
    im.setMatrixAt(k, m4); im.setColorAt(k, col);
  };
  const base = tmpC.clone();
  for (const s of squad) {
    const an = SQ.fire, f = (((s.ph * an.nf) | 0) + ((performance.now() / 1000 / an.dur) * an.nf | 0)) % an.nf;
    if (vic) { putS(an, 0, s.x, s.z, base.setRGB(1.5, 1.5, 1.5), 1, s.x < 0 ? -1.15 : 1.15, Math.max(0, Math.sin(vic.t * 7 + s.ph * 6)) * (vic.t < 4 ? 0.2 : 0)); if (ss < sqShadowN) setIM(sqShadow, ss++, s.x, 0.03, s.z, 0.8, 1, 0.8); continue; } // в сцене победы отряд стоит по бокам и подпрыгивает
    putS(an, f, s.x, s.z, base.setRGB(1.5, 1.5, 1.5));
    if (s.role === 'shield') setIM(shieldIM, shieldIM.count++, s.x - 0.12, 0.95, s.z - 0.22, 1, 1, 1); else if (s.role === 'medic') setIM(medIM, medIM.count++, s.x, 1.22, s.z + 0.24, 1, 1, 1);
    if (ss < sqShadowN) setIM(sqShadow, ss++, s.x, 0.03, s.z, 0.8, 1, 0.8);
  }
  for (const d of dyingSq) { const an = SQ.die; putS(an, Math.min(an.nf - 1, ((d.t / 0.8) * an.nf) | 0), d.x, d.z, base.setRGB(1, 1, 1)); }
  for (const c of civs) if (c.on) { const an = SQ.run, im = an.im[(((c.at / an.dur) * an.nf) | 0) % an.nf], k = im.count++; m4.makeRotationY(0); m4.setPosition(c.x, 0, c.z); im.setMatrixAt(k, m4); im.setColorAt(k, base.setRGB(1.2, 2.1, 1.2)); putOrb(c.x, 2.6, c.z, 0x5cff7a); if (ss < sqShadowN) setIM(sqShadow, ss++, c.x, 0.03, c.z, 0.8, 1, 0.8); }
  orbIM.count = orb; orbIM.instanceMatrix.needsUpdate = zShieldIM.instanceMatrix.needsUpdate = true; if (orb) orbIM.instanceColor.needsUpdate = true;
  for (const r of recruitsVis) putS(SQ.fire, 0, r.x, r.z, base.setRGB(2.2, 1.7, 0.45), 0.8); // золотые
  shieldIM.instanceMatrix.needsUpdate = medIM.instanceMatrix.needsUpdate = true;
  sqShadow.count = ss; sqShadow.instanceMatrix.needsUpdate = true;
  for (const im of allBakedIM) { im.visible = im.count > 0; if (im.count) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; } }
}

// ---------------------------------------------------------------- Пули (трассеры), частицы, надписи
const MAXB = 420;
const bMesh = IM(new THREE.BoxGeometry(0.1, 0.1, 1.6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }), MAXB);
// с пушкой из магазина пули рисуем плотным цветом, иначе на светлой дороге он выцветает в белый
const bMat0 = bMesh.material, bMat1 = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
const B_COL = 0xffb347, bCol = new THREE.Color(); let bColorDirty = false; for (let i = 0; i < MAXB; i++) bMesh.setColorAt(i, bCol.setHex(B_COL));
const bs = []; for (let i = 0; i < MAXB; i++) bs.push({ i, on: false, x: 0, y: 1.3, z: 0, vx: 0, dmg: 0, left: 0 });
let bPtr = 0;
function fireBullet(x, y, z, dmg, range, spread, vxAdd = 0, col = B_COL) {
  for (let q = 0; q < MAXB; q++) {
    bPtr = (bPtr + 1) % MAXB; const b = bs[bPtr];
    if (b.on) continue;
    b.on = true; b.x = x; b.y = y; b.z = z; b.dmg = dmg; b.left = range; b.pierce = 0; b.fl = 0; b.bomb = false; b.h = false; b.rl = false; if (b.col !== col) { b.col = col; bMesh.setColorAt(b.i, bCol.setHex(col)); bColorDirty = true; }
    b.vx = (Math.random() * 2 - 1) * spread * CFG.bulletSpeed + vxAdd;
    return b;
  }
  return null;
}
const flMesh = IM(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 90);
flMesh.setColorAt(0, WHITE); flMesh.count = 0;
const MAXP = 500;
const pMesh = IM(new THREE.OctahedronGeometry(0.055), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAXP);
const ps = []; for (let i = 0; i < MAXP; i++) { ps.push({ i, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, g: 16, s: 1 }); pMesh.setColorAt(i, WHITE); }
let pPtr = 0, pColorDirty = false;
function burst(x, y, z, color, n, spd = 4, grav = 16, life = 0.6, size = 1) {
  tmpC.setHex(color);
  for (let k = 0; k < n; k++) {
    pPtr = (pPtr + 1) % MAXP; const p = ps[pPtr];
    p.on = true; p.x = x; p.y = y; p.z = z; p.g = grav; p.s = size;
    p.vx = (Math.random() - 0.5) * spd; p.vy = Math.random() * spd * 0.9 + 1; p.vz = (Math.random() - 0.5) * spd;
    p.life = p.max = life * (0.7 + Math.random() * 0.6);
    pMesh.setColorAt(p.i, tmpC);
  }
  pColorDirty = true;
}
function fire(x, y, z, n = 3) { // языки пламени: поднимаются вверх
  for (let k = 0; k < n; k++) {
    pPtr = (pPtr + 1) % MAXP; const p = ps[pPtr];
    Object.assign(p, { on: true, x: x + (Math.random() - 0.5) * 0.6, y: y + Math.random() * 0.5, z: z + (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * 0.6, vy: 2 + Math.random() * 2, vz: 0, g: -1, life: 0.5, max: 0.5, s: 1.6 });
    pMesh.setColorAt(p.i, tmpC.setHex(Math.random() < 0.5 ? 0xff7a1a : 0xffc23a));
  }
  pColorDirty = true;
}
// росчерк: светящаяся палочка от точки к точке, быстро гаснет (молния, отскок, луч)
const MAXZAP = 60, zapIM = IM(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, fog: false }), MAXZAP);
const zaps = []; for (let i = 0; i < MAXZAP; i++) { zaps.push({ t: 0, max: 1, w: 0.1, len: 1, p: new THREE.Vector3(), q: new THREE.Quaternion() }); zapIM.setColorAt(i, WHITE); }
let zapI = 0; const ZAX = new THREE.Vector3(0, 0, 1), ZA = new THREE.Vector3(), ZS = new THREE.Vector3();
function zap(x1, y1, z1, x2, y2, z2, col, w = 0.08, t = 0.16) {
  const i = (zapI = (zapI + 1) % MAXZAP), a = zaps[i]; ZA.set(x2 - x1, y2 - y1, z2 - z1); a.len = ZA.length() || 0.01; a.p.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2); a.q.setFromUnitVectors(ZAX, ZA.divideScalar(a.len)); a.t = a.max = t; a.w = w;
  zapIM.setColorAt(i, tmpC.setHex(col)); zapIM.instanceColor.needsUpdate = true;
}
function bolt(x1, y1, z1, x2, y2, z2, col) { // ломаная молния
  let ax = x1, ay = y1, az = z1; for (let i = 1; i <= 3; i++) { const k = i / 3, j = i < 3 ? 0.9 : 0, bx = lerp(x1, x2, k) + (Math.random() - 0.5) * j, by = lerp(y1, y2, k) + (Math.random() - 0.5) * j, bz = lerp(z1, z2, k) + (Math.random() - 0.5) * j; zap(ax, ay, az, bx, by, bz, col, 0.1, 0.18); ax = bx; ay = by; az = bz; }
}
function updateZaps(dt) {
  let ch = false; for (let i = 0; i < MAXZAP; i++) { const a = zaps[i]; if (a.t <= 0) continue; a.t -= dt; ch = true; if (a.t <= 0) { zapIM.setMatrixAt(i, ZERO); continue; } const k = a.w * (a.t / a.max); m4.compose(a.p, a.q, ZS.set(k, k, a.len)); zapIM.setMatrixAt(i, m4); }
  if (ch) zapIM.instanceMatrix.needsUpdate = true;
}
// осколки стекла от разбитых ворот
const MAXS = 160, shGeo = new THREE.BufferGeometry(); shGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.4, 0, 0.5, -0.24, 0, -0.06, 0.56, 0], 3));
const shIM = IM(shGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }), MAXS); shIM.renderOrder = 4; shIM.visible = false;
const shards = []; for (let i = 0; i < MAXS; i++) { shards.push({ t: 0, max: 1, s: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), e: new THREE.Euler(), w: new THREE.Vector3() }); shIM.setColorAt(i, WHITE); }
let shI = 0; const SHQ = new THREE.Quaternion();
function shatter(g, n = 36) {
  for (let k = 0; k < n; k++) {
    const i = (shI = (shI + 1) % MAXS), a = shards[i], x = (Math.random() - 0.5) * (g.w - 0.3), c = Math.random();
    a.p.set(g.x + x, 0.4 + Math.random() * 2.7, g.z); a.v.set(x * 1.3 + (Math.random() - 0.5) * 3, 1 + Math.random() * 4.5, 2 + Math.random() * 7);
    a.e.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); a.w.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 8);
    a.s = 0.2 + Math.random() * 0.5; a.t = a.max = 0.75 + Math.random() * 0.45;
    shIM.setColorAt(i, c < 0.3 ? WHITE : tmpC.copy(c < 0.7 ? g.u.uA.value : g.u.uB.value));
  }
  shIM.instanceColor.needsUpdate = true; shIM.visible = true;
}
function updateShards(dt) {
  if (!shIM.visible) return; let live = 0;
  for (let i = 0; i < MAXS; i++) {
    const a = shards[i]; if (a.t <= 0) continue; a.t -= dt;
    if (a.t <= 0) { shIM.setMatrixAt(i, ZERO); continue; }
    live++; a.v.y -= 13 * dt; a.p.addScaledVector(a.v, dt); if (a.p.y < 0.06) { a.p.y = 0.06; a.v.multiplyScalar(0.4); a.v.y = 0; a.w.multiplyScalar(0.3); }
    a.e.x += a.w.x * dt; a.e.y += a.w.y * dt; a.e.z += a.w.z * dt; m4.compose(a.p, SHQ.setFromEuler(a.e), ZS.setScalar(a.s * Math.min(1, (a.t / a.max) * 2.5))); shIM.setMatrixAt(i, m4);
  }
  shIM.instanceMatrix.needsUpdate = true; if (!live) shIM.visible = false;
}
function casing(x, y, z) {
  pPtr = (pPtr + 1) % MAXP; const p = ps[pPtr];
  Object.assign(p, { on: true, x, y, z, vx: 2 + Math.random() * 2, vy: 3 + Math.random() * 2, vz: 1 + Math.random(), life: 0.5, max: 0.5, g: 20, s: 0.38 });
  pMesh.setColorAt(p.i, tmpC.setHex(0xe8b540)); pColorDirty = true;
}
function updateParticles(dt) {
  updatePuffs(dt); updateZaps(dt); updateShards(dt);
  for (const p of ps) {
    if (!p.on) continue;
    p.life -= dt;
    if (p.life <= 0) { p.on = false; pMesh.setMatrixAt(p.i, ZERO); continue; }
    p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0.08) { p.y = 0.08; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
    const sc = Math.min(1, (p.life / p.max) * 1.6) * p.s;
    setIM(pMesh, p.i, p.x, p.y, p.z, sc, sc, sc);
  }
  pMesh.instanceMatrix.needsUpdate = true;
  if (pColorDirty) { pMesh.instanceColor.needsUpdate = true; pColorDirty = false; }
}
// вспышка у ствола
const flashSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
flashSprite.scale.setScalar(1.1); flashSprite.visible = false; scene.add(flashSprite);
const boomSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
boomSprite.visible = false; scene.add(boomSprite);
let boomT = 0;
// клубы дыма от взрывов
const puffTex = canvasTex(128, 128, (x) => { for (let i = 0; i < 26; i++) { const a = Math.random() * 6.3, d = Math.random() * 34, px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d, r = 14 + Math.random() * 16, k = 70 + Math.random() * 70, g = x.createRadialGradient(px, py - 4, 1, px, py, r); g.addColorStop(0, 'rgba(' + k + ',' + (k - 6) + ',' + (k - 12) + ',.42)'); g.addColorStop(1, 'rgba(' + k + ',' + k + ',' + k + ',0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } });
const puffs = []; for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); puffs.push({ s, t: 0, max: 1, r: 1, vx: 0 }); }
let puffI = 0;
function puff(x, y, z, r) { const p = puffs[(puffI = (puffI + 1) % puffs.length)]; p.t = p.max = 1.1 + Math.random() * 0.5; p.r = r; p.vx = (Math.random() - 0.5) * 1.2; p.s.position.set(x, y, z); p.s.material.rotation = Math.random() * 6; p.s.visible = true; }
function updatePuffs(dt) { for (const p of puffs) { if (p.t <= 0) continue; p.t -= dt; const k = 1 - Math.max(0, p.t) / p.max; p.s.position.y += dt * 1.5; p.s.position.x += p.vx * dt; p.s.scale.setScalar(p.r * (0.6 + k * 1.5)); p.s.material.opacity = 0.85 * Math.min(1, k * 7) * (1 - k); if (p.t <= 0) p.s.visible = false; } }

const FL = []; for (let i = 0; i < 26; i++) { const d = document.createElement('div'); d.className = 'fl'; $('floats').appendChild(d); FL.push(d); }
let flI = 0;
function toScreen(x, y, z) { V3.set(x, y, z).project(camera); return V3.z > 1 ? null : { x: (V3.x * 0.5 + 0.5) * innerWidth, y: (-V3.y * 0.5 + 0.5) * innerHeight }; }
function floater(text, x, y, z, cls = 'w') {
  const p = toScreen(x, y, z); if (!p) return;
  const d = FL[(flI = (flI + 1) % FL.length)];
  d.className = 'fl ' + cls; d.textContent = text;
  d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; d.style.setProperty('--x', '-50%'); d.style.setProperty('--y', '-50%');
  void d.offsetWidth; d.className = 'fl a ' + cls;
}
const COINS = []; for (let i = 0; i < 8; i++) { const d = document.createElement('div'); d.className = 'coinfly'; d.textContent = '🪙'; d.style.opacity = 0; document.body.appendChild(d); COINS.push(d); }
let coinI = 0;
function coinFly(x, y, z) {
  const p = toScreen(x, y, z); if (!p) return;
  const t = $('sCoins').getBoundingClientRect();
  const d = COINS[(coinI = (coinI + 1) % COINS.length)];
  if (!d.animate) return;
  const a = d.animate([
    { transform: `translate(${p.x}px,${p.y}px) scale(1.2)`, opacity: 1 },
    { transform: `translate(${t.left + 10}px,${t.top + 2}px) scale(.7)`, opacity: 0.3 },
  ], { duration: 550, easing: 'cubic-bezier(.5,-0.3,.7,1)' });
  a.onfinish = () => sfx.coin();
}

// ---------------------------------------------------------------- Ворота
// Как в Z Route: ворота — стеклянная стена с прочностью. Разбил выстрелами — бонус сразу твой, вторые из пары уезжают.
// Красные («⚠ РАЗБЕЙ») — угроза: разбил — спасся, не успел до линии — потерял. Задачки: разбиваешь тот ответ, который считаешь верным.
// Математика с отрядом (+ − × ÷), здоровье, пушки, усиления и задачки. Данные усилений и вопросов — в gates.js.
// kind: 'add' (±N бойцов; fix — пример вместо числа), 'mul' (×/÷, val — индекс в MUL_TXT), 'hp' (±% здоровья), 'gun' (оружие), 'roul' (рулетка),
//       'buff' (усиление), 'light' (светофор: плюс и минус меняются местами), 'ans' (ответ на вопрос), 'shell' (напёрстки), 'code' (кодовый замок), 'slalom' (змейка)
const MUL_TXT = ['÷3', '÷2', '×1', '×2', '×3'], MUL_K = [1 / 3, 0.5, 1, 2, 3];
const GATE_LABEL = { add: 'БОЙЦЫ', mul: 'БОЙЦЫ', hp: 'ЗДОРОВЬЕ', gun: 'ОРУЖИЕ', roul: 'РУЛЕТКА', path: 'ТВОЙ ПУТЬ', need: 'ПРОВЕРКА ОТРЯДА', buff: 'УСИЛЕНИЕ', light: 'СВЕТОФОР', shell: 'НАПЁРСТКИ', code: 'КОД', slalom: 'ЗМЕЙКА', ans: 'ОТВЕТ' };
const LOGIC = ['ans', 'shell', 'code', 'slalom']; // есть правильный и неправильный выбор
// с какого расстояния ворота можно ломать. Дальше пули пролетают насквозь: иначе дальнобойная пушка разбила бы ворота раньше, чем успеешь выбрать
const GATE_FROM = { gun: -70, roul: -30, path: -26, light: -24, need: -14 }, GATE_FAR = -34, LOGIC_FAR = -18;
// прочность задачек — в секундах текущей стрельбы: там важна голова, а не прокачка
const LOGIC_SEC = { ans: 0.8, code: 0.55, shell: 0.6, slalom: 0.3, light: 1.1, add: 0.8 };
const gateThreat = (g) => !g.fix && !g.risk && (g.kind === 'mul' ? g.val < 2 : (g.kind === 'add' || g.kind === 'hp') && g.val < 0); // красные: разбей, или потеряешь
const gateChoice = (g) => g.fix || LOGIC.includes(g.kind) || g.kind === 'light' || g.kind === 'path' || g.kind === 'need'; // доехали неразбитыми — сработают сами
const gateArmor = (g) => (g.kind === 'light' && g.val < 0) || (g.kind === 'slalom' && !g.ok); // пули отскакивают
const gateOpen = (g) => (g.kind === 'shell' ? !!g.q.sh.end : g.z > g.from) && g.born > 0.5;
const gateFront = (g, d = 0.1) => Math.abs(heroX - g.x) <= g.w / 2 + d;
// прочность обычных ворот — в секундах стрельбы при «нужной силе» уровня: прокачался — ломаешь быстрее
function gateHp(g) {
  if (g.fix || g.kind === 'light' || LOGIC.includes(g.kind)) return 0; // посчитаем, когда ворота подъедут
  const n = Math.abs(g.val), k = g.kind, bad = gateThreat(g);
  const sec = k === 'add' ? 0.7 + (bad ? 0.22 : 0.16) * n : k === 'mul' ? (bad ? 2 : g.val === 4 ? 2.4 : 1.7) : k === 'gun' ? 2.2 : { hp: 0.9, roul: 1.2, buff: 1, path: 0.6, need: 0.7 }[k];
  return run.rec * EASE(run.L) * Math.min(sec, 2.6) * (g.risk ? 1.3 : 1) * (g.side ? 0.8 : 1);
}
function fireDps() { const st = runStats(), n = squad.length; return st.dmg * st.rate * run.multi + n * st.dmg * CFG.squadDmg * Math.min(1, Math.sqrt(8 / Math.max(8, n))) * Math.min(6, CFG.squadRate * Math.sqrt(st.rate / 3)); }
const canGun = () => run.tier < 4 && !run.wp;
// если надета пушка из магазина, оружие с ворот и бочек усиливает её: «ДРАКОН II», «ДРАКОН III»…
const myGun = () => (run && run.gun && !run.wp ? gunById(run.gun) : null);
const wName = (t) => { const w = myGun(); return w ? w.n.toUpperCase() + ' ' + ROM[t] : WEAPONS[t].name.toUpperCase(); };
const wFull = (t) => (myGun() ? myGun().i : '🔫') + ' ' + wName(t);
const gunPics = {};
function gunImg(id) { // картинка пушки для ворот; пока не готова — возвращает null
  if (!gunPics[id]) { const q = gunPics[id] = new Image(); q.onload = () => { for (const g of gates) if (g.on && g.kind === 'gun') g.dirty = true; }; q.src = pic(id); }
  return gunPics[id].complete && gunPics[id].naturalWidth ? gunPics[id] : null;
}
// ---- модель: тёмные металлические столбы, светящиеся полосы, кристаллы наверху и энергетическое поле между ними
const GATE_H = 3.3, bx3 = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const postMetalGeo = mergeGeometries([bx3(0.66, 0.24, 0.7, 0, 0.12, 0), bx3(0.5, 0.2, 0.54, 0, 0.32, 0), bx3(0.28, 2.8, 0.34, 0, 1.75, 0), bx3(0.42, 0.14, 0.46, 0, 1.1, 0), bx3(0.42, 0.14, 0.46, 0, 2.35, 0), bx3(0.5, 0.3, 0.54, 0, 3.24, 0)]);
const postGlowGeo = mergeGeometries([bx3(0.1, 0.62, 0.38, 0, 0.72, 0), bx3(0.1, 1.05, 0.38, 0, 1.73, 0), bx3(0.1, 0.62, 0.38, 0, 2.75, 0), bx3(0.68, 0.05, 0.72, 0, 0.25, 0), bx3(0.52, 0.05, 0.56, 0, 3.42, 0)]);
const crystalGeo = new THREE.OctahedronGeometry(0.21), beamMetalGeo = bx3(1, 0.26, 0.3, 0, 0, 0), beamGlowGeo = bx3(1, 0.07, 0.34, 0, -0.1, 0), plateGeo = new THREE.PlaneGeometry(1, 1);
const gateMetal = new THREE.MeshPhongMaterial({ color: 0x323c4c, shininess: 70, specular: 0x8fa6c0 });
const fieldTime = { value: 0 };
const FIELD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FIELD_FS = `varying vec2 vUv; uniform vec3 uA, uB; uniform float uT, uO, uW, uHit;
float hexa(vec2 p){ p.x *= 1.1547; p.y += mod(floor(p.x), 2.0) * 0.5; p = abs(fract(p) - 0.5); return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0); }
void main(){
  vec2 p = vec2(vUv.x * uW, vUv.y * 2.9);
  float e = min(min(p.x, uW - p.x), min(p.y, 2.9 - p.y));
  float edge = exp(-e * 5.0), h = 1.0 - smoothstep(0.0, 0.16, hexa(p * 2.3 + vec2(0.0, uT * 0.25)));
  float wave = pow(0.5 + 0.5 * sin(vUv.y * 5.0 - uT * 2.6), 6.0);
  vec3 c = mix(uB, uA, clamp(vUv.y * 0.55 + edge * 0.9 + h * 0.22 * (0.4 + wave) + wave * 0.12 + uHit, 0.0, 1.0));
  gl_FragColor = vec4(c + uHit * 0.4, (0.66 + edge * 0.34 + h * 0.08) * uO);
  #include <colorspace_fragment>
}`;
function makeGate() {
  const g = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const side = () => { const s = new THREE.Group(), cr = new THREE.Mesh(crystalGeo, glow); cr.position.y = 3.78; s.add(new THREE.Mesh(postMetalGeo, gateMetal), new THREE.Mesh(postGlowGeo, glow), cr); s.cr = cr; return s; };
  const pl = side(), pr = side(), top = new THREE.Mesh(beamMetalGeo, gateMetal), topG = new THREE.Mesh(beamGlowGeo, glow);
  top.position.y = GATE_H; topG.position.y = GATE_H - 0.06;
  const u = { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uT: fieldTime, uO: { value: 1 }, uW: { value: 4 }, uHit: { value: 0 } };
  const field = new THREE.Mesh(plateGeo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: FIELD_VS, fragmentShader: FIELD_FS, transparent: true, depthWrite: false, toneMapped: false }));
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 4;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, fog: false });
  const panel = new THREE.Mesh(plateGeo, mat); field.renderOrder = 2; panel.renderOrder = 3; panel.position.z = 0.04;
  g.add(pl, pr, top, topG, field, panel); g.visible = false; scene.add(g);
  return { g, pl, pr, top, topG, field, u, panel, postM: glow, cv, ctx: cv.getContext('2d'), tex, mat, on: false };
}
const gates = []; for (let i = 0; i < 28; i++) gates.push(makeGate());
const hpAmount = (g) => Math.round((g.val / 100) * (run ? run.maxHp : 100));
function gateTxt(g) {
  if (g.txt) return g.txt;
  if (g.kind === 'mul') return MUL_TXT[g.val];
  if (g.kind === 'hp') { const v = hpAmount(g); return (v > 0 ? '+' : '') + v; }
  if (g.kind === 'gun') return wName(g.tier);
  if (g.kind === 'need') return squad.length + ' / ' + g.need;
  return (g.val > 0 ? '+' : '') + g.val;
}
const gateGood = (g) => (g.kind === 'gun' || g.kind === 'path' || g.kind === 'buff' ? true : g.kind === 'need' ? squad.length >= g.need : g.kind === 'mul' ? g.val > 2 : g.val > 0); // в mul индекс 2 — это ×1
const gateZero = (g) => (g.kind === 'mul' ? g.val === 2 : g.val === 0);
// ---- иконки на воротах (рисуются кодом, одинаково на всех телефонах)
function iconSoldier(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.beginPath(); c.arc(0, -30, 11, 0, 7); c.fill();
  c.beginPath(); c.ellipse(0, -35, 15, 9, 0, Math.PI, 0); c.fill();
  c.beginPath(); c.moveTo(-15, -17); c.lineTo(15, -17); c.lineTo(12, 14); c.lineTo(-12, 14); c.closePath(); c.fill();
  c.fillRect(-12, 14, 9, 22); c.fillRect(3, 14, 9, 22);
  c.fillRect(6, -11, 30, 6); c.fillRect(13, -6, 5, 9);
  c.restore();
}
function iconHeart(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.beginPath(); c.moveTo(0, 22); c.bezierCurveTo(-36, -2, -22, -32, 0, -12); c.bezierCurveTo(22, -32, 36, -2, 0, 22); c.fill();
  c.restore();
}
function iconGun(c, x, y, s, tier) {
  c.save(); c.translate(x, y); c.scale(s, s);
  const L = 44 + tier * 10;
  c.fillRect(-L / 2, -6, L, 12); c.fillRect(L / 2, -3, 16, 6); c.fillRect(-L / 2 - 16, -5, 18, 15);
  c.fillRect(-6, 6, 9, 16); if (tier >= 1) c.fillRect(8, 6, 9, 15);
  if (tier >= 3) { c.beginPath(); c.arc(-2, 12, 11, 0, 7); c.fill(); }
  if (tier === 4) { c.fillRect(L / 2, -9, 18, 4); c.fillRect(L / 2, 5, 18, 4); }
  c.restore();
}
function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
// крупная надпись с обводкой, сама уменьшается под ширину ворот
function gateText(c, txt, x, y, max, size, col) {
  do { c.font = size + 'px "Russo One", "Arial Black", sans-serif'; size -= 4; } while (size > 16 && c.measureText(txt).width > max);
  c.lineJoin = 'round'; c.lineWidth = Math.max(5, size * 0.2); c.strokeStyle = 'rgba(8,14,34,.88)'; c.strokeText(txt, x, y + size * 0.05);
  if (col) c.fillStyle = col; else { const gr = c.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.5); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#cfe0ff'); c.fillStyle = gr; }
  c.fillText(txt, x, y);
}
function gatePill(c, x, y, w, txt, k, col) { // плашка с надписью; k — заполнение полоски
  c.fillStyle = 'rgba(8,14,34,.74)'; rrect(c, x - w / 2, y - 17, w, 34, 17); c.fill();
  if (k !== undefined) { c.fillStyle = col; rrect(c, x - w / 2 + 3, y - 14, Math.max(28, (w - 6) * clamp(k, 0, 1)), 28, 14); c.fill(); }
  let s = 21; do { c.font = s + 'px "Russo One", Arial, sans-serif'; s--; } while (s > 11 && c.measureText(txt).width > w - 18);
  c.lineWidth = 4; c.strokeStyle = 'rgba(8,14,34,.7)'; if (k !== undefined) c.strokeText(txt, x, y + 1); c.fillStyle = '#fff'; c.fillText(txt, x, y + 1);
}
function gateBar(c, x, y, w, k, txt, col) { // прочность: полоска с числом
  c.fillStyle = 'rgba(8,14,34,.88)'; rrect(c, x - w / 2, y - 30, w, 60, 16); c.fill();
  if (k > 0) { c.fillStyle = col; rrect(c, x - w / 2 + 5, y - 25, Math.max(28, (w - 10) * clamp(k, 0, 1)), 50, 12); c.fill(); c.fillStyle = 'rgba(255,255,255,.28)'; rrect(c, x - w / 2 + 9, y - 21, Math.max(20, (w - 18) * clamp(k, 0, 1)), 14, 7); c.fill(); }
  c.font = '52px "Russo One", Arial, sans-serif'; c.lineJoin = 'round'; c.lineWidth = 9; c.strokeStyle = 'rgba(8,14,34,.9)'; c.strokeText(txt, x, y + 3); c.fillStyle = '#fff'; c.fillText(txt, x, y + 3);
}
// трещины: лучи от четырёх попаданий и дуги между ними. Чем меньше прочности, тем больше видно
function makeCracks(W) {
  const out = [];
  for (let s = 0; s < 4; s++) {
    const cx = W * (0.16 + 0.68 * ((s * 0.62 + Math.random() * 0.3) % 1)), cy = 60 + Math.random() * 150, n = 7 + Math.floor(Math.random() * 3), rays = [];
    for (let i = 0; i < n; i++) { let a = (i / n) * 6.283 + (Math.random() - 0.5) * 0.5, x = cx, y = cy; const p = [[x, y]]; for (let k = 3 + Math.floor(Math.random() * 3); k > 0; k--) { const d = 18 + Math.random() * 28; a += (Math.random() - 0.5) * 0.7; x += Math.cos(a) * d; y += Math.sin(a) * d; p.push([x, y]); } rays.push(p); }
    for (let i = 0; i < n; i++) for (const q of [1, 2]) if (Math.random() < 0.75) rays.push([rays[i][q], rays[(i + 1) % n][q]]);
    out.push(rays);
  }
  return out;
}
function drawCracks(c, g) {
  const d = g.hpMax > 0 ? 1 - g.hp / g.hpMax : 0, n = d > 0 ? Math.min(4, 1 + Math.floor(d * 4.2)) : 0; if (!n) return;
  c.lineJoin = c.lineCap = 'round';
  for (const [w, col, o] of [[4, 'rgba(8,20,50,.4)', 2], [3.6, 'rgba(255,255,255,.95)', 0]]) { c.lineWidth = w; c.strokeStyle = col; c.beginPath(); for (let s = 0; s < n; s++) for (const p of g.crk[s]) p.forEach((q, i) => (i ? c.lineTo(q[0] + o, q[1] + o) : c.moveTo(q[0] + o, q[1] + o))); c.stroke(); }
}
const TONE = { good: ['#8fdcff', '#0a58e8'], bad: ['#ffa294', '#c8101e'], zero: ['#d3dae4', '#566274'], lock: ['#b4c0d0', '#2c3440'], risk: ['#ffcb7a', '#c83c00'], roul: ['#e6b4ff', '#6c20dc'], gold: ['#fff0a0', '#d68c00'], quiz: ['#b8c4ff', '#3c34d4'], green: ['#b4ffc4', '#08983c'] };
function drawGate(g) {
  g.dirty = false; g.drawT = 0.08;
  const W = Math.round(g.w * 100), H = 290;
  if (g.cv.width !== W || g.cv.height !== H) { g.cv.width = W; g.cv.height = H; g.tex.dispose(); g.tex = new THREE.CanvasTexture(g.cv); g.tex.colorSpace = THREE.SRGBColorSpace; g.mat.map = g.tex; }
  const c = g.ctx, X = W / 2, max = W - 44, pw = Math.min(W - 40, 330), k = g.kind, threat = gateThreat(g);
  const st = g.seen !== undefined && g.seen !== null ? (g.seen ? 'green' : 'bad') : g.risk ? 'risk' : LOGIC.includes(k) ? 'quiz' : k === 'roul' || k === 'path' ? 'roul' : k === 'gun' ? 'gold' : g.fix ? 'quiz' : gateGood(g) ? 'good' : gateZero(g) ? 'zero' : 'bad';
  let [a, b] = TONE[st];
  if (k === 'buff') { a = BUFFS[g.id].a; b = BUFFS[g.id].b; }
  if (k === 'code' && !g.seen && g.seen !== false) { a = SHAPES[g.ci].a; b = SHAPES[g.ci].b; }
  if (k === 'slalom') [a, b] = g.ok ? TONE.green : TONE.bad;
  if (k === 'shell' && g.open) [a, b] = g.ok ? TONE.gold : TONE.zero;
  g.u.uA.value.set(a); g.u.uB.value.set(b); g.postM.color.set(a);
  c.clearRect(0, 0, W, H); c.textAlign = 'center'; c.textBaseline = 'middle';
  drawCracks(c, g);
  const lab = g.risk ? '☠ РИСК' : threat ? '⚠ РАЗБЕЙ' : k === 'gun' && myGun() ? 'ТВОЯ ПУШКА' : GATE_LABEL[k];
  if (!LOGIC.includes(k)) { c.font = '20px "Russo One", Arial'; gatePill(c, X, 32, Math.min(W - 30, c.measureText(lab).width + 44), lab); }
  if (k === 'path') { const p = PATHS[g.path]; c.font = '78px sans-serif'; c.fillText(p.icon, X, 94); gateText(c, p.name, X, 158, max, 46); gatePill(c, X, 204, pw, p.sub); }
  else if (k === 'buff') { const q = BUFFS[g.id]; c.font = '82px sans-serif'; c.fillText(q.icon, X, 96); gateText(c, q.name, X, 160, max, 46); gatePill(c, X, 204, pw, q.t && g.id !== 'heal' ? q.sub + ' · ' + q.t + ' сек' : q.sub); }
  else if (k === 'ans') gateText(c, g.txt, X, 126, max, 120, g.col);
  else if (k === 'code') gateText(c, SHAPES[g.ci].s, X, 122, max, 180, '#fff');
  else if (k === 'slalom') gateText(c, g.ok ? '+1' : '−1', X, 122, max, 116);
  else if (k === 'shell') { if (g.open) { c.font = '150px sans-serif'; c.fillText(g.ok ? '🎁' : '💀', X, H / 2); } else gateText(c, '?', X, 124, max, 180); }
  else if (k === 'gun' && myGun()) { const im = gunImg(run.gun), h = 112, w = h * (360 / 220); if (im) c.drawImage(im, X - w / 2, 46, w, h); else { c.font = '84px sans-serif'; c.fillText(myGun().i, X, 100); } gateText(c, gateTxt(g), X, 186, max, 42); }
  else if (k === 'gun') { c.fillStyle = 'rgba(8,14,34,.8)'; iconGun(c, X + 4, 110, 2.5, g.tier); c.fillStyle = '#fff'; iconGun(c, X, 105, 2.5, g.tier); gateText(c, gateTxt(g), X, 186, max, 42); }
  else {
    const big = gateTxt(g), hp = k === 'hp'; let s = 116; c.font = s + 'px "Russo One", "Arial Black", sans-serif';
    const iw = hp ? 84 : 102; while (s > 40 && c.measureText(big).width + iw > max) { s -= 4; c.font = s + 'px "Russo One", "Arial Black", sans-serif'; }
    const tw = c.measureText(big).width, x0 = X - (iw + tw) / 2, y = 124;
    c.fillStyle = 'rgba(8,14,34,.8)'; (hp ? iconHeart : iconSoldier)(c, x0 + 36, y + 7, 1.62); c.fillStyle = hp ? '#ff5d73' : '#fff'; (hp ? iconHeart : iconSoldier)(c, x0 + 33, y + 3, 1.55);
    gateText(c, big, x0 + iw + tw / 2, y, 1e4, s);
  }
  if (g.risk && k !== 'gun') gatePill(c, X, 204, pw, 'И ПРИБЕЖИТ ОРДА');
  else if (k === 'light') gatePill(c, X, 204, pw, 'СМЕНА', g.left, g.val > 0 ? '#38b8ff' : '#ff6a5a');
  else if (k === 'need') gatePill(c, X, 204, Math.min(W - 40, 480), gateGood(g) ? 'ХВАТАЕТ — БУДЕТ НАГРАДА!' : 'НЕ ХВАТАЕТ — ПРИДЁТ ОРДА');
  if (gateArmor(g)) gatePill(c, X, 254, pw, k === 'slalom' ? 'МИМО' : 'НЕ ПРОБИТЬ');
  else if (g.hpMax > 0 && g.seen === null) gateBar(c, X, 255, k === 'need' ? Math.min(W - 40, 480) : pw, g.hp / g.hpMax, fmt(Math.max(1, Math.ceil(g.hp))), threat ? '#ff4a3a' : g.risk ? '#ff8a2a' : k === 'gun' ? '#f0a818' : st === 'quiz' || st === 'roul' ? '#8a5cff' : k === 'buff' ? b : '#1f8cff');
  g.tex.needsUpdate = true;
}
function spawnGate(o) {
  const g = gates.find((q) => !q.on); if (!g) return null;
  Object.assign(g, { on: true, used: false, side: false, risk: false, kind: 'add', val: 0, tier: 1, lock: 0, act: false, brk: false, moving: false, mph: Math.random() * 6, vals: null, rt: 0, ri: 0, pop: 0, dirty: true, w: R - 0.15, txt: '', fix: false, id: '', ok: null, q: null, seen: null, open: false, col: '', ci: 0, off: 0, per: 1, left: 1, last: false, row: 0, out: 0.35, born: 0, won: false, drawT: 0, dz: 0 }, o);
  if (g.kind === 'roul') { g.ri = 0; g.val = g.vals[0]; }
  g.hp = g.hpMax = g.lock ? g.lock * EASE(run.L) : gateHp(g); g.from = g.fix || LOGIC.includes(g.kind) ? LOGIC_FAR : GATE_FROM[g.kind] || GATE_FAR; // прочность и откуда можно ломать
  const w = g.w; g.crk = makeCracks(w * 100); g.field.visible = g.panel.visible = true;
  g.pl.position.x = -w / 2; g.pr.position.x = w / 2;
  g.top.scale.x = g.topG.scale.x = w; g.u.uW.value = w; g.u.uO.value = 1; g.u.uHit.value = 0;
  g.field.scale.set(w - 0.2, 2.9, 1); g.panel.scale.set(w - 0.2, 2.9, 1); g.field.position.y = g.panel.position.y = 1.72;
  g.mat.opacity = 1; g.g.scale.set(1, 1, 1); g.g.position.set(g.x, -4, g.z); g.g.visible = true;
  drawGate(g);
  return g;
}
// ---- усиления
const HOLD = () => run.goal.t === 'hold';
function pickBuff(not) {
  const a = Object.keys(BUFFS).filter((id) => id !== not && !(id === 'pierce' && run.wp && WP[run.wp].pierce) && !(id === 'triple' && run.wp === 'shot') && !(id === 'heal' && run.hp >= run.maxHp));
  return a[Math.floor(run.r() * a.length)];
}
function giveBuff(id) {
  const b = BUFFS[id];
  if (id === 'shield') run.shieldN = 8;
  else if (id === 'freeze') run.freeze = b.t;
  else if (id === 'coins') run.richT = b.t;
  else if (id === 'air') for (let i = 0; i < 8; i++) run.bombs.push({ t: 0.3 + i * 0.15, x: (Math.random() * 2 - 1) * (R - 0.8), z: -8 - i * 5 - Math.random() * 3 });
  else run.buffs[id] = b.t;
  sfx.lvl(); burst(heroX, 1.4, 0, parseInt(b.a.slice(1), 16), 26, 8); return b.icon + ' ' + b.name;
}
// приз за правильный ответ и расплата за ошибку
function rollPrize(big) {
  const q = run.r();
  if (big && canGun() && q < 0.35) return { t: 'gun' };
  if (run.feats.includes('solo') || q > 0.62 || squad.length > CFG.maxSquad - 3) return { t: 'buff', id: pickBuff() };
  return { t: 'men', n: (big ? 5 : 3) + Math.floor(run.r() * (1 + run.L / 12)) };
}
const prizeTxt = (p) => (p.t === 'gun' ? (myGun() ? wFull(Math.min(4, run.tier + 1)) : '🔫 новая пушка') : p.t === 'men' ? '+' + p.n + ' 👥' : BUFFS[p.id].icon + ' ' + BUFFS[p.id].name);
// отряд уже полный — вместо бойцов добавляем урон
function fullSquad() { run.pow += 2; return 'ОТРЯД ПОЛНЫЙ: +2 💥'; }
function givePrize(p) {
  if (p.t === 'gun' && canGun()) { run.tier++; setGuns(run.tier); setRangeLine(); sfx.crate(); return wFull(run.tier); }
  if (p.t === 'men') { const n = addSoldiers(p.n, heroX, 0); sfx.recruit(); track('ally', n); return n ? '+' + n + ' 👥' : fullSquad(); }
  return giveBuff(p.t === 'buff' ? p.id : 'dmg');
}
function logicEnd(ok, prize) { // задачка решена или нет
  if (ok) {
    toast('✅ ' + givePrize(prize), 'gold'); haptic('ok');
    if (boss && boss.on) { boss.hp -= boss.max * 0.09; boss.fl = 0.3; floater('⚡ −9%', boss.g.position.x, 5.5, boss.z, 'big'); burst(boss.g.position.x, 2.5, boss.z, 0xffe14d, 30, 9); sfx.boom(); if (boss.hp <= 0) bossDie(); }
    if (run.goal.t === 'quiz') goalAdd();
  } else {
    const n = 2 + Math.floor(run.L / 14); let t;
    if (squad.length) { setSquad(squad.length - n); t = '−' + n + ' 👥'; } else { t = '−12% ❤'; hurt(run.maxHp * 0.12); }
    if (run.L >= 15) { run.buffs.slow = SLOW.t; t += ' 🐌'; }
    toast('❌ ' + t, 'bad'); haptic('err');
    if (run.goal.t === 'quiz') goalMiss('Ошибок оказалось слишком много. Вопрос виден внизу заранее: сначала посчитай, потом двигайся.');
  }
}
// ---- наборы ворот
const lanesOf = (n) => (n === 3 ? [-2.8, 0, 2.8].map((x) => ({ x, w: 2.7 })) : [-R / 2, R / 2].map((x) => ({ x, w: R - 0.15 })));
const slowRow = (d) => { for (let i = run.evi; i < run.ev.length; i++) run.ev[i].t += d; run.bossT += d; run.lastG += d; }; // длинный набор: остальной уровень подождёт
// место для новых ворот: не ближе 22 м (3,4 с) к предыдущим и не внутри бочки
function zFree(z, side = false) {
  for (const g of gates) if (g.on && !g.used && g.side === side) z = Math.min(z, g.z - 22);
  for (let k = 0; k < 6; k++) { const b = barrels.find((c) => c.on && c.x > R === side && Math.abs(c.z - z) < 2.5); if (!b) break; z = b.z - 3; }
  return z;
}
const SPEC = {
  buff() { // усиление или усиление; иногда — усиление или бойцы
    const r = run.r, ln = lanesOf(2), a = pickBuff(), men = !run.feats.includes('solo') && r() < 0.35, q = { text: 'ВЫБЕРИ УСИЛЕНИЕ' }, z = zFree(-52);
    shuffle(r, [{ kind: 'buff', id: a }, men ? { kind: 'add', val: 1 + Math.floor(r() * (2 + run.L / 8)) } : { kind: 'buff', id: pickBuff(a) }]).forEach((o, i) => spawnGate({ ...ln[i], z, q, ...o }));
  },
  expr() {
    const e = makeExpr(run.r, run.L), ln = lanesOf(2), q = { text: e.neg ? 'ГДЕ ПОТЕРЯЕШЬ МЕНЬШЕ?' : 'ГДЕ БОЙЦОВ БОЛЬШЕ?', sub: 'посчитай и разбей эти ворота' }, z = zFree(-52);
    e.opts.forEach((o, i) => spawnGate({ ...ln[i], z, kind: 'add', fix: true, q, ...o }));
  },
  light() { // плюс и минус меняются местами
    const n = 3 + Math.floor(run.r() * (2 + run.L / 10)), per = Math.max(0.75, 1.35 - run.L * 0.014), q = { text: '🚦 БЕЙ ПО СИНИМ', sub: 'плюс и минус меняются местами' }, z = zFree(-50);
    lanesOf(2).forEach((l, i) => spawnGate({ ...l, z, kind: 'light', vals: [n, -n], val: i ? -n : n, off: i, per, q }));
  },
  quiz() {
    const a = makeQuiz(run.r, run.L), ln = lanesOf(a.opts.length), prize = rollPrize(), q = { text: a.text, sub: a.sub || 'приз: ' + prizeTxt(prize), prize }, z = zFree(-52);
    a.opts.forEach((o, i) => spawnGate({ ...ln[i], z, kind: 'ans', q, ...o }));
  },
  shell() { // подарок показывают, закрывают и перемешивают
    const prize = rollPrize(true), win = Math.floor(run.r() * 3), sh = { g: [], n: 3 + Math.min(4, Math.floor(run.L / 9)), d: Math.max(0.36, 0.56 - run.L * 0.005), k: 1, a: null, b: null }, q = { text: 'СЛЕДИ ЗА 🎁', sub: 'приз: ' + prizeTxt(prize), prize, sh }, z = zFree(-54);
    lanesOf(3).forEach((l, i) => { const g = spawnGate({ ...l, z, kind: 'shell', ok: i === win, open: true, q }); if (g) sh.g.push(g); });
  },
  slalom() { // четыре ряда подряд, в каждом один зелёный проход
    const r = run.r, prize = rollPrize(true), q = { text: '🐍 РАЗБИВАЙ ЗЕЛЁНЫЕ', sub: 'все 4 подряд: ' + prizeTxt(prize), prize, good: 0 }, z = zFree(-50); let was = 1;
    for (let k = 0; k < 4; k++) { let w = Math.floor(r() * 3); if (w === was) w = (w + 1) % 3; was = w; lanesOf(3).forEach((l, i) => spawnGate({ ...l, z: z - k * Math.max(8.5, 11 - run.L * 0.06), kind: 'slalom', ok: i === w, row: k, last: k === 3, q })); }
    slowRow(4);
  },
  code() { // запомни три фигуры и разбей их по порядку
    const r = run.r, prize = rollPrize(true), seq = [0, 1, 2].map(() => Math.floor(r() * 4)), q = { text: '', sub: 'весь код: ' + prizeTxt(prize), prize, seq, good: 0, step: 0 }, z = zFree(-54);
    q.fn = () => (run.t - (q.t0 === undefined ? (q.t0 = run.t) : q.t0) < 3.2 ? 'ЗАПОМНИ: ' + seq.map((i) => `<i style="color:${SHAPES[i].c}">${SHAPES[i].s}</i>`).join(' ') : 'КОД: ' + seq.map((i, j) => (j < q.step ? '✔' : j === q.step ? '<i style="color:#ffd34a">?</i>' : '?')).join(' '));
    for (let k = 0; k < 3; k++) { const o = shuffle(r, [seq[k], ...shuffle(r, [0, 1, 2, 3].filter((i) => i !== seq[k])).slice(0, 2)]); lanesOf(3).forEach((l, i) => spawnGate({ ...l, z: z - k * 15, kind: 'code', ci: o[i], ok: o[i] === seq[k], row: k, last: k === 2, q })); }
    slowRow(4.5);
  },
};
const LOGIC_FROM = [['expr', 5], ['light', 6], ['quiz', 8], ['shell', 11], ['slalom', 13], ['code', 16]]; // с какого уровня задачка может выпасть сама
// Пары ворот подбираются под текущий отряд: правильный выбор каждый раз разный, надо считать.
const ROLL = { plus: 0.1, pm: 0.3, worse: 0.4, hp: 0.5, gun: 0.6, wall: 0.7, big: 0.8, move: 0.88, roul: 0.96 };
function spawnGatesPattern(want) {
  const r = run.r, L = run.L, z = zFree(SPZ() + 6), half = R - 0.15, sq = squad.length, solo = run.feats.includes('solo');
  const sd = r() < 0.5 ? [-1, 1] : [1, -1];
  const S2 = (side, o) => spawnGate(Object.assign({ x: side * (R / 2), w: half, z }, o));
  const around = (k) => Math.max(2, Math.round(sq * k * (0.75 + r() * 0.6))); // число «рядом» с текущим отрядом
  const small = () => 1 + Math.floor(r() * (2 + L / 6)), gain = () => small() + (L < 5 ? 2 : 0); // на первых уровнях синие ворота щедрее: отряд ещё маленький
  run.gateN++;
  if (!want && L >= 4) { // усиления и задачки встречаются на любом уровне
    const q = r();
    if (q < 0.3) want = 'buff';
    else if (q < 0.6) { const a = LOGIC_FROM.filter((e) => L >= e[1] && !(HOLD() && (e[0] === 'code' || e[0] === 'slalom')) && !(solo && e[0] !== 'quiz' && e[0] !== 'shell')); if (a.length) want = a[Math.floor(r() * a.length)][0]; }
  }
  if (SPEC[want]) { SPEC[want](); return; }
  if (run.feats.includes('solo')) { // отряда нет: лечение, пушка или здоровье с риском
    if (canGun() && r() < 0.5) { const lk = run.rec * 2.5 * (run.tier + 1); S2(sd[0], { kind: 'gun', tier: run.tier + 1, lock: lk }); S2(sd[1], { kind: 'hp', val: 15 }); }
    else { S2(sd[0], { kind: 'hp', val: 20 }); S2(sd[1], { kind: 'hp', val: 45, risk: true }); }
    return;
  }
  if (L === 1 && run.gateN === 1) { S2(sd[0], { kind: 'add', val: 3 }); S2(sd[1], { kind: 'add', val: -2 }); return; } // самые первые ворота в игре — понятный выбор
  // риск: спокойный маленький плюс или большой куш, за которым сразу прибегает толпа
  if (want === 'risk' || (!want && L >= 2 && run.gateN > 2 && r() < 0.18)) {
    const big = r() < 0.35 && canGun() ? { kind: 'gun', tier: run.tier + 1 } : { kind: 'add', val: 4 + Math.floor(r() * (3 + L / 8)) };
    S2(sd[0], { kind: 'add', val: 1 + Math.floor(r() * 2) }); S2(sd[1], Object.assign(big, { risk: true })); return;
  }
  const roll = ROLL[want] || r() * (L < 2 ? 0.5 : 1);
  if (roll < 0.2) { // «+N» или «×2»: при маленьком отряде выгоднее плюс, при большом — умножение
    S2(sd[0], { kind: 'add', val: around(1) }); S2(sd[1], { kind: 'mul', val: 3 });
  } else if (roll < 0.34) { // плюс или минус — разминка
    S2(sd[0], { kind: 'add', val: gain() }); S2(sd[1], { kind: 'add', val: -small() });
  } else if (roll < 0.46) { // «÷2» или «−N»: что из двух зол меньше
    S2(sd[0], { kind: 'mul', val: 1 }); S2(sd[1], { kind: 'add', val: -around(0.5) });
  } else if (roll < 0.56) { // здоровье или бойцы
    S2(sd[0], { kind: 'hp', val: 25 + Math.floor(r() * 4) * 5 }); S2(sd[1], { kind: 'add', val: gain() });
  } else if (roll < 0.67) { // крепкие ворота с пушкой или бойцы попроще
    if (canGun()) {
      const lk = run.rec * 3 * (run.tier + 1);
      S2(sd[0], { kind: 'gun', tier: run.tier + 1, lock: lk }); S2(sd[1], { kind: 'add', val: gain() });
    } else { S2(sd[0], { kind: 'mul', val: 3 }); S2(sd[1], { kind: 'hp', val: -20 }); }
  } else if (roll < 0.75) { // на всю ширину: не обойти, только разбить
    spawnGate({ x: 0, w: R * 2 - 0.1, z, kind: 'add', val: -(2 + Math.floor(r() * (2 + L / 6))) });
  } else if (roll < 0.84) { // «×3» или большое «+N»
    S2(sd[0], { kind: 'mul', val: r() < 0.3 ? 4 : 3 }); S2(sd[1], { kind: 'add', val: around(1.4) });
  } else if (roll < 0.92) { // ездящие ворота ×2
    spawnGate({ x: 0, w: 2.6, z, kind: 'mul', val: 3, moving: true });
  } else { // рулетка бойцов (разбил — всегда плюс, вопрос какой) или потеря здоровья
    S2(sd[0], { kind: 'roul', vals: [1, 5, 2, 8, 3, 10, 4] }); S2(sd[1], want ? { kind: 'add', val: 1 } : { kind: 'hp', val: -15 });
  }
}
// напёрстки: закрыли, потом меняем местами по двое
function moveShell(q, z, dt) {
  const sh = q.sh; if (sh.g.length < 3 || z < -35) return; // подарок открыт почти три секунды
  if (sh.g[0].open) { for (const g of sh.g) { g.open = false; g.pop = 0.15; drawGate(g); } sfx.unlock(); sh.k = 1; sh.wait = 0.35; }
  if (sh.wait > 0) { sh.wait -= dt; return; }
  if (sh.k >= 1) { if (sh.n <= 0) { if (!sh.end) { sh.end = true; q.text = 'ГДЕ 🎁?'; sfx.up(); } return; } sh.n--; sh.k = 0; const i = Math.floor(Math.random() * 3); sh.a = sh.g[i]; sh.b = sh.g[(i + 1 + Math.floor(Math.random() * 2)) % 3]; sh.ax = sh.a.x; sh.bx = sh.b.x; }
  sh.k = Math.min(1, sh.k + dt / sh.d); const e = sh.k * sh.k * (3 - 2 * sh.k), h = Math.sin(sh.k * Math.PI) * 1.5;
  sh.a.x = lerp(sh.ax, sh.bx, e); sh.b.x = lerp(sh.bx, sh.ax, e); sh.a.dz = h; sh.b.dz = -h;
}
// пуля попала в ворота: трещина и минус прочность. Выбор делает герой: шальные пули отряда соседние ворота не ломают
function gateHit(g, dmg, bx, bz) {
  if (gateArmor(g)) { if (thr('garm', 160)) { sfx.tick(); burst(bx, 1.5, bz, 0xffd0c0, 3, 5); } return; }
  if (!gateThreat(g) && !gateFront(g, 0.6)) return;
  g.pop = Math.max(g.pop, 0.05); g.dirty = true; g.hp -= dmg; sfx.crack();
  if (thr('gchip', 60)) burst(bx, 1.2 + Math.random(), bz, g.u.uA.value.getHex(), 2, 5, 14, 0.5);
  if (g.hp <= 0) breakGate(g);
}
function breakGate(g) {
  g.hp = 0; g.used = g.brk = true; g.out = 0.5; g.field.visible = g.panel.visible = false; // стекло разлетелось, рамка уходит под землю
  shatter(g); sfx.glass(); shake = Math.max(shake, 0.16);
  if (run.state !== 'fight') return;
  if (gateThreat(g)) { track('flip', 1); haptic('light'); sfx.up(); floater('РАЗБИТО!', g.x, 2.6, g.z, 'big'); return; }
  if (g.kind === 'gun') track('unlock', 1);
  applyGate(g);
}
// ворота, которые герой сейчас ломает: отряд помогает бить по ним же
const AIM = { x: 0, z: 0 };
function focusGate() {
  let b = null; if (heroX > R + 0.2) return b;
  for (const g of gates) if (g.on && !g.used && g.act && !g.side && !gateArmor(g) && gateFront(g, 0) && (!b || g.z > b.z)) b = g;
  return b;
}
function aimGate(t, g, x, z0, range) { // зомби ближе ворот — сначала он; иначе бьём в ворота, даже если зомби виден за стеклом
  if (!g || z0 - g.z > range || (t && t.z > g.z)) return t;
  const w = Math.max(0, g.w / 2 - 0.35); AIM.x = clamp(x, g.x - w, g.x + w); AIM.z = g.z; return AIM;
}
function setSquad(n, g) { // g — разбитые ворота: новые бойцы выбегают прямо из них
  n = clamp(Math.round(n), 0, CFG.maxSquad);
  const d = n - squad.length, far = g && g.brk && !g.side;
  if (d > 0) { addSoldiers(d, far ? g.x : heroX, far ? g.z : 0); sfx.recruit(); track('ally', d); }
  else for (let i = 0; i < -d; i++) killSoldier(true);
}
function applyGate(g) {
  for (const q of gates) if (q.on && q !== g && !q.side && !g.side && Math.abs(q.z - g.z) < 0.6) { q.used = true; if (LOGIC.includes(q.kind) && q.ok) { q.seen = true; drawGate(q); } } // одни сработали — вторые из пары уже не считаются
  g.won = true; g.u.uHit.value = 0.8;
  if (LOGIC.includes(g.kind)) {
    const q = g.q; g.seen = g.ok; g.open = false; drawGate(g); sfx.gate(g.ok); haptic(g.ok ? 'light' : 'heavy');
    for (let i = 0; i < 5; i++) burst(g.x + (i - 2) * (g.w / 5), 1 + Math.random() * 2, g.z, g.ok ? 0x7dffa0 : 0xff7c7c, 6, 8, 12, 0.8);
    if (g.kind === 'slalom') { if (g.ok) { q.good++; floater(addSoldiers(1, heroX, 0) ? '+1' : '✔', heroX, 2.8, 0, 'g'); } else { setSquad(squad.length - 1); floater('−1', heroX, 2.8, 0, 'r'); } if (g.last) { if (q.good === 4) logicEnd(true, q.prize); else { toast('🐍 ' + q.good + ' из 4', ''); if (run.goal.t === 'quiz') goalMiss('Змейка не пройдена до конца. Смотри на ряд вперёд.'); } } }
    else if (g.kind === 'code') { q.step = g.row + 1; if (g.ok) q.good++; else floater('✖', heroX, 2.8, 0, 'r'); if (g.last) logicEnd(q.good === 3, q.prize); }
    else logicEnd(g.ok, q.prize);
    return;
  }
  if (g.kind === 'buff') { toast(giveBuff(g.id), 'gold'); sfx.gate(true); haptic('medium'); return; }
  if (g.kind === 'path') {
    const p = PATHS[g.path]; sfx.gate(true); haptic('medium'); toast(p.icon + ' ' + p.name, 'gold');
    for (let i = 0; i < 6; i++) burst(g.x + (i - 2.5) * (g.w / 6), 1 + Math.random() * 2, g.z, 0xd2a8ff, 6, 8, 12, 0.8);
    if (p.heal) { run.hp = Math.min(run.maxHp, run.hp + run.maxHp * p.heal); burst(heroX, 1.5, 0, 0xff5d73, 16, 5); }
    if (p.rich) run.richT = 16;
    const { ev, t } = compile(p.s, run.t + 0.4), d = t - run.t; // события пути встают в очередь, остальной уровень сдвигается
    for (let i = run.evi; i < run.ev.length; i++) run.ev[i].t += d;
    run.bossT += d; run.ev.splice(run.evi, 0, ...ev); return;
  }
  if (g.kind === 'need') {
    if (squad.length >= g.need) { sfx.crate(); haptic('ok'); run.bonus += run.killCoin * 15; for (let i = 0; i < 6; i++) burst((i - 2.5) * 1.3, 1.5, g.z, 0xffd34a, 8, 8); if (canGun()) { run.tier++; setGuns(run.tier); setRangeLine(); toast('✅ ' + wName(run.tier) + '!', 'gold'); } else { run.pow += 5; toast('✅ +5 💥 УРОН', 'gold'); } }
    else { toast('❌ НЕ ХВАТИЛО ' + (g.need - squad.length), 'bad'); riskWave(); }
    return;
  }
  const before = squad.length, good = gateGood(g);
  if (g.brk && g.kind !== 'gun') floater(g.fix ? (g.val > 0 ? '+' : '−') + Math.abs(g.val) : gateTxt(g), g.x, 2.5, g.z, good ? 'big' : 'r');
  let txt = ''; const full = (n) => (n > CFG.maxSquad ? ' МАКС' : '');
  if (g.kind === 'add' || g.kind === 'roul' || g.kind === 'light') { setSquad(before + g.val, g); txt = (g.fix ? g.txt + ' = ' + String(g.val).replace('-', '−') + ' · 👥 ' : before + ' ' + (g.val >= 0 ? '+ ' : '− ') + Math.abs(g.val) + ' = 👥 ') + squad.length + full(before + g.val); }
  else if (g.kind === 'mul') { const k = MUL_K[g.val]; setSquad(k >= 1 ? Math.ceil(before * k) : Math.floor(before * k), g); txt = before + ' ' + MUL_TXT[g.val] + ' = 👥 ' + squad.length + full(before * k); }
  else if (g.kind === 'hp') {
    const v = hpAmount(g); run.hp = clamp(run.hp + v, 1, run.maxHp); txt = (v > 0 ? '+' : '') + v + ' ❤';
    if (v < 0) { $('dmg').style.opacity = 1; setTimeout(() => ($('dmg').style.opacity = 0), 150); playAll('hit', 0.05, true); }
    else burst(heroX, 1.5, 0, 0xff5d73, 16, 5);
  } else if (g.kind === 'gun') {
    if (!run.wp) { run.tier = Math.max(run.tier, g.tier); setGuns(run.tier); setRangeLine(); }
    txt = wFull(run.tier); track('crate', 1);
  }
  if (g.risk) riskWave();
  toast(txt, good ? 'good' : 'bad');
  const col = good ? 0x7cc4ff : 0xff7c7c;
  for (let i = 0; i < 6; i++) burst(g.x + (i - 2.5) * (g.w / 6), 1 + Math.random() * 2, g.z, col, 6, 8, 12, 0.8);
  sfx.gate(good); haptic(good ? 'light' : 'heavy');
}

// толпа после рискованных ворот: бегут быстро, но за каждого — двойные монеты
function riskWave() {
  const L = run.L, n = 12 + Math.min(16, Math.floor(L * 0.7)), hp0 = run.rec * CFG.zombieHp * 0.6, spd0 = (3.0 + Math.min(1.2, L * 0.04)) * 1.5;
  for (let i = 0; i < n; i++) { const z = spawnZombie((Math.random() * 2 - 1) * (R - 0.5), -46 - Math.random() * 16, 1, hp0, spd0 * (0.85 + Math.random() * 0.3), Math.round(10 * Math.pow(1.04, L - 1))); if (z) z.rich = true; }
  setTimeout(() => { if (run && mode === 'play') banner('☠ ОРДА ИДЁТ!', 'монеты за неё — двойные'); }, 500); sfx.roar(); haptic('heavy');
}

// ---------------------------------------------------------------- Бочки: с солдатами, с оружием, взрывные
const barrelGeo = new THREE.LatheGeometry([[0.7, 0], [0.75, 0.04], [0.75, 0.09], [0.7, 0.12], [0.7, 0.44], [0.75, 0.48], [0.75, 0.54], [0.7, 0.58], [0.7, 0.92], [0.75, 0.96], [0.75, 1.02], [0.7, 1.06], [0.7, 1.38], [0.75, 1.42], [0.75, 1.5], [0.67, 1.5], [0.66, 1.45]].map((p) => new THREE.Vector2(p[0], p[1])), 24);
const barrelTex = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { x.fillStyle = 'rgba(60,40,24,' + Math.random() * 0.12 + ')'; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 2 + Math.random() * 14); } for (let i = 0; i < 26; i++) { x.fillStyle = 'rgba(120,66,30,' + (0.2 + Math.random() * 0.3) + ')'; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 2 + Math.random() * 7, 2 + Math.random() * 4, 0, 0, 7); x.fill(); } });
function makeBarrel(kind) {
  const g = new THREE.Group();
  const col = kind === 'boom' ? 0xb8281e : kind === 'gun' ? 0x2f4a6a : 0x4a5a32;
  const mat = new THREE.MeshPhongMaterial({ color: col, map: barrelTex, shininess: 50, specular: 0x444444 });
  const body = new THREE.Mesh(barrelGeo, mat); body.castShadow = true; g.add(body);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.04, 20), new THREE.MeshPhongMaterial({ color: 0x6a6d70, shininess: 60 })); lid.position.y = 1.47; g.add(lid);
  if (kind === 'boom') { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.77, 0.77, 0.22, 16), M(0xf2c12e)); s.position.y = 0.75; g.add(s); }
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
  plate.position.set(0, kind === 'boom' ? 2.0 : 0.85, 0.8); g.add(plate);
  const icon = new THREE.Group(); icon.position.y = 2.3; icon.scale.setScalar(1.8); g.add(icon);
  if (kind === 'gun') { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.07, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffc52e, toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.position.y = 1.6; g.add(ring); }
  g.add(makeShadow(1.8));
  // парашют для «сброса припасов»
  const chute = new THREE.Group();
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe8e2d2, side: THREE.DoubleSide }));
  canopy.position.y = 4.4; chute.add(canopy);
  for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.03, 3.2, 0.03), M(0x222222)); l.position.set(dx * 0.7, 2.9, dz * 0.7); l.rotation.z = -dx * 0.22; l.rotation.x = dz * 0.22; chute.add(l); }
  chute.visible = false; g.add(chute);
  g.visible = false; scene.add(g);
  return { g, mat, ctx: cv.getContext('2d'), tex, icon, chute, kind, on: false, x: 0, z: 0, hp: 0, max: 0, shown: -1, flash: 0, tier: 1, count: 0, fall: 0 };
}
// особые цели глав 5 и 6: улей (пчёлы жалят зомби), цветок-лекарь (лечит босса, пока цел) и воздушный шарик с призом
const PRIZE = [{ i: '🪙', c: 0xffd21f }, { i: '👥', c: 0x2fb4ff }, { i: '💥', c: 0xff3f5a }, { i: '❤️', c: 0xff7ac0 }, { i: '⚡', c: 0x9a5cff }];
function makeSpecial(kind) {
  const g = new THREE.Group(), icon = new THREE.Group(), chute = new THREE.Group(), add = (geo, col, x, y, z, o = {}) => { const m = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color: col, shininess: 40, ...o })); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; }; let mat;
  if (kind === 'hive') {
    const b = add(new THREE.LatheGeometry([[0.62, 0], [0.8, 0.14], [0.76, 0.3], [0.86, 0.44], [0.8, 0.62], [0.82, 0.76], [0.7, 0.92], [0.7, 1.06], [0.5, 1.2], [0.48, 1.32], [0.2, 1.46], [0, 1.5]].map((p) => new THREE.Vector2(p[0], p[1])), 20), 0xf0ac2e, 0, 0.12, 0, { map: barrelTex }); mat = b.material;
    add(new THREE.CylinderGeometry(0.9, 0.95, 0.14, 18), 0x7a4e2a, 0, 0.07, 0); const d = add(new THREE.SphereGeometry(0.2, 12, 8), 0x2a1708, 0, 0.42, 0.74); d.scale.z = 0.4;
  } else if (kind === 'rose') {
    add(new THREE.CylinderGeometry(0.09, 0.13, 1.5, 7), 0x3f8a32, 0, 0.75, 0); for (const s of [-1, 1]) { const l = add(new THREE.SphereGeometry(0.42, 8, 6), 0x55a53c, s * 0.42, 0.55, 0); l.scale.set(1, 0.22, 0.5); l.rotation.z = s * 0.5; }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, q = add(new THREE.SphereGeometry(0.36, 10, 7), i % 2 ? 0xe8286a : 0xff5a94, Math.cos(a) * 0.42, 1.75 + Math.sin(a) * 0.42, 0); q.scale.set(1, 1, 0.4); } mat = add(new THREE.SphereGeometry(0.34, 12, 8), 0xffd34a, 0, 1.75, 0.12).material;
  } else {
    const b = add(new THREE.SphereGeometry(0.72, 20, 14), 0xffffff, 0, 2.05, 0, { shininess: 110, specular: 0xaaaaaa }); b.scale.set(1, 1.2, 1); mat = b.material; const n = add(new THREE.ConeGeometry(0.12, 0.18, 8), 0xffffff, 0, 1.16, 0); n.material = mat; add(new THREE.CylinderGeometry(0.015, 0.015, 1, 4), 0xffffff, 0, 0.6, 0);
  }
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); plate.position.set(0, kind === 'hive' ? 2.1 : kind === 'rose' ? 2.75 : 2.05, kind === 'ball' ? 0.85 : 0.5); g.add(plate, icon, chute, makeShadow(kind === 'ball' ? 1 : 1.8));
  g.visible = false; scene.add(g);
  return { g, mat, ctx: cv.getContext('2d'), tex, icon, chute, kind, on: false, x: 0, z: 0, hp: 0, max: 0, shown: -1, flash: 0, tier: 1, count: 0, fall: 0, ph: 0, prize: 0 };
}
const barrels = [];
for (let i = 0; i < 4; i++) barrels.push(makeSpecial('hive'), makeSpecial('rose')); for (let i = 0; i < 14; i++) barrels.push(makeSpecial('ball'));
for (let i = 0; i < 4; i++) barrels.push(makeBarrel('gun'));
for (let i = 0; i < 7; i++) barrels.push(makeBarrel('men'));
for (let i = 0; i < 6; i++) barrels.push(makeBarrel('boom'));
function drawBarrel(c) {
  const v = Math.max(0, Math.ceil(c.hp)); if (v === c.shown) return; c.shown = v;
  const x = c.ctx; x.clearRect(0, 0, 256, 128);
  if (c.kind === 'ball') { x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '76px Arial'; x.fillText(PRIZE[c.prize].i, 128, 66); c.tex.needsUpdate = true; return; }
  x.fillStyle = 'rgba(0,0,0,0.65)'; rrect(x, 0, 0, 256, 128, 16); x.fill();
  x.fillStyle = c.kind === 'boom' ? '#ff6a3a' : '#ffc52e'; rrect(x, 10, 100, 236 * (c.hp / c.max), 16, 8); x.fill();
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
  if (c.kind === 'men') {
    x.font = '54px "Russo One", Arial'; x.fillText('+' + c.count + ' 👥', 128, 46);
  } else if (c.kind === 'gun') {
    x.font = '50px "Russo One", Arial'; x.fillText(fmt(v), 128, 42);
    x.font = '20px "Russo One", Arial'; x.fillStyle = '#ffe08a'; x.fillText(wName(c.tier), 128, 84);
  } else { x.font = '50px "Russo One", Arial'; x.fillText({ hive: '🐝 ', rose: '🌹 ' }[c.kind] || '💥 ', 58, 46); x.fillText(fmt(v), 158, 46); }
  c.tex.needsUpdate = true;
}
function barrelGun(g, tier) { // над бочкой крутится то оружие, которое получишь
  const w = myGun(); if (!w) { g.skin = ''; buildGun(g, tier); return; }
  if (g.skin !== w.id) { for (let i = g.children.length - 1; i >= 0; i--) g.remove(g.children[i]); const q = new THREE.Group(); buildSkin(q, w.id); g.add(q); g.skin = w.id; }
  g.children[0].scale.setScalar(1 + tier * 0.08);
}
function spawnBarrel(kind, x, z, o = {}) {
  const c = barrels.find((q) => !q.on && q.kind === kind); if (!c) return;
  if (kind === 'gun') {
    if (run.wp) return; // на уровне с особым оружием другое не выпадает
    const tier = run.tier + 1 + barrels.filter((q) => q.on && q.kind === 'gun').length;
    if (tier > 4) return;
    c.tier = tier; c.max = c.hp = run.rec * 3 * tier; barrelGun(c.icon, tier);
  } else if (kind === 'men') { c.count = o.count; c.max = c.hp = run.rec * 1.1 * o.count; }
  else { c.max = c.hp = run.rec * ({ hive: 0.9, rose: 1.4, ball: 0.3 }[kind] || 0.6) * (kind === 'boom' ? 1 : EASE(run.L)); }
  if (kind === 'ball') { c.prize = Math.floor(run.r() * PRIZE.length); c.ph = run.r() * 6.28; c.mat.color.setHex(PRIZE[c.prize].c); }
  for (let k = 0; k < 3 && kind !== 'ball' && kind !== 'rose'; k++) { const q = gates.find((w) => w.on && !w.used && w.side === x > R && Math.abs(w.z - z) < 2.2); if (!q) break; z = q.z - 3; } // не внутри ворот
  c.on = true; c.x = x; c.z = z; c.shown = -1; c.flash = 0; c.fall = o.fall || 0;
  c.chute.visible = c.fall > 0;
  c.g.position.set(x, c.fall, z); c.g.visible = true; drawBarrel(c);
}
function explode(x, z, dmgK = 3, rad = 3.4, small = false, col) {
  sfx.boom(); shake = Math.max(shake, small ? 0.25 : 0.55); if (!small) haptic('heavy');
  boomT = 0.35; boomSprite.position.set(x, 1.5, z); boomLight.position.set(x, 2, z);
  const cols = col ? [col, 0xffffff, 0x555555, col] : [0xff7a1a, 0xffc23a, 0x555555, 0x9a1c1c];
  for (let i = 0; i < 4; i++) burst(x, 1, z, cols[i], small ? 8 : 14, small ? 7 : 10, 10, 0.9, 1.6);
  if (!col) for (let i = 0; i < (small ? 4 : 10); i++) fire(x + (Math.random() - 0.5) * rad, 0.3, z + (Math.random() - 0.5) * rad, 2);
  for (let i = 0; i < (small ? 1 : 4); i++) puff(x + (Math.random() - 0.5) * rad * 0.7, 0.9 + Math.random(), z + (Math.random() - 0.5) * rad * 0.7, small ? 2 : 3);
  const dmg = run.rec * dmgK;
  if (boss && boss.on && !boss.immune && Math.abs(boss.z - z) < rad + 2.2 && Math.abs(boss.g.position.x - x) < rad + 1.5) { boss.hp -= dmg * (boss.tr.includes('boom') ? 0.8 : 0.3); boss.fl = 0.15; floater(fmt(dmg * 0.8), boss.g.position.x, 5, boss.z, 'big'); if (boss.hp <= 0) bossDie(); }
  for (const zz of zs) {
    if (!zz.on || zz.dying) continue;
    const d2 = (zz.x - x) ** 2 + (zz.z - z) ** 2;
    if (d2 < rad * rad) { zz.sh = 0; zz.hp -= dmg; if (!col) zz.burn = 1.5; zz.z -= 1; if (zz.hp <= 0) killZombie(zz, true); }
  }
  if (!small) floater('БАБАХ!', x, 3, z, 'big');
}

// ---------------------------------------------------------------- Уровни
function buildLevel(lv) {
  const { ev, t } = compile(lv.s, 0.6), end = lv.goal.t;
  for (const e of ev) e.p = e.t / t; // к концу уровня зомби крепче
  if (end === 'boss') ev.push({ t: t + 0.5, c: 'warn' }, { t: t + 2, c: 'boss' });
  else ev.push({ t, c: 'end' });
  return ev;
}
// в первые секунды всё появляется ближе, чтобы бой начинался сразу, а не через 15 секунд
const SPZ = () => lerp(-42, CFG.spawnZ, clamp((run.t - 1) / 9, 0, 1));
const zSpeed = () => 3.0 + Math.min(1.2, run.L * 0.04);
// расставляем зомби строем: стеной, колонной, с двух краёв, клином или вразнобой
function wavePos(form, i, n, r) {
  const W = R - 0.6, z = SPZ();
  if (form === '-') { const per = 7, row = Math.floor(i / per), c = Math.min(per, n - row * per); return [c < 2 ? 0 : lerp(-W, W, (i % per) / (c - 1)), z - row * 1.6]; }
  if (form === '|') return [run.colX + (r() - 0.5) * 0.5, z - i * 1.25];
  if (form === '<') return [(i % 2 ? 1 : -1) * (W - r() * 1.0), z - Math.floor(i / 2) * 1.2];
  if (form === '^') { const k = Math.ceil(i / 2); return [clamp((i % 2 ? 1 : -1) * k * 0.62, -W, W), z - k * 1.15]; }
  return [(r() * 2 - 1) * W, z - r() * 10];
}
const CODE_TYPE = { R: 1, B: 2, X: 4, S: 6, M: 7, P: 9, H: 10, J: 11, A: 12 };
const EASE = (L) => (L <= 30 ? 1 : 1 / (1 + (L - 30) * 0.045 + Math.max(0, L - 46) * 0.1 + Math.max(0, L - 60) * 0.17)); // после 30-го отряд упирается в потолок скорострельности, поэтому враги растут медленнее
const HARD = (L) => (L < 4 ? 1.1 : 1.4 + Math.min(0.94, (L - 4) * 0.036)) * EASE(L); // чем дальше, тем крепче зомби
// дорога опустела раньше времени — не ждём: сдвигаем следующие события ближе. На «продержись» таймер честный, поэтому там выбегает лишняя стая
function keepBusy() {
  if (run.evi >= run.ev.length || run.t < 3) return;
  if (zs.some((z) => z.on && !z.dying) || strikes.some((q) => q.on) || cars.some((q) => q.on) || barrels.some((q) => q.on && q.kind === 'ball' && q.z < -8)) return;
  if (run.goal.t === 'hold') { if (run.bossT - run.t > 5 && run.t - run.fillT > 2) { run.fillT = run.t; execEvent({ c: Math.random() < 0.5 ? 'R' : 'W', n: 6 + Math.floor(run.L / 5), form: '<' }); } return; }
  const nx = run.ev[run.evi], gate = 'GYQ'.includes(nx.c), min = Math.max(run.t + 0.5, gate ? run.lastG + 3.4 : 0), d = nx.t - min;
  if (d > 0.3) { for (let i = run.evi; i < run.ev.length; i++) run.ev[i].t -= d; run.bossT -= d; }
}
function execEvent(e) {
  if ('GYQ'.includes(e.c)) run.lastG = run.t;
  const r = run.r, L = run.L, c = e.c, p = e.p === undefined ? clamp(run.t / run.bossT, 0, 1) : e.p, k = run.lv.k * HARD(L);
  const hp0 = run.rec * CFG.zombieHp * (0.7 + 0.9 * p) * k, dmg0 = Math.round(12 * Math.pow(1.04, L - 1));
  if (c === 'W' || CODE_TYPE[c]) {
    run.colX = (r() * 2 - 1) * (R - 1.4);
    for (let i = 0; i < e.n; i++) {
      const type = c === 'W' ? (r() < 0.5 ? 0 : 3) : CODE_TYPE[c], T = ZT[type], [x, zz] = wavePos(e.form, i, e.n, r);
      const z = spawnZombie(x, zz, type, hp0 * T.hp, zSpeed() * T.spd * (e.form ? 1 : 0.85 + r() * 0.3), dmg0 * T.dmg);
      if (z) z.stop = -17 - r() * 6 - (T.shaman ? 3 : 0); // где останавливаются плевуны и шаманы
    }
    if (T_NEW[c] && !run.seen[c]) { run.seen[c] = 1; if (run.t > 3) floater(T_NEW[c], 0, 4.5, -14, 'big'); }
  } else if (c === 'O') {
    banner('🧟 ОРДА!', 'держи строй'); sfx.roar(); shake = 0.4;
    for (let i = 0; i < e.n; i++) spawnZombie((r() * 2 - 1) * (R - 0.5), SPZ() - r() * 25, 1, run.rec * CFG.zombieHp * 0.35 * k, zSpeed() * 1.6 * (0.8 + r() * 0.4), Math.round(10 * Math.pow(1.04, L - 1)));
  } else if (c === 'E') {
    const T = ZT[5]; run.elite = spawnZombie(0, SPZ(), 5, run.rec * CFG.zombieHp * T.hp * Math.min(1, k), zSpeed() * T.spd, dmg0 * T.dmg);
    if (run.elite) { $('bName').textContent = 'ЭЛИТА'; $('bossBar').classList.remove('hidden'); banner('👑 ЭЛИТА', 'убей до линии — получишь награду'); sfx.roar(); }
  } else if (c === 'T') {
    const q = env.toxic.find((a) => !a.on);
    if (q) { q.on = true; q.x = (r() * 2 - 1) * (R - 1.6); q.z = SPZ() + 8; q.m.position.set(q.x, 0.02, q.z); q.m.visible = true; }
  } else if (c === 'V') {
    const x = (r() * 2 - 1) * (R - 1.2), z = -24 - r() * 10;
    if (r() < 0.6 || !canGun()) spawnBarrel('men', x, z, { count: 2 + Math.floor(r() * (2 + L / 12)), fall: 16 });
    else spawnBarrel('gun', x, z, { fall: 16 });
    floater('🪂 ПРИПАСЫ!', x, 6, z, 'big');
  } else if (c === 'G') spawnGatesPattern(e.arg);
  else if (c === 'Y') { const o = e.arg.split(','), sd = r() < 0.5 ? [-1, 1] : [1, -1], z = zFree(SPZ() + 6); o.forEach((n, i) => spawnGate({ x: sd[i] * (R / 2), w: R - 0.15, z, kind: 'path', path: n })); banner('🔀 РАЗВИЛКА', 'выбирай, что будет дальше'); }
  else if (c === 'Q') spawnGate({ x: 0, w: R * 2 - 0.1, z: zFree(SPZ() + 6), kind: 'need', need: e.n, shown: -1 });
  else if (c === 'U') { if (canGun()) spawnBarrel('gun', (r() < 0.5 ? -1 : 1) * (1 + r() * 1.6), SPZ() + 4); }
  else if (c === 'K') spawnBarrel('men', (r() < 0.5 ? -1 : 1) * (0.8 + r() * 1.9), SPZ() + 3, { count: 2 + Math.floor(r() * (2 + L / 12)) });
  else if (c === 'D') spawnBarrel('boom', (r() * 2 - 1) * (R - 1), SPZ() + 2);
  else if (c === 'I') { spawnBarrel('hive', (r() < 0.5 ? -1 : 1) * (0.5 + r() * 2.2), SPZ() + 2); if (!run.seen.I) { run.seen.I = 1; floater('🐝 РАЗБЕЙ УЛЕЙ!', 0, 4.5, -14, 'big'); } }
  else if (c === 'F') for (let i = 0; i < e.n; i++) spawnBarrel('ball', 0, -33 - i * 3.2);
  else if (c === 'C') spawnCar();
  else if (c === 'Z') strike({ x: (r() * 2 - 1) * (R - 1), z: r() < 0.45 ? 0 : -5 - r() * 18, r: 1.6, t: 1.5, dmg: 0.2, kind: 'bolt' });
  else if (c === 'N') for (let i = 0; i < e.n; i++) spawnCiv(i);
  else if (c === 'L') spawnSide();
  else if (c === 'warn') { banner(run.lv.boss.truck ? '⚠ СЛЫШИШЬ МОТОР?' : '⚠ БОСС ПРИБЛИЖАЕТСЯ', ''); sfx.roar(); }
  else if (c === 'boss') spawnBoss(run.lv.boss);
  else if (c === 'end' && run.goal.t === 'hold') { banner('🚁 ПОДМОГА ПРИШЛА!', 'рубеж выстоял'); win(); for (let i = 0; i < 8; i++) run.bombs.push({ t: 0.1 + i * 0.14, x: (Math.random() * 2 - 1) * (R - 0.8), z: -8 - i * 5 }); }
}
const T_NEW = { S: '🛡 ЩИТЫ!', M: '🪆 МАТРЁШКА!', P: '🤮 ПЛЕВУН!', H: '🔮 ШАМАН!', J: '🦘 ПРЫГУНЫ!', A: '💰 ЗОЛОТОЙ!' };
// боковая дорожка: бонусы (синие ворота, бочки) и ловушки (красные ворота, мины)
function spawnSide() {
  const r = run.r, L = run.L, q = r(), z = zFree(SPZ() + 6, true);
  if (q < 0.25) { // бонусные ворота: бойцы, ×2, здоровье, пушка
    const k = Math.floor(r() * 4), o = { x: SL_X, w: 3.0, z, side: true };
    if (k === 0) spawnGate(Object.assign(o, { kind: 'add', val: 2 + Math.floor(r() * (2 + L / 6)) }));
    else if (k === 1) spawnGate(Object.assign(o, { kind: 'mul', val: 3 }));
    else if (k === 2) spawnGate(Object.assign(o, { kind: 'hp', val: 35 }));
    else if (canGun()) { const lk = run.rec * 2 * (run.tier + 1); spawnGate(Object.assign(o, { kind: 'gun', tier: run.tier + 1, lock: lk })); }
    else spawnGate(Object.assign(o, { kind: 'mul', val: 4 }));
  } else if (q < 0.45) { // ловушка: красные ворота (−бойцы, ÷2, −здоровье)
    const k = Math.floor(r() * 3), o = { x: SL_X, w: 3.0, z, side: true };
    spawnGate(Object.assign(o, k === 0 ? { kind: 'add', val: -(2 + Math.floor(r() * 4)) } : k === 1 ? { kind: 'mul', val: 1 } : { kind: 'hp', val: -25 }));
  } else if (q < 0.65) spawnBarrel('men', SL_X, z, { count: 2 + Math.floor(r() * (2 + L / 10)) });
  else if (q < 0.8) spawnBarrel('gun', SL_X, z);
  else { spawnBarrel('boom', SL_X - 0.8, z); spawnBarrel('boom', SL_X + 0.8, z - 7); } // мины
}

// ---------------------------------------------------------------- Цели уровня
// светящийся круг под Полинкой, пока действует усиление, и купол щита
const aura = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.85, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false })); aura.visible = false; scene.add(aura);
const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, 1), new THREE.MeshBasicMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0.32, depthWrite: false, wireframe: true, toneMapped: false })); dome.visible = false; scene.add(dome);
function goalAdd() {
  const g = run.goal; g.have++; sfx.up(); if (g.have >= g.need) win();
}
function goalMiss(why) { const g = run.goal; if (g.t === 'boss' || g.t === 'hold') return; g.miss++; if (g.total - g.miss < g.need) lose(why); }
function updateGoal() {
  const g = run.goal, el = $('goal'); let t = '', warn = false, k = run.t / run.bossT;
  if (g.t === 'hold') { const s = Math.max(0, Math.ceil(run.bossT - run.t)); t = '⏱ Продержись ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); warn = s <= 10; }
  else if (g.t === 'save') { const left = g.total - g.miss - g.need; t = '🪖 Спасено ' + g.have + ' из ' + g.need + (g.miss ? ' · 💀 ' + g.miss : ''); warn = left <= 1; k = g.have / g.need; }
  else if (g.t === 'kill') { t = (g.z === 12 ? '💰 Поймано ' : g.z === 20 ? '🎈 Сбито шариков ' : '🎯 Убито ' + g.w + ' ') + g.have + ' из ' + g.need + (g.miss ? ' · ушло ' + g.miss : ''); warn = (g.z === 12 || g.z === 20) && g.total - g.miss - g.need <= 1; k = g.have / g.need; }
  else if (g.t === 'quiz') { t = '🎓 Решено ' + g.have + ' из ' + g.need + (g.miss ? ' · ❌ ' + g.miss : ''); warn = g.total - g.miss - g.need <= 0; k = g.have / g.need; }
  // вопрос к ближайшим воротам
  let q = null, qz = -1e9; for (const x of gates) if (x.on && !x.used && x.q && x.z > qz) { qz = x.z; q = x.q; }
  const qt = q ? '<b>' + (q.fn ? q.fn() : q.text) + '</b>' + (q.sub ? '<small>' + q.sub + '</small>' : '') : '';
  if (hudCache.quiz !== qt) { hudCache.quiz = qt; $('quiz').innerHTML = qt; $('quiz').classList.toggle('hidden', !qt); if (qt) $('hint').classList.add('hidden'); }
  // действующие усиления
  let bt = ''; const chip = (i, v, m) => (v > 0 ? `<span class="${m && v < 2.5 ? 'end' : ''}">${i} ${Math.ceil(v)}${m}</span>` : '');
  for (const id in run.buffs) bt += chip(id === 'slow' ? SLOW.icon : BUFFS[id].icon, run.buffs[id], 'с');
  bt += chip('🛡️', run.shieldN, '') + chip('🪙×2', run.richT, 'с') + chip('❄️', run.freeze, 'с');
  if (hudCache.buffs !== bt) { hudCache.buffs = bt; $('buffs').innerHTML = bt; }
  let act = ''; for (const id in run.buffs) if (id !== 'slow' && run.buffs[id] > 0) act = id;
  aura.visible = !!act && run.state === 'fight'; if (act) { aura.position.set(heroX, 0.06, 0); aura.material.color.set(BUFFS[act].a); aura.scale.setScalar((pal ? 1.7 : 1) * (1 + Math.sin(envT * 7) * 0.08)); }
  dome.visible = run.shieldN > 0 && run.state === 'fight'; if (dome.visible) { dome.position.set(heroX, 1, 0); dome.rotation.y = envT; dome.scale.setScalar(pal ? 1.3 : 1); }
  setW('prog', k);
  if (hudCache.goal !== t) { hudCache.goal = t; el.textContent = t; el.classList.toggle('hidden', !t); }
  if (hudCache.goalW !== warn) { hudCache.goalW = warn; el.classList.toggle('warn', warn); }
}

// ---------------------------------------------------------------- Свои на дороге: бегут к рубежу, пули их не трогают, зомби — хватают
const civs = []; for (let i = 0; i < 14; i++) civs.push({ on: false, x: 0, z: 0, spd: 4, at: 0, i });
function spawnCiv(i) {
  const c = civs.find((q) => !q.on); if (!c) return;
  Object.assign(c, { on: true, x: (run.r() * 2 - 1) * (R - 1), z: SPZ() + 10 - i * 2.5, spd: 3.7 + run.r() * 0.5, at: Math.random() }); if (!i) floater('🪖 СВОИ!', c.x, 4, c.z + 8, 'big');
}
function updateCivs(dt) {
  for (const c of civs) {
    if (!c.on) continue;
    let near = null, nd = 36;
    for (const z of zs) { if (!z.on || z.dying) continue; const dx = z.x - c.x, dz = z.z - c.z, d = dx * dx + dz * dz; if (d < nd) { nd = d; near = z; } }
    if (near) { c.x = clamp(c.x - Math.sign(near.x - c.x || 1) * 1.5 * dt, -R + 0.5, R - 0.5); if (nd < 0.75 && run.freeze <= 0) { c.on = false; burst(c.x, 1, c.z, 0x9a1c1c, 12, 5); floater('💀', c.x, 2.4, c.z, 'r'); sfx.hurt(); haptic('medium'); goalMiss('Спаслись не все. Стреляй в тех зомби, что стоят на пути у бойцов с зелёной меткой.'); continue; } }
    c.z += c.spd * dt; c.at += dt;
    if (c.z >= -0.8) { c.on = false; burst(c.x, 1.2, 0, 0x5cff7a, 18, 6); floater('СПАСЁН!', c.x, 2.8, 0, 'big'); sfx.recruit(); haptic('light'); if (run.goal.have % 2 === 0) addSoldiers(1, c.x, 0); if (run.state === 'fight') goalAdd(); } // каждый второй встаёт в строй
  }
}

// ---------------------------------------------------------------- Опасности: удары в круг (кислота, камни, молнии) и машины
const strikes = [], ringTex = canvasTex(128, 128, (x) => { const q = x.createRadialGradient(64, 64, 6, 64, 64, 60); q.addColorStop(0, 'rgba(255,60,40,.12)'); q.addColorStop(1, 'rgba(255,50,30,.5)'); x.fillStyle = q; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,240,230,.95)'; x.lineWidth = 6; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.stroke(); });
for (let i = 0; i < 14; i++) {
  const g = new THREE.Group(), pl = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mk2 = (o) => new THREE.Mesh(pl, new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, toneMapped: false, opacity: o }));
  const ring = mk2(1), fillM = mk2(0.9); fillM.position.y = 0.01; g.add(ring, fillM); g.position.y = 0.06; g.visible = false; ring.renderOrder = fillM.renderOrder = 2; scene.add(g);
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), new THREE.MeshLambertMaterial({ color: 0x8a7a66 })); ball.visible = false; ball.castShadow = true; scene.add(ball);
  strikes.push({ on: false, g, ring, fillM, ball, t: 0, max: 1, x: 0, z: 0, r: 1, dmg: 0, kind: '' });
}
const boltMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 22, 5).translate(0, 11, 0), new THREE.MeshBasicMaterial({ color: 0xe8f4ff, toneMapped: false, fog: false })); boltMesh.visible = false; scene.add(boltMesh);
function strike(o) {
  const s = strikes.find((q) => !q.on); if (!s) return;
  Object.assign(s, { fx: 0, fy: 4, fz: -20 }, o, { on: true, max: o.t }); s.g.position.set(s.x, 0.06, s.z); s.ring.scale.setScalar(s.r); s.g.visible = true;
  s.ball.visible = s.kind !== 'bolt'; s.ball.material.color.setHex(s.kind === 'acid' ? 0x8cff4a : 0x8a7a66); s.ball.scale.setScalar(s.kind === 'rock' ? 1.7 : 1);
}
function strikeHit(s) {
  s.on = false; s.g.visible = s.ball.visible = false;
  if (s.kind === 'bolt') { boltMesh.position.set(s.x, 0, s.z); boltMesh.visible = true; boltT = 0.22; explode(s.x, s.z, 3, s.r + 0.9, true, 0xbfe0ff); }
  else if (s.kind === 'acid') burst(s.x, 0.4, s.z, 0x8cff4a, 22, 6);
  else { burst(s.x, 0.5, s.z, 0x8a7a66, 20, 8); puff(s.x, 0.6, s.z, 2); sfx.boom(); shake = Math.max(shake, 0.3); }
  if (run.state !== 'fight' || s.z < -3) return;
  if (Math.abs(heroX - s.x) < s.r) hurt(Math.round(run.maxHp * s.dmg));
  const near = squad.find((q) => Math.hypot(q.x - s.x, q.z - s.z) < s.r + 0.5); if (near && s.kind !== 'acid') killSoldier();
}
const cars = [];
for (let i = 0; i < 4; i++) {
  const g = new THREE.Group(), col = [0xc23a2e, 0x2f6fb0, 0xd9a520, 0x3c8a5a][i], b = (sx, sy, sz, c, x, y, z) => { const m = new THREE.Mesh(gunBox, M(c)); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; g.add(m); };
  b(1.8, 0.62, 4, col, 0, 0.68, 0); b(1.55, 0.6, 2, 0x1d2630, 0, 1.25, -0.25); b(1.6, 0.1, 1.9, col, 0, 1.58, -0.25);
  for (const x of [-0.85, 0.85]) for (const z of [-1.25, 1.3]) b(0.26, 0.66, 0.66, 0x15171a, x, 0.33, z);
  for (const x of [-0.6, 0.6]) { const m = new THREE.Mesh(gunBox, new THREE.MeshBasicMaterial({ color: 0xfff2b0, toneMapped: false })); m.scale.set(0.36, 0.2, 0.06); m.position.set(x, 0.75, 2.02); g.add(m); }
  g.visible = false; scene.add(g);
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 60).rotateX(-Math.PI / 2).translate(0, 0, -26), new THREE.MeshBasicMaterial({ color: 0xff3a24, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false })); lane.position.y = 0.05; lane.visible = false; lane.renderOrder = 1; scene.add(lane);
  cars.push({ on: false, g, lane, x: 0, z: 0, hp: 1, warn: 0 });
}
function spawnCar() {
  const c = cars.find((q) => !q.on); if (!c) return;
  const other = cars.find((q) => q.on && q.warn > 0); let x = clamp(heroX, -R + 1.1, R - 1.1); if (other && Math.abs(other.x - x) < 2.3) x = other.x > 0 ? other.x - 2.6 : other.x + 2.6; // едет туда, где стоит Полинка: придётся отойти
  Object.assign(c, { on: true, hit: false, x, z: -75, warn: 1.1, hp: run.rec * 4 }); c.g.position.set(x, 0, c.z); c.g.visible = false; c.lane.position.x = x; c.lane.visible = true;
  floater('🚗 БЕРЕГИСЬ!', x, 3, -6, 'r'); tone(420, 0.5, 'square', 0.05); tone(340, 0.5, 'square', 0.05);
}
function updateHazards(dt) {
  boltMesh.visible = boltT > 0;
  for (const s of strikes) {
    if (!s.on) continue; s.t -= dt; const k = 1 - Math.max(0, s.t) / s.max; s.fillM.scale.setScalar(Math.max(0.05, s.r * k));
    if (s.ball.visible) { s.ball.position.set(lerp(s.fx, s.x, k), lerp(s.fy, 0.3, k) + Math.sin(k * Math.PI) * 5, lerp(s.fz, s.z, k)); s.ball.rotation.x += dt * 7; }
    if (s.t <= 0) strikeHit(s);
  }
  for (const c of cars) {
    if (!c.on) continue; c.lane.material.opacity = 0.2 + Math.abs(Math.sin(envT * 9)) * 0.22;
    if (c.warn > 0) { c.warn -= dt; if (c.warn <= 0) c.g.visible = true; continue; }
    c.z += 27 * dt; c.g.position.z = c.z; c.g.position.y = Math.abs(Math.sin(c.z)) * 0.05;
    for (const z of zs) if (z.on && !z.dying && Math.abs(z.x - c.x) < 1.25 && Math.abs(z.z - c.z) < 2.3) { z.sh = 0; z.hp -= run.rec * 2.5; if (z.hp <= 0) killZombie(z, true); }
    for (const v of civs) if (v.on && Math.abs(v.x - c.x) < 1.3 && v.z > c.z && v.z - c.z < 9) v.x = clamp(v.x + (v.x < c.x ? -1 : 1) * 9 * dt, -R + 0.4, R - 0.4); // свои отпрыгивают
    if (!c.hit && c.z > -2.2 && c.z < 2 && run.state === 'fight') {
      let n = 0; for (const s of squad) if (Math.abs(s.x - c.x) < 1.1) n++; c.hit = true;
      for (let i = 0; i < Math.min(2, n); i++) killSoldier();
      if (Math.abs(heroX - c.x) < 1.3) { hurt(Math.round(run.maxHp * 0.3)); floater('БАМ!', heroX, 3, 0, 'r'); shake = 0.6; }
    }
    if (c.z > 14) { c.on = c.hit = false; c.g.visible = c.lane.visible = false; }
  }
  updateCivs(dt);
}
function banner(title, sub) {
  const b = $('banner'); b.style.fontSize = Math.min(34, Math.floor(innerWidth * 1.25 / Math.max(8, title.length))) + 'px'; b.innerHTML = title + (sub ? '<small>' + sub + '</small>' : '');
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}

// ---------------------------------------------------------------- Герой и босс
let hero = null, pal = null, boss = null; // hero — кто стреляет первым, pal — Рус, когда идут вместе
const both = () => (pal ? [hero, pal] : hero ? [hero] : []);
const sideX = (u) => (!pal ? 0 : u === pal ? 0.56 : -0.5); // вдвоём стоят плечом к плечу
const setGuns = (tier) => { for (const u of both()) u.setGun(tier); };
const playAll = (key, fade, once) => { for (const u of both()) u.play(key, fade, once); };
let meetOn = 0; // идёт сцена встречи: 1 — пришёл Рус, 2 — теперь вместе
const teamNow = () => (mode === 'menu' && meetOn ? 'duo' : mode === 'menu' && panel === 'fits' ? 'pol' : S.team); // образы — только для Полинки, поэтому там всегда она
function mkHero(id) {
  const u = new Unit(GL[id], heroById(id).h, HERO_CLIPS); u.id = id; if (id === 'H_Polinka') { prepFit(u); applyFit(u, S.fit); }
  scene.add(u.g); u.setGun(mode === 'play' && run ? run.tier : S.upg.weapon); u.base = mode === 'play' ? 'fire' : 'idle'; u.play(u.base, 0); return u;
}
// ставим на сцену тех, кто выбран; модель Руса грузится, только когда он нужен
function syncHero() {
  const t = teamNow(), id = t === 'rus' ? 'H_Rus' : 'H_Polinka', id2 = t === 'duo' ? 'H_Rus' : '';
  const need = [id, id2].filter((q) => q && !GL[q]); if (need.length) { Promise.all(need.map(loadGLB)).then(syncHero, () => need.forEach((q) => delete glP[q])); if (hero) return; }
  if (!hero || hero.id !== id) { if (!GL[id]) return; if (hero) hero.dispose(); hero = mkHero(id); }
  if (pal && !id2) { pal.dispose(); pal = null; } else if (!pal && id2 && GL[id2]) pal = mkHero(id2);
}
function setHero() { syncHero(); }
// сцена встречи: показываем один раз, когда открылся Рус, и ещё раз, когда они могут идти вместе
function meet() {
  const st = openStage(S.maxLevel, S.met); if (DEV || meetOn || st <= S.met) return;
  meetOn = st; syncHero(); // «уже показали» запишем только по нажатию кнопки: до этого могло не успеть загрузиться сохранение из облака
  const m = MEET[st]; $('meetT').textContent = m.t; $('meetX').innerHTML = m.x; $('meetGo').textContent = m.b; show('meet'); document.body.classList.add('meetm');
  sfx.win(); haptic('ok'); for (let i = 0; i < 4; i++) setTimeout(() => { if (meetOn) for (const c of st === 2 ? [0xff6aa8, 0xffc0dc] : [0xffd34a, 0x5ad1ff, 0x8dff6a]) burst((Math.random() - 0.5) * 2, 1.6 + Math.random(), 0.3, c, 14, 5); }, i * 350); if (st === 2) love.hearts();
}
function meetEnd(t) { S.met = Math.max(S.met, meetOn); save(); meetOn = 0; hide('meet'); document.body.classList.remove('meetm'); if (t) setTeam(t); else syncHero(); refreshMenu(); }
function setTeam(t) {
  if (!teamOpen(t, S.maxLevel, S.met)) { shopMsg('🔒 ' + LOCK_T[t]); sfx.no(); return; }
  const go = () => { if (S.team !== t) { S.team = t; S.hero = t === 'rus' ? 'H_Rus' : 'H_Polinka'; save(); } syncHero(); if (mode === 'menu') refreshMenu(); };
  if (t === 'pol' || GL.H_Rus) { go(); return; }
  shopMsg('Рус уже идёт…'); loadGLB('H_Rus').then(go, () => { delete glP.H_Rus; shopMsg('Не получилось загрузить Руса. Проверь интернет.'); });
}
// сердечко между героями в меню: заполняется вместе с любовью
const heartCv = document.createElement('canvas'); heartCv.width = heartCv.height = 192;
const heartTex = new THREE.CanvasTexture(heartCv); heartTex.colorSpace = THREE.SRGBColorSpace;
const heartSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false, fog: false, toneMapped: false })); heartSp.visible = false; scene.add(heartSp);
let heartK = -1;
function heartFx() {
  heartSp.visible = !!pal && mode === 'menu' && camT < 0.4 && meetOn !== 1; if (!heartSp.visible) return;
  const k = loveFill(S.love.xp); if (k !== heartK) { heartK = k; drawHeart(heartCv, k); heartTex.needsUpdate = true; }
  const b = envT * 1.1 % 1, p = Math.max(0, Math.sin(b * 12.6)) * (b < 0.5 ? 1 : 0); heartSp.position.set(-0.04, 2.27, 0.05); heartSp.scale.setScalar(0.4 * (1 + p * 0.12)); // два удара и пауза
}
// Залп сердец и «Прикрою!» — умения пары, открываются с уровнями сердечка
function duoSkills(dt, st) {
  if (!run.lv10 || run.state !== 'fight') return;
  if (run.lv10 >= PERK.cover && !run.covered && run.hp > 0 && run.hp < run.maxHp * 0.25) {
    run.covered = true; run.hp = Math.min(run.maxHp, run.hp + run.maxHp * 0.3); run.shieldN += 3; toast('🛡️ ПРИКРОЮ!', 'gold'); sfx.lvl(); haptic('ok'); burst(heroX, 1.5, 0, 0xff6aa8, 30, 8); floater('💗 +30% ❤', heroX, 3.1, 0, 'big');
  }
  if (run.lv10 < PERK.volley || (run.volT -= dt) > 0) return;
  const a = nearZ(heroX, 0, st.range, 5), bs1 = boss && boss.on && boss.z > -st.range; if (!a.length && !bs1) { run.volT = 0.5; return; }
  run.volT = 14; const d = st.dmg * st.rate * 0.35; floater('💘 ЗАЛП СЕРДЕЦ', heroX, 3.1, 0, 'big'); sfx.lvl(); haptic('light');
  a.forEach((z, i) => { const u = both()[i % both().length].g.position.x; zap(u, 1.6, -0.4, z.x, 1.3, z.z, 0xff5a9a, 0.12, 0.3); burst(z.x, 1.4, z.z, 0xff6aa8, 9, 5); floater('💗', z.x, 2.4, z.z, 'big'); z.flash = 0.06; hurtZ(z, d); });
  if (bs1 && run.state === 'fight') { zap(heroX, 1.6, -0.4, boss.g.position.x, 2.6, boss.z, 0xff5a9a, 0.16, 0.3); burst(boss.g.position.x, 2.6, boss.z, 0xff6aa8, 14, 6); floater('💗', boss.g.position.x, 4, boss.z, 'big'); hurtBoss(d); }
  if (run.lv10 >= PERK.heal && run.state === 'fight') run.hp = Math.min(run.maxHp, run.hp + run.maxHp * 0.05);
}
// светящиеся частицы вокруг Полинки у дорогих образов
function heroFx(dt) {
  animFit(hero, envT); const c = hero && !hero.dead && fitById(hero.fit).fx; if (!c || mode === 'pause' || (mode === 'result' && !vic) || Math.random() > dt * (mode === 'menu' ? 12 : 7)) return;
  pPtr = (pPtr + 1) % MAXP; const p = ps[pPtr], a = Math.random() * 6.3, r = 0.45 + Math.random() * 0.4;
  Object.assign(p, { on: true, x: hero.g.position.x + Math.cos(a) * r, y: hero.g.position.y + 0.1 + Math.random() * 1.7, z: Math.sin(a) * r, vx: 0, vy: 0.45, vz: mode === 'menu' ? 0 : 1.2, g: 0, life: 1.1, max: 1.1, s: 0.42 }); pMesh.setColorAt(p.i, tmpC.setHex(Math.random() < 0.3 ? 0xffffff : c)); pColorDirty = true;
}
const corpses = []; // поверженный первый босс из пары
const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0x6fc0ff, transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false })); bubble.visible = false; scene.add(bubble);
// грузовик-таран: собран из коробок, ведёт себя как босс, но не бьёт, а едет на рубеж
const TAU = Math.PI * 2;
class Truck {
  constructor(look) {
    this.g = new THREE.Group(); this.mats = []; this.truck = true; this.look = look;
    if (look) { this.special(look); return; }
    const mat = (c) => { const m = new THREE.MeshLambertMaterial({ color: c }); this.mats.push(m); return m; }, body = mat(0x5a6048), rust = mat(0x8a4a2a), dark = mat(0x22262a), steel = mat(0x8a929a);
    const b = (sx, sy, sz, m, x, y, z, ry = 0) => { const q = new THREE.Mesh(gunBox, m); q.scale.set(sx, sy, sz); q.position.set(x, y, z); q.rotation.y = ry; q.castShadow = true; this.g.add(q); return q; };
    b(3.4, 2.9, 5.6, body, 0, 2.3, -3.2); b(3.1, 2.0, 2.0, rust, 0, 1.75, 0.6); b(2.7, 0.75, 0.1, dark, 0, 2.2, 1.63); b(3.5, 0.25, 5.8, dark, 0, 0.8, -2.4);
    for (let i = -2; i <= 2; i++) b(0.34, 1.7, 0.34, steel, i * 0.78, 1.05, 2.05, 0.78); b(4.0, 0.3, 0.3, steel, 0, 1.75, 1.9); b(4.0, 0.3, 0.3, steel, 0, 0.6, 1.9); // решётка-таран
    for (let i = 0; i < 4; i++) b(0.12, 2.5, 0.12, steel, -1.75, 2.3, -0.8 - i * 1.5), b(0.12, 2.5, 0.12, steel, 1.75, 2.3, -0.8 - i * 1.5);
    for (const x of [-1.5, 1.5]) for (const z of [0.7, -2.6, -4.8]) b(0.5, 1.15, 1.15, dark, x, 0.58, z);
    const lm = new THREE.MeshBasicMaterial({ color: 0xff5a3a, toneMapped: false }); for (const x of [-1.15, 1.15]) b(0.45, 0.35, 0.08, lm, x, 1.35, 1.64);
    this.g.add(makeShadow(4.5));
  }
  // газонокосилка (глава 5) и паровоз (глава 6): ездят и ломаются так же, как грузовик
  special(look) {
    const mat = (c) => { const m = new THREE.MeshLambertMaterial({ color: c }); this.mats.push(m); return m; }, put = (geo, m, x, y, z, sx, sy, sz, rx = 0, rz = 0, to = this.g) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.scale.set(sx, sy, sz); q.rotation.set(rx, 0, rz); q.castShadow = true; to.add(q); return q; };
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 18), dark = mat(0x22262a), steel = mat(0xb4bcc4), B = (m, x, y, z, sx, sy, sz, rx, rz, to) => put(gunBox, m, x, y, z, sx, sy, sz, rx, rz, to), Y = (m, x, y, z, r, h, rx, rz, to) => put(cyl, m, x, y, z, r, h, r, rx, rz, to), H = Math.PI / 2;
    if (look === 'mower') {
      const green = mat(0x3f9a3a), yel = mat(0xf4c21e), hay = mat(0x8fbf4a);
      B(green, 0, 1.7, -0.6, 2.7, 1.3, 2.6); B(yel, 0, 2.42, -0.6, 2.75, 0.18, 2.65); B(dark, 0, 1.75, 0.72, 1.9, 0.8, 0.08); B(green, 0, 2.2, -3.6, 3.3, 2.5, 3.4); B(hay, 0, 3.6, -3.6, 2.9, 0.7, 3.0); for (const x of [-1.2, 1.2]) B(yel, x, 3.4, -1.9, 0.14, 2.4, 0.14); B(yel, 0, 4.65, -1.9, 2.9, 0.16, 1.7);
      for (const x of [-1.75, 1.75]) { Y(dark, x, 1.15, -3.4, 1.15, 0.6, 0, H); Y(yel, x * 1.03, 1.15, -3.4, 0.55, 0.6, 0, H); Y(dark, x * 0.9, 0.65, 0.3, 0.65, 0.45, 0, H); B(yel, x * 1.12, 0.95, 1.6, 0.16, 0.5, 2.0); }
      const r = (this.spin = new THREE.Group()); r.position.set(0, 0.95, 2.3); Y(steel, 0, 0, 0, 0.14, 4, 0, H, r); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; B(i % 2 ? steel : yel, 0, Math.sin(a) * 0.72, Math.cos(a) * 0.72, 3.8, 0.09, 0.34, -a, 0, r); } this.g.add(r);
    } else {
      const red = mat(0xd42a3c), gold = mat(0xf4c23a), blue = mat(0x3a4ab8);
      Y(blue, 0, 2.2, -0.9, 1.15, 4.2, H); Y(gold, 0, 2.2, 1.2, 1.2, 0.16, H); Y(dark, 0, 2.2, 1.26, 0.95, 0.1, H); for (const z of [0.2, -1.2, -2.6]) Y(gold, 0, 2.2, z, 1.18, 0.12, H);
      B(red, 0, 2.9, -4.3, 3.1, 3.6, 2.7); B(gold, 0, 4.8, -4.3, 3.6, 0.25, 3.2); B(dark, 0, 3.7, -2.92, 2.2, 1.0, 0.08); Y(dark, 0, 3.9, 0.5, 0.38, 1.5); Y(gold, 0, 4.7, 0.5, 0.62, 0.3); Y(gold, 0, 3.6, -1.4, 0.42, 0.7); B(red, 0, 1.05, -1.6, 2.7, 0.5, 6.4);
      for (const x of [-1.4, 1.4]) for (const z of [0.4, -1.4, -3.4, -5]) { Y(red, x, 0.75, z, 0.75, 0.3, 0, H); Y(gold, x * 1.04, 0.75, z, 0.25, 0.32, 0, H); } for (let i = -3; i <= 3; i++) B(red, i * 0.42, 0.65, 2.1 - Math.abs(i) * 0.2, 0.2, 1.1, 0.2, -0.5);
      const lm = new THREE.MeshBasicMaterial({ color: 0xfff0a0, toneMapped: false }), lamp = Y(lm, 0, 3.35, 1.35, 0.34, 0.2, H); lamp.castShadow = false; for (let i = 0; i < 8; i++) { const c = new THREE.Mesh(gunBox, new THREE.MeshBasicMaterial({ color: CONF[i % 4], toneMapped: false })); c.scale.setScalar(0.2); c.position.set(-1.6 + (i % 4) * 1.06, 4.98, i < 4 ? -2.9 : -5.7); this.g.add(c); }
    }
    this.g.add(makeShadow(4.5));
  }
  play() {} flash() {} update(dt) { if (this.spin && this.on) this.spin.rotation.x += (dt || 0) * (this.stall > 0 ? 2 : 13); }
  dispose() { scene.remove(this.g); }
}
// наряды боссов глав 5 и 6: венок, корона, клоунский колпак с носом, цилиндр. Крепятся к голове
function bossHat(b, kind) {
  let head = null; b.g.updateWorldMatrix(true, true); b.g.traverse((o) => { if (o.isBone && /Head$/.test(o.name)) head = o; }); if (!head) return;
  let top = null; head.traverse((o) => { if (/HeadTop/.test(o.name)) top = o; });
  const h = new THREE.Group(), put = (geo, col, x, y, z, sx = 1, sy = 1, sz = 1, basic) => { const q = new THREE.Mesh(geo, basic ? new THREE.MeshBasicMaterial({ color: col, toneMapped: false }) : new THREE.MeshPhongMaterial({ color: col, shininess: 40 })); q.position.set(x, y, z); q.scale.set(sx, sy, sz); q.castShadow = true; h.add(q); return q; };
  const ball = new THREE.SphereGeometry(1, 12, 8), cyl = new THREE.CylinderGeometry(1, 1, 1, 18), cone = new THREE.ConeGeometry(1, 1, 18), ring = (n, r, f) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU; f(Math.sin(a) * r, Math.cos(a) * r, i); } };
  if (kind === 'wreath') ring(10, 0.5, (x, z, i) => { put(ball, [0xe8286a, 0xff8ab8, 0xffffff][i % 3], x, 0.02, z, 0.19, 0.15, 0.19); put(ball, 0x4a9a3a, x * 1.1, -0.1, z * 1.1, 0.15, 0.07, 0.15); });
  else if (kind === 'crown') { put(cyl, 0xffc62a, 0, 0.06, 0, 0.52, 0.24, 0.52); ring(8, 0.46, (x, z, i) => { put(cone, 0xffc62a, x, 0.34, z, 0.13, 0.42, 0.13); put(ball, i % 2 ? 0xff3f6a : 0x4ac0ff, x, 0.58, z, 0.075, 0.075, 0.075, true); }); }
  else if (kind === 'clown') { put(cone, 0xff4f8a, 0, 0.55, 0, 0.42, 1.15, 0.42); for (const y of [0.25, 0.6]) put(ball, 0xffd34a, 0, y, 0.36 - y * 0.25, 0.1, 0.1, 0.1); put(ball, 0xffffff, 0, 1.18, 0, 0.17, 0.17, 0.17); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(ball, [0xff7a1a, 0xffa01a, 0xff5a1a][i], s * (0.42 + i * 0.06), 0.02 - i * 0.2, -0.05, 0.24, 0.22, 0.24); }
  else if (kind === 'top') { put(cyl, 0x1a1426, 0, 0.02, 0, 0.78, 0.07, 0.78); put(cyl, 0x1a1426, 0, 0.5, 0, 0.47, 0.95, 0.47); put(cyl, 0xd4263c, 0, 0.16, 0, 0.485, 0.2, 0.485); }
  else { put(cyl, 0xd4263c, 0, -0.06, 0, 0.5, 0.18, 0.5); put(ball, 0xffd34a, 0, -0.06, 0.48, 0.14, 0.14, 0.08, true); } // повязка силача
  const at = top || head, q = new THREE.Vector3(), r = new THREE.Quaternion(), w = new THREE.Vector3(); at.updateWorldMatrix(true, false); at.matrixWorld.decompose(q, r, w); h.scale.setScalar(1 / w.x); at.add(h); b.hat = h;
}
function spawnBoss(o) {
  const L0 = run.L, big = L0 % 5 === 0, tr = o.tr || [];
  boss = o.truck ? new Truck(o.look) : new Unit(GL[big ? 'B_Warrok' : 'B_Mutant'], big ? 5.2 : 4.2, BOSS_CLIPS);
  boss.tr = tr; boss.next = o.next || null; boss.sum = o.sum; boss.immune = false; boss.guards = []; boss.shN = 0; boss.throwT = 3; boss.slamT = 5; boss.blinkT = 5; boss.boltT = 2; boss.roseT = 2.5; boss.stall = 0; boss.part = 4;
  boss.z = o.truck ? -62 : -clamp(runStats().range + 20, 50, 74); // выходит недалеко от зоны огня, чтобы не ждать
  boss.g.position.set(0, 0, boss.z); scene.add(boss.g); if (o.hat) bossHat(boss, o.hat);
  boss.base = 'walk'; boss.play('walk', 0);
  boss.hp = boss.max = run.rec * CFG.bossHp * (o.truck ? 0.6 : big ? 1.4 : 1) * (o.k || 1) * (o.truck ? EASE(L0) : L0 < 5 ? 1 : 1 + Math.min(0.5, L0 * 0.016)) * EASE(L0) * (L0 >= 45 && big ? 0.65 : 1);
  boss.fl = 0; boss.on = true;
  boss.big = big; boss.summonT = 3; boss.chargeT = tr.includes('charge') ? (big ? 6 : 8) : 1e9; boss.wind = 0; boss.rush = 0; boss.enraged = false;
  const name = o.name || BOSS_NAMES[(run.L * 3) % BOSS_NAMES.length];
  $('bName').textContent = name; $('bossBar').classList.remove('hidden');
  boss.title = o.truck ? name[0] + name.slice(1).toLowerCase() : ''; banner((o.icon || (o.truck ? '🚛' : '💀')) + ' ' + name, o.truck ? 'взорви его до мешков' : big ? 'ГЛАВНЫЙ БОСС' : 'БОСС УРОВНЯ');
  shake = 0.6; sfx.roar(); haptic('heavy');
}
// на уровнях с задачками ворота приезжают и во время боя с боссом: верный ответ бьёт по нему
function bossGates(dt) {
  const a = run.lv.boss && run.lv.boss.gates; if (!a || !boss || !boss.on || gates.some((g) => g.on && !g.used && !g.side)) return;
  if ((run.bgT -= dt) <= 0) { run.bgT = 2.5; spawnGatesPattern(a[run.bgI++ % a.length]); }
}
function bossPack(n, type) { // стая от босса
  const hp0 = run.rec * CFG.zombieHp * Math.min(1, run.lv.k) * HARD(run.L) * 0.8, sp = 3.4 + Math.min(1.2, run.L * 0.04), out = [];
  for (let i = 0; i < n; i++) {
    const t = type !== undefined ? type : Math.random() < 0.4 ? 1 : 0, T = ZT[t], special = t > 1;
    const z = spawnZombie(clamp(boss.g.position.x + (Math.random() - 0.5) * 5, -R + 0.5, R - 0.5), boss.z + 1 + Math.random() * 2, t, hp0 * (0.8 + Math.random() * 0.5) * (special ? T.hp : 1), sp * (special ? T.spd : 1), Math.round(12 * Math.pow(1.04, run.L - 1)));
    if (z) { z.stop = -18; out.push(z); }
  }
  return out;
}
function updateBoss(dt) {
  for (const b of corpses) b.update(dt);
  if (!boss) return;
  if (!boss.on) { boss.update(dt); return; }
  const X = boss.g.position;
  if (run.state === 'fight') {
    const L = run.L, has = (k) => boss.tr.includes(k), rage = boss.enraged ? 1.5 : 1, cold = run.freeze > 0 ? 0.25 : 1, bd = dt * cold;
    if (boss.truck) {
      // грузовик: каждые 20% прочности отваливается кусок, он глохнет на пару секунд, а из кузова лезут зомби
      const part = Math.floor((boss.hp / boss.max) * 5);
      if (part < boss.part) { boss.part = part; boss.stall = 1.7; shake = 0.5; sfx.boom(); for (let i = 0; i < 3; i++) puff(X.x + (Math.random() - 0.5) * 3, 1.5, boss.z + 1, 2.6); burst(X.x, 2, boss.z + 2, 0xffa040, 26, 9); floater('ЗАГЛОХ!', X.x, 5, boss.z, 'big'); bossPack(4 + Math.floor(L / 8), 1); }
      boss.summonT -= dt; if (boss.summonT <= 0) { boss.summonT = 5; bossPack(3 + Math.floor(L / 8)); }
      if (boss.stall > 0) boss.stall -= dt; else boss.z += (boss.z > -14 ? 1.15 : 2.1) * bd;
      X.y = Math.abs(Math.sin(run.t * 14)) * (boss.stall > 0 ? 0.02 : 0.05); if (Math.random() < 0.15) puff(X.x + 1.4, 3.6, boss.z - 5, 1);
      if (boss.z >= -3.2) { shake = 1; sfx.boom(); for (let i = 0; i < 6; i++) burst((i - 2.5) * 1.3, 1, -1, 0xc2ab7c, 10, 9); squad.length = 0; lose((boss.look ? boss.title + ': рубеж снесён.' : 'Грузовик снёс рубеж.') + ' Бей без остановки, а зомби оставь отряду.'); }
    } else {
      // ярость на половине здоровья
      if (!boss.enraged && boss.hp < boss.max * 0.5) {
        boss.enraged = true; banner('🔥 ЯРОСТЬ!', 'босс стал быстрее и злее'); sfx.roar(); shake = 0.6; haptic('heavy');
        burst(X.x, 3, boss.z, 0xff3a2a, 30, 9);
      }
      // призыв стаи
      if (has('summon')) {
        boss.summonT -= bd;
        if (boss.summonT <= 0 && boss.z < -6) {
          boss.summonT = (boss.big ? 4 : 6) / rage; const boom = has('boom'), sp = boom ? 4 : boss.sum;
          bossPack((boom ? 2 : sp !== undefined ? 2 : 3) + (sp !== undefined ? Math.floor(L / 9) : L > 40 ? 4 : Math.floor(L / 5)) + (boss.enraged ? 2 : 0), sp); // с 41-го стая меньше: иначе она закрывает босса целиком
          floater('ПРИЗЫВ!', X.x, 6, boss.z, 'r'); sfx.roar();
        }
      }
      // щит: на 75, 50 и 25% зовёт охрану и становится неуязвим, пока она жива
      if (has('shield')) {
        if (!boss.immune && boss.shN < 3 && boss.hp < boss.max * (0.75 - boss.shN * 0.25)) { boss.shN++; boss.guards = bossPack(2 + boss.shN, 6); if (boss.guards.length) { boss.immune = true; banner('🛡 ЩИТ!', 'убей охрану — щит пропадёт'); sfx.unlock(); } }
        if (boss.immune && !boss.guards.some((z) => z.on && !z.dying && z.type === 6)) { boss.immune = false; floater('ЩИТ УПАЛ!', X.x, 6, boss.z, 'big'); sfx.crate(); burst(X.x, 3, boss.z, 0x7cc4ff, 34, 9); }
      }
      // цветы-лекари: пока целы, босс лечится; герой должен отвлечься и сломать их
      if (has('heal') && boss.z < -7) {
        boss.roseT -= bd; const ro = barrels.filter((c) => c.on && c.kind === 'rose');
        if (boss.roseT <= 0) { boss.roseT = 9 / rage; if (ro.length < 2) { const s0 = Math.random() < 0.5 ? -1 : 1; for (let i = ro.length; i < 2; i++) { const s = i ? -s0 : s0; spawnBarrel('rose', s * (1.5 + Math.random() * 1.3), -11 - Math.random() * 5); } floater('🌹 ЦВЕТЫ ЕГО ЛЕЧАТ!', 0, 4.5, -12, 'r'); sfx.no(); } }
        for (const c of ro) { boss.hp = Math.min(boss.max, boss.hp + boss.max * 0.009 * bd); if (Math.random() < dt * 5) zap(c.x, 1.8, c.z, X.x, 2.6, boss.z, 0x6aff7a, 0.07, 0.25); }
        if (ro.length && thr('heal', 900)) floater('+❤', X.x, 5.5, boss.z, 'g');
      }
      // камни по месту, где стоит Полинка
      if (has('throw') && boss.z < -5) { boss.throwT -= bd; if (boss.throwT <= 0) { boss.throwT = (boss.big ? 3 : 3.8) / rage; for (let i = 0; i < (boss.enraged ? 2 : 1); i++) strike({ x: clamp(heroX + (i ? (heroX > 0 ? -2.7 : 2.7) : 0), -3.4, 3.4), z: 0, r: 1.3, t: 1.4, dmg: 0.16, kind: 'rock', fx: X.x, fy: 4.5, fz: boss.z }); } }
      // град: вся ширина под ударом, кроме одного места
      if (has('slam') && boss.z < -5) { boss.slamT -= bd; if (boss.slamT <= 0) { boss.slamT = 9 / rage; const safe = Math.floor(Math.random() * 4); floater('НАЙДИ БЕЗОПАСНОЕ МЕСТО!', 0, 4, -4, 'big'); for (let i = 0; i < 4; i++) if (i !== safe) strike({ x: -3.15 + i * 2.1, z: 0, r: 1.05, t: 1.9, dmg: 0.2, kind: 'rock', fx: X.x, fy: 5, fz: boss.z }); } }
      if (has('storm')) { boss.boltT -= bd; if (boss.boltT <= 0) { boss.boltT = 2.4; strike({ x: (Math.random() * 2 - 1) * 3, z: Math.random() < 0.5 ? 0 : -6 - Math.random() * 14, r: 1.6, t: 1.5, dmg: 0.2, kind: 'bolt' }); } }
      // призрак: исчезает и появляется ближе, в другом месте
      if (has('blink') && boss.wind <= 0 && boss.rush <= 0 && boss.z < -9) { boss.blinkT -= bd; if (boss.blinkT <= 0) { boss.blinkT = 4.6 / rage; for (let i = 0; i < 3; i++) puff(X.x, 1.5 + i, boss.z, 3); burst(X.x, 2.5, boss.z, 0x9a6cff, 24, 8); X.x = (X.x > 0 ? -1 : 1) * (0.8 + Math.random() * 1.6); boss.z = Math.min(-9, boss.z + 2.5); burst(X.x, 2.5, boss.z, 0x9a6cff, 24, 8); floater('?!', X.x, 6, boss.z, 'big'); tone(900, 0.3, 'sine', 0.08, 200); } }
      if (has('strafe') && boss.wind <= 0 && boss.rush <= 0 && boss.z < -3) X.x += clamp(Math.sin(run.t * 0.85) * 2.5 - X.x, -3 * bd, 3 * bd);
      // рывок: замах (замирает и краснеет) → бросок вперёд
      if (boss.wind > 0) {
        boss.wind -= bd; shake = Math.max(shake, 0.15);
        if (boss.wind <= 0) { boss.rush = 0.9; sfx.roar(); }
      } else if (boss.rush > 0) {
        boss.rush -= bd; boss.z = Math.min(-2.6, boss.z + CFG.bossSpeed * 5 * bd);
        if (Math.random() < 0.6) burst(X.x + (Math.random() - 0.5) * 3, 0.3, boss.z + 1, 0x6b5a48, 2, 4);
      } else {
        boss.chargeT -= bd;
        if (boss.chargeT <= 0 && boss.z < -10) {
          boss.chargeT = (boss.big ? 6 : 8) / rage; boss.wind = 0.9;
          floater('⚠ РЫВОК!', X.x, 6.5, boss.z, 'big'); haptic('medium');
        } else if (boss.z < -2.6) boss.z += CFG.bossSpeed * rage * (boss.z > -30 ? 0.6 : 1) * (boss.immune ? 0.4 : 1) * bd;
      }
      if (boss.z >= -2.6) {
        boss.wind = 0; boss.rush = 0;
        if (boss.base !== 'punch') { boss.base = 'punch'; boss.play('punch', 0.2); }
        if (run.freeze <= 0 && thr('bhit', boss.enraged ? 700 : 950)) {
          const a = killSoldier(), b = killSoldier(); // удар убивает двоих бойцов
          if (!a && !b) { run.hp -= run.maxHp * 0.27; shake = 0.45; sfx.hurt(); haptic('heavy'); if (run.hp <= 0) lose(); }
          else { shake = 0.3; sfx.hurt(); }
        }
      }
    }
  }
  if (!boss || !boss.on) return;
  X.z = boss.z; boss.fl -= dt;
  bubble.visible = boss.immune; if (boss.immune) { bubble.position.set(X.x, 2.6, boss.z); bubble.scale.setScalar(3.1 + Math.sin(envT * 5) * 0.12); }
  const red = (boss.enraged ? 0.22 : 0) + (boss.wind > 0 ? 0.35 + Math.sin(run.t * 40) * 0.2 : 0), wht = boss.fl > 0 ? 0.35 : 0, ice = run.freeze > 0 ? 0.5 : 0;
  for (const m of boss.mats) m.emissive.setRGB(wht + red, wht + ice * 0.4, wht + ice);
  setW('bHp', boss.hp / boss.max); setTxt('bHpTxt', fmt(Math.max(0, boss.hp)));
  boss.update(dt * (run.freeze > 0 ? 0.2 : 1));
}

// ---------------------------------------------------------------- Состояние игры
let mode = 'loading', run = null, heroX = 0, heroTX = 0, camT = 0, shake = 0, flashT = 0, previewId = null;
const keys = { l: false, r: false };
// ---- сцена победы: город замирает, герой прыгает в кадр и радуется, рядом его отряд
let vic = null; const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vD = new THREE.Vector3(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qC = new THREE.Quaternion();
function aimBone(b, c, x, y, z) { // поворачиваем кость так, чтобы она смотрела в нужную сторону
  b.getWorldPosition(vA); c.getWorldPosition(vB).sub(vA).normalize(); qA.setFromUnitVectors(vB, vD.set(x, y, z).normalize());
  b.getWorldQuaternion(qB).premultiply(qA); b.parent.getWorldQuaternion(qC).invert(); b.quaternion.copy(qC.multiply(qB)); b.updateMatrixWorld(true);
}
function cheer(u) { // руки вверх: правая с оружием, левая машет
  if (!u.arms) { u.arms = {}; u.model.traverse((o) => { const m = o.isBone && /(Right|Left)(Arm|ForeArm|Hand)$/.exec(o.name); if (m) u.arms[m[1] + m[2]] = o; }); }
  const a = u.arms, s = Math.sin(vic.t * 7 + (u === pal ? 1.6 : 0)) * 0.16; if (!a.RightHand || !a.LeftHand || !a.RightForeArm || !a.LeftForeArm) return; u.g.updateMatrixWorld(true);
  aimBone(a.RightArm, a.RightForeArm, -0.62, 0.8 + s, 0.12); aimBone(a.RightForeArm, a.RightHand, -0.12, 1, 0.12); aimBone(a.LeftArm, a.LeftForeArm, 0.72, 0.62 - s, 0.15); aimBone(a.LeftForeArm, a.LeftHand, 0.3 + s * 2, 1, 0.12);
}
function rayImg() { // лучи за надписью рисуем один раз: дальше картинка просто крутится и не грузит телефон
  const el = $('result'); if (el.dataset.ray) return; el.dataset.ray = 1; const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), g = x.createRadialGradient(256, 256, 20, 256, 256, 225);
  g.addColorStop(0, 'rgba(255,222,110,.55)'); g.addColorStop(1, 'rgba(255,222,110,0)'); x.fillStyle = g; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; x.beginPath(); x.moveTo(256, 256); x.arc(256, 256, 256, a, a + 0.16); x.closePath(); x.fill(); } el.style.setProperty('--ray', `url(${c.toDataURL()})`);
}
function vicStart() {
  rayImg();
  const roles = squad.slice(0, 8).map((q) => q.role); clearWorld(); for (const p of env.toxic) { p.on = false; p.m.visible = false; } heroX = heroTX = 0; camT = 0; env.podium.visible = true;
  roles.forEach((role, i) => { const k = i >> 1; squad.push({ x: (i % 2 ? 1 : -1) * (1.25 + k * 0.42 + (pal ? 0.35 : 0)), z: -1.1 - k * 1.15, shotT: 0, ph: Math.random(), role }); });
  vic = { t: 0, land: false, pop: 0.9 }; for (const u of both()) { u.base = 'idle'; u.play('idle', 0); u.pose = cheer; }
}
function vicUpdate(dt) {
  vic.t += dt;
  if (!vic.land && vic.t > 0.42) { vic.land = true; shake = 0.28; noise(0.18, 0.2, 500, 1); haptic('heavy'); for (const u of both()) burst(sideX(u), 0.35, 0.2, 0xffe9b0, 16, 4, 9, 0.6, 1.4); }
  if (vic.t > vic.pop && vic.t < 4.2) { vic.pop += 0.42; const s = Math.random() < 0.5 ? -1 : 1; for (let i = 0; i < 3; i++) burst(s * (0.9 + Math.random() * 0.5), 2 + Math.random() * 0.8, -0.4, CONF[(Math.random() * CONF.length) | 0], 9, 4.5, 6, 1.3, 1.3); }
  renderCrowds();
}
const vicY = (u) => { const t = vic.t; if (t < 0.42) return 4.6 * (1 - (t / 0.42) ** 2); const q = t - 0.42 - (u === pal ? 0.18 : 0); return q < 0 ? 0 : Math.abs(Math.sin(q * 5.2)) * (q < 3.6 ? 0.3 : 0.07); };
function clearWorld() {
  vic = null; for (const u of both()) u.pose = null;
  for (const z of zs) z.on = false; zActive = 0;
  for (const b of bs) if (b.on) { b.on = false; bMesh.setMatrixAt(b.i, ZERO); }
  bMesh.instanceMatrix.needsUpdate = true;
  for (const g of gates) { g.on = false; g.g.visible = false; } aura.visible = dome.visible = false;
  for (const c of barrels) { c.on = false; c.g.visible = false; } bees.length = 0; beeIM.count = 0;
  if (boss) { boss.dispose(); boss = null; } holeG.visible = metG.visible = false; if (run) run.hole = run.met = null; for (const a of zaps) if (a.t > 0) a.t = 1e-6; // старые лучи гаснут сразу
  for (const b of corpses) b.dispose(); corpses.length = 0; bubble.visible = false;
  for (const s of strikes) { s.on = false; s.g.visible = s.ball.visible = false; } for (const c of cars) { c.on = false; c.g.visible = c.lane.visible = false; } for (const c of civs) c.on = false; boltMesh.visible = false;
  squad.length = 0; dyingSq.length = 0; recruitsVis.length = 0;
  flMesh.count = 0; flashSprite.visible = boomSprite.visible = false; muzzleLight.intensity = boomLight.intensity = 0; boomT = flashT = boltT = 0; shake = 0;
  $('toast').className = ''; $('banner').className = ''; $('dmg').style.opacity = 0; // иначе старая надпись проигралась бы ещё раз
  if (SQ) renderCrowds();
}
const curW = () => (run.wp ? WP[run.wp] : WEAPONS[run.tier]);
function runStats() {
  const w = curW(), base = wDps(S.upg.weapon), wd = run.wp ? (w.k * base) / w.rate / (w.multi || 1) : w.dmg, rage = run.rageT > 0, B = run.buffs, fk = (B.fire > 0 ? 1.8 : 1) * (B.slow > 0 ? 0.55 : 1) * (1 + (run.gun === 'confetti' ? run.gv : 0));
  const raw = baseRate(S.upg.rate) * w.rate * (1 + hb('rate')) * clamp(1 + CFG.gateBonusStep * run.fire, 0.35, 2.5) * (rage ? 2 : 1) * fk;
  return {
    rate: Math.min(25, raw),
    dmg: baseDmg(S.upg.dmg) * wd * (1 + hb('dmg')) * (1 + gunDmg(gunOn(), gunS())) * clamp(1 + CFG.gateBonusStep * run.pow, 0.35, 2.5) * run.mul * (rage ? 1.3 : 1) * (B.dmg > 0 ? 2 : 1) * (fk > 1 && raw > 25 ? Math.min(fk, raw / 25) : 1), // скорострельность упёрлась в потолок — усиление уходит в урон
    range: w.range * (1 + hb('range')),
    spread: w.spread,
  };
}
const EXP_STEPS = [8, 20, 36, 56, 80, 110, 145, 185, 230, 280, 340, 400];
// в режиме разработчика подгоняем прокачку под уровень, чтобы любой можно было сразу пройти
let devL = 0;
function devFit(L) {
  if (!DEV || L === devL) return;
  devL = L; const U = S.upg;
  U.weapon = L < 6 ? 0 : L < 14 ? 1 : L < 24 ? 2 : 3; U.squad = Math.min(8, Math.floor(L / 4)); U.hp = Math.min(40, Math.floor(L * 1.1)); U.dmg = U.rate = 0;
  while (powerBase() < recShow(L) && U.dmg + U.rate < 120) { if (U.dmg <= U.rate) U.dmg++; else U.rate++; }
}
function startLevel(L) {
  S.pend = null;
  devFit(L);
  audio();
  clearWorld(); applyLoc(L);
  const hp = Math.round(baseHp(S.upg.hp) * (1 + hb('hp'))), lv = levelOf(L);
  run = {
    L, lv, t: 0, ev: buildLevel(lv), evi: 0, fire: 0, pow: 0, mul: 1, multi: 1, tier: S.upg.weapon, seen: {}, lastG: -9, fillT: 0, wp: lv.wp || '', abil: lv.abil || '', goal: { have: 0, miss: 0, total: 0, ...lv.goal }, freeze: 0, rageT: 0, richT: 0, why: '', buffs: {}, shieldN: 0, bgT: 2, bgI: 0,
    maxHp: hp, hp, kills: 0, shotT: 0, state: 'fight', end: 0, lastDmg: 10, exp: 0, elv: 0,
    rec: recPower(L), r: rng(L * 7919 + 101), killCoin: killCoinAt(L),
    feats: featsOf(L), air: 0, bombs: [], gun: S.gun, gv: S.gun ? gunOn().v(gunS()) : 0, charge: 0, bossD: 0, gunN: 0, gunT: 0, shotN: 0, hole: null, bossDot: 0, gateN: 0, combo: 0, comboT: 0, maxCombo: 0, bonus: 0, elite: null, recruits: 0,
  };
  run.bossT = run.ev[run.ev.length - 1].t;
  if (run.goal.t === 'quiz') run.goal.total = run.ev.filter((e) => e.c === 'G' && SPEC[e.arg] && !['buff', 'light', 'expr'].includes(e.arg)).length;
  else if (run.goal.t !== 'boss' && run.goal.t !== 'hold') { const c = run.goal.t === 'save' ? 'N' : { 9: 'P', 10: 'H', 12: 'A', 20: 'F' }[run.goal.z]; run.goal.total = run.ev.reduce((a, e) => a + (e.c === c ? e.n : 0), 0); }
  if (run.wp) { run.multi = WP[run.wp].multi || 1; run.tier = WP[run.wp].tier; }
  if (lv.f.includes('solo')) run.mul = 1.7; // одна за всех: бьёт сильнее
  // особенности уровня
  const F = run.feats;
  setLane(F.includes('side'));
  heroMax = F.includes('side') ? SL_X + 0.9 : CFG.heroLimit;
  setMood(F);
  for (const p of env.toxic) { p.on = false; p.m.visible = false; }
  $('btnAir').classList.toggle('hidden', !run.abil);
  if (run.abil) { const a = ABIL[run.abil]; $('btnAir').querySelector('span').textContent = a.icon; $('btnAir').querySelector('b').textContent = a.name; }
  const me = run; setTimeout(() => { if (run === me && mode === 'play') banner(lv.icon + ' ' + lv.n.toUpperCase(), lv.tip); }, 500);
  mode = 'play';
  previewId = null;
  syncHero();
  bMesh.material = run.gun || run.wp === 'rocket' ? bMat1 : bMat0;
  heroX = heroTX = 0; for (const u of both()) { u.dead = false; u.base = 'fire'; u.play('fire', 0.2); u.setGun(run.tier); u.g.position.set(sideX(u), 0, 0); }
  const duo = S.team === 'duo'; run.duo = duo; run.lv10 = duo ? loveLv(S.love.xp) : 0; run.volT = 7; run.shooter = hero; // lv10 — уровень сердечка от 1 до 10, в одиночку 0
  $('hbLv').innerHTML = duo ? heartSVG(loveFill(S.love.xp), 26, run.lv10) : '';
  addSoldiers(S.upg.squad, 0, 3);
  env.podium.visible = false;
  setRangeLine(); if (run.gun) gunImg(run.gun);
  show('hud'); show('heroBar'); hide('menu'); hide('result'); hide('pause'); closePanel();
  $('bossBar').classList.add('hidden'); $('hint').classList.remove('hidden');
  $('hLevel').textContent = 'Ур. ' + L;
  hudCache = {}; $('quiz').classList.add('hidden'); $('buffs').innerHTML = '';
}
function airStrike() {
  if (!run || mode !== 'play' || run.air < 1 || run.state !== 'fight') return;
  run.air = 0;
  if (run.abil === 'freeze') { run.freeze = 5; banner('❄️ ЗАМОРОЗКА!', 'пять секунд никто не дойдёт'); tone(1800, 0.6, 'sine', 0.1, 300); haptic('heavy'); for (let i = 0; i < 14; i++) burst((Math.random() * 2 - 1) * R, 0.5 + Math.random(), -4 - Math.random() * 40, 0xbfe9ff, 5, 5, 6, 0.9); return; }
  if (run.abil === 'rage') { run.rageT = 7; banner('⚡ ЯРОСТЬ!', 'семь секунд двойного огня'); sfx.lvl(); haptic('heavy'); burst(heroX, 1.5, 0, 0xffe14d, 40, 9); return; }
  banner('💣 АВИАУДАР!', ''); sfx.roar(); haptic('heavy');
  for (let i = 0; i < 8; i++) run.bombs.push({ t: 0.35 + i * 0.16, x: (Math.random() * 2 - 1) * (R - 0.8), z: -8 - i * 5 - Math.random() * 3 });
}
function setRangeLine() { const st = runStats(); env.range.position.z = -1.1 - st.range; env.range.visible = true; }
function shieldHit() { run.shieldN--; sfx.tick(); burst(heroX, 1.4, -0.8, 0xa8dcff, 8, 6); if (!run.shieldN) floater('ЩИТ ПРОПАЛ', heroX, 3, 0, 'r'); }
function hurt(d) {
  if (run.state !== 'fight') return;
  if (run.shieldN > 0) { shieldHit(); return; }
  run.hp -= d; shake = 0.35;
  const el = $('dmg'); el.style.opacity = 1; setTimeout(() => (el.style.opacity = 0), 120);
  sfx.hurt(); haptic('medium');
  if (run.hp <= 0) lose(); else playAll('hit', 0.05, true);
}
function gainExp(n) {
  run.exp += n;
  const need = EXP_STEPS[Math.min(run.elv, EXP_STEPS.length - 1)] * (1 + Math.floor(run.elv / EXP_STEPS.length));
  if (run.exp >= need && run.state === 'fight') {
    run.exp -= need; run.elv++;
    const kind = run.elv % 3;
    let txt;
    if (kind === 1 && run.feats.includes('solo')) { run.pow += 3; txt = '+3 💥 УРОН'; }
    else if (kind === 1) { txt = addSoldiers(1, heroX, 0.5) ? '+1 👥 БОЕЦ' : fullSquad(); }
    else if (kind === 2) { run.pow += 3; txt = '+3 💥 УРОН'; }
    else { run.fire += 3; txt = '+3 ⚡ ОГОНЬ'; }
    floater('LEVEL UP!', heroX, 3.2, 0, 'big');
    toast(txt, 'gold'); sfx.lvl();
    burst(heroX, 1.5, 0, 0xffd34a, 24, 7);
  }
}
// ---------------------------------------------------------------- Эффекты пушек из магазина (срабатывают только от пуль Полинки)
function hurtZ(z, d) { if (z.sh > 0) { z.sh -= d; return false; } z.hp -= d; if (z.hp > 0) return false; killZombie(z, true); return true; }
function hurtBoss(d) { if (!boss || !boss.on || boss.immune) return; boss.hp -= d; boss.fl = 0.05; if (boss.hp <= 0) bossDie(); }
function nearZ(x, z, rad, n, skip) { // ближайшие n зомби в радиусе
  const a = []; for (const q of zs) { if (!q.on || q.dying || q === skip) continue; const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < rad * rad) a.push([d, q]); }
  return a.sort((p, q) => p[0] - q[0]).slice(0, n).map((p) => p[1]);
}
const holeG = new THREE.Group(); holeG.visible = false; scene.add(holeG);
holeG.add(new THREE.Mesh(new THREE.SphereGeometry(0.8, 20, 14), new THREE.MeshBasicMaterial({ color: 0x05010a, fog: false })));
for (const [r, c, a] of [[1.25, 0xc07aff, 1.25], [1.6, 0xff7ad0, 1.5], [1.0, 0x7a5cff, 0.9]]) { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 6, 40), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.rotation.x = a; holeG.add(m); }
const HOLE_R = 4.6;
const metG = new THREE.Group(); metG.visible = false; scene.add(metG); // метеор: раскалённый камень
metG.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), new THREE.MeshBasicMaterial({ color: 0xff8a2a, toneMapped: false, fog: false })), new THREE.Mesh(new THREE.DodecahedronGeometry(0.82, 0), new THREE.MeshBasicMaterial({ color: 0x3a2620, fog: false, wireframe: true })), new THREE.Mesh(new THREE.OctahedronGeometry(0.86, 0), new THREE.MeshBasicMaterial({ color: 0x4a3028, fog: false })));
const RAINBOW = [0xff4a5e, 0xff9a3a, 0xffe14a, 0x6adf5a, 0x4ab8ff, 0xa86aff];
// общий взрыв: доля накопленного урона делится на всех, кто рядом, поэтому в толпе он не разгоняется
function gunBlast(near, bossIn, k) { const n = near.length + (bossIn ? 1 : 0); if (!n) return; const d = (run.charge * k) / n; run.charge = 0; for (const q of near) { q.flash = 0.06; hurtZ(q, d); } if (bossIn) hurtBoss(d); }
const bossNear = (z, r) => !!(boss && boss.on && Math.abs(boss.z - z) < r);
// dmg — урон самой пули: вся прибавка считается от него, поэтому в толпе она не разгоняется сверх задуманного
function addDot(q, d, t, green) { q.dotT = t; q.dotD += d; q.dotC = green; }
function gunHit(z, x, hz, dmg) { // z — зомби или null, если попали в босса
  const id = run.gun, v = run.gv; run.charge += dmg;
  if (id === 'ice') { if (z) { z.slowT = 1.3; if (Math.random() < 0.15) burst(x, 1.3, hz, 0xbfe9ff, 2, 3); } }
  else if (id === 'toxic') { if (z) { if (z.on && !z.dying) addDot(z, dmg * v, 2.5, 1); } else { run.bossDot = 2.5; run.bossD += dmg * v; } }
  else if (id === 'dragon') { if (z) { const a = nearZ(z.x, z.z, 2, 3); for (const q of a) { addDot(q, (dmg * v) / a.length, 2, 0); q.burn = Math.max(q.burn, 0.5); } } else { run.bossDot = 2; run.bossD += dmg * v; } }
  else if (id === 'ricochet') {
    if (++run.gunN % 3) return; const q = nearZ(x, hz, 6, 1, z)[0]; if (!q) return;
    zap(x, 1.3, hz, q.x, 1.2, q.z, GUN_COL.ricochet, 0.09); burst(q.x, 1.3, q.z, 0xffc04a, 2, 4); q.flash = 0.05; hurtZ(q, dmg * v);
  } else if (id === 'tesla') {
    if (run.t < run.gunT) return; run.gunT = run.t + 0.6; const d = (run.charge * v) / 3; run.charge = 0; let px = x, pz = hz;
    for (const q of nearZ(x, hz, 6.5, 3, z)) { bolt(px, 1.5, pz, q.x, 1.3, q.z, GUN_COL.tesla); px = q.x; pz = q.z; q.flash = 0.06; burst(q.x, 1.3, q.z, 0xcfe0ff, 3, 5); hurtZ(q, d); }
    if (boss && boss.on && Math.abs(boss.z - hz) < 7) { bolt(x, 1.5, hz, boss.g.position.x, 3, boss.z, GUN_COL.tesla); hurtBoss(d * 3); }
    if (thr('tesla', 300)) noise(0.08, 0.05, 4200, 3);
  } else if (id === 'soap') {
    if (!z || !z.on || z.dying || run.t < run.gunT) return; run.gunT = run.t + 1; z.pushT = 0.4; z.pushD = v * (z.type === 2 || z.type === 5 ? 0.5 : 1); burst(z.x, 1.2, z.z, 0xbff4ff, 9, 3, -3, 0.9, 1.7); burst(z.x, 1.4, z.z, 0xffb8e6, 4, 3, -3, 0.9, 1.4); if (thr('soap', 300)) tone(620, 0.14, 'sine', 0.05, 980);
  } else if (id === 'pumpkin') {
    if (run.t < run.gunT) return; run.gunT = run.t + 1.5; for (const [c, n] of [[0xff8c1a, 14], [0xffe04a, 6], [0x6adf5a, 5]]) burst(x, 1.3, hz, c, n, 8, 12, 0.7, 1.7); puff(x, 1.2, hz, 1.6); if (thr('pump', 300)) noise(0.16, 0.12, 420, 1);
    gunBlast(nearZ(x, hz, 3, 6), bossNear(hz, 3), v);
  } else if (id === 'disco') {
    if (run.t < run.gunT) return; run.gunT = run.t + 6; let n = 0; for (const q of zs) if (q.on && !q.dying && q.z > -48) { q.danceT = v * (q.type === 2 || q.type === 5 ? 0.5 : 1); n++; if (n % 3 === 0) burst(q.x, 2, q.z, CONF[n % 4], 4, 5, 6, 0.8, 1.3); }
    if (!n) return; floater('🕺 ДИСКО!', 0, 4, -10, 'big'); [392, 494, 587, 784].forEach((f, i) => tone(f, 0.1 + i * 0.09, 'square', 0.035)); haptic('light');
  } else if (id === 'meteor') {
    if (run.met || run.t < run.gunT || hz > -5) return; run.gunT = run.t + 5; run.met = { x: clamp(x, -2.4, 2.4), z: hz - 0.6, t: 0.7 }; tone(900, 0.7, 'sawtooth', 0.04, 160);
  } else if (id === 'unicorn') {
    if (run.t < run.gunT) return; run.gunT = run.t + v; RAINBOW.forEach((c, i) => { const q = (i - 2.5) * 0.62; zap(heroX + (i - 2.5) * 0.12, 1.5, -1, q, 1.1, -24, c, 0.34, 0.7); zap(q, 1.1, -24, q, 1.1, -46, c, 0.34, 0.7); burst(q, 1.6, -10 - i * 4, c, 6, 7, 6, 0.9, 1.5); });
    floater('🦄 РАДУГА!', 0, 4, -9, 'big'); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12 + i * 0.1, 'triangle', 0.06)); haptic('medium'); run.hp = Math.min(run.maxHp, run.hp + run.maxHp * 0.05);
    gunBlast(zs.filter((q) => q.on && !q.dying && q.z > -46), bossNear(-23, 23), 0.2);
  } else if (id === 'hole') {
    if (run.hole || run.t < run.gunT || hz > -7) return; run.gunT = run.t + v; run.hole = { x: clamp(x, -2.2, 2.2), z: hz - 1, t: 1.5 }; tone(120, 1.4, 'sine', 0.14, 420); floater('🌀 ЧЁРНАЯ ДЫРА', run.hole.x, 4, run.hole.z, 'big');
  }
}
function updateGunFx(dt) {
  if (run.bossDot > 0) { run.bossDot -= dt; if (boss && boss.on && run.state === 'fight') { const X = boss.g.position; if (Math.random() < 0.3) { if (run.gun === 'dragon') fire(X.x + (Math.random() - 0.5) * 1.5, 1 + Math.random() * 2, boss.z + 0.8, 1); else burst(X.x, 3, boss.z + 1, 0x8cff4a, 1, 3, -2); } const d = run.bossD * Math.min(1, dt / Math.max(dt, run.bossDot)); run.bossD -= d; hurtBoss(d); } }
  const m = run.met; metG.visible = !!m;
  if (m) { // метеор летит наискосок и падает в толпу
    m.t -= dt; const k = Math.max(0, m.t) / 0.7; metG.position.set(m.x + k * 7, 0.6 + k * 15, m.z - k * 9); metG.rotation.set(run.t * 7, run.t * 5, 0); fire(metG.position.x, metG.position.y, metG.position.z, 3);
    if (m.t <= 0) { run.met = null; metG.visible = false; boomT = 0.35; boomSprite.position.set(m.x, 1.5, m.z); boomLight.position.set(m.x, 2, m.z); sfx.boom(); shake = Math.max(shake, 0.4); haptic('medium'); for (const c of [0xff6a1a, 0xffd24a, 0x5a4038]) burst(m.x, 1, m.z, c, 16, 10, 10, 0.9, 1.8); for (let i = 0; i < 7; i++) fire(m.x + (Math.random() - 0.5) * 4, 0.3, m.z + (Math.random() - 0.5) * 4, 2); puff(m.x, 1, m.z, 3); if (run.state === 'fight') gunBlast(nearZ(m.x, m.z, 4, 99), bossNear(m.z, 6), run.gv); }
  }
  const o = run.hole; holeG.visible = !!o; if (!o) return;
  o.t -= dt; const k = clamp((1.5 - o.t) * 4, 0, 1) * clamp(o.t * 5, 0.15, 1); holeG.position.set(o.x, 1.5, o.z); holeG.scale.setScalar(k * (1 + Math.sin(run.t * 20) * 0.05)); for (let i = 1; i < 4; i++) holeG.children[i].rotation.z += dt * (6 + i * 3);
  if (Math.random() < 0.6) { const a = Math.random() * 6.3; zap(o.x + Math.cos(a) * 3.4, 0.4 + Math.random() * 2, o.z + Math.sin(a) * 3.4, o.x + Math.cos(a) * 1.4, 1.5, o.z + Math.sin(a) * 1.4, 0xb67aff, 0.05, 0.2); }
  for (const z of zs) { if (!z.on || z.dying) continue; const dx = o.x - z.x, dz = o.z - z.z, d = Math.hypot(dx, dz); if (d > HOLE_R || d < 0.3) continue; const s = Math.min(d, (z.type === 5 || z.type === 2 ? 3 : 7) * dt) / d; z.x += dx * s; z.z += dz * s; }
  if (o.t > 0) return;
  run.hole = null; holeG.visible = false; const near = nearZ(o.x, o.z, HOLE_R, 99), bossIn = boss && boss.on && Math.abs(boss.z - o.z) < 6, d = (run.charge * 0.2) / Math.max(1, near.length + (bossIn ? 1 : 0)); run.charge = 0;
  boomT = 0.35; boomSprite.position.set(o.x, 1.5, o.z); boomLight.position.set(o.x, 2, o.z); sfx.boom(); shake = Math.max(shake, 0.4); haptic('medium');
  for (const c of [0xc07aff, 0xff7ad0, 0xffffff]) burst(o.x, 1.4, o.z, c, 16, 11, 8, 0.8, 1.6);
  if (run.state !== 'fight') return;
  for (const z of near) { z.flash = 0.06; hurtZ(z, d); } if (bossIn) hurtBoss(d);
}
const CONF = [0xff4fc0, 0xffd21f, 0x2fb4ff, 0x5fe83a];
const GUN_COL = Object.fromEntries(GUNS.map((w) => [w.id, w.col]));
function killZombie(z, byPlayer) {
  const s = ZT[z.type].s;
  burst(z.x, 1.3 * s, z.z, 0xffe14d, 4, 6); // весёлые искры
  burst(z.x, 1.1 * s, z.z, 0x9a1c1c, 5, 5);
  z.dying = true; z.dt = 0;
  if (byPlayer) {
    if (run.gun === 'confetti') for (const c of [0xff5fb8, 0xffe14a, 0x5ad1ff, 0x8dff6a]) burst(z.x, 1.5 * s, z.z, c, 3, 6, 7, 0.9, 1.3);
    run.kills++; sfx.kill(); track('kill', 1); gainExp(z.type === 5 ? 12 : z.type === 2 ? 4 : 1);
    run.combo++; run.comboT = 1.5; run.maxCombo = Math.max(run.maxCombo, run.combo); if (z.rich || run.richT > 0) run.bonus += run.killCoin;
    if (run.gun === 'vamp' && run.kills % 10 === 0 && run.hp < run.maxHp && run.state === 'fight') { run.hp = Math.min(run.maxHp, run.hp + run.maxHp * run.gv); zap(z.x, 1.3, z.z, heroX, 1.4, -0.4, 0xff2a4e, 0.12, 0.3); floater('+' + Math.round(run.gv * 100) + '% ❤', heroX, 2.8, 0, 'g'); }
    if (run.gun === 'pop' && run.kills % 4 === 0 && run.state === 'fight') { burst(z.x, 1.4 * s, z.z, 0xfff3cf, 14, 8, 12, 0.9, 1.9); burst(z.x, 1.4 * s, z.z, 0xffdf8a, 6, 7, 12, 0.9, 1.5); if (thr('pop', 120)) tone(700, 0.05, 'square', 0.05); gunBlast(nearZ(z.x, z.z, 3, 4, z), bossNear(z.z, 3), run.gv); }
    if (run.gun === 'piggy') { run.bonus += run.killCoin * run.gv; if (run.kills % 6 === 0) burst(z.x, 1.4, z.z, 0xffd34a, 5, 5); }
    if (run.combo % 15 === 0) { floater('КОМБО ×' + run.combo + '!', 0, 4, -8, 'big'); sfx.up(); run.bonus += run.killCoin * Math.round(run.combo / 5); }
    if (z.type === 5) eliteReward(z);
    if (run.abil && run.air < 1) { run.air += 1 / ABIL[run.abil].need; if (run.air >= 1) { toast(ABIL[run.abil].ready, 'gold'); sfx.lvl(); } }
    if (ZT[z.type].gold) { run.bonus += run.killCoin * 15; floater('+' + fmt(run.killCoin * 15) + ' 🪙', z.x, 2.8, z.z, 'big'); burst(z.x, 1.5, z.z, 0xffd34a, 24, 8); sfx.crate(); }
    if (ZT[z.type].split && run.state === 'fight') for (let i = 0; i < ZT[z.type].split; i++) spawnZombie(clamp(z.x + (i - 1) * 0.8, -R + 0.4, R - 0.4), z.z - 0.3, 8, (z.max / ZT[7].hp) * ZT[8].hp, (z.spd / ZT[7].spd) * ZT[8].spd, z.dmg / 2);
    if (run.goal.t === 'kill' && z.type === run.goal.z) goalAdd();
    if (run.kills % 4 === 0) coinFly(z.x, 1.5, z.z);
    if (z.type === 2) floater('+' + run.killCoin * 3 + ' 🪙', z.x, 2.8, z.z, 'y');
    if (ZT[z.type].boom && run.state === 'fight') explode(z.x, z.z, 1.6, 2.6, true, 0x7dff4a); // зомби-бомба косит соседей
  }
}
// награда за элиту: то, чего сейчас больше всего не хватает
function eliteReward(z) {
  burst(z.x, 2, z.z, 0xffd34a, 40, 9); shake = 0.4; haptic('ok'); sfx.crate(); run.bonus += run.killCoin * 12;
  let t;
  if (run.hp < run.maxHp * 0.5) { run.hp = Math.min(run.maxHp, run.hp + run.maxHp * 0.4); t = '+40% ❤'; }
  else if (run.tier < 3 && !run.wp) { run.tier++; setGuns(run.tier); setRangeLine(); t = wFull(run.tier); }
  else if (run.feats.includes('solo') || squad.length > CFG.maxSquad - 3) { run.pow += 4; t = '+4 💥 УРОН'; }
  else t = '+' + addSoldiers(3, z.x, z.z) + ' 👥';
  toast('👑 НАГРАДА: ' + t, 'gold');
}
function win() {
  if (run.state !== 'fight') return;
  run.state = 'won'; run.end = 0.75; sfx.win(); haptic('ok'); // дальше бой идёт вдвое медленнее и сменяется сценой победы
  for (const z of zs) if (z.on && !z.dying) killZombie(z, false);
  for (const u of both()) { u.base = 'idle'; u.play('idle', 0.3); } if (run.duo) for (let i = 0; i < 5; i++) setTimeout(() => { if (mode === 'play') floater('💗', heroX + (Math.random() - 0.5) * 1.6, 2.3 + Math.random(), 0, 'big'); }, i * 260);
  track('win', 1); if (run.L % 5 === 0) track('boss', 1);
}
function lose(why) {
  if (run.state !== 'fight') return;
  run.why = why || ''; if (!why) run.hp = 0; run.state = 'lost'; run.end = 2.2; sfx.lose(); haptic('err');
  for (const u of both()) { u.dead = true; u.play('die', 0.1, true); }
}
const runCoins = (extra) => Math.round((run.kills * run.killCoin + run.bonus + extra) * (1 + INCOME * S.upg.income) * (1 + hb('coins')));
function finishRun() {
  const won = run.state === 'won', L = run.L, top = S.maxLevel;
  const reward = won ? winCoins(L) : 0;
  const earned = runCoins(reward);
  const xp = run.kills + (won ? 20 : 0);
  S.pend = null; S.coins += earned; S.xp += xp;
  const gems = won && L === S.maxLevel ? levelGems(L) : 0; S.gems += gems; // кристаллы — только за первое прохождение
  if (won) { if (L === S.maxLevel) S.maxLevel++; S.cur = Math.min(L + 1, S.maxLevel); }
  const hpP = run.hp / run.maxHp, sum = { won, L, kills: run.kills, combo: run.maxCombo, stars: won ? (hpP > 0.7 ? 3 : hpP > 0.35 ? 2 : 1) : 0 }, evTxt = ui.afterRun(sum); // жетоны события
  $('rLove').textContent = run.duo ? love.afterRun({ ...sum, top }) : ''; $('rLove').classList.toggle('hidden', !run.duo); // победы вдвоём заполняют сердечко
  save();
  mode = 'result'; hide('hud'); hide('heroBar'); env.range.visible = false;
  const P = powerOf(); $('rEv').textContent = evTxt;
  if (won) $('rTitle').innerHTML = [...'VICTORY'].map((c, i) => `<span data-c="${c}" style="--y:${(i - 3) ** 2 * 1.7}px;--r:${(i - 3) * 3.2}deg;--d:${0.5 + i * 0.06}s"><em>${c}</em></span>`).join(''); else $('rTitle').textContent = 'РУБЕЖ ПАЛ';
  $('result').classList.toggle('vicS', won);
  $('rTitle').className = won ? 'win' : 'lose';
  $('rIcon').textContent = won ? '☣️' : '💀';
  $('rStars').innerHTML = won ? [0, 1, 2].map((i) => `<i class="${i < sum.stars ? 'on' : ''}" style="--d:${1.05 + i * 0.22}s">⭐</i>`).join('') : '';
  $('rLoot').innerHTML = won ? [['🪙', '+' + fmt(earned)], gems ? ['💎', '+' + gems] : 0, ['⚡', '+' + xp, 'опыта'], ['🧟', run.kills, 'комбо ×' + run.maxCombo]].filter(Boolean).map(([i, v, s], k) => `<div style="--d:${1.5 + k * 0.12}s"><i>${i}</i><b>${v}</b>${s ? `<small class="sys">${s}</small>` : ''}</div>`).join('') : '';
  $('rExp').textContent = 'Получено опыта  EXP ×' + xp;
  $('rKills').textContent = 'Убито 🧟 ×' + run.kills + '   ·   лучшее комбо ×' + run.maxCombo;
  $('rCoins').textContent = '+' + fmt(earned) + ' 🪙' + (gems ? '   +' + gems + ' 💎' : '');
  if (!won && run.why) $('rTip').textContent = run.why;
  else if (won) $('rTip').textContent = L % 5 === 0 ? 'Главный босс повержен! Дальше будет жарче.' : '';
  else if (P < recShow(L)) $('rTip').innerHTML = `Твоя сила <b style="color:#ff6a6a">${fmt(P)}</b>, а тут нужно <b style="color:#3ddc84">${fmt(recShow(L))}</b>.<br>Прокачай урон, скорострельность и стартовый отряд.`;
  else $('rTip').textContent = 'Разбивай ворота выстрелами: синие дают бонус, красные надо сломать, пока не доехали. Бочки с бойцами тоже бей: отряд решает всё.';
  const ms = openStage(S.maxLevel, S.met), nw = !DEV && ms > S.met; $('rMain').textContent = nw ? MEET[ms].go + ' ▶' : won ? 'СЛЕДУЮЩИЙ УРОВЕНЬ ▶' : 'ЕЩЁ РАЗ'; if (nw) $('rTip').textContent = ms === 1 ? 'Первая глава пройдена, и на рубеж пришёл Рус!' : 'Вторая глава пройдена. Дальше они идут вместе!';
  show('result');
  if (won) { vicStart(); const me = vic; for (let i = 0; i < sum.stars; i++) setTimeout(() => { if (vic === me) { tone(620 + i * 190, 0.22, 'triangle', 0.09); haptic('light'); } }, 1130 + i * 220); setTimeout(() => { if (vic === me) sfx.coin(); }, 1550); }
}

// ---------------------------------------------------------------- Игровой цикл
let hudCache = {};
function setTxt(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function setW(id, p) { p = Math.round(clamp(p, 0, 1) * 1000) / 10; if (hudCache[id] !== p) { hudCache[id] = p; $(id).style.width = p + '%'; } }
function toast(text, cls) { const t = $('toast'); t.className = cls || ''; t.textContent = text; void t.offsetWidth; t.className = (cls || '') + ' show'; }

function aimTarget(x, z0, range) {
  let best = null, bz = -1e9;
  for (const z of zs) {
    if (!z.on || z.dying || z.z < z0 - range || z.z > z0) continue;
    if (Math.abs(z.x - x) < 1.6 && z.z > bz) { bz = z.z; best = z; }
  }
  for (const c of barrels) if (c.on && (c.kind === 'ball' || c.kind === 'rose') && c.z > z0 - range && c.z < z0 - 1 && Math.abs(c.x - x) < 1.4 && c.z > bz) { bz = c.z; best = c; } // шарики и цветы босса герой выцеливает сам
  return best;
}

// цель на боковой дорожке: ближайшие ворота или бочка справа в зоне дальности
function sideTarget(z0, range) {
  let best = null, bz = -1e9;
  for (const g of gates) if (g.on && g.side && !g.used && g.act && g.z < z0 - 2 && g.z > z0 - range && g.z > bz) { bz = g.z; best = g; }
  for (const c of barrels) if (c.on && c.x > R && c.z < z0 - 2 && c.z > z0 - range && c.z > bz) { bz = c.z; best = c; }
  return best;
}
// куда стрелять: герой на боковой дорожке бьёт только по ней, на основной — только по зомби
function pickTarget(x, z0, range) {
  if (x > R + 0.2) return sideTarget(z0, range);
  return aimTarget(x, z0, range);
}
function updateGame(dt) {
  run.t += dt;
  worldZ += CFG.scroll * dt; updateScrollers();
  if (run.freeze > 0) run.freeze -= dt; if (run.rageT > 0) run.rageT -= dt; if (run.richT > 0) run.richT -= dt;
  if (run.nextBoss && run.state === 'fight' && (run.nextT -= dt) <= 0) { const o = run.nextBoss; run.nextBoss = null; spawnBoss(o); }
  for (const k in run.buffs) if (run.buffs[k] > 0) { run.buffs[k] -= dt; if (k === 'heal' && run.state === 'fight') run.hp = Math.min(run.maxHp, run.hp + run.maxHp * 0.05 * dt); }
  if (run.state === 'fight') { bossGates(dt); keepBusy(); }
  if (run.state === 'fight') while (run.evi < run.ev.length && run.ev[run.evi].t <= run.t) execEvent(run.ev[run.evi++]);

  if (keys.l) heroTX -= 9 * dt;
  if (keys.r) heroTX += 9 * dt;
  heroTX = clamp(heroTX, -CFG.heroLimit, heroMax);
  const prevX = heroX;
  heroX += (heroTX - heroX) * Math.min(1, dt * 16);
  for (const u of both()) { u.g.position.x = heroX + sideX(u); u.g.rotation.z = clamp(((prevX - heroX) / Math.max(dt, 1e-3)) * 0.012, -0.12, 0.12); }

  // отряд держит строй за героем
  squad.forEach((s, i) => {
    const p = slotPos(i);
    const tx = clamp(heroX + p.x, -R + 0.35, R - 0.35);
    s.x = lerp(s.x, tx, Math.min(1, dt * 6)); s.z = lerp(s.z, p.z, Math.min(1, dt * 4));
  });
  for (let i = dyingSq.length - 1; i >= 0; i--) { dyingSq[i].t += dt; if (dyingSq[i].t > 1.6) dyingSq.splice(i, 1); }

  // комбо гаснет без убийств, медики понемногу лечат
  if (run.comboT > 0 && (run.comboT -= dt) <= 0) run.combo = 0;
  if (run.state === 'fight' && run.hp < run.maxHp) { const md = Math.min(3, squad.reduce((a, s) => a + (s.role === 'medic' ? 1 : 0), 0)); if (md) { run.hp = Math.min(run.maxHp, run.hp + run.maxHp * 0.006 * md * dt); if (thr('med', 1600)) floater('+❤', heroX, 2.7, 0, 'g'); } }
  if (run.elite && !boss) { const e = run.elite; if (!e.on || e.dying || e.type !== 5) { run.elite = null; $('bossBar').classList.add('hidden'); } else { setW('bHp', e.hp / e.max); setTxt('bHpTxt', fmt(Math.max(0, e.hp))); } }
  // стрельба
  const st = runStats(), fg = focusGate(); run.lastDmg = st.dmg; duoSkills(dt, st);
  if (run.state === 'fight') {
    run.shotT -= dt; let guard = 0;
    while (run.shotT <= 0 && guard++ < 4) {
      run.shotT += 1 / st.rate;
      const sh = (run.shooter = pal && run.shooter === hero ? pal : hero); // вдвоём стреляют по очереди: урон и число пуль как у одного, разница только в бонусах пары
      sh.g.updateMatrixWorld(true); sh.muzzle.getWorldPosition(V2);
      const t = aimGate(pickTarget(heroX, V2.z, st.range), fg, heroX, V2.z, st.range), n = run.multi, w = curW(), tri = run.buffs.triple > 0 ? 2 : 0, crit = run.gun === 'sniper' && Math.random() < run.gv, col = crit ? 0xffe14a : run.gun === 'confetti' || run.gun === 'unicorn' || run.gun === 'disco' || run.wp === 'rocket' ? CONF[run.shotN++ % 4] : GUN_COL[run.gun], twin = run.gun === 'twins', rail = run.gun === 'rail' && ++run.shotN % 5 === 0, dm = st.dmg * (twin ? (1 + run.gv) / 2 : rail ? run.gv : crit ? 3 : 1); if (crit && thr('crit', 260)) floater('🎯 ×3', heroX + 0.6, 3, -1, 'y');
      for (let i = 0; i < n + tri; i++) {
        const fan = i < n ? 0 : i === n ? -0.075 : 0.075, x = V2.x + (fan ? 0 : (i - (n - 1) / 2) * (run.wp ? 0.12 : 0.3)); // тройной выстрел — ещё две пули веером
        for (const dx of twin ? [-0.17, 0.17] : [0]) {
          const b = fireBullet(x + dx, V2.y, V2.z, dm, st.range, st.spread, t ? ((t.x - x) / Math.max(1, V2.z - t.z)) * CFG.bulletSpeed : 0, col);
          if (b) { b.vx += fan * CFG.bulletSpeed; b.h = true; b.bomb = run.buffs.bomb > 0; b.rl = rail; b.pierce = rail ? 99 : Math.max(w.pierce || 0, run.buffs.pierce > 0 ? 3 : 0); b.fl = w.burn ? st.range : 0; b.sp = w.splash || 0; if (rail) { const k = b.vx / CFG.bulletSpeed; zap(x, V2.y, V2.z, x + k * st.range, V2.y, V2.z - st.range, col, 0.2, 0.22); } }
        }
      }
      if (w.burn) for (let i = 0; i < 2; i++) { const q = Math.random(); fire(V2.x + (Math.random() - 0.5) * (0.4 + q * 2), 0.5 + Math.random(), V2.z - 1 - q * st.range, 2); }
      flashT = 0.05; sfx.shot();
      casing(sh.g.position.x + 0.3, 1.3, -0.3);
    }
    if (run.shotT < 0) run.shotT = 0;
    // большой отряд сильнее, но не в разы: после 10 бойцов урон каждого постепенно снижается
    const sdmg = st.dmg * CFG.squadDmg * Math.min(1, Math.sqrt(8 / Math.max(8, squad.length))), srate = Math.min(6, CFG.squadRate * Math.sqrt(st.rate / 3));
    let fired = false;
    for (const s of squad) {
      s.shotT -= dt;
      if (s.shotT <= 0) {
        s.shotT += 1 / srate * (0.85 + Math.random() * 0.3);
        const t = aimGate(pickTarget(s.x, s.z - 1, st.range), fg, s.x, s.z - 1, st.range);
        fireBullet(s.x + 0.15, 1.35, s.z - 0.8, sdmg, st.range, st.spread * 1.3, t ? ((t.x - s.x) / Math.max(1, s.z - t.z)) * CFG.bulletSpeed : 0);
        fired = true;
      }
    }
    if (fired) sfx.volley();
  }
  flashT -= dt;
  muzzleLight.intensity = flashT > 0 ? (mood === 'night' ? 60 : 7) : mood === 'night' ? 34 : 0;
  flashSprite.visible = flashT > 0;
  if (mood === 'night') muzzleLight.position.set(heroX, 3.4, -5);
  if (flashT > 0) { run.shooter.muzzle.getWorldPosition(V2); if (mood !== 'night') muzzleLight.position.copy(V2); flashSprite.position.copy(V2); flashSprite.material.rotation = Math.random() * 6; }

  // пули
  const d = CFG.bulletSpeed * dt; let fln = 0;
  for (const b of bs) {
    if (!b.on) continue;
    const z0 = b.z, z1 = b.z - d;
    b.x += b.vx * dt;
    let hit = null, hz = -1e9, kind = 0;
    for (const z of zs) {
      if (!z.on || z.dying) continue;
      const s = ZT[z.type].s;
      if (Math.abs(z.x - b.x) > 0.42 * s) continue;
      const f = z.z + 0.35 * s, bk = z.z - 0.35 * s;
      if (z1 <= f && z0 >= bk && f > hz) { hz = f; hit = z; kind = 1; }
    }
    for (const g of gates) {
      if (!g.on || g.used || !g.act || Math.abs(b.x - g.x) > g.w / 2) continue;
      if (z1 <= g.z && z0 >= g.z && g.z > hz) { hz = g.z; hit = g; kind = 2; }
    }
    for (const c of barrels) {
      if (!c.on || Math.abs(b.x - c.x) > 0.8) continue;
      const f = c.z + 0.75, bk = c.z - 0.75;
      if (z1 <= f && z0 >= bk && f > hz) { hz = f; hit = c; kind = 3; }
    }
    for (const c of cars) if (c.on && c.warn <= 0 && Math.abs(b.x - c.x) < 1.05 && z1 <= c.z + 2 && z0 >= c.z - 2 && c.z + 2 > hz) { hz = c.z + 2; hit = c; kind = 5; }
    if (boss && boss.on && Math.abs(b.x - boss.g.position.x) < 1.8) {
      const f = boss.z + 1.4, bk = boss.z - 1.2;
      if (z1 <= f && z0 >= bk && f > hz) { hz = f; hit = boss; kind = 4; }
    }
    if (hit) {
      const thru = kind === 1 && b.pierce > 0 && !(hit.sh > 0);
      if (thru) { b.pierce--; b.z = hz - 0.75 * ZT[hit.type].s; b.left -= 1; } else { b.on = false; bMesh.setMatrixAt(b.i, ZERO); }
      if (kind === 1 && hit.sh > 0) {
        hit.sh -= b.dmg; hit.flash = 0.04; if (Math.random() < 0.4) burst(b.x, 1.3, hz, 0xbfd6ee, 1, 4);
        if (hit.sh <= 0) { burst(hit.x, 1.2, hz, 0x9fb6cc, 12, 6); if (thr('shb', 250)) floater('🛡 СЛОМАН', hit.x, 2.7, hit.z, 'g'); sfx.unlock(); }
      } else if (kind === 1) {
        hit.hp -= b.dmg * (hit.danceT > 0 ? 1.3 : 1); hit.z -= 0.1; if (run.wp === 'flame') hit.burn = 0.6;
        if (hit.hp <= 0) killZombie(hit, true); else hit.flash = 0.05;
        if (b.h && run.gun && run.state === 'fight') gunHit(hit, b.x, hz, b.dmg);
        if (b.rl) b.dmg *= 0.35; // луч слабеет с каждой целью
        if (Math.random() < 0.3) burst(b.x, 1.3, hz, 0x9a1c1c, 1, 3);
        if ((hit.type === 2 || hit.type === 5) && thr('dn', 110)) floater(fmt(b.dmg), hit.x + (Math.random() - 0.5), 3, hit.z, 'w');
      } else if (kind === 2) {
        gateHit(hit, b.dmg, b.x, hz);
        if (Math.random() < 0.3) burst(b.x, 1.5, hz, 0xffffff, 1, 3);
      } else if (kind === 3) {
        hit.hp -= b.dmg; hit.flash = 0.05;
        if (thr('cn', 120)) floater(fmt(b.dmg), hit.x + (Math.random() - 0.5), 2.0, hit.z, 'w');
        if (hit.hp <= 0) barrelBreak(hit); else drawBarrel(hit);
      } else if (kind === 5) {
        hit.hp -= b.dmg; if (Math.random() < 0.3) burst(b.x, 1, hz, 0xffd9a0, 1, 4);
        if (hit.hp <= 0) { hit.on = false; hit.g.visible = hit.lane.visible = false; explode(hit.x, hit.z, 3, 3.6); run.bonus += run.killCoin * 3; }
      } else if (kind === 4 && boss.immune) {
        if (thr('imm', 500)) floater('🛡 УБЕЙ ОХРАНУ', boss.g.position.x, 5.5, boss.z, 'g'); if (Math.random() < 0.3) burst(b.x, 2, hz, 0x7cc4ff, 1, 4);
      } else if (kind === 4) {
        hit.hp -= b.dmg; hit.fl = 0.05;
        if (Math.random() < 0.25) burst(b.x, 2 + Math.random() * 3, boss.z + 1.2, 0x9a1c1c, 1, 4);
        if (thr('bn', 90)) floater(fmt(b.dmg), boss.g.position.x + (Math.random() - 0.5) * 2, 4 + Math.random() * 1.5, boss.z + 1, 'w');
        if (hit.hp <= 0) bossDie(); else if (b.h && run.gun && run.state === 'fight') gunHit(null, b.x, hz, b.dmg);
      }
      if (b.sp && kind !== 2 && run.state === 'fight') salute(b.x, hz, b.sp, b.dmg * 0.65, hit);
      if (b.bomb && (kind === 1 || kind === 4) && run.state === 'fight' && thr('bb', 420)) explode(b.x, hz, 0.55, 2.3, true);
      continue;
    }
    b.z = z1; b.left -= d;
    if (b.left <= 0 || b.z < -95) { b.on = false; bMesh.setMatrixAt(b.i, ZERO); continue; }
    if (b.fl) { // чем дальше от ствола, тем шар больше и краснее
      const k = 1 - b.left / b.fl;
      for (let i = 0; i < 3 && fln < 90; i++) { const q = 0.35 + k * 1.7 + Math.random() * 0.4; setIM(flMesh, fln, b.x + (Math.random() - 0.5) * k * 1.2, b.y - k * 0.3 + (Math.random() - 0.3) * k, b.z + i * 1.3, q, q, q); flMesh.setColorAt(fln++, tmpC.setHex(k < 0.25 ? 0xffd070 : k < 0.6 ? 0xff8a20 : 0xd8400c)); }
      bMesh.setMatrixAt(b.i, ZERO); continue;
    }
    m4.makeRotationY(Math.atan2(-b.vx, CFG.bulletSpeed)); m4.setPosition(b.x, b.y, b.z);
    bMesh.setMatrixAt(b.i, m4);
  }
  bMesh.instanceMatrix.needsUpdate = true; if (bColorDirty) { bMesh.instanceColor.needsUpdate = true; bColorDirty = false; }
  if (fln || flMesh.count) { flMesh.count = fln; flMesh.instanceMatrix.needsUpdate = true; flMesh.instanceColor.needsUpdate = true; }

  // зомби
  const frontZ = squad.length ? -1.3 : -1.3;
  for (const z of zs) {
    if (!z.on) continue;
    if (z.dying) { z.dt += dt; z.z -= dt * 1.0; if (z.burn > 0 && Math.random() < 0.3) fire(z.x, 0.5, z.z, 1); if (z.dt > 1.2) { z.on = false; zActive--; } continue; }
    const T = ZT[z.type], fz = run.freeze > 0 ? 0.06 : z.danceT > 0 ? 0 : z.slowT > 0 ? 1 - run.gv : 1; let sp = z.spd * fz;
    if (z.slowT > 0) z.slowT -= dt;
    if (z.pushT > 0) { z.z -= (z.pushD * Math.min(dt, z.pushT)) / 0.4; z.pushT -= dt; }
    if (z.dotT > 0) { const d = z.dotD * Math.min(1, dt / z.dotT); z.dotD -= d; z.dotT -= dt; if (z.dotT <= 0) z.dotD = 0; if (z.dotC && Math.random() < 0.12) burst(z.x, 1.4, z.z, 0x8cff4a, 1, 1.5, -2, 0.6); if (hurtZ(z, d)) continue; }
    if (T.spit && z.z > z.stop) { sp = 0; z.ct -= dt * fz; if (z.ct <= 0 && run.state === 'fight') { z.ct = 3 + Math.random() * 1.6; strike({ x: heroX, z: 0, r: 1.25, t: 1.35, dmg: 0.13, kind: 'acid', fx: z.x, fy: 1.8, fz: z.z }); } }
    if (T.shaman && z.z > z.stop) { sp = 0; z.ct -= dt * fz; if (z.ct <= 0 && run.state === 'fight') { z.ct = 4.2; for (let i = 0; i < 2; i++) { const q = spawnZombie(clamp(z.x + (i ? 1.3 : -1.3), -R + 0.5, R - 0.5), z.z + 1.5, Math.random() < 0.5 ? 0 : 3, (z.max / T.hp) * 0.7, z.spd / T.spd, z.dmg / T.dmg); if (q) burst(q.x, 0.4, q.z, 0xc060ff, 8, 5); } floater('ВСТАНЬТЕ!', z.x, 3.2, z.z, 'r'); } }
    if (T.zig) z.x += Math.cos(z.ph + run.t * 2.6) * 3.4 * dt * fz;
    z.z += sp * dt;
    z.x = clamp(z.x + clamp(heroX - z.x, -1, 1) * 0.18 * dt, -R + 0.4, R - 0.4);
    z.at += dt * Math.max(sp / 3, 0.2 * fz);
    z.yaw = Math.atan2(heroX - z.x, -z.z) * 0.5; if (z.danceT > 0) { z.danceT -= dt; z.at += dt * 1.3; z.yaw += Math.sin(run.t * 9 + z.ph) * 1.5; }
    if (z.flash > 0) z.flash -= dt;
    if (z.burn > 0) { z.burn -= dt; if (Math.random() < 0.4) fire(z.x, 1, z.z, 1); }
    if (z.z >= frontZ) {
      if (run.state === 'fight') {
        if (T.gold) { z.on = false; zActive--; floater('УШЁЛ!', z.x, 2.6, z.z, 'r'); sfx.no(); goalMiss('Золотые разбежались. Стреляй в них раньше остальных: они с жёлтой меткой.'); continue; }
        if (ZT[z.type].boom) { // дошла до линии — взрывается и убивает нескольких бойцов
          burst(z.x, 1, z.z, 0x7dff4a, 16, 8); sfx.boom(); shake = 0.4;
          let killed = 0; for (let i = 0; i < 3; i++) if (killSoldier()) killed++;
          if (!killed) hurt(z.dmg * 2);
        } else if (z.type === 5) { let k = 0; for (let i = 0; i < 5; i++) if (killSoldier()) k++; if (k < 2) hurt(z.dmg); shake = 0.6; }
        else if (z.type === 2) { const a = killSoldier(), b = killSoldier(); if (!a && !b) hurt(z.dmg); } // громила убивает двоих
        else if (!killSoldier()) hurt(z.dmg);
      }
      killZombie(z, false);
    }
  }

  // ворота
  fieldTime.value = envT;
  for (const g of gates) {
    if (!g.on) continue;
    g.z += CFG.scroll * dt;
    if (g.moving) { g.mph += dt * 1.6; g.x = Math.sin(g.mph) * (R - g.w / 2 - 0.1); }
    if (g.kind === 'roul' && !g.used) { g.rt += dt; if (g.rt > 0.45) { g.rt = 0; g.ri = (g.ri + 1) % g.vals.length; g.val = g.vals[g.ri]; g.dirty = true; } }
    if (g.kind === 'need' && g.shown !== squad.length) { g.shown = squad.length; g.dirty = true; }
    if (g.kind === 'light' && !g.used) { const p = run.t / g.per, v = g.vals[(Math.floor(p) + g.off) % 2]; g.left = 1 - (p % 1); if (v !== g.val) { g.val = v; g.pop = 0.12; if (g.off === 0) sfx.tick(); } g.dirty = true; }
    if (g.kind === 'shell' && g.q.sh.g[0] === g && !g.used) moveShell(g.q, g.z, dt);
    g.pop = Math.max(0, g.pop - dt); g.born = Math.min(1, g.born + dt * 2.6); g.drawT -= dt;
    if (g.used) { // пройденные ворота вспыхивают и растворяются, вторые из пары уходят под землю
      g.out -= dt; const k = clamp(g.out / 0.35, 0, 1); g.u.uO.value = g.mat.opacity = k;
      const gone = !g.won || g.brk; if (!gone) g.g.scale.set(1 + (1 - k) * 0.25, 1 + (1 - k) * 0.25, 1);
      g.g.position.set(g.x, gone ? (k - 1) * 4.2 : 0, g.z);
      if (g.out <= 0) { g.on = false; g.g.visible = false; } continue;
    }
    if (!g.act && gateOpen(g)) { g.act = g.dirty = true; g.pop = 0.12; if (!g.hpMax) g.hp = g.hpMax = fireDps() * LOGIC_SEC[g.kind]; } // подъехали: теперь пули их ломают
    const rise = 1 - g.born; g.g.position.set(g.x, -4 * rise * rise, g.z + g.dz); g.field.scale.y = g.panel.scale.y = 2.9 * (1 + g.pop * 0.35); g.u.uHit.value = g.pop * 1.6;
    g.pl.cr.rotation.y = g.pr.cr.rotation.y = envT * 2 + g.x;
    if (g.dirty && g.drawT <= 0) drawGate(g);
    if (g.side) { tmpC.setHSL((envT * 0.5 + g.z * 0.01) % 1, 1, 0.6); g.postM.color.copy(tmpC); } // неоновая подсветка
    if (g.z >= -0.2) {
      g.used = true;
      if (run.state === 'fight') {
        if (gateFront(g)) { if (gateThreat(g) || gateChoice(g)) applyGate(g); else { sfx.no(); floater('НЕ РАЗБИТО', heroX, 2.9, 0, 'r'); } } // красные и задачки срабатывают, а неразбитый бонус уезжает
      }
    }
    if (g.z > 12) { g.on = false; g.g.visible = false; }
  }
  // бочки
  recruitsVis.length = 0;
  for (const c of barrels) {
    if (!c.on) continue;
    c.z += (c.kind === 'ball' ? 2.7 : c.kind === 'rose' ? 0 : CFG.scroll) * dt; c.g.position.z = c.z; c.icon.rotation.y += dt * 2;
    if (c.kind === 'ball') { // шарик плавает от края к краю
      c.ph += dt * 0.85; c.x = Math.sin(c.ph) * (R - 1); c.g.position.x = c.x; c.g.position.y = Math.sin(c.ph * 2.3) * 0.22; c.g.rotation.z = -Math.cos(c.ph) * 0.12;
      if (c.z > -1.5) { c.on = false; c.g.visible = false; if (run.state === 'fight') { floater('УЛЕТЕЛ!', c.x, 3, c.z, 'r'); if (run.goal.z === 20) { sfx.no(); goalMiss('Слишком много шариков улетело. Становись напротив шарика: Полинка прицелится сама.'); } } continue; }
    } else if (c.kind === 'rose') c.g.scale.setScalar(Math.min(1, (c.ph += dt * 2.5)));
    c.flash -= dt; c.mat.emissive.setHex(c.flash > 0 ? 0x553311 : 0x000000);
    if (c.fall > 0) { // ящик на парашюте опускается
      c.fall = Math.max(0, c.fall - 5 * dt); c.g.position.y = c.fall; c.g.rotation.z = Math.sin(run.t * 2) * 0.08 * (c.fall > 0 ? 1 : 0);
      if (c.fall === 0) { c.chute.visible = false; burst(c.x, 0.3, c.z, 0x9c8a66, 10, 4); }
    } else if (c.kind === 'men') for (let k = 0; k < Math.min(c.count, 6) && recruitsVis.length < 28; k++) recruitsVis.push({ x: c.x + ((k % 3) - 1) * 0.45, z: c.z - 0.2 + Math.floor(k / 3) * 0.45 });
    // мина/взрывная бочка, в которую врезался герой
    if (c.kind === 'boom' && run.state === 'fight' && c.z > -0.8 && c.z < 0.8 && Math.abs(heroX - c.x) < 1.0) {
      c.on = false; c.g.visible = false; explode(c.x, c.z, 3, 3.4); hurt(run.maxHp * 0.25); floater('МИНА!', heroX, 3, 0, 'r');
      continue;
    }
    if (c.z > 10) { c.on = false; c.g.visible = false; }
  }
  // ядовитые лужи: едут навстречу, стоять в них больно
  for (const p of env.toxic) {
    if (!p.on) continue;
    p.z += CFG.scroll * dt; p.m.position.z = p.z;
    if (Math.random() < 0.3) burst(p.x + (Math.random() - 0.5) * 2.4, 0.1, p.z + (Math.random() - 0.5) * 2.4, 0x8cff4a, 1, 1.2, 2, 0.6);
    if (run.state === 'fight' && Math.abs(p.z) < 1.5 && Math.abs(heroX - p.x) < 1.5) {
      run.hp -= run.maxHp * 0.3 * dt; $('dmg').style.opacity = 0.6;
      if (thr('tox', 450)) { floater('☣ ЯД', heroX, 2.8, 0, 'g'); sfx.hurt(); haptic('light'); setTimeout(() => ($('dmg').style.opacity = 0), 150); }
      if (run.hp <= 0) lose();
    }
    if (p.z > 6) { p.on = false; p.m.visible = false; }
  }
  // авиаудар: заряжается от убийств
  if (run.abil) {
    const k = Math.min(1, run.air);
    setW('airFill', k);
    $('btnAir').classList.toggle('ready', k >= 1);
  }
  if (run.bombs.length) {
    for (let i = run.bombs.length - 1; i >= 0; i--) { const b = run.bombs[i]; b.t -= dt; if (b.t <= 0) { explode(b.x, b.z, 5, 3.2, i % 2 === 1); run.bombs.splice(i, 1); } }
  }
  updateHazards(dt);
  updateGunFx(dt); updateBees(dt);
  updateBoss(dt);
  renderCrowds();

  if (boomT > 0) { boomT -= dt; boomSprite.visible = true; boomSprite.scale.setScalar(8 * (1 - boomT / 0.35) + 2); boomSprite.material.opacity = boomT / 0.35; boomLight.intensity = 30 * boomT; }
  else { boomSprite.visible = false; boomLight.intensity = 0; }

  if (run.state !== 'fight') { run.end -= dt; if (run.end <= 0) finishRun(); }

  env.rangeMat.opacity = 0.55 + Math.sin(run.t * 5) * 0.25;
  setW('hHp', run.hp / run.maxHp); setTxt('hHpTxt', Math.max(0, Math.ceil(run.hp)) + ' / ' + run.maxHp);
  setTxt('sFire', '⚡ ' + st.rate.toFixed(1) + '/с');
  setTxt('sDmg', '💥 ' + fmt(st.dmg) + (run.multi > 1 ? ' ×' + run.multi : ''));
  setTxt('sGun', (run.gun ? gunById(run.gun).i : '🔫') + ' ' + (myGun() ? myGun().n + ' ' + ROM[run.tier] : curW().name) + ' · ' + Math.round(st.range) + 'м');
  setTxt('sSquad', '👥 ' + squad.length); setTxt('sCombo', run.combo >= 5 ? '🔥 ×' + run.combo : ''); $('sCombo').style.display = run.combo >= 5 ? '' : 'none';
  setTxt('sCoins', '🪙 ' + fmt(run.kills * run.killCoin + run.bonus));
  setTxt('hExp', 'EXP ' + run.exp + ' · ур.' + (run.elv + 1));
  // полоска здоровья и счётчик отряда над головой героя
  const hp = toScreen(heroX, S.team === 'pol' ? 2.55 : 2.8, 0);
  if (hp) $('heroBar').style.transform = `translate(${Math.round(hp.x - 32)}px,${Math.round(hp.y)}px)`;
  const hpk = run.hp / run.maxHp;
  setW('hbFill', hpk);
  const lowNow = hpk < 0.3; if (hudCache.hbLow !== lowNow) { hudCache.hbLow = lowNow; $('heroBar').classList.toggle('low', lowNow); }
  setTxt('hbSq', '👥 ' + squad.length);
  updateGoal();
  if (run.t > 3) $('hint').classList.add('hidden');
}
function barrelBreak(c) {
  c.on = false; c.g.visible = false;
  if (c.kind === 'boom') { explode(c.x, c.z); return; }
  if (c.kind === 'hive') { burst(c.x, 1, c.z, 0xf0ac2e, 24, 8); burst(c.x, 1.2, c.z, 0xffe27a, 12, 6); sfx.crate(); tone(210, 0.9, 'sawtooth', 0.05, 260); haptic('medium'); bees.push({ x: c.x, z: c.z, t: 5.5 }); if (bees.length > 3) bees.shift(); toast('🐝 ПЧЁЛЫ В АТАКУ!', 'gold'); return; }
  if (c.kind === 'rose') { burst(c.x, 1.7, c.z, 0xff5a94, 26, 8); sfx.crate(); floater('🥀', c.x, 3, c.z, 'big'); return; }
  if (c.kind === 'ball') { popBall(c); return; }
  if (c.kind === 'gun') {
    if (!run.wp) { run.tier = Math.max(run.tier, c.tier); setGuns(run.tier); setRangeLine(); }
    burst(c.x, 0.8, c.z, 0x6a7a8a, 18, 7); burst(c.x, 1.5, c.z, 0xffc52e, 12, 6);
    toast(wFull(run.tier) + '!', 'gold'); floater('ДАЛЬНОСТЬ ' + WEAPONS[run.tier].range + ' м', c.x, 2.5, c.z, 'big');
    sfx.crate(); haptic('medium'); track('crate', 1);
  } else {
    const n = addSoldiers(c.count, c.x, c.z);
    burst(c.x, 1.2, c.z, 0xffd34a, 20, 6);
    if (n) { toast('+' + n + ' 👥 В ОТРЯД!', 'gold'); floater('+' + n + ' БОЙЦОВ', c.x, 2.6, c.z, 'big'); } else toast(fullSquad(), 'gold');
    sfx.recruit(); haptic('medium'); track('ally', n);
  }
}
const wilt = () => { for (const c of barrels) if (c.on && c.kind === 'rose') { c.on = false; c.g.visible = false; burst(c.x, 1.6, c.z, 0xff5a94, 12, 5); } };
// салют: пуля «Фейерверка» взрывается цветными искрами и задевает тех, кто рядом
function salute(x, z, rad, d, skip) {
  const c = CONF[Math.floor(Math.random() * 4)]; burst(x, 1.6, z, c, 9, 8, 7, 0.8, 1.5); burst(x, 1.6, z, 0xffffff, 3, 9, 7, 0.6); if (thr('sal', 110)) { noise(0.16, 0.11, 900, 0.7); tone(500 + Math.random() * 500, 0.1, 'triangle', 0.03, 200); }
  for (const q of nearZ(x, z, rad, 10, skip)) { q.flash = 0.05; hurtZ(q, d); }
}
// призы из шариков
function popBall(c) {
  const p = PRIZE[c.prize], y = 2; burst(c.x, y, c.z, p.c, 22, 8, 9, 0.8, 1.4); burst(c.x, y, c.z, 0xffffff, 6, 6); noise(0.08, 0.2, 1800, 1); sfx.up(); haptic('light'); const say = (t) => floater(t, c.x, 3.2, c.z, 'big');
  if (c.prize === 0) { run.bonus += run.killCoin * 8; say('+' + fmt(run.killCoin * 8) + ' 🪙'); } else if (c.prize === 1) { if (run.feats.includes('solo') || !addSoldiers(1, c.x, c.z)) { run.pow += 1; say('+1 💥'); } else say('+1 👥'); } else if (c.prize === 2) explode(c.x, c.z, 2, 3, true, 0xff3f5a);
  else if (c.prize === 3) { run.hp = Math.min(run.maxHp, run.hp + run.maxHp * 0.1); say('+10% ❤'); } else { run.buffs.fire = Math.max(run.buffs.fire || 0, 3); say('⚡ ОГОНЬ 3 с'); }
  if (run.goal.z === 20 && run.state === 'fight') goalAdd();
}
// рой: летит к ближайшему зомби и жалит всех вокруг, без зомби — босса
const bees = [], beeN = 24, beeIM = IM(new THREE.SphereGeometry(0.1, 6, 5).scale(1, 0.85, 1.5), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), beeN * 3); for (let i = 0; i < beeN * 3; i++) beeIM.setColorAt(i, tmpC.setHex(i % 3 ? 0xffd21f : 0x3a2408)); beeIM.count = 0;
function updateBees(dt) {
  if (!bees.length) { if (beeIM.count) beeIM.count = 0; return; }
  let n = 0;
  for (let k = bees.length - 1; k >= 0; k--) {
    const b = bees[k]; b.t -= dt; if (b.t <= 0) { bees.splice(k, 1); continue; }
    let t = null, bd = 1e9; for (const z of zs) { if (!z.on || z.dying || z.z < -55) continue; const d = Math.hypot(z.x - b.x, z.z - b.z) - z.z * 0.12; if (d < bd) { bd = d; t = z; } }
    const onBoss = !t && boss && boss.on, tx = t ? t.x : onBoss ? boss.g.position.x : b.x, tz = t ? t.z : onBoss ? boss.z + 1 : b.z, d = Math.hypot(tx - b.x, tz - b.z), s = Math.min(1, (15 * dt) / Math.max(0.01, d)); b.x += (tx - b.x) * s; b.z += (tz - b.z) * s;
    if (run.state === 'fight') { for (const z of nearZ(b.x, b.z, 1.8, 12)) { if (Math.random() < 0.15) burst(z.x, 1.4, z.z, 0xffd21f, 1, 3); hurtZ(z, run.rec * EASE(run.L) * 2.4 * dt); } if (onBoss && d < 2) hurtBoss(run.rec * EASE(run.L) * 0.9 * dt); if (thr('bee', 260)) tone(190 + Math.random() * 60, 0.24, 'sawtooth', 0.018); }
    const q = Math.min(1, b.t * 2); for (let i = 0; i < beeN; i++) { const a = envT * (5 + (i % 5)) + i * 2.4, r = 0.4 + ((i * 7) % 10) * 0.12; setIM(beeIM, n++, b.x + Math.cos(a) * r, 1.5 + Math.sin(a * 1.3 + i) * 0.8, b.z + Math.sin(a) * r, 1.5 * q, 1.5 * q, 1.5 * q); }
  }
  beeIM.count = n; beeIM.instanceMatrix.needsUpdate = true;
}
function bossDie() {
  if (!boss.on) return; wilt();
  boss.on = false; bubble.visible = false; boss.dead = true; boss.play('die', 0.1, true); boss.flash(0);
  for (let k = 0; k < 4; k++) burst(boss.g.position.x, 1.5 + k, boss.z, k % 2 ? 0x5f2a22 : 0x9a1c1c, 16, 9);
  floater('💀 VICTORY!', 0, 5, boss.z, 'big');
  shake = 0.6; $('bossBar').classList.add('hidden');
  if (boss.truck) { explode(boss.g.position.x, boss.z, 6, 6); boss.g.visible = false; for (let i = 0; i < 5; i++) puff(boss.g.position.x + (Math.random() - 0.5) * 3, 1 + Math.random() * 2, boss.z, 4); }
  if (boss.next) { const nx = boss.next; corpses.push(boss); boss = null; toast('💀 ОДИН ГОТОВ!', 'gold'); run.nextBoss = nx; run.nextT = 1.6; return; }
  win();
}

// ---------------------------------------------------------------- Камера
const MENU_POS = new THREE.Vector3(0, 1.75, 5.0), MENU_LOOK = new THREE.Vector3(0, 1.0, 0);
const GAME_POS = new THREE.Vector3(0, 8.6, 11.5), GAME_LOOK = new THREE.Vector3(0, 0, -15);
const cp = new THREE.Vector3(), cl = new THREE.Vector3();
let idleT = 0, fitK = 0, spinY = 0, spin = null, tallK = 0;
function updateCamera(dt) {
  fitK = clamp(fitK + (panel === 'fits' && mode === 'menu' ? dt : -dt) * 4, 0, 1); if (panel !== 'fits') spinY *= Math.max(0, 1 - dt * 6);
  if (fitK > 0) camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.13 * fitK * (2 - fitK), innerWidth, innerHeight); else if (camera.view) { camera.view = null; camera.updateProjectionMatrix(); }
  const target = mode === 'menu' || mode === 'loading' || vic ? 0 : 1;
  camT += clamp(target - camT, -dt * 1.3, dt * 1.3);
  const e = camT * camT * (3 - 2 * camT);
  const ln = env.laneOn && mode !== 'menu'; // на уровнях с боковой дорожкой камера чуть правее
  tallK = clamp(tallK + (teamNow() === 'pol' ? -lastDt : lastDt) * 3, 0, 1); // Рус выше, вдвоём шире — камера в меню чуть отъезжает
  cp.lerpVectors(MENU_POS, GAME_POS, e); const low = panel === 'fits' ? 0 : clamp((880 - innerHeight) / 200, 0, 1) * (1 - e); cp.y += 0.1 * tallK * (1 - e); cp.z += 0.85 * tallK * (1 - e) + 0.6 * low; /* на невысоком экране отъезжаем, чтобы выбор героя не закрывал ноги */ cp.x += ((ln ? 0.7 : 0) + heroX * (ln ? 0.6 : 0.45)) * e;
  cl.lerpVectors(MENU_LOOK, GAME_LOOK, e); cl.y += 0.08 * tallK * (1 - e) - 0.3 * low; cl.x += ((ln ? 0.9 : 0) + heroX * (ln ? 0.45 : 0.3)) * e;
  if (mode === 'menu') { idleT += dt; cp.x += Math.sin(idleT * 0.3) * 0.25; }
  if (vic) { const k = Math.min(1, vic.t / 1.2), q = 1 - (1 - k) ** 3; cp.z += 2.4 - 2.05 * q; cp.x += Math.sin(vic.t * 0.35) * 0.3; cp.y += 0.12; }
  if (shake > 0) { shake = Math.max(0, shake - dt); cp.x += (Math.random() - 0.5) * shake; cp.y += (Math.random() - 0.5) * shake; }
  camera.position.copy(cp); camera.lookAt(cl);
  if (window.__cam) { camera.position.fromArray(window.__cam); camera.lookAt(...window.__cam.slice(3)); }
  fill.position.set(lerp(2.5, 6, e), 5, lerp(9, -12, e)); fill.intensity = lerp(1.5, 0.45, e); fill.color.setHex(e < 0.5 ? 0xfff0e0 : 0x9fc0ff); // в меню подсвечиваем лицо
  env.arch.visible = curLoc && !curLoc.noArch && e > 0.3;
  if (mode === 'menu') heroX = heroTX = 0;
  for (const u of both()) {
    u.g.rotation.y = lerp(spinY + (pal ? (u === pal ? -0.3 : 0.3) : 0), Math.PI, e); // в меню пара чуть повёрнута друг к другу
    u.aim = lerp(1.1, 0, e);
    if (mode === 'menu' || vic) u.g.position.x = sideX(u);
    u.g.position.y = 0.25 * (1 - e) + (vic ? vicY(u) : 0); if (vic) { u.aim = -1.25; if (vic.t < 0.42) u.g.rotation.y += (1 - vic.t / 0.42) * TAU; }
    u.update(mode === 'pause' ? 0 : lastDt);
  }
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = w / h > 0.8 ? 50 : 60;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
if (inTG) try { tg.onEvent('viewportChanged', resize); } catch (e) {}
resize();

const fpsEl = QS.has('fps') ? Object.assign(document.body.appendChild(document.createElement('div')), { id: 'fps' }) : null;
let shopSkip = 0, fpsN = 0, fpsT = 0, last = performance.now(), timeScale = 1, lastDt = 0;
// если телефон не тянет (меньше 42 кадров/с) — сами снижаем: сначала чёткость теней и экрана, потом тени выключаем
let qN = 0, qT = 0, qSlow = 0, quality = 0;
function setQuality(q) {
  quality = q; const pr = window.devicePixelRatio || 1;
  renderer.setPixelRatio(Math.min(pr, [1.5, 1.2, 1][q])); sun.castShadow = q < 2;
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } sun.shadow.mapSize.setScalar(q ? 1024 : 2048);
  resize();
}
if (QS.has('q')) setQuality(+QS.get('q') || 0);
function watchFps(raw) {
  if (mode !== 'play' || raw > 0.25 || document.hidden || QS.has('q')) return;
  qN++; qT += raw; if (raw > 0.045) qSlow++; if (qT < 4) return;
  const f = qN / qT, cap30 = f > 28.5 && f < 31.5 && qSlow < 4; // ровные 30 — это ограничение телефона (энергосбережение), а не нехватка сил
  if (f < 42 && !cap30 && quality < 2) setQuality(quality + 1); qN = qT = qSlow = 0;
}
function frame(now) {
  requestAnimationFrame(frame);
  if (mode === 'menu' && panel && panel !== 'fits' && SHOP_TABS.includes(panel) && (ui.busy() || ++shopSkip % 4)) return; // под магазином улицу почти не видно: рисуем её вчетверо реже, а пока крутятся автоматы, совсем не рисуем: телефон бережёт силы для анимаций
  let dt = (now - last) / 1000; last = now; watchFps(dt);
  if (dt > 0.05) dt = 0.05;
  lastDt = dt;
  if (mode === 'play') { for (let k = 0; k < timeScale; k++) updateGame(run && run.state === 'won' ? dt * 0.5 : dt); } else if (vic) vicUpdate(dt);
  updateAmbient(dt);
  heroFx(dt); heartFx(); updateParticles(dt);
  updateCamera(dt);
  if (mode === 'menu' || vic) env.podium.children[1].rotation.z += dt * 0.5;
  renderer.render(scene, camera);
  if (fpsEl) { fpsN++; fpsT += dt; if (fpsT >= 0.5) { fpsEl.textContent = Math.round(fpsN / fpsT) + ' FPS · зомби ' + zActive + ' · отряд ' + squad.length + ' · ' + renderer.info.render.calls + ' dc · ' + Math.round(renderer.info.render.triangles / 1000) + 'k tri'; fpsN = 0; fpsT = 0; } }
}

// ---------------------------------------------------------------- Управление
let drag = null;
let heroMax = CFG.heroLimit;
const sens = () => (CFG.heroLimit + heroMax) / (Math.min(window.innerWidth, 600) * 0.7);
canvas.addEventListener('pointerdown', (e) => {
  audio();
  if (mode === 'menu' && panel === 'fits') { spin = { x: e.clientX, y: spinY }; return; }
  if (mode !== 'play') return;
  drag = { sx: e.clientX, hx: heroTX };
});
window.addEventListener('pointermove', (e) => { if (spin) spinY = spin.y + (e.clientX - spin.x) * 0.012; if (!drag) return; const x = drag.hx + (e.clientX - drag.sx) * sens(); heroTX = clamp(x, -CFG.heroLimit, heroMax); if (x !== heroTX) drag = { sx: e.clientX, hx: heroTX }; });
window.addEventListener('pointerup', () => (drag = spin = null));
window.addEventListener('pointercancel', () => (drag = spin = null));
const onKey = (v) => (e) => { const k = String(e.key).toLowerCase(); if (k === 'arrowleft' || k === 'a' || k === 'ф') keys.l = v; if (k === 'arrowright' || k === 'd' || k === 'в') keys.r = v; };
window.addEventListener('keydown', onKey(true)); window.addEventListener('keyup', onKey(false));
window.addEventListener('blur', () => { keys.l = keys.r = false; drag = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { saveExit(); pauseGame(); } else recheckCloud(); });
window.addEventListener('pagehide', saveExit);
if (inTG) try { tg.onEvent('deactivated', saveExit); } catch (e) {}
setInterval(() => { if (KEEP && mode === 'play' && inFight()) { keepPend(); S.t = Date.now(); lsSet(KEY, JSON.stringify(S)); lastStr = ''; } }, 10000); // на случай, если телефон закроет игру без предупреждения
document.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------------------------------------------------------------- Ежедневная награда и задания
const DAILY = [100, 150, 250, 400, 600, 900, 1500];
const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const dayNum = (s) => { const [y, m, d] = s.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 864e5); };
// во сколько раз выросли подарки, задания и цены магазина: всё меняется вместе, поэтому кейс всегда стоит примерно одинаковое число боёв
const rewardMul = () => Math.round(Math.pow(recPower(S.maxLevel) / 30, 0.8) * 40) / 100;
const dailyReady = () => S.daily.last !== todayStr();
function dailyNextStreak() { if (!S.daily.last) return 1; return dayNum(todayStr()) - dayNum(S.daily.last) === 1 ? (S.daily.streak % 7) + 1 : 1; }
function claimDaily() {
  if (!dailyReady()) return;
  const st = dailyNextStreak(), amount = Math.round(DAILY[st - 1] * rewardMul());
  S.daily = { last: todayStr(), streak: st }; S.coins += amount; S.gems += DAILY_GEMS[st - 1]; save();
  sfx.buy(); haptic('ok'); shopMsg('+' + fmt(amount) + ' 🪙  +' + DAILY_GEMS[st - 1] + ' 💎');
}
const MISS_T = {
  kill: { n: 'Убей зомби', g: [60, 120, 200] }, flip: { n: 'Разбей красные ворота', g: [3, 5, 8] },
  win: { n: 'Пройди уровни', g: [2, 3, 4] }, crate: { n: 'Добудь оружие из бочек', g: [2, 3, 5] },
  ally: { n: 'Набери бойцов в отряд', g: [10, 20, 35] }, unlock: { n: 'Разбей ворота с пушкой', g: [1, 2, 3] },
};
function ensureMissions() {
  const day = todayStr();
  if (S.miss.day === day && S.miss.list.length) return;
  const r = rng(dayNum(day) * 31 + 7), types = Object.keys(MISS_T), list = [];
  while (list.length < 3) {
    const t = types[Math.floor(r() * types.length)];
    if (list.some((m) => m.t === t)) continue;
    const lv = Math.floor(r() * 3);
    list.push({ t, goal: MISS_T[t].g[lv], prog: 0, done: false, reward: [200, 350, 500][lv] });
  }
  S.miss = { day, list }; save();
}
function track(t, n) { if (!S.miss.list) return; for (const m of S.miss.list) if (m.t === t && !m.done) m.prog = Math.min(m.goal, m.prog + n); }
const missReady = () => S.miss.list.some((m) => !m.done && m.prog >= m.goal);
function toastMenu(t) { floater(t, 0, 2.5, 0, 'big'); }

// ---------------------------------------------------------------- Меню и панели
const show = (id) => $(id).classList.remove('hidden');
const hide = (id) => $(id).classList.add('hidden');
function playerLevel() { const l = Math.floor(Math.sqrt(S.xp / 25)) + 1; const a = 25 * (l - 1) ** 2, b = 25 * l ** 2; return { l, p: (S.xp - a) / (b - a) }; }
function refreshMenu() {
  ensureMissions();
  S.cur = clamp(S.cur, 1, S.maxLevel); devFit(S.cur);
  const P = powerOf(), L = S.cur, rec = recShow(L), loc = locOf(L), h = heroById(previewId || S.hero), pl = playerLevel(), duo = S.team === 'duo', lk = loveFill(S.love.xp), pc = (k) => Math.round(hb(k) * 100);
  $('mCoins').textContent = fmt(S.coins); $('mGems').textContent = fmt(S.gems); { const d = ui.dots(); $('dShop').classList.toggle('hidden', !d.any); $('dEv').classList.toggle('hidden', !d.event); $('dCas').classList.toggle('hidden', !d.casino); $('evIco').textContent = ui.evNow().i; } $('mPower').textContent = fmt(P);
  $('mAva').textContent = duo ? '💞' : heroById(S.hero).icon; $('mPlv').textContent = pl.l; $('mXp').style.width = pl.p * 100 + '%';
  $('mHeroName').textContent = duo ? 'Полинка и Рус' : h.name; $('mHeroBonus').textContent = duo ? `Вместе · +${pc('dmg')}% урон, +${pc('hp')}% здоровье` : h.role + ' · ' + bonusText(h);
  $('mTeam').innerHTML = TEAMS.map((t) => teamOpen(t.id, S.maxLevel, S.met) ? `<button class="${t.id === S.team ? 'on' : ''}" data-team="${t.id}"><span>${t.id === 'duo' ? heartSVG(lk, 22) : t.i}</span>${t.n}</button>` : `<button class="lock" data-team="${t.id}"><span>🔒</span><div>${t.n}<small class="sys">после ${OPEN[t.id]} ур.</small></div></button>`).join('');
  { const on = teamOpen('duo', S.maxLevel, S.met); $('lvIco').innerHTML = on ? heartSVG(lk, 32, loveLv(S.love.xp)) : '🔒'; $('lvIco').parentNode.classList.toggle('lock', !on); } $('dLove').classList.toggle('hidden', !love.dot());
  const ch = Math.floor((L - 1) / 10);
  $('mChIcon').textContent = loc.icon;
  $('mChapter').textContent = 'Глава ' + (ch + 1) + ' · ' + loc.name;
  const lv = levelOf(L), F = lv.f;
  $('mLevel').textContent = 'Уровень ' + L + ' · ' + lv.n;
  $('mFeat').innerHTML = lv.chips.map((c) => '<span>' + c + '</span>').join('') + (L === S.maxLevel && L === OPEN.rus && S.met < 1 ? '<span class="opn">💪 Откроет Руса</span>' : L === S.maxLevel && L === OPEN.duo && S.met < 2 ? '<span class="opn">💞 Откроет «Вместе»</span>' : '');
  setLane(F.includes('side'));
  let st = '';
  for (let i = ch * 10 + 1; i <= ch * 10 + 10; i++) st += `<i class="${i < S.maxLevel ? 'd' : ''} ${i === L ? 'c' : ''} ${i % 5 === 0 ? 'b' : ''}"></i>`;
  $('mSteps').innerHTML = st;
  $('mRec').innerHTML = `Нужная сила <b>${fmt(rec)}</b> · твоя <b>${fmt(P)}</b>`;
  $('mRec').className = 'rec sys ' + (P >= rec ? 'ok' : 'bad');
  $('btnSound').textContent = S.sound ? '🔊' : '🔇';
  $('dDaily').classList.toggle('hidden', !dailyReady());
  $('dMiss').classList.toggle('hidden', !missReady());
  $('dUpg').classList.toggle('hidden', !UPG.some((u) => S.upg[u.id] < u.max && S.coins >= u.cost(S.upg[u.id])));
  applyLoc(L);
  if (panel) renderPanel();
}
function toMenu() {
  clearWorld(); run = null; mode = 'menu';
  hide('hud'); hide('heroBar'); hide('result'); hide('pause'); show('menu');
  env.podium.visible = true; env.range.visible = false;
  heroMax = CFG.heroLimit;
  for (const p of env.toxic) { p.on = false; p.m.visible = false; }
  $('btnAir').classList.add('hidden');
  syncHero();
  for (const u of both()) { u.dead = false; u.base = 'idle'; u.play('idle', 0.3); u.setGun(S.upg.weapon); u.g.rotation.z = 0; }
  refreshMenu(); setMood([]); meet();
}
function pauseGame() { if (mode !== 'play') return; mode = 'pause'; show('pause'); }
// Выход из игры. Бой не закончен — запоминаем, сколько в нём уже заработано; бой решён, но итоги ещё не показаны — сразу подводим итоги, чтобы победа не пропала
const inFight = () => !!run && (mode === 'play' || mode === 'pause') && run.state === 'fight';
const keepPend = () => { if (inFight()) S.pend = { c: runCoins(0), x: run.kills }; };
function payPend() { const p = S.pend; if (!p) return; S.pend = null; S.coins += p.c; S.xp += p.x; save(); if (p.c) shopMsg('+' + fmt(p.c) + ' 🪙 за прерванный бой'); }
function closeRun() { if (run && (mode === 'play' || mode === 'pause') && run.state !== 'fight') finishRun(); }
function saveExit() { if (mode === 'loading') return; closeRun(); keepPend(); save(true); }
function quitRun() { closeRun(); keepPend(); payPend(); toMenu(); }

// ---------------------------------------------------------------- Магазин (экран — в shopui.js, прежняя версия — в backup_v11)
const ui = initShop({
  $, sfx, tone, noise, haptic, fmt, rng, clamp, dayNum, todayStr, rewardMul, get S() { return S; }, save, refresh: refreshMenu, open: (n) => openPanel(n), panel: () => panel,
  gunChanged: () => setGuns(S.upg.weapon), fitChanged: () => { if (hero) applyFit(hero, S.fit); }, preview: (id) => { if (hero) applyFit(hero, id || S.fit); },
  wallet: (hold) => { $('panelSub').innerHTML = ui.wallet(hold); },
  makeHero: () => { if (!GL.H_Polinka) return null; const u = new Unit(GL.H_Polinka, 2.0, HERO_CLIPS); prepFit(u); u.play('idle', 0); return u; },
});
const shopMsg = (t) => ui.msg(t);
// экран «Любовь» — в love.js
const love = initLove({ get S() { return S; }, fmt, sfx, haptic, save, rewardMul, todayStr, setTeam, dev: DEV, refresh: refreshMenu, msg: shopMsg, base: () => ({ dmg: duoB('dmg'), hp: duoB('hp') }),
  hearts: () => { for (let i = 0; i < 9; i++) { const e = document.createElement('div'); e.className = 'lvFl'; e.textContent = i % 3 ? '💗' : '💖'; e.style.cssText = `left:${10 + Math.random() * 80}%;font-size:${22 + Math.random() * 22}px;animation-delay:${Math.random() * 0.5}s`; e.addEventListener('animationend', () => e.remove()); document.body.appendChild(e); } } });
if (DEV) { const e = ui.ev(); e.tot = e.bal = 450; } // разработчику сразу есть что забрать и обменять

let panel = null;
function openPanel(name) { if (name === 'love' && !teamOpen('duo', S.maxLevel, S.met)) { shopMsg('🔒 Сердечко откроется после босса ' + OPEN.duo + '-го уровня'); sfx.no(); return; } panel = name; show('panel'); $('panel').classList.toggle('short', name === 'heroes'); $('panel').classList.toggle('full', SHOP_TABS.includes(name) && name !== 'fits'); $('panel').classList.toggle('fitp', name === 'fits'); document.body.classList.toggle('fitm', name === 'fits'); syncHero(); renderPanel(); $('panelBody').scrollTop = 0; sfx.click(); }
function closePanel() {
  const was = panel; panel = null; hide('panel'); document.body.classList.remove('fitm'); if (SHOP_TABS.includes(was)) ui.leave(); if (hero) syncHero();
  if (previewId && previewId !== S.hero) { previewId = null; setHero(S.hero); if (mode === 'menu') refreshMenu(); }
  previewId = null;
}
function renderPanel() {
  const P = powerOf();
  $('panelSub').innerHTML = `🪙 <b>${fmt(S.coins)}</b> &nbsp;·&nbsp; 💎 <b>${fmt(S.gems)}</b> &nbsp;·&nbsp; 💪 Сила <b>${fmt(P)}</b>`;
  let h = '';
  if (panel === 'upg') {
    $('panelTitle').textContent = 'Прокачка';
    h = '<div class="tip sys">Сила = урон × скорострельность × оружие × бонус героя. На каждом уровне написано, сколько силы нужно. Отряд стреляет вместе с героем. Монеты дают и за проигрыш.</div>';
    for (const u of UPG) {
      const k = S.upg[u.id], maxed = k >= u.max, cost = maxed ? 0 : u.cost(k), can = !maxed && S.coins >= cost;
      h += `<div class="upg"><div class="uIco">${u.icon}</div><div class="uInfo"><div class="uName">${u.name} <span>ур. ${k}</span></div>` +
        `<div class="uVal sys">${u.val(k)}${maxed ? '' : ' → <b>' + u.val(k + 1) + '</b>'}</div></div>` +
        `<button class="buy ${can ? '' : 'off'}" data-buy="${u.id}" ${maxed ? 'disabled' : ''}>${maxed ? 'МАКС' : '🪙 ' + fmt(cost)}</button></div>`;
    }
  } else if (SHOP_TABS.includes(panel)) {
    $('panelTitle').textContent = 'Магазин'; $('panelSub').innerHTML = ui.wallet(); h = ui.html(panel);
  } else if (panel === 'love') {
    $('panelTitle').textContent = 'Любовь'; $('panelSub').innerHTML = `🪙 <b>${fmt(S.coins)}</b> &nbsp;·&nbsp; 💎 <b>${fmt(S.gems)}</b>`; h = love.html();
  } else if (panel === 'heroes') {
    $('panelTitle').textContent = 'Герои';
    h = '<div class="tip sys">Нажми на героя, чтобы посмотреть. У каждого свой бонус.</div>';
    for (const hr of HEROES) {
      const own = S.heroes.includes(hr.id), sel = S.hero === hr.id, can = S.coins >= hr.cost;
      const btn = sel ? '<button class="buy sel" disabled>ВЫБРАН</button>' : own ? `<button class="buy pick" data-pick="${hr.id}">ВЫБРАТЬ</button>` : `<button class="buy ${can ? '' : 'off'}" data-hero="${hr.id}">🪙 ${fmt(hr.cost)}</button>`;
      h += `<div class="upg ${previewId === hr.id ? 'cur' : ''}" data-prev="${hr.id}"><div class="uIco">${hr.icon}</div><div class="uInfo"><div class="uName">${hr.name} <span>${hr.role}</span></div><div class="uVal sys"><b>${bonusText(hr)}</b></div></div>${btn}</div>`;
    }
  } else if (panel === 'lvls') {
    $('panelTitle').textContent = 'Уровни';
    const maxShow = Math.max(CFG.levelCount, Math.ceil(S.maxLevel / 10) * 10);
    for (let c = 1; c <= maxShow; c += 10) {
      h += `<div class="locHead">${locOf(c).icon} Глава ${(c - 1) / 10 + 1} · ${locOf(c).name}</div><div class="lvGrid">`;
      for (let L = c; L < c + 10; L++) {
        const locked = L > S.maxLevel, done = L < S.maxLevel;
        h += `<button class="lv ${locked ? 'lock' : done ? 'done' : ''} ${L === S.cur ? 'cur' : ''}" data-lv="${L}">${locked ? '🔒' : L}${locked && L % 5 ? '' : '<i>' + levelOf(L).icon + '</i>'}<small class="sys">💪${fmt(recShow(L))}</small></button>`;
      }
      h += '</div>';
    }
  } else if (panel === 'daily') {
    $('panelTitle').textContent = 'Ежедневная награда';
    const ready = dailyReady(), next = dailyNextStreak(), cur = ready ? next : S.daily.streak, mul = rewardMul();
    h = '<div class="tip sys">Заходи каждый день подряд: награда растёт. Пропустишь день, и серия начнётся заново.</div><div class="days">';
    DAILY.forEach((v, i) => {
      const d = i + 1, got = ready ? d < next : d <= cur, now = ready && d === next;
      h += `<div class="day ${got ? 'got' : ''} ${now ? 'now' : ''}">День ${d}<b>${d === 7 ? '💰' : '🪙'}</b>${fmt(v * mul)}<br>💎 ${DAILY_GEMS[i]}</div>`;
    });
    h += '</div><div style="text-align:center;margin-top:14px">' + (ready ? '<button class="playbtn green" data-claim="1" style="height:56px;font-size:22px">ЗАБРАТЬ</button>' : '<div class="tip sys">Сегодня уже забрал. Приходи завтра!</div>') + '</div>';
  } else if (panel === 'miss') {
    $('panelTitle').textContent = 'Задания на сегодня';
    h = '<div class="tip sys">Обновляются каждый день.</div>';
    S.miss.list.forEach((m, i) => {
      const ready = !m.done && m.prog >= m.goal, rw = Math.round(m.reward * rewardMul());
      const name = MISS_T[m.t] ? MISS_T[m.t].n : m.t;
      h += `<div class="upg"><div class="uIco">${m.done ? '✅' : '📋'}</div><div class="uInfo"><div class="uName" style="font-size:14px">${name}</div><div class="uVal sys">${m.prog} / ${m.goal}</div><div class="mbar"><i style="width:${(m.prog / m.goal) * 100}%"></i></div></div>` +
        (m.done ? '<button class="buy sel" disabled>ГОТОВО</button>' : `<button class="buy ${ready ? '' : 'off'}" data-miss="${i}" style="line-height:1.15">🪙 ${fmt(rw)}<br>💎 ${MISS_GEMS}</button>`) + '</div>';
    });
  }
  $('panelBody').innerHTML = h; if (SHOP_TABS.includes(panel)) ui.after(panel);
}
$('panelBody').addEventListener('click', (e) => {
  audio();
  const b = e.target.closest('button');
  if (!b) {
    const card = e.target.closest('[data-prev]');
    if (card && panel === 'heroes') { previewId = card.dataset.prev; setHero(previewId); sfx.click(); refreshMenu(); }
    return;
  }
  if (SHOP_TABS.includes(panel) && ui.click(b)) return;
  if (panel === 'love' && love.click(b)) return;
  if (b.dataset.buy) {
    const u = UPG.find((q) => q.id === b.dataset.buy), k = S.upg[u.id];
    if (k >= u.max) return;
    const cost = u.cost(k);
    if (S.coins < cost) { sfx.no(); haptic('err'); return; }
    S.coins -= cost; S.upg[u.id]++; save(); sfx.buy(); haptic('light');
    if (u.id === 'weapon') setGuns(S.upg.weapon);
    refreshMenu();
  } else if (b.dataset.hero) {
    const hr = heroById(b.dataset.hero);
    if (S.coins < hr.cost) { sfx.no(); haptic('err'); return; }
    S.coins -= hr.cost; S.heroes.push(hr.id); S.hero = hr.id; previewId = null; save(); sfx.buy(); haptic('ok');
    setHero(hr.id); refreshMenu();
  } else if (b.dataset.pick) {
    S.hero = b.dataset.pick; previewId = null; save(); sfx.click(); setHero(S.hero); refreshMenu();
  } else if (b.dataset.lv) {
    const L = +b.dataset.lv;
    if (L > S.maxLevel) { sfx.no(); return; }
    S.cur = L; save(); sfx.click(); closePanel(); refreshMenu();
  } else if (b.dataset.claim) { claimDaily(); refreshMenu(); }
  else if (b.dataset.miss) {
    const m = S.miss.list[+b.dataset.miss];
    if (!m || m.done || m.prog < m.goal) { sfx.no(); return; }
    m.done = true; const rw = Math.round(m.reward * rewardMul()); S.coins += rw; S.gems += MISS_GEMS; save(); sfx.buy(); haptic('ok'); shopMsg('+' + fmt(rw) + ' 🪙  +' + MISS_GEMS + ' 💎'); refreshMenu();
  }
});
document.querySelectorAll('[data-panel]').forEach((b) => b.addEventListener('click', () => { audio(); openPanel(b.dataset.panel); }));
$('mTeam').addEventListener('click', (e) => { const b = e.target.closest('[data-team]'); if (!b) return; audio(); sfx.click(); haptic('light'); setTeam(b.dataset.team); });
$('panelClose').addEventListener('click', () => { sfx.click(); closePanel(); });
if (LOCAL) { // кнопка видна только на своём компьютере и по домашней ссылке
  $('btnDev').classList.remove('hidden'); $('btnDev').classList.toggle('on', DEV); $('btnDev').lastChild.textContent = DEV ? 'Выйти' : 'Все уровни';
  $('btnDev').addEventListener('click', () => { location.search = DEV ? '' : '?dev'; });
}
$('btnPlay').addEventListener('click', () => { audio(); sfx.click(); startLevel(S.cur); });
$('btnSound').addEventListener('click', () => { audio(); S.sound = !S.sound; save(); refreshMenu(); sfx.click(); });
$('btnPause').addEventListener('click', () => { sfx.click(); pauseGame(); });
$('btnAir').addEventListener('click', () => { audio(); airStrike(); });
$('pResume').addEventListener('click', () => { audio(); hide('pause'); mode = 'play'; last = performance.now(); });
$('pMenu').addEventListener('click', () => { sfx.click(); quitRun(); });
$('rMain').addEventListener('click', () => { audio(); sfx.click(); if (!DEV && openStage(S.maxLevel, S.met) > S.met) toMenu(); else startLevel(S.cur); });
$('rUpg').addEventListener('click', () => { sfx.click(); toMenu(); if (!meetOn) openPanel('upg'); });
$('meetGo').addEventListener('click', () => { audio(); sfx.click(); haptic('light'); meetEnd(MEET[meetOn].team); });
$('meetNo').addEventListener('click', () => { audio(); sfx.click(); meetEnd(); });
$('rMenu').addEventListener('click', () => { sfx.click(); toMenu(); });

// ---------------------------------------------------------------- Старт
if (QS.has('debug')) window.__g = {
  get S() { return S; }, get run() { return run; }, get boss() { return boss; }, zs, barrels, gates, squad, strikes, cars, civs, bs, levelOf, airStrike,
  startLevel, toMenu, save, openPanel, closePanel, openCase: ui.openCase, showCase: ui.showCase, giveGun: ui.giveGun, ui, applyFit, spawnGate, spawnBarrel, setSpin: (v) => (spinY = v), zaps, GUNS, spawnZ: spawnZombie, setHeroX: (x) => (heroTX = x), speed: (k) => (timeScale = k),
  scene, renderer, env, world, sun, hemi, camera, get hero() { return hero; }, get pal() { return pal; }, setTeam, saveExit, quitRun, get mode() { return mode; }, love, HEROES, GL, power: powerOf, dps: fireDps, loveLv, frame: () => { updateCamera(0); updateAmbient(0); renderer.render(scene, camera); },
  snap: () => { camT = 1; updateCamera(0); updateAmbient(0); updateParticles(0); renderer.render(scene, camera); },
  sim: (sec) => { for (let i = 0; i < sec * 60 && mode === 'play'; i++) { updateGame(1 / 60); for (const u of both()) u.update(1 / 60); } return mode; },
};
(async function boot() {
  const fonts = document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]) : Promise.resolve();
  const models = ['Z_Warzombie', 'Z_Parasite', 'Z_Copzombie', 'Z_Zombiegirl', 'S_SwatGuy', 'B_Mutant', 'B_Warrok', 'H_Polinka', ...(S.team === 'pol' ? [] : ['H_Rus'])];
  const clips = ['FiringRifle', 'Idle', 'Hit', 'Dying', 'ZWalk', 'ZRun', 'ZDie', 'MWalk', 'MPunch', 'MDie'];
  let done = 0; const total = models.length + clips.length;
  const tick = () => { done++; $('lbar').style.width = (done / total) * 90 + '%'; };
  try {
    await Promise.all([...models.map((n) => loadGLB(n).then(tick)), ...clips.map((n) => loadClip(n).then(tick))]);
  } catch (e) { $('ltxt').textContent = 'Не удалось загрузить модели. Проверь интернет и открой заново.'; console.error(e); return; }
  await fonts;
  if (!cloudOk) await Promise.race([cloudWait, new Promise((r) => setTimeout(r, 3000))]); // ждём прогресс из облака, но не дольше 3 секунд
  $('ltxt').textContent = 'Готовим зомби…';
  await new Promise((r) => setTimeout(r, 30));
  ZB.Z_Warzombie = { walk: bake('Z_Warzombie', 'ZWalk', 12, 1.85, MAXZ), die: bake('Z_Warzombie', 'ZDie', 10, 1.85, MAXZ) };
  ZB.Z_Parasite = { run: bake('Z_Parasite', 'ZRun', 10, 1.8, MAXZ), die: bake('Z_Parasite', 'ZDie', 10, 1.8, MAXZ) };
  ZB.Z_Copzombie = { walk: bake('Z_Copzombie', 'ZWalk', 12, 1.9, MAXZ), die: bake('Z_Copzombie', 'ZDie', 10, 1.9, MAXZ) };
  ZB.Z_Zombiegirl = { walk: bake('Z_Zombiegirl', 'ZWalk', 12, 1.75, MAXZ), die: bake('Z_Zombiegirl', 'ZDie', 10, 1.75, MAXZ) };
  SQ = { fire: bake('S_SwatGuy', 'FiringRifle', 6, 1.85, CFG.maxSquad + 30), die: bake('S_SwatGuy', 'Dying', 10, 1.85, CFG.maxSquad * 2), run: bake('S_SwatGuy', 'ZRun', 8, 1.85, 14) };
  initRoles();
  zShadow = IM(shadowGeo, shadowMat, MAXZ); zShadow.renderOrder = 1;
  sqShadow = IM(shadowGeo, shadowMat, sqShadowN); sqShadow.renderOrder = 1;
  $('lbar').style.width = '100%';
  mode = 'menu';
  syncHero();
  toMenu();
  $('loading').style.display = 'none'; if (S.pend) { payPend(); refreshMenu(); }
  requestAnimationFrame(frame);
  if (S.gun) setTimeout(() => gunImg(S.gun), 1200); // картинку надетой пушки готовим заранее, чтобы бой не дёрнулся
})();
