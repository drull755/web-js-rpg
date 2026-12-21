/**
 * Цены бартера (spec 7, 9.2): базовая `value` предмета × множитель от Торговли и Харизмы игрока
 * и репутации фракции торговца. Покупка всегда дороже продажи. Чистые функции, без состояния.
 *
 *   преимущество a = 0.5·Торговля/100 + 0.25·(Харизма−5)/5 + 0.25·репутация/100, зажато в [−0.5, 1]
 *   покупка (игрок платит)  = value × (1.6 − 0.5·a)   → ×1.6 при a=0, ×1.1 при a=1, ×1.85 при a=−0.5
 *   продажа (игрок получает) = value × (0.3 + 0.35·a) → ×0.3 при a=0, ×0.65 при a=1, ×0.125 при a=−0.5
 *   (M7: продажа добычи была главным доходом и давала к бункеру ~1000 лишних жетонов)
 * Оружие и броня дешевеют с износом: × (0.2 + 0.8·прочность/макс).
 * При репутации ≤ −50 торговец с игроком не торгует.
 */
import type { ItemDef, ItemStack } from '../model/types';

export interface PriceContext {
  /** Навык Торговля игрока (0..150). */
  barter: number;
  /** Харизма игрока с модификаторами (1..10). */
  cha: number;
  /** Репутация игрока у фракции торговца (−100..100). */
  rep: number;
  /** Прибавка к преимуществу от перков (Торгаш), до зажима. */
  bonus?: number;
}

export const TRADE_REFUSE_REP = -50;
export const BUY_BASE = 1.6;
export const BUY_SLOPE = 0.5;
export const SELL_BASE = 0.3;
export const SELL_SLOPE = 0.35;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Торговое преимущество игрока, −0.5..1. */
export function tradeAdvantage(ctx: PriceContext): number {
  const skill = clamp(ctx.barter, 0, 100) / 100;
  const cha = (clamp(ctx.cha, 1, 10) - 5) / 5;
  const rep = clamp(ctx.rep, -100, 100) / 100;
  return clamp(0.5 * skill + 0.25 * cha + 0.25 * rep + (ctx.bonus ?? 0), -0.5, 1);
}

export function buyMultiplier(ctx: PriceContext): number {
  return BUY_BASE - BUY_SLOPE * tradeAdvantage(ctx);
}

export function sellMultiplier(ctx: PriceContext): number {
  return SELL_BASE + SELL_SLOPE * tradeAdvantage(ctx);
}

export function tradeRefused(rep: number): boolean {
  return rep <= TRADE_REFUSE_REP;
}

/** Множитель износа для оружия и брони. */
export function conditionFactor(def: ItemDef, stack: Pick<ItemStack, 'condition'>): number {
  if ((def.kind !== 'weapon' && def.kind !== 'armor') || stack.condition === undefined || def.maxCondition <= 0) return 1;
  return 0.2 + 0.8 * clamp(stack.condition / def.maxCondition, 0, 1);
}

/** Можно ли продать предмет торговцу (квестовые — нельзя, spec 7). */
export function sellable(def: ItemDef): boolean {
  return def.kind !== 'quest';
}

/** Цена одной штуки, которую игрок платит торговцу. Минимум 1 жетон. */
export function buyPrice(def: ItemDef, stack: Pick<ItemStack, 'condition'>, ctx: PriceContext): number {
  return Math.max(1, Math.round(def.value * conditionFactor(def, stack) * buyMultiplier(ctx)));
}

/** Цена одной штуки, которую торговец платит игроку. Не больше цены покупки, может быть 0. */
export function sellPrice(def: ItemDef, stack: Pick<ItemStack, 'condition'>, ctx: PriceContext): number {
  if (!sellable(def)) return 0;
  const p = Math.floor(def.value * conditionFactor(def, stack) * sellMultiplier(ctx));
  return Math.min(p, buyPrice(def, stack, ctx));
}
