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
import { DialogueScene } from './scenes/DialogueScene';
import { LocalMapScene } from './scenes/LocalMapScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { PdaScene } from './scenes/PdaScene';
import { UIScene } from './scenes/UIScene';
import { BoardScene } from './scenes/BoardScene';
import { TradeScene } from './scenes/TradeScene';
import { NpcMenuScene } from './ui/trade/NpcMenuScene';
import { WorldMapScene } from './scenes/WorldMapScene';
import { EpilogueScene } from './scenes/EpilogueScene';
import { installEpilogue } from './epilogue/launcher';
import { LevelUpScene } from './scenes/LevelUpScene';
import { installLevelUpNotifier, LEVEL_UP_SCENE } from './ui/levelup/notify';
import { installDebugConsole } from './ui/levelup/debug';
import { CONFIRM_SCENE, ConfirmScene } from './scenes/map/Transitions';
import { installWorldGenerator } from './world/newGame';
import { installTutorial } from './tutorial';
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
  scene: [BootScene, MainMenuScene, CharacterCreationScene, LocalMapScene, UIScene, PdaScene, ContainerScene, DialogueScene, DeathScene],
});

// Окна NPC (M4): торговля, доска объявлений, меню действий. Добавлены после основных — рисуются поверх HUD.
game.scene.add('Trade', TradeScene, false);
game.scene.add('Board', BoardScene, false);
game.scene.add('NpcMenu', NpcMenuScene, false);

// Глобальная карта и окно подтверждения переходов (M5); newGame строит мир generateWorld.
installWorldGenerator();
game.scene.add('WorldMap', WorldMapScene, false);
game.scene.add(CONFIRM_SCENE, ConfirmScene, false);

// Экран повышения уровня (M6): модальный, поверх КПК; уведомление «НОВЫЙ УРОВЕНЬ» в HUD-лог.
game.scene.add(LEVEL_UP_SCENE, LevelUpScene, false);
installLevelUpNotifier();
installDebugConsole(game);
// Эпилог (после финала, флаг `ending`): экран карточек и итогов.
game.scene.add('Epilogue', EpilogueScene, false);
installEpilogue(game);
// Туториал (M7): оверлей подсказок поверх всех сцен.
installTutorial(game);
// Debug-меню (spec 16): только dev, отдельным чанком — в продакшен-бандл не попадает.
if (import.meta.env.DEV) void import('./debug').then((m) => m.installDebug(game));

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
