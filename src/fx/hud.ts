/**
 * Короткая вспышка HUD-панели: новый уровень (золотая, двойная) и новый предмет в инвентаре
 * (люминофорная). Ставится одной строкой в UIScene.create; рисует рамку поверх панели HUD.
 */
import Phaser from 'phaser';
import { levelEvents } from '../model/character';
import { hasGame } from '../model/game';
import { getPlayer, playerEvents } from '../model/session';
import { ItemGainDetector } from './itemGain';
import { cssSize } from '../platform/display';
import { gameSettings } from '../ui/settings';
import { hudHeight, theme } from '../ui/theme';

export type HudFlashKind = 'level' | 'item';

export function installHudFlash(scene: Phaser.Scene): void {
  const g = scene.add.graphics().setDepth(1000).setVisible(false);
  const detector = new ItemGainDetector();
  let busy: HudFlashKind | undefined;

  const flash = (kind: HudFlashKind) => {
    if (!gameSettings.fx || !scene.sys.isActive()) return;
    if (busy === 'level' && kind === 'item') return; // уровень важнее
    busy = kind;
    const { width: W, height: H } = cssSize(scene);
    const h = hudHeight(H);
    const color = kind === 'level' ? 0xffd060 : theme.phosphor.bright.num;
    scene.tweens.killTweensOf(g);
    g.clear().setVisible(true).setAlpha(1);
    g.lineStyle(2, color, 1).strokeRect(2, H - h + 1, W - 4, h - 3);
    g.fillStyle(color, kind === 'level' ? 0.16 : 0.08).fillRect(2, H - h + 1, W - 4, h - 3);
    scene.tweens.add({
      targets: g,
      alpha: 0,
      duration: kind === 'level' ? 260 : 380,
      repeat: kind === 'level' ? 1 : 0,
      ease: 'Quad.easeIn',
      onComplete: () => {
        g.setVisible(false);
        busy = undefined;
      },
    });
  };

  if (hasGame()) detector.observe(getPlayer().inventory);
  const offs = [
    levelEvents.on('levelUp', () => flash('level')),
    playerEvents.on('changed', (p) => {
      if (detector.observe(p.inventory)) flash('item');
    }),
  ];
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => offs.forEach((off) => off()));
}

