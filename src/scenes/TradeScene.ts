import Phaser from 'phaser';
import { t } from '../core/i18n';
import { conditionRatio, masterList, masterPrice, repairByMaster } from '../model/condition';
import { getItemDef } from '../model/content';
import { getGame, getRep, hasGame } from '../model/game';
import { slotOf } from '../model/inventory';
import { getPlayer, hasPlayer, notifyPlayerChanged } from '../model/session';
import type { ItemStack } from '../model/types';
import { getNpcDef, type NpcContentDef } from '../npcs/content';
import { buyPrice, sellPrice, sellable } from '../npcs/prices';
import { notifyQuests } from '../npcs/questLink';
import { executeDeal, loadShop, nextQty, priceContext, saveShop, summarizeDeal, type Selection, type ShopState } from '../npcs/shop';
import { pushBackHandler } from '../platform/back';
import { fitCamera } from '../platform/display';
import { glowShadow, type CrtOverlay } from '../ui/crt';
import { log, uiEvents } from '../ui/events';
import { slotShort, tf } from '../ui/format';
import { itemRow } from '../ui/itemIcon';
import { buildModalCase } from '../ui/frame';
import { TermButton, TermList, type ListRow } from '../ui/termkit';
import { FONT_SIZE, METAL, MIN_TOUCH, theme } from '../ui/theme';
import { makeTermText } from '../ui/widgets';

export interface TradeSceneData {
  npcId: string;
}

const UNDERLAY = ['LocalMap', 'UI'] as const;
const PAD = 10;
const LINE = 18;
const DEAL_W = 150;
const REPAIR_W = 110;

const label = (s: ItemStack, n = s.count): string => {
  const name = getItemDef(s.defId).name;
  return n > 1 ? `${name} ×${n}` : name;
};

/** Строка списка: выбранная часть стопки показывается как «n/всего». */
const rowLabel = (s: ItemStack, picked: number | undefined): string => {
  if (!picked || picked >= s.count) return label(s);
  return `${getItemDef(s.defId).name} ${picked}/${s.count}`;
};

function setQty(sel: Selection, uid: string, n: number): void {
  if (n > 0) sel.set(uid, n);
  else sel.delete(uid);
}

/**
 * Бартер с торговцем (spec 7): слева товар торговца с ценой покупки, справа рюкзак игрока с ценой
 * продажи. Тап по строке добавляет стопку в сделку (или убирает), внизу — баланс и «СДЕЛКА».
 * Цены — src/npcs/prices.ts, ассортимент на день — src/npcs/shop.ts (во флагах `shop:<npcId>`).
 * Запуск: `scene.launch('Trade', { npcId })` — из диалога (`tradeRequested`) и из меню NPC на карте.
 */
export class TradeScene extends Phaser.Scene {
  private npc!: NpcContentDef;
  private shop!: ShopState;
  private buy: Selection = new Map();
  private sell: Selection = new Map();
  /** Режим мастера: вместо обмена — список вещей для ремонта. */
  private repairing = false;
  private fix = new Set<string>();
  private paused: string[] = [];
  private crt?: CrtOverlay;
  private lists: TermList[] = [];
  /** Прокрутка списков между перерисовками окна; смена режима (обмен/ремонт) начинает сверху. */
  private scroll = { left: 0, right: 0, repair: 0 };
  private refreshers: (() => void)[] = [];

  constructor() {
    super('Trade');
  }

  init(data: TradeSceneData): void {
    this.npc = getNpcDef(data.npcId);
    this.buy = new Map();
    this.sell = new Map();
    this.repairing = false;
    this.fix = new Set();
    this.scroll = { left: 0, right: 0, repair: 0 };
  }

  create(): void {
    if (!hasGame() || !this.npc.trader) {
      this.scene.stop();
      return;
    }
    this.shop = loadShop(getGame(), this.npc);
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

  private ctx() {
    return priceContext(getPlayer(), getRep(this.npc.faction));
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
    const { screen: s, crt } = buildModalCase(this, 'ui-trade-case', 913, () => this.close());
    this.crt = crt;
    const p = theme.phosphor;
    const x0 = s.x + PAD;
    const w = s.w - PAD * 2;

    // шапка: торговец и его жетоны
    const headY = s.y + 8;
    const title = this.npc.title ? `${this.npc.name} · ${this.npc.title}` : this.npc.name;
    glowShadow(
      makeTermText(this, x0, headY, tf('trade.title', { name: title.toUpperCase() }), {
        fontSize: `${FONT_SIZE.large}px`,
        color: p.bright.css,
      }),
      p.main.css,
    );
    const traderMoney = glowShadow(makeTermText(this, x0 + w, headY + 4, '').setOrigin(1, 0), p.main.css);
    this.add.rectangle(x0, headY + 30, w, 1, p.dim.num).setOrigin(0);

    if (this.repairing) {
      this.buildRepair(s, traderMoney);
      return;
    }

    // две колонки
    const colGap = 16;
    const colW = Math.floor((w - colGap) / 2);
    const top = headY + 36;
    const footH = MIN_TOUCH;
    const footY = s.y + s.h - 6 - footH;
    const leftHead = glowShadow(makeTermText(this, x0, top, t('trade.stock')), p.main.css);
    const rightHead = glowShadow(makeTermText(this, x0 + colW + colGap, top, ''), p.main.css);
    const listTop = top + LINE + 4;
    const listH = footY - 6 - listTop;
    const left = new TermList(this, x0, listTop, colW, listH, MIN_TOUCH - 4, (i) => this.toggleBuy(i));
    const right = new TermList(this, x0 + colW + colGap, listTop, colW, listH, MIN_TOUCH - 4, (i) => this.toggleSell(i));
    left.keepScroll(this.scroll.left, (v) => (this.scroll.left = v));
    right.keepScroll(this.scroll.right, (v) => (this.scroll.right = v));
    this.lists.push(left, right);
    this.add.rectangle(x0 + colW + colGap / 2, top, 1, footY - 6 - top, p.dark.num).setOrigin(0.5, 0);
    this.add.rectangle(x0, footY - 3, w, 1, p.dim.num).setOrigin(0);

    // низ: сводка, баланс, кнопка сделки
    const summary = glowShadow(makeTermText(this, x0, footY + 4, '', { fontSize: `${FONT_SIZE.small}px` }), p.main.css);
    const balance = glowShadow(makeTermText(this, x0, footY + 4 + LINE + 2, '', { fontSize: `${FONT_SIZE.small}px` }), p.main.css);
    const deal = new TermButton(this, x0 + w - DEAL_W, footY, DEAL_W, footH, t('trade.deal'), () => this.doDeal(), FONT_SIZE.large);
    if (this.npc.trader?.repair) {
      new TermButton(this, x0 + w - DEAL_W - 8 - REPAIR_W, footY, REPAIR_W, footH, t('trade.repair'), () => this.setRepairing(true));
    }

    this.refreshers.push(() => {
      if (!hasPlayer()) return;
      const ctx = this.ctx();
      const inv = getPlayer().inventory;
      traderMoney.setText(tf('trade.traderMoney', { n: this.shop.money }));

      const lrows: ListRow[] = this.shop.items.map((st) => {
        const def = getItemDef(st.defId);
        const picked = this.buy.get(st.uid);
        const on = picked !== undefined;
        return {
          ...itemRow(this, def, rowLabel(st, picked), on ? '+' : undefined),
          right: String(buyPrice(def, st, ctx) * (picked ?? st.count)),
          bright: on,
        };
      });
      if (lrows.length === 0) lrows.push({ text: t('trade.empty'), dim: true });
      left.setRows(lrows);
      leftHead.setText(t('trade.stock'));

      rightHead.setText(`${t('trade.yours')}  ${tf('trade.playerMoney', { n: inv.money })}`);
      right.setRows(
        inv.items.map((st) => {
          const def = getItemDef(st.defId);
          const picked = this.sell.get(st.uid);
          const on = picked !== undefined;
          const slot = slotOf(inv, st.uid);
          const ok = sellable(def);
          return {
            ...itemRow(this, def, `${rowLabel(st, picked)}${slot ? ` [${slotShort(slot)}]` : ''}`, on ? '−' : undefined),
            right: ok ? String(sellPrice(def, st, ctx) * (picked ?? st.count)) : t('trade.noSell'),
            bright: on,
            dim: !ok,
          };
        }),
      );

      const sum = summarizeDeal(this.shop, inv, this.buy, this.sell, ctx);
      summary.setText(tf('trade.summary', { buy: sum.buyTotal, sell: sum.sellTotal }));
      let bal: string;
      if (sum.blocked === 'playerMoney') bal = t('trade.blocked.playerMoney');
      else if (sum.blocked === 'traderMoney') bal = t('trade.blocked.traderMoney');
      else if (sum.balance > 0) bal = tf('trade.pay', { n: sum.balance });
      else if (sum.balance < 0) bal = tf('trade.get', { n: -sum.balance });
      else bal = t('trade.even');
      const bad = sum.blocked === 'playerMoney' || sum.blocked === 'traderMoney';
      balance.setText(bal).setColor(bad ? METAL.warning.css : p.bright.css);
      deal.setEnabled(sum.blocked === null);
    });
    this.refresh();
  }

  private setRepairing(on: boolean): void {
    this.repairing = on;
    this.scroll = { left: 0, right: 0, repair: 0 };
    // Сразу предлагаем надетое: чаще всего чинят именно его.
    const inv = getPlayer().inventory;
    this.fix = new Set(on ? masterList(inv).filter((s) => slotOf(inv, s.uid)).map((s) => s.uid) : []);
    this.rebuild();
  }

  /** Окно мастера: повреждённые вещи с ценой ремонта до 100 %, тап — выбрать. */
  private buildRepair(s: { x: number; y: number; w: number; h: number }, traderMoney: Phaser.GameObjects.Text): void {
    const p = theme.phosphor;
    const x0 = s.x + PAD;
    const w = s.w - PAD * 2;
    const top = s.y + 8 + 36;
    const footY = s.y + s.h - 6 - MIN_TOUCH;
    const listTop = top + LINE + 4;
    glowShadow(makeTermText(this, x0, top, t('trade.repairHead')), p.main.css);
    let items: ItemStack[] = [];
    const list = new TermList(this, x0, listTop, w, footY - 6 - listTop, MIN_TOUCH - 4, (i) => {
      const st = items[i];
      if (!st) return;
      if (!this.fix.delete(st.uid)) this.fix.add(st.uid);
      this.refresh();
    });
    list.keepScroll(this.scroll.repair, (v) => (this.scroll.repair = v));
    this.lists.push(list);
    this.add.rectangle(x0, footY - 3, w, 1, p.dim.num).setOrigin(0);
    const sumText = glowShadow(makeTermText(this, x0, footY + 14, ''), p.main.css);
    const go = new TermButton(this, x0 + w - DEAL_W, footY, DEAL_W, MIN_TOUCH, t('trade.repairDo'), () => this.doRepair(), FONT_SIZE.large);
    new TermButton(this, x0 + w - DEAL_W - 8 - REPAIR_W, footY, REPAIR_W, MIN_TOUCH, t('trade.back'), () => this.setRepairing(false));
    this.refreshers.push(() => {
      const inv = getPlayer().inventory;
      items = masterList(inv);
      traderMoney.setText(tf('trade.playerMoney', { n: inv.money }));
      list.setRows(
        items.length === 0
          ? [{ text: t('trade.repairNone'), dim: true }]
          : items.map((st) => {
              const slot = slotOf(inv, st.uid);
              const on = this.fix.has(st.uid);
              const name = `${getItemDef(st.defId).name}  ${Math.round(conditionRatio(st) * 100)}%${slot ? ` [${slotShort(slot)}]` : ''}`;
              return { ...itemRow(this, getItemDef(st.defId), name, on ? '+' : undefined), right: String(masterPrice(st)), bright: on };
            }),
      );
      const total = items.filter((st) => this.fix.has(st.uid)).reduce((sum, st) => sum + masterPrice(st), 0);
      const poor = total > inv.money;
      sumText.setText(poor ? t('trade.blocked.playerMoney') : tf('trade.repairSum', { n: total })).setColor(poor ? METAL.warning.css : p.bright.css);
      go.setEnabled(total > 0 && !poor);
    });
    this.refresh();
  }

  private doRepair(): void {
    const inv = getPlayer().inventory;
    const names = masterList(inv).filter((s) => this.fix.has(s.uid)).map((s) => label(s));
    const paid = repairByMaster(inv, this.fix);
    if (paid === null) return;
    this.shop.money += paid;
    saveShop(getGame(), this.npc.id, this.shop);
    log(tf('trade.log.repair', { name: this.npc.name, items: names.join(', '), n: paid }));
    this.fix.clear();
    notifyPlayerChanged();
    this.refresh();
  }

  private refresh(): void {
    for (const fn of this.refreshers) fn();
  }

  private toggleBuy(i: number): void {
    const st = this.shop.items[i];
    if (!st) return;
    setQty(this.buy, st.uid, nextQty(this.buy.get(st.uid) ?? 0, st.count));
    this.refresh();
  }

  private toggleSell(i: number): void {
    if (!hasPlayer()) return;
    const st = getPlayer().inventory.items[i];
    if (!st) return;
    if (!sellable(getItemDef(st.defId))) {
      log(t('trade.log.questItem'));
      return;
    }
    setQty(this.sell, st.uid, nextQty(this.sell.get(st.uid) ?? 0, st.count));
    this.refresh();
  }

  private doDeal(): void {
    if (!hasPlayer()) return;
    const inv = getPlayer().inventory;
    const pick = (list: ItemStack[], sel: Selection) =>
      [...sel].flatMap(([uid, n]) => {
        const s = list.find((x) => x.uid === uid);
        return s ? [{ s, n: Math.min(n, s.count) }] : [];
      });
    const bought = pick(this.shop.items, this.buy);
    const boughtLabels = bought.map(({ s, n }) => label(s, n));
    const boughtCounts = bought.map(({ s, n }) => ({ defId: s.defId, count: n }));
    const soldLabels = pick(inv.items, this.sell).map(({ s, n }) => label(s, n));
    const sum = executeDeal(this.shop, inv, this.buy, this.sell, this.ctx());
    if (!sum) return;
    saveShop(getGame(), this.npc.id, this.shop);
    const parts: string[] = [];
    if (boughtLabels.length) parts.push(tf('trade.log.bought', { items: boughtLabels.join(', ') }));
    if (soldLabels.length) parts.push(tf('trade.log.sold', { items: soldLabels.join(', ') }));
    if (sum.balance > 0) parts.push(tf('trade.log.paid', { n: sum.balance }));
    if (sum.balance < 0) parts.push(tf('trade.log.got', { n: -sum.balance }));
    log(tf('trade.log.deal', { name: this.npc.name, list: parts.join('; ') }));
    this.buy.clear();
    this.sell.clear();
    notifyPlayerChanged();
    for (const b of boughtCounts) notifyQuests({ type: 'pickup', itemId: b.defId, count: b.count });
    this.refresh();
  }
}
