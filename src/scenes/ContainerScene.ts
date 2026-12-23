import Phaser from 'phaser';
import { t } from '../core/i18n';
import { containerName } from '../world/names';
import { getItemDef } from '../model/content';
import { canDrop, dropToContainer, slotOf, takeMoney, totalWeight, transfer } from '../model/inventory';
import { derivedStats } from '../model/character';
import { openContainer } from '../model/loot';
import { perkLootRolls } from '../model/perks';
import { getPlayer, hasPlayer, notifyPlayerChanged } from '../model/session';
import type { ContainerState, ItemStack } from '../model/types';
import { pushBackHandler } from '../platform/back';
import { fitCamera } from '../platform/display';
import { glowShadow, type CrtOverlay } from '../ui/crt';
import { log, uiEvents } from '../ui/events';
import { notifyQuests } from '../npcs/questLink';
import { formatWeight, slotShort, tf } from '../ui/format';
import { itemRow } from '../ui/itemIcon';
import { buildModalCase } from '../ui/frame';
import { TermButton, TermList, type ListRow } from '../ui/termkit';
import { FONT_SIZE, METAL, MIN_TOUCH, theme } from '../ui/theme';
import { makeTermText } from '../ui/widgets';

export interface ContainerSceneData {
  container: ContainerState;
  locationSeed: number;
  danger: number;
}

const UNDERLAY = ['LocalMap', 'UI'] as const;
const PAD = 10;
const LINE = 18;

/** Название предмета со счётчиком для лога: «Патроны ×12». */
function stackLabel(s: ItemStack): string {
  const name = getItemDef(s.defId).name;
  return s.count > 1 ? `${name} ×${s.count}` : name;
}

/**
 * Окно контейнера (spec 7): слева содержимое, справа рюкзак игрока. Тап по строке перекладывает
 * стопку целиком, «Взять всё» забирает предметы и жетоны. Карта и HUD на паузе, как под КПК.
 * Запуск: `this.scene.launch('Container', { container, locationSeed, danger })`.
 */
export class ContainerScene extends Phaser.Scene {
  private data_!: ContainerSceneData;
  private paused: string[] = [];
  private crt?: CrtOverlay;
  private lists: TermList[] = [];
  /** Прокрутка колонок между перерисовками окна. */
  private scroll = { left: 0, right: 0 };
  private refreshers: (() => void)[] = [];

  constructor() {
    super('Container');
  }

  init(data: ContainerSceneData): void {
    this.data_ = data;
    this.scroll = { left: 0, right: 0 };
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
    const { container, locationSeed, danger } = this.data_;
    openContainer(container, locationSeed, danger, hasPlayer() ? perkLootRolls(getPlayer().character) : 0);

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
    const { screen: s, crt } = buildModalCase(this, 'ui-container-case', 777, () => this.close());
    this.crt = crt;
    const p = theme.phosphor;
    const c = this.data_.container;
    const x0 = s.x + PAD;
    const w = s.w - PAD * 2;

    // шапка: имя контейнера и «Взять всё»
    const headY = s.y + 6;
    glowShadow(
      makeTermText(this, x0, headY + MIN_TOUCH / 2, containerName(c.name).toUpperCase(), {
        fontSize: `${FONT_SIZE.large}px`,
        color: p.bright.css,
      }).setOrigin(0, 0.5),
      p.main.css,
    );
    const takeW = 150;
    const takeAll = new TermButton(this, x0 + w - takeW, headY, takeW, MIN_TOUCH, t('cont.takeAll'), () => this.takeAll());
    this.add.rectangle(x0, headY + MIN_TOUCH + 4, w, 1, p.dim.num).setOrigin(0);

    // две колонки
    const colGap = 16;
    const colW = Math.floor((w - colGap) / 2);
    const top = headY + MIN_TOUCH + 10;
    const footY = s.y + s.h - 6 - LINE;
    const leftHead = glowShadow(makeTermText(this, x0, top, ''), p.main.css);
    const rightHead = glowShadow(makeTermText(this, x0 + colW + colGap, top, ''), p.main.css);
    const listTop = top + LINE + 6;
    const listH = footY - 6 - listTop;
    const left = new TermList(this, x0, listTop, colW, listH, MIN_TOUCH, (i) => this.takeRow(i));
    const right = new TermList(this, x0 + colW + colGap, listTop, colW, listH, MIN_TOUCH, (i) => this.putRow(i));
    left.keepScroll(this.scroll.left, (v) => (this.scroll.left = v));
    right.keepScroll(this.scroll.right, (v) => (this.scroll.right = v));
    this.lists.push(left, right);
    this.add.rectangle(x0 + colW + colGap / 2, top, 1, footY - 6 - top, p.dark.num).setOrigin(0.5, 0);
    glowShadow(
      makeTermText(this, x0, footY, t('cont.hint'), { fontSize: `${FONT_SIZE.small}px`, color: p.dim.css }),
      p.dim.css,
    );

    this.refreshers.push(() => {
      const items = c.items ?? [];
      const money = c.money ?? 0;
      leftHead.setText(t('cont.contents'));
      const rows: ListRow[] = [];
      if (money > 0) rows.push({ text: `◘ ${t('pda.inv.moneyLabel')}`, right: String(money), bright: true });
      for (const st of items) {
        const def = getItemDef(st.defId);
        rows.push({ ...itemRow(this, def, def.name), right: st.count > 1 ? `×${st.count}` : '' });
      }
      if (rows.length === 0) rows.push({ text: t('cont.empty'), dim: true });
      left.setRows(rows);
      takeAll.setEnabled(items.length > 0 || money > 0);

      if (!hasPlayer()) return;
      const { character, inventory } = getPlayer();
      const wNow = totalWeight(inventory);
      const wMax = derivedStats(character).carryWeight;
      rightHead
        .setText(`${t('cont.player')}  ${tf('inv.weight', { w: formatWeight(wNow), max: wMax })}  ${tf('inv.money', { n: inventory.money })}`)
        .setColor(wNow > wMax ? METAL.warning.css : p.main.css);
      right.setRows(
        inventory.items.map((st) => {
          const slot = slotOf(inventory, st.uid);
          const def = getItemDef(st.defId);
          return {
            ...itemRow(this, def, `${def.name}${slot ? ` [${slotShort(slot)}]` : ''}`),
            right: st.count > 1 ? `×${st.count}` : '',
            bright: !!slot,
          };
        }),
      );
    });
    this.refresh();
  }

  private refresh(): void {
    for (const fn of this.refreshers) fn();
  }

  private changed(): void {
    notifyPlayerChanged();
    this.refresh();
  }

  /** Тап по строке контейнера: первая строка — жетоны, если они есть. */
  private takeRow(index: number): void {
    if (!hasPlayer()) return;
    const c = this.data_.container;
    const inv = getPlayer().inventory;
    let i = index;
    if ((c.money ?? 0) > 0) {
      if (i === 0) {
        log(tf('cont.log.money', { n: takeMoney(c, inv) }));
        this.changed();
        return;
      }
      i -= 1;
    }
    const stack = c.items?.[i];
    if (!stack) return;
    const label = stackLabel(stack);
    const picked = { defId: stack.defId, count: stack.count };
    if (transfer(c.items ?? [], inv, stack.uid)) {
      log(tf('cont.log.take', { item: label }));
      this.changed();
      notifyQuests({ type: 'pickup', itemId: picked.defId, count: picked.count });
    }
  }

  private putRow(index: number): void {
    if (!hasPlayer()) return;
    const inv = getPlayer().inventory;
    const stack = inv.items[index];
    if (!stack) return;
    const reason = canDrop(inv, stack.uid);
    if (reason) {
      log(reason);
      return;
    }
    const label = stackLabel(stack);
    if (dropToContainer(inv, this.data_.container, stack.uid)) {
      log(tf('cont.log.put', { item: label }));
      this.changed();
    }
  }

  private takeAll(): void {
    if (!hasPlayer()) return;
    const c = this.data_.container;
    const inv = getPlayer().inventory;
    const taken: string[] = [];
    const picked: { defId: string; count: number }[] = [];
    const items = c.items ?? [];
    while (items.length > 0) {
      const st = items[0] as ItemStack;
      taken.push(stackLabel(st));
      picked.push({ defId: st.defId, count: st.count });
      if (!transfer(items, inv, st.uid)) break;
    }
    const money = takeMoney(c, inv);
    if (taken.length) log(tf('cont.log.take', { item: taken.join(', ') }));
    if (money > 0) log(tf('cont.log.money', { n: money }));
    this.changed();
    for (const p of picked) notifyQuests({ type: 'pickup', itemId: p.defId, count: p.count });
  }
}
