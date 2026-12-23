import Phaser from 'phaser';
import { t } from '../core/i18n';
import { getNpcDef } from '../npcs/content';
import { boardQuestStatus, boardQuests, takeBoardQuest, type BoardQuest } from '../npcs/questLink';
import { pushBackHandler } from '../platform/back';
import { fitCamera } from '../platform/display';
import { locationName } from '../quests';
import type { Effect } from '../quests/types';
import { glowShadow, type CrtOverlay } from '../ui/crt';
import { log, uiEvents } from '../ui/events';
import { tf } from '../ui/format';
import { buildModalCase } from '../ui/frame';
import { charsFit, wrapText } from '../ui/textwrap';
import { TermButton, TermList, type ListRow } from '../ui/termkit';
import { FONT_SIZE, MIN_TOUCH, theme } from '../ui/theme';
import { makeTermText } from '../ui/widgets';

export interface BoardSceneData {
  /** id доски (NpcDef с kind: 'board'). */
  npcId: string;
}

const UNDERLAY = ['LocalMap', 'UI'] as const;
const PAD = 10;
const LINE = 18;
const TAKE_W = 140;

/** Награда объявления: жетоны и опыт из эффектов завершения. */
export function questReward(q: BoardQuest): { money: number; xp: number } {
  const effects: Effect[] = [...(q.onComplete ?? []), ...Object.values(q.outcomes ?? {}).flatMap((o) => o.effects ?? [])];
  let money = 0;
  let xp = 0;
  for (const e of effects) {
    if (e.type === 'money') money = Math.max(money, e.amount);
    if (e.type === 'xp') xp = Math.max(xp, e.amount);
  }
  if (money === 0 && q.procedural) money = q.procedural.reward;
  return { money, xp };
}

/** Локация цели объявления (первая из описанных в квесте). */
function questLocation(q: BoardQuest): string | undefined {
  const id = Object.keys(q.locations ?? {})[0];
  return id ? locationName(id, q) : undefined;
}

/**
 * Доска объявлений в лагере (spec 8.2): процедурные квесты дня из `generateBoardQuests`.
 * Слева — заголовки, справа — описание выбранного (заказчик, награда, место) и «ВЗЯТЬ» → `startQuest`.
 * Запуск: `scene.launch('Board', { npcId })`.
 */
export class BoardScene extends Phaser.Scene {
  private boardId = '';
  private quests: BoardQuest[] = [];
  private selected = 0;
  /** Прокрутка списка между перерисовками окна. */
  private scroll = 0;
  private paused: string[] = [];
  private crt?: CrtOverlay;
  private lists: TermList[] = [];
  private refreshers: (() => void)[] = [];

  constructor() {
    super('Board');
  }

  init(data: BoardSceneData): void {
    this.boardId = data.npcId;
    this.selected = 0;
    this.scroll = 0;
  }

  create(): void {
    this.quests = boardQuests(this.boardId);
    this.paused = [];
    for (const key of UNDERLAY) {
      if (this.scene.isActive(key)) {
        this.scene.pause(key);
        this.paused.push(key);
      }
    }
    uiEvents.emit('pdaVisible', true);
    const removeBack = pushBackHandler(() => this.close());
    const offTheme = theme.events.on('changed', () => this.rebuild());
    this.scale.on(Phaser.Scale.Events.RESIZE, this.rebuild, this);
    this.input.keyboard?.on('keydown-ESC', this.close, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      removeBack();
      offTheme();
      this.scale.off(Phaser.Scale.Events.RESIZE, this.rebuild, this);
      this.input.keyboard?.off('keydown-ESC', this.close, this);
      this.destroyWidgets();
      for (const key of this.paused) if (this.scene.isPaused(key)) this.scene.resume(key);
      this.paused = [];
      uiEvents.emit('pdaVisible', false);
    });
    this.rebuild();
  }

  close(): void {
    this.scene.stop();
  }

  private destroyWidgets(): void {
    this.lists.forEach((l) => l.destroy());
    this.lists = [];
    this.crt?.destroy();
    this.crt = undefined;
  }

  private rebuild(): void {
    this.destroyWidgets();
    this.children.removeAll(true);
    this.refreshers = [];
    fitCamera(this);
    const { screen: s, crt } = buildModalCase(this, 'ui-board-case', 541, () => this.close());
    this.crt = crt;
    const p = theme.phosphor;
    const x0 = s.x + PAD;
    const w = s.w - PAD * 2;
    const headY = s.y + 8;
    const name = getNpcDef(this.boardId).name;
    glowShadow(
      makeTermText(this, x0, headY, t('board.title'), { fontSize: `${FONT_SIZE.large}px`, color: p.bright.css }),
      p.main.css,
    );
    if (name.toUpperCase() !== t('board.title'))
      glowShadow(makeTermText(this, x0 + w, headY + 4, name.toUpperCase(), { color: p.dim.css }).setOrigin(1, 0), p.dim.css);
    this.add.rectangle(x0, headY + 30, w, 1, p.dim.num).setOrigin(0);

    const top = headY + 38;
    const bottom = s.y + s.h - 6;
    const listW = Math.floor(w * 0.44);
    const gap = 14;
    const dx = x0 + listW + gap;
    const dw = w - listW - gap;
    const list = new TermList(this, x0, top, listW, bottom - top, MIN_TOUCH - 4, (i) => {
      this.selected = i;
      this.refresh();
    });
    list.keepScroll(this.scroll, (v) => (this.scroll = v));
    this.lists.push(list);
    this.add.rectangle(x0 + listW + gap / 2, top, 1, bottom - top, p.dark.num).setOrigin(0.5, 0);

    const detail = glowShadow(makeTermText(this, dx, top + 2, '', { lineSpacing: 2 }), p.main.css);
    const meta = glowShadow(makeTermText(this, dx, bottom - MIN_TOUCH - 8 - LINE * 3, '', { fontSize: `${FONT_SIZE.small}px`, color: p.bright.css, lineSpacing: 2 }), p.main.css);
    const status = glowShadow(makeTermText(this, dx, bottom - MIN_TOUCH / 2, '').setOrigin(0, 0.5), p.main.css);
    const take = new TermButton(this, dx + dw - TAKE_W, bottom - MIN_TOUCH, TAKE_W, MIN_TOUCH, t('board.take'), () => this.take(), FONT_SIZE.large);
    const chars = charsFit(dw, FONT_SIZE.body);

    this.refreshers.push(() => {
      const rows: ListRow[] = this.quests.map((q, i) => {
        const st = boardQuestStatus(q);
        return { text: `${st === 'none' ? '■' : '✓'} ${q.title}`, bright: i === this.selected, dim: st !== 'none' };
      });
      if (rows.length === 0) rows.push({ text: t('board.empty'), dim: true });
      list.setRows(rows);

      const q = this.quests[this.selected];
      if (!q) {
        detail.setText(wrapText(t('board.hint'), chars).join('\n'));
        meta.setText('');
        status.setText('');
        take.setVisible(false);
        return;
      }
      const maxLines = Math.max(2, Math.floor((meta.y - detail.y - 6) / (LINE + 2)));
      const body = wrapText(`${q.title.toUpperCase()}\n${q.summary ?? q.stages[0]?.description ?? ''}`, chars).slice(0, maxLines);
      detail.setText(body.join('\n'));
      const r = questReward(q);
      const loc = questLocation(q);
      meta.setText(
        [
          tf('board.giver', { name: q.giverName ?? q.giver ?? '—' }),
          tf('board.reward', { money: r.money, xp: r.xp }),
          loc ? tf('board.location', { name: loc }) : '',
        ]
          .filter(Boolean)
          .join('\n'),
      );
      const st = boardQuestStatus(q);
      status.setText(st === 'none' ? '' : t(`board.status.${st}`));
      take.setVisible(st === 'none');
    });
    this.refresh();
  }

  private refresh(): void {
    for (const fn of this.refreshers) fn();
  }

  private take(): void {
    const q = this.quests[this.selected];
    if (!q || boardQuestStatus(q) !== 'none') return;
    if (takeBoardQuest(q)) log(tf('board.log.taken', { title: q.title }));
    this.refresh();
  }
}
