/**
 * Квестовые объекты и вывески на локальной карте (M6).
 *
 * MapPois — объекты для проверки навыка (POI type 'object', src/world/pois.ts): пульсирующий ромб
 * в клетке POI, виден в поле зрения. Долгий тап → подойти → проверка навыка (порог, как в диалогах)
 * → `quests.notify({ type: 'skillCheck', skill, target: <id POI>, ok })`. Успех гасит маркер
 * (флаг `poiDone:<локация>:<id>`).
 *
 * Объект, чей id совпадает с узлом ink (сюжет: act1_tower_antenna и т.п.), вместо проверки навыка
 * открывает диалог `scene.launch('Dialogue', { knot: <id POI> })`; погасить его может сюжет флагом
 * `poiDone:<локация>:<id>` (set_flag) — маркер сразу гаснет.
 *
 * MapSigns — подписи ручной карты (вывески над домами хаба), видны в исследованных клетках.
 */
import Phaser from 'phaser';
import { getLocale, t } from '../../core/i18n';
import { gameEvents, getFlag, hasGame, setFlag } from '../../model/game';
import type { LocationDef, QuestPoi } from '../../model/gameState';
import { getPlayer } from '../../model/session';
import { skillValue } from '../../model/character';
import { notifyQuests } from '../../npcs/questLink';
import { checkLabel } from '../../story/tags';
import { hasKnot } from '../../story';
import { DIALOGUE_SCENE } from './Npcs';
import { log } from '../../ui/events';
import type { MapSign } from '../../maps/handmade';
import { pendingObjects, pickPoiCheck, poiDoneFlag, poiSkills } from '../../world/pois';
import { TILE_SIZE, type MapData, type Point } from '../../worldgen/types';
import type { FogOfWar } from './FogOfWar';

const MARK_COLOR = 0x7fd8ff;

interface MapObject {
  poi: QuestPoi & Point;
  gfx: Phaser.GameObjects.Graphics;
}

export class MapPois {
  private readonly objects: MapObject[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly def: LocationDef | undefined,
    map: MapData,
    private readonly depth: number,
  ) {
    if (!def) return;
    this.sync(map);
    const off = gameEvents.on('flagChanged', ({ name, value }) => {
      const o = value ? this.objects.find((x) => poiDoneFlag(def.id, x.poi.id) === name) : undefined;
      if (o) this.remove(o.poi.id);
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  }

  /** Добавить маркеры объектов, которые появились после входа (квест взят на карте). */
  sync(map: MapData): void {
    if (!this.def) return;
    for (const poi of pendingObjects(this.def, map)) {
      if (this.objects.some((o) => o.poi.id === poi.id)) continue;
      const gfx = this.scene.add.graphics().setDepth(this.depth).setVisible(false);
      const cx = (poi.x + 0.5) * TILE_SIZE;
      const cy = (poi.y + 0.5) * TILE_SIZE;
      gfx.lineStyle(1, MARK_COLOR, 1).fillStyle(MARK_COLOR, 0.25);
      gfx.beginPath();
      gfx.moveTo(cx, cy - 6).lineTo(cx + 6, cy).lineTo(cx, cy + 6).lineTo(cx - 6, cy).closePath();
      gfx.fillPath().strokePath();
      gfx.fillStyle(MARK_COLOR, 1).fillRect(cx - 1, cy - 1, 2, 2);
      this.scene.tweens.add({ targets: gfx, alpha: 0.4, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.objects.push({ poi, gfx });
    }
  }

  private remove(poiId: string): void {
    const i = this.objects.findIndex((o) => o.poi.id === poiId);
    if (i < 0) return;
    this.objects[i]!.gfx.destroy();
    this.objects.splice(i, 1);
  }

  /** Непройденный объект в клетке. */
  at(p: Point): (QuestPoi & Point) | undefined {
    return this.objects.find((o) => o.poi.x === p.x && o.poi.y === p.y)?.poi;
  }

  updateVisibility(fog: FogOfWar): void {
    for (const o of this.objects) o.gfx.setVisible(fog.isVisible(o.poi.x, o.poi.y));
  }

  /** Описание объекта для лога (осмотр). */
  describe(poi: QuestPoi): string {
    if (hasKnot(poi.id)) return t('poi.object.name');
    const checks = poiSkills(poi.id);
    return checks.length ? t('poi.object.hint', { check: checks.map((c) => checkLabel(c.skill, c.min)).join(' / ') }) : t('poi.object.unknown');
  }

  /** Проверка навыка у объекта: событие квестам, при успехе объект гаснет. */
  check(poi: QuestPoi): void {
    // Сюжетный объект: узел ink с тем же именем — разговор вместо проверки навыка.
    if (hasKnot(poi.id) && this.scene.scene.manager.getScene(DIALOGUE_SCENE)) {
      this.scene.scene.launch(DIALOGUE_SCENE, { knot: poi.id });
      return;
    }
    if (!this.def || !hasGame()) {
      log(t('poi.object.unknown'));
      return;
    }
    const c = getPlayer().character;
    const s = pickPoiCheck(poi.id, (skill) => skillValue(c, skill));
    if (!s) {
      log(t('poi.object.unknown'));
      return;
    }
    const flag = poiDoneFlag(this.def.id, poi.id);
    if (getFlag(flag)) return;
    const { value, ok } = s;
    const check = checkLabel(s.skill, s.min);
    log(ok ? t('poi.check.ok', { check }) : t('poi.check.fail', { check, value }));
    if (ok) {
      setFlag(flag, true);
      this.remove(poi.id);
    }
    notifyQuests({ type: 'skillCheck', skill: s.skill, target: poi.id, ok });
  }
}

export class MapSigns {
  private readonly labels: { sign: MapSign; text: Phaser.GameObjects.Text }[] = [];

  constructor(scene: Phaser.Scene, signs: readonly MapSign[], depth: number) {
    for (const sign of signs) {
      const text = scene.add
        .text((sign.x + 0.5) * TILE_SIZE, (sign.y + 0.5) * TILE_SIZE, getLocale() === 'en' ? (sign.en ?? sign.text) : sign.text, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '7px',
          fontStyle: 'bold',
          color: '#f0d890',
          stroke: '#1a120a',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setResolution(8)
        .setDepth(depth)
        .setVisible(false);
      this.labels.push({ sign, text });
    }
  }

  /** Вывеска видна, если клетка исследована (под туманом — нет). */
  updateVisibility(explored: Uint8Array, width: number): void {
    for (const l of this.labels) l.text.setVisible(!!explored[l.sign.y * width + l.sign.x]);
  }
}
