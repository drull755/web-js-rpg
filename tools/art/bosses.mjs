// Боссы глав 2–10: кадры 32×32 (Набат — 48×48), нарисованы примитивами с освещением сверху-слева.
// Контур добавляет outline() в actors.mjs. Ноги стоят на ряду size-2.
import { box, ellipse, disc, line, px } from './raster.mjs';
import { RAMPS } from './palette.mjs';

const R = RAMPS;
const VIOLET_GREY = ['#b8b8d0', '#7a7a9a', '#46465e'];
const STONE = ['#d8d0c0', '#b0a898', '#6e665a'];
const MAROON = ['#c05070', '#842a4a', '#4e1430'];
const WORM = ['#e8c890', '#b89060', '#7a5a38'];
const NABAT_RED = ['#d05040', '#801010', '#4a0808'];
const GLOW = ['#ffd0b0', '#ff3020', '#9d1707'];
const BONE = '#f2ead2';

function jammer(img) {
  // гусеницы
  box(img, 3, 25, 26, 5, R.rubber);
  for (const x of [6, 11, 16, 21, 26]) disc(img, x, 27.5, 1.6, 1.6, R.gun[0]);
  // корпус с решётками
  box(img, 6, 13, 20, 12, VIOLET_GREY);
  for (let y = 15; y <= 22; y += 2) {
    line(img, 8, y, 11, y, VIOLET_GREY[2]);
    line(img, 21, y, 24, y, VIOLET_GREY[2]);
  }
  ellipse(img, 16, 18.5, 4.2, 4.2, R.violet);
  px(img, 15, 17, '#ffffff');
  px(img, 14, 17, '#e8d0ff');
  // голова-блок с полосой излучателя
  box(img, 12, 8, 8, 6, VIOLET_GREY);
  line(img, 13, 10, 18, 10, '#c080ff');
  px(img, 14, 10, '#ffffff');
  // антенны-тарелки
  line(img, 7, 13, 5, 6, R.gun[1]);
  line(img, 24, 13, 26, 6, R.gun[1]);
  ellipse(img, 4.5, 5, 3.5, 2.2, R.steel);
  ellipse(img, 27.5, 5, 3.5, 2.2, R.steel);
  px(img, 4, 5, '#c080ff');
  px(img, 27, 5, '#c080ff');
  // мачта с огнём
  line(img, 16, 8, 16, 2, R.steel[1]);
  px(img, 16, 1, '#ec3019');
  // искры помех
  for (const [x, y] of [[1, 2], [8, 1], [24, 1], [30, 2], [10, 4], [22, 4]]) px(img, x, y, '#c080ff');
}

function crane(img) {
  const O = R.orange;
  // ноги-поршни
  box(img, 9, 21, 4, 8, O);
  box(img, 19, 21, 4, 8, O);
  line(img, 10, 22, 10, 27, R.steel[1]);
  line(img, 20, 22, 20, 27, R.steel[1]);
  disc(img, 11, 24, 1.5, 1.5, R.gun[1]);
  disc(img, 21, 24, 1.5, 1.5, R.gun[1]);
  box(img, 7, 28, 7, 2, R.dark);
  box(img, 18, 28, 7, 2, R.dark);
  box(img, 10, 19, 12, 3, R.gun);
  // кабина-клетка с пилотом
  box(img, 8, 8, 16, 12, O);
  box(img, 11, 10, 10, 8, R.dark);
  ellipse(img, 16, 14.5, 2.6, 3, R.flesh);
  line(img, 14, 12, 18, 12, R.yellow[1]);
  px(img, 15, 14, '#000000');
  px(img, 17, 14, '#000000');
  line(img, 13, 17, 19, 17, R.khaki[1]);
  for (const x of [12, 16, 20]) line(img, x, 10, x, 17, R.gun[0]);
  // выхлоп
  box(img, 10, 4, 2, 4, R.gun);
  box(img, 20, 4, 2, 4, R.gun);
  px(img, 10, 2, '#9aa0a8');
  px(img, 11, 1, '#9aa0a8');
  // плечи
  ellipse(img, 7, 10, 3, 3, O);
  ellipse(img, 25, 10, 3, 3, O);
  // левая рука: трос и крюк
  line(img, 6, 12, 4, 18, R.gun[1], 2);
  line(img, 4, 19, 4, 23, R.steel[2]);
  line(img, 3, 24, 3, 27, R.steel[0], 2);
  line(img, 4, 28, 7, 28, R.steel[1], 1);
  line(img, 7, 26, 7, 27, R.steel[1]);
  // правая рука: огнемёт
  box(img, 25, 12, 4, 7, R.gun);
  box(img, 24, 19, 5, 3, R.dark);
  px(img, 26, 22, '#ffb020');
  px(img, 25, 23, '#ff8a30');
  px(img, 27, 23, '#fff288');
  px(img, 26, 24, '#ec3019');
}

function brood(img) {
  disc(img, 16, 28.5, 14, 2.5, MAROON[2]);
  // щупальца
  for (const [x0, x1] of [[7, 4], [11, 9], [21, 23], [25, 28]]) line(img, x0, 22, x1, 28, MAROON[1], 2);
  ellipse(img, 16, 18, 12, 10, MAROON);
  // мешки с личинками
  for (const [x, y, r] of [[8, 12, 4], [23, 10, 3.5], [25.5, 20, 3], [8, 23, 3]]) {
    ellipse(img, x, y, r, r, R.pink);
    px(img, Math.round(x), Math.round(y), '#b8ff7a');
  }
  // гроздь глаз
  for (const [x, y] of [[13, 14], [17, 13], [20, 16], [15, 17]]) {
    px(img, x, y, '#ffe060');
    px(img, x + 1, y, '#ffe060');
    px(img, x + 1, y, '#000000');
  }
  // хобот
  ellipse(img, 16, 23, 3.5, 2.2, R.dark);
  for (const x of [14, 16, 18]) px(img, x, 22, BONE);
  line(img, 16, 25, 16, 28, MAROON[0], 2);
  px(img, 16, 29, '#b8ff7a');
}

function maw(img) {
  ellipse(img, 16, 27.5, 15, 3.5, R.sand);
  for (let i = 4; i >= 0; i--) ellipse(img, 16, 24 - i * 3.6, 7.2 - i * 0.25, 3, WORM);
  // кольцевые складки
  for (let i = 0; i < 4; i++) line(img, 11, 22 - i * 3.6, 21, 22 - i * 3.6, WORM[2]);
  // пасть
  ellipse(img, 16, 7, 9, 5.5, WORM);
  disc(img, 16, 7, 6, 3.6, '#4e0f00');
  disc(img, 16, 7.3, 3.2, 1.9, '#1a0500');
  for (let a = 0; a < 16; a++) {
    const t = (a / 16) * Math.PI * 2;
    px(img, Math.round(16 + Math.cos(t) * 5.2 - 0.5), Math.round(7 + Math.sin(t) * 3 - 0.5), BONE);
  }
}

function binder(img) {
  box(img, 9, 22, 6, 8, STONE);
  box(img, 18, 22, 6, 8, STONE);
  box(img, 7, 9, 19, 14, STONE);
  // трещины с красным светом «Набата»
  line(img, 10, 12, 13, 16, STONE[2]);
  line(img, 13, 16, 12, 20, STONE[2]);
  line(img, 21, 11, 19, 15, STONE[2]);
  px(img, 13, 15, '#ff3020');
  px(img, 20, 13, '#ff3020');
  // строки «Литеры» на груди
  for (const y of [13, 15, 17]) line(img, 15, y, 18, y, '#8a6418');
  box(img, 12, 2, 9, 8, STONE);
  line(img, 14, 5, 15, 5, '#ff3020');
  line(img, 18, 5, 19, 5, '#ff3020');
  line(img, 14, 8, 19, 8, STONE[2]);
  // руки
  box(img, 3, 10, 4, 12, STONE);
  box(img, 26, 10, 4, 10, STONE);
  // молот
  line(img, 27, 19, 27, 24, R.wood[1], 2);
  box(img, 22, 24, 9, 5, R.gun);
  line(img, 23, 25, 29, 25, R.gun[0]);
}

function binder2(img) {
  // осколки оболочки
  box(img, 2, 27, 5, 3, STONE);
  box(img, 25, 28, 5, 2, STONE);
  box(img, 6, 29, 3, 1, STONE);
  // ноги-каркас
  box(img, 10, 20, 3, 10, R.dark);
  box(img, 19, 20, 3, 10, R.dark);
  disc(img, 11, 24, 1.6, 1.6, GLOW[1]);
  disc(img, 20, 24, 1.6, 1.6, GLOW[1]);
  box(img, 8, 28, 6, 2, R.gun);
  box(img, 18, 28, 6, 2, R.gun);
  // торс с ядром
  box(img, 9, 9, 14, 12, NABAT_RED);
  box(img, 11, 11, 10, 8, R.dark);
  ellipse(img, 16, 15, 3.2, 3.2, GLOW);
  px(img, 15, 14, '#ffffff');
  // голова
  box(img, 13, 4, 6, 5, R.dark);
  line(img, 14, 6, 17, 6, '#ff3020');
  // руки-стволы
  box(img, 4, 10, 5, 4, NABAT_RED);
  box(img, 23, 10, 5, 4, NABAT_RED);
  box(img, 4, 14, 3, 8, R.gun);
  box(img, 25, 14, 3, 8, R.gun);
  px(img, 5, 22, '#ffb020');
  px(img, 26, 22, '#ffb020');
}

function hammer(img) {
  box(img, 8, 21, 6, 8, NABAT_RED);
  box(img, 18, 21, 6, 8, NABAT_RED);
  box(img, 6, 28, 9, 2, R.dark);
  box(img, 17, 28, 9, 2, R.dark);
  disc(img, 11, 23, 1.5, 1.5, R.gun[1]);
  disc(img, 21, 23, 1.5, 1.5, R.gun[1]);
  box(img, 7, 10, 18, 12, NABAT_RED);
  box(img, 10, 12, 12, 3, R.dark);
  line(img, 11, 13, 20, 13, '#ffe060');
  line(img, 10, 17, 21, 17, NABAT_RED[2]);
  // ракетные блоки
  for (const x0 of [2, 21]) {
    box(img, x0, 4, 9, 7, R.dark);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) px(img, x0 + 2 + i * 2, 6 + j * 2, '#ff8a30');
  }
  // левая рука-кулак, правая — пулемёт
  box(img, 3, 12, 4, 8, NABAT_RED);
  box(img, 2, 20, 6, 4, R.gun);
  box(img, 25, 12, 5, 6, R.gun);
  box(img, 26, 18, 3, 9, R.dark);
  line(img, 27, 19, 27, 25, R.gun[0]);
  px(img, 27, 27, '#ffb020');
}

function primeSeeker(img) {
  const S = ['#f0f4f8', '#b8c0c8', '#707880'];
  box(img, 12, 20, 3, 9, S);
  box(img, 17, 20, 3, 9, S);
  px(img, 13, 24, R.dark[1]);
  px(img, 18, 24, R.dark[1]);
  box(img, 11, 28, 5, 2, R.dark);
  box(img, 16, 28, 5, 2, R.dark);
  box(img, 11, 18, 10, 3, R.dark);
  box(img, 10, 9, 12, 10, S);
  line(img, 16, 10, 16, 17, S[2]);
  px(img, 16, 12, '#ff3020');
  px(img, 16, 13, '#ff3020');
  ellipse(img, 9, 10, 2.5, 2.5, S);
  ellipse(img, 23, 10, 2.5, 2.5, S);
  ellipse(img, 16, 5, 3.5, 4, S);
  line(img, 13, 5, 19, 5, '#ff3020');
  px(img, 14, 5, '#ffffff');
  // руки и клинок
  line(img, 8, 12, 6, 19, S[1], 2);
  line(img, 24, 12, 25, 18, S[1], 2);
  line(img, 26, 18, 30, 3, '#ffffff');
  line(img, 27, 18, 30, 7, S[0]);
  line(img, 24, 19, 28, 19, R.dark[0]);
}

function avalanche(img) {
  const W = R.white;
  // ноги
  for (const [x0, y0, x1, y1, x2, y2] of [
    [10, 16, 5, 22, 4, 29],
    [14, 17, 12, 23, 12, 29],
    [19, 17, 21, 23, 21, 29],
    [23, 16, 27, 22, 28, 29],
  ]) {
    line(img, x0, y0, x1, y1, R.gun[1], 2);
    line(img, x1, y1, x2, y2, W[2], 2);
    disc(img, x1 + 0.5, y1 + 0.5, 1.5, 1.5, R.gun[2]);
    line(img, x2 - 1, 29, x2 + 2, 29, R.dark[1]);
  }
  ellipse(img, 16, 13, 11, 6, W);
  line(img, 7, 15, 25, 15, W[2]);
  for (const [x, y] of [[11, 10], [19, 11], [15, 9], [22, 13]]) px(img, x, y, R.ice[1]);
  // сенсор
  disc(img, 7, 12.5, 1.6, 1.6, R.dark[1]);
  px(img, 7, 12, '#ff3020');
  // орудие
  box(img, 14, 5, 6, 5, R.gun);
  box(img, 19, 6, 12, 3, R.dark);
  line(img, 20, 6, 29, 6, R.gun[0]);
  px(img, 30, 7, '#ff8a30');
}

function nabat(img) {
  box(img, 5, 41, 38, 5, R.dark);
  line(img, 6, 42, 41, 42, R.gun[1]);
  // пилоны
  for (const x0 of [2, 40]) {
    box(img, x0, 16, 6, 25, R.gun);
    line(img, x0 + 2, 18, x0 + 2, 38, R.gun[2]);
    ellipse(img, x0 + 3, 13, 3, 3.2, GLOW);
    px(img, x0 + 2, 12, '#ffffff');
  }
  box(img, 21, 1, 6, 9, R.gun);
  ellipse(img, 24, 3.5, 2.5, 2.5, GLOW);
  // кабели
  line(img, 8, 30, 12, 32, NABAT_RED[1], 2);
  line(img, 39, 30, 35, 32, NABAT_RED[1], 2);
  line(img, 24, 10, 24, 12, NABAT_RED[1], 2);
  // кольцо и ядро
  ellipse(img, 24, 25, 14, 14, R.dark);
  for (const [x, y] of [[24, 11], [10, 25], [37, 25], [24, 38]]) box(img, x - 2, y - 1, 4, 3, R.gun);
  ellipse(img, 24, 25, 10, 10, GLOW, { rim: 0.85 });
  disc(img, 24, 25, 6, 6, '#ff6040');
  disc(img, 24, 25, 4, 4, '#ffd0b0');
  // зрачок-щель
  line(img, 24, 21, 24, 29, '#4a0808', 1);
  line(img, 23, 23, 23, 27, '#4a0808', 1);
  px(img, 20, 21, '#ffffff');
  px(img, 21, 20, '#ffffff');
  // опоры
  box(img, 14, 37, 4, 5, R.gun);
  box(img, 30, 37, 4, 5, R.gun);
}

export const BOSSES = [
  { key: 'enemy-boss-jammer', size: 32, draw: jammer },
  { key: 'enemy-boss-crane', size: 32, draw: crane },
  { key: 'enemy-boss-brood', size: 32, draw: brood },
  { key: 'enemy-boss-maw', size: 32, draw: maw },
  { key: 'enemy-boss-binder', size: 32, draw: binder },
  { key: 'enemy-boss-binder-core', size: 32, draw: binder2 },
  { key: 'enemy-boss-hammer', size: 32, draw: hammer },
  { key: 'enemy-boss-prime-seeker', size: 32, draw: primeSeeker },
  { key: 'enemy-boss-avalanche', size: 32, draw: avalanche },
  { key: 'enemy-boss-nabat', size: 48, draw: nabat },
];
