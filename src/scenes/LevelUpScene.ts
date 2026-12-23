import Phaser from 'phaser';
import { i18nEvents, t } from '../core/i18n';
import { skillValue, xpForLevel } from '../model/character';
import { attrPointsAvailable, LevelUpDraft, levelUpPending, nextAttrLevel, nextPerkLevel, perkBlocks, perkList, perkPointsAvailable } from '../model/leveling';
import { findPerk, type PerkDef } from '../model/perks';
import { getPlayer, hasPlayer, notifyPlayerChanged } from '../model/session';
import { ATTRIBUTES, SKILLS, type SkillId } from '../model/types';
import { pushBackHandler } from '../platform/back';
import { fitCamera } from '../platform/display';
import { glowShadow, type CrtOverlay } from '../ui/crt';
import { log, uiEvents } from '../ui/events';
import { attrDesc, attrName, skillName } from '../ui/format';
import { buildModalCase } from '../ui/frame';
import { LEVEL_UP_SCENE } from '../ui/levelup/notify';
import type { Rect } from '../ui/metal';
import { blockText, categoryName, investedLog, perkHint, perkRowState, raisedLog, requirementText, ROW_MARK } from '../ui/levelup/text';
import { TermButton, TermList } from '../ui/termkit';
import { wrapText } from '../ui/textwrap';
import { FONT_SIZE, METAL, theme } from '../ui/theme';
import { makeTermText } from '../ui/widgets';

/** Под окном: карта, HUD и КПК (если открыт) — на паузе, ввод не уходит вниз. */
const UNDERLAY = ['LocalMap', 'UI', 'Pda'] as const;
const PAD = 10;
const ROW_H = 44;
const CHAR_W = FONT_SIZE.body / 2;

type Tab = 'attrs' | 'skills' | 'perks';

/**
 * Экран повышения уровня (spec 5.4) в стиле терминала: вкладка «ХАРАКТ.» — +1 к характеристике каждые 4 уровня,
 * вкладка «НАВЫКИ» — сетка 3×5 с «−/+»
 * (вернуть можно только вложенное здесь), вкладка «ПЕРК» — список перков (недоступные приглушены,
 * причина — в описании) и карточка выбранного. Всё правится в черновике (LevelUpDraft); «ПРИНЯТЬ»
 * переносит в персонажа, закрытие окна — отмена. Запуск — openLevelUp(scene) из src/ui/levelup/notify.ts.
 */
export class LevelUpScene extends Phaser.Scene {
  private lu!: LevelUpDraft;
  private tab: Tab = 'skills';
  /** Перк, показанный в карточке (не обязательно выбранный). */
  private shown: string | null = null;
  /** Прокрутка списка перков между перерисовками; undefined — показать выбранный перк. */
  private perkScroll?: number;
  private paused: string[] = [];
  private ownsPdaVisible = false;
  private committed = false;
  private crt?: CrtOverlay;
  private lists: TermList[] = [];

  constructor() {
    super(LEVEL_UP_SCENE);
  }

  create(): void {
    if (!hasPlayer()) {
      this.scene.stop();
      return;
    }
    const c = getPlayer().character;
    this.lu = new LevelUpDraft(c);
    this.tab = attrPointsAvailable(c) > 0 ? 'attrs' : c.unspentSkillPoints > 0 || perkPointsAvailable(c) === 0 ? 'skills' : 'perks';
    this.shown = null;
    this.paused = [];
    this.committed = false;
    this.ownsPdaVisible = !this.scene.isActive('Pda');
    for (const key of UNDERLAY) {
      if (this.scene.isActive(key)) {
        this.scene.pause(key);
        this.paused.push(key);
      }
    }
    if (this.ownsPdaVisible) uiEvents.emit('pdaVisible', true);

    const removeBack = pushBackHandler(() => this.close());
    const offTheme = theme.events.on('changed', () => this.rebuild());
    const offLocale = i18nEvents.on('changed', () => this.rebuild());
    this.scale.on(Phaser.Scale.Events.RESIZE, this.rebuild, this);
    this.input.keyboard?.on('keydown-ESC', this.close, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      removeBack();
      offTheme();
      offLocale();
      this.scale.off(Phaser.Scale.Events.RESIZE, this.rebuild, this);
      this.input.keyboard?.off('keydown-ESC', this.close, this);
      this.destroyWidgets();
      for (const key of this.paused) if (this.scene.isPaused(key)) this.scene.resume(key);
      this.paused = [];
      if (this.ownsPdaVisible) uiEvents.emit('pdaVisible', false);
      // КПК под нами перерисовывается только активным — сообщаем об изменениях уже после снятия паузы
      if (this.committed) notifyPlayerChanged();
    });
    this.rebuild();
  }

  /** Закрыть без сохранения (черновик пропадает). */
  close(): void {
    this.scene.stop();
  }

  private destroyWidgets(): void {
    this.lists.forEach((l) => l.destroy());
    this.lists = [];
    this.crt?.destroy();
    this.crt = undefined;
  }

  private text(x: number, y: number, s: string, opts: { color?: string; size?: number } = {}): Phaser.GameObjects.Text {
    const p = theme.phosphor;
    const color = opts.color ?? p.main.css;
    return glowShadow(makeTermText(this, x, y, s, { fontSize: `${opts.size ?? FONT_SIZE.body}px`, color }), color);
  }

  private rebuild(): void {
    this.destroyWidgets();
    this.children.removeAll(true);
    fitCamera(this);
    const { screen: s, crt } = buildModalCase(this, 'ui-levelup-case', 731, () => this.close());
    this.crt = crt;
    const p = theme.phosphor;
    const src = this.lu.source;
    const d = this.lu.draft;

    // шапка: заголовок слева, вкладки справа
    const x0 = s.x + PAD;
    const w = s.w - PAD * 2;
    const headY = s.y + 6;
    const title = levelUpPending(src) ? t('levelup.title', { level: src.level }) : t('levelup.titleIdle', { level: src.level });
    this.text(x0, headY + ROW_H / 2, title, { color: p.bright.css, size: FONT_SIZE.large }).setOrigin(0, 0.5);
    const tabW = 130;
    const tabs: [Tab, string][] = [
      ['attrs', t('levelup.tab.attrs', { n: this.lu.attrPoints })],
      ['skills', t('levelup.tab.skills', { n: this.lu.points })],
      ['perks', t('levelup.tab.perks', { n: Math.max(0, perkPointsAvailable(d) - (this.lu.perk ? 1 : 0)) })],
    ];
    tabs.forEach(([id, label], i) => {
      new TermButton(this, x0 + w - (tabs.length - i) * (tabW + 6) + 6, headY, tabW, ROW_H, label, () => {
        this.tab = id;
        this.rebuild();
      }).setSelected(this.tab === id);
    });
    this.add.rectangle(x0, headY + ROW_H + 3, w, 1, p.dim.num).setOrigin(0);

    // низ: подсказка слева, СБРОС и ПРИНЯТЬ справа
    const footY = s.y + s.h - 6 - ROW_H;
    this.add.rectangle(x0, footY - 4, w, 1, p.dim.num).setOrigin(0);
    const btnW = 130;
    new TermButton(this, x0 + w - btnW, footY, btnW, ROW_H, t('levelup.accept'), () => this.accept(), FONT_SIZE.large).setEnabled(this.lu.dirty);
    new TermButton(this, x0 + w - btnW * 2 - 8, footY, btnW, ROW_H, t('levelup.reset'), () => {
      this.lu = new LevelUpDraft(src);
      this.rebuild();
    }).setEnabled(this.lu.dirty);
    const hintChars = Math.floor((w - btnW * 2 - 24) / CHAR_W);
    const chosen = this.lu.perk ? (findPerk(this.lu.perk) ?? null) : null;
    const hint =
      this.tab === 'perks'
        ? perkHint(d, chosen, nextPerkLevel(src.level))
        : this.tab === 'attrs'
          ? this.lu.attrPoints > 0 ? t('levelup.attr.ready', { n: this.lu.attrPoints }) : t('levelup.attr.next', { level: nextAttrLevel(src.level) })
        : `${t('levelup.xp', { xp: src.xp, next: xpForLevel(src.level + 1) })}   ${t('levelup.tagHint')}`;
    wrapText(hint, hintChars)
      .slice(0, 2)
      .forEach((ln, i, arr) => this.text(x0, footY + ROW_H / 2 + (i - (arr.length - 1) / 2) * 18, ln, { color: p.dim.css }).setOrigin(0, 0.5));

    const body: Rect = { x: x0, y: headY + ROW_H + 8, w, h: footY - 8 - (headY + ROW_H + 8) };
    if (this.tab === 'attrs') this.buildAttrs(body);
    else if (this.tab === 'skills') this.buildSkills(body);
    else this.buildPerks(body);
  }

  // ── Характеристики ────────────────────────────────────────────────

  private buildAttrs(r: Rect): void {
    const p = theme.phosphor;
    const cols = 2;
    const rows = Math.ceil(ATTRIBUTES.length / cols);
    const cellH = Math.floor(r.h / rows);
    const colW = Math.floor(r.w / cols);
    const btn = ROW_H;
    const chars = Math.floor((colW - btn * 2 - 26) / CHAR_W);
    ATTRIBUTES.forEach((a, i) => {
      const x = r.x + Math.floor(i / rows) * colW;
      const y = r.y + (i % rows) * cellH;
      const added = this.lu.addedAttr(a);
      this.text(x, y, `${attrName(a)} ${this.lu.draft.attributes[a]}${added > 0 ? `  +${added}` : ''}`, { color: added > 0 ? p.bright.css : p.main.css });
      wrapText(attrDesc(a), chars)
        .slice(0, Math.max(1, Math.floor((cellH - 18) / 16)))
        .forEach((ln, k) => this.text(x, y + 18 + k * 16, ln, { color: p.dim.css }));
      const bh = Math.min(cellH - 4, ROW_H);
      new TermButton(this, x + colW - btn * 2 - 14, y, btn, bh, '−', () => {
        if (this.lu.decAttr(a)) this.rebuild();
      }, FONT_SIZE.large).setEnabled(this.lu.canDecAttr(a));
      new TermButton(this, x + colW - btn - 10, y, btn, bh, '+', () => {
        if (this.lu.incAttr(a)) this.rebuild();
      }, FONT_SIZE.large).setEnabled(this.lu.canIncAttr(a));
    });
  }

  // ── Навыки ────────────────────────────────────────────────────────

  private buildSkills(r: Rect): void {
    const p = theme.phosphor;
    const d = this.lu.draft;
    const cols = 3;
    const rows = Math.ceil(SKILLS.length / cols);
    const cellH = Math.floor(r.h / rows);
    const colW = Math.floor(r.w / cols);
    const btn = 44;
    const textChars = Math.floor((colW - btn * 2 - 16) / CHAR_W);
    SKILLS.forEach((sk: SkillId, i) => {
      const x = r.x + Math.floor(i / rows) * colW;
      const y = r.y + (i % rows) * cellH;
      const tag = d.tagSkills.includes(sk);
      const added = this.lu.added(sk);
      const name = `${tag ? '*' : ' '}${skillName(sk)}`.slice(0, textChars);
      this.text(x, y + cellH / 2 - 9, name, { color: tag ? p.bright.css : p.main.css }).setOrigin(0, 0.5);
      const value = `${skillValue(d, sk)}%${added > 0 ? `  +${added * this.lu.gainPerPoint(sk)}` : ''}`;
      this.text(x + CHAR_W, y + cellH / 2 + 9, value, { color: added > 0 ? p.bright.css : p.dim.css }).setOrigin(0, 0.5);
      const bh = Math.min(cellH - 4, ROW_H);
      const by = y + (cellH - bh) / 2;
      new TermButton(this, x + colW - btn * 2 - 10, by, btn, bh, '−', () => {
        if (this.lu.dec(sk)) this.rebuild();
      }, FONT_SIZE.large).setEnabled(this.lu.canDec(sk));
      new TermButton(this, x + colW - btn - 6, by, btn, bh, '+', () => {
        if (this.lu.inc(sk)) this.rebuild();
      }, FONT_SIZE.large).setEnabled(this.lu.canInc(sk));
    });
  }

  // ── Перки ─────────────────────────────────────────────────────────

  private buildPerks(r: Rect): void {
    const p = theme.phosphor;
    const d = this.lu.draft;
    const rows = perkList(d);
    if (!this.shown || !rows.some((x) => x.perk.id === this.shown)) {
      this.shown = this.lu.perk ?? rows[0]?.perk.id ?? null;
      this.perkScroll = undefined; // экран открыт заново
    }

    const listW = Math.floor(r.w * 0.46);
    const list = new TermList(this, r.x, r.y, listW, r.h, ROW_H - 6, (i) => {
      const row = rows[i];
      if (!row) return;
      this.shown = row.perk.id;
      this.rebuild();
    });
    this.lists.push(list);
    list.setRows(
      rows.map(({ perk }) => {
        const st = perkRowState(d, perk, this.lu.perk);
        return { text: `${ROW_MARK[st]} ${perk.name}`, right: categoryName(perk), bright: st === 'chosen' || st === 'available', dim: st === 'locked' || st === 'taken' };
      }),
    );
    // экран пересоздаётся на каждый тап: список остаётся там, где его оставил палец
    const first = this.perkScroll === undefined;
    list.keepScroll(this.perkScroll, (v) => (this.perkScroll = v));
    list.setSelected(rows.findIndex((x) => x.perk.id === this.shown), first);
    this.add.rectangle(r.x + listW + 6, r.y, 1, r.h, p.dark.num).setOrigin(0.5, 0);

    const perk = this.shown ? findPerk(this.shown) : undefined;
    if (perk) this.buildPerkCard(perk, { x: r.x + listW + 16, y: r.y, w: r.w - listW - 16, h: r.h });
  }

  private buildPerkCard(perk: PerkDef, r: Rect): void {
    const p = theme.phosphor;
    const d = this.lu.draft;
    const chars = Math.floor(r.w / CHAR_W);
    let y = r.y;
    this.text(r.x, y, perk.name.toUpperCase(), { color: p.bright.css, size: FONT_SIZE.large });
    y += 28;
    const blocks = perkBlocks(d, perk).filter((b) => b.kind !== 'taken' || perk.id !== this.lu.perk);
    const lines: { s: string; color: string }[] = [];
    for (const ln of wrapText(`${categoryName(perk)} · ${requirementText(perk)}`, chars)) lines.push({ s: ln, color: p.dim.css });
    for (const ln of wrapText(perk.description, chars)) lines.push({ s: ln, color: p.main.css });
    if (blocks.length) for (const ln of wrapText(t('levelup.perk.locked', { list: blocks.map(blockText).join(', ') }), chars)) lines.push({ s: ln, color: METAL.warning.css });
    const maxLines = Math.floor((r.h - 28 - ROW_H - 6) / 18);
    for (const ln of lines.slice(0, maxLines)) {
      this.text(r.x, y, ln.s, { color: ln.color });
      y += 18;
    }

    const isChosen = this.lu.perk === perk.id;
    const can = isChosen || (perkPointsAvailable(d) > 0 && blocks.length === 0 && this.lu.perk === null);
    const bw = Math.min(200, r.w);
    new TermButton(this, r.x + r.w - bw, r.y + r.h - ROW_H, bw, ROW_H, isChosen ? t('levelup.perk.undo') : t('levelup.perk.take'), () => {
      this.lu.selectPerk(isChosen ? null : perk.id);
      this.rebuild();
    }).setEnabled(can).setSelected(isChosen);
  }

  // ── Подтверждение ─────────────────────────────────────────────────

  private accept(): void {
    if (!this.lu.dirty) return;
    const { invested, attrs, perk } = this.lu.commit();
    const raised = raisedLog(attrs);
    if (raised) log(raised);
    const inv = investedLog(invested);
    if (inv) log(inv);
    if (perk) log(t('levelup.log.perk', { name: findPerk(perk)?.name ?? perk }));
    const left = this.lu.source.unspentSkillPoints;
    if (left > 0) log(t('levelup.log.leftover', { n: left }));
    this.committed = true;
    this.close();
  }
}
