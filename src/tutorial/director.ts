/**
 * Режиссёр туториала: какие подсказки показать и когда. Чистая логика без Phaser — сцена
 * TutorialScene переводит события игры в TutorialEvent, спрашивает `pick(context)` и рисует плашку.
 *
 * Каждая подсказка показывается один раз (флаг `tut:seen:<id>`), в своём контексте (карта, бой,
 * диалог, контейнер…) и только пока актуальна: устаревшие (Расти уже встречен, обрез надет) молча
 * выпадают из очереди. Сценарные подсказки (квест tut_basics) — только если обучение не пропущено.
 */
import type { FlagValue } from '../model/game';
import {
  FLAG,
  MENTOR,
  START_LOCATION,
  TRADER,
  TUT_QUEST,
  TUT_RAT_GROUP,
  TUT_SHED_CONTAINER,
  TUT_TOOLBOX,
  TUT_WEAPON,
} from './state';

/** Где сейчас игрок (что открыто сверху). */
export type HintContext = 'map' | 'combat' | 'dialogue' | 'container' | 'pda' | 'trade' | 'world' | 'levelup';

/** На что указывает подсказка. Текст ищется среди объектов сцены (кнопки HUD, вкладки, подписи). */
export type HintTarget =
  | { kind: 'npc'; id: string }
  | { kind: 'exit' }
  | { kind: 'enemy'; group: string }
  | { kind: 'container'; id: string }
  /** Объект сцены `scene` с текстом по ключу i18n `key` или с названием предмета `item` (вхождение). */
  | { kind: 'text'; scene: string; key?: string; item?: string }
  /** Подпись локации на глобальной карте. */
  | { kind: 'worldLoc'; id: string };

export interface HintDef {
  id: string;
  context: HintContext;
  target?: HintTarget;
  /** Сценарная (квест tut_basics): не показывается, если обучение пропущено. */
  scenario?: boolean;
}

const HINT_LIST: HintDef[] = [
  { id: 'walk', context: 'map', scenario: true },
  { id: 'talk_rusty', context: 'map', scenario: true, target: { kind: 'npc', id: MENTOR } },
  { id: 'shed', context: 'map', scenario: true, target: { kind: 'container', id: TUT_SHED_CONTAINER } },
  { id: 'container', context: 'container', target: { kind: 'text', scene: 'Container', key: 'cont.takeAll' } },
  { id: 'overload', context: 'map', target: { kind: 'text', scene: 'UI', key: 'hud.overload' } },
  { id: 'equip', context: 'map', target: { kind: 'text', scene: 'UI', key: 'hud.inv' } },
  { id: 'equip_inv', context: 'pda', target: { kind: 'text', scene: 'Pda', item: TUT_WEAPON } },
  { id: 'deliver', context: 'map', scenario: true, target: { kind: 'npc', id: MENTOR } },
  { id: 'rat', context: 'map', scenario: true, target: { kind: 'enemy', group: TUT_RAT_GROUP } },
  { id: 'combat_ap', context: 'combat', target: { kind: 'text', scene: 'UI', key: 'hud.ap' } },
  { id: 'combat_reload', context: 'combat', target: { kind: 'text', scene: 'UI', key: 'combat.reload' } },
  { id: 'combat_attack', context: 'combat', target: { kind: 'text', scene: 'UI', key: 'combat.fire' } },
  { id: 'combat_end', context: 'combat', target: { kind: 'text', scene: 'UI', key: 'combat.endTurn' } },
  { id: 'combat_cover', context: 'combat', target: { kind: 'text', scene: 'UI', key: 'combat.crouch' } },
  { id: 'report', context: 'map', scenario: true, target: { kind: 'npc', id: MENTOR } },
  { id: 'checks', context: 'dialogue' },
  { id: 'reward', context: 'map', target: { kind: 'text', scene: 'UI', key: 'hud.journal' } },
  { id: 'levelup', context: 'map', target: { kind: 'text', scene: 'UI', key: 'hud.char' } },
  { id: 'trader', context: 'map', scenario: true, target: { kind: 'npc', id: TRADER } },
  { id: 'trade', context: 'trade' },
  { id: 'exit', context: 'map', scenario: true, target: { kind: 'exit' } },
  { id: 'world', context: 'world' },
  { id: 'world_hub', context: 'world', target: { kind: 'worldLoc', id: 'hub_well' } },
];

export const HINTS: Readonly<Record<string, HintDef>> = Object.fromEntries(HINT_LIST.map((h) => [h.id, h]));
export const HINT_IDS: readonly string[] = HINT_LIST.map((h) => h.id);

export type QuestStatus = 'none' | 'active' | 'completed' | 'failed';

/** Что режиссёр знает об игре (в игре — флаги, квесты, инвентарь; в тестах — подделка). */
export interface TutorialEnv {
  flag(name: string): FlagValue | undefined;
  setFlag(name: string, value: FlagValue | undefined): void;
  questStatus(id: string): QuestStatus;
  questStage(id: string): string | undefined;
  /** Подсказки включены (настройка и флаг сохранения). */
  hintsVisible(): boolean;
  hasItem(id: string): boolean;
  equipped(id: string): boolean;
  /** В руках огнестрел с пустым магазином. */
  weaponEmpty(): boolean;
  currentLocation(): string | undefined;
}

export type TutorialEvent =
  | { type: 'mapReady' }
  | { type: 'dialogueEnded'; npcId?: string }
  | { type: 'dialogueView'; hasCheck: boolean }
  | { type: 'containerOpened'; id?: string }
  | { type: 'containerClosed' }
  | { type: 'pdaOpened'; tab?: string }
  | { type: 'tradeOpened' }
  | { type: 'inventoryChanged' }
  | { type: 'overloaded' }
  | { type: 'combatStart' }
  | { type: 'targetSelected' }
  | { type: 'playerTurn'; ap: number; maxAp: number }
  | { type: 'round'; round: number }
  | { type: 'questChanged' }
  | { type: 'levelUp' }
  | { type: 'worldMap' };

export class TutorialDirector {
  private queue: string[] = [];

  constructor(private readonly env: TutorialEnv) {}

  /** Обучение пропущено ответом Расти. */
  get skipped(): boolean {
    return !!this.env.flag(FLAG.skip);
  }

  seen(id: string): boolean {
    return !!this.env.flag(FLAG.seen(id));
  }

  /** Подсказки в очереди (для тестов и отладки). */
  pending(): readonly string[] {
    return this.queue;
  }

  private stage(): string | undefined {
    return this.env.questStatus(TUT_QUEST) === 'active' ? this.env.questStage(TUT_QUEST) : undefined;
  }

  private inStart(): boolean {
    return this.env.currentLocation() === START_LOCATION;
  }

  /** Подсказка ещё имеет смысл (иначе выпадает из очереди без показа). */
  relevant(id: string): boolean {
    const def = HINTS[id];
    if (!def || this.seen(id) || !this.env.hintsVisible()) return false;
    if (def.scenario && this.skipped) return false;
    const status = this.env.questStatus(TUT_QUEST);
    const stage = this.stage();
    switch (id) {
      case 'walk':
      case 'talk_rusty':
        return status === 'none' && this.inStart();
      case 'shed':
        return stage === 'shed' && !this.env.hasItem(TUT_TOOLBOX) && this.inStart();
      case 'deliver':
        return stage === 'shed' && this.env.hasItem(TUT_TOOLBOX) && this.inStart();
      case 'rat':
        return stage === 'fight' && this.inStart();
      case 'report':
        return stage === 'report' && this.inStart();
      case 'combat_reload':
        return this.env.weaponEmpty();
      case 'equip':
      case 'equip_inv':
        return this.env.hasItem(TUT_WEAPON) && !this.env.equipped(TUT_WEAPON);
      case 'trader':
      case 'exit':
        return status === 'completed' && this.inStart() && !this.env.flag(FLAG.left);
      default:
        return true;
    }
  }

  /** Поставить подсказку в очередь (если актуальна и ещё не там). */
  request(id: string): void {
    if (!this.queue.includes(id) && this.relevant(id)) this.queue.push(id);
  }

  /** Сценарные подсказки по текущему шагу квеста (вход на карту, конец разговора, смена стадии). */
  private scenario(): void {
    if (this.skipped || !this.inStart()) return;
    const status = this.env.questStatus(TUT_QUEST);
    if (status === 'none') {
      this.request('walk');
      this.request('talk_rusty');
      return;
    }
    if (status === 'completed') {
      this.request('trader');
      this.request('exit');
      return;
    }
    const stage = this.stage();
    if (stage === 'shed') this.request(this.env.hasItem(TUT_TOOLBOX) ? 'deliver' : 'shed');
    else if (stage === 'fight') this.request('rat');
    else if (stage === 'report') this.request('report');
  }

  on(ev: TutorialEvent): void {
    switch (ev.type) {
      case 'mapReady':
      case 'dialogueEnded':
        this.scenario();
        this.request('equip');
        break;
      case 'questChanged':
        if (this.env.questStatus(TUT_QUEST) === 'completed') this.request('reward');
        this.scenario();
        break;
      case 'dialogueView':
        if (ev.hasCheck) this.request('checks');
        break;
      case 'containerOpened':
        this.request('container');
        break;
      case 'containerClosed':
      case 'inventoryChanged':
        this.request('equip');
        this.scenario();
        break;
      case 'pdaOpened':
        if (ev.tab === 'inv') this.request('equip_inv');
        break;
      case 'tradeOpened':
        this.request('trade');
        break;
      case 'overloaded':
        this.request('overload');
        break;
      case 'combatStart':
        this.request('combat_ap');
        this.request('combat_reload');
        break;
      case 'targetSelected':
        this.request('combat_attack');
        break;
      case 'playerTurn':
        // ОД на исходе, а ход не кончился — пора про «Конец хода».
        if (ev.ap < ev.maxAp && ev.ap * 2 <= ev.maxAp) this.request('combat_end');
        if (this.env.weaponEmpty()) this.request('combat_reload');
        break;
      case 'round':
        // Со второго раунда — про укрытия.
        if (ev.round >= 2) this.request('combat_cover');
        break;
      case 'levelUp':
        this.request('levelup');
        break;
      case 'worldMap':
        if (!this.env.flag(FLAG.left) && this.env.questStatus(TUT_QUEST) !== 'none') this.env.setFlag(FLAG.left, true);
        this.request('world');
        this.request('world_hub');
        break;
    }
  }

  /** Первая актуальная подсказка для контекста; устаревшие выбрасываются. */
  pick(context: HintContext): HintDef | undefined {
    this.queue = this.queue.filter((id) => this.relevant(id));
    const id = this.queue.find((q) => HINTS[q]!.context === context);
    return id ? HINTS[id] : undefined;
  }

  /** Подсказку закрыли тапом: больше не показывать. */
  dismiss(id: string): void {
    this.env.setFlag(FLAG.seen(id), true);
    this.queue = this.queue.filter((q) => q !== id);
  }

  /** Забыть очередь (новая игра, загрузка). */
  reset(): void {
    this.queue = [];
  }

  /**
   * Куда сейчас ведёт обучение — постоянная мягкая рамка на карте (без плашки), пока шаг не сделан.
   * undefined — вести некуда (пропущено, подсказки выключены, не в лагере).
   */
  objective(): HintTarget | undefined {
    if (this.skipped || !this.env.hintsVisible() || !this.inStart()) return undefined;
    const status = this.env.questStatus(TUT_QUEST);
    if (status === 'none') return { kind: 'npc', id: MENTOR };
    if (status === 'completed') return this.env.flag(FLAG.left) ? undefined : { kind: 'exit' };
    switch (this.stage()) {
      case 'shed':
        return this.env.hasItem(TUT_TOOLBOX) ? { kind: 'npc', id: MENTOR } : { kind: 'container', id: TUT_SHED_CONTAINER };
      case 'fight':
        return { kind: 'enemy', group: TUT_RAT_GROUP };
      case 'report':
        return { kind: 'npc', id: MENTOR };
      default:
        return undefined;
    }
  }

  /** Цель — Расти, с которым ещё не говорили (он машет рукой). */
  objectiveIsGreeting(): boolean {
    return !this.skipped && this.env.questStatus(TUT_QUEST) === 'none';
  }

  /** Нужен ли ящик в сарае (стадия shed, ящик с инструментами ещё не взят). */
  needsShed(): boolean {
    return !this.skipped && this.inStart() && this.stage() === 'shed' && !this.env.flag(FLAG.toolbox);
  }

  /** Нужна ли учебная крыса (стадия fight). */
  needsRat(): boolean {
    return !this.skipped && this.inStart() && this.stage() === 'fight';
  }
}
