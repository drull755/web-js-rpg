/**
 * Прокачка (spec 5.4): кривая опыта, перки по уровню, требования перков, опыт за проверки навыков,
 * черновик экрана повышения уровня (очки можно вложить и вернуть до подтверждения).
 *
 * Кривая: `XP(n) = 500·n·(n−1)/2` (character.ts → xpForLevel). На уровень — `6 + 2·Инт` очков навыков
 * и `3 + Вын/2` HP (addXp). Перк — каждые PERK_EVERY уровней (3, 6, 9…); число свободных выборов
 * считается от уровня и уже взятых перков, поэтому в сохранении ничего нового не хранится.
 * +1 к характеристике на выбор — каждые ATTR_EVERY уровней (4, 8, 12…). Тоже считается от уровня за вычетом
 * вложенных (`attrRaised`), поэтому в старых сохранениях очки за набранные уровни появляются сами.
 */
import { derivedStats, effectiveAttributes, isTagSkill, skillValue, SKILL_INVEST_CAP, skillBase } from './character';
import { allPerks, findPerk, type PerkDef } from './perks';
import { ATTR_MAX, ATTRIBUTES, SKILLS, TAG_SKILL_BONUS, type AttributeId, type Character, type SkillId } from './types';

/** Перк каждые столько уровней. */
export const PERK_EVERY = 3;

/** Сколько перков персонаж заработал к уровню. */
export function perkSlotsEarned(level: number): number {
  return Math.floor(Math.max(0, level) / PERK_EVERY);
}

/** Свободные выборы перка. */
export function perkPointsAvailable(c: Pick<Character, 'level' | 'perks'>): number {
  return Math.max(0, perkSlotsEarned(c.level) - c.perks.length);
}

/** +1 к характеристике каждые столько уровней. */
export const ATTR_EVERY = 4;

/** Нераспределённые очки характеристик. */
export function attrPointsAvailable(c: Pick<Character, 'level' | 'attrRaised'>): number {
  return Math.max(0, Math.floor(Math.max(0, c.level) / ATTR_EVERY) - (c.attrRaised ?? 0));
}

/** Ближайший уровень, на котором дадут очко характеристики. */
export function nextAttrLevel(level: number): number {
  return (Math.floor(level / ATTR_EVERY) + 1) * ATTR_EVERY;
}

/** Есть нераспределённые очки навыков или характеристик либо невыбранный перк — HUD и КПК показывают «НОВЫЙ УРОВЕНЬ». */
export function levelUpPending(c: Character): boolean {
  return c.unspentSkillPoints > 0 || perkPointsAvailable(c) > 0 || (attrPointsAvailable(c) > 0 && ATTRIBUTES.some((a) => c.attributes[a] < ATTR_MAX));
}

/** Ближайший уровень, на котором дадут перк. */
export function nextPerkLevel(level: number): number {
  return (Math.floor(level / PERK_EVERY) + 1) * PERK_EVERY;
}

// ── Требования перков ───────────────────────────────────────────────

export type PerkBlock =
  | { kind: 'taken' }
  | { kind: 'level'; need: number }
  | { kind: 'attr'; attr: AttributeId; need: number; have: number }
  | { kind: 'skill'; skill: SkillId; need: number; have: number };

/** Почему перк сейчас недоступен (пустой список — доступен по требованиям; о свободном выборе — perkPointsAvailable). */
export function perkBlocks(c: Character, perk: PerkDef): PerkBlock[] {
  const out: PerkBlock[] = [];
  if (c.perks.includes(perk.id)) out.push({ kind: 'taken' });
  const r = perk.requires;
  if (r.level !== undefined && c.level < r.level) out.push({ kind: 'level', need: r.level });
  const attrs = effectiveAttributes(c);
  for (const a of ATTRIBUTES) {
    const need = r.attributes?.[a];
    if (need !== undefined && attrs[a] < need) out.push({ kind: 'attr', attr: a, need, have: attrs[a] });
  }
  for (const s of SKILLS) {
    const need = r.skills?.[s];
    if (need === undefined) continue;
    const have = skillValue(c, s);
    if (have < need) out.push({ kind: 'skill', skill: s, need, have });
  }
  return out;
}

export function canTakePerk(c: Character, id: string): boolean {
  const p = findPerk(id);
  return p !== undefined && perkPointsAvailable(c) > 0 && perkBlocks(c, p).length === 0;
}

/** Взять перк. Прибавка к максимуму HP сразу добавляется и к текущему. */
export function takePerk(c: Character, id: string): boolean {
  if (!canTakePerk(c, id)) return false;
  const before = derivedStats(c).maxHp;
  c.perks.push(id);
  const gain = derivedStats(c).maxHp - before;
  if (gain > 0) c.hp += gain;
  return true;
}

/** Перки для экрана: сначала доступные, затем недоступные по причинам; порядок внутри — как в контенте. */
export function perkList(c: Character): { perk: PerkDef; blocks: PerkBlock[] }[] {
  const rows = allPerks().map((perk) => ({ perk, blocks: perkBlocks(c, perk) }));
  const rank = (b: PerkBlock[]) => (b.length === 0 ? 0 : b.some((x) => x.kind === 'taken') ? 2 : 1);
  return rows.map((r, i) => ({ r, i })).sort((a, b) => rank(a.r.blocks) - rank(b.r.blocks) || a.i - b.i).map((x) => x.r);
}

// ── Опыт за прочее ──────────────────────────────────────────────────

/** Опыт за успешную проверку навыка порога `value` (диалог, взлом): 10 + value/4, 15..45. */
export function skillCheckXp(value: number): number {
  return Math.max(15, Math.min(45, Math.round(10 + value / 4)));
}

// ── Черновик экрана повышения уровня ────────────────────────────────

/**
 * Черновик прокачки: копия персонажа, в которую вкладываются очки и выбирается перк.
 * «−» возвращает только очки, вложенные в этом черновике. `commit` переносит результат в персонажа.
 */
export class LevelUpDraft {
  readonly draft: Character;
  private readonly base: Record<SkillId, number>;
  perk: string | null = null;

  constructor(readonly source: Character) {
    this.draft = structuredClone(source);
    this.base = { ...source.skillInvested };
  }

  get points(): number {
    return this.draft.unspentSkillPoints;
  }

  /** Свободные очки характеристик. */
  get attrPoints(): number {
    return attrPointsAvailable(this.draft);
  }

  canIncAttr(a: AttributeId): boolean {
    return this.attrPoints > 0 && this.draft.attributes[a] < ATTR_MAX;
  }

  canDecAttr(a: AttributeId): boolean {
    return this.addedAttr(a) > 0;
  }

  incAttr(a: AttributeId): boolean {
    if (!this.canIncAttr(a)) return false;
    this.draft.attributes[a] += 1;
    this.draft.attrRaised = (this.draft.attrRaised ?? 0) + 1;
    this.revalidatePerk();
    return true;
  }

  decAttr(a: AttributeId): boolean {
    if (!this.canDecAttr(a)) return false;
    this.draft.attributes[a] -= 1;
    this.draft.attrRaised = (this.draft.attrRaised ?? 0) - 1;
    this.revalidatePerk();
    return true;
  }

  /** Прибавлено к характеристике в этом черновике. */
  addedAttr(a: AttributeId): number {
    return this.draft.attributes[a] - this.source.attributes[a];
  }

  /** Сколько процентов даст следующее очко (профильный навык — 2). */
  gainPerPoint(skill: SkillId): number {
    return isTagSkill(this.draft, skill) ? 2 : 1;
  }

  canInc(skill: SkillId): boolean {
    const nat = skillBase(this.draft, skill) + (isTagSkill(this.draft, skill) ? TAG_SKILL_BONUS : 0) + this.draft.skillInvested[skill] * this.gainPerPoint(skill);
    return this.draft.unspentSkillPoints > 0 && nat < SKILL_INVEST_CAP;
  }

  canDec(skill: SkillId): boolean {
    return this.draft.skillInvested[skill] > (this.base[skill] ?? 0);
  }

  inc(skill: SkillId): boolean {
    if (!this.canInc(skill)) return false;
    this.draft.unspentSkillPoints -= 1;
    this.draft.skillInvested[skill] += 1;
    this.revalidatePerk();
    return true;
  }

  dec(skill: SkillId): boolean {
    if (!this.canDec(skill)) return false;
    this.draft.unspentSkillPoints += 1;
    this.draft.skillInvested[skill] -= 1;
    this.revalidatePerk();
    return true;
  }

  /** Вложено в этом черновике. */
  added(skill: SkillId): number {
    return this.draft.skillInvested[skill] - (this.base[skill] ?? 0);
  }

  /** Выбрать перк (или снять выбор: тот же id / null). Требования проверяются по черновику с вложенными очками. */
  selectPerk(id: string | null): boolean {
    if (id === null || id === this.perk) {
      this.perk = null;
      return true;
    }
    if (!canTakePerk(this.draft, id)) return false;
    this.perk = id;
    return true;
  }

  /** Выбранный перк перестал проходить требования (вернули очки) — выбор снимается. */
  private revalidatePerk(): void {
    if (this.perk && !canTakePerk(this.draft, this.perk)) this.perk = null;
  }

  get dirty(): boolean {
    return this.perk !== null || SKILLS.some((s) => this.added(s) !== 0) || ATTRIBUTES.some((a) => this.addedAttr(a) !== 0);
  }

  /** Перенести очки и перк в исходного персонажа. Прибавка к максимуму HP сразу добавляется и к текущему. */
  commit(): { invested: Partial<Record<SkillId, number>>; attrs: Partial<Record<AttributeId, number>>; perk: string | null } {
    const invested: Partial<Record<SkillId, number>> = {};
    for (const s of SKILLS) {
      const n = this.added(s);
      if (n > 0) invested[s] = n;
    }
    const attrs: Partial<Record<AttributeId, number>> = {};
    for (const a of ATTRIBUTES) {
      const n = this.addedAttr(a);
      if (n > 0) attrs[a] = n;
    }
    if (Object.keys(attrs).length > 0) {
      const before = derivedStats(this.source).maxHp;
      this.source.attributes = { ...this.draft.attributes };
      this.source.attrRaised = this.draft.attrRaised;
      this.source.hp += Math.max(0, derivedStats(this.source).maxHp - before);
    }
    this.source.skillInvested = { ...this.draft.skillInvested };
    this.source.unspentSkillPoints = this.draft.unspentSkillPoints;
    const perk = this.perk;
    if (perk) takePerk(this.source, perk);
    return { invested, attrs, perk };
  }
}
