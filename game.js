// =====================================================================
//  POLINKA CITY (раньше «Последний рубеж») — версия 3.
//  Модели Mixamo (game/models/mx). Зомби и солдаты отряда «запекаются»
//  в кадры и рисуются пачками (InstancedMesh) — так айфон тянет толпы.
//  Все цифры баланса — в блоке «Баланс».
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const fmt = (n) => { n = Math.round(n); return n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : String(n); };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const QS = new URLSearchParams(location.search);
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
  zombieHp: 0.3, bossHp: 26, bossSpeed: 2.5, levelCount: 30,
  gateMax: 15, gateBonusStep: 0.04,
  maxSquad: 24,         // максимум солдат в отряде
  squadDmg: 0.1,        // солдат бьёт на 10% урона героя (после 8 бойцов — ещё меньше, см. стрельбу отряда)
  squadRate: 2.0,       // выстрелов в секунду у солдата
};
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
  { id: 'H_Amy', name: 'Полинка', role: 'Блондинка', icon: '🎀', b: { dmg: 0.1 }, cost: 0, skirt: { color: 0x1f2c55, len: 0.13, top: 0.125, bottom: 0.175, y: 0.03 } },
  { id: 'H_Sophie', name: 'Софи', role: 'Уличная', icon: '🧢', b: { dmg: 0.1 }, cost: 0 },
  { id: 'H_Swat', name: 'Бастион', role: 'Спецназ', icon: '🛡️', b: { hp: 0.25 }, cost: 1500 },
  { id: 'H_Kachujin', name: 'Кайя', role: 'Воительница', icon: '⚔️', b: { rate: 0.12 }, cost: 3500 },
  { id: 'H_Claire', name: 'Клэр', role: 'Студентка', icon: '🌹', b: { coins: 0.2 }, cost: 6000 },
  { id: 'H_Survivor', name: 'Следопыт', role: 'Выживший', icon: '🧭', b: { range: 0.15, dmg: 0.05 }, cost: 10000 },
  { id: 'H_Akai', name: 'Акай', role: 'Ниндзя', icon: '🥷', b: { dmg: 0.2 }, cost: 18000 },
  { id: 'H_Jennifer', name: 'Дженни', role: 'Агент', icon: '🕶️', b: { rate: 0.2 }, cost: 30000 },
  { id: 'H_GasMask', name: 'Призрак', role: 'Сталкер', icon: '😷', b: { hp: 0.4, rate: 0.1 }, cost: 45000 },
];
const OLD_HERO_COST = { M_Swat: 1500, W_Soldier: 3500, W_Punk: 6000, M_Adventurer: 10000, W_SciFi: 18000, M_Punk: 30000, W_Casual: 45000, M_Beach: 70000 };
const heroById = (id) => HEROES.find((h) => h.id === id) || HEROES[0];
const hb = (k) => heroById(S.hero).b[k] || 0;
function bonusText(h) {
  const n = { dmg: 'урон', rate: 'скорострельность', hp: 'здоровье', coins: 'монеты', range: 'дальность' };
  return Object.entries(h.b).map(([k, v]) => '+' + Math.round(v * 100) + '% ' + n[k]).join(', ');
}
const powerOf = () => Math.round(baseDmg(S.upg.dmg) * baseRate(S.upg.rate) * wDps(S.upg.weapon) * (1 + hb('dmg')) * (1 + hb('rate')));
const UPG = [
  { id: 'dmg', name: 'Урон', icon: '💥', max: 60, cost: (k) => Math.round(40 * Math.pow(1.2, k)), val: (k) => fmt(baseDmg(k)) + ' за пулю' },
  { id: 'rate', name: 'Скорострельность', icon: '⚡', max: 60, cost: (k) => Math.round(45 * Math.pow(1.2, k)), val: (k) => baseRate(k).toFixed(1) + ' выстр./сек' },
  { id: 'hp', name: 'Здоровье', icon: '❤️', max: 50, cost: (k) => Math.round(30 * Math.pow(1.18, k)), val: (k) => baseHp(k) + ' HP' },
  { id: 'squad', name: 'Стартовый отряд', icon: '👥', max: 10, cost: (k) => Math.round(150 * Math.pow(1.45, k)), val: (k) => k + ' бойцов в начале' },
  { id: 'income', name: 'Доход', icon: '💰', max: 40, cost: (k) => Math.round(80 * Math.pow(1.3, k)), val: (k) => '+' + k * 10 + '% монет' },
  { id: 'weapon', name: 'Стартовое оружие', icon: '🔫', max: 3, cost: (k) => [600, 4000, 20000][k], val: (k) => WEAPONS[k].name + ' (' + WEAPONS[k].range + ' м)' },
];
const LOCS = [
  // светлые дневные локации: top — цвет неба вверху, sky — у горизонта (он же туман)
  { key: 'city', name: 'Город', icon: '🏙️', top: 0x4fa6ef, sky: 0xcde9fb, ground: 0xb8b2a4, road: 0xffffff, arch: 0x5d6d80, bld: [0xffc9a8, 0xa8d8ff, 0xfff0a0, 0xc4efb8, 0xf7b8d0, 0xd6c6ff], hemi: [0xffffff, 0x9c8a6a, 2.2], sun: [0xfff6e6, 2.7], key0: 1 },
  { key: 'sea', name: 'Побережье', icon: '🏖️', top: 0x2b95e6, sky: 0xc4ecff, ground: 0xe9d6a2, road: 0xfff4e4, arch: 0xf2f2f2, bld: [0xffffff], hemi: [0xffffff, 0xd0b98a, 2.3], sun: [0xfff1d0, 2.9], key0: 1.335 },
  { key: 'sakura', name: 'Сакура-парк', icon: '🌸', top: 0x77b2ee, sky: 0xffe4ee, ground: 0x84c46c, road: 0xfffaf6, arch: 0xd4382c, bld: [0xffffff], hemi: [0xfff2f6, 0x7a9a5a, 2.2], sun: [0xfff0f0, 2.6], key0: 1.122 },
];
const locOf = (L) => LOCS[Math.floor((L - 1) / 10) % LOCS.length];
// особенности уровней
const FEATS = {
  side: { icon: '➡️', name: 'Боковая дорожка', tip: 'Справа едут бонусы и ловушки. Уведи героя вправо, но зомби тогда держит только отряд' },
  fog: { icon: '🌫', name: 'Туман', tip: 'Видно только ближнюю часть дороги' },
  toxic: { icon: '☣️', name: 'Ядовитые лужи', tip: 'Не стой в зелёных лужах' },
  drop: { icon: '🪂', name: 'Сброс припасов', tip: 'С неба падают ящики с бойцами и оружием' },
  boomer: { icon: '💚', name: 'Зомби-бомбы', tip: 'Зелёные взрываются: убей их в толпе' },
  horde: { icon: '🧟', name: 'Орда', tip: 'Посреди уровня — огромная волна' },
  air: { icon: '💣', name: 'Авиаудар', tip: 'Кнопка заряжается от убийств' },
};
function featsOf(L) {
  const fixed = { 1: [], 2: ['drop'], 3: ['side'], 4: ['boomer'], 5: ['horde'], 6: ['fog', 'toxic'], 7: ['side', 'air'], 8: ['drop', 'boomer'], 9: ['side', 'toxic'], 10: ['horde', 'air'] };
  if (fixed[L]) return fixed[L];
  const r = rng(L * 131 + 7), pool = ['side', 'fog', 'toxic', 'drop', 'boomer', 'air', 'side'], out = [];
  while (out.length < 2) { const f = pool[Math.floor(r() * pool.length)]; if (!out.includes(f)) out.push(f); }
  if (L % 5 === 0) out.push('horde');
  return out;
}
const BOSS_NAMES = ['МЯСНИК', 'МУТАНТ-7', 'ПОЖИРАТЕЛЬ', 'ГРОМИЛА', 'КОШМАР', 'ВАРРОК'];

// ---------------------------------------------------------------- Сохранения
const KEY = 'lastline_v2';
const DEF = () => ({
  coins: 0, maxLevel: 1, cur: 1, xp: 0, sound: true, t: 0,
  upg: { dmg: 0, rate: 0, hp: 0, squad: 0, income: 0, weapon: 0 },
  hero: 'H_Amy', heroes: ['H_Amy', 'H_Sophie'], amy: true,
  daily: { last: '', streak: 0 }, miss: { day: '', list: [] },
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
  if (!s.heroes.includes('H_Sophie')) s.heroes.unshift('H_Sophie');
  if (!s.heroes.includes('H_Amy')) s.heroes.unshift('H_Amy');
  if (typeof j.hero === 'string' && s.heroes.includes(j.hero)) s.hero = j.hero;
  if (!j.amy) s.hero = 'H_Amy'; // один раз ставим новую главную героиню Эми
  s.amy = true;
  if (j.daily && typeof j.daily.last === 'string') s.daily = { last: j.daily.last, streak: j.daily.streak | 0 };
  if (j.miss && Array.isArray(j.miss.list)) s.miss = j.miss;
  s.maxLevel = Math.max(1, s.maxLevel); s.cur = clamp(s.cur, 1, s.maxLevel);
  return s;
}
let S = (() => {
  try {
    const v = localStorage.getItem(KEY) || localStorage.getItem('lastline_v1');
    if (v) { const s = norm(JSON.parse(v)); return s; }
  } catch (e) {}
  return DEF();
})();
const bootT = S.t; // время сохранения на этом устройстве при запуске (0 — сохранения ещё не было)
function save(keepT) {
  if (QS.has('nosave')) return; // режим для тестов: ничего не записываем
  if (!keepT) S.t = Date.now();
  const str = JSON.stringify(S);
  try { localStorage.setItem(KEY, str); } catch (e) {}
  if (tgv('6.9')) try { tg.CloudStorage.setItem(KEY, str); } catch (e) {}
}
save(true); // фиксируем перенос старого сохранения, чтобы возврат монет не повторялся (время не трогаем, иначе облачное сохранение никогда не победит)
if (tgv('6.9')) {
  try {
    tg.CloudStorage.getItem(KEY, (err, val) => {
      if (err || !val) return;
      try { const c = norm(JSON.parse(val)); if (c.t > S.t || (bootT === 0 && c.t > 0)) { S = c; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} if (mode === 'menu' && hero) { setHero(S.hero); refreshMenu(); } } } catch (e) {}
    });
  } catch (e) {}
}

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
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x4a4038);
scene.fog = new THREE.Fog(0x4a4038, 26, 95);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 220);
const hemi = new THREE.HemisphereLight(0xc4cee0, 0x4a3828, 1.7); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffb97a, 2.4); sun.position.set(-5, 10, 9); scene.add(sun);       // тёплый закат из-за спины
const fill = new THREE.DirectionalLight(0x7f9cff, 0.9); fill.position.set(6, 5, -12); scene.add(fill);   // холодный контровой спереди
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
  env.laneMat.map.offset.y = (worldZ * 14) / 240;
}
// боковая дорожка есть только на некоторых уровнях: показываем её и убираем ограждение, чтобы герой мог перейти
function setLane(on) {
  env.laneOn = on;
  for (const m of env.sep) m.visible = !on;
  env.sepPosts.visible = !on;
  for (const m of env.laneParts) m.visible = on;
}
// живое окружение (и в меню тоже): облака, волны, лепестки сакуры
let envT = 0;
function updateAmbient(dt) {
  envT += dt;
  for (const c of env.clouds) { c.position.x += dt * c.userData.v; if (c.position.x > 90) c.position.x = -90; }
  if (curLoc && curLoc.key === 'sea') {
    env.waterTex.offset.x = envT * 0.04; env.waterTex.offset.y = Math.sin(envT * 0.6) * 0.05;
    env.foam.material.opacity = 0.55 + Math.sin(envT * 2) * 0.25;
    for (let i = 0; i < env.boatBase.length; i++) { const b = env.boatBase[i]; m4.copy(b); m4.elements[13] += Math.sin(envT * 1.5 + i) * 0.12; env.boats.setMatrixAt(i, m4); }
    env.boats.instanceMatrix.needsUpdate = true;
  }
  if (curLoc && curLoc.key === 'sakura' && Math.random() < dt * 14) petal();
}
(function buildEnv() {
  // асфальт с трещинами и пятнами
  const asphalt = canvasTex(256, 512, (x, w, h) => {
    x.fillStyle = '#6e6e73'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = 85 + Math.random() * 45; x.fillStyle = `rgba(${v},${v},${v + 4},0.5)`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(60,58,56,${0.08 + Math.random() * 0.12})`; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 40, 8 + Math.random() * 30, Math.random() * 3, 0, 7); x.fill(); }
    x.strokeStyle = 'rgba(15,15,15,0.7)'; x.lineWidth = 1.5;
    for (let i = 0; i < 10; i++) { x.beginPath(); let px = Math.random() * w, py = Math.random() * h; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (Math.random() - 0.5) * 40; py += Math.random() * 30; x.lineTo(px, py); } x.stroke(); }
  }, [1, 14]);
  env.groundMat = new THREE.MeshLambertMaterial({ color: 0x3b352e });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), env.groundMat);
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.05, -90); scene.add(ground);
  env.roadMat = new THREE.MeshLambertMaterial({ map: asphalt, color: 0xffffff });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(R * 2 + 0.2, 240), env.roadMat);
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -100); scene.add(road);
  const lineMat = new THREE.MeshLambertMaterial({ color: 0xcfc6a0 });
  const dashes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 2.4).rotateX(-Math.PI / 2), lineMat, 44);
  for (let i = 0; i < 44; i++) { m4.makeTranslation(0, 0.01, 10 - i * 5.2); dashes.setMatrixAt(i, m4); }
  scene.add(dashes);
  const edgeGeo = new THREE.PlaneGeometry(0.14, 240).rotateX(-Math.PI / 2);
  const concrete = canvasTex(64, 256, (x, w, h) => { x.fillStyle = '#8d8a82'; x.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { const v = 100 + Math.random() * 60; x.fillStyle = `rgba(${v},${v - 4},${v - 10},0.4)`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } x.fillStyle = 'rgba(40,30,20,0.35)'; x.fillRect(0, h * 0.7, w, h * 0.3); }, [1, 40]);
  const wallGeo = new THREE.BoxGeometry(0.55, 0.9, 240);
  const wallMat = new THREE.MeshLambertMaterial({ map: concrete });
  const fenceMat = new THREE.MeshLambertMaterial({ color: 0x2c3036 });
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(edgeGeo, lineMat); e.position.set(s * (R - 0.15), 0.011, -100); scene.add(e);
    const w = new THREE.Mesh(wallGeo, wallMat); w.position.set(s * (R + 0.38), 0.45, -100); scene.add(w);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 240), fenceMat); rail.position.set(s * (R + 0.38), 1.55, -100); scene.add(rail);
    if (s > 0) env.sep = [w, rail]; // ограждение между основной и боковой дорожкой
  }
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 1.2, 0.1), fenceMat, 30);
  env.sepPosts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 1.2, 0.1), fenceMat, 30);
  let k = 0;
  for (let i = 0; i < 30; i++) {
    m4.makeTranslation(-(R + 0.38), 1.45, 8 - i * 6); posts.setMatrixAt(i, m4);
    m4.makeTranslation(R + 0.38, 1.45, 8 - i * 6); env.sepPosts.setMatrixAt(i, m4);
  }
  scene.add(posts, env.sepPosts);
  // разрушенные дома с окнами
  const winTex = canvasTex(128, 256, (x, w, h) => {
    x.fillStyle = '#8a8378'; x.fillRect(0, 0, w, h);
    for (let yy = 8; yy < h - 8; yy += 26) for (let xx = 8; xx < w - 8; xx += 24) { const lit = Math.random() < 0.08; x.fillStyle = lit ? '#ffb869' : Math.random() < 0.5 ? '#1c1d20' : '#2b2f35'; x.fillRect(xx, yy, 14, 16); }
    for (let i = 0; i < 400; i++) { x.fillStyle = 'rgba(30,25,20,0.25)'; x.fillRect(Math.random() * w, Math.random() * h, 3, 8); }
  });
  winTex.wrapS = winTex.wrapT = THREE.RepeatWrapping; winTex.repeat.set(2, 3);
  const r = rng(12345), N = 70, V = new THREE.Vector3(), Q = new THREE.Quaternion(), SC = new THREE.Vector3();
  env.bld = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: winTex }), N);
  env.bldIdx = [];
  for (let i = 0; i < N; i++) {
    const s = i % 2 ? 1 : -1, w = 3 + r() * 6, h = 4 + r() * 14, d = 3 + r() * 7;
    V.set(s * (R + 3 + (s > 0 ? 5 : 0) + w / 2 + r() * 14), h / 2, 12 - (i >> 1) * 5.5 - r() * 3); SC.set(w, h, d);
    m4.compose(V, Q, SC); env.bld.setMatrixAt(i, m4);
    env.bldIdx.push(Math.floor(r() * 4)); env.bld.setColorAt(i, WHITE);
  }
  scene.add(env.bld);
  // сгоревшие машины вдоль обочины
  const carM = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const cars = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 1.1, 4), carM, 8), roofs = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.6, 2), carM, 8);
  for (let i = 0; i < 8; i++) {
    const s = i % 2 ? 1 : -1, x = s > 0 ? SL_X + 3.4 + r() * 1.5 : -(R + 2 + r() * 1.5), z = -6 - i * 12 - r() * 6, a = (r() - 0.5) * 0.6;
    m4.makeRotationY(a); m4.setPosition(x, 0.55, z); cars.setMatrixAt(i, m4);
    m4.makeRotationY(a); m4.setPosition(x, 1.35, z + 0.2); roofs.setMatrixAt(i, m4);
  }
  { const cc = [0xe53935, 0x1e88e5, 0xfdd835, 0x43a047, 0xffffff, 0xff8f00, 0x8e24aa, 0x00acc1];
    for (let i = 0; i < 8; i++) { tmpC.setHex(cc[i]); cars.setColorAt(i, tmpC); roofs.setColorAt(i, tmpC); } }
  scene.add(cars, roofs); env.cars = cars; env.roofs = roofs;
  const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 5, 0.14), M(0x24272b), 16);
  for (let i = 0; i < 16; i++) { m4.makeTranslation(i % 2 ? SL_X + 2.1 : -(R + 1.4), 2.5, 4 - (i >> 1) * 14); lamps.setMatrixAt(i, m4); }
  scene.add(lamps);

  // ---- боковая дорожка справа за ограждением
  const laneTex = env.roadMat.map.clone(); laneTex.needsUpdate = true;
  env.laneMat = new THREE.MeshLambertMaterial({ map: laneTex, color: 0xd8d2c8 });
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 240), env.laneMat); // от края основной дороги до внешней стены
  lane.rotation.x = -Math.PI / 2; lane.position.set(SL_X - 0.65, 0.002, -100); scene.add(lane);
  const lw = new THREE.Mesh(wallGeo, wallMat); lw.position.set(SL_X + 1.85, 0.45, -100); scene.add(lw);
  const lr = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 240), fenceMat); lr.position.set(SL_X + 1.85, 1.55, -100); scene.add(lr);
  const laneLine = new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ color: 0xffb340 })); laneLine.position.set(SL_X - 1.45, 0.012, -100); scene.add(laneLine);
  const posts2 = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 1.2, 0.1), fenceMat, 32);
  for (let i = 0; i < 32; i++) { m4.makeTranslation(SL_X + 1.85, 1.45, 8 - i * 6); posts2.setMatrixAt(i, m4); }
  scene.add(posts2);
  const arrows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.2, 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTex(64, 96, (x) => { x.fillStyle = 'rgba(255,190,70,0.75)'; x.beginPath(); x.moveTo(32, 4); x.lineTo(60, 44); x.lineTo(42, 44); x.lineTo(42, 92); x.lineTo(22, 92); x.lineTo(22, 44); x.lineTo(4, 44); x.closePath(); x.fill(); }), transparent: true, depthWrite: false }), 12);
  for (let i = 0; i < 12; i++) { m4.makeTranslation(SL_X, 0.015, 6 - i * 16); arrows.setMatrixAt(i, m4); }
  scene.add(arrows);

  // ---- мусор, кусты, пятна, горящие бочки
  const props = (geo, mat, n, place) => {
    const im = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) { const p = place(i); m4.compose(V.set(p[0], p[1], p[2]), Q.setFromAxisAngle(V2.set(0, 1, 0), p[3] || 0), SC.set(p[4] || 1, p[5] || p[4] || 1, p[6] || p[4] || 1)); im.setMatrixAt(i, m4); }
    scene.add(im); return im;
  };
  const side = (i) => (i % 2 ? SL_X + 2.4 + r() * 1.2 : -(R + 0.9 + r() * 1.6));
  env.tires = props(new THREE.TorusGeometry(0.33, 0.14, 6, 12).rotateX(Math.PI / 2), M(0x18191b), 16, (i) => [side(i), 0.14, -r() * 185 + 10, r() * 3, 1]);
  env.cones = props(new THREE.ConeGeometry(0.22, 0.6, 8), M(0xe0661c), 14, (i) => [i % 2 ? SL_X + 1.3 : -(R + 0.8), 0.3, -r() * 185 + 10, 0, 1]);
  env.boxes = props(new THREE.BoxGeometry(0.8, 0.7, 0.8), M(0x6b5236), 14, (i) => [side(i), 0.35, -r() * 185 + 10, r() * 3, 0.8 + r() * 0.6]);
  env.bush = props(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x334a2a, flatShading: true }), 46, (i) => [i % 2 ? SL_X + 2.6 + r() * 2 : -(R + 1.2 + r() * 2.2), 0.4, -r() * 185 + 10, r() * 3, 0.7 + r() * 0.9, 0.6 + r() * 0.7]);
  env.stains = props(new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a0d0b, transparent: true, opacity: 0.45, depthWrite: false }), 16, (i) => [(r() * 2 - 1) * (R - 0.8), 0.006, -r() * 185 + 10, r() * 3, 0.5 + r() * 1.1, 1, 0.4 + r() * 0.8]);
  env.fireBar = props(new THREE.CylinderGeometry(0.38, 0.38, 0.95, 10), M(0x5a2d1a), 8, (i) => [i % 2 ? SL_X + 2.2 : -(R + 1.0), 0.47, 4 - i * 23 - r() * 6, 0, 1]);
  env.fireSpots = [];
  for (let i = 0; i < env.fireBar.count; i++) { const m = new THREE.Matrix4(); env.fireBar.getMatrixAt(i, m); env.fireSpots.push(m); }
  // едет только боковая дорожка (как лента); основная дорога и город стоят на месте
  for (const im of [posts2, arrows]) addScroller(im);
  env.laneParts = [lane, lw, lr, laneLine, posts2, arrows];
  // ядовитые лужи (пул)
  env.toxic = [];
  const toxTex = canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(160,255,90,0.85)'); g.addColorStop(0.6, 'rgba(70,200,40,0.6)'); g.addColorStop(1, 'rgba(40,120,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 14; i++) { x.fillStyle = 'rgba(220,255,160,0.5)'; x.beginPath(); x.arc(30 + Math.random() * 68, 30 + Math.random() * 68, 3 + Math.random() * 6, 0, 7); x.fill(); } });
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: toxTex, transparent: true, depthWrite: false, toneMapped: false }));
    m.position.y = 0.02; m.visible = false; scene.add(m); env.toxic.push({ m, on: false, x: 0, z: 0 });
  }
  env.fireGlow = [];
  for (let i = 0; i < 8; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xff9a40 })); s.scale.setScalar(2.4); scene.add(s); env.fireGlow.push(s); }
  // дым вдалеке
  const smokeTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(40,36,34,0.55)'); g.addColorStop(1, 'rgba(40,36,34,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  env.smoke = [];
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false }));
    s.userData = { x: (i % 2 ? 1 : -1) * (14 + r() * 20), z: -55 - r() * 40, t: r() * 8 };
    scene.add(s); env.smoke.push(s);
  }

  // арка-ворота зоны
  env.archM = new THREE.MeshLambertMaterial({ color: 0x5d6d80 }); const archM = env.archM;
  env.arch = new THREE.Group(); scene.add(env.arch);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 9, 0.9), archM); p.position.set(s > 0 ? SL_X + 2.2 : -(R + 1.6), 4.5, 0); env.arch.add(p); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(R * 2 + 4.2 + 4.8, 1.4, 1), archM); beam.position.set(2.4, 9, 0); env.arch.add(beam);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
  env.signCtx = cv.getContext('2d'); env.signTex = new THREE.CanvasTexture(cv); env.signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.3), new THREE.MeshBasicMaterial({ map: env.signTex }));
  sign.position.set(0, 9, 0.55); env.arch.add(sign);
  env.arch.position.z = -52;
  // мешки с песком — рубеж
  const bags = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.22, 0.5, 2, 6).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x9c8a66 }), 40);
  k = 0;
  for (const s of [-1, 1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 6 - row; i++) {
    const x = s * (1.6 + i * 0.5 + row * 0.25);
    if (Math.abs(x) > R - 0.2) continue;
    m4.makeRotationY((r() - 0.5) * 0.3); m4.setPosition(x, 0.2 + row * 0.36, -1.6 + (r() - 0.5) * 0.1);
    bags.setMatrixAt(k++, m4);
  }
  bags.count = k; scene.add(bags);
  // подиум героя в меню
  env.podium = new THREE.Group();
  const pd = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.25, 32), M(0x22272e)); pd.position.y = 0.125;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.05, 6, 48), new THREE.MeshBasicMaterial({ color: 0xffa630 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.26;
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
function drawSign(text) {
  const c = env.signCtx;
  c.fillStyle = '#1a1d21'; c.fillRect(0, 0, 512, 96);
  c.fillStyle = '#e09a2a'; for (let i = -1; i < 14; i++) { c.beginPath(); c.moveTo(i * 40, 0); c.lineTo(i * 40 + 20, 0); c.lineTo(i * 40 + 10, 10); c.lineTo(i * 40 - 10, 10); c.fill(); }
  c.fillRect(0, 86, 512, 10);
  c.fillStyle = '#f1e6cf'; c.font = '42px "Russo One", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, 256, 50); env.signTex.needsUpdate = true;
}
// ---------------------------------------------------------------- Декорации локаций
(function buildThemes() {
  const r = rng(777), V = new THREE.Vector3(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), E = new THREE.Euler(), c = new THREE.Color();
  const inst = (geo, mat, n, place) => {
    const im = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) {
      const p = place(i);
      E.set(p.rx || 0, p.ry || 0, p.rz || 0); Q.setFromEuler(E);
      SC.set(p.sx || p.s || 1, p.sy || p.s || 1, p.sz || p.s || 1); V.set(p.x, p.y, p.z);
      m4.compose(V, Q, SC); im.setMatrixAt(i, m4);
      if (p.c !== undefined) im.setColorAt(i, c.setHex(p.c));
    }
    scene.add(im); return im;
  };
  const Zs = (n) => Array.from({ length: n }, (_, i) => 10 - (i / n) * 185 - r() * 4);
  const leftX = () => -(R + 1.6 + r() * 2.2), rightX = () => SL_X + 2.6 + r() * 2;
  const T = (env.themes = { city: [], sea: [], sakura: [] });
  const trunkM = new THREE.MeshLambertMaterial({ color: 0x7a5236 });
  const leafM = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });

  // ---- облака (во всех локациях)
  const cloudTex = canvasTex(128, 64, (x) => { x.fillStyle = 'rgba(255,255,255,0.95)'; for (let i = 0; i < 7; i++) { x.beginPath(); x.ellipse(24 + i * 13 + Math.random() * 6, 36 - Math.sin(i / 6 * Math.PI) * 12, 16 + Math.random() * 8, 12 + Math.random() * 6, 0, 0, 7); x.fill(); } });
  env.clouds = [];
  for (let i = 0; i < 12; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false }));
    s.position.set(-90 + r() * 180, 26 + r() * 18, -110 - r() * 60); s.scale.set(30 + r() * 20, 14 + r() * 8, 1);
    s.userData.v = 0.6 + r() * 0.8; scene.add(s); env.clouds.push(s);
  }

  // ---- город: деревья вдоль тротуаров (+ дома, машины, мусор)
  { const n = 34, zz = Zs(n), xs = zz.map((_, i) => (i % 2 ? rightX() : leftX()));
    T.city.push(inst(new THREE.CylinderGeometry(0.15, 0.2, 1.6, 6), trunkM, n, (i) => ({ x: xs[i], y: 0.8, z: zz[i] })));
    T.city.push(inst(new THREE.IcosahedronGeometry(1.1, 1), leafM, n, (i) => ({ x: xs[i], y: 2.3, z: zz[i], s: 0.9 + r() * 0.5, c: [0x4caf50, 0x66bb6a, 0x2e9e44, 0x8bc34a][i % 4] }))); }
  T.city.push(env.bld, env.cars, env.roofs, env.tires, env.boxes, env.bush);

  // ---- побережье: море слева, пляж, пальмы, зонтики, домики, лодки
  env.waterTex = canvasTex(256, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1d97d6'); g.addColorStop(1, '#3cc0e6'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) { x.strokeStyle = `rgba(255,255,255,${0.12 + Math.random() * 0.35})`; x.lineWidth = 2; x.beginPath(); const yy = Math.random() * h, xx = Math.random() * w; x.moveTo(xx, yy); x.quadraticCurveTo(xx + 10, yy - 4, xx + 22, yy); x.stroke(); }
  }, [26, 30]);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(240, 280), new THREE.MeshLambertMaterial({ map: env.waterTex }));
  water.rotation.x = -Math.PI / 2; water.position.set(-(R + 6.5 + 120), 0.01, -110); scene.add(water); T.sea.push(water);
  env.foam = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 280), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }));
  env.foam.rotation.x = -Math.PI / 2; env.foam.position.set(-(R + 6.5), 0.03, -110); scene.add(env.foam); T.sea.push(env.foam);
  { const n = 30, zz = Zs(n), xs = zz.map((_, i) => (i % 2 ? SL_X + 2.8 + r() * 4 : -(R + 1.6 + r() * 3.6))), lean = zz.map(() => (r() - 0.5) * 0.5);
    T.sea.push(inst(new THREE.CylinderGeometry(0.13, 0.22, 4.4, 6).translate(0, 2.2, 0), new THREE.MeshLambertMaterial({ color: 0x9a7348 }), n, (i) => ({ x: xs[i], y: 0, z: zz[i], rz: lean[i] })));
    T.sea.push(inst(new THREE.ConeGeometry(1.9, 0.9, 7), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), n, (i) => ({ x: xs[i] - Math.sin(lean[i]) * 4.4, y: 4.4, z: zz[i], c: [0x2e9e44, 0x3fb24f, 0x1f8a3a][i % 3] }))); }
  { const n = 16, zz = Zs(n), xs = zz.map(() => -(R + 2.2 + r() * 3)), cols = [0xff5252, 0xffd740, 0x40c4ff, 0xff80ab, 0x69f0ae];
    T.sea.push(inst(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 4).translate(0, 1.1, 0), M(0xeeeeee), n, (i) => ({ x: xs[i], y: 0, z: zz[i] })));
    T.sea.push(inst(new THREE.ConeGeometry(1.3, 0.55, 10), new THREE.MeshLambertMaterial({ color: 0xffffff }), n, (i) => ({ x: xs[i], y: 2.2, z: zz[i], c: cols[i % cols.length] }))); }
  { const n = 14, zz = Zs(n), xs = zz.map(() => SL_X + 6 + r() * 6), ry = zz.map(() => (r() - 0.5) * 0.4), cols = [0xffffff, 0xfff3c4, 0xc8f0ff, 0xffd6e0, 0xd8ffd0], roofC = [0x42a5f5, 0xef5350, 0x26a69a, 0xffa726];
    T.sea.push(inst(new THREE.BoxGeometry(3.2, 2.6, 3).translate(0, 1.3, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), n, (i) => ({ x: xs[i], y: 0, z: zz[i], ry: ry[i], c: cols[i % cols.length] })));
    T.sea.push(inst(new THREE.ConeGeometry(2.6, 1.4, 4).rotateY(Math.PI / 4).translate(0, 3.3, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), n, (i) => ({ x: xs[i], y: 0, z: zz[i], ry: ry[i], c: roofC[i % roofC.length] }))); }
  { const n = 10, cols = [0xffffff, 0xff7043, 0x42a5f5];
    env.boats = inst(new THREE.BoxGeometry(1.6, 0.6, 4).translate(0, 0.3, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), n, (i) => ({ x: -(R + 14 + r() * 40), y: 0, z: -15 - r() * 110, ry: r() * 3, c: cols[i % 3] }));
    env.boatBase = []; for (let i = 0; i < n; i++) { const m = new THREE.Matrix4(); env.boats.getMatrixAt(i, m); env.boatBase.push(m); }
    T.sea.push(env.boats); }

  // ---- сакура-парк: цветущие деревья, каменные фонари, красные ворота
  { const n = 40, zz = Zs(n), xs = zz.map((_, i) => (i % 2 ? SL_X + 2.4 + r() * 3 : -(R + 1.6 + r() * 3))), cols = [0xffb7d5, 0xffc9e0, 0xff9cc6, 0xffd6e7];
    T.sakura.push(inst(new THREE.CylinderGeometry(0.16, 0.26, 2.2, 6).translate(0, 1.1, 0), new THREE.MeshLambertMaterial({ color: 0x5a3a2a }), n, (i) => ({ x: xs[i], y: 0, z: zz[i] })));
    T.sakura.push(inst(new THREE.IcosahedronGeometry(1.5, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), n, (i) => ({ x: xs[i], y: 2.9, z: zz[i], s: 0.9 + r() * 0.6, sy: 0.8, c: cols[i % 4] }))); }
  { const n = 18, zz = Zs(n), xs = zz.map((_, i) => (i % 2 ? SL_X + 2.0 : -(R + 1.0)));
    T.sakura.push(inst(new THREE.BoxGeometry(0.45, 1.3, 0.45).translate(0, 0.65, 0), M(0x9e9a92), n, (i) => ({ x: xs[i], y: 0, z: zz[i] })));
    T.sakura.push(inst(new THREE.BoxGeometry(0.7, 0.3, 0.7), new THREE.MeshBasicMaterial({ color: 0xffd58a }), n, (i) => ({ x: xs[i], y: 1.45, z: zz[i] }))); }
  { // красные ворота-тории над дорогой
    const n = 4, zz = [-18, -40, -64, -90], torM = new THREE.MeshLambertMaterial({ color: 0xd4382c });
    T.sakura.push(inst(new THREE.CylinderGeometry(0.28, 0.32, 6, 10).translate(0, 3, 0), torM, n * 2, (i) => ({ x: i % 2 ? SL_X + 1.9 : -(R + 0.9), y: 0, z: zz[i >> 1] })));
    T.sakura.push(inst(new THREE.BoxGeometry(R * 2 + 6.8, 0.5, 0.6), torM, n, (i) => ({ x: (SL_X + 1.9 - R - 0.9) / 2, y: 6.2, z: zz[i] })));
    T.sakura.push(inst(new THREE.BoxGeometry(R * 2 + 5.5, 0.3, 0.4), M(0x2b2b2b), n, (i) => ({ x: (SL_X + 1.9 - R - 0.9) / 2, y: 5.3, z: zz[i] }))); }
})();
// лепестки сакуры медленно падают
function petal() {
  pPtr = (pPtr + 1) % MAXP; const p = ps[pPtr];
  Object.assign(p, { on: true, x: (Math.random() * 2 - 1) * 9, y: 8 + Math.random() * 3, z: -2 - Math.random() * 40, vx: 0.4 + Math.random() * 0.6, vy: -0.6, vz: 0.3, g: 0.15, life: 6, max: 6, s: 0.55 });
  pMesh.setColorAt(p.i, tmpC.setHex(Math.random() < 0.5 ? 0xffb7d5 : 0xffd6e7)); pColorDirty = true;
}
// небо: вертикальный градиент
function skyTex(top, bottom) {
  const t = canvasTex(4, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#' + top.toString(16).padStart(6, '0')); g.addColorStop(0.75, '#' + bottom.toString(16).padStart(6, '0')); g.addColorStop(1, '#' + bottom.toString(16).padStart(6, '0')); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  return t;
}
let curLoc = null;
function applyLoc(L) {
  const loc = locOf(L);
  if (loc === curLoc) return; curLoc = loc;
  if (scene.background && scene.background.isTexture) scene.background.dispose();
  scene.background = skyTex(loc.top, loc.sky); scene.fog.color.setHex(loc.sky);
  env.groundMat.color.setHex(loc.ground); env.roadMat.color.setHex(loc.road); env.laneMat.color.setHex(loc.road);
  env.archM.color.setHex(loc.arch);
  hemi.color.setHex(loc.hemi[0]); hemi.groundColor.setHex(loc.hemi[1]); hemi.intensity = loc.hemi[2];
  sun.color.setHex(loc.sun[0]); sun.intensity = loc.sun[1];
  for (const [k, list] of Object.entries(env.themes)) for (const o of list) o.visible = k === loc.key;
  if (loc.key === 'city') { for (let i = 0; i < env.bldIdx.length; i++) env.bld.setColorAt(i, tmpC.setHex(loc.bld[i % loc.bld.length])); env.bld.instanceColor.needsUpdate = true; }
  // мрачное убираем: дым, горящие бочки, пятна
  for (const s of env.smoke) s.visible = false;
  for (const g of env.fireGlow) g.visible = false;
  env.fireBar.visible = false; env.stains.visible = false;
  drawSign(loc.icon + ' ' + loc.name.toUpperCase());
}

// ---------------------------------------------------------------- Загрузка моделей и анимаций
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const GL = {}, glP = {}, CLIPS = {};
function loadGLB(name) {
  if (!glP[name]) {
    glP[name] = new Promise((res, rej) => loader.load('models/mx/' + name + '.glb', (g) => {
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        const conv = (m) => new THREE.MeshLambertMaterial({ color: m.color ? m.color.clone() : 0xffffff, map: m.map || null, alphaTest: 0.35, side: THREE.DoubleSide });
        o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
        o.frustumCulled = false;
      });
      g.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g.scene);
      g.unitScale = 1 / Math.max(0.001, box.max.y - box.min.y);
      let hips = null; g.scene.traverse((o) => { if (!hips && o.isBone && /Hips$/.test(o.name)) hips = o; });
      g.hipsY = hips ? hips.position.y : 0;
      GL[name] = g; res(g);
    }, undefined, rej));
  }
  return glP[name];
}
async function loadClip(name) { const g = await loadGLB('A_' + name); CLIPS[name] = g.animations[0]; }
// подгоняем анимацию под рост персонажа (анимации сняты на эталонной фигуре)
function fitClip(clip, gl) {
  const out = clip.clone();
  out.tracks = out.tracks.filter((t) => !t.name.endsWith('.position') || /Hips\.position$/.test(t.name));
  const ht = out.tracks.find((t) => /Hips\.position$/.test(t.name));
  if (ht && gl.hipsY) {
    const k = gl.hipsY / (ht.values[1] || 1);
    if (isFinite(k) && k > 0.2 && k < 5) { ht.values = ht.values.slice(); for (let i = 0; i < ht.values.length; i++) ht.values[i] *= k; }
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
    if (tier === this.tier || !this.wrist) return;
    this.tier = tier;
    const len = buildGun(this.gun, tier);
    this.muzzle.position.set(0, 0.02, -len - 0.3); this.gun.add(this.muzzle);
  }
  play(key, fade = 0.2, once = false) {
    const a = this.acts[key] || this.acts.idle; if (!a) return;
    if (this.cur === a && !once) return;
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; a.enabled = true; a.setEffectiveWeight(1); a.play();
    if (this.cur && this.cur !== a) this.cur.crossFadeTo(a, fade, false);
    this.cur = a;
  }
  flash(v) { for (const m of this.mats) m.emissive.setScalar(v); }
  update(dt) {
    this.mixer.update(dt);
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

// оружие в руке
function buildGun(group, tier) {
  for (let i = group.children.length - 1; i >= 0; i--) { const c = group.children[i]; group.remove(c); if (c.geometry) c.geometry.dispose(); }
  const w = WEAPONS[tier];
  const add = (ww, hh, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, d), M(c)); m.position.set(x, y, z); group.add(m); };
  add(0.13, 0.17, w.len, w.color, 0, 0, -w.len / 2 + 0.1);
  add(0.07, 0.07, 0.3, 0x1d1f22, 0, 0.02, -w.len - 0.05);
  add(0.09, 0.22, 0.12, 0x222222, 0, -0.15, 0.02);
  if (tier >= 1) add(0.09, 0.26, 0.12, 0x333333, 0, -0.18, -w.len * 0.4);
  if (tier >= 2) add(0.11, 0.15, 0.32, 0x2a2a2a, 0, -0.02, 0.3);
  if (tier >= 3) add(0.24, 0.24, 0.28, 0x3a3a3a, -0.04, -0.13, -w.len * 0.35);
  if (tier === 4) { add(0.2, 0.2, 0.5, 0x555b63, 0, 0, -w.len - 0.2); add(0.05, 0.05, 0.55, 0xaaaaaa, 0.07, 0.07, -w.len - 0.25); }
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
    const im = IM(merged, mats, max); im.setColorAt(0, WHITE); im.count = 0; im.visible = false;
    allBakedIM.push(im); frames.push(im);
  }
  act.stop(); mixer.stopAllAction();
  return { nf, dur: clip.duration, im: frames };
}

// ---------------------------------------------------------------- Зомби
const ZT = [
  { model: 'Z_Warzombie', anim: 'walk', s: 1.0, hp: 1, spd: 1, tint: [1, 1, 1], dmg: 1 },       // обычный
  { model: 'Z_Parasite', anim: 'run', s: 1.0, hp: 0.5, spd: 1.7, tint: [1, 1, 1], dmg: 1 },     // бегун
  { model: 'Z_Copzombie', anim: 'walk', s: 1.5, hp: 4, spd: 0.75, tint: [1.4, 0.75, 0.7], dmg: 3 }, // громила
  { model: 'Z_Zombiegirl', anim: 'walk', s: 0.95, hp: 0.8, spd: 1.15, tint: [1, 1, 1], dmg: 1 }, // зомби-девушка
  { model: 'Z_Warzombie', anim: 'walk', s: 1.1, hp: 0.7, spd: 1.05, tint: [0.5, 1.9, 0.45], dmg: 2, boom: true }, // зомби-бомба
];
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
    Object.assign(z, { on: true, type, x, z: zz, hp, max: hp, spd, dmg, at: Math.random() * 2, dying: false, dt: 0, flash: 0, burn: 0, yaw: 0 });
    zActive++; return z;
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
function addSoldiers(n, fromX, fromZ) {
  let added = 0;
  for (let k = 0; k < n && squad.length < CFG.maxSquad; k++) {
    squad.push({ x: fromX !== undefined ? fromX + (Math.random() - 0.5) : heroX, z: fromZ !== undefined ? fromZ : 1.5, shotT: Math.random() * 0.5, ph: Math.random() });
    added++;
  }
  return added;
}
function killSoldier() {
  const s = squad.pop(); if (!s) return false;
  dyingSq.push({ x: s.x, z: s.z, t: 0 });
  burst(s.x, 1, s.z, 0x9a1c1c, 6, 4);
  return true;
}
function renderCrowds() {
  for (const im of allBakedIM) im.count = 0;
  let sc = 0;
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
    else if (z.burn > 0) tmpC.setRGB(2.2, 1.1, 0.5);
    else tmpC.setRGB(T.tint[0], T.tint[1], T.tint[2]);
    im.setColorAt(k, tmpC);
    if (sc < MAXZ) setIM(zShadow, sc++, z.x, 0.03, z.z, s, 1, s);
  }
  zShadow.count = sc; zShadow.instanceMatrix.needsUpdate = true;
  // солдаты отряда (смотрят вперёд, то есть поворот π)
  let ss = 0;
  const putS = (an, f, x, z, col, sc2 = 1) => {
    const im = an.im[f], k = im.count++;
    m4.makeRotationY(Math.PI); m4.scale(V1.set(sc2, sc2, sc2)); m4.setPosition(x, 0, z);
    im.setMatrixAt(k, m4); im.setColorAt(k, col);
  };
  const base = tmpC.clone();
  for (const s of squad) {
    const an = SQ.fire, f = (((s.ph * an.nf) | 0) + ((performance.now() / 1000 / an.dur) * an.nf | 0)) % an.nf;
    putS(an, f, s.x, s.z, base.setRGB(1, 1, 1));
    if (ss < sqShadowN) setIM(sqShadow, ss++, s.x, 0.03, s.z, 0.8, 1, 0.8);
  }
  for (const d of dyingSq) { const an = SQ.die; putS(an, Math.min(an.nf - 1, ((d.t / 0.8) * an.nf) | 0), d.x, d.z, base.setRGB(1, 1, 1)); }
  for (const r of recruitsVis) putS(SQ.fire, 0, r.x, r.z, base.setRGB(2.2, 1.7, 0.45), 0.8); // золотые
  sqShadow.count = ss; sqShadow.instanceMatrix.needsUpdate = true;
  for (const im of allBakedIM) { im.visible = im.count > 0; if (im.count) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; } }
}

// ---------------------------------------------------------------- Пули (трассеры), частицы, надписи
const MAXB = 420;
const bMesh = IM(new THREE.BoxGeometry(0.1, 0.1, 1.6), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }), MAXB);
const bs = []; for (let i = 0; i < MAXB; i++) bs.push({ i, on: false, x: 0, y: 1.3, z: 0, vx: 0, dmg: 0, left: 0 });
let bPtr = 0;
function fireBullet(x, y, z, dmg, range, spread, vxAdd = 0) {
  for (let q = 0; q < MAXB; q++) {
    bPtr = (bPtr + 1) % MAXB; const b = bs[bPtr];
    if (b.on) continue;
    b.on = true; b.x = x; b.y = y; b.z = z; b.dmg = dmg; b.left = range;
    b.vx = (Math.random() * 2 - 1) * spread * CFG.bulletSpeed + vxAdd;
    return b;
  }
  return null;
}
const MAXP = 500;
const pMesh = IM(new THREE.BoxGeometry(0.15, 0.15, 0.15), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAXP);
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
function casing(x, y, z) {
  pPtr = (pPtr + 1) % MAXP; const p = ps[pPtr];
  Object.assign(p, { on: true, x, y, z, vx: 2 + Math.random() * 2, vy: 3 + Math.random() * 2, vz: 1 + Math.random(), life: 0.5, max: 0.5, g: 20, s: 0.6 });
  pMesh.setColorAt(p.i, tmpC.setHex(0xe8b540)); pColorDirty = true;
}
function updateParticles(dt) {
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
// Ворота в духе Z Route: математика с отрядом (+ − × ÷), здоровье и пушки. На воротах нарисованы иконки.
// kind: 'add' (±N бойцов), 'mul' (×/÷ бойцов, val — индекс в MUL_TXT), 'hp' (±% здоровья), 'gun' (оружие под замком), 'roul' (рулетка бойцов)
const MUL_TXT = ['÷3', '÷2', '×1', '×2', '×3'], MUL_K = [1 / 3, 0.5, 1, 2, 3];
const GATE_LABEL = { add: 'БОЙЦЫ', mul: 'БОЙЦЫ', hp: 'ЗДОРОВЬЕ', gun: 'ОРУЖИЕ', roul: 'РУЛЕТКА' };
function makeGate() {
  const g = new THREE.Group(), postM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const post = new THREE.BoxGeometry(0.24, 3.0, 0.24);
  const pl = new THREE.Mesh(post, postM), pr = new THREE.Mesh(post, postM), top = new THREE.Mesh(new THREE.BoxGeometry(1, 0.26, 0.26), postM);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  g.add(pl, pr, top, panel); g.visible = false; scene.add(g);
  return { g, pl, pr, top, panel, postM, cv, ctx: cv.getContext('2d'), tex, mat, on: false };
}
const gates = []; for (let i = 0; i < 8; i++) gates.push(makeGate());
const gateShootable = (g) => g.lock <= 0 && g.val < g.max && (g.kind === 'add' || g.kind === 'mul' || g.kind === 'hp');
const hpAmount = (g) => Math.round((g.val / 100) * (run ? run.maxHp : 100));
function gateTxt(g) {
  if (g.kind === 'mul') return MUL_TXT[g.val];
  if (g.kind === 'hp') { const v = hpAmount(g); return (v > 0 ? '+' : '') + v; }
  if (g.kind === 'gun') return WEAPONS[g.tier].name.toUpperCase();
  return (g.val > 0 ? '+' : '') + g.val;
}
const gateGood = (g) => (g.kind === 'gun' ? true : g.kind === 'mul' ? g.val > 2 : g.val > 0); // в mul индекс 2 — это ×1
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
function drawGate(g) {
  g.dirty = false;
  const wide = g.w > 6, W = wide ? 512 : 256, H = 256;
  if (g.cv.width !== W) { g.cv.width = W; g.tex.dispose(); g.tex = new THREE.CanvasTexture(g.cv); g.tex.colorSpace = THREE.SRGBColorSpace; g.mat.map = g.tex; }
  const c = g.ctx;
  const st = g.kind === 'roul' ? 'roul' : g.kind === 'gun' ? (g.lock > 0 ? 'lock' : 'gold') : gateGood(g) ? 'good' : gateZero(g) ? 'zero' : 'bad';
  const P = {
    good: ['rgba(70,170,255,.62)', 'rgba(20,90,220,.62)', '#bfe2ff', 0x8fd0ff], bad: ['rgba(255,90,90,.62)', 'rgba(190,25,25,.62)', '#ffc4c4', 0xff7070],
    zero: ['rgba(150,160,175,.6)', 'rgba(80,90,105,.6)', '#e4e8ee', 0xc8d0da], lock: ['rgba(95,100,110,.8)', 'rgba(45,50,58,.8)', '#c9ced6', 0x9aa2ad],
    roul: ['rgba(180,100,255,.7)', 'rgba(100,30,200,.7)', '#e6ccff', 0xd2a8ff], gold: ['rgba(255,205,70,.66)', 'rgba(205,120,10,.66)', '#ffe7a0', 0xffd060],
  }[st];
  c.clearRect(0, 0, W, H);
  const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, P[0]); gr.addColorStop(1, P[1]);
  c.fillStyle = gr; c.fillRect(0, 0, W, H);
  c.strokeStyle = P[2]; c.lineWidth = 10; c.strokeRect(5, 5, W - 10, H - 10);
  c.fillStyle = 'rgba(255,255,255,0.07)'; for (let y = 0; y < H; y += 6) c.fillRect(0, y, W, 2);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeStyle = 'rgba(0,0,0,.4)'; c.fillStyle = '#fff';
  c.font = '22px "Russo One", Arial, sans-serif'; c.lineWidth = 4;
  const lab = GATE_LABEL[g.kind];
  c.strokeText(lab, W / 2, 30); c.fillText(lab, W / 2, 30);
  if (g.kind === 'gun') {
    c.fillStyle = 'rgba(0,0,0,.35)'; iconGun(c, W / 2 + 3, 100, 2.1, g.tier);
    c.fillStyle = '#fff'; iconGun(c, W / 2, 96, 2.1, g.tier);
    c.font = '30px "Russo One", Arial'; c.lineWidth = 6; const nm = gateTxt(g);
    c.strokeText(nm, W / 2, 162); c.fillText(nm, W / 2, 162);
  } else {
    const big = gateTxt(g);
    c.font = (big.length > 3 ? 70 : 92) + 'px "Russo One", "Arial Black", sans-serif';
    const tw = c.measureText(big).width, iw = 62, gap = 10, x0 = W / 2 - (iw + gap + tw) / 2;
    if (g.kind === 'hp') { c.fillStyle = 'rgba(0,0,0,.3)'; iconHeart(c, x0 + iw / 2 + 3, 116, 1.35); c.fillStyle = '#ff5d73'; iconHeart(c, x0 + iw / 2, 112, 1.35); }
    else { c.fillStyle = 'rgba(0,0,0,.3)'; iconSoldier(c, x0 + iw / 2 + 3, 122, 1.25); c.fillStyle = '#fff'; iconSoldier(c, x0 + iw / 2, 118, 1.25); }
    c.fillStyle = '#fff'; c.lineWidth = 9; c.textAlign = 'left';
    c.strokeText(big, x0 + iw + gap, 116); c.fillText(big, x0 + iw + gap, 116);
    c.textAlign = 'center';
  }
  const bx = 24, bw = W - 48;
  if (g.lock > 0) {
    c.strokeStyle = 'rgba(25,25,25,.55)'; c.lineWidth = 10;
    c.beginPath(); c.moveTo(14, 54); c.lineTo(W - 14, 196); c.moveTo(W - 14, 54); c.lineTo(14, 196); c.stroke();
    c.font = '40px sans-serif'; c.fillText('🔒', W - 40, 64);
    c.fillStyle = 'rgba(0,0,0,.55)'; rrect(c, bx, 206, bw, 26, 13); c.fill();
    c.fillStyle = '#ffcf4a'; rrect(c, bx, 206, Math.max(26, bw * (g.lock / g.lockMax)), 26, 13); c.fill();
    c.fillStyle = '#fff'; c.font = '17px "Russo One", Arial'; c.fillText('ВЗЛОМАЙ: ' + fmt(g.lock), W / 2, 220);
  } else if (gateShootable(g)) {
    const need = Math.max(1, Math.ceil((g.step - g.prog) / Math.max(1, run ? run.lastDmg : 10)));
    c.fillStyle = 'rgba(0,0,0,.5)'; rrect(c, bx, 206, bw, 26, 13); c.fill();
    c.fillStyle = st === 'bad' ? '#ff9b9b' : '#aef0ff'; rrect(c, bx, 206, Math.max(26, bw * (g.prog / g.step)), 26, 13); c.fill();
    c.fillStyle = '#fff'; c.font = '17px "Russo One", Arial';
    c.fillText((st === 'bad' ? 'ДО ПЛЮСА: ' : 'ЕЩЁ ') + need + ' 🔫', W / 2, 220);
  } else if (g.kind === 'gun') {
    c.font = '20px "Russo One", Arial'; c.fillText('ОТКРЫТО — ПРОХОДИ!', W / 2, 218);
  } else if (g.kind !== 'roul') {
    c.font = '20px "Russo One", Arial'; c.fillText('МАКСИМУМ!', W / 2, 218);
  }
  g.postM.color.setHex(P[3]);
  g.tex.needsUpdate = true;
}
function spawnGate(o) {
  const g = gates.find((q) => !q.on); if (!g) return null;
  Object.assign(g, { on: true, used: false, side: false, kind: 'add', val: 0, tier: 1, prog: 0, lock: 0, lockMax: 1, moving: false, mph: Math.random() * 6, vals: null, rt: 0, ri: 0, pop: 0, dirty: true, w: R - 0.15 }, o);
  g.step = run.gateStep * (g.kind === 'add' ? 4 : g.kind === 'mul' ? 9 : g.kind === 'hp' ? 0.8 : 1);
  g.max = g.kind === 'add' ? 25 : g.kind === 'mul' ? 4 : g.kind === 'hp' ? 60 : 0;
  if (g.kind === 'roul') { g.ri = 0; g.val = g.vals[0]; }
  const w = g.w;
  g.pl.position.set(-w / 2, 1.5, 0); g.pr.position.set(w / 2, 1.5, 0);
  g.top.scale.x = w + 0.24; g.top.position.y = 3.0;
  g.panel.scale.set(w - 0.12, 2.8, 1); g.panel.position.y = 1.5;
  g.mat.opacity = 1; g.g.position.set(g.x, 0, g.z); g.g.visible = true;
  drawGate(g);
  return g;
}
// Пары ворот подбираются под текущий отряд: правильный выбор каждый раз разный, надо считать.
function spawnGatesPattern() {
  const r = run.r, L = run.L, z = CFG.spawnZ + 6, half = R - 0.15, sq = squad.length;
  const sd = r() < 0.5 ? [-1, 1] : [1, -1];
  const S2 = (side, o) => spawnGate(Object.assign({ x: side * (R / 2), w: half, z }, o));
  const around = (k) => Math.max(2, Math.round(sq * k * (0.75 + r() * 0.6))); // число «рядом» с текущим отрядом
  const small = () => 1 + Math.floor(r() * (2 + L / 6));
  const roll = r() * (L < 2 ? 0.5 : 1);
  if (roll < 0.2) { // «+N» или «×2»: при маленьком отряде выгоднее плюс, при большом — умножение
    S2(sd[0], { kind: 'add', val: around(1) }); S2(sd[1], { kind: 'mul', val: 3 });
  } else if (roll < 0.34) { // плюс или минус — разминка
    S2(sd[0], { kind: 'add', val: small() }); S2(sd[1], { kind: 'add', val: -small() });
  } else if (roll < 0.46) { // «÷2» или «−N»: что из двух зол меньше
    S2(sd[0], { kind: 'mul', val: 1 }); S2(sd[1], { kind: 'add', val: -around(0.5) });
  } else if (roll < 0.56) { // здоровье или бойцы
    S2(sd[0], { kind: 'hp', val: 25 + Math.floor(r() * 4) * 5 }); S2(sd[1], { kind: 'add', val: small() });
  } else if (roll < 0.67) { // пушка под замком или бойцы даром
    if (run.tier < 4) {
      const lk = run.rec * 3 * (run.tier + 1);
      S2(sd[0], { kind: 'gun', tier: run.tier + 1, lock: lk, lockMax: lk }); S2(sd[1], { kind: 'add', val: small() });
    } else { S2(sd[0], { kind: 'mul', val: 3 }); S2(sd[1], { kind: 'hp', val: -20 }); }
  } else if (roll < 0.75) { // на всю ширину: не обойти, только дострелять минус
    spawnGate({ x: 0, w: R * 2 - 0.1, z, kind: 'add', val: -(2 + Math.floor(r() * (2 + L / 6))) });
  } else if (roll < 0.84) { // «×3» или большое «+N»
    S2(sd[0], { kind: 'mul', val: r() < 0.3 ? 4 : 3 }); S2(sd[1], { kind: 'add', val: around(1.4) });
  } else if (roll < 0.92) { // ездящие ворота ×2
    spawnGate({ x: 0, w: 2.6, z, kind: 'mul', val: 3, moving: true });
  } else { // рулетка бойцов или потеря здоровья
    S2(sd[0], { kind: 'roul', vals: [-3, 5, -1, 8, -5, 3, 10] }); S2(sd[1], { kind: 'hp', val: -15 });
  }
}
function gateHit(g, dmg, bx, bz) {
  g.pop = 0.1;
  if (g.lock > 0) {
    g.lock -= dmg; g.dirty = true; sfx.tick();
    if (g.lock <= 0) { g.lock = 0; sfx.unlock(); burst(g.x, 1.6, g.z, 0xffd060, 18, 6); floater('ОТКРЫТО!', g.x, 2.6, g.z, 'big'); track('unlock', 1); }
    return;
  }
  if (!gateShootable(g)) return;
  g.prog += dmg; g.dirty = true;
  let up = 0;
  while (g.prog >= g.step && g.val < g.max) {
    g.prog -= g.step; const was = gateGood(g);
    g.val = Math.min(g.max, g.val + (g.kind === 'hp' ? 5 : 1)); up++;
    if (!was && gateGood(g)) gateFlip(g);
  }
  if (g.val >= g.max) g.prog = 0;
  if (up && thr('gup' + gates.indexOf(g), 120)) {
    sfx.up(); g.pop = 0.2;
    const t = g.kind === 'mul' ? MUL_TXT[g.val] : g.kind === 'hp' ? '+' + Math.round(((5 * up) / 100) * run.maxHp) + ' ❤' : '+' + up;
    floater(t, bx, 2.4, bz, gateGood(g) ? 'g' : 'r');
  }
}
function gateFlip(g) {
  sfx.flip(); haptic('light'); track('flip', 1);
  burst(g.x, 1.6, g.z, 0x8fd0ff, 22, 7); burst(g.x, 1.6, g.z, 0xffffff, 10, 5);
  floater('ПЕРЕВОРОТ!', g.x, 3.1, g.z, 'big');
}
function setSquad(n) {
  n = clamp(Math.round(n), 0, CFG.maxSquad);
  const d = n - squad.length;
  if (d > 0) { addSoldiers(d, heroX, 0); sfx.recruit(); track('ally', d); }
  else for (let i = 0; i < -d; i++) killSoldier();
}
function applyGate(g) {
  if (g.lock > 0) { toast('🔒 ЗАКРЫТО', 'bad'); sfx.no(); return; }
  const before = squad.length, good = gateGood(g);
  let txt = '';
  if (g.kind === 'add' || g.kind === 'roul') { setSquad(before + g.val); txt = before + ' ' + (g.val >= 0 ? '+ ' : '− ') + Math.abs(g.val) + ' = ' + squad.length + ' 👥'; }
  else if (g.kind === 'mul') { const k = MUL_K[g.val]; setSquad(k >= 1 ? Math.ceil(before * k) : Math.floor(before * k)); txt = before + ' ' + MUL_TXT[g.val] + ' = ' + squad.length + ' 👥'; }
  else if (g.kind === 'hp') {
    const v = hpAmount(g); run.hp = clamp(run.hp + v, 1, run.maxHp); txt = (v > 0 ? '+' : '') + v + ' ❤';
    if (v < 0) { $('dmg').style.opacity = 1; setTimeout(() => ($('dmg').style.opacity = 0), 150); hero.play('hit', 0.05, true); }
    else burst(heroX, 1.5, 0, 0xff5d73, 16, 5);
  } else if (g.kind === 'gun') {
    run.tier = Math.max(run.tier, g.tier); hero.setGun(run.tier); setRangeLine();
    txt = '🔫 ' + WEAPONS[run.tier].name.toUpperCase(); track('crate', 1);
  }
  toast(txt, good ? 'good' : 'bad');
  const col = good ? 0x7cc4ff : 0xff7c7c;
  for (let i = 0; i < 6; i++) burst(g.x + (i - 2.5) * (g.w / 6), 1 + Math.random() * 2, g.z, col, 6, 8, 12, 0.8);
  g.g.visible = false;
  sfx.gate(good); haptic(good ? 'light' : 'heavy');
}

// ---------------------------------------------------------------- Бочки: с солдатами, с оружием, взрывные
function makeBarrel(kind) {
  const g = new THREE.Group();
  const col = kind === 'boom' ? 0xb8281e : kind === 'gun' ? 0x2f4a6a : 0x4a5a32;
  const mat = new THREE.MeshLambertMaterial({ color: col });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.5, 16), mat); body.position.y = 0.75; g.add(body);
  for (const yy of [0.25, 1.25]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.1, 16), M(0x222222)); b.position.y = yy; g.add(b); }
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
const barrels = [];
for (let i = 0; i < 4; i++) barrels.push(makeBarrel('gun'));
for (let i = 0; i < 7; i++) barrels.push(makeBarrel('men'));
for (let i = 0; i < 6; i++) barrels.push(makeBarrel('boom'));
function drawBarrel(c) {
  const v = Math.max(0, Math.ceil(c.hp)); if (v === c.shown) return; c.shown = v;
  const x = c.ctx; x.clearRect(0, 0, 256, 128);
  x.fillStyle = 'rgba(0,0,0,0.65)'; rrect(x, 0, 0, 256, 128, 16); x.fill();
  x.fillStyle = c.kind === 'boom' ? '#ff6a3a' : '#ffc52e'; rrect(x, 10, 100, 236 * (c.hp / c.max), 16, 8); x.fill();
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
  if (c.kind === 'men') {
    x.font = '54px "Russo One", Arial'; x.fillText('+' + c.count + ' 👥', 128, 46);
  } else if (c.kind === 'gun') {
    x.font = '50px "Russo One", Arial'; x.fillText(fmt(v), 128, 42);
    x.font = '20px "Russo One", Arial'; x.fillStyle = '#ffe08a'; x.fillText(WEAPONS[c.tier].name.toUpperCase(), 128, 84);
  } else { x.font = '50px "Russo One", Arial'; x.fillText('💥 ' + fmt(v), 128, 46); }
  c.tex.needsUpdate = true;
}
function spawnBarrel(kind, x, z, o = {}) {
  const c = barrels.find((q) => !q.on && q.kind === kind); if (!c) return;
  if (kind === 'gun') {
    const tier = run.tier + 1 + barrels.filter((q) => q.on && q.kind === 'gun').length;
    if (tier > 4) return;
    c.tier = tier; c.max = c.hp = run.rec * 3 * tier; buildGun(c.icon, tier);
  } else if (kind === 'men') { c.count = o.count; c.max = c.hp = run.rec * 1.1 * o.count; }
  else { c.max = c.hp = run.rec * 0.6; }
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
  const dmg = run.rec * dmgK;
  for (const zz of zs) {
    if (!zz.on || zz.dying) continue;
    const d2 = (zz.x - x) ** 2 + (zz.z - z) ** 2;
    if (d2 < rad * rad) { zz.hp -= dmg; if (!col) zz.burn = 1.5; zz.z -= 1; if (zz.hp <= 0) killZombie(zz, true); }
  }
  if (!small) floater('БАБАХ!', x, 3, z, 'big');
}

// ---------------------------------------------------------------- Уровни
function buildLevel(L) {
  const r = rng(L * 7919 + 13), ev = [], F = featsOf(L);
  const segs = 9 + Math.min(6, Math.floor(L / 4));
  let t = 1.2;
  for (let i = 0; i < segs; i++) {
    const p = i / segs;
    if (i % 2 === 0) ev.push({ t, type: 'gates' });
    if (i === 2 || i === 6 || i === 11) ev.push({ t: t + 1.5, type: 'gun' });
    if (i % 3 === 1) ev.push({ t: t + 2.2, type: 'men' });
    if (F.includes('side')) ev.push({ t: t + 2.9, type: 'side' });            // бонус/ловушка на боковой дорожке
    if (F.includes('toxic') && i % 2 === 1) ev.push({ t: t + 1.0, type: 'toxic' });
    if (F.includes('drop') && i % 3 === 0 && i > 0) ev.push({ t: t + 2.0, type: 'drop' });
    if (F.includes('horde') && i === Math.floor(segs * 0.55)) ev.push({ t: t + 0.2, type: 'horde' });
    const n = Math.round(5 + Math.min(L, 20) * 0.25 + p * 8);
    ev.push({
      t: t + 0.4, type: 'wave', n, p,
      runners: L >= 2 ? Math.floor(r() * (2 + p * 4)) : 0,
      brutes: L >= 3 && r() < 0.3 + p * 0.5 ? 1 + Math.floor(r() * p * 2) : 0,
      boomers: F.includes('boomer') ? 1 + Math.floor(r() * 3) : 0,
      boom: L >= 2 && i % 2 === 1,
    });
    t += 4.3 + r() * 1.5;
  }
  ev.push({ t: t + 1.0, type: 'bosswarn' });
  ev.push({ t: t + 2.5, type: 'boss' });
  ev.sort((a, b) => a.t - b.t);
  return ev;
}
function execEvent(e) {
  const r = run.r, L = run.L;
  if (e.type === 'wave') {
    const hp0 = run.rec * CFG.zombieHp * (0.7 + 0.9 * e.p);
    const spd0 = 3.0 + Math.min(1.2, L * 0.04);
    const dmg0 = Math.round(12 * Math.pow(1.04, L - 1));
    const nb = e.boomers || 0;
    for (let i = 0; i < e.n + nb; i++) {
      const type = i < nb ? 4 : i < nb + e.brutes ? 2 : i < nb + e.brutes + e.runners ? 1 : r() < 0.5 ? 0 : 3;
      const T = ZT[type];
      spawnZombie((r() * 2 - 1) * (R - 0.6), CFG.spawnZ - r() * 10, type, hp0 * T.hp, spd0 * T.spd * (0.85 + r() * 0.3), dmg0 * T.dmg);
    }
    if (e.boom) spawnBarrel('boom', (r() * 2 - 1) * (R - 1), CFG.spawnZ + 2);
  } else if (e.type === 'horde') {
    banner('🧟 ОРДА!', 'держи строй');
    sfx.roar(); shake = 0.4;
    const hp0 = run.rec * CFG.zombieHp * 0.35, spd0 = (3.0 + Math.min(1.2, L * 0.04)) * 1.6, dmg0 = Math.round(10 * Math.pow(1.04, L - 1));
    for (let i = 0; i < 40; i++) spawnZombie((r() * 2 - 1) * (R - 0.5), CFG.spawnZ - r() * 25, 1, hp0, spd0 * (0.8 + r() * 0.4), dmg0);
  } else if (e.type === 'toxic') {
    const p = env.toxic.find((q) => !q.on);
    if (p) { p.on = true; p.x = (r() * 2 - 1) * (R - 1.6); p.z = CFG.spawnZ + 8; p.m.position.set(p.x, 0.02, p.z); p.m.visible = true; }
  } else if (e.type === 'drop') {
    const x = (r() * 2 - 1) * (R - 1.2), z = -30 - r() * 12;
    if (r() < 0.6) spawnBarrel('men', x, z, { count: 2 + Math.floor(r() * (2 + L / 6)), fall: 16 });
    else spawnBarrel('gun', x, z, { fall: 16 });
    floater('🪂 ПРИПАСЫ!', x, 6, z, 'big');
  } else if (e.type === 'gates') spawnGatesPattern();
  else if (e.type === 'gun') spawnBarrel('gun', (r() < 0.5 ? -1 : 1) * (1 + r() * 1.6), CFG.spawnZ + 4);
  else if (e.type === 'men') spawnBarrel('men', (r() < 0.5 ? -1 : 1) * (0.8 + r() * 1.9), CFG.spawnZ + 3, { count: 2 + Math.floor(r() * (2 + L / 6)) });
  else if (e.type === 'side') {
    // боковая дорожка: бонусы (синие ворота, бочки) и ловушки (красные ворота, мины)
    const q = r(), z = CFG.spawnZ + 6;
    if (q < 0.25) { // бонусные ворота: бойцы, ×2, здоровье, пушка под замком
      const k = Math.floor(r() * 4), o = { x: SL_X, w: 3.0, z, side: true };
      if (k === 0) spawnGate(Object.assign(o, { kind: 'add', val: 2 + Math.floor(r() * (2 + L / 6)) }));
      else if (k === 1) spawnGate(Object.assign(o, { kind: 'mul', val: 3 }));
      else if (k === 2) spawnGate(Object.assign(o, { kind: 'hp', val: 35 }));
      else if (run.tier < 4) { const lk = run.rec * 2 * (run.tier + 1); spawnGate(Object.assign(o, { kind: 'gun', tier: run.tier + 1, lock: lk, lockMax: lk })); }
      else spawnGate(Object.assign(o, { kind: 'mul', val: 4 }));
    } else if (q < 0.45) { // ловушка: красные ворота (−бойцы, ÷2, −здоровье)
      const k = Math.floor(r() * 3), o = { x: SL_X, w: 3.0, z, side: true };
      spawnGate(Object.assign(o, k === 0 ? { kind: 'add', val: -(2 + Math.floor(r() * 4)) } : k === 1 ? { kind: 'mul', val: 1 } : { kind: 'hp', val: -25 }));
    } else if (q < 0.65) spawnBarrel('men', SL_X, z, { count: 2 + Math.floor(r() * (3 + L / 6)) });
    else if (q < 0.8) spawnBarrel('gun', SL_X, z);
    else { spawnBarrel('boom', SL_X - 0.8, z); spawnBarrel('boom', SL_X + 0.8, z - 7); } // мины
  }
  else if (e.type === 'bosswarn') { banner('⚠ БОСС ПРИБЛИЖАЕТСЯ', ''); sfx.roar(); }
  else if (e.type === 'boss') spawnBoss();
}
function banner(title, sub) {
  const b = $('banner'); b.innerHTML = title + (sub ? '<small>' + sub + '</small>' : '');
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}

// ---------------------------------------------------------------- Герой и босс
let hero = null, boss = null;
function setHero(id) {
  if (!GL[id]) { loadGLB(id).then(() => { if (S.hero === id || previewId === id) setHero(id); }); return; }
  if (hero) hero.dispose();
  hero = new Unit(GL[id], 2.0, HERO_CLIPS, heroById(id).skirt); hero.id = id;
  scene.add(hero.g);
  hero.setGun(mode === 'play' && run ? run.tier : S.upg.weapon);
  hero.base = mode === 'play' ? 'fire' : 'idle';
  hero.play(hero.base, 0);
}
function spawnBoss() {
  const big = run.L % 5 === 0;
  const id = big ? 'B_Warrok' : 'B_Mutant';
  boss = new Unit(GL[id], big ? 5.2 : 4.2, BOSS_CLIPS);
  boss.g.position.set(0, 0, CFG.spawnZ + 5);
  boss.base = 'walk'; boss.play('walk', 0);
  scene.add(boss.g);
  boss.hp = boss.max = run.rec * CFG.bossHp * (big ? 1.4 : 1);
  boss.z = CFG.spawnZ + 5; boss.fl = 0; boss.on = true;
  boss.big = big; boss.summonT = 3; boss.chargeT = big ? 6 : 8; boss.wind = 0; boss.rush = 0; boss.enraged = false;
  const name = BOSS_NAMES[Math.floor(run.L / 5) % BOSS_NAMES.length];
  $('bName').textContent = name; $('bossBar').classList.remove('hidden');
  banner('💀 ' + name, big ? 'ГЛАВНЫЙ БОСС' : 'БОСС УРОВНЯ');
  shake = 0.6; sfx.roar(); haptic('heavy');
}

// ---------------------------------------------------------------- Состояние игры
let mode = 'loading', run = null, heroX = 0, heroTX = 0, camT = 0, shake = 0, flashT = 0, previewId = null;
const keys = { l: false, r: false };
function clearWorld() {
  for (const z of zs) z.on = false; zActive = 0;
  for (const b of bs) if (b.on) { b.on = false; bMesh.setMatrixAt(b.i, ZERO); }
  bMesh.instanceMatrix.needsUpdate = true;
  for (const g of gates) { g.on = false; g.g.visible = false; }
  for (const c of barrels) { c.on = false; c.g.visible = false; }
  if (boss) { boss.dispose(); boss = null; }
  squad.length = 0; dyingSq.length = 0; recruitsVis.length = 0;
  if (SQ) renderCrowds();
}
function runStats() {
  const w = WEAPONS[run.tier];
  return {
    rate: Math.min(25, baseRate(S.upg.rate) * w.rate * (1 + hb('rate')) * clamp(1 + CFG.gateBonusStep * run.fire, 0.35, 2.5)),
    dmg: baseDmg(S.upg.dmg) * w.dmg * (1 + hb('dmg')) * clamp(1 + CFG.gateBonusStep * run.pow, 0.35, 2.5) * run.mul,
    range: w.range * (1 + hb('range')),
    spread: w.spread,
  };
}
const EXP_STEPS = [8, 20, 36, 56, 80, 110, 145, 185, 230, 280, 340, 400];
function startLevel(L) {
  audio();
  clearWorld(); applyLoc(L);
  const hp = Math.round(baseHp(S.upg.hp) * (1 + hb('hp')));
  run = {
    L, t: 0, ev: buildLevel(L), evi: 0, fire: 0, pow: 0, mul: 1, multi: 1, tier: S.upg.weapon,
    maxHp: hp, hp, kills: 0, shotT: 0, state: 'fight', end: 0, lastDmg: 10, exp: 0, elv: 0,
    rec: recPower(L), r: rng(L * 7919 + 101), killCoin: Math.max(1, Math.round(Math.pow(1.1, L - 1))),
    feats: featsOf(L), air: 0, bombs: [],
  };
  run.bossT = run.ev[run.ev.length - 1].t;
  run.gateStep = run.rec * 1.5;
  // особенности уровня
  const F = run.feats;
  setLane(F.includes('side'));
  heroMax = F.includes('side') ? SL_X + 0.9 : CFG.heroLimit;
  scene.fog.near = F.includes('fog') ? 6 : 40; scene.fog.far = F.includes('fog') ? 38 : 140;
  for (const p of env.toxic) { p.on = false; p.m.visible = false; }
  $('btnAir').classList.toggle('hidden', !F.includes('air'));
  if (F.length) setTimeout(() => { if (run && run.L === L && mode === 'play') banner(F.map((f) => FEATS[f].icon + ' ' + FEATS[f].name.toUpperCase()).join('  '), FEATS[F[0]].tip); }, 700);
  mode = 'play';
  previewId = null;
  if (!hero || hero.id !== S.hero) setHero(S.hero);
  hero.dead = false; hero.base = 'fire'; hero.play('fire', 0.2); hero.setGun(run.tier);
  heroX = heroTX = 0; hero.g.position.set(0, 0, 0);
  addSoldiers(S.upg.squad, 0, 3);
  env.podium.visible = false;
  setRangeLine();
  show('hud'); show('heroBar'); hide('menu'); hide('result'); hide('pause'); closePanel();
  $('bossBar').classList.add('hidden'); $('hint').classList.remove('hidden');
  $('hLevel').textContent = 'Ур. ' + L;
  hudCache = {};
}
function airStrike() {
  if (!run || mode !== 'play' || run.air < 1 || run.state !== 'fight') return;
  run.air = 0; banner('💣 АВИАУДАР!', ''); sfx.roar(); haptic('heavy');
  for (let i = 0; i < 8; i++) run.bombs.push({ t: 0.35 + i * 0.16, x: (Math.random() * 2 - 1) * (R - 0.8), z: -8 - i * 5 - Math.random() * 3 });
}
function setRangeLine() { const st = runStats(); env.range.position.z = -1.1 - st.range; env.range.visible = true; }
function hurt(d) {
  if (run.state !== 'fight') return;
  run.hp -= d; shake = 0.35;
  const el = $('dmg'); el.style.opacity = 1; setTimeout(() => (el.style.opacity = 0), 120);
  sfx.hurt(); haptic('medium');
  if (run.hp <= 0) lose(); else hero.play('hit', 0.05, true);
}
function gainExp(n) {
  run.exp += n;
  const need = EXP_STEPS[Math.min(run.elv, EXP_STEPS.length - 1)] * (1 + Math.floor(run.elv / EXP_STEPS.length));
  if (run.exp >= need && run.state === 'fight') {
    run.exp -= need; run.elv++;
    const kind = run.elv % 3;
    let txt;
    if (kind === 1) { const n2 = addSoldiers(1, heroX, 0.5); txt = '+' + n2 + ' 👥 БОЕЦ'; }
    else if (kind === 2) { run.pow += 3; txt = '+3 💥 УРОН'; }
    else { run.fire += 3; txt = '+3 ⚡ ОГОНЬ'; }
    floater('LEVEL UP!', heroX, 3.2, 0, 'big');
    toast(txt, 'gold'); sfx.lvl();
    burst(heroX, 1.5, 0, 0xffd34a, 24, 7);
  }
}
function killZombie(z, byPlayer) {
  const s = ZT[z.type].s;
  burst(z.x, 1.3 * s, z.z, 0xffe14d, 4, 6); // весёлые искры
  burst(z.x, 1.1 * s, z.z, 0x9a1c1c, 5, 5);
  z.dying = true; z.dt = 0;
  if (byPlayer) {
    run.kills++; sfx.kill(); track('kill', 1); gainExp(z.type === 2 ? 4 : 1);
    if (run.feats.includes('air') && run.air < 1) { run.air += 1 / 30; if (run.air >= 1) { toast('💣 АВИАУДАР ГОТОВ!', 'gold'); sfx.lvl(); } }
    if (run.kills % 4 === 0) coinFly(z.x, 1.5, z.z);
    if (z.type === 2) floater('+' + run.killCoin * 3 + ' 🪙', z.x, 2.8, z.z, 'y');
    if (ZT[z.type].boom && run.state === 'fight') explode(z.x, z.z, 1.6, 2.6, true, 0x7dff4a); // зомби-бомба косит соседей
  }
}
function win() {
  if (run.state !== 'fight') return;
  run.state = 'won'; run.end = 2.4; sfx.win(); haptic('ok');
  for (const z of zs) if (z.on && !z.dying) killZombie(z, false);
  hero.base = 'idle'; hero.play('idle', 0.3);
  track('win', 1); if (run.L % 5 === 0) track('boss', 1);
}
function lose() {
  if (run.state !== 'fight') return;
  run.hp = 0; run.state = 'lost'; run.end = 2.2; sfx.lose(); haptic('err');
  hero.dead = true; hero.play('die', 0.1, true);
}
function finishRun() {
  const won = run.state === 'won', L = run.L;
  const reward = won ? Math.round(60 * Math.pow(1.13, L - 1)) : 0;
  const earned = Math.round((run.kills * run.killCoin + reward) * (1 + 0.1 * S.upg.income) * (1 + hb('coins')));
  const xp = run.kills + (won ? 20 : 0);
  S.coins += earned; S.xp += xp;
  if (won) { if (L === S.maxLevel) S.maxLevel++; S.cur = Math.min(L + 1, S.maxLevel); }
  save();
  mode = 'result'; hide('hud'); hide('heroBar'); env.range.visible = false;
  const P = powerOf(), hpP = run.hp / run.maxHp;
  $('rTitle').textContent = won ? 'VICTORY' : 'РУБЕЖ ПАЛ';
  $('rTitle').className = won ? 'win' : 'lose';
  $('rIcon').textContent = won ? '☣️' : '💀';
  $('rStars').textContent = won ? (hpP > 0.7 ? '⭐⭐⭐' : hpP > 0.35 ? '⭐⭐☆' : '⭐☆☆') : '';
  $('rExp').textContent = 'Получено опыта  EXP ×' + xp;
  $('rKills').textContent = 'Всего убийств  🧟 ×' + run.kills;
  $('rCoins').textContent = '+' + fmt(earned) + ' 🪙';
  if (won) $('rTip').textContent = L % 5 === 0 ? 'Главный босс повержен! Дальше будет жарче.' : '';
  else if (P < recShow(L)) $('rTip').innerHTML = `Твоя сила <b style="color:#ff6a6a">${fmt(P)}</b>, а тут нужно <b style="color:#3ddc84">${fmt(recShow(L))}</b>.<br>Прокачай урон, скорострельность и стартовый отряд.`;
  else $('rTip').textContent = 'Стреляй в красные ворота, пока они не станут синими. Расстреливай бочки с бойцами — отряд решает всё.';
  $('rMain').textContent = won ? 'ПРОДОЛЖИТЬ ▶' : 'ЕЩЁ РАЗ';
  show('result');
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
  return best;
}

// цель на боковой дорожке: ближайшие ворота или бочка справа в зоне дальности
function sideTarget(z0, range) {
  let best = null, bz = -1e9;
  for (const g of gates) if (g.on && g.side && !g.used && (g.lock > 0 || gateShootable(g)) && g.z < z0 - 2 && g.z > z0 - range && g.z > bz) { bz = g.z; best = g; }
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
  if (run.state === 'fight') while (run.evi < run.ev.length && run.ev[run.evi].t <= run.t) execEvent(run.ev[run.evi++]);

  if (keys.l) heroTX -= 9 * dt;
  if (keys.r) heroTX += 9 * dt;
  heroTX = clamp(heroTX, -CFG.heroLimit, heroMax);
  const prevX = heroX;
  heroX += (heroTX - heroX) * Math.min(1, dt * 16);
  hero.g.position.x = heroX;
  hero.g.rotation.z = clamp(((prevX - heroX) / Math.max(dt, 1e-3)) * 0.012, -0.12, 0.12);

  // отряд держит строй за героем
  squad.forEach((s, i) => {
    const p = slotPos(i);
    const tx = clamp(heroX + p.x, -R + 0.35, R - 0.35);
    s.x = lerp(s.x, tx, Math.min(1, dt * 6)); s.z = lerp(s.z, p.z, Math.min(1, dt * 4));
  });
  for (let i = dyingSq.length - 1; i >= 0; i--) { dyingSq[i].t += dt; if (dyingSq[i].t > 1.6) dyingSq.splice(i, 1); }

  // стрельба
  const st = runStats(); run.lastDmg = st.dmg;
  if (run.state === 'fight') {
    run.shotT -= dt; let guard = 0;
    while (run.shotT <= 0 && guard++ < 4) {
      run.shotT += 1 / st.rate;
      hero.g.updateMatrixWorld(true); hero.muzzle.getWorldPosition(V2);
      const t = pickTarget(heroX, V2.z, st.range), n = run.multi;
      for (let i = 0; i < n; i++) {
        const x = V2.x + (i - (n - 1) / 2) * 0.3;
        fireBullet(x, V2.y, V2.z, st.dmg, st.range, st.spread, t ? ((t.x - x) / Math.max(1, V2.z - t.z)) * CFG.bulletSpeed : 0);
      }
      flashT = 0.05; sfx.shot();
      casing(heroX + 0.3, 1.3, -0.3);
    }
    if (run.shotT < 0) run.shotT = 0;
    // большой отряд сильнее, но не в разы: после 10 бойцов урон каждого постепенно снижается
    const sdmg = st.dmg * CFG.squadDmg * Math.min(1, Math.sqrt(8 / Math.max(8, squad.length))), srate = Math.min(6, CFG.squadRate * Math.sqrt(st.rate / 3));
    let fired = false;
    for (const s of squad) {
      s.shotT -= dt;
      if (s.shotT <= 0) {
        s.shotT += 1 / srate * (0.85 + Math.random() * 0.3);
        const t = pickTarget(s.x, s.z - 1, st.range);
        fireBullet(s.x + 0.15, 1.35, s.z - 0.8, sdmg, st.range, st.spread * 1.3, t ? ((t.x - s.x) / Math.max(1, s.z - t.z)) * CFG.bulletSpeed : 0);
        fired = true;
      }
    }
    if (fired) sfx.volley();
  }
  flashT -= dt;
  muzzleLight.intensity = flashT > 0 ? 7 : 0;
  flashSprite.visible = flashT > 0;
  if (flashT > 0) { hero.muzzle.getWorldPosition(V2); muzzleLight.position.copy(V2); flashSprite.position.copy(V2); flashSprite.material.rotation = Math.random() * 6; }

  // пули
  const d = CFG.bulletSpeed * dt;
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
      if (!g.on || g.used || Math.abs(b.x - g.x) > g.w / 2) continue;
      if (z1 <= g.z && z0 >= g.z && g.z > hz) { hz = g.z; hit = g; kind = 2; }
    }
    for (const c of barrels) {
      if (!c.on || Math.abs(b.x - c.x) > 0.8) continue;
      const f = c.z + 0.75, bk = c.z - 0.75;
      if (z1 <= f && z0 >= bk && f > hz) { hz = f; hit = c; kind = 3; }
    }
    if (boss && boss.on && Math.abs(b.x - boss.g.position.x) < 1.8) {
      const f = boss.z + 1.4, bk = boss.z - 1.2;
      if (z1 <= f && z0 >= bk && f > hz) { hz = f; hit = boss; kind = 4; }
    }
    if (hit) {
      b.on = false; bMesh.setMatrixAt(b.i, ZERO);
      if (kind === 1) {
        hit.hp -= b.dmg; hit.z -= 0.1;
        if (hit.hp <= 0) killZombie(hit, true); else hit.flash = 0.05;
        if (Math.random() < 0.3) burst(b.x, 1.3, hz, 0x9a1c1c, 1, 3);
        if (hit.type === 2 && thr('dn', 110)) floater(fmt(b.dmg), hit.x + (Math.random() - 0.5), 3, hit.z, 'w');
      } else if (kind === 2) {
        gateHit(hit, b.dmg, b.x, hz);
        if (Math.random() < 0.3) burst(b.x, 1.5, hz, 0xffffff, 1, 3);
      } else if (kind === 3) {
        hit.hp -= b.dmg; hit.flash = 0.05;
        if (thr('cn', 120)) floater(fmt(b.dmg), hit.x + (Math.random() - 0.5), 2.0, hit.z, 'w');
        if (hit.hp <= 0) barrelBreak(hit); else drawBarrel(hit);
      } else if (kind === 4) {
        hit.hp -= b.dmg; hit.fl = 0.05;
        if (Math.random() < 0.25) burst(b.x, 2 + Math.random() * 3, boss.z + 1.2, 0x9a1c1c, 1, 4);
        if (thr('bn', 90)) floater(fmt(b.dmg), boss.g.position.x + (Math.random() - 0.5) * 2, 4 + Math.random() * 1.5, boss.z + 1, 'w');
        if (hit.hp <= 0) bossDie();
      }
      continue;
    }
    b.z = z1; b.left -= d;
    if (b.left <= 0 || b.z < -95) { b.on = false; bMesh.setMatrixAt(b.i, ZERO); continue; }
    m4.makeRotationY(Math.atan2(-b.vx, CFG.bulletSpeed)); m4.setPosition(b.x, b.y, b.z);
    bMesh.setMatrixAt(b.i, m4);
  }
  bMesh.instanceMatrix.needsUpdate = true;

  // зомби
  const frontZ = squad.length ? -1.3 : -1.3;
  for (const z of zs) {
    if (!z.on) continue;
    if (z.dying) { z.dt += dt; z.z -= dt * 1.0; if (z.burn > 0 && Math.random() < 0.3) fire(z.x, 0.5, z.z, 1); if (z.dt > 1.2) { z.on = false; zActive--; } continue; }
    z.z += z.spd * dt;
    z.x = clamp(z.x + clamp(heroX - z.x, -1, 1) * 0.18 * dt, -R + 0.4, R - 0.4);
    z.at += dt * (z.spd / 3);
    z.yaw = Math.atan2(heroX - z.x, -z.z) * 0.5;
    if (z.flash > 0) z.flash -= dt;
    if (z.burn > 0) { z.burn -= dt; if (Math.random() < 0.4) fire(z.x, 1, z.z, 1); }
    if (z.z >= frontZ) {
      if (run.state === 'fight') {
        if (ZT[z.type].boom) { // дошла до линии — взрывается и убивает нескольких бойцов
          burst(z.x, 1, z.z, 0x7dff4a, 16, 8); sfx.boom(); shake = 0.4;
          let killed = 0; for (let i = 0; i < 3; i++) if (killSoldier()) killed++;
          if (!killed) hurt(z.dmg * 2);
        } else if (z.type === 2) { const a = killSoldier(), b = killSoldier(); if (!a && !b) hurt(z.dmg); } // громила убивает двоих
        else if (!killSoldier()) hurt(z.dmg);
      }
      killZombie(z, false);
    }
  }

  // ворота
  for (const g of gates) {
    if (!g.on) continue;
    g.z += CFG.scroll * dt;
    if (g.moving) { g.mph += dt * 1.6; g.x = Math.sin(g.mph) * (R - g.w / 2 - 0.1); }
    if (g.kind === 'roul' && !g.used) { g.rt += dt; if (g.rt > 0.33) { g.rt = 0; g.ri = (g.ri + 1) % g.vals.length; g.val = g.vals[g.ri]; g.dirty = true; } }
    g.pop = Math.max(0, g.pop - dt);
    g.g.position.set(g.x, 0, g.z); g.panel.scale.y = 2.8 * (1 + g.pop * 0.6);
    if (g.dirty) drawGate(g);
    if (g.side) { tmpC.setHSL((envT * 0.5 + g.z * 0.01) % 1, 1, 0.6); g.postM.color.copy(tmpC); } // неоновая подсветка
    if (!g.used && g.z >= -0.2) {
      g.used = true; g.mat.opacity = 0.25;
      if (run.state === 'fight') {
        if (Math.abs(heroX - g.x) <= g.w / 2 + 0.1) applyGate(g); // и на основной, и на боковой — только если прошла через ворота
      }
    }
    if (g.z > 12) { g.on = false; g.g.visible = false; }
  }
  // бочки
  recruitsVis.length = 0;
  for (const c of barrels) {
    if (!c.on) continue;
    c.z += CFG.scroll * dt; c.g.position.z = c.z; c.icon.rotation.y += dt * 2;
    c.flash -= dt; c.mat.emissive.setHex(c.flash > 0 ? 0x553311 : 0x000000);
    if (c.fall > 0) { // ящик на парашюте опускается
      c.fall = Math.max(0, c.fall - 5 * dt); c.g.position.y = c.fall; c.g.rotation.z = Math.sin(run.t * 2) * 0.08 * (c.fall > 0 ? 1 : 0);
      if (c.fall === 0) { c.chute.visible = false; burst(c.x, 0.3, c.z, 0x9c8a66, 10, 4); }
    } else if (c.kind === 'men') for (let k = 0; k < Math.min(c.count, 6); k++) recruitsVis.push({ x: c.x + ((k % 3) - 1) * 0.45, z: c.z - 0.2 + Math.floor(k / 3) * 0.45 });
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
  if (run.feats.includes('air')) {
    const k = Math.min(1, run.air);
    setW('airFill', k);
    $('btnAir').classList.toggle('ready', k >= 1);
  }
  if (run.bombs.length) {
    for (let i = run.bombs.length - 1; i >= 0; i--) { const b = run.bombs[i]; b.t -= dt; if (b.t <= 0) { explode(b.x, b.z, 5, 3.2, i % 2 === 1); run.bombs.splice(i, 1); } }
  }
  // босс
  if (boss && boss.on) {
    if (run.state === 'fight') {
      const L = run.L, rage = boss.enraged ? 1.5 : 1;
      // ярость на половине здоровья
      if (!boss.enraged && boss.hp < boss.max * 0.5) {
        boss.enraged = true; banner('🔥 ЯРОСТЬ!', 'босс стал быстрее и злее'); sfx.roar(); shake = 0.6; haptic('heavy');
        burst(boss.g.position.x, 3, boss.z, 0xff3a2a, 30, 9);
      }
      // призыв стаи
      boss.summonT -= dt;
      if (boss.summonT <= 0 && boss.z < -6) {
        boss.summonT = (boss.big ? 4 : 6) / rage;
        const n = 3 + Math.floor(L / 5) + (boss.enraged ? 2 : 0), hp0 = run.rec * CFG.zombieHp, spd0 = 3.4 + Math.min(1.2, L * 0.04);
        for (let i = 0; i < n; i++) spawnZombie(clamp(boss.g.position.x + (Math.random() - 0.5) * 5, -R + 0.5, R - 0.5), boss.z + 1 + Math.random() * 2, Math.random() < 0.4 ? 1 : 0, hp0 * (0.8 + Math.random() * 0.5), spd0, Math.round(12 * Math.pow(1.04, L - 1)));
        floater('ПРИЗЫВ!', boss.g.position.x, 6, boss.z, 'r'); sfx.roar();
      }
      // рывок: замах (замирает и краснеет) → бросок вперёд
      if (boss.wind > 0) {
        boss.wind -= dt; shake = Math.max(shake, 0.15);
        if (boss.wind <= 0) { boss.rush = 0.9; sfx.roar(); }
      } else if (boss.rush > 0) {
        boss.rush -= dt; boss.z = Math.min(-2.6, boss.z + CFG.bossSpeed * 5 * dt);
        if (Math.random() < 0.6) burst(boss.g.position.x + (Math.random() - 0.5) * 3, 0.3, boss.z + 1, 0x6b5a48, 2, 4);
      } else {
        boss.chargeT -= dt;
        if (boss.chargeT <= 0 && boss.z < -10) {
          boss.chargeT = (boss.big ? 6 : 8) / rage; boss.wind = 0.9;
          floater('⚠ РЫВОК!', boss.g.position.x, 6.5, boss.z, 'big'); haptic('medium');
        } else if (boss.z < -2.6) boss.z += CFG.bossSpeed * rage * (boss.z > -30 ? 0.6 : 1) * dt;
      }
      if (boss.z >= -2.6) {
        boss.wind = 0; boss.rush = 0;
        if (boss.base !== 'punch') { boss.base = 'punch'; boss.play('punch', 0.2); }
        if (thr('bhit', boss.enraged ? 500 : 700)) {
          const a = killSoldier(), b = killSoldier(); // удар убивает двоих бойцов
          if (!a && !b) { run.hp -= run.maxHp * 0.35; shake = 0.45; sfx.hurt(); haptic('heavy'); if (run.hp <= 0) lose(); }
          else { shake = 0.3; sfx.hurt(); }
        }
      }
    }
    boss.g.position.z = boss.z;
    boss.fl -= dt;
    const red = (boss.enraged ? 0.22 : 0) + (boss.wind > 0 ? 0.35 + Math.sin(run.t * 40) * 0.2 : 0), wht = boss.fl > 0 ? 0.35 : 0;
    for (const m of boss.mats) m.emissive.setRGB(wht + red, wht, wht);
    setW('bHp', boss.hp / boss.max); setTxt('bHpTxt', fmt(Math.max(0, boss.hp)));
  }
  if (boss) boss.update(dt);
  renderCrowds();

  if (boomT > 0) { boomT -= dt; boomSprite.visible = true; boomSprite.scale.setScalar(8 * (1 - boomT / 0.35) + 2); boomSprite.material.opacity = boomT / 0.35; boomLight.intensity = 30 * boomT; }
  else { boomSprite.visible = false; boomLight.intensity = 0; }

  if (run.state !== 'fight') { run.end -= dt; if (run.end <= 0) finishRun(); }

  env.rangeMat.opacity = 0.55 + Math.sin(run.t * 5) * 0.25;
  setW('hHp', run.hp / run.maxHp); setTxt('hHpTxt', Math.max(0, Math.ceil(run.hp)) + ' / ' + run.maxHp);
  setTxt('sFire', '⚡ ' + st.rate.toFixed(1) + '/с');
  setTxt('sDmg', '💥 ' + fmt(st.dmg) + (run.multi > 1 ? ' ×' + run.multi : ''));
  setTxt('sGun', '🔫 ' + WEAPONS[run.tier].name + ' · ' + Math.round(st.range) + 'м');
  setTxt('sSquad', '👥 ' + (1 + squad.length));
  setTxt('sCoins', '🪙 ' + fmt(run.kills * run.killCoin));
  setTxt('hExp', 'EXP ' + run.exp + ' · ур.' + (run.elv + 1));
  // полоска здоровья и счётчик отряда над головой героя
  const hp = toScreen(heroX, 2.55, 0);
  if (hp) $('heroBar').style.transform = `translate(${Math.round(hp.x - 32)}px,${Math.round(hp.y)}px)`;
  const hpk = run.hp / run.maxHp;
  setW('hbFill', hpk);
  const lowNow = hpk < 0.3; if (hudCache.hbLow !== lowNow) { hudCache.hbLow = lowNow; $('heroBar').classList.toggle('low', lowNow); }
  setTxt('hbSq', '👥 ' + squad.length);
  setW('prog', run.t / run.bossT);
  if (run.t > 3) $('hint').classList.add('hidden');
}
function barrelBreak(c) {
  c.on = false; c.g.visible = false;
  if (c.kind === 'boom') { explode(c.x, c.z); return; }
  if (c.kind === 'gun') {
    run.tier = Math.max(run.tier, c.tier); hero.setGun(run.tier); setRangeLine();
    burst(c.x, 0.8, c.z, 0x6a7a8a, 18, 7); burst(c.x, 1.5, c.z, 0xffc52e, 12, 6);
    toast('🔫 ' + WEAPONS[run.tier].name.toUpperCase() + '!', 'gold'); floater('ДАЛЬНОСТЬ ' + WEAPONS[run.tier].range + ' м', c.x, 2.5, c.z, 'big');
    sfx.crate(); haptic('medium'); track('crate', 1);
  } else {
    const n = addSoldiers(c.count, c.x, c.z);
    burst(c.x, 1.2, c.z, 0xffd34a, 20, 6);
    toast('+' + n + ' 👥 В ОТРЯД!', 'gold'); floater('+' + n + ' БОЙЦОВ', c.x, 2.6, c.z, 'big');
    sfx.recruit(); haptic('medium'); track('ally', n);
  }
}
function bossDie() {
  boss.on = false; boss.dead = true; boss.play('die', 0.1, true); boss.flash(0);
  for (let k = 0; k < 4; k++) burst(boss.g.position.x, 1.5 + k, boss.z, k % 2 ? 0x5f2a22 : 0x9a1c1c, 16, 9);
  floater('💀 ПОБЕДА!', 0, 5, boss.z, 'big');
  shake = 0.6; $('bossBar').classList.add('hidden');
  win();
}

// ---------------------------------------------------------------- Камера
const MENU_POS = new THREE.Vector3(0, 1.9, 5.6), MENU_LOOK = new THREE.Vector3(0, 1.25, 0);
const GAME_POS = new THREE.Vector3(0, 8.6, 11.5), GAME_LOOK = new THREE.Vector3(0, 0, -15);
const cp = new THREE.Vector3(), cl = new THREE.Vector3();
let idleT = 0;
function updateCamera(dt) {
  const target = mode === 'menu' || mode === 'loading' ? 0 : 1;
  camT += clamp(target - camT, -dt * 1.3, dt * 1.3);
  const e = camT * camT * (3 - 2 * camT);
  const ln = env.laneOn && mode !== 'menu'; // на уровнях с боковой дорожкой камера чуть правее
  cp.lerpVectors(MENU_POS, GAME_POS, e); cp.x += ((ln ? 0.7 : 0) + heroX * (ln ? 0.6 : 0.45)) * e;
  cl.lerpVectors(MENU_LOOK, GAME_LOOK, e); cl.x += ((ln ? 0.9 : 0) + heroX * (ln ? 0.45 : 0.3)) * e;
  if (mode === 'menu') { idleT += dt; cp.x += Math.sin(idleT * 0.3) * 0.25; }
  if (shake > 0) { shake = Math.max(0, shake - dt); cp.x += (Math.random() - 0.5) * shake; cp.y += (Math.random() - 0.5) * shake; }
  camera.position.copy(cp); camera.lookAt(cl);
  if (hero) {
    hero.g.rotation.y = lerp(0, Math.PI, e);
    hero.aim = lerp(1.1, 0, e);
    if (mode === 'menu') { heroX = heroTX = 0; hero.g.position.x = 0; }
    hero.g.position.y = 0.25 * (1 - e);
    hero.update(mode === 'pause' ? 0 : lastDt);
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
let fpsN = 0, fpsT = 0, last = performance.now(), timeScale = 1, lastDt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.05) dt = 0.05;
  lastDt = dt;
  if (mode === 'play') { for (let k = 0; k < timeScale; k++) updateGame(dt); }
  updateAmbient(dt);
  updateParticles(dt);
  updateCamera(dt);
  if (mode === 'menu') env.podium.children[1].rotation.z += dt * 0.5;
  renderer.render(scene, camera);
  if (fpsEl) { fpsN++; fpsT += dt; if (fpsT >= 0.5) { fpsEl.textContent = Math.round(fpsN / fpsT) + ' FPS · зомби ' + zActive + ' · отряд ' + squad.length + ' · ' + renderer.info.render.calls + ' dc · ' + Math.round(renderer.info.render.triangles / 1000) + 'k tri'; fpsN = 0; fpsT = 0; } }
}

// ---------------------------------------------------------------- Управление
let drag = null;
let heroMax = CFG.heroLimit;
const sens = () => (CFG.heroLimit + heroMax) / (Math.min(window.innerWidth, 600) * 0.7);
canvas.addEventListener('pointerdown', (e) => {
  audio();
  if (mode !== 'play') return;
  drag = { sx: e.clientX, hx: heroTX };
});
window.addEventListener('pointermove', (e) => { if (!drag) return; heroTX = clamp(drag.hx + (e.clientX - drag.sx) * sens(), -CFG.heroLimit, heroMax); });
window.addEventListener('pointerup', () => (drag = null));
window.addEventListener('pointercancel', () => (drag = null));
window.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'ф') keys.l = true; if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'в') keys.r = true; });
window.addEventListener('keyup', (e) => { if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'ф') keys.l = false; if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'в') keys.r = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pauseGame(); });
document.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------------------------------------------------------------- Ежедневная награда и задания
const DAILY = [100, 150, 250, 400, 600, 900, 1500];
const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const dayNum = (s) => { const [y, m, d] = s.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 864e5); };
const rewardMul = () => Math.max(1, Math.round(Math.pow(recPower(S.maxLevel) / 30, 0.8) * 10) / 10);
const dailyReady = () => S.daily.last !== todayStr();
function dailyNextStreak() { if (!S.daily.last) return 1; return dayNum(todayStr()) - dayNum(S.daily.last) === 1 ? (S.daily.streak % 7) + 1 : 1; }
function claimDaily() {
  if (!dailyReady()) return;
  const st = dailyNextStreak(), amount = Math.round(DAILY[st - 1] * rewardMul());
  S.daily = { last: todayStr(), streak: st }; S.coins += amount; save();
  sfx.buy(); haptic('ok'); toastMenu('+' + fmt(amount) + ' 🪙');
}
const MISS_T = {
  kill: { n: 'Убей зомби', g: [60, 120, 200] }, flip: { n: 'Переверни ворота из минуса в плюс', g: [3, 5, 8] },
  win: { n: 'Пройди уровни', g: [2, 3, 4] }, crate: { n: 'Добудь оружие из бочек', g: [2, 3, 5] },
  ally: { n: 'Набери бойцов в отряд', g: [10, 20, 35] }, unlock: { n: 'Взломай замки на воротах', g: [1, 2, 3] },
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
  S.cur = clamp(S.cur, 1, S.maxLevel);
  const P = powerOf(), L = S.cur, rec = recShow(L), loc = locOf(L), h = heroById(previewId || S.hero), pl = playerLevel();
  $('mCoins').textContent = fmt(S.coins); $('mPower').textContent = fmt(P);
  $('mAva').textContent = heroById(S.hero).icon; $('mPlv').textContent = pl.l; $('mXp').style.width = pl.p * 100 + '%';
  $('mHeroName').textContent = h.name; $('mHeroBonus').textContent = h.role + ' · ' + bonusText(h);
  const ch = Math.floor((L - 1) / 10);
  $('mChIcon').textContent = loc.icon;
  $('mChapter').textContent = 'Глава ' + (ch + 1) + ' · ' + loc.name;
  $('mLevel').textContent = 'Уровень ' + L + (L % 5 === 0 ? ' · 💀 главный босс' : '');
  const F = featsOf(L);
  $('mFeat').innerHTML = F.length ? F.map((f) => `<span title="${FEATS[f].tip}">${FEATS[f].icon} ${FEATS[f].name}</span>`).join('') : '';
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
  scene.fog.near = 40; scene.fog.far = 140; heroMax = CFG.heroLimit;
  for (const p of env.toxic) { p.on = false; p.m.visible = false; }
  $('btnAir').classList.add('hidden');
  if (!hero || hero.id !== S.hero) setHero(S.hero);
  if (hero) { hero.dead = false; hero.base = 'idle'; hero.play('idle', 0.3); hero.setGun(S.upg.weapon); hero.g.rotation.z = 0; }
  refreshMenu();
}
function pauseGame() { if (mode !== 'play') return; mode = 'pause'; show('pause'); }

let panel = null;
function openPanel(name) { panel = name; show('panel'); $('panel').classList.toggle('short', name === 'heroes'); renderPanel(); sfx.click(); }
function closePanel() {
  panel = null; hide('panel');
  if (previewId && previewId !== S.hero) { previewId = null; setHero(S.hero); if (mode === 'menu') refreshMenu(); }
  previewId = null;
}
function renderPanel() {
  const P = powerOf();
  $('panelSub').innerHTML = `🪙 <b>${fmt(S.coins)}</b> &nbsp;·&nbsp; 💪 Сила <b>${fmt(P)}</b>`;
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
        h += `<button class="lv ${locked ? 'lock' : done ? 'done' : ''} ${L === S.cur ? 'cur' : ''}" data-lv="${L}">${locked ? '🔒' : L}${L % 5 === 0 ? '<i>💀</i>' : ''}<small class="sys">💪${fmt(recShow(L))}</small></button>`;
      }
      h += '</div>';
    }
  } else if (panel === 'daily') {
    $('panelTitle').textContent = 'Ежедневная награда';
    const ready = dailyReady(), next = dailyNextStreak(), cur = ready ? next : S.daily.streak, mul = rewardMul();
    h = '<div class="tip sys">Заходи каждый день подряд: награда растёт. Пропустишь день, и серия начнётся заново.</div><div class="days">';
    DAILY.forEach((v, i) => {
      const d = i + 1, got = ready ? d < next : d <= cur, now = ready && d === next;
      h += `<div class="day ${got ? 'got' : ''} ${now ? 'now' : ''}">День ${d}<b>${d === 7 ? '💰' : '🪙'}</b>${fmt(v * mul)}</div>`;
    });
    h += '</div><div style="text-align:center;margin-top:14px">' + (ready ? '<button class="playbtn green" data-claim="1" style="height:56px;font-size:22px">ЗАБРАТЬ</button>' : '<div class="tip sys">Сегодня уже забрал. Приходи завтра!</div>') + '</div>';
  } else if (panel === 'miss') {
    $('panelTitle').textContent = 'Задания на сегодня';
    h = '<div class="tip sys">Обновляются каждый день.</div>';
    S.miss.list.forEach((m, i) => {
      const ready = !m.done && m.prog >= m.goal, rw = Math.round(m.reward * rewardMul());
      const name = MISS_T[m.t] ? MISS_T[m.t].n : m.t;
      h += `<div class="upg"><div class="uIco">${m.done ? '✅' : '📋'}</div><div class="uInfo"><div class="uName" style="font-size:14px">${name}</div><div class="uVal sys">${m.prog} / ${m.goal}</div><div class="mbar"><i style="width:${(m.prog / m.goal) * 100}%"></i></div></div>` +
        (m.done ? '<button class="buy sel" disabled>ГОТОВО</button>' : `<button class="buy ${ready ? '' : 'off'}" data-miss="${i}">🪙 ${fmt(rw)}</button>`) + '</div>';
    });
  }
  $('panelBody').innerHTML = h;
}
$('panelBody').addEventListener('click', (e) => {
  audio();
  const b = e.target.closest('button');
  if (!b) {
    const card = e.target.closest('[data-prev]');
    if (card && panel === 'heroes') { previewId = card.dataset.prev; setHero(previewId); sfx.click(); refreshMenu(); }
    return;
  }
  if (b.dataset.buy) {
    const u = UPG.find((q) => q.id === b.dataset.buy), k = S.upg[u.id];
    if (k >= u.max) return;
    const cost = u.cost(k);
    if (S.coins < cost) { sfx.no(); haptic('err'); return; }
    S.coins -= cost; S.upg[u.id]++; save(); sfx.buy(); haptic('light');
    if (u.id === 'weapon' && hero) hero.setGun(S.upg.weapon);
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
    m.done = true; const rw = Math.round(m.reward * rewardMul()); S.coins += rw; save(); sfx.buy(); haptic('ok'); toastMenu('+' + fmt(rw) + ' 🪙'); refreshMenu();
  }
});
document.querySelectorAll('[data-panel]').forEach((b) => b.addEventListener('click', () => { audio(); openPanel(b.dataset.panel); }));
$('panelClose').addEventListener('click', () => { sfx.click(); closePanel(); });
$('btnPlay').addEventListener('click', () => { audio(); sfx.click(); startLevel(S.cur); });
$('btnSound').addEventListener('click', () => { audio(); S.sound = !S.sound; save(); refreshMenu(); sfx.click(); });
$('btnPause').addEventListener('click', () => { sfx.click(); pauseGame(); });
$('btnAir').addEventListener('click', () => { audio(); airStrike(); });
$('pResume').addEventListener('click', () => { audio(); hide('pause'); mode = 'play'; last = performance.now(); });
$('pMenu').addEventListener('click', () => { sfx.click(); toMenu(); });
$('rMain').addEventListener('click', () => { audio(); sfx.click(); startLevel(S.cur); });
$('rUpg').addEventListener('click', () => { sfx.click(); toMenu(); openPanel('upg'); });
$('rMenu').addEventListener('click', () => { sfx.click(); toMenu(); });

// ---------------------------------------------------------------- Старт
if (QS.has('debug')) window.__g = {
  get S() { return S; }, get run() { return run; }, get boss() { return boss; }, zs, barrels, gates, squad,
  startLevel, toMenu, save, setHeroX: (x) => (heroTX = x), speed: (k) => (timeScale = k),
  snap: () => { camT = 1; updateCamera(0); updateAmbient(0); updateParticles(0); renderer.render(scene, camera); },
  sim: (sec) => { for (let i = 0; i < sec * 60 && mode === 'play'; i++) { updateGame(1 / 60); if (hero) hero.update(1 / 60); } return mode; },
};
(async function boot() {
  const fonts = document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]) : Promise.resolve();
  const models = ['Z_Warzombie', 'Z_Parasite', 'Z_Copzombie', 'Z_Zombiegirl', 'S_SwatGuy', 'B_Mutant', 'B_Warrok', S.hero];
  const clips = ['FiringRifle', 'Idle', 'Hit', 'Dying', 'ZWalk', 'ZRun', 'ZDie', 'MWalk', 'MPunch', 'MDie'];
  let done = 0; const total = models.length + clips.length;
  const tick = () => { done++; $('lbar').style.width = (done / total) * 90 + '%'; };
  try {
    await Promise.all([...models.map((n) => loadGLB(n).then(tick)), ...clips.map((n) => loadClip(n).then(tick))]);
  } catch (e) { $('ltxt').textContent = 'Не удалось загрузить модели. Проверь интернет и открой заново.'; console.error(e); return; }
  await fonts;
  $('ltxt').textContent = 'Готовим зомби…';
  await new Promise((r) => setTimeout(r, 30));
  ZB.Z_Warzombie = { walk: bake('Z_Warzombie', 'ZWalk', 12, 1.85, MAXZ), die: bake('Z_Warzombie', 'ZDie', 10, 1.85, MAXZ) };
  ZB.Z_Parasite = { run: bake('Z_Parasite', 'ZRun', 10, 1.8, MAXZ), die: bake('Z_Parasite', 'ZDie', 10, 1.8, MAXZ) };
  ZB.Z_Copzombie = { walk: bake('Z_Copzombie', 'ZWalk', 12, 1.9, MAXZ), die: bake('Z_Copzombie', 'ZDie', 10, 1.9, MAXZ) };
  ZB.Z_Zombiegirl = { walk: bake('Z_Zombiegirl', 'ZWalk', 12, 1.75, MAXZ), die: bake('Z_Zombiegirl', 'ZDie', 10, 1.75, MAXZ) };
  SQ = { fire: bake('S_SwatGuy', 'FiringRifle', 6, 1.85, CFG.maxSquad + 30), die: bake('S_SwatGuy', 'Dying', 10, 1.85, CFG.maxSquad) };
  zShadow = IM(shadowGeo, shadowMat, MAXZ); zShadow.renderOrder = 1;
  sqShadow = IM(shadowGeo, shadowMat, sqShadowN); sqShadow.renderOrder = 1;
  $('lbar').style.width = '100%';
  mode = 'menu';
  setHero(S.hero);
  toMenu();
  $('loading').style.display = 'none';
  requestAnimationFrame(frame);
  for (const h of HEROES) loadGLB(h.id).catch(() => {});
})();
