/**
 * Форматирование строк интерфейса: подстановка `{name}` в строки локализации и подписи
 * атрибутов, навыков, слотов. Без Phaser — проверяется в тестах.
 */
import { t, type StringKey } from '../core/i18n';
import type { AttributeId, DamageType, DerivedStats, EquipSlot, ItemKind, Rarity, SkillId } from '../model/types';

/** Подставляет значения в `{ключ}`. Неизвестные ключи остаются как есть. */
export function fmt(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** `t()` с подстановкой. */
export function tf(key: StringKey, vars: Record<string, string | number> = {}): string {
  return fmt(t(key), vars);
}

export const attrName = (a: AttributeId): string => t(`attr.${a}`);
export const attrShort = (a: AttributeId): string => t(`attr.short.${a}`);
export const attrDesc = (a: AttributeId): string => t(`attr.desc.${a}`);
export const skillName = (s: SkillId): string => t(`skill.${s}`);
export const derivedName = (k: keyof DerivedStats): string => t(`derived.${k}`);
export const derivedShort = (k: keyof DerivedStats): string => t(`derived.short.${k}`);
export const slotName = (s: EquipSlot): string => t(`inv.slot.${s}`);
export const slotShort = (s: EquipSlot): string => t(`inv.slotShort.${s}`);
export const damageName = (d: DamageType): string => t(`dmg.${d}`);
export const rarityName = (r: Rarity): string => t(`rarity.${r}`);

/** Фильтры инвентаря: отдельные вкладки для основных типов, остальное — «ПРОЧ». */
export type KindFilter = 'all' | 'weapon' | 'armor' | 'consumable' | 'ammo' | 'other';
export const KIND_FILTERS: readonly KindFilter[] = ['all', 'weapon', 'armor', 'consumable', 'ammo', 'other'];
export const kindFilterName = (f: KindFilter): string => t(`kind.${f}`);

export function matchesFilter(kind: ItemKind, f: KindFilter): boolean {
  if (f === 'all') return true;
  if (f === 'other') return kind === 'junk' || kind === 'quest' || kind === 'note';
  return kind === f;
}

/** Значок-заглушка по типу предмета (символы есть в подмножестве Unifont). */
export function kindGlyph(kind: ItemKind): string {
  switch (kind) {
    case 'weapon':
      return '►';
    case 'armor':
      return '■';
    case 'consumable':
      return '◆';
    case 'ammo':
      return '•';
    case 'quest':
      return '◘';
    case 'note':
      return '□';
    default:
      return '○';
  }
}

/** Вес для экрана: до 0,1 кг, без хвостовых нулей. */
export function formatWeight(kg: number): string {
  const r = Math.round(kg * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/** Строка «ИМЯ ........ 5» фиксированной ширины (моноширинный шрифт). */
export function dotted(label: string, value: string | number, width: number): string {
  const v = String(value);
  const dots = width - label.length - v.length - 2;
  // не влезает даже с одной точкой — режем подпись, значение важнее
  if (dots < 1) return `${clip(label, Math.max(1, width - v.length - 1))} ${v}`;
  return `${label} ${'.'.repeat(dots)} ${v}`;
}

/** Обрезка строки до `max` символов с многоточием. */
export function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  return max <= 1 ? s.slice(0, max) : `${s.slice(0, max - 1)}…`;
}
