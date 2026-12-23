import Phaser from 'phaser';
import { onTap } from '../ui/tap';
import { t, type StringKey } from '../core/i18n';
import { getItemDef } from '../model/content';
import { derivedStats } from '../model/character';
import { activeWeapon, countItem, isOverloaded, reloadOutOfCombat, switchWeapon } from '../model/inventory';
import type { DeathData } from './DeathScene';
import { getFlag, getGame, hasGame } from '../model/game';
import { RAD_LEVELS, RAD_MAX } from '../model/effects';
import { wornGear } from '../model/condition';
import { levelUpPending } from '../model/leveling';
import { getPlayer, hasPlayer, notifyPlayerChanged, playerEvents } from '../model/session';
import { installHudFlash } from '../fx/hud';
import { cssSize, fitCamera, getSafeArea } from '../platform/display';
import { clip, tf } from '../ui/format';
import { hudState, log, recentLog, uiEvents, type Meter, type PdaTab } from '../ui/events';
import { combatEvents } from '../ui/combatEvents';
import { AimOverlay } from '../ui/combat/AimOverlay';
import { ATTACK_PANEL_W, AttackPanel, attackPanelHeight } from '../ui/combat/AttackPanel';
import { CombatHud } from '../ui/combat/CombatHud';
import { InitiativeBar, QUEUE_H } from '../ui/combat/InitiativeBar';
import { combatUi, isPlayerTurn, outcomeText } from '../ui/combat/state';
import { makeMetalTexture, type Rect } from '../ui/metal';
import { MetalButton } from '../ui/MetalButton';
import { QuestBanner } from '../ui/QuestBanner';
import { segmentStates } from '../ui/segments';
import { charsFit, wrapText } from '../ui/textwrap';
import { FONT_SIZE, METAL, PHOSPHORS, hudHeight, theme } from '../ui/theme';
import { makeText, makeTermText } from '../ui/widgets';

/** Пока открыто любое из этих окон, плашки о квестах ждут. */
const QUEST_BANNER_WAITS = ['Dialogue', 'Trade', 'Board', 'NpcMenu', 'Container', 'Pda', 'Epilogue'] as const;

const PANEL_TEXTURE = 'ui-hud-panel';
const PAD = 9;
const GAP = 10;
const BTN_GAP = 4;
const LOG_FONT = FONT_SIZE.small;
const LOG_LINE = LOG_FONT + 2;
const HP_SEGMENTS = 10;
const LOW_HP = 0.3;
/** Пауза перед экраном смерти — карта успевает показать гибель. */
const DEATH_DELAY = 1100;

const BUTTONS: { key: StringKey; tab: PdaTab; hotkey: string }[] = [
  { key: 'hud.inv', tab: 'inv', hotkey: 'I' },
  { key: 'hud.char', tab: 'stat', hotkey: 'C' },
  { key: 'hud.map', tab: 'map', hotkey: 'M' },
  { key: 'hud.journal', tab: 'journal', hotkey: 'J' },
  { key: 'hud.menu', tab: 'sys', hotkey: 'ESC' },
];
/** Шкала облучения: деление — 25 единиц, штрафы начинаются с нижнего порога. */
const RAD_SEGMENTS = RAD_MAX / 25;
const RAD_WEAKENS = Math.min(...RAD_LEVELS.map((l) => l.from));
/** Кнопка «ПЕРС»: на ней значок, пока есть нераспределённые очки или перк. */
const CHAR_BUTTON = BUTTONS.findIndex((b) => b.tab === 'stat');
/** Кнопка «ИНВ»: красный значок, пока надетое оружие или броня изношены больше чем наполовину. */
const INV_BUTTON = BUTTONS.findIndex((b) => b.tab === 'inv');

/**
 * HUD поверх игровой сцены (spec 10.3): нижняя металлическая панель на HUD_HEIGHT_RATIO высоты экрана.
 * Слева — лог, в центре — сегментные HP и ОД (ОД только в бою), справа — слот оружия и кнопки экранов.
 * Перехватывает тапы только в области панели (и развёрнутого лога), остальное уходит карте.
 *
 * В бою (spec 6.7, шина combatEvents) добавляются: ряд боевых кнопок и пояс над панелью, очередь
 * инициативы сверху, панель атаки по выбранной цели, оверлей прицельного выстрела, плашка итога боя;
 * при гибели игрока — переход на DeathScene.
 */
export class UIScene extends Phaser.Scene {
  private panel!: Phaser.GameObjects.Image;
  private blocker!: Phaser.GameObjects.Zone;
  private logLines: Phaser.GameObjects.Text[] = [];
  private logZone!: Phaser.GameObjects.Zone;
  private bars!: Phaser.GameObjects.Graphics;
  private hpLabel!: Phaser.GameObjects.Text;
  private hpValue!: Phaser.GameObjects.Text;
  private apLabel!: Phaser.GameObjects.Text;
  private apValue!: Phaser.GameObjects.Text;
  private weaponTitle!: Phaser.GameObjects.Text;
  private weaponName!: Phaser.GameObjects.Text;
  private weaponAmmo!: Phaser.GameObjects.Text;
  private weaponZone!: Phaser.GameObjects.Zone;
  private overload!: Phaser.GameObjects.Container;
  private overloadTween?: Phaser.Tweens.Tween;
  private buttons: MetalButton[] = [];
  private expanded?: Phaser.GameObjects.Container;
  private fps?: Phaser.GameObjects.Text;
  private combatHud!: CombatHud;
  private queue!: InitiativeBar;
  private attackPanel!: AttackPanel;
  private aim!: AimOverlay;
  private questBanner!: QuestBanner;
  private dying = false;
  private radLabel!: Phaser.GameObjects.Text;
  private radValue!: Phaser.GameObjects.Text;
  /** Облучение на шкале; 0 — шкалы нет. */
  private rad = 0;

  private logRect: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private barsRect: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private weaponRect: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private panelY = 0;
  private lastLayoutKey = '';

  constructor() {
    super('UI');
  }

  create(): void {
    this.lastLayoutKey = '';
    this.buttons = [];
    this.logLines = [];
    this.expanded = undefined;

    this.panel = this.add.image(0, 0, '__WHITE').setOrigin(0);
    installHudFlash(this); // M7: вспышка панели при новом уровне и предмете
    // Ловит тапы по «пустому» металлу панели, чтобы они не уходили карте.
    this.blocker = this.add.zone(0, 0, 1, 1).setOrigin(0).setInteractive();

    this.bars = this.add.graphics();
    const label = { fontSize: `${FONT_SIZE.small}px`, fontStyle: 'bold' };
    this.hpLabel = makeTermText(this, 0, 0, t('hud.hp'), label).setOrigin(0, 0.5);
    this.apLabel = makeTermText(this, 0, 0, t('hud.ap'), label).setOrigin(0, 0.5);
    this.radLabel = makeTermText(this, 0, 0, t('hud.rad'), label).setOrigin(0, 0.5);
    this.radValue = makeTermText(this, 0, 0, '', { fontSize: `${FONT_SIZE.small}px` }).setOrigin(1, 0.5);
    this.hpValue = makeTermText(this, 0, 0, '', { fontSize: `${FONT_SIZE.small}px` }).setOrigin(1, 0.5);
    this.apValue = makeTermText(this, 0, 0, '', { fontSize: `${FONT_SIZE.small}px` }).setOrigin(1, 0.5);

    this.weaponTitle = makeTermText(this, 0, 0, t('hud.weapon'), { fontSize: `${FONT_SIZE.small}px` }).setOrigin(0.5, 0);
    this.weaponName = makeTermText(this, 0, 0, '', { fontSize: `${FONT_SIZE.body}px`, fontStyle: 'bold' }).setOrigin(0.5);
    this.weaponAmmo = makeTermText(this, 0, 0, '', { fontSize: `${FONT_SIZE.small}px` }).setOrigin(0.5, 1);
    this.weaponZone = this.add.zone(0, 0, 1, 1).setOrigin(0).setInteractive({ useHandCursor: true });
    // тап — сменить оружие; долгое нажатие вне боя — перезарядить
    let holdTimer: Phaser.Time.TimerEvent | undefined;
    let held = false;
    this.weaponZone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      held = false;
      holdTimer?.remove();
      holdTimer = this.time.delayedCall(450, () => {
        held = true;
        this.reloadOutside();
      });
    });
    this.weaponZone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => holdTimer?.remove());
    onTap(this.weaponZone, () => {
      holdTimer?.remove();
      if (!held) this.swapWeapon();
    });

    // предупреждение о перегрузе: красная плашка над панелью, мигает
    const warnText = makeText(this, 0, 0, t('hud.overload'), {
      fontSize: `${FONT_SIZE.body}px`,
      fontStyle: 'bold',
      color: METAL.paint.css,
    }).setOrigin(0.5);
    const warnBg = this.add
      .rectangle(0, 0, warnText.width + 20, warnText.height + 8, METAL.warning.num, 0.9)
      .setStrokeStyle(2, METAL.darkest.num);
    this.overload = this.add.container(0, 0, [warnBg, warnText]).setDepth(30).setVisible(false);

    this.logZone = this.add.zone(0, 0, 1, 1).setOrigin(0).setInteractive({ useHandCursor: true });
    onTap(this.logZone, () => this.toggleExpandedLog());

    for (const b of BUTTONS) {
      this.buttons.push(new MetalButton(this, t(b.key), () => this.openPda(b.tab)));
    }

    this.combatHud = new CombatHud(this, {
      endTurn: () => combatEvents.emit('endTurn', undefined),
      reload: () => combatEvents.emit('reload', undefined),
      crouch: () => combatEvents.emit('crouch', undefined),
      flee: () => combatEvents.emit('flee', undefined),
      useBelt: (slot) => combatEvents.emit('useBelt', slot),
    });
    this.queue = new InitiativeBar(this);
    this.attackPanel = new AttackPanel(this, {
      fire: () => combatEvents.emit('attack', {}),
      burst: () => combatEvents.emit('attack', { burst: true }),
      stun: () => combatEvents.emit('attack', { stun: true }),
      aim: () => this.openAim(),
      close: () => this.cancelTarget(),
    });
    this.aim = new AimOverlay(
      this,
      (part) => {
        this.aim.hide();
        combatEvents.emit('attack', { aimed: part });
      },
      () => this.aim.hide(),
    );
    this.questBanner = new QuestBanner(this);
    this.dying = false;

    if (import.meta.env.DEV) {
      this.fps = makeText(this, 0, 0, '', { fontSize: `${FONT_SIZE.small}px`, align: 'left' }).setDepth(50);
    }

    this.bindKeys();
    const offs = [
      uiEvents.on('log', () => this.renderLog()),
      uiEvents.on('hp', () => this.renderBars()),
      uiEvents.on('ap', () => this.renderBars()),
      uiEvents.on('weapon', () => this.renderWeapon()),
      uiEvents.on('openPda', (tab) => this.openPda(tab)),
      playerEvents.on('changed', () => this.syncPlayer()),
      theme.events.on('changed', () => this.applyTheme()),
      combatEvents.on('combatMode', () => this.syncCombat()),
      combatEvents.on('turn', () => this.syncTurn()),
      combatEvents.on('playerAp', () => this.syncTurn()),
      combatEvents.on('order', (order) => this.queue.setOrder(order)),
      combatEvents.on('targetSelected', () => this.syncTarget()),
      combatEvents.on('combatEnd', ({ outcome, xp }) => this.showOutcome(outcome, xp)),
      combatEvents.on('playerDied', () => this.onPlayerDied()),
    ];
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offs.forEach((off) => off());
      this.aim.hide();
      this.attackPanel.hide();
      this.combatHud.destroy();
      this.queue.destroy();
    });

    if (recentLog().length === 0) {
      log(t('hud.log.welcome'));
      log(t('hud.log.hint'));
    }

    this.syncPlayer();
    this.layout();
    this.syncCombat();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this),
    );
  }

  override update(): void {
    this.fps?.setText(`FPS ${Math.round(this.game.loop.actualFps)}`);
    this.questBanner.update(this.bannerFree());
    // Опыт приходит из боя, квестов и разговоров — проще смотреть на персонажа, чем ловить каждый источник.
    this.buttons[CHAR_BUTTON]?.setBadge(hasPlayer() && levelUpPending(getPlayer().character));
    this.buttons[INV_BUTTON]?.setBadge(hasPlayer() && wornGear(getPlayer().inventory).length > 0, 'alert');
    // Облучение тоже копится отовсюду: карта мира, лужи, укусы, время.
    const rad = hasPlayer() ? Math.floor(getPlayer().character.radiation ?? 0) : 0;
    if (rad !== this.rad) {
      this.rad = rad;
      this.renderBars();
    }
  }

  /** Верх экрана свободен: нет боя, окна, разговора и подсказки обучения. */
  private bannerFree(): boolean {
    if (this.dying || combatUi.active || QUEST_BANNER_WAITS.some((k) => this.scene.isActive(k))) return false;
    return !(this.scene.get('Tutorial') as unknown as { busy?: boolean } | null)?.busy;
  }

  /** Открыть КПК на вкладке (или переключить вкладку, если он уже открыт). */
  private openPda(tab: PdaTab): void {
    this.closeExpandedLog();
    if (this.scene.isActive('Pda') || this.scene.isPaused('Pda')) {
      this.scene.get('Pda').events.emit('tab', tab);
      return;
    }
    this.scene.launch('Pda', { tab });
    this.scene.bringToTop('Pda');
  }

  private bindKeys(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    BUTTONS.forEach((b, i) => {
      const code = b.hotkey === 'ESC' ? 'ESC' : b.hotkey;
      kb.on(`keydown-${code}`, () => {
        // Esc в бою сначала закрывает прицел, потом панель атаки, и только потом открывает меню
        if (code === 'ESC' && this.aim.visible) return this.aim.hide();
        if (code === 'ESC' && this.attackPanel.visible) return this.cancelTarget();
        this.buttons[i]?.click();
      });
    });
    // бой: пробел — конец хода, R — перезарядка, 1–3 — пояс
    const inTurn = () => isPlayerTurn(combatUi) && !this.aim.visible;
    kb.on('keydown-SPACE', () => inTurn() && combatEvents.emit('endTurn', undefined));
    kb.on('keydown-R', () => (combatUi.active ? inTurn() && combatEvents.emit('reload', undefined) : this.reloadOutside()));
    (['ONE', 'TWO', 'THREE'] as const).forEach((k, i) => kb.on(`keydown-${k}`, () => inTurn() && combatEvents.emit('useBelt', i)));
  }

  private layout(): void {
    fitCamera(this);
    const { width: W, height: H } = cssSize(this);
    const safe = getSafeArea();
    const panelH = hudHeight(H);
    const panelY = H - panelH;
    this.panelY = panelY;

    const left = safe.left + PAD;
    const right = W - safe.right - PAD;
    const top = panelY + PAD;
    const bottom = H - Math.max(PAD, safe.bottom + 4);
    const innerW = right - left;
    const innerH = Math.max(48, bottom - top);

    // справа налево: кнопки, слот оружия, индикаторы, остаток — лог
    const btnH = Math.min(innerH, 60);
    const btnW = Phaser.Math.Clamp(Math.floor((innerW * 0.36 - BTN_GAP * 4) / 5), 48, 76);
    const btnBlockW = btnW * 5 + BTN_GAP * 4;
    const weaponW = Math.round(Math.min(96, Math.max(64, innerH * 1.25)));
    const barsW = Math.round(Phaser.Math.Clamp(innerW * 0.22, 132, 230));
    const logW = Math.max(80, innerW - btnBlockW - weaponW - barsW - GAP * 3);

    this.logRect = { x: left, y: top, w: logW, h: innerH };
    this.barsRect = { x: left + logW + GAP, y: top, w: barsW, h: innerH };
    this.weaponRect = { x: this.barsRect.x + barsW + GAP, y: top, w: weaponW, h: innerH };
    const btnX = this.weaponRect.x + weaponW + GAP;

    const key = `${W}x${H}:${safe.left},${safe.right},${safe.bottom}`;
    if (key !== this.lastLayoutKey) {
      this.lastLayoutKey = key;
      const seams = [this.barsRect.x - GAP / 2, this.weaponRect.x - GAP / 2].map((x) => Math.round(x));
      const wells = [this.logRect, this.barsRect, this.weaponRect].map((r) => ({ ...r, y: r.y - panelY }));
      makeMetalTexture(this, PANEL_TEXTURE, W, panelH, { seed: 1979, rivets: true, rust: 0.6, seams, wells });
      this.panel.setTexture(PANEL_TEXTURE).setPosition(0, panelY).setDisplaySize(W, panelH);
    }
    this.blocker.setPosition(0, panelY).setSize(W, panelH);
    this.blocker.input?.hitArea.setTo(0, 0, W, panelH);

    this.logZone.setPosition(this.logRect.x, this.logRect.y).setSize(this.logRect.w, this.logRect.h);
    this.logZone.input?.hitArea.setTo(0, 0, this.logRect.w, this.logRect.h);
    this.weaponZone.setPosition(this.weaponRect.x, this.weaponRect.y).setSize(weaponW, innerH);
    this.weaponZone.input?.hitArea.setTo(0, 0, weaponW, innerH);

    this.buttons.forEach((b, i) => {
      b.resize(btnW, btnH);
      b.setPosition(btnX + i * (btnW + BTN_GAP) + btnW / 2, top + innerH / 2);
    });

    const wr = this.weaponRect;
    this.weaponTitle.setPosition(wr.x + wr.w / 2, wr.y + 3);
    this.weaponName.setPosition(wr.x + wr.w / 2, wr.y + wr.h / 2 + 1);
    this.weaponAmmo.setPosition(wr.x + wr.w / 2, wr.y + wr.h - 3);

    this.placeOverload();
    this.fps?.setPosition(safe.left + 8, safe.top + 8 + (combatUi.active ? QUEUE_H + 6 : 0));
    this.combatHud.layout({
      panelY,
      logRect: this.logRect,
      barsRect: this.barsRect,
      weaponRect: this.weaponRect,
      right,
    });
    const queueW = Math.min(W - safe.left - safe.right - PAD * 2, 760);
    this.queue.layout({ x: (W - queueW) / 2 + (safe.left - safe.right) / 2, y: safe.top + 6, w: queueW, h: QUEUE_H });
    // панель атаки и прицел привязаны к размерам экрана — перестраиваем
    if (this.attackPanel.visible) this.syncTarget();
    this.closeExpandedLog();
    this.renderLog();
    this.renderBars();
    this.renderWeapon();
  }

  private applyTheme(): void {
    const p = theme.phosphor;
    for (const txt of [this.hpLabel, this.apLabel, this.hpValue, this.apValue, this.weaponName, this.weaponAmmo]) {
      txt.setColor(p.main.css);
    }
    this.weaponTitle.setColor(p.dim.css);
    this.renderLog();
    this.renderBars();
  }

  private renderLog(): void {
    const r = this.logRect;
    const maxLines = Math.max(1, Math.floor((r.h - 6) / LOG_LINE));
    const chars = charsFit(r.w - 12, LOG_FONT);
    const lines = recentLog(maxLines).flatMap((s) => wrapText(s, chars)).slice(-maxLines);
    while (this.logLines.length < maxLines) {
      this.logLines.push(makeTermText(this, 0, 0, '', { fontSize: `${LOG_FONT}px` }));
    }
    const p = theme.phosphor;
    this.logLines.forEach((txt, i) => {
      const line = lines[i];
      txt.setVisible(i < maxLines && line !== undefined);
      if (line === undefined) return;
      const newest = i === lines.length - 1;
      txt.setText(line).setColor(newest ? p.bright.css : i >= lines.length - 2 ? p.main.css : p.dim.css);
      // прижимаем строки к низу окна: новая всегда внизу
      txt.setPosition(r.x + 6, r.y + r.h - 4 - (lines.length - i) * LOG_LINE);
    });
  }

  private renderBars(): void {
    const r = this.barsRect;
    const g = this.bars.clear();
    const hp = hudState.hp;
    const ap = hudState.ap;
    const rows: { label: Phaser.GameObjects.Text; value: Phaser.GameObjects.Text; meter: Meter; segments: number }[] = [
      { label: this.hpLabel, value: this.hpValue, meter: hp, segments: HP_SEGMENTS },
    ];
    if (ap) rows.push({ label: this.apLabel, value: this.apValue, meter: ap, segments: Phaser.Math.Clamp(ap.max, 1, 14) });
    this.apLabel.setVisible(!!ap);
    this.apValue.setVisible(!!ap);
    const rad: Meter = { current: this.rad, max: RAD_MAX };
    if (this.rad > 0) rows.push({ label: this.radLabel, value: this.radValue, meter: rad, segments: RAD_SEGMENTS });
    this.radLabel.setVisible(this.rad > 0);
    this.radValue.setVisible(this.rad > 0);

    const p = theme.phosphor;
    const rowH = Math.min(30, (r.h - 8) / rows.length);
    const startY = r.y + r.h / 2 - (rowH * rows.length) / 2;
    const labelW = this.rad > 0 ? 32 : 26;
    const valueW = 46;
    rows.forEach((row, i) => {
      const cy = startY + rowH * (i + 0.5);
      row.label.setPosition(r.x + 6, cy);
      row.value.setPosition(r.x + r.w - 6, cy).setText(row.meter === rad ? String(rad.current) : `${row.meter.current}/${row.meter.max}`);
      const bx = r.x + 6 + labelW;
      const bw = r.w - 12 - labelW - valueW;
      const segGap = 2;
      const sw = (bw - segGap * (row.segments - 1)) / row.segments;
      const sh = Math.max(6, Math.min(14, rowH - 10));
      // красным — мало здоровья или облучение уже ослабляет
      const low =
        row.meter === rad ? rad.current >= RAD_WEAKENS : row.meter === hp && hp.max > 0 && hp.current / hp.max <= LOW_HP;
      // ОД всегда янтарные — отличаются от ОЗ при любом люминофоре
      const tones = row.meter === ap || row.meter === rad ? PHOSPHORS.amber : p;
      const onColor = low ? METAL.warning.num : tones.main.num;
      segmentStates(row.meter.current, row.meter.max, row.segments).forEach((state, k) => {
        const color = state === 'on' ? onColor : state === 'half' ? tones.dim.num : tones.dark.num;
        g.fillStyle(color, 1).fillRect(bx + k * (sw + segGap), cy - sh / 2, sw, sh);
        if (state === 'on') g.fillStyle(0xffffff, 0.18).fillRect(bx + k * (sw + segGap), cy - sh / 2, sw, 2);
      });
      row.value.setColor(low ? METAL.warning.css : tones.main.css);
      row.label.setColor(tones.main.css);
    });
  }

  private renderWeapon(): void {
    const w = hudState.weapon;
    const chars = charsFit(this.weaponRect.w - 6, FONT_SIZE.body);
    this.weaponName.setText(clip(w?.name ?? t('hud.fists'), chars));
    this.weaponAmmo.setText(w?.ammo ?? t('hud.noAmmo'));
    const slot = hasPlayer() ? getPlayer().inventory.activeWeapon : undefined;
    this.weaponTitle
      .setText(slot ? `${t(slot === 'weapon1' ? 'inv.slotShort.weapon1' : 'inv.slotShort.weapon2')} ${t('hud.swap')}` : t('hud.weapon'))
      .setColor(theme.phosphor.dim.css);
  }

  /**
   * Состояние игрока → индикаторы HUD. Шлём через uiEvents, чтобы hudState оставался единым
   * источником для пересоздаваемого HUD (бой в будущем тоже пишет туда ОД).
   */
  private syncPlayer(): void {
    if (!hasPlayer()) return;
    const { character, inventory } = getPlayer();
    uiEvents.emit('hp', { current: character.hp, max: derivedStats(character).maxHp });
    const st = activeWeapon(inventory);
    if (!st) uiEvents.emit('weapon', null);
    else {
      const def = getItemDef(st.defId);
      const ammo =
        def.kind === 'weapon' && def.magazine > 0 && def.ammo ? `${st.loaded ?? 0}/${countItem(inventory, def.ammo)}` : undefined;
      uiEvents.emit('weapon', { name: def.name, ammo });
    }
    this.setOverloaded(isOverloaded(character, inventory));
    this.combatHud.setInventory(inventory);
  }

  /** «ПЕРЕГРУЗ» над индикаторами; в бою там «ХОД ПРОТИВНИКА», поэтому поднимаем выше ряда кнопок. */
  private placeOverload(): void {
    const y = this.panelY - 18 - (combatUi.active ? 60 : 0);
    this.overload.setPosition(this.barsRect.x + this.barsRect.w / 2, y);
  }

  private setOverloaded(on: boolean): void {
    if (on === this.overload.visible) return;
    this.overload.setVisible(on);
    this.overloadTween?.remove();
    this.overloadTween = undefined;
    this.overload.setAlpha(1);
    if (on) this.overloadTween = this.tweens.add({ targets: this.overload, alpha: 0.35, duration: 600, yoyo: true, repeat: -1 });
  }

  /** Тап по слоту оружия: смена weapon1 ↔ weapon2. */
  /** Перезарядка вне боя: бесплатно, патроны из инвентаря. В бою — обычная, за ОД. */
  private reloadOutside(): void {
    if (combatUi.active) {
      if (isPlayerTurn(combatUi)) combatEvents.emit('reload', undefined);
      return;
    }
    if (!hasPlayer()) return;
    log(reloadOutOfCombat(getPlayer().inventory));
    notifyPlayerChanged();
  }

  private swapWeapon(): void {
    if (combatUi.active) {
      // в бою смена стоит ОД — решает карта
      if (isPlayerTurn(combatUi)) combatEvents.emit('switchWeapon', undefined);
      return;
    }
    if (!hasPlayer()) return;
    const inv = getPlayer().inventory;
    switchWeapon(inv);
    const st = activeWeapon(inv);
    log(tf('hud.log.swap', { item: st ? getItemDef(st.defId).name : t('hud.fists') }));
    notifyPlayerChanged();
  }

  // ── Бой ──────────────────────────────────────────────────────────

  /** Вход в бой и выход из него: показать или спрятать всё боевое. */
  private syncCombat(): void {
    const on = combatUi.active;
    this.combatHud.setVisible(on);
    this.queue.setVisible(on);
    this.queue.setOrder(combatUi.order);
    this.placeOverload();
    this.fps?.setY(getSafeArea().top + 8 + (on ? QUEUE_H + 6 : 0));
    this.syncTurn();
    this.syncTarget();
  }

  private syncTurn(): void {
    const mine = isPlayerTurn(combatUi);
    this.combatHud.setPlayerTurn(mine, combatUi.canFlee);
    this.attackPanel.setEnabled(mine);
    // в чужой ход состояние уже сняло цель — убираем панель и прицел
    if (!mine && this.attackPanel.visible && !combatUi.target) this.syncTarget();
    if (!mine) this.aim.hide();
  }

  private syncTarget(): void {
    const info = combatUi.active ? combatUi.target : null;
    if (!info) {
      this.attackPanel.hide();
      this.aim.hide();
      return;
    }
    const { width: W } = cssSize(this);
    const safe = getSafeArea();
    const h = attackPanelHeight(!info.preview.allowed && !!info.preview.reason);
    const x = W - safe.right - PAD - 4 - ATTACK_PANEL_W;
    // под очередью; если не влезает над рядом боевых кнопок — поднимаем, заходя на очередь
    const rowTop = this.panelY - 4 - 56 - 10;
    const y = Math.max(safe.top + 6, Math.min(safe.top + 6 + QUEUE_H + 10, rowTop - h));
    this.attackPanel.show(info, x, y, { ...this.weaponTraits(), enabled: isPlayerTurn(combatUi), stun: info.canStun === true });
    if (this.aim.visible) this.aim.show(info, info.creature ?? 'human', isPlayerTurn(combatUi));
  }

  /** Активное оружие игрока: ближний бой (кулаки, нож) и наличие очереди. */
  private weaponTraits(): { melee: boolean; burst: boolean } {
    if (!hasPlayer()) return { melee: true, burst: false };
    const st = activeWeapon(getPlayer().inventory);
    const def = st ? getItemDef(st.defId) : undefined;
    if (!def || def.kind !== 'weapon') return { melee: true, burst: false };
    return { melee: def.range <= 1, burst: !!def.burst };
  }

  private openAim(): void {
    const info = combatUi.target;
    if (!info || !isPlayerTurn(combatUi)) return;
    this.closeExpandedLog();
    this.aim.show(info, info.creature ?? 'human', true);
  }

  private cancelTarget(): void {
    this.aim.hide();
    this.attackPanel.hide();
    combatEvents.emit('cancelTarget', undefined);
  }

  private showOutcome(outcome: Parameters<typeof outcomeText>[0], xp: number): void {
    const text = outcomeText(outcome, xp);
    if (text) this.combatHud.showResult(text, getSafeArea().top + 6);
  }

  /** Гибель игрока: короткая пауза, затем экран «СИГНАЛ ПОТЕРЯН» вместо карты и HUD. */
  private onPlayerDied(): void {
    if (this.dying) return;
    this.dying = true;
    this.aim.hide();
    this.attackPanel.hide();
    this.combatHud.setVisible(false);
    const data: DeathData = {
      name: hasPlayer() ? getPlayer().character.name : '',
      level: hasPlayer() ? getPlayer().character.level : 1,
      fights: combatUi.stats.fights,
      rounds: combatUi.stats.rounds,
      captured: hasGame() && getGame().currentLocation === 'ch10_nabat_silo' && !!getFlag('ch10_g_capture_mode'),
    };
    this.cameras.main.fadeOut(DEATH_DELAY, 0, 0, 0);
    if (this.scene.isActive('LocalMap')) this.scene.get('LocalMap').cameras.main.fadeOut(DEATH_DELAY, 0, 0, 0);
    this.time.delayedCall(DEATH_DELAY, () => {
      this.scene.stop('Pda');
      this.scene.stop('Container');
      this.scene.stop('LocalMap');
      this.scene.start('Death', data);
    });
  }

  /** Тап по логу разворачивает его над панелью; повторный тап — сворачивает. */
  private toggleExpandedLog(): void {
    if (this.expanded) {
      this.closeExpandedLog();
      return;
    }
    const { width: W, height: H } = cssSize(this);
    const safe = getSafeArea();
    const panelY = H - hudHeight(H);
    const r = this.logRect;
    const w = Math.min(Math.max(r.w, 320), W - safe.left - safe.right - PAD * 2);
    const maxH = panelY - safe.top - PAD * 2;
    const lines = Math.max(3, Math.min(14, Math.floor((maxH - 16) / LOG_LINE)));
    const chars = charsFit(w - 20, LOG_FONT);
    const text = recentLog(lines).flatMap((s) => wrapText(s, chars)).slice(-lines);
    const h = text.length * LOG_LINE + 16;
    const x = r.x;
    const y = panelY - h - 6;

    const g = this.add.graphics();
    g.fillStyle(METAL.dark.num, 1).fillRoundedRect(-4, -4, w + 8, h + 8, 5);
    g.lineStyle(1, METAL.highlight.num, 0.6).strokeRoundedRect(-4, -4, w + 8, h + 8, 5);
    g.fillStyle(METAL.well.num, 1).fillRoundedRect(0, 0, w, h, 3);
    const body = makeTermText(this, 10, 8, text.join('\n'), { fontSize: `${LOG_FONT}px`, lineSpacing: 2 });
    const hit = this.add.zone(-4, -4, w + 8, h + 8).setOrigin(0).setInteractive();
    onTap(hit, () => this.closeExpandedLog());
    this.expanded = this.add.container(x, y, [g, body, hit]).setDepth(40);
  }

  private closeExpandedLog(): void {
    this.expanded?.destroy();
    this.expanded = undefined;
  }
}
