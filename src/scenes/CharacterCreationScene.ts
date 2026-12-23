import Phaser from 'phaser';
import { t, tk } from '../core/i18n';
import { allTraits, getTrait } from '../model/content';
import { creationPointsLeft, derivedStats, effectiveAttributes, newCharacter, skillValue, validateCreation } from '../model/character';
import { setPlayer, startingKit } from '../model/session';
import {
  ATTR_MAX,
  ATTR_MIN,
  ATTRIBUTES,
  GENDERS,
  SKILLS,
  TAG_SKILL_BONUS,
  TAG_SKILL_COUNT,
  type AttributeId,
  type Character,
  type DerivedStats,
  type Gender,
} from '../model/types';
import { pushBackHandler } from '../platform/back';
import { fitCamera } from '../platform/display';
import { glowShadow, type CrtOverlay } from '../ui/crt';
import { log } from '../ui/events';
import { attrDesc, attrName, derivedShort, skillName, tf } from '../ui/format';
import { buildTerminalFrame } from '../ui/frame';
import type { Rect } from '../ui/metal';
import { TermButton, TermList } from '../ui/termkit';
import { charsFit, wrapText } from '../ui/textwrap';
import { FONT_FAMILY, FONT_SIZE, METAL, MIN_TOUCH, theme } from '../ui/theme';
import { makeTermText } from '../ui/widgets';

type Tab = 'main' | 'skills' | 'traits';
const TABS: Tab[] = ['main', 'skills', 'traits'];
const MAX_TRAITS = 2;
const NAME_MAX = 16;
const PAD = 8;
const LINE = 18;
const DERIVED_KEYS: (keyof DerivedStats)[] = ['maxHp', 'ap', 'carryWeight', 'initiative', 'critChance', 'skillPointsPerLevel'];

/**
 * Создание персонажа (spec 5) на экране-терминале: вкладки «основное» (имя и атрибуты),
 * «навыки» (3 профильных) и «черты» (0–2). Внизу — производные характеристики и первая
 * ошибка проверки. «Готово» активна, когда validateCreation пуст.
 * Имя вводится настоящим DOM-полем поверх canvas — так на телефоне работает родная клавиатура.
 */
export class CharacterCreationScene extends Phaser.Scene {
  private draft!: Character;
  private tab: Tab = 'main';
  private selectedAttr: AttributeId = 'str';
  private selectedTrait = 0;
  /** Прокрутка списка черт между перерисовками экрана. */
  private traitScroll = 0;
  private crt?: CrtOverlay;
  private list?: TermList;
  private nameInput?: HTMLInputElement;
  private nameRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private pendingRebuild = false;
  /** Обновление динамических частей без полной перерисовки. */
  private refreshers: (() => void)[] = [];
  private doneBtn?: TermButton;

  constructor() {
    super('CharacterCreation');
  }

  init(): void {
    this.draft = newCharacter(t('create.defaultName'));
    this.tab = 'main';
    this.selectedAttr = 'str';
    this.selectedTrait = 0;
    this.traitScroll = 0;
  }

  create(): void {
    this.createNameInput();
    const removeBack = pushBackHandler(() => this.back());
    const offTheme = theme.events.on('changed', () => this.rebuild());
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.input.keyboard?.on('keydown-ESC', this.back, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      removeBack();
      offTheme();
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
      this.input.keyboard?.off('keydown-ESC', this.back, this);
      this.list?.destroy();
      this.list = undefined;
      this.crt?.destroy();
      this.crt = undefined;
      this.nameInput?.remove();
      this.nameInput = undefined;
    });
    this.rebuild();
  }

  private back(): void {
    if (document.activeElement === this.nameInput) {
      this.nameInput?.blur();
      return;
    }
    this.scene.start('MainMenu', { screen: 'main', intro: false, instant: true });
  }

  /** Пока открыта экранная клавиатура, вьюпорт прыгает — перерисуемся, когда поле потеряет фокус. */
  private onResize(): void {
    if (document.activeElement === this.nameInput) {
      this.pendingRebuild = true;
      return;
    }
    this.rebuild();
  }

  private createNameInput(): void {
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = NAME_MAX;
    input.value = this.draft.name;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('enterkeyhint', 'done');
    input.setAttribute('aria-label', t('create.name'));
    Object.assign(input.style, {
      position: 'fixed',
      boxSizing: 'border-box',
      margin: '0',
      padding: '0 8px',
      borderRadius: '0',
      outline: 'none',
      fontFamily: FONT_FAMILY,
      fontSize: `${FONT_SIZE.large}px`,
      userSelect: 'text',
      webkitUserSelect: 'text',
      touchAction: 'manipulation',
      zIndex: '5',
      display: 'none',
    } satisfies Partial<CSSStyleDeclaration>);
    input.addEventListener('input', () => {
      this.draft.name = input.value.trim();
      this.refresh();
    });
    input.addEventListener('keydown', (e) => {
      e.stopPropagation(); // горячие клавиши Phaser не должны срабатывать при вводе
      if (e.key === 'Enter') input.blur();
    });
    input.addEventListener('blur', () => {
      if (this.pendingRebuild) {
        this.pendingRebuild = false;
        this.rebuild();
      }
    });
    document.body.appendChild(input);
    this.nameInput = input;
  }

  private styleNameInput(): void {
    const input = this.nameInput;
    if (!input) return;
    const p = theme.phosphor;
    const r = this.nameRect;
    const show = this.tab === 'main' && r.w > 0;
    Object.assign(input.style, {
      display: show ? 'block' : 'none',
      left: `${r.x}px`,
      top: `${r.y}px`,
      width: `${r.w}px`,
      height: `${r.h}px`,
      color: p.bright.css,
      background: p.screen.css,
      border: `1px solid ${p.main.css}`,
      caretColor: p.main.css,
      textShadow: theme.settings.crtEffects ? `0 0 6px ${p.main.css}` : 'none',
    } satisfies Partial<CSSStyleDeclaration>);
  }

  private rebuild(): void {
    this.list?.destroy();
    this.list = undefined;
    this.crt?.destroy();
    this.children.removeAll(true);
    this.refreshers = [];
    this.nameRect = { x: 0, y: 0, w: 0, h: 0 };
    fitCamera(this);

    const { screen, crt } = buildTerminalFrame(this, 'ui-create-bezel', 3141);
    this.crt = crt;
    const p = theme.phosphor;
    const s = screen;
    const x0 = s.x + PAD;
    const w = s.w - PAD * 2;

    // шапка: вкладки, заголовок, «Назад» и «Готово»
    const headY = s.y + PAD;
    const headH = MIN_TOUCH;
    const btnW = Phaser.Math.Clamp(Math.floor(w / 7), 88, 128);
    TABS.forEach((tab, i) => {
      const b = new TermButton(this, x0 + i * (btnW + 4), headY, btnW, headH, '', () => this.showTab(tab)).setSelected(tab === this.tab);
      // счётчики выбора прямо на вкладках: экономит строку на экране навыков
      this.refreshers.push(() => {
        const n =
          tab === 'skills'
            ? ` ${this.draft.tagSkills.length}/${TAG_SKILL_COUNT}`
            : tab === 'traits'
              ? ` ${this.draft.traits.length}/${MAX_TRAITS}`
              : '';
        b.setLabel(`${t(`create.tab.${tab}`)}${n}`);
      });
    });
    const doneX = x0 + w - btnW;
    const backX = doneX - btnW - 4;
    new TermButton(this, backX, headY, btnW, headH, t('create.back'), () => this.back());
    this.doneBtn = new TermButton(this, doneX, headY, btnW, headH, t('create.done'), () => this.finish());
    const titleLeft = x0 + TABS.length * (btnW + 4);
    const titleW = backX - titleLeft;
    if (charsFit(titleW, FONT_SIZE.body) >= t('create.title').length + 2) {
      glowShadow(
        makeTermText(this, titleLeft + titleW / 2, headY + headH / 2, t('create.title'), {
          color: p.bright.css,
          fontStyle: 'bold',
        }).setOrigin(0.5),
        p.main.css,
      );
    }
    this.add.rectangle(x0, headY + headH + 4, w, 1, p.dim.num).setOrigin(0);

    // подвал: производные характеристики и подсказка, что ещё не так
    const footH = LINE * 2 + 2;
    const footY = s.y + s.h - PAD - footH;
    this.add.rectangle(x0, footY - 4, w, 1, p.dim.num).setOrigin(0);
    const derivedText = glowShadow(makeTermText(this, x0, footY, ''), p.main.css);
    const statusText = makeTermText(this, x0, footY + LINE + 2, '');
    const chars = charsFit(w, FONT_SIZE.body);
    this.refreshers.push(() => {
      const d = derivedStats(this.draft);
      derivedText.setText(
        DERIVED_KEYS.map((k) => `${derivedShort(k)} ${d[k]}${k === 'critChance' ? '%' : k === 'carryWeight' ? t('unit.kg') : ''}`).join('  '),
      );
      const errors = validateCreation(this.draft);
      const msg = errors[0] ?? t('create.ready');
      statusText.setText(`> ${msg}`.slice(0, chars));
      statusText.setColor(errors.length ? METAL.warning.css : p.bright.css);
      glowShadow(statusText, errors.length ? METAL.warning.css : p.main.css);
      this.doneBtn?.setEnabled(errors.length === 0);
    });

    const body: Rect = { x: x0, y: headY + headH + 8, w, h: footY - 6 - (headY + headH + 8) };
    if (this.tab === 'main') this.buildMain(body);
    else if (this.tab === 'skills') this.buildSkills(body);
    else this.buildTraits(body);

    this.styleNameInput();
    this.refresh();
  }

  private showTab(tab: Tab): void {
    if (tab === this.tab) return;
    this.nameInput?.blur();
    this.tab = tab;
    // перерисовка после рассылки ввода: нажатая кнопка вкладки будет уничтожена
    queueMicrotask(() => this.sys.isActive() && this.rebuild());
  }

  private refresh(): void {
    for (const fn of this.refreshers) fn();
  }

  private buildMain(r: Rect): void {
    const p = theme.phosphor;
    // строка имени
    const rowH = MIN_TOUCH;
    const label = glowShadow(makeTermText(this, r.x, r.y + rowH / 2, t('create.name'), { fontSize: `${FONT_SIZE.large}px` }), p.main.css);
    label.setOrigin(0, 0.5);
    const inputX = r.x + label.displayWidth + 10;
    const inputW = Math.min(NAME_MAX * 12 + 20, Math.floor(r.w / 2) - (inputX - r.x));
    this.nameRect = { x: inputX, y: r.y + 4, w: inputW, h: rowH - 8 };
    // пол героя: два крупных переключателя сразу после имени
    const genderBtns: Partial<Record<Gender, TermButton>> = {};
    let gx = this.nameRect.x + inputW + 12;
    const gLabel = glowShadow(makeTermText(this, gx, r.y + rowH / 2, t('create.gender'), { fontSize: `${FONT_SIZE.large}px` }), p.main.css);
    gLabel.setOrigin(0, 0.5);
    gx += gLabel.displayWidth + 8;
    const gW = 76;
    for (const gd of GENDERS) {
      genderBtns[gd] = new TermButton(this, gx, r.y + 2, gW, rowH - 4, tk(`create.gender.${gd}`), () => {
        this.draft.gender = gd;
        this.refresh();
      });
      gx += gW + 4;
    }
    this.refreshers.push(() => {
      for (const gd of GENDERS) genderBtns[gd]?.setSelected(this.draft.gender === gd);
    });
    const points = glowShadow(makeTermText(this, r.x + r.w, r.y + rowH / 2, '', { fontSize: `${FONT_SIZE.large}px` }), p.main.css);
    points.setOrigin(1, 0.5);
    this.refreshers.push(() => {
      const left = creationPointsLeft(this.draft);
      points.setText(tf('create.pointsLeft', { n: left })).setColor(left === 0 ? p.dim.css : p.bright.css);
    });

    // сетка атрибутов 2 × 3
    const descH = LINE * 2 + 4;
    const gridY = r.y + rowH + 6;
    const cellH = Phaser.Math.Clamp(Math.floor((r.h - rowH - 6 - descH) / 3), MIN_TOUCH, 64);
    const colW = Math.floor(r.w / 2);
    const btn = MIN_TOUCH;
    const valueW = 56;
    ATTRIBUTES.forEach((a, i) => {
      const cx = r.x + (i % 2) * colW;
      const cy = gridY + Math.floor(i / 2) * cellH;
      const mid = cy + cellH / 2;
      const nameBtn = new TermButton(this, cx, cy + 3, colW - btn * 2 - valueW - 16, cellH - 6, attrName(a), () => {
        this.selectedAttr = a;
        this.refresh();
      }).alignLeft();
      const minus = new TermButton(this, cx + colW - btn * 2 - valueW - 8, cy + 3, btn, cellH - 6, '-', () => this.changeAttr(a, -1), FONT_SIZE.large);
      const value = makeTermText(this, cx + colW - btn - valueW / 2 - 8, mid, '', { fontSize: `${FONT_SIZE.large}px` }).setOrigin(0.5);
      const plus = new TermButton(this, cx + colW - btn - 8, cy + 3, btn, cellH - 6, '+', () => this.changeAttr(a, +1), FONT_SIZE.large);
      this.refreshers.push(() => {
        const base = this.draft.attributes[a];
        const eff = effectiveAttributes(this.draft)[a];
        value.setText(eff !== base ? `${base}(${eff})` : String(base)).setColor(p.bright.css);
        glowShadow(value, p.main.css);
        nameBtn.setSelected(this.selectedAttr === a);
        minus.setEnabled(base > ATTR_MIN);
        plus.setEnabled(base < ATTR_MAX && creationPointsLeft(this.draft) > 0);
      });
    });

    const desc = glowShadow(
      makeTermText(this, r.x, gridY + cellH * 3 + 6, '', { color: p.dim.css, lineSpacing: 2 }),
      p.dim.css,
    );
    const chars = charsFit(r.w, FONT_SIZE.body);
    this.refreshers.push(() => {
      desc.setText(wrapText(`${attrName(this.selectedAttr)}: ${attrDesc(this.selectedAttr)}`, chars).slice(0, 2).join('\n'));
    });
  }

  private changeAttr(a: AttributeId, delta: number): void {
    const v = this.draft.attributes[a] + delta;
    if (v < ATTR_MIN || v > ATTR_MAX) return;
    if (delta > 0 && creationPointsLeft(this.draft) <= 0) return;
    this.draft.attributes[a] = v;
    this.selectedAttr = a;
    this.refresh();
  }

  private buildSkills(r: Rect): void {
    const p = theme.phosphor;
    const cols = 3;
    const rows = Math.ceil(SKILLS.length / cols);
    // подсказку о бонусе показываем, только если под неё есть место (на 375 px по высоте — нет)
    const headH = r.h - rows * MIN_TOUCH >= LINE + 4 ? LINE + 4 : 0;
    if (headH) {
      const head = glowShadow(makeTermText(this, r.x, r.y, ''), p.main.css);
      this.refreshers.push(() =>
        head
          .setText(tf('create.tagsPicked', { n: this.draft.tagSkills.length, max: TAG_SKILL_COUNT, bonus: TAG_SKILL_BONUS }))
          .setColor(this.draft.tagSkills.length === TAG_SKILL_COUNT ? p.dim.css : p.bright.css),
      );
    }
    const top = r.y + headH;
    const cellH = Math.max(MIN_TOUCH, Math.min(56, Math.floor((r.h - headH) / rows)));
    const colW = Math.floor(r.w / cols);
    const chars = charsFit(colW - 20, FONT_SIZE.body);
    SKILLS.forEach((sk, i) => {
      const col = Math.floor(i / rows);
      const row = i % rows;
      const b = new TermButton(this, r.x + col * colW, top + row * cellH + 2, colW - 6, cellH - 4, '', () => this.toggleTag(sk)).alignLeft();
      this.refreshers.push(() => {
        const tagged = this.draft.tagSkills.includes(sk);
        const name = `${tagged ? '■' : '□'} ${skillName(sk)}`;
        const val = `${skillValue(this.draft, sk)}%`;
        b.setLabel(`${name.padEnd(Math.max(name.length + 1, chars - val.length))}${val}`);
        b.setSelected(tagged);
      });
    });
  }

  private toggleTag(sk: Character['tagSkills'][number]): void {
    const tags = this.draft.tagSkills;
    const i = tags.indexOf(sk);
    if (i >= 0) tags.splice(i, 1);
    else if (tags.length < TAG_SKILL_COUNT) tags.push(sk);
    this.refresh();
  }

  private buildTraits(r: Rect): void {
    const p = theme.phosphor;
    const traits = allTraits();
    const head = glowShadow(makeTermText(this, r.x, r.y, ''), p.main.css);
    this.refreshers.push(() =>
      head.setText(tf('create.traitsPicked', { n: this.draft.traits.length, max: MAX_TRAITS })),
    );
    if (traits.length === 0) {
      makeTermText(this, r.x, r.y + LINE * 2, t('create.noTraits'));
      return;
    }
    const top = r.y + LINE + 6;
    const listW = Math.floor(r.w * 0.45);
    const list = new TermList(this, r.x, top, listW, r.h - LINE - 6, MIN_TOUCH, (i) => this.toggleTrait(i));
    list.keepScroll(this.traitScroll, (v) => (this.traitScroll = v));
    this.list = list;
    const descX = r.x + listW + 16;
    const descW = r.w - listW - 16;
    const descChars = charsFit(descW, FONT_SIZE.body);
    const title = glowShadow(makeTermText(this, descX, top + 4, '', { fontSize: `${FONT_SIZE.large}px`, color: p.bright.css }), p.main.css);
    const desc = glowShadow(makeTermText(this, descX, top + 40, '', { lineSpacing: 2 }), p.main.css);
    const mods = glowShadow(makeTermText(this, descX, top + 40, '', { lineSpacing: 2, color: p.dim.css }), p.dim.css);
    this.refreshers.push(() => {
      list.setRows(
        traits.map((tr) => ({ text: `${this.draft.traits.includes(tr.id) ? '■' : '□'} ${tr.name}`, bright: this.draft.traits.includes(tr.id) })),
      );
      list.setSelected(this.selectedTrait, false);
      const tr = traits[this.selectedTrait];
      if (!tr) return;
      title.setText(tr.name);
      const lines = wrapText(tr.description, descChars);
      desc.setText(lines.join('\n'));
      mods.setY(desc.y + desc.displayHeight + 10);
      const has = this.draft.traits.includes(tr.id);
      mods.setText(t(has ? 'create.trait.selected' : this.draft.traits.length >= MAX_TRAITS ? 'create.trait.full' : 'create.trait.pick'));
    });
  }

  private toggleTrait(index: number): void {
    const tr = allTraits()[index];
    if (!tr) return;
    // первый тап по новой черте — показать описание, второй — выбрать
    if (index !== this.selectedTrait && !this.draft.traits.includes(tr.id)) {
      this.selectedTrait = index;
      this.refresh();
      return;
    }
    this.selectedTrait = index;
    const list = this.draft.traits;
    const i = list.indexOf(tr.id);
    if (i >= 0) list.splice(i, 1);
    else if (list.length < MAX_TRAITS) list.push(getTrait(tr.id).id);
    this.refresh();
  }

  private finish(): void {
    this.draft.name = (this.nameInput?.value ?? this.draft.name).trim();
    if (validateCreation(this.draft).length > 0) {
      this.refresh();
      return;
    }
    const character = this.draft;
    // атрибуты и черты могли поменять максимум здоровья — начинаем с полным
    character.hp = derivedStats(character).maxHp;
    setPlayer({ character, inventory: startingKit(character) });
    log(t('hud.log.welcome'));
    log(tf('create.log', { name: character.name }));
    log(t('hud.log.hint'));
    this.scene.start('LocalMap');
  }
}
