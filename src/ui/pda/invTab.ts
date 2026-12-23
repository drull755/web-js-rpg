/**
 * Вкладка КПК «ИНВ» (spec 7): сверху фильтры, вес и жетоны; слева список предметов,
 * справа карточка выбранного (характеристики, описание, действия) или, если ничего
 * не выбрано, слоты экипировки.
 */
import { t } from '../../core/i18n';
import { derivedStats, radiationCarryPenalty, skillValue } from '../../model/character';
import { conditionRatio, REPAIR_MATERIALS, REPAIR_MINUTES, repairItem, repairPlan, wearable, wearTier, WEAR_PENALTY, wornGear } from '../../model/condition';
import { getItemDef } from '../../model/content';
import {
  canDrop,
  canEquip,
  countItem,
  equip,
  equippedFirst,
  equippedItem,
  modifierName,
  findStack,
  reloadBlocker,
  reloadOutOfCombat,
  removeItem,
  slotOf,
  totalWeight,
  unequip,
  useConsumable,
} from '../../model/inventory';
import { advanceTime, hasGame } from '../../model/game';
import { getPlayer, hasPlayer, notifyPlayerChanged } from '../../model/session';
import { EQUIP_SLOTS, type ConsumableDef, type DamageType, type EquipSlot, type ItemDef, type ItemStack, type Modifier, type WeaponDef } from '../../model/types';
import { log } from '../events';
import { combatUi } from '../combat/state';
import {
  KIND_FILTERS,
  damageName,
  formatWeight,
  kindFilterName,
  matchesFilter,
  rarityName,
  slotName,
  slotShort,
  tf,
  type KindFilter,
} from '../format';
import { addItemIcon, itemRow } from '../itemIcon';
import { TermButton, TermList } from '../termkit';
import { charsFit, wrapText } from '../textwrap';
import { FONT_SIZE, METAL, MIN_TOUCH, theme } from '../theme';
import { termText, type TabCtx } from './tab';

const LINE = 18;

/** Прочность в процентах. */
const percent = (s: ItemStack): number => Math.round(conditionRatio(s) * 100);

/** Состояние вкладки между перерисовками. */
export const invState: { filter: KindFilter; selected?: string; confirmDrop: boolean; scroll: number } = {
  filter: 'all',
  scroll: 0,
  selected: undefined,
  confirmDrop: false,
};

/** Вкладку открыли (а не перерисовали): если надетое изношено, показать экипировку, а не прошлую карточку. */
export function invOpened(): void {
  if (!hasPlayer() || !wornGear(getPlayer().inventory).length) return;
  invState.selected = undefined;
  invState.confirmDrop = false;
  invState.scroll = 0;
}

export function buildInvTab(ctx: TabCtx): void {
  const { r, scene } = ctx;
  const p = theme.phosphor;
  if (!hasPlayer()) {
    termText(ctx, r.x, r.y, t('stat.noPlayer'));
    return;
  }
  const { character, inventory } = getPlayer();
  if (invState.selected && !findStack(inventory, invState.selected)) {
    invState.selected = undefined;
    invState.confirmDrop = false;
  }

  // фильтры
  const fw = Math.max(MIN_TOUCH, Math.min(64, Math.floor((r.w * 0.55) / KIND_FILTERS.length) - 4));
  KIND_FILTERS.forEach((f, i) => {
    ctx
      .own(
        new TermButton(scene, r.x + i * (fw + 4), r.y, fw, MIN_TOUCH - 6, kindFilterName(f), () => {
          if (invState.filter !== f) invState.scroll = 0;
          invState.filter = f;
          ctx.redraw();
        }),
      )
      .setSelected(invState.filter === f);
  });
  // вес и жетоны
  const w = totalWeight(inventory);
  const max = derivedStats(character).carryWeight;
  const over = w > max;
  termText(ctx, r.x + r.w, r.y + 2, tf('inv.weight', { w: formatWeight(w), max }) + (over ? `  ${t('inv.overloaded')}` : ''), {
    color: over ? METAL.warning.css : p.bright.css,
  }).setOrigin(1, 0);
  const money = termText(ctx, r.x + r.w, r.y + 2 + LINE, tf('inv.money', { n: inventory.money })).setOrigin(1, 0);
  // облучение отнимает силу, а с ней и вес: говорим, куда делись килограммы
  const lost = radiationCarryPenalty(character, inventory);
  if (lost > 0) {
    termText(ctx, r.x + r.w - money.width - 16, r.y + 2 + LINE, tf('inv.radWeight', { n: lost }), { color: METAL.warning.css }).setOrigin(1, 0);
  }

  // список
  const top = r.y + MIN_TOUCH + 2;
  const bodyH = r.y + r.h - top;
  const listW = Math.floor(r.w * 0.46);
  const shown = equippedFirst(inventory, inventory.items.filter((s) => matchesFilter(getItemDef(s.defId).kind, invState.filter)));
  const worn = wornGear(inventory);
  const list = ctx.own(
    new TermList(scene, r.x, top, listW, bodyH, MIN_TOUCH - 4, (i) => {
      const st = shown[i];
      if (!st) return;
      invState.selected = invState.selected === st.uid ? undefined : st.uid;
      invState.confirmDrop = false;
      ctx.redraw();
    }),
  );
  list.setRows(
    shown.length === 0
      ? [{ text: t('cont.empty'), dim: true }]
      : shown.map((s) => {
          const def = getItemDef(s.defId);
          const slot = slotOf(inventory, s.uid);
          return {
            ...itemRow(scene, def, def.name),
            right: `${wearTier(s) === 'good' ? '' : `${percent(s)}% `}${slot ? `[${slotShort(slot)}]` : ''}${s.count > 1 ? ` ×${s.count}` : ''}`.trim(),
            bright: !!slot,
            warn: worn.includes(s),
          };
        }),
  );
  // вкладка пересоздаётся на каждый тап: список остаётся там, где его оставил палец
  list.keepScroll(invState.scroll, (v) => (invState.scroll = v));
  list.setSelected(shown.findIndex((s) => s.uid === invState.selected), false);

  const card = { x: r.x + listW + 14, y: top, w: r.w - listW - 14, h: bodyH };
  ctx.own(scene.add.rectangle(card.x - 7, top, 1, bodyH, p.dark.num).setOrigin(0.5, 0));
  const stack = invState.selected ? findStack(inventory, invState.selected) : undefined;
  if (stack) buildCard(ctx, card, stack);
  else buildEquipment(ctx, card);
}

function buildEquipment(ctx: TabCtx, r: { x: number; y: number; w: number; h: number }): void {
  const p = theme.phosphor;
  const { inventory } = getPlayer();
  termText(ctx, r.x, r.y, t('inv.equipment'), { color: p.dim.css });
  const chars = charsFit(r.w, FONT_SIZE.body);
  const labelW = Math.max(...EQUIP_SLOTS.map((s) => slotName(s).length)) + 1;
  const worn = wornGear(inventory);
  const lines = EQUIP_SLOTS.map((s) => {
    const st = equippedItem(inventory, s);
    const name = st ? getItemDef(st.defId).name : t('inv.slotEmpty');
    const tail = st
      ? `${st.count > 1 ? ` ×${st.count}` : ''}${worn.includes(st) ? ` ${percent(st)}%` : ''}${s === inventory.activeWeapon ? ` ${t('inv.active')}` : ''}`
      : '';
    // Длинное имя уступает место прочности и пометке.
    const room = chars - labelW - tail.length;
    return `${slotName(s).padEnd(labelW)}${name.length > room ? `${name.slice(0, room - 1)}…` : name}${tail}`;
  });
  const rowH = Math.min(26, Math.floor((r.h - LINE * 2 - 8) / EQUIP_SLOTS.length));
  lines.forEach((line, i) => {
    const s = EQUIP_SLOTS[i] as EquipSlot;
    const st = equippedItem(inventory, s);
    termText(ctx, r.x, r.y + LINE + 6 + i * rowH, line, {
      color: st && worn.includes(st) ? METAL.warning.css : st ? p.bright.css : p.dim.css,
    });
  });
  termText(ctx, r.x, r.y + r.h - LINE, t('inv.hint'), { color: p.dim.css });
}

/** Строки характеристик предмета для карточки. */
/** Особые свойства оружия одной строкой. */
function traitText(d: WeaponDef): string {
  const p: string[] = [];
  if (d.placed) p.push(t(d.placed === 'mine' ? 'inv.stat.mine' : 'inv.stat.charge'));
  if (d.area) p.push(tf(d.area.shape === 'blast' ? 'inv.stat.blast' : d.area.shape === 'cone' ? 'inv.stat.cone' : 'inv.stat.line', { n: d.area.size }));
  if (d.cloud) p.push(tf('inv.stat.cloud', { r: d.cloud.radius, n: d.cloud.turns }));
  if (d.chain) p.push(tf('inv.stat.chain', { n: d.chain }));
  if (d.machineOnly) p.push(t('inv.stat.machineOnly'));
  if (d.machineMult) p.push(tf('inv.stat.machineMult', { n: d.machineMult }));
  if (d.machineStun) p.push(d.machineStun === 'all' ? t('inv.stat.machineOff') : tf('inv.stat.machineStun', { n: d.machineStun }));
  if (d.blind) p.push(tf('inv.stat.blind', { n: d.blind.per }));
  if (d.silent) p.push(t('inv.stat.silent'));
  if (d.critBonus) p.push(tf('inv.stat.crit', { n: d.critBonus }));
  if (d.pierce) p.push(tf('inv.stat.pierce', { n: d.pierce }));
  if (d.knockback) p.push(tf('inv.stat.knockback', { n: d.knockback }));
  return p.join('  ');
}

const modText = (mods: readonly Modifier[]): string =>
  mods.map((m) => `${modifierName(m.target)} ${m.add >= 0 ? '+' : ''}${m.add}`).join(', ');
const resistText = (r: Partial<Record<DamageType, number>>): string =>
  Object.entries(r).map(([k, v]) => `${damageName(k as DamageType)} ${Math.round((v ?? 0) * 100)}%`).join(' ');

/** Действие расходника: что снимает, что даёт и на сколько ходов. */
function effectTexts(d: ConsumableDef): string[] {
  const p: string[] = [];
  for (const e of d.effects) {
    for (const c of e.cure ?? []) p.push(t(`inv.stat.cure.${c}`));
    if (e.radiation) p.push(tf('inv.stat.radNow', { n: e.radiation > 0 ? `+${e.radiation}` : e.radiation }));
    if (e.restoreAp) p.push(t('inv.stat.restoreAp'));
    const timed: string[] = [];
    if (e.modifiers) timed.push(modText(e.modifiers));
    if (e.threshold) timed.push(tf('inv.stat.threshold', { n: e.threshold }));
    if (e.resist) timed.push(tf('inv.stat.resist', { list: resistText(e.resist) }));
    if (e.radResist) timed.push(tf('inv.stat.rad', { n: Math.round(e.radResist * 100) }));
    if (e.slowImmune) timed.push(t('inv.stat.warm'));
    if (timed.length) p.push(timed.join(', ') + (e.durationTurns ? tf('inv.stat.duration', { n: e.durationTurns }) : ''));
  }
  if (d.addiction) p.push(tf('inv.stat.addiction', { n: Math.round(d.addiction * 100) }));
  if (d.oncePerCombat) p.push(t('inv.stat.once'));
  return p;
}

/** Состояние, чем оно грозит и что даст ремонт своими руками. Одноразовое не изнашивается — строк нет. */
function conditionLines(st: ItemStack): string[] {
  const def = wearable(st);
  if (!def) return [];
  const pen = WEAR_PENALTY[wearTier(st)];
  const parts = [tf('inv.stat.condition', { p: percent(st) })];
  const off = (v: number): number => Math.round((1 - v) * 100);
  if (def.kind === 'weapon') {
    if (pen.damage < 1) parts.push(tf('inv.stat.wearWeapon', { n: off(pen.damage) }));
    if (pen.misfire > 0 && def.magazine > 0) parts.push(tf('inv.stat.wearMisfire', { n: Math.round(pen.misfire * 100) }));
  } else if (pen.armor < 1) parts.push(tf('inv.stat.wearArmor', { n: off(pen.armor) }));
  const out = [parts.join('  ')];
  const { character, inventory } = getPlayer();
  const plan = repairPlan(inventory, st, skillValue(character, 'repair'));
  const item = plan ? getItemDef(plan.material).name : '';
  if (plan?.blocked === 'inv.repair.noMaterial') out.push(tf('inv.repair.need', { item }));
  if (plan && !plan.blocked) out.push(tf('inv.repair.plan', { item, n: plan.units, have: countItem(inventory, plan.material), p: Math.round((plan.to / def.maxCondition) * 100) }));
  return out;
}

function statLines(def: ItemDef, st: ItemStack): string[] {
  const out: string[] = [];
  const inv = getPlayer().inventory;
  switch (def.kind) {
    case 'weapon':
      out.push(
        `${tf('inv.stat.damage', { min: def.damage.min, max: def.damage.max, ap: def.apCost, range: def.range })} ${damageName(def.damageType)}`,
      );
      out.push(
        tf('inv.stat.weapon2', {
          acc: def.accuracy > 0 ? `+${def.accuracy}` : def.accuracy,
          str: def.strRequired,
          twoHanded: def.twoHanded ? t('inv.stat.twoHanded') : '',
        }),
      );
      {
        const special = traitText(def);
        if (special) out.push(special);
      }
      if (def.magazine > 0) {
        const ammo = def.ammo ? `${getItemDef(def.ammo).name}: ${countItem(inv, def.ammo)}` : '';
        out.push(tf('inv.stat.magazine', { loaded: st.loaded ?? 0, mag: def.magazine, ammo }));
      }
      out.push(...conditionLines(st));
      break;
    case 'armor': {
      out.push(tf('inv.stat.armor', { th: def.threshold, stealth: def.stealthPenalty }));
      const res = Object.entries(def.resist)
        .filter(([, v]) => v)
        .map(([k, v]) => `${damageName(k as DamageType)} ${Math.round((v ?? 0) * 100)}%`);
      if (res.length) out.push(tf('inv.stat.resist', { list: res.join(' ') }));
      if (def.modifiers) out.push(modText(def.modifiers));
      if (def.swampModifiers) out.push(tf('inv.stat.swamp', { list: modText(def.swampModifiers) }));
      if (def.stormSight !== undefined) out.push(tf('inv.stat.storm', { n: def.stormSight }));
      if (def.radResist) out.push(tf('inv.stat.rad', { n: Math.round(def.radResist * 100) }));
      if (def.slowImmune) out.push(t('inv.stat.warm'));
      out.push(...conditionLines(st));
      break;
    }
    case 'consumable': {
      const heal = def.effects.reduce((s, e) => s + (e.heal ?? 0), 0);
      const parts: string[] = [];
      if (heal) parts.push(tf('inv.stat.heal', { n: heal }));
      parts.push(tf('inv.stat.ap', { n: def.apCost }));
      out.push(parts.join('  '));
      const what = effectTexts(def);
      if (what.length) out.push(what.join('  '));
      break;
    }
    default:
      for (const m of REPAIR_MATERIALS) if (m === def.id) out.push(t(`inv.repair.use.${m}`));
      break;
  }
  out.push(
    `${tf('inv.stat.common', { w: formatWeight(def.weight), v: def.value, count: st.count })}  ${rarityName(def.rarity)}`.replace(
      /\s+×1\s/,
      '  ',
    ),
  );
  return out;
}

interface CardAction {
  label: string;
  /** Короткая подпись, если полная не влезает в кнопку. */
  short?: string;
  run: () => void;
  enabled?: boolean;
}

function buildCard(ctx: TabCtx, r: { x: number; y: number; w: number; h: number }, st: ItemStack): void {
  const { scene } = ctx;
  const p = theme.phosphor;
  const { character, inventory } = getPlayer();
  const def = getItemDef(st.defId);
  const chars = charsFit(r.w - 4, FONT_SIZE.body);
  const slot = slotOf(inventory, st.uid);

  // заголовок и закрытие карточки; иконка предмета слева от названия и типа
  const closeW = MIN_TOUCH;
  const icon = addItemIcon(scene, r.x + 16, r.y + 16, def, 32);
  if (icon) ctx.own(icon);
  const tx = icon ? r.x + 40 : r.x;
  termText(ctx, tx, r.y + 2, def.name.slice(0, charsFit(r.w - closeW - 8 - (tx - r.x), FONT_SIZE.body)), {
    color: slot && wearTier(st) !== 'good' ? METAL.warning.css : p.bright.css,
    fontStyle: 'bold',
  });
  ctx.own(
    new TermButton(scene, r.x + r.w - closeW, r.y, closeW, 28, '×', () => {
      invState.selected = undefined;
      invState.confirmDrop = false;
      ctx.redraw();
    }),
  );
  let y = r.y + LINE + 4;
  const kindLine = `${t(`inv.kind.${def.kind}`)}${slot ? `  ${tf('inv.equippedIn', { slot: slotName(slot) })}` : ''}`;
  termText(ctx, tx, y, kindLine, { color: slot ? p.bright.css : p.dim.css });
  y += LINE;
  if (icon) y = Math.max(y, r.y + 36);

  // действия
  const actions: CardAction[] = [];
  let reason: string | null = null;
  const doEquip = (s: EquipSlot) => {
    equip(inventory, st.uid, s);
    log(tf('inv.log.equip', { item: def.name }));
    notifyPlayerChanged();
  };
  const slotAction = (s: EquipSlot, label: string): CardAction => {
    const why = canEquip(character, inventory, st.uid, s);
    if (why && !reason) reason = why;
    return { label, run: () => doEquip(s), enabled: why === null };
  };

  if (invState.confirmDrop) {
    actions.push(
      { label: t('inv.btn.dropOne'), run: () => drop(1) },
      { label: tf('inv.btn.dropAll', { n: st.count }), run: () => drop(st.count) },
      {
        label: t('inv.btn.cancel'),
        run: () => {
          invState.confirmDrop = false;
          ctx.redraw();
        },
      },
    );
  } else {
    if (slot && def.kind === 'weapon' && def.magazine > 0 && def.ammo && !combatUi.active) {
      const why = reloadBlocker(inventory, st);
      actions.push({
        label: t('inv.btn.reload'),
        short: t('inv.btn.reloadShort'),
        enabled: why === null,
        run: () => {
          log(reloadOutOfCombat(inventory, st));
          notifyPlayerChanged();
        },
      });
    }
    if (slot) {
      actions.push({
        label: t('inv.btn.unequip'),
        run: () => {
          unequip(inventory, slot);
          log(tf('inv.log.unequip', { item: def.name }));
          notifyPlayerChanged();
        },
      });
    } else if (def.kind === 'weapon' && def.skill === 'explosives') {
      actions.push(slotAction('weapon1', t('inv.btn.slot1')));
      for (const b of ['belt1', 'belt2', 'belt3'] as const) actions.push(slotAction(b, t(`inv.btn.${b}`)));
    } else if (def.kind === 'weapon') {
      actions.push(slotAction('weapon1', t('inv.btn.slot1')), slotAction('weapon2', t('inv.btn.slot2')));
    } else if (def.kind === 'armor') {
      actions.push(slotAction(def.slot, t('inv.btn.equip')));
    }
    if (def.kind === 'consumable') {
      actions.unshift({
        label: t('inv.btn.use'),
        short: t('inv.btn.useShort'),
        run: () => {
          useConsumable(character, inventory, st.uid).forEach((line) => log(line));
          notifyPlayerChanged();
        },
      });
      if (!slot) for (const b of ['belt1', 'belt2', 'belt3'] as const) actions.push(slotAction(b, t(`inv.btn.${b}`)));
    }
    const plan = repairPlan(inventory, st, skillValue(character, 'repair'));
    if (plan && plan.blocked !== 'inv.repair.full' && !combatUi.active) {
      if (plan.blocked && plan.blocked !== 'inv.repair.noMaterial' && !reason && wearTier(st) !== 'good') reason = t(plan.blocked);
      actions.push({
        label: t('inv.btn.repair'),
        short: t('inv.btn.repairShort'),
        enabled: plan.blocked === null,
        run: () => {
          const done = repairItem(inventory, st, skillValue(character, 'repair'));
          if (!done) return;
          if (hasGame()) advanceTime(done.units * REPAIR_MINUTES);
          log(tf('inv.log.repair', { item: def.name, p: percent(st), with: getItemDef(done.material).name, n: done.units }));
          notifyPlayerChanged();
        },
      });
    }
    const dropWhy = canDrop(inventory, st.uid);
    actions.push({
      label: t('inv.btn.drop'),
      short: t('inv.btn.dropShort'),
      enabled: dropWhy === null,
      run: () => {
        if (st.count > 1) {
          invState.confirmDrop = true;
          ctx.redraw();
        } else drop(1);
      },
    });
    if (dropWhy && def.kind === 'quest') reason = dropWhy;
  }

  function drop(n: number): void {
    const name = def.name + (n > 1 ? ` ×${n}` : '');
    if (removeItem(inventory, st.uid, n)) {
      log(tf('inv.log.drop', { item: name }));
      invState.confirmDrop = false;
      notifyPlayerChanged();
    }
  }

  const btnH = MIN_TOUCH;
  const btnY = r.y + r.h - btnH;
  const reasonY = btnY - LINE - 4;
  const textBottom = reason && !invState.confirmDrop ? reasonY : btnY - 4;
  // характеристики и описание — сколько влезет до причины отказа
  const stats = statLines(def, st).flatMap((s) => wrapText(s, chars));
  const text = def.kind === 'note' && 'text' in def && def.text ? def.text : def.description;
  const room = Math.max(0, Math.floor((textBottom - y) / LINE));
  const statShown = stats.slice(0, room);
  termText(ctx, r.x, y, statShown.join('\n'));
  y += statShown.length * LINE + 2;
  const descRoom = Math.max(0, Math.floor((textBottom - y) / LINE));
  if (invState.confirmDrop) {
    termText(ctx, r.x, y, t('inv.dropConfirm'), { color: p.bright.css });
  } else if (descRoom > 0) {
    const desc = wrapText(text, chars);
    const shown = desc.slice(0, descRoom);
    if (desc.length > descRoom && shown.length) shown[shown.length - 1] = `${(shown[shown.length - 1] ?? '').slice(0, chars - 1)}…`;
    termText(ctx, r.x, y, shown.join('\n'), { color: p.dim.css });
  }
  if (reason && !invState.confirmDrop) {
    termText(ctx, r.x, reasonY, `> ${reason}`.slice(0, chars), { color: METAL.warning.css });
  }

  const n = actions.length;
  const gap = 4;
  const bw = Math.floor((r.w - gap * (n - 1)) / n);
  const fits = (label: string) => charsFit(bw - 6, FONT_SIZE.body) >= label.length;
  actions.forEach((a, i) => {
    const label = fits(a.label) || !a.short ? a.label : a.short;
    ctx
      .own(new TermButton(scene, r.x + i * (bw + gap), btnY, bw, btnH, label, a.run))
      .setEnabled(a.enabled ?? true);
  });
}
