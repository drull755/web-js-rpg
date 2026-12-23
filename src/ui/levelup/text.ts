/**
 * Тексты экрана повышения уровня (spec 5.4): причины недоступности перка, строка требований,
 * строки списка перков, лог после подтверждения. Без Phaser — проверяется в тестах.
 */
import { t, tk } from '../../core/i18n';
import { perkBlocks, perkPointsAvailable, type PerkBlock } from '../../model/leveling';
import type { PerkDef } from '../../model/perks';
import { ATTRIBUTES, SKILLS, type AttributeId, type Character, type SkillId } from '../../model/types';
import { attrName, attrShort, skillName } from '../format';

/** Причина недоступности: «уровень 6», «ВОС 7 (у вас 6)», «ЛЁГКОЕ ОРУЖИЕ 45% (у вас 30%)». */
export function blockText(b: PerkBlock): string {
  switch (b.kind) {
    case 'taken':
      return t('levelup.block.taken');
    case 'level':
      return t('levelup.block.level', { need: b.need });
    case 'attr':
      return t('levelup.block.attr', { attr: attrShort(b.attr), need: b.need, have: b.have });
    case 'skill':
      return t('levelup.block.skill', { skill: skillName(b.skill), need: b.need, have: b.have });
  }
}

/** Все требования перка одной строкой: «УР 3, ВОС 6, ЛЁГКОЕ ОРУЖИЕ 45%». */
export function requirementText(perk: PerkDef): string {
  const r = perk.requires;
  const parts: string[] = [];
  if (r.level !== undefined) parts.push(t('levelup.req.level', { need: r.level }));
  for (const a of ATTRIBUTES) {
    const need = r.attributes?.[a];
    if (need !== undefined) parts.push(t('levelup.req.attr', { attr: attrShort(a), need }));
  }
  for (const s of SKILLS) {
    const need = r.skills?.[s];
    if (need !== undefined) parts.push(t('levelup.req.skill', { skill: skillName(s), need }));
  }
  return parts.length ? t('levelup.perk.req', { list: parts.join(', ') }) : t('levelup.perk.noReq');
}

export const categoryName = (perk: PerkDef): string => tk(`levelup.cat.${perk.category}`);

export type PerkRowState = 'chosen' | 'available' | 'locked' | 'taken';

/** Состояние строки перка в списке для персонажа-черновика и выбранного перка. */
export function perkRowState(c: Character, perk: PerkDef, chosen: string | null): PerkRowState {
  if (perk.id === chosen) return 'chosen';
  const blocks = perkBlocks(c, perk);
  if (blocks.some((b) => b.kind === 'taken')) return 'taken';
  return blocks.length === 0 ? 'available' : 'locked';
}

/** Маркер строки: «>» выбран, «+» можно взять, «=» уже взят, «-» недоступен. */
export const ROW_MARK: Record<PerkRowState, string> = { chosen: '>', available: '+', taken: '=', locked: '-' };

/** Краткая подсказка под заголовком вкладки перков. */
export function perkHint(c: Character, chosen: PerkDef | null, nextLevel: number): string {
  if (chosen) return t('levelup.perk.chosen', { name: chosen.name });
  const n = perkPointsAvailable(c);
  return n > 0 ? t('levelup.perk.ready', { n }) : t('levelup.perk.next', { level: nextLevel });
}

/** Строка лога о вложенных очках: «Навыки: МЕДИЦИНА +4, ВЗЛОМ +2». */
export function investedLog(invested: Partial<Record<SkillId, number>>): string | null {
  const parts = SKILLS.filter((s) => (invested[s] ?? 0) > 0).map((s) => `${skillName(s)} +${invested[s]}`);
  return parts.length ? t('levelup.log.invested', { list: parts.join(', ') }) : null;
}

/** Строка лога о повышенных характеристиках: «Характеристики: ВОСПРИЯТИЕ +2». */
export function raisedLog(attrs: Partial<Record<AttributeId, number>>): string | null {
  const parts = ATTRIBUTES.filter((a) => (attrs[a] ?? 0) > 0).map((a) => `${attrName(a)} +${attrs[a]}`);
  return parts.length ? t('levelup.log.attrs', { list: parts.join(', ') }) : null;
}
