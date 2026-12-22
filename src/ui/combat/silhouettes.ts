/**
 * Силуэты для прицельного выстрела: фигуры из простых линий под каждый вид противника.
 * Вид определяется по спрайту врага (что игрок видит на карте), исключения — по id. Без Phaser.
 */
import type { BodyPart } from '../../rules/combat/types';

export type Creature =
  | 'human' | 'brute' | 'beast' | 'rat' | 'bug' | 'spider' | 'scorpion' | 'lizard' | 'worm' | 'blob' | 'swarm'
  | 'robot' | 'mech' | 'drone' | 'turret';

export interface Point2 {
  x: number;
  y: number;
}

export interface Silhouette {
  w: number;
  h: number;
  lines: Point2[][];
  circles: { x: number; y: number; r: number }[];
  ellipses: { x: number; y: number; rx: number; ry: number }[];
  /** Куда тянется выноска от кнопки части тела. */
  anchors: Record<BodyPart, Point2>;
  /** Какие части в левой и правой колонке кнопок (сверху вниз). */
  columns: { left: BodyPart[]; right: BodyPart[] };
}

const pts = (...xy: number[]): Point2[] => {
  const out: Point2[] = [];
  for (let i = 0; i + 1 < xy.length; i += 2) out.push({ x: xy[i] ?? 0, y: xy[i + 1] ?? 0 });
  return out;
};

/** Линии и их отражение относительно середины фигуры шириной `w`. */
const both = (w: number, ...lines: Point2[][]): Point2[][] => [...lines, ...lines.map((l) => l.map((p) => ({ x: w - p.x, y: p.y })))];

const dots = (...xyr: number[]): Silhouette['circles'] => {
  const out: Silhouette['circles'] = [];
  for (let i = 0; i + 2 < xyr.length; i += 3) out.push({ x: xyr[i] ?? 0, y: xyr[i + 1] ?? 0, r: xyr[i + 2] ?? 1 });
  return out;
};

/** Точки выносок в порядке: голова, глаза, торс, левая и правая рука, левая и правая нога. */
const at = (...xy: number[]): Record<BodyPart, Point2> => {
  const [head, eyes, torso, leftArm, rightArm, leftLeg, rightLeg] = pts(...xy) as [Point2, Point2, Point2, Point2, Point2, Point2, Point2];
  return { head, eyes, torso, leftArm, rightArm, leftLeg, rightLeg };
};

/** Человек анфас. Левая рука и нога — со стороны левой колонки кнопок. */
const HUMAN: Silhouette = {
  w: 100,
  h: 200,
  lines: [
    pts(50, 36, 50, 43), // шея
    pts(28, 45, 72, 45, 66, 110, 34, 110, 28, 45), // торс
    pts(46, 62, 54, 62), // ремни разгрузки
    pts(36, 86, 64, 86),
    pts(28, 47, 17, 88, 12, 124), // левая рука
    pts(72, 47, 83, 88, 88, 124), // правая рука
    pts(40, 111, 36, 156, 33, 197, 26, 197), // левая нога
    pts(60, 111, 64, 156, 67, 197, 74, 197), // правая нога
    pts(43, 19, 48, 19), // глаза
    pts(52, 19, 57, 19),
  ],
  circles: [{ x: 50, y: 21, r: 14 }],
  ellipses: [],
  anchors: {
    head: { x: 38, y: 13 },
    eyes: { x: 56, y: 19 },
    torso: { x: 60, y: 76 },
    leftArm: { x: 16, y: 92 },
    rightArm: { x: 85, y: 100 },
    leftLeg: { x: 36, y: 160 },
    rightLeg: { x: 65, y: 168 },
  },
  columns: { left: ['head', 'leftArm', 'leftLeg'], right: ['eyes', 'torso', 'rightArm', 'rightLeg'] },
};

/** Зверь (пёс, крыса-переросток) в профиль мордой вправо. «Руки» — передние лапы, «ноги» — задние. */
const BEAST: Silhouette = {
  w: 170,
  h: 100,
  lines: [
    pts(116, 44, 130, 34), // шея
    pts(32, 42, 18, 30, 10, 32), // хвост
    pts(104, 64, 101, 81, 103, 97, 109, 97), // передняя лапа (дальняя)
    pts(116, 62, 119, 80, 117, 97, 123, 97), // передняя лапа (ближняя)
    pts(42, 64, 36, 80, 40, 97, 46, 97), // задняя лапа (дальняя)
    pts(56, 66, 60, 82, 56, 97, 62, 97), // задняя лапа (ближняя)
    pts(147, 33, 162, 38, 147, 44), // морда
    pts(133, 21, 136, 12, 141, 22), // ухо
    pts(146, 31, 149, 31), // глаз
  ],
  circles: [{ x: 140, y: 32, r: 11 }],
  ellipses: [{ x: 76, y: 50, rx: 44, ry: 19 }],
  anchors: {
    head: { x: 138, y: 22 },
    eyes: { x: 148, y: 31 },
    torso: { x: 78, y: 48 },
    leftArm: { x: 102, y: 84 },
    rightArm: { x: 118, y: 86 },
    leftLeg: { x: 37, y: 84 },
    rightLeg: { x: 59, y: 88 },
  },
  columns: { left: ['torso', 'leftLeg', 'rightLeg'], right: ['head', 'eyes', 'leftArm', 'rightArm'] },
};

/** Громила и мутант анфас: сутулый, с маленькой головой и ручищами до колен. */
const BRUTE: Silhouette = {
  w: 140,
  h: 200,
  lines: [
    pts(30, 44, 52, 34, 88, 34, 110, 44, 104, 84, 96, 118, 44, 118, 36, 84, 30, 44), // торс
    pts(48, 64, 70, 71, 92, 64), // грудь
    pts(62, 31, 78, 31), // челюсть
    ...both(
      140,
      pts(62, 20, 67, 23), // глаз
      pts(30, 44, 12, 70, 5, 112, 9, 141, 26, 143, 28, 116, 36, 84), // рука
      pts(46, 118, 36, 160, 34, 197, 58, 197, 60, 160, 69, 122), // нога
    ),
  ],
  circles: dots(70, 23, 13),
  ellipses: [],
  anchors: at(60, 15, 75, 22, 84, 92, 14, 104, 126, 108, 44, 168, 96, 172),
  columns: { left: ['head', 'leftArm', 'leftLeg'], right: ['eyes', 'torso', 'rightArm', 'rightLeg'] },
};

/** Крыса в профиль мордой вправо: горбатая, острая морда, длинный голый хвост. */
const RAT: Silhouette = {
  w: 180,
  h: 100,
  lines: [
    pts(114, 42, 134, 36, 166, 56, 142, 66, 116, 68), // голова
    pts(158, 57, 174, 50), // усы
    pts(158, 60, 176, 64),
    pts(40, 62, 20, 74, 8, 66, 4, 46, 14, 34), // хвост
    pts(106, 74, 104, 95, 112, 95),
    pts(118, 70, 121, 95, 129, 95),
    pts(52, 78, 40, 88, 50, 96, 60, 96),
    pts(70, 82, 74, 96, 84, 96),
  ],
  circles: dots(130, 30, 8, 144, 48, 2.5, 167, 56, 2),
  ellipses: [{ x: 80, y: 56, rx: 42, ry: 26 }],
  anchors: at(128, 48, 144, 48, 80, 50, 105, 86, 120, 84, 44, 87, 73, 91),
  columns: { left: ['torso', 'leftLeg', 'rightLeg'], right: ['head', 'eyes', 'leftArm', 'rightArm'] },
};

/** Жук и краб сверху, головой вверх: панцирь, жвалы, шесть лап. */
const BUG: Silhouette = {
  w: 180,
  h: 172,
  lines: [
    pts(90, 74, 90, 152), // шов панциря
    pts(54, 67, 90, 74, 126, 67),
    ...both(180, pts(81, 21, 71, 11, 83, 3), pts(54, 68, 26, 50, 10, 28), pts(46, 98, 18, 98, 4, 114), pts(56, 132, 28, 146, 16, 168)),
  ],
  circles: dots(90, 34, 15, 83, 31, 3, 97, 31, 3),
  ellipses: [{ x: 90, y: 98, rx: 44, ry: 54 }],
  anchors: at(78, 40, 97, 31, 108, 104, 20, 42, 160, 42, 24, 152, 156, 152),
  columns: { left: ['head', 'leftArm', 'leftLeg'], right: ['eyes', 'rightArm', 'torso', 'rightLeg'] },
};

/** Паук спереди: брюшко, голова с четырьмя глазами, восемь коленчатых лап. */
const SPIDER: Silhouette = {
  w: 220,
  h: 150,
  lines: both(
    220,
    pts(102, 104, 98, 117, 104, 112), // хелицера
    pts(90, 78, 60, 28, 34, 60, 26, 104),
    pts(88, 85, 48, 50, 16, 86, 6, 134),
    pts(88, 93, 58, 78, 36, 112, 30, 144),
    pts(94, 101, 72, 104, 58, 128, 56, 147),
  ),
  circles: dots(101, 85, 3.5, 119, 85, 3.5, 107, 93, 2, 113, 93, 2),
  ellipses: [
    { x: 110, y: 44, rx: 38, ry: 30 },
    { x: 110, y: 90, rx: 24, ry: 17 },
  ],
  anchors: at(128, 97, 101, 85, 126, 40, 34, 60, 186, 60, 36, 112, 184, 112),
  columns: { left: ['leftArm', 'eyes', 'leftLeg'], right: ['torso', 'rightArm', 'head', 'rightLeg'] },
};

/** Скорпион в профиль клешнями вправо, жало над спиной. */
const SCORPION: Silhouette = {
  w: 212,
  h: 150,
  lines: [
    pts(66, 98, 40, 88, 25, 62, 32, 34, 56, 19, 80, 25), // хвост
    pts(72, 108, 34, 96, 13, 64, 22, 26, 52, 7, 84, 14),
    pts(80, 25, 96, 44, 84, 14), // жало
    pts(162, 98, 176, 80, 188, 72), // клешни
    pts(188, 72, 194, 58, 210, 58, 198, 68, 210, 74, 200, 82, 188, 72),
    pts(162, 110, 180, 114, 190, 122),
    pts(190, 122, 198, 110, 211, 112, 200, 122, 211, 130, 198, 134, 190, 122),
    pts(78, 116, 68, 130, 60, 147),
    pts(96, 119, 88, 134, 84, 148),
    pts(114, 119, 118, 134, 114, 148),
    pts(130, 116, 141, 130, 144, 147),
  ],
  circles: dots(154, 99, 3),
  ellipses: [
    { x: 104, y: 104, rx: 40, ry: 16 },
    { x: 152, y: 104, rx: 13, ry: 12 },
  ],
  anchors: at(147, 110, 154, 99, 98, 102, 186, 74, 190, 122, 68, 130, 118, 134),
  columns: { left: ['torso', 'leftLeg', 'rightLeg'], right: ['leftArm', 'eyes', 'head', 'rightArm'] },
};

/** Ящер в профиль мордой вправо: приземистый, гребень, зубастая пасть. */
const LIZARD: Silhouette = {
  w: 220,
  h: 110,
  lines: [
    pts(40, 58, 70, 42, 120, 38, 156, 45, 186, 46, 212, 58, 214, 64, 180, 72, 150, 74, 110, 80, 64, 78, 30, 72, 4, 88, 18, 64, 40, 58),
    pts(214, 61, 206, 66, 200, 60, 194, 67, 188, 60, 182, 66, 174, 60), // зубы
    pts(66, 44, 76, 28, 86, 41, 96, 26, 105, 39, 116, 27, 124, 39), // гребень
    pts(60, 77, 50, 90, 58, 105, 69, 105),
    pts(80, 79, 85, 92, 80, 105, 92, 105),
    pts(130, 77, 124, 90, 130, 105, 142, 105),
    pts(148, 74, 157, 88, 152, 105, 164, 105),
  ],
  circles: dots(176, 52, 3),
  ellipses: [],
  anchors: at(198, 54, 176, 52, 104, 58, 126, 91, 155, 90, 54, 92, 83, 92),
  columns: { left: ['torso', 'leftLeg', 'rightLeg'], right: ['head', 'eyes', 'rightArm', 'leftArm'] },
};

/** Червь, слизень, угорь: поднялся из кольца хвоста, пасть с зубами. */
const WORM: Silhouette = {
  w: 150,
  h: 180,
  lines: [
    pts(56, 38, 50, 68, 60, 100, 54, 126, 28, 138, 12, 154, 4, 174, 28, 172, 74, 170, 112, 162, 126, 136, 114, 106, 100, 78, 106, 38),
    pts(50, 66, 76, 72, 101, 66), // кольца
    pts(55, 86, 80, 92, 104, 86),
    pts(60, 106, 88, 113, 115, 106),
    pts(54, 127, 90, 136, 124, 127),
    pts(74, 38, 78, 45, 82, 38, 86, 45, 90, 38), // зубы
  ],
  circles: dots(68, 20, 3.5, 95, 20, 3.5),
  ellipses: [
    { x: 81, y: 30, rx: 28, ry: 23 },
    { x: 82, y: 39, rx: 13, ry: 8 },
  ],
  anchors: at(56, 28, 95, 20, 90, 100, 51, 72, 103, 62, 18, 156, 116, 154),
  columns: { left: ['head', 'leftArm', 'leftLeg'], right: ['eyes', 'rightArm', 'torso', 'rightLeg'] },
};

/** Бесформенная туша: бугры, несколько глаз, пасть, щупальца. */
const BLOB: Silhouette = {
  w: 180,
  h: 160,
  lines: [
    pts(10, 152, 20, 114, 15, 86, 34, 60, 44, 30, 68, 22, 90, 8, 116, 20, 140, 32, 148, 62, 166, 88, 161, 114, 172, 152, 10, 152),
    pts(58, 100, 72, 90, 90, 94, 108, 90, 122, 100, 106, 114, 90, 109, 74, 114, 58, 100), // пасть
    pts(66, 100, 72, 106, 80, 99, 90, 107, 100, 99, 108, 106, 114, 100),
    pts(16, 88, 3, 74, 7, 52, 2, 42),
    pts(165, 90, 177, 74, 173, 54, 178, 42),
  ],
  circles: dots(70, 58, 7, 70, 58, 2, 106, 48, 9, 106, 48, 3, 126, 72, 5, 38, 94, 7, 144, 104, 8, 56, 134, 6, 112, 134, 5),
  ellipses: [],
  anchors: at(88, 16, 106, 48, 90, 122, 6, 62, 174, 64, 26, 138, 156, 138),
  columns: { left: ['head', 'leftArm', 'leftLeg'], right: ['eyes', 'rightArm', 'torso', 'rightLeg'] },
};

/** Рой: облако мелочи, гуще к середине. */
const SWARM: Silhouette = {
  w: 200,
  h: 160,
  lines: [
    pts(92, 66, 86, 60), pts(108, 66, 114, 60), pts(74, 88, 67, 84), pts(126, 92, 133, 88), pts(100, 104, 100, 112),
    pts(56, 52, 49, 47), pts(148, 56, 155, 51), pts(40, 104, 33, 108), pts(162, 108, 169, 112), pts(98, 30, 98, 22),
  ],
  circles: dots(
    100, 76, 9, 100, 76, 3, 84, 70, 4, 116, 72, 4, 90, 92, 4, 112, 90, 4, 74, 88, 3.5, 126, 92, 3.5, 100, 104, 4, 80, 52, 3.5,
    118, 50, 3.5, 98, 30, 3, 62, 70, 3, 138, 74, 3, 56, 52, 3, 148, 56, 3, 64, 108, 3, 136, 112, 3, 84, 122, 3, 116, 124, 3,
    40, 80, 2.5, 160, 84, 2.5, 40, 104, 2.5, 162, 108, 2.5, 70, 30, 2.5, 130, 30, 2.5, 22, 62, 2, 178, 64, 2, 100, 142, 2.5,
    60, 134, 2, 142, 138, 2, 14, 92, 2, 186, 96, 2, 46, 26, 2, 156, 28, 2, 98, 8, 2,
  ),
  ellipses: [],
  anchors: at(98, 30, 100, 76, 112, 90, 40, 80, 160, 84, 62, 122, 138, 126),
  columns: { left: ['head', 'leftArm', 'leftLeg'], right: ['eyes', 'rightArm', 'torso', 'rightLeg'] },
};

/** Человекоподобный робот анфас: ящик-голова со смотровой щелью, клешни, тяжёлые ступни. */
const ROBOT: Silhouette = {
  w: 120,
  h: 200,
  lines: [
    pts(42, 9, 78, 9, 78, 38, 42, 38, 42, 9), // голова
    pts(48, 19, 72, 19, 72, 27, 48, 27, 48, 19), // щель
    pts(60, 9, 60, 1),
    pts(28, 46, 92, 46, 86, 104, 34, 104, 28, 46), // корпус
    pts(44, 58, 76, 58, 76, 80, 44, 80, 44, 58),
    pts(44, 90, 76, 90),
    pts(42, 104, 78, 104, 72, 114, 48, 114, 42, 104),
    ...both(
      120,
      pts(54, 38, 54, 46),
      pts(14, 64, 25, 64, 22, 93, 10, 93, 14, 64), // плечо
      pts(10, 97, 22, 97, 20, 126, 8, 126, 10, 97), // предплечье
      pts(8, 126, 3, 136, 9, 143), // клешня
      pts(20, 126, 25, 136, 19, 143),
      pts(46, 114, 58, 114, 56, 151, 42, 151, 46, 114), // бедро
      pts(42, 155, 56, 155, 57, 189, 37, 189, 42, 155), // голень
      pts(37, 189, 31, 198, 58, 198, 57, 189), // ступня
    ),
  ],
  circles: dots(19, 54, 9, 101, 54, 9, 49, 153, 3, 71, 153, 3),
  ellipses: [],
  anchors: at(46, 13, 67, 23, 68, 70, 15, 110, 105, 112, 47, 170, 73, 174),
  columns: { left: ['head', 'leftArm', 'leftLeg'], right: ['eyes', 'torso', 'rightArm', 'rightLeg'] },
};

/** Шагоход: кабина на двух толстых ногах, спаренные стволы по бортам. */
const MECH: Silhouette = {
  w: 200,
  h: 180,
  lines: [
    pts(66, 30, 134, 30, 150, 58, 138, 88, 62, 88, 50, 58, 66, 30), // кабина
    pts(80, 44, 120, 44, 113, 56, 87, 56, 80, 44), // щель
    pts(82, 30, 90, 12, 110, 12, 118, 30), // башенка
    pts(100, 12, 100, 2),
    pts(78, 72, 122, 72),
    pts(84, 88, 84, 100, 116, 100, 116, 88),
    ...both(
      200,
      pts(51, 52, 32, 52, 32, 43, 10, 43, 10, 72, 32, 72, 32, 63, 52, 63), // орудие
      pts(10, 50, 0, 50),
      pts(10, 64, 0, 64),
      pts(84, 98, 54, 102, 40, 130, 60, 135, 71, 116, 88, 100), // бедро
      pts(40, 130, 44, 165, 66, 165, 60, 135), // голень
      pts(44, 165, 28, 177, 80, 177, 66, 165),
    ),
  ],
  circles: dots(50, 131, 5, 150, 131, 5),
  ellipses: [],
  anchors: at(92, 20, 108, 50, 112, 80, 20, 57, 180, 57, 52, 150, 148, 152),
  columns: { left: ['head', 'leftArm', 'leftLeg'], right: ['eyes', 'rightArm', 'torso', 'rightLeg'] },
};

/** Летающий дрон: корпус с камерой, винты на консолях, полозья. */
const DRONE: Silhouette = {
  w: 200,
  h: 130,
  lines: [
    pts(100, 46, 100, 18), // антенна
    pts(66, 60, 134, 60),
    ...both(200, pts(68, 58, 36, 38), pts(64, 68, 32, 44), pts(36, 26, 36, 46), pts(80, 91, 68, 120), pts(50, 120, 92, 120)),
  ],
  circles: dots(100, 14, 4, 100, 77, 11, 100, 77, 4, 36, 42, 5, 164, 42, 5),
  ellipses: [
    { x: 100, y: 70, rx: 38, ry: 24 },
    { x: 36, y: 26, rx: 34, ry: 6 },
    { x: 164, y: 26, rx: 34, ry: 6 },
  ],
  anchors: at(100, 15, 103, 77, 74, 72, 22, 26, 178, 26, 68, 120, 132, 120),
  columns: { left: ['leftArm', 'torso', 'leftLeg'], right: ['head', 'rightArm', 'eyes', 'rightLeg'] },
};

/** Турель анфас: башня с прицелом, два ствола, станина на опорах. */
const TURRET: Silhouette = {
  w: 180,
  h: 180,
  lines: [
    pts(56, 86, 60, 54, 76, 42, 104, 42, 120, 54, 124, 86), // башня
    pts(76, 56, 104, 56, 104, 72, 76, 72, 76, 56), // прицел
    pts(48, 86, 132, 86, 132, 96, 48, 96, 48, 86), // погон
    pts(66, 96, 60, 130, 120, 130, 114, 96),
    pts(72, 112, 108, 112),
    ...both(
      180,
      pts(36, 82, 36, 16, 48, 16, 48, 82, 36, 82), // ствол
      pts(32, 16, 52, 16, 52, 5, 32, 5, 32, 16), // дульный тормоз
      pts(48, 62, 59, 62),
      pts(48, 74, 58, 74),
      pts(62, 130, 32, 166, 16, 175, 50, 175, 80, 130), // опора
    ),
  ],
  circles: dots(90, 64, 5),
  ellipses: [],
  anchors: at(70, 48, 92, 64, 100, 121, 42, 34, 138, 38, 44, 160, 136, 162),
  columns: { left: ['leftArm', 'head', 'leftLeg'], right: ['rightArm', 'eyes', 'torso', 'rightLeg'] },
};

const SILHOUETTES: Record<Creature, Silhouette> = {
  human: HUMAN, brute: BRUTE, beast: BEAST, rat: RAT, bug: BUG, spider: SPIDER, scorpion: SCORPION, lizard: LIZARD, worm: WORM,
  blob: BLOB, swarm: SWARM, robot: ROBOT, mech: MECH, drone: DRONE, turret: TURRET,
};

export const CREATURES = Object.keys(SILHOUETTES) as Creature[];

export function silhouette(creature: Creature): Silhouette {
  return SILHOUETTES[creature];
}

// ── Какой силуэт у врага ───────────────────────────────────────────

/** Спрайт врага (без `enemy-`) → вид. */
export const SPRITE_CREATURE: Record<string, Creature> = {
  'raider-knife': 'human', 'raider-gunner': 'human', 'raider-boss': 'human', 'raider-medic': 'human', 'raider-sniper': 'human',
  scavenger: 'human', echo: 'human',
  'raider-brute': 'brute', 'mutant-brute': 'brute', 'ruin-stalker': 'brute',
  'mad-dog': 'beast', 'dog-alpha': 'beast',
  'giant-rat': 'rat',
  'acid-beetle': 'bug',
  'mast-crawler': 'spider', 'sapper-spider': 'spider', 'thermite-spider': 'spider', 'repair-spider': 'spider',
  'glass-scorpion': 'scorpion',
  'mud-lurker': 'lizard',
  'acid-slug': 'worm', 'boss-maw': 'worm',
  'boss-brood': 'blob',
  'midge-cloud': 'swarm', swarm: 'swarm',
  'security-bot': 'robot', seeker: 'robot', praetorian: 'robot', 'boss-crane': 'robot', 'boss-binder': 'robot', 'boss-prime-seeker': 'robot',
  'signal-warden': 'mech', 'boss-hammer': 'mech', 'boss-avalanche': 'mech',
  'repair-drone': 'drone', 'weather-drone': 'drone', 'nabat-scout': 'drone', 'siege-drone': 'drone', 'spotter-drone': 'drone', assembler: 'drone',
  'auto-turret': 'turret', 'bunker-turret': 'turret', 'boss-jammer': 'turret', 'boss-nabat': 'turret',
};

/** Враги, у которых спрайт общий с другим видом. */
const ID_CREATURE: Record<string, Creature> = { bunker_drone: 'drone', ch6_book_mite: 'bug' };

/** Вид цели для прицела; незнакомый спрайт — по признакам врага. */
export function creatureFor(def: { id: string; sprite: string; mechanical?: boolean; ai?: string }): Creature {
  return ID_CREATURE[def.id] ?? SPRITE_CREATURE[def.sprite.replace(/^enemy-/, '')] ?? (def.mechanical ? 'robot' : def.ai === 'beast' ? 'beast' : 'human');
}
