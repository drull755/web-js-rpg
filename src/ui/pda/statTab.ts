/**
 * Вкладка КПК «СТАТ» (spec 5): имя, уровень, опыт, атрибуты, производные, 13 навыков
 * (профильные со звёздочкой), черты. Если есть свободные очки навыков — режим распределения
 * с кнопками «+».
 */
import { t } from '../../core/i18n';
import { canInvestSkillPoint, derivedStats, effectiveAttributes, investSkillPoint, skillValue, xpForLevel } from '../../model/character';
import { findItemDef, getTrait } from '../../model/content';
import { inWithdrawal, RAD_MAX, radiationModifiers } from '../../model/effects';
import { getGame, getRep, hasGame } from '../../model/game';
import { modifierName, totalWeight } from '../../model/inventory';
import { getPlayer, hasPlayer, notifyPlayerChanged } from '../../model/session';
import { ATTRIBUTES, SKILLS, type Character, type DerivedStats, type SkillId } from '../../model/types';
import { PEACE_PRICE, peaceOffered } from '../../npcs/peace';
import { tradeRefused } from '../../npcs/prices';
import { factionName } from '../../quests/engine';
import { log } from '../events';
import { levelUpPending } from '../../model/leveling';
import { openLevelUp } from '../levelup/notify';
import { attrName, derivedShort, dotted, formatWeight, skillName, tf } from '../format';
import { TermButton } from '../termkit';
import { charsFit, wrapText } from '../textwrap';
import { FONT_SIZE, METAL, MIN_TOUCH, theme } from '../theme';
import { termText, type TabCtx } from './tab';

const LINE = 18;
const GAP = 4;

/** Режим вкладки живёт между перерисовками (сцена КПК пересоздаёт вкладку при каждом изменении). */
export const statState = { spending: false, reputation: false };

export function buildStatTab(ctx: TabCtx): void {
  const { r } = ctx;
  const p = theme.phosphor;
  if (!hasPlayer()) {
    termText(ctx, r.x, r.y, t('stat.noPlayer'));
    return;
  }
  const { character: c, inventory } = getPlayer();
  if (c.unspentSkillPoints <= 0) statState.spending = false;
  if (statState.spending) {
    buildSpend(ctx);
    return;
  }
  if (statState.reputation) {
    buildReputation(ctx);
    return;
  }

  // шапка: имя, уровень, опыт; кнопка распределения очков
  const next = xpForLevel(c.level + 1);
  // Есть нераспределённые очки или невыбранный перк — кнопка экрана прокачки (M6).
  const hasPoints = levelUpPending(c);
  const headH = hasPoints ? MIN_TOUCH : LINE;
  termText(ctx, r.x, r.y + headH / 2, tf('stat.header', { name: c.name.toUpperCase(), level: c.level, xp: c.xp, next }), {
    color: p.bright.css,
  }).setOrigin(0, 0.5);
  if (totalWeight(inventory) > derivedStats(c).carryWeight) {
    // предупреждение о перегрузе — в шапке, чтобы не съедать строку у навыков
    termText(ctx, r.x + r.w - (hasPoints ? 236 : 0), r.y + headH / 2, t('inv.overloaded'), { color: METAL.warning.css }).setOrigin(
      1,
      0.5,
    );
  }
  if (hasPoints) {
    const bw = 220;
    ctx.own(
      new TermButton(ctx.scene, r.x + r.w - bw, r.y, bw, MIN_TOUCH, t('levelup.open'), () => openLevelUp(ctx.scene)),
    ).setSelected(true);
  }

  // атрибуты 2 × 3 и производные 2 × 3
  let y = r.y + headH + GAP;
  const eff = effectiveAttributes(c);
  const d = derivedStats(c, inventory);
  const attrW = 17;
  const attrLines = [0, 1].map((col) =>
    ATTRIBUTES.slice(col * 3, col * 3 + 3)
      .map((a) => dotted(attrName(a), eff[a] !== c.attributes[a] ? `${eff[a]}*` : eff[a], attrW))
      .join('\n'),
  );
  const derivedValue: Record<keyof DerivedStats, string> = {
    maxHp: `${c.hp}/${d.maxHp}`,
    ap: String(d.ap),
    carryWeight: `${formatWeight(totalWeight(inventory))}/${d.carryWeight}`,
    initiative: String(d.initiative),
    critChance: `${d.critChance}%`,
    skillPointsPerLevel: String(d.skillPointsPerLevel),
  };
  const keys = Object.keys(derivedValue) as (keyof DerivedStats)[];
  const derW = 15;
  const derLines = [0, 1].map((col) =>
    keys
      .slice(col * 3, col * 3 + 3)
      .map((k) => dotted(derivedShort(k), derivedValue[k], derW))
      .join('\n'),
  );
  const cw = FONT_SIZE.body / 2;
  termText(ctx, r.x, y, t('stat.attrs'), { color: p.dim.css });
  const derX = r.x + (attrW * 2 + 3) * cw + 16;
  termText(ctx, derX, y, t('stat.derived'), { color: p.dim.css });
  y += LINE;
  termText(ctx, r.x, y, attrLines[0] ?? '');
  termText(ctx, r.x + (attrW + 3) * cw, y, attrLines[1] ?? '');
  termText(ctx, derX, y, derLines[0] ?? '');
  termText(ctx, derX + (derW + 3) * cw, y, derLines[1] ?? '');
  y += LINE * 3 + GAP;

  // черты одной строкой
  const traits = c.traits.map((id) => getTrait(id).name).join(', ') || t('stat.noTraits');
  const chars = charsFit(r.w, FONT_SIZE.body);
  const active = conditionList(c);
  // Препараты, облучение и ломка важнее черт: когда они есть, строка показывает их.
  const traitLine = wrapText(active.length ? tf('stat.effectsLine', { list: active.join(', ') }) : tf('stat.traitsLine', { list: traits }), chars)[0] ?? '';
  termText(ctx, r.x, y, traitLine, active.length ? { color: p.bright.css } : undefined);
  y += LINE + GAP;

  // навыки в 3 колонки
  termText(ctx, r.x, y, t('stat.skills'), { color: p.dim.css });
  y += LINE;
  const cols = 3;
  const rows = Math.ceil(SKILLS.length / cols);
  const colChars = Math.floor(charsFit(r.w, FONT_SIZE.body) / cols) - 2;
  for (let col = 0; col < cols; col++) {
    const lines = SKILLS.slice(col * rows, col * rows + rows).map((s) => skillLine(s, colChars));
    termText(ctx, r.x + col * (colChars + 2) * cw, y, lines.join('\n'));
  }
  // В последней колонке навыков меньше, чем строк: свободное место — под репутацию.
  const free = SKILLS.length - (cols - 1) * rows;
  const bx = r.x + (cols - 1) * (colChars + 2) * cw;
  const by = Math.min(y + free * LINE + GAP, r.y + r.h - MIN_TOUCH);
  ctx.own(
    new TermButton(ctx.scene, bx, by, colChars * cw, MIN_TOUCH, t('stat.reputation'), () => {
      statState.reputation = true;
      ctx.redraw();
    }),
  );
}

/** Отношение группировок, с которыми герой уже имел дело, и что оно значит для торговли. */
function buildReputation(ctx: TabCtx): void {
  const { r } = ctx;
  const p = theme.phosphor;
  const bw = 140;
  termText(ctx, r.x, r.y + MIN_TOUCH / 2, t('stat.reputation'), { color: p.bright.css }).setOrigin(0, 0.5);
  ctx.own(
    new TermButton(ctx.scene, r.x + r.w - bw, r.y, bw, MIN_TOUCH, t('stat.back'), () => {
      statState.reputation = false;
      ctx.redraw();
    }),
  );
  let y = r.y + MIN_TOUCH + GAP * 2;
  const list = knownFactions();
  if (!list.length) termText(ctx, r.x, y, t('stat.rep.none'));
  const nameW = 28;
  const cw = FONT_SIZE.body / 2;
  for (const id of list) {
    const rep = getRep(id);
    const refused = tradeRefused(rep);
    const color = refused ? METAL.warning.css : rep > 0 ? p.bright.css : p.main.css;
    termText(ctx, r.x, y, dotted(factionName(id), rep > 0 ? `+${rep}` : rep, nameW), { color });
    termText(ctx, r.x + (nameW + 2) * cw, y, t(refused ? 'stat.rep.refused' : rep < 0 ? 'stat.rep.dearer' : rep > 0 ? 'stat.rep.cheaper' : 'stat.rep.neutral'), { color });
    y += LINE + GAP;
  }
  const hint = list.some(peaceOffered) ? tf('stat.rep.peace', { price: PEACE_PRICE }) : t('stat.rep.hint');
  termText(ctx, r.x, y + GAP, wrapText(hint, charsFit(r.w, FONT_SIZE.body)).join('\n'), { color: p.dim.css });
}

/** Порядок как в тексте игры; незнакомые группировки не показываем, чтобы не раскрывать сюжет. */
const FACTIONS = ['settlers', 'order', 'rust', 'voice', 'woken', 'drifters'];
const knownFactions = (): string[] => (hasGame() ? FACTIONS.filter((id) => getGame().factions[id] !== undefined) : []);

/** Что сейчас действует на героя: препараты с остатком ходов, облучение, зависимость. */
function conditionList(c: Character): string[] {
  const out: string[] = [];
  // Облучение первым: строка одна, и длинный список препаратов не должен его вытеснить.
  const rad = Math.floor(c.radiation ?? 0);
  if (rad > 0) {
    const mods = radiationModifiers(c).map((m) => `${modifierName(m.target)} ${m.add}`).join(', ');
    out.push(tf('stat.radiation', { n: rad, max: RAD_MAX }) + (mods ? ` (${mods})` : ''));
  }
  out.push(...(c.effects ?? []).map((e) => `${findItemDef(e.id)?.name ?? e.id} (${Math.ceil(e.turnsLeft)})`));
  if (c.addictions) out.push(t(inWithdrawal(c) ? 'stat.withdrawal' : 'stat.addiction'));
  return out;
}

function skillLine(s: SkillId, width: number): string {
  const c = getPlayer().character;
  const tag = c.tagSkills.includes(s) ? '*' : ' ';
  return dotted(`${tag}${skillName(s)}`, `${skillValue(c, s)}%`, width);
}

/** Режим распределения очков: сетка навыков 3 × 5 с «+», в свободных ячейках — счётчик и «Готово». */
function buildSpend(ctx: TabCtx): void {
  const { r, scene } = ctx;
  const p = theme.phosphor;
  const c = getPlayer().character;
  const cols = 3;
  const rows = Math.ceil((SKILLS.length + 2) / cols);
  const cellH = Math.max(MIN_TOUCH, Math.min(56, Math.floor(r.h / rows)));
  const colW = Math.floor(r.w / cols);
  const btn = MIN_TOUCH;
  const cw = FONT_SIZE.body / 2;
  const textChars = Math.floor((colW - btn - 16) / cw) - 1;
  const cell = (i: number) => ({ x: r.x + Math.floor(i / rows) * colW, y: r.y + (i % rows) * cellH });

  SKILLS.forEach((s, i) => {
    const { x, y } = cell(i);
    const isTag = c.tagSkills.includes(s);
    termText(ctx, x, y + cellH / 2, dotted(`${isTag ? '*' : ' '}${skillName(s)}`, `${skillValue(c, s)}%`, textChars), {
      color: isTag ? p.bright.css : p.main.css,
    }).setOrigin(0, 0.5);
    ctx
      .own(
        new TermButton(scene, x + colW - btn - 8, y + 3, btn, cellH - 6, '+', () => {
          if (!investSkillPoint(c, s)) return;
          log(tf('stat.log.invest', { skill: skillName(s), value: skillValue(c, s) }));
          notifyPlayerChanged();
        }, FONT_SIZE.large),
      )
      .setEnabled(canInvestSkillPoint(c, s));
  });
  // последние две ячейки последней колонки
  const a = cell(SKILLS.length);
  termText(ctx, a.x, a.y + cellH / 2, tf('stat.spendTitle', { n: c.unspentSkillPoints }).slice(0, Math.floor((colW - 8) / cw)), {
    color: p.bright.css,
  }).setOrigin(0, 0.5);
  const b = cell(SKILLS.length + 1);
  ctx.own(
    new TermButton(scene, b.x, b.y + 3, colW - 8, cellH - 6, t('stat.done'), () => {
      statState.spending = false;
      ctx.redraw();
    }),
  );
}
