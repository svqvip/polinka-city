// «Polinka City» — все уровни. Каждый собран вручную: своя идея, своя цель, свой ритм.
//
// Сценарий (s) — это строка из команд. Число — пауза в секундах, буква — событие, цифра после буквы — количество.
//   Зомби:  W обычные · R бегуны · B громилы · X бомбы · S щитоносцы · M матрёшки · P плевуны · H шаманы · J прыгуны · A золотые · O орда · E элита
//           строй: W8- стеной, W8| колонной, W8< с двух краёв, W8^ клином (без знака — вразнобой)
//   Дорога: G ворота (G:gun — конкретный вид; G:buff усиления, G:expr примеры, G:light светофор, G:quiz вопрос, G:shell напёрстки, G:slalom змейка, G:code кодовый замок) · Y:a,b развилка · Q6 проверка «нужно 6 бойцов» · L боковая дорожка
//           I улей (разбей — пчёлы жалят зомби) · F5 пять воздушных шариков с призами
//           K бочка с бойцами · U бочка с оружием · D взрывная бочка · V ящик с неба · T ядовитая лужа · C машина · Z молния · N3 свои бегут к рубежу
// goal: boss (убить босса) · hold (продержаться) · save (спасти своих) · kill (убить нужных) · quiz (решить задачки)
// boss.gates — какие ворота приезжают во время боя с боссом (верный ответ бьёт по боссу)
// f: side, fog, night, storm, solo · wp: особое оружие на весь уровень · abil: air, freeze, rage · k: крепость зомби (1 — обычная)
export const LEVELS = [
  // ---------------------------------------------------------------- Глава 1 · Город: учимся, каждый уровень — новый приём
  { n: 'Первый рубеж', icon: '🎯', tip: 'Разбей ворота выстрелами и забери бонус', chips: ['🎯 Разминка'], k: 0.9,
    s: 'W5 1.5 G 3.5 W6- 1 K 3.5 W7 1 D 3 G:pm 3 W8< 1 R3 4', boss: { tr: ['summon'], k: 0.7 } },
  { n: 'Подарки с неба', icon: '🪂', tip: 'Цветные ворота дают усиление на несколько секунд', chips: ['🪂 Ящики с неба', '🔋 Усиления'],
    s: 'W6 1 V 3 G:buff 2 R5 2 A1 V 3 W8- 3 G 2 W8^ 1 V 3 E 5 A1 W8< 2 D 3 G 2 R6 V 4', boss: { tr: ['summon', 'charge'], k: 0.85 } },
  { n: 'Объезд', icon: '➡️', tip: 'Справа вторая дорога: там бонусы и ловушки', chips: ['➡️ Вторая дорога'], f: ['side'],
    s: 'W5 L 3 G 1 W7 2 L 3 R5 2 L 2 G 2 W9- 1 L 3 B1 W5 2 L 3 G 1 E 3 L 3 W10^ 2 L 4', boss: { tr: ['summon', 'charge'], k: 0.75 } },
  { n: 'Цепная реакция', icon: '💚', tip: 'Взорви зелёного рядом с боссом: это больнее пуль', chips: ['💚 Зомби-бомбы', '💥 Взрывы бьют босса'], k: 1.1,
    s: 'X2 W8^ 3 D W6 3 G 2 X4- W10- 4 D X2 1 K 3 W12^ X3 4 G:buff 2 D D W10- 3 X5 R6 4 G 2 W14 X4 4', boss: { tr: ['summon', 'boom'], k: 1.15 } },
  { n: 'Мясник', icon: '💀', tip: 'Покраснел и замер — сейчас бросится', chips: ['🧟 Орда', '💀 Главный босс'],
    s: 'W7- 2 G 3 R6< 2 K 3 W9 B1 3 G:buff 2 U 2 O34 7 G:hp 3 E 4 W10^ D 3 G 3 R8 3', boss: { tr: ['summon', 'charge'], name: 'МЯСНИК' } },
  { n: 'Сирена в тумане', icon: '🌫', tip: 'Босса не будет: просто доживи до подмоги', chips: ['⏱ Продержись', '🌫 Туман', '☣️ Лужи'], f: ['fog'], goal: { t: 'hold' }, k: 1.35,
    s: 'W7 2 T R4 2 G 2 W8- T 3 R8< 3 K 1 T W7 3 G:wall 3 B2 T 3 R10 3 G 1 W12- T 4 J5 T 3 O30 5 W12^ T 4 R10< B2 6' },
  { n: 'Развилка', icon: '🔀', tip: 'Выбираешь ворота — выбираешь, что будет дальше', chips: ['🔀 Сам выбираешь путь'],
    s: 'W6 2 Y:crowd,rest 9 W7- 2 G:expr 3 Y:cars,armory 9 R6 2 G 2 Y:elite,storm 9 W8^ 3', boss: { tr: ['summon', 'throw'] } },
  { n: 'Спаси своих', icon: '🪖', tip: 'Расчищай дорогу перед бегущими бойцами', chips: ['🪖 Спасти 7 из 10'], goal: { t: 'save', need: 7 }, k: 0.85,
    s: 'W4 2 N2 R3 5 G 2 W6< 2 N2 4 R4 2 K 2 W6- 2 N3 R5 6 G 2 B1 W5 3 N3 R6 6' },
  { n: 'Живая стена', icon: '🛡', tip: 'Щит снимают взрывы: бочки и авиаудар', chips: ['🛡 Щитоносцы', '💣 Авиаудар'], abil: 'air', k: 0.92,
    s: 'W6 2 S3- 1 D 4 G 2 W8 S2 3 D K 3 S5- 2 D W6 4 G 3 R8 2 S4^ D 4 G 1 B1 S3 4 S6- D D 5', boss: { tr: ['summon', 'charge'], sum: 6 } },
  { n: 'Камнепад', icon: '💀', tip: 'Красный круг — туда упадёт камень. Отойди', chips: ['🪨 Уворачивайся', '🚗 Машины', '💀 Главный босс'],
    s: 'W7 2 C 3 G 2 R7< 1 C 3 W9- C 3 K 2 G 2 E 2 C 4 O28 3 C 4 G:hp 2 U B2 W6 3 C 3', boss: { tr: ['summon', 'throw', 'slam'], name: 'КАМНЕЛОМ', k: 0.86 } },
  // ---------------------------------------------------------------- Глава 2 · Побережье: новые враги и особое оружие
  { n: 'Миниган-вечеринка', icon: '🔥', tip: 'Патронов море, зомби тоже', chips: ['🔥 Миниган', '⏱ Продержись'], wp: 'mini', goal: { t: 'hold' }, k: 0.72,
    s: 'W16 2 R14 3 W22- 3 G:buff 1 O40 4 B4 W14 3 R20< 3 G:wall 1 X5 W24^ 4 O50 5 B5 J12 4 W30- 3 E O50 8' },
  { n: 'Час пик', icon: '🚗', tip: 'Машины давят всех: замани зомби под колёса', chips: ['🚗 Машины без тормозов', '🦘 Прыгуны'],
    s: 'W6 C 3 J4 2 G 1 C 3 W10^ C 3 K 1 C 2 J6 2 C C 4 G:light 2 W12- C 3 B2 C 3 U C 2 J8 C 3 G 2 C C W10 4', boss: { tr: ['summon', 'strafe'], sum: 11 } },
  { n: 'Матрёшки', icon: '🪆', tip: 'Убил большого — выскочат трое мелких', chips: ['🪆 Матрёшки', '💥 Дробовик'], wp: 'shot', k: 0.95,
    s: 'M1 W4 3 G 2 M2- 4 R5 K 3 M3^ 5 G 2 W8- M1 4 M4- 5 G:risk 2 D M2 W6 4 M5^ 6', boss: { tr: ['summon', 'charge'], sum: 7 } },
  { n: 'Кислотный пляж', icon: '🤮', tip: 'Плевуны бьют издалека: двигайся и выбивай их первыми', chips: ['🤮 Убить 10 плевунов'], goal: { t: 'kill', z: 9, need: 10, w: 'плевунов' },
    s: 'W5 1 P1 4 G 2 P2 W6 4 R6 K 3 P2< W7- 4 G 2 S3- P2 5 P2 J5 4 G:hp 2 W9 P3< 5' },
  { n: 'Панцирь', icon: '💀', tip: 'Синий пузырь не пробить, пока жива охрана', chips: ['🛡 Босс под щитом', '💀 Главный босс'],
    s: 'S3- W5 3 G 3 R8 K 3 W10^ S2 4 G:gun 2 D S4- 4 O30 5 G 2 E M2 5 U W8 3', boss: { tr: ['summon', 'shield', 'charge'], name: 'ПАНЦИРЬ', k: 0.9 } },
  { n: 'Ночная смена', icon: '🌙', tip: 'Шаман поднимает мёртвых. Убей его первым', chips: ['🌙 Ночь', '🔮 Шаманы', '⏱ Продержись'], f: ['night'], goal: { t: 'hold' }, k: 1.3,
    s: 'W6 2 R5 2 H1 W5 4 G 2 J6 2 W8- 3 H1 R6< 4 K 1 B2 3 G 2 H2 W8 5 O26 5 G:hp 1 J8 3 H1 S3- 4 R12 B2 7' },
  { n: 'Арифметика', icon: '🧮', tip: 'Считай примеры: на проверке нужен большой отряд', chips: ['🧮 Примеры на воротах', '✅ Проверка отряда'], k: 1,
    s: 'G:plus 4 W5 G:big 4 Q4 3 W6- 1 G:expr 4 G:quiz 4 R6 K 1 Q7 4 G:expr 4 W8 G:quiz 4 G:move 3 B1 1 Q10 4 G:hp 3 W8 3', boss: { tr: ['summon', 'throw'] } },
  { n: 'Золотая лихорадка', icon: '💰', tip: 'Золотые бегут быстро. Не упусти их', chips: ['💰 Поймать 8 из 10', '⚡ Ярость'], goal: { t: 'kill', z: 12, need: 8, w: 'золотых' }, abil: 'rage',
    s: 'A1 W4 4 A1 R4 3 G 2 W7- 1 A2< 4 K B1 2 A1 J4 4 G 2 W8^ 1 A2 5 S3- 1 A2< 4 R6 1 A1 5' },
  { n: 'Таран', icon: '🚛', tip: 'Останови грузовик до мешков, иначе рубежу конец', chips: ['🚛 Останови грузовик'],
    s: 'W7 2 G 3 C R6 3 K W8- 3 G:gun 2 B2 C 4 W9^ 2 U 2 G 3 R9< 3', boss: { truck: true, name: 'ТАРАН' } },
  { n: 'Близнецы', icon: '💀', tip: 'Упал первый — сразу выйдет второй', chips: ['👥 Два босса подряд', '💀 Главный босс'],
    s: 'W8< 2 G 3 J6 K 3 M2 W6 4 G 2 O32 6 G:hp 2 E P1 5 U W10- D 3 G 3', boss: { tr: ['summon', 'strafe'], name: 'ЛЕВЫЙ', k: 0.5, next: { tr: ['charge', 'throw', 'summon'], name: 'ПРАВЫЙ', k: 0.55 } } },
  // ---------------------------------------------------------------- Глава 3 · Сакура-парк: всё по-взрослому
  { n: 'Снайпер', icon: '🔭', tip: 'Пуля бьёт насквозь: лови их на одной линии', chips: ['🔭 Снайперка', '🔮 Убить 6 шаманов'], wp: 'snipe', goal: { t: 'kill', z: 10, need: 6, w: 'шаманов' }, k: 1.15,
    s: 'W6| 2 H1 3 W8| 2 G 2 H1 S3| 4 B2| 2 K 2 H1 W8| 5 G 2 M2| 2 H2 5 R8| 3 H1 W8| 4 H1 5' },
  { n: 'Гроза', icon: '⚡', tip: 'Молния бьёт в круг. Зомби там тоже сгорят', chips: ['⚡ Молнии', '🌧 Ливень'], f: ['storm'],
    s: 'W7 Z 2 Z 2 G 1 R7 Z 3 W10^ Z Z 3 K Z 2 G 2 B2 Z 2 J6 Z 3 O28 Z 2 Z Z 3 G 2 E Z 3 W10- Z Z 4', boss: { tr: ['summon', 'slam', 'storm'], k: 0.9 } },
  { n: 'Казино', icon: '🎰', tip: 'Рулетка крутится: разбей ворота в нужный момент', chips: ['🎰 Рулетки', '🎁 Напёрстки', '☠ Риск'], abil: 'rage', k: 1.2,
    s: 'W6 1 G:roul 4 G:risk 5 W8- 1 G:shell 5 K M2 3 G:risk 5 R8 1 G:roul 4 G:shell 5 X4 W8 3 G:risk 6 G:roul 3', boss: { tr: ['summon', 'strafe', 'boom'] } },
  { n: 'Огнемёт', icon: '🔥', tip: 'Бьёт близко, зато жжёт всю толпу', chips: ['🔥 Огнемёт', '⏱ Продержись'], wp: 'flame', goal: { t: 'hold' }, k: 1.1,
    s: 'W12 3 R12 3 G:buff 1 W18- 4 M3 3 O36 5 K S4- 4 G 1 J12 3 W22^ 4 B4 R10 4 G:hp 1 M4 X4 4 O44 8' },
  { n: 'Кошмар', icon: '💀', tip: 'Босс исчезает и появляется ближе', chips: ['🌙 Ночь', '👻 Босс-призрак', '💀 Главный босс'], f: ['night'],
    s: 'J5 W5 3 G 3 H1 W7 5 R9< K 3 G 2 P2 S3- 5 O30 5 G:hp 2 E J5 5 U M2 4', boss: { tr: ['summon', 'blink', 'throw'], name: 'КОШМАР', k: 0.9 } },
  { n: 'Без подмоги', icon: '🎀', tip: 'Отряда нет. Вся надежда на меткость и заморозку', chips: ['🎀 Без отряда', '❄️ Заморозка'], f: ['solo'], abil: 'freeze', k: 1.1,
    s: 'W7 2 R5 3 Y:rest,armory 8 W9- 2 J6 3 B2 D 3 W10^ 3 Y:elite,crowd 9 S3- D 3 R9< 3 G:hp 3 M2 W6 4', boss: { tr: ['charge', 'summon'], k: 0.85 } },
  { n: 'Два фронта', icon: '🚚', tip: 'Бонусы справа, грузовик по центру. Успей всё', chips: ['➡️ Вторая дорога', '🛡 Щитоносцы', '🚛 Грузовик'], f: ['side'],
    s: 'W7 L 3 S3- 1 L 3 G 1 R8 2 L 3 W9- C 3 L 2 G 2 S4- D 2 L 3 J7 C 3 L 2 G 2 E 2 L 3 W10^ L 4', boss: { truck: true, name: 'БУЛЬДОЗЕР', k: 0.95 } },
  { n: 'Последний отряд', icon: '🪖', tip: 'Ночь, плевуны и двенадцать своих на дороге', chips: ['🪖 Спасти 8 из 12', '🌙 Ночь'], f: ['night'], goal: { t: 'save', need: 8 }, k: 1.15,
    s: 'W5 2 N2 R3 5 J4 2 N2 W5< 5 G 1 P1 2 N2 R5 5 K S2- 3 N3 J4 6 G 1 B1 2 N3 R7 7' },
  { n: 'Осада', icon: '🏰', tip: 'Все враги сразу. Береги заморозку на орду', chips: ['⏱ Продержись', '🧟 Все виды зомби', '❄️ Заморозка'], goal: { t: 'hold' }, abil: 'freeze', k: 1.25,
    s: 'W8 2 J5 2 G 2 S4- D 3 M2 R5 4 K P2 3 G 2 X4 W10^ 4 H1 B2 4 C G 2 O34 6 E 3 G:hp 1 S4- J6 4 M3 C 4 U H1 W8 4 X5 O40 6 B3 R12 7' },
  { n: 'ВАРРОК', icon: '👹', tip: 'Финал. Он умеет всё, что умели другие', chips: ['👹 Финальный босс', '💣 Авиаудар'], abil: 'air',
    s: 'W9- S2 3 G 3 J6 P1 3 K M2 4 G:buff 2 O34 5 C 2 G:gun 2 H1 W8 5 E X4 5 G:hp 2 U R10< 4', boss: { tr: ['summon', 'charge', 'slam', 'shield', 'blink'], name: 'ВАРРОК', k: 0.8 } },
  // ---------------------------------------------------------------- Глава 4 · Горы: думай быстрее, чем едут ворота
  { n: 'Светофор', icon: '🚦', tip: 'Плюс и минус меняются местами. Бей только по синим', chips: ['🚦 Поймай момент', '🔋 Усиления'], k: 0.9,
    s: 'W8 2 G:light 4 R8< 2 G:light 4 W10- K 3 G:buff 3 J6 2 G:light 4 O28 4 G:light 3 E 3 W10^ 2 G:light 4', boss: { tr: ['summon', 'charge'], k: 0.85, gates: ['light', 'buff'] } },
  { n: 'Напёрстки', icon: '🎁', tip: 'Запомни, где подарок, и не упусти его из виду', chips: ['🎁 Следи за подарком', '👻 Босс-призрак'], k: 0.9,
    s: 'W6 1 G:shell 5 W9- 2 R6 3 G:shell 5 M3 3 G:buff 3 S4- D 3 G:shell 5 J8 3 B2 W8 3 G:shell 4', boss: { tr: ['summon', 'blink'], name: 'ФОКУСНИК', k: 0.85, gates: ['shell', 'buff'] } },
  { n: 'Экзамен', icon: '🎓', tip: 'Вопрос внизу, ответ на воротах. Нужно 6 верных', chips: ['🎓 Решить 6 из 8'], goal: { t: 'quiz', need: 6 }, k: 0.85,
    s: 'W6 1 G:quiz 5 W7- 1 G:quiz 5 R7 2 G:quiz 5 K W8^ 2 G:quiz 5 J6 2 G:quiz 5 S3- 2 G:quiz 5 R9< 2 G:quiz 5 W9- 2 G:quiz 8' },
  { n: 'Батарейки', icon: '🔋', tip: 'Усиления идут одно за другим. Собирай лучшую пару', chips: ['🔋 Усиления подряд', '⏱ Продержись'], goal: { t: 'hold' }, k: 1.15,
    s: 'W12 2 G:buff 3 R14 2 G:buff 3 W20- 3 G:buff 2 O40 4 G:buff 3 B4 W12 3 G:buff 3 J12 X4 3 G:buff 2 W24^ 4 G:buff 2 O44 5 G:buff 2 M4 R12 8' },
  { n: 'Экзаменатор', icon: '💀', tip: 'Верный ответ бьёт босса сильнее пуль', chips: ['🎓 Ответы бьют босса', '💀 Главный босс'],
    s: 'W8- 2 G:quiz 4 R8 K 3 G:expr 4 S4- D 3 G:quiz 4 O30 5 G:buff 2 E M2 4', boss: { tr: ['summon', 'throw'], name: 'ЭКЗАМЕНАТОР', k: 1.1, gates: ['quiz'] } },
  { n: 'Змейка', icon: '🐍', tip: 'Зелёные ворота идут подряд: смотри на ряд вперёд', chips: ['🐍 Четыре подряд', '🚗 Машины'], k: 0.9,
    s: 'W7 1 G:slalom 3 R8 3 C 3 G:slalom 3 W10- K 3 G:buff 3 J8 C 3 G:slalom 3 W10^ 3 E 3 G:slalom 3', boss: { tr: ['summon', 'strafe'], k: 0.85, gates: ['slalom', 'buff'] } },
  { n: 'Кодовый замок', icon: '🔐', tip: 'Запомни три фигуры и разбей их по порядку', chips: ['🔐 Запомни код', '🛡 Щитоносцы'], k: 0.8,
    s: 'W7 1 G:code 3 S3- D K 3 R7 2 G:code 3 W10- K 3 G:buff 3 P2 W6 K 3 G:code 3 S5- D 3 G:expr 2 B2 3 G:code 3', boss: { tr: ['summon', 'shield'], name: 'СЕЙФ', k: 0.5, gates: ['code', 'buff'] } },
  { n: 'Быстрый счёт', icon: '🧮', tip: 'Посчитай оба примера и выбери, где бойцов больше', chips: ['🧮 Примеры', '✅ Проверка отряда'], k: 0.95,
    s: 'G:expr 3 W7 1 G:expr 3 R7 1 G:expr 3 W6 1 Q12 4 W9- 1 G:expr 3 J6 1 G:quiz 3 K W8 1 G:expr 3 R6 1 Q18 4 W10^ G:expr 4 S4- D 2 G:expr 4', boss: { tr: ['summon', 'slam'], k: 0.9, gates: ['expr', 'quiz'] } },
  { n: 'Большая игра', icon: '🎪', tip: 'Все игры сразу. Доживи до конца', chips: ['🎪 Все ворота', '⏱ Продержись', '⚡ Ярость'], goal: { t: 'hold' }, abil: 'rage', k: 1.2,
    s: 'W10 2 G:light 4 R10 1 G:shell 5 W14- 2 G:quiz 4 J8 2 G:risk 5 B3 1 G:buff 3 O36 4 G:light 4 S4- D 2 G:shell 5 M3 2 G:roul 4 W16^ 2 G:quiz 4 X4 R12 7' },
  { n: 'АРХИТЕКТОР', icon: '👹', tip: 'Это он построил все ворота. Обыграй его', chips: ['👹 Финал главы', '🎓 Ответы бьют босса', '💣 Авиаудар'], abil: 'air',
    s: 'W9- 2 G:code 3 J6 P1 3 G:shell 4 K S4- 3 G:slalom 3 O32 4 G:buff 2 E X3 4 G:quiz 3 W9^ 3', boss: { tr: ['summon', 'charge', 'slam', 'shield'], name: 'АРХИТЕКТОР', k: 1.2, gates: ['quiz', 'light', 'shell', 'buff', 'expr'] } },
  // ---------------------------------------------------------------- Глава 5 · Цветочная поляна: пчёлы за нас, цветы за босса
  { n: 'Пчелиный рой', icon: '🐝', tip: 'Разбей улей: пчёлы сами найдут зомби', chips: ['🐝 Ульи с пчёлами'], k: 0.95,
    s: 'W7 1 I 4 W9- 1 G 3 I 1 R8 3 K 2 W12^ I 4 J6 2 G:buff 3 I 1 O30 5 E 2 G 2 I W12- 4', boss: { tr: ['summon', 'charge'], k: 0.8 } },
  { n: 'Сорняки', icon: '🌿', tip: 'Лезут со всех сторон. Жги их огнемётом', chips: ['🔥 Огнемёт', '⏱ Продержись', '🪆 Матрёшки'], wp: 'flame', goal: { t: 'hold' }, k: 0.7,
    s: 'W14< 3 M3 2 G:buff 2 R14 3 W18- I 3 P2 J8 4 O36 4 G 1 M4- 4 W22< 3 G:hp 1 X5 B3 3 R16< I 4 M4 W14 4 O44 8' },
  { n: 'Ромашка', icon: '🌼', tip: 'Гадать не надо: считай. Нужно 7 верных', chips: ['🎓 Решить 7 из 9'], goal: { t: 'quiz', need: 7 }, k: 1.1,
    s: 'W7 1 G:quiz 5 R7 1 G:quiz 5 W8- K 2 G:quiz 5 J6 1 G:quiz 5 W9^ 2 G:quiz 5 I R8< 2 G:quiz 5 S3- 2 G:quiz 5 W8 B1 2 G:quiz 5 M2 2 G:quiz 8' },
  { n: 'Газонокосилка', icon: '🚜', tip: 'Она едет прямо по цветам. Останови до мешков', chips: ['🚜 Останови косилку', '➡️ Вторая дорога'], f: ['side'], k: 1.35,
    s: 'W8 L 3 I 2 R8 G 2 L 3 W10- 2 L 2 K J7 3 G:gun 2 L 3 S4- D 2 I 3 L 2 G 2 E 2 L 3 W12^ L 4', boss: { truck: true, name: 'КОСИЛКА', look: 'mower', icon: '🚜', k: 1.05 } },
  { n: 'ШИПОВНИК', icon: '💀', tip: 'Его лечат цветы. Сломай их, потом бей босса', chips: ['🌹 Цветы лечат босса', '💀 Главный босс'], k: 1.15,
    s: 'W9- 2 G 3 P2 R7 3 I 2 W12^ K 3 G:buff 2 S4- D 3 O32 5 G:hp 2 M3 I 4 U J8 4', boss: { tr: ['summon', 'heal', 'throw'], name: 'ШИПОВНИК', hat: 'wreath', icon: '🌹', k: 1 } },
  { n: 'Пикник', icon: '🧺', tip: 'Гости бегут к мешкам. Пчёлы их не тронут', chips: ['🧺 Спасти 9 из 13', '🐝 Ульи'], goal: { t: 'save', need: 9 }, k: 2.1,
    s: 'W6 2 N2 R4 4 I 2 N3 W7< 5 G 1 J5 2 N2 R5 4 K 1 I 3 N3 W8- 6 G 1 B2 2 N3 R8 I 7' },
  { n: 'Летняя гроза', icon: '🌩', tip: 'Молния, пчёлы и ты против всех сразу', chips: ['⚡ Молнии', '🌧 Ливень', '🐝 Ульи'], f: ['storm'], k: 1.8,
    s: 'W9 Z 2 I 2 G 1 R9 Z 3 W12- Z Z 3 K Z 2 G:light 3 J8 Z 2 I 2 O32 Z 3 Z Z 2 G:buff 2 E Z 3 M3 Z Z 4', boss: { tr: ['summon', 'storm', 'charge'], k: 1.5 } },
  { n: 'Медовая лихорадка', icon: '🍯', tip: 'Золотые бегут за мёдом. Поймай девять', chips: ['💰 Поймать 9 из 11', '⚡ Ярость'], goal: { t: 'kill', z: 12, need: 9, w: 'золотых' }, abil: 'rage', k: 2.2,
    s: 'A1 W6 4 A2 R5 4 G 2 I 1 W8- 2 A2< 4 K J5 2 A1 4 G:buff 2 W10^ 1 A2 5 I S3- 2 A2< 4 R8 1 A1 5' },
  { n: 'Сенокос', icon: '🌾', tip: 'Стена за стеной. Коси всё, что видишь', chips: ['🔥 Миниган', '⏱ Продержись', '❄️ Заморозка'], wp: 'mini', goal: { t: 'hold' }, abil: 'freeze', k: 0.92,
    s: 'W20- 2 W20- 3 I R16 3 G:buff 1 W26- 3 S5- 1 O46 4 G:wall 1 J14 3 W28- W14 4 I B5 3 O52 4 G:buff 1 M5- 4 W32- 3 E O54 8' },
  { n: 'ХОЗЯИН ПАСЕКИ', icon: '👑', tip: 'Щит держит охрана, а раны лечат цветы', chips: ['👑 Финал главы', '🌹 Цветы лечат босса', '❄️ Заморозка'], abil: 'freeze', k: 1.45,
    s: 'W10- 2 G 3 J8 P1 3 I K 3 W12^ 3 G:buff 2 O34 4 S4- D 2 G:quiz 4 E M2 4 I U 2 G:hp 2 R12< 4', boss: { tr: ['summon', 'heal', 'shield', 'charge'], name: 'ХОЗЯИН ПАСЕКИ', hat: 'crown', icon: '👑', k: 1.25, gates: ['buff', 'quiz'] } },
  // ---------------------------------------------------------------- Глава 6 · Луна-парк: каждый аттракцион — своя игра
  { n: 'Тир', icon: '🎈', tip: 'Встань напротив шарика и сбей его. В каждом приз', chips: ['🎈 Сбить 14 из 20'], goal: { t: 'kill', z: 20, need: 14, w: 'шаров' }, k: 1.9,
    s: 'F3 3 W6 6 F2 1 R6 5 G 2 W8- F3 6 J5 K 2 F2 4 W9^ 2 F3 4 G:buff 2 R8< 1 F3 5 J6 1 F4 8' },
  { n: 'Фейерверк', icon: '🎆', tip: 'Каждый залп взрывается салютом. Бей в гущу', chips: ['🎆 Салют вместо пуль', '⏱ Продержись'], wp: 'rocket', goal: { t: 'hold' }, k: 2.2,
    s: 'W16^ 3 R14 3 G:buff 1 W22^ 3 O38 4 S5- 2 G:hp 1 J14 F3 4 M4^ W12 4 O44 4 G:buff 1 X4 B4 4 W28^ 3 R18< 3 E O50 8' },
  { n: 'Американские горки', icon: '🎢', tip: 'Змейка, машины, змейка. Не зевай на поворотах', chips: ['🐍 Змейки', '🚗 Вагончики без тормозов'], k: 1.75,
    s: 'W8 1 G:slalom 2 C 3 R9 C 2 G:slalom 2 C C 3 W12- K 2 G:slalom 2 J8 C 3 F2 3 C C 2 G:slalom 2 O30 C 4 E 2 G:slalom 3', boss: { tr: ['summon', 'strafe', 'charge'], name: 'ВАГОНЕТКА', k: 1.45, gates: ['slalom', 'buff'] } },
  { n: 'Комната страха', icon: '👻', tip: 'Шаманы прячутся за толпой. Найди всех восьмерых', chips: ['🌙 Ночь', '🔮 Убить 8 шаманов', '⚡ Ярость'], f: ['night'], goal: { t: 'kill', z: 10, need: 8, w: 'шаманов' }, abil: 'rage', k: 1.25,
    s: 'W8 2 H1 J5 4 G 2 H1 R8< 4 S3- H1 3 K 2 H1 W10- 4 G:shell 4 J7 H2 5 M2 H1 4 G:hp 1 W10^ H2 6' },
  { n: 'КЛОУН', icon: '🤡', tip: 'Он исчезает и кидается. Не стой на месте', chips: ['👻 Босс-призрак', '🎁 Напёрстки', '💀 Главный босс'], k: 2.3,
    s: 'W9- F2 3 G:shell 4 X4 W9 3 J8 K 3 G:roul 4 M3 3 O34 5 F3 2 G:buff 2 E X3 5 G:shell 4 R10< U 4', boss: { tr: ['summon', 'blink', 'throw', 'boom'], name: 'КЛОУН', hat: 'clown', icon: '🤡', k: 2.4, gates: ['shell', 'roul'] } },
  { n: 'Карусель', icon: '🎠', tip: 'Всё кружится. Бонусы то слева, то справа', chips: ['➡️ Вторая дорога', '⏱ Продержись', '🎰 Рулетки'], f: ['side'], goal: { t: 'hold' }, k: 2.4,
    s: 'W12 L 3 G:move 2 R12 L 3 W14- 1 L 3 G:roul 2 J10 L 3 B3 F2 3 L 2 O36 3 G:move 2 L 3 S4- D 2 L 3 W18^ G:light 3 L 2 M4 R10 L 8' },
  { n: 'Силомер', icon: '🔨', tip: 'Отряда нет, поезд едет. Покажи, на что способен', chips: ['🎀 Без отряда', '🚂 Останови паровоз', '⚡ Ярость'], f: ['solo'], abil: 'rage', k: 1.2,
    s: 'W8 2 R6 F2 3 G:buff 2 W10- 2 D J6 3 G:gun 2 B2 D 3 F3 3 W12^ 3 G:buff 2 S3- D 3 R10< 3 U M2 4', boss: { truck: true, name: 'ПАРОВОЗ', look: 'train', icon: '🚂', k: 1.1 } },
  { n: 'Потерянные билеты', icon: '🎟', tip: 'Ночь, толпа и четырнадцать своих. Расчисти путь', chips: ['🪖 Спасти 10 из 14', '🌙 Ночь'], f: ['night'], goal: { t: 'save', need: 10 }, k: 2.9,
    s: 'W6 2 N2 R4 5 J5 2 N3 W6< 5 G 1 F2 2 N2 R6 5 K S3- 3 N3 J5 6 G 1 P1 2 N2 W8 5 N2 R8 8' },
  { n: 'Ночь аттракционов', icon: '🎡', tip: 'Включили всё сразу. Доживи до рассвета', chips: ['🌙 Ночь', '⏱ Продержись', '💣 Авиаудар'], f: ['night'], goal: { t: 'hold' }, abil: 'air', k: 2.9,
    s: 'W12 2 F3 2 J8 2 G:shell 4 S4- D 2 R12 I 3 G:quiz 3 W16- C 3 M3 P2 3 G:roul 3 O38 4 H1 F3 3 G:buff 2 B3 X4 4 C C G:light 3 W20^ 3 E J10 3 O46 8' },
  { n: 'ДИРЕКТОР ЦИРКА', icon: '👹', tip: 'Сначала силач, потом он сам. Береги авиаудар', chips: ['👹 Финал', '👥 Два босса подряд', '💣 Авиаудар'], abil: 'air', k: 1.45,
    s: 'W10- F2 3 G:slalom 3 J8 P2 3 K S4- 3 G:shell 4 X4 W10 3 O36 4 G:buff 2 E M3 4 F3 2 G:quiz 3 U R12< 3 G:hp 4', boss: { tr: ['summon', 'charge', 'slam'], name: 'СИЛАЧ', hat: 'band', icon: '💪', k: 0.6, gates: ['buff', 'light'], next: { tr: ['summon', 'blink', 'throw', 'heal', 'shield'], name: 'ДИРЕКТОР ЦИРКА', hat: 'top', icon: '🎩', k: 0.8, gates: ['quiz', 'shell', 'buff'] } } },
];

// Развилка: что ждёт за каждыми воротами
export const PATHS = {
  crowd: { icon: '🧟', name: 'ТОЛПА', sub: 'монеты ×2', s: 'O20 3 W10 X2 4', rich: true },
  rest: { icon: '❤️', name: 'ПРИВАЛ', sub: 'лечение, мало зомби', s: 'W4 3', heal: 0.35 },
  cars: { icon: '🚗', name: 'ШОССЕ', sub: 'машины и бойцы', s: 'C 1 K 2 C 2 C K 2 C 2' },
  armory: { icon: '🔫', name: 'АРСЕНАЛ', sub: 'пушка за щитами', s: 'U S3- 3 D W4 3' },
  elite: { icon: '👑', name: 'ЭЛИТА', sub: 'бой за награду', s: 'E 3 R4 4' },
  storm: { icon: '⚡', name: 'ГРОЗА', sub: 'молнии по всем', s: 'W10- Z 2 Z Z 2 W8 Z 2 Z 2' },
};

// Уровень по номеру. После последнего — те же идеи, но с добавкой, чтобы не повторялось один в один.
const MUT = [
  { icon: '🌙', name: 'Ночь', f: 'night' }, { icon: '⚡', name: 'Гроза', f: 'storm', add: 'Z' }, { icon: '🚗', name: 'Машины', add: 'C' },
  { icon: '🛡', name: 'Щитоносцы', add: 'S2' }, { icon: '🦘', name: 'Прыгуны', add: 'J3' }, { icon: '🤮', name: 'Плевуны', add: 'P1' },
];
const cache = {};
export function levelOf(L) {
  if (cache[L]) return cache[L];
  const i = (L - 1) % LEVELS.length, round = Math.floor((L - 1) / LEVELS.length), b = LEVELS[i];
  const o = { f: [], k: 1, goal: { t: 'boss' }, ...b, base: i + 1 };
  if (round) {
    let m = MUT[(L * 5 + round) % MUT.length], q = 0;
    while (q++ < MUT.length && ((m.f && o.f.length) || (m.add && b.s.includes(m.add[0])))) m = MUT[(L * 5 + round + q) % MUT.length];
    const s = L > 90 ? 0.8 : 0.88; o.k *= 0.75 * s; if (o.boss) o.boss = { ...o.boss, k: (o.boss.k || 1) * s * 0.87 }; // добавка и так усложняет, поэтому сами зомби чуть мягче
    if (m.f) o.f = [...o.f, m.f];
    if (m.add) { let w = 0; o.s = b.s.split(' ').map((t) => (/^[\d.]+$/.test(t) && ++w % 4 === 2 ? m.add + ' ' + t : t)).join(' '); }
    o.n = '☠ ' + b.n; o.chips = [...b.chips, m.icon + ' ' + m.name];
  }
  return (cache[L] = o);
}

// Сценарий → список событий по времени
export function compile(s, t0 = 0) {
  const ev = []; let t = t0;
  for (const w of s.trim().split(/\s+/)) {
    if (/^[\d.]+$/.test(w)) { t += +w; continue; }
    const m = /^([A-Z])(\d*)([-|<^]?)(?::(.+))?$/.exec(w);
    if (!m) throw new Error('Непонятная команда уровня: ' + w);
    ev.push({ t, c: m[1], n: m[2] ? +m[2] : 1, form: m[3], arg: m[4] || '' });
  }
  return { ev, t };
}
