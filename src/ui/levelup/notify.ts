/**
 * Уведомление о новом уровне (spec 5.4): кто бы ни начислил опыт (бой, квест, ink, проверка навыка),
 * в HUD-лог пишется «>> НОВЫЙ УРОВЕНЬ…», а КПК показывает кнопку экрана прокачки, пока есть
 * нераспределённые очки или невыбранный перк. Подписка — один раз из main.ts.
 */
import type Phaser from 'phaser';
import { t } from '../../core/i18n';
import { levelEvents } from '../../model/character';
import { hasGame } from '../../model/game';
import { attrPointsAvailable, perkPointsAvailable } from '../../model/leveling';
import { log } from '../events';

export const LEVEL_UP_SCENE = 'LevelUp';

let installed = false;

/** Подписать HUD-лог на новые уровни игрока (враги опыт не получают, поэтому фильтра по персонажу нет). */
export function installLevelUpNotifier(): void {
  if (installed) return;
  installed = true;
  levelEvents.on('levelUp', ({ character, level }) => {
    if (!hasGame()) return;
    const points = character.unspentSkillPoints;
    log(perkPointsAvailable(character) > 0 ? t('levelup.log.newPerk', { level, points }) : t('levelup.log.new', { level, points }));
    const attrs = attrPointsAvailable(character);
    if (attrs > 0) log(t('levelup.log.newAttr', { n: attrs }));
  });
}

/** Открыть экран прокачки поверх текущих сцен (из КПК, HUD, консоли). */
export function openLevelUp(scene: Phaser.Scene): void {
  if (scene.scene.isActive(LEVEL_UP_SCENE)) return;
  scene.scene.launch(LEVEL_UP_SCENE);
  scene.scene.bringToTop(LEVEL_UP_SCENE);
}
