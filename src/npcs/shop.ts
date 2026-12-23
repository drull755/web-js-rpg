/**
 * Ассортимент торговца и сделка (spec 7). Ассортимент бросается по `trader.lootTable` раз в игровой день
 * (сид мира + id торговца + день) и хранится во флагах GameState под ключом `shop:<npcId>` как JSON:
 * отдельного поля в контракте нет. Проданное игроком лежит у торговца до следующего завоза.
 * Чистый TS, без Phaser.
 */
import { hashSeed, Rng } from '../core/rng';
import { skillValue, effectiveAttributes } from '../model/character';
import { REPAIR_MATERIALS } from '../model/condition';
import { getItemDef } from '../model/content';
import type { GameState, NpcDef } from '../model/gameState';
import { addItem, createStacks, removeItem } from '../model/inventory';
import { rollLoot } from '../model/loot';
import { perkTradeBonus } from '../model/perks';
import type { Inventory, ItemStack, PlayerState } from '../model/types';
import { buyPrice, sellPrice, sellable, type PriceContext } from './prices';

export interface ShopState {
  /** Игровой день, в который завезён товар. */
  day: number;
  items: ItemStack[];
  money: number;
}

export const SHOP_FLAG_PREFIX = 'shop:';
/** Опасность для броска ассортимента: открывает записи с minDanger. */
export const SHOP_DANGER = 2;

export const shopFlag = (npcId: string): string => `${SHOP_FLAG_PREFIX}${npcId}`;

/** Свежий ассортимент на день: детерминирован от сида мира, торговца и дня (кроме uid). */
export function rollShop(npc: Pick<NpcDef, 'id' | 'trader'>, worldSeed: number, day: number): ShopState {
  if (!npc.trader) throw new Error(`${npc.id}: не торговец`);
  const rng = new Rng(hashSeed(worldSeed, 'shop', npc.id, day));
  const { items, money } = rollLoot(npc.trader.lootTable, rng, SHOP_DANGER, { plentiful: true });
  // Товар на прилавке — в рабочем состоянии, а не 40 % прочности как в находках.
  for (const s of items) {
    const def = getItemDef(s.defId);
    if ((def.kind === 'weapon' || def.kind === 'armor') && s.condition !== undefined)
      s.condition = Math.max(s.condition, Math.round(def.maxCondition * 0.8));
  }
  // У мастера всегда есть сырьё для ремонта.
  if (npc.trader.repair) for (const id of REPAIR_MATERIALS) items.push(...createStacks(id, rng.int(3, 6)));
  return { day, items, money: npc.trader.money + money };
}

function parseShop(raw: unknown): ShopState | undefined {
  if (typeof raw !== 'string') return undefined;
  try {
    const v = JSON.parse(raw) as ShopState;
    if (typeof v.day === 'number' && Array.isArray(v.items) && typeof v.money === 'number') return v;
  } catch {
    /* битый флаг — завезём заново */
  }
  return undefined;
}

/** Ассортимент торговца на текущий день; при новом дне — новый завоз (и запись во флаги). */
export function loadShop(game: GameState, npc: Pick<NpcDef, 'id' | 'trader'>): ShopState {
  const day = game.time.day;
  const saved = parseShop(game.flags[shopFlag(npc.id)]);
  if (saved && saved.day === day) return saved;
  const fresh = rollShop(npc, game.worldSeed, day);
  saveShop(game, npc.id, fresh);
  return fresh;
}

export function saveShop(game: GameState, npcId: string, shop: ShopState): void {
  game.flags[shopFlag(npcId)] = JSON.stringify(shop);
}

/** Контекст цен для игрока и фракции торговца. */
export function priceContext(player: PlayerState, rep: number): PriceContext {
  return {
    barter: skillValue(player.character, 'barter'),
    cha: effectiveAttributes(player.character).cha,
    rep,
    bonus: perkTradeBonus(player.character),
  };
}

// ── Сделка ──────────────────────────────────────────────────────────

/** Выбранные стопки: uid → количество. */
export type Selection = Map<string, number>;

/**
 * Сколько штук стопки в сделке после очередного тапа: 1 → половина → все → ничего.
 * Одиночные предметы — просто вкл/выкл.
 */
export function nextQty(cur: number, total: number): number {
  if (total <= 1) return cur > 0 ? 0 : total;
  const steps = [...new Set([1, Math.ceil(total / 2), total])];
  const next = steps.find((n) => n > cur);
  return next === undefined ? 0 : next;
}

export interface DealSummary {
  /** Стоимость того, что игрок забирает у торговца. */
  buyTotal: number;
  /** Стоимость того, что игрок отдаёт торговцу. */
  sellTotal: number;
  /** > 0 — игрок доплачивает жетонами, < 0 — доплачивает торговец. */
  balance: number;
  /** null — сделка возможна, иначе причина. */
  blocked: 'empty' | 'playerMoney' | 'traderMoney' | null;
}

export function summarizeDeal(
  shop: ShopState,
  inv: Inventory,
  buy: Selection,
  sell: Selection,
  ctx: PriceContext,
): DealSummary {
  let buyTotal = 0;
  for (const [uid, n] of buy) {
    const s = shop.items.find((x) => x.uid === uid);
    if (s) buyTotal += buyPrice(getItemDef(s.defId), s, ctx) * Math.min(n, s.count);
  }
  let sellTotal = 0;
  for (const [uid, n] of sell) {
    const s = inv.items.find((x) => x.uid === uid);
    if (s) sellTotal += sellPrice(getItemDef(s.defId), s, ctx) * Math.min(n, s.count);
  }
  const balance = buyTotal - sellTotal;
  let blocked: DealSummary['blocked'] = null;
  if (buy.size === 0 && sell.size === 0) blocked = 'empty';
  else if (balance > inv.money) blocked = 'playerMoney';
  else if (-balance > shop.money) blocked = 'traderMoney';
  return { buyTotal, sellTotal, balance, blocked };
}

function pushStack(list: ItemStack[], stack: ItemStack): void {
  const same = getItemDef(stack.defId).stackable ? list.find((s) => s.defId === stack.defId) : undefined;
  if (same) same.count += stack.count;
  else list.push(stack);
}

/**
 * Проводит сделку: товар торговца — в инвентарь (новые uid), проданное — торговцу, жетоны по балансу.
 * Возвращает итог или null, если сделка невозможна (ничего не меняет).
 */
export function executeDeal(
  shop: ShopState,
  inv: Inventory,
  buy: Selection,
  sell: Selection,
  ctx: PriceContext,
): DealSummary | null {
  const sum = summarizeDeal(shop, inv, buy, sell, ctx);
  if (sum.blocked) return null;
  for (const [uid, n] of sell) {
    const s = inv.items.find((x) => x.uid === uid);
    if (!s || !sellable(getItemDef(s.defId))) continue;
    const part = removeItem(inv, uid, n);
    if (part) pushStack(shop.items, part);
  }
  for (const [uid, n] of buy) {
    const i = shop.items.findIndex((x) => x.uid === uid);
    const s = shop.items[i];
    if (!s) continue;
    const k = Math.min(n, s.count);
    addItem(inv, s.defId, k, { condition: s.condition, loaded: s.loaded });
    if (k >= s.count) shop.items.splice(i, 1);
    else s.count -= k;
  }
  inv.money -= sum.balance;
  shop.money += sum.balance;
  return sum;
}
