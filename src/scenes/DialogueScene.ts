import Phaser from 'phaser';
import { t } from '../core/i18n';
import { findItemDef } from '../model/content';
import { findNpcDef } from '../npcs/content';
import { notify as notifyQuests, pendingDeliveries, pendingReports } from '../quests';
import { turninFallback } from '../quests/turnin';
import { pushBackHandler } from '../platform/back';
import { cssSize, fitCamera, getSafeArea } from '../platform/display';
import { choose, currentView, deliveryReply, endDialogue, startDialogue, type DialogueChoice, type DialogueView } from '../story';
import { CrtOverlay, glowShadow } from '../ui/crt';
import { ChoiceList, type ChoiceRow } from '../ui/dialogue/choiceList';
import { layoutParagraphs, type PaneLine } from '../ui/dialogue/layout';
import { drawPortrait } from '../ui/dialogue/portrait';
import { paneFit, TextPane } from '../ui/dialogue/textPane';
import { log, uiEvents } from '../ui/events';
import { makeMetalTexture, type Rect } from '../ui/metal';
import { FONT_SIZE, MIN_TOUCH, theme } from '../ui/theme';
import { makeTermText } from '../ui/widgets';

export interface DialogueSceneData {
  npcId?: string;
  /** Узел ink, с которого начать (`NpcDef.dialogue`). */
  knot: string;
}

const UNDERLAY = ['LocalMap', 'UI'] as const;
const CASE_TEXTURE = 'ui-dialogue-case';
const BEZEL = 10;
const GAP = 8;
const PAD = 8;
/** Высота верхнего окна не меньше: имя + 3–4 строки текста. */
const MIN_TOP = 116;
/** Имя собеседника с чертой под ним. */
const NAME_H = 32;

/** Вариант для списка: «Уйти» в конце разговора — отдельная строка без индекса ink. */
/** `give` — подпись строки «Отдать: …» или отчёта по квесту этому NPC (не из ink). */
type Row = { choice?: DialogueChoice; close?: true; give?: string };

/**
 * Диалог (spec 9, 10.3): модальное окно поверх карты. Сверху рамка-терминал с портретом и именем,
 * реплики печатаются (тап допечатывает) и прокручиваются; снизу нумерованные варианты ≥ 48 px
 * с проверками навыков. «Назад» не обрывает разговор: выбирает вариант `#exit`, если он есть,
 * а в конце разговора закрывает окно. Карта и HUD на паузе.
 * Длинная реплика, которой тесно рядом с вариантами, сначала занимает всё окно; «ОТВЕТИТЬ» открывает варианты.
 * Запуск: `scene.launch('Dialogue', { npcId, knot })`; по закрытии — `storyEvents.dialogueEnded`.
 */
export class DialogueScene extends Phaser.Scene {
  private data_!: DialogueSceneData;
  private paused: string[] = [];
  private view: DialogueView | null = null;
  /** Реплика игрока, которой ответили на последнюю порцию строк. */
  private echo?: string;
  private rows: Row[] = [];
  private pane?: TextPane;
  private list?: ChoiceList;
  private crts: CrtOverlay[] = [];
  private closing = false;
  /** Длинная реплика показана во всё окно, варианты ещё не открыты. */
  private reading = false;
  /** Реплику уже прочитали и открыли варианты. */
  private read = false;

  constructor() {
    super('Dialogue');
  }

  init(data: DialogueSceneData): void {
    this.data_ = data;
    this.view = null;
    this.echo = undefined;
    this.closing = false;
    this.read = false;
  }

  create(): void {
    this.paused = [];
    for (const key of UNDERLAY) {
      if (this.scene.isActive(key)) {
        this.scene.pause(key);
        this.paused.push(key);
      }
    }
    uiEvents.emit('pdaVisible', true);

    const removeBack = pushBackHandler(() => this.back());
    const offTheme = theme.events.on('changed', () => this.rebuild(true));
    const onResize = (): void => this.rebuild(true);
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    const kb = this.input.keyboard;
    const onKey = (ev: KeyboardEvent): void => this.onKey(ev);
    kb?.on('keydown', onKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      removeBack();
      offTheme();
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
      kb?.off('keydown', onKey);
      this.destroyWidgets();
      for (const key of this.paused) if (this.scene.isPaused(key)) this.scene.resume(key);
      this.paused = [];
      uiEvents.emit('pdaVisible', false);
      // после возобновления карты: торговля и бой из ink открываются уже поверх неё
      endDialogue();
    });

    try {
      this.view = startDialogue(this.data_.knot, this.data_.npcId);
    } catch (e) {
      this.fail(e);
      return;
    }
    this.rebuild(false);
  }

  private fail(e: unknown): void {
    console.error('[dialogue]', e);
    log(t('dlg.error'));
    this.close();
  }

  close(): void {
    if (this.closing) return;
    this.closing = true;
    this.scene.stop();
  }

  /** «Назад» / Esc: посреди разговора — только через вариант «Уйти». */
  private back(): void {
    if (!this.view) return this.close();
    if (this.pane?.typing) return this.pane.skip();
    if (this.reading) return this.openChoices();
    if (this.view.ended) return this.close();
    const exit = this.view.choices.find((c) => c.exit && !c.disabled);
    if (exit) this.pick(exit);
  }

  private onKey(ev: KeyboardEvent): void {
    if (ev.key === 'Escape') return this.back();
    if (ev.key === ' ' || ev.key === 'Enter') return this.reading && !this.pane?.typing ? this.openChoices() : this.pane?.skip();
    const n = Number(ev.key);
    if (Number.isInteger(n) && n >= 1 && n <= 9) this.pickRow(n - 1);
  }

  /** Реплика прочитана: сжать её до верхнего окна и показать варианты. */
  private openChoices(): void {
    if (!this.reading) return;
    this.read = true;
    this.rebuild(true);
    this.pane?.toEnd();
  }

  private pickRow(i: number): void {
    if (this.pane?.typing) return this.pane.skip();
    if (this.reading) return this.openChoices();
    const row = this.rows[i];
    if (!row) return;
    if (row.close) return this.close();
    if (row.give) return this.give(row.give);
    if (row.choice && !row.choice.disabled) this.pick(row.choice);
  }

  private pick(c: DialogueChoice): void {
    try {
      this.view = choose(c.index);
    } catch (e) {
      this.fail(e);
      return;
    }
    this.echo = c.text;
    this.read = false;
    this.rebuild(false);
  }

  /** Отдать предметы и отчитаться: движок квестов засчитывает всё, что ждёт этого NPC, по событию talk. */
  private give(echo: string): void {
    const npcId = this.view?.npcId;
    if (!npcId) return;
    const quests = new Set([...pendingDeliveries(npcId), ...pendingReports(npcId)].map((d) => d.questId));
    notifyQuests({ type: 'talk', npcId });
    try {
      this.view = deliveryReply([...quests], turninFallback);
    } catch (e) {
      this.fail(e);
      return;
    }
    this.echo = echo;
    this.read = false;
    this.rebuild(false);
  }

  private giveText(g: { item: string; count: number }): string {
    const name = findItemDef(g.item)?.name ?? g.item;
    return t('dlg.give', { item: g.count > 1 ? `${name} ×${g.count}` : name });
  }

  private destroyWidgets(): void {
    this.pane?.destroy();
    this.pane = undefined;
    this.list?.destroy();
    this.list = undefined;
    this.crts.forEach((c) => c.destroy());
    this.crts = [];
  }

  private rowsFor(v: DialogueView): Row[] {
    const gives: Row[] = v.npcId ? [...pendingDeliveries(v.npcId).map((d) => this.giveText(d)), ...pendingReports(v.npcId).map((r) => r.text)].map((give) => ({ give })) : [];
    return [...gives, ...(v.ended ? [{ close: true as const }] : v.choices.map((choice) => ({ choice })))];
  }

  private toChoiceRow(r: Row): ChoiceRow {
    if (r.give) return { text: r.give };
    if (r.close || !r.choice) return { text: t('dlg.end') };
    const c = r.choice;
    const row: ChoiceRow = { text: c.text, disabled: c.disabled };
    if (c.check) {
      row.label = c.check.ok ? c.check.label : `${c.check.label.slice(0, -1)}: ${t(c.disabled ? 'dlg.checkFail' : 'dlg.checkRisk')}]`;
      row.labelOk = c.check.ok;
    }
    return row;
  }

  /** Полная перерисовка. `instant` — без печати (поворот экрана, смена люминофора). */
  private rebuild(instant: boolean): void {
    const v = this.view ?? currentView();
    if (!v || this.closing) return;
    this.destroyWidgets();
    this.children.removeAll(true);
    fitCamera(this);
    const p = theme.phosphor;
    const { width: W, height: H } = cssSize(this);
    const safe = getSafeArea();
    this.add.rectangle(0, 0, W, H, 0x000000, 0.62).setOrigin(0).setInteractive();

    // корпус: два утопленных экрана — собеседник сверху, ответы снизу
    const margin = 8;
    const box: Rect = {
      x: 0,
      y: 0,
      w: Math.min(W - safe.left - safe.right - margin * 2, 1000),
      h: Math.min(H - safe.top - safe.bottom - margin * 2, 620),
    };
    box.x = safe.left + (W - safe.left - safe.right - box.w) / 2;
    box.y = safe.top + (H - safe.top - safe.bottom - box.h) / 2;
    this.rows = this.rowsFor(v);
    const inner = box.h - BEZEL * 2;
    const maxRows = Math.max(1, Math.floor((inner - GAP - MIN_TOP - PAD) / MIN_TOUCH));
    const paras: PaneLine[] = [];
    if (this.echo) paras.push({ text: `> ${this.echo}`, tone: 'dim' });
    for (const line of v.lines) paras.push({ text: line, tone: 'main' });
    const topFor = (rows: number): number => inner - GAP - rows * MIN_TOUCH - PAD;
    const portraitFor = (h: number): number => Math.min(72, h - PAD * 2);
    let listRows = Math.min(this.rows.length, maxRows);
    // Реплике тесно рядом с вариантами — сначала она одна на всё окно.
    const fit = paneFit(box.w - BEZEL * 2 - PAD * 3 - portraitFor(topFor(listRows)), topFor(listRows) - PAD * 2 - NAME_H, t('dlg.more'));
    this.reading = !this.read && listRows > 1 && layoutParagraphs(paras, fit.chars).length > fit.visible;
    if (this.reading) listRows = 1;
    const bottomH = listRows * MIN_TOUCH + PAD;
    const topH = topFor(listRows);
    const top: Rect = { x: BEZEL, y: BEZEL, w: box.w - BEZEL * 2, h: topH };
    const bottom: Rect = { x: BEZEL, y: BEZEL + topH + GAP, w: box.w - BEZEL * 2, h: bottomH };
    makeMetalTexture(this, CASE_TEXTURE, box.w, box.h, { seed: 913, radius: 12, rivets: true, rust: 0.45, wells: [top, bottom] });
    this.add.image(box.x, box.y, CASE_TEXTURE).setOrigin(0).setDisplaySize(box.w, box.h);
    const topS: Rect = { x: box.x + top.x, y: box.y + top.y, w: top.w, h: top.h };
    const botS: Rect = { x: box.x + bottom.x, y: box.y + bottom.y, w: bottom.w, h: bottom.h };
    for (const r of [topS, botS]) this.add.rectangle(r.x, r.y, r.w, r.h, p.screen.num).setOrigin(0);

    // верх: портрет, имя, реплики
    const portrait = portraitFor(topS.h);
    // имя из ink (`# speaker:`), иначе из NpcDef — общим узлам вроде generic_villager
    const speaker = v.speaker ?? (v.npcId ? findNpcDef(v.npcId)?.name : undefined);
    drawPortrait(this, topS.x + PAD, topS.y + PAD, portrait, v.portrait ?? v.npcId, speaker);
    const textX = topS.x + PAD * 2 + portrait;
    const textW = topS.x + topS.w - PAD - textX;
    const name = (speaker ?? '').toUpperCase();
    glowShadow(makeTermText(this, textX, topS.y + PAD - 2, name, { fontSize: `${FONT_SIZE.large}px`, color: p.bright.css }), p.main.css);
    this.add.rectangle(textX, topS.y + PAD + 26, textW, 1, p.dim.num).setOrigin(0);
    const paneY = topS.y + PAD + NAME_H;
    this.pane = new TextPane(this, textX, paneY, textW, topS.y + topS.h - PAD - paneY, () => this.showChoices(), t('dlg.more'));
    this.pane.onTap = () => this.openChoices();

    // низ: варианты (появляются, когда реплика допечатана)
    this.list = new ChoiceList(this, botS.x + PAD, botS.y + PAD / 2, botS.w - PAD * 2, listRows * MIN_TOUCH, (i) => this.pickRow(i));

    for (const r of [topS, botS]) {
      const crt = new CrtOverlay(this);
      crt.layout(r);
      this.crts.push(crt);
    }

    this.pane.setContent(paras, instant);
  }

  private showChoices(): void {
    this.list?.setRows(this.reading ? [{ text: t('dlg.reply') }] : this.rows.map((r) => this.toChoiceRow(r)));
  }
}
