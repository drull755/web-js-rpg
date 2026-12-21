import Phaser from 'phaser';
import { initBackButton } from './platform/back';
import { getDpr, getViewportSize, initDisplay } from './platform/display';
import { initFullscreen } from './platform/fullscreen';
import { initLifecycle, requestPersistentStorage } from './platform/lifecycle';
import { initPwa } from './platform/pwa';
import { BootScene } from './scenes/BootScene';
import { CharacterCreationScene } from './scenes/CharacterCreationScene';
import { ContainerScene } from './scenes/ContainerScene';
import { DeathScene } from './scenes/DeathScene';
import { LocalMapScene } from './scenes/LocalMapScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { PdaScene } from './scenes/PdaScene';
import { UIScene } from './scenes/UIScene';
import { COLORS } from './ui/widgets';

const dpr = getDpr();
const { width, height } = getViewportSize();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: COLORS.bg,
  pixelArt: true,
  disableContextMenu: true,
  // Размер canvas считаем сами (см. platform/display.ts): CSS-размер × DPR, отображение с зумом 1/DPR.
  width: Math.round(width * dpr),
  height: Math.round(height * dpr),
  scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
  input: { activePointers: 3 },
  scene: [BootScene, MainMenuScene, CharacterCreationScene, LocalMapScene, UIScene, PdaScene, ContainerScene, DeathScene],
});

game.events.once(Phaser.Core.Events.READY, () => {
  initDisplay(game);
  initLifecycle(game);
});
initFullscreen(game);
initBackButton();
initPwa();
void requestPersistentStorage();

// Долгий тап не должен открывать контекстное меню и над DOM-оверлеями.
document.addEventListener('contextmenu', (e) => e.preventDefault());
