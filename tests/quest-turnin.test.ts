/** Сдача квестов: ответ персонажа на «Отдать» и плашка об итоге. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { clearGame, createGameState, getGame, setFlag, setGame } from '../src/model/game';
import { addItem, countItem, emptyInventory } from '../src/model/inventory';
import { setLocale } from '../src/core/i18n';
import { completeObjective, completeQuest, failQuest, getQuestState, manualQuestDefs, notify, pendingDeliveries, pendingReports, questStatus, setQuestStage, startQuest } from '../src/quests';
import { resetRuntimeDefs } from '../src/quests/registry';
import { choose, currentView, deliveryReply, endDialogue, resetStory, startDialogue } from '../src/story';
import { turninFallback } from '../src/quests/turnin';
import { generateBoardQuests, registerQuestDef } from '../src/quests';
import { nextNotice } from '../src/ui/questNotice';

function fresh(): void {
  clearGame();
  resetRuntimeDefs();
  setGame(createGameState({ character: newCharacter('Тест'), inventory: emptyInventory() }, 7));
  resetStory();
  while (nextNotice());
}
const texts = () => currentView()!.choices.map((c) => c.text);
/** То же, что делают строки «Отдать» и отчёта в окне диалога. */
function handOver(npc: string) {
  const ids = [...pendingDeliveries(npc), ...pendingReports(npc)].map((d) => d.questId);
  notify({ type: 'talk', npcId: npc });
  return deliveryReply(ids, turninFallback);
}

beforeEach(fresh);
afterEach(() => {
  endDialogue();
  setLocale('ru');
});

describe('ответ на сдачу', () => {
  it('Мила отвечает на медальон, старый вопрос пропадает, потом можно спросить, как она', () => {
    startQuest('q_missing_scav');
    addItem(getGame().player.inventory, 'filin_locket', 1);
    setQuestStage('q_missing_scav', 'return_dead');
    startDialogue('generic_villager', 'villager_mila');
    expect(texts().join()).toContain('Про Филина');
    const v = handOver('villager_mila');
    expect(v.lines.join(' ')).toContain('Он его никогда не снимал');
    expect(getQuestState('q_missing_scav')?.outcome).toBe('dead');
    expect(texts().join()).not.toContain('Про Филина');
    choose(v.choices.find((c) => c.text === 'Как ты?')!.index);
    expect(currentView()!.lines.join(' ')).toContain('Стираю');
  });

  it.each([
    ['q_missing_scav', 'return_alive', 'generic_villager', 'villager_mila', 'Живой, дурень', 'Про Филина'],
    ['q_rat_nest', 'return', 'generic_villager', 'villager_bors', 'забыл, как это', 'Как там крысы'],
    ['side_gleb_crops', 'report_filter', 'farmer_gleb', 'farmer_gleb', 'Уголь', 'Как ручей'],
    ['side_gleb_crops', 'report_channel', 'farmer_gleb', 'farmer_gleb', 'реку', 'Как ручей'],
    ['side_gleb_crops', 'report_beetles', 'farmer_gleb', 'farmer_gleb', 'Перебиты', 'Как ручей'],
  ])('отчёт: %s, %s', (quest, stage, knot, npc, line, stale) => {
    startQuest(quest);
    startDialogue(knot, npc);
    expect(texts().join()).toContain(stale);
    endDialogue();
    setQuestStage(quest, stage);
    startDialogue(knot, npc);
    expect(texts().join(), 'старый вопрос уже не к месту').not.toContain(stale);
    notify({ type: 'talk', npcId: npc, deliver: false });
    expect(questStatus(quest), 'без отчёта не закрывается').toBe('active');
    expect(handOver(npc).lines.join(' ')).toContain(line);
    expect(questStatus(quest)).toBe('completed');
  });

  it.each([
    ['mentor_rusty', 'mentor_rusty', { q_water_pump_outcome: 'garage' }, 'q_water_pump', 'Насос снова качает', 'Песка почти нет'],
    ['mentor_rusty', 'mentor_rusty', { q_water_pump_outcome: 'rust_deal' }, 'q_water_pump', 'Насос снова качает', 'Ржавым теперь капает'],
    ['generic_villager', 'villager_bors', { q_water_pump_outcome: 'repaired' }, 'q_water_pump', 'Насос качает', 'Руками'],
    ['barkeep_zoya', 'barkeep_zoya', { side_zoya_still_outcome: 'brewed' }, 'side_zoya_still', 'Самогон готов', 'Горит синим'],
    ['ch3_kos', 'ch3_kos', { ch3_kos_ambush_down: true }, undefined, 'меня дождались', 'Улавливаешь разницу'],
    ['ch3_dockmaster_gus', 'ch3_dockmaster_gus', { ch3_barge_log: true }, undefined, 'журнал «Надежды»', 'закрывает уши'],
  ] as const)('%s (%s) откликается на развязку', (knot, npc, flags, quest, option, line) => {
    setFlag('tut:skip', true); // иначе Расти сначала предложит обучение
    if (quest) completeQuest(quest, Object.values(flags)[0] as string);
    for (const [k, v] of Object.entries(flags)) setFlag(k, v);
    const v = startDialogue(knot, npc);
    choose(v.choices.find((c) => c.text.includes(option))!.index);
    expect(currentView()!.lines.join(' ')).toContain(line);
    expect(currentView()!.ended).toBe(false);
  });

  it('Гусь: любой из трёх ответов возвращает в разговор', () => {
    for (const n of [0, 1, 2]) {
      fresh();
      setFlag('ch3_barge_log', true);
      const v = startDialogue('ch3_dockmaster_gus', 'ch3_dockmaster_gus');
      const three = choose(v.choices.find((c) => c.text.includes('журнал'))!.index);
      expect(three.choices).toHaveLength(3);
      choose(three.choices[n]!.index);
      expect(texts().join()).toContain('Пойду');
    }
  });

  it('задания с доски: у зачистки и поиска свой ответ для каждого исхода', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 60 && seen.size < 3; seed++) {
      fresh();
      for (const def of generateBoardQuests(seed, 1, 6, { templates: ['clear', 'missing'] })) {
        const kind = def.procedural?.template;
        if (kind !== 'clear' && kind !== 'missing') continue;
        for (const stage of def.stages.filter((s) => s.objectives.some((o) => o.type === 'talk' && o.report))) {
          fresh();
          registerQuestDef(def);
          startQuest(def.id);
          setQuestStage(def.id, stage.id);
          startDialogue('generic_villager', def.giver!);
          seen.add(handOver(def.giver!).lines[0]!);
          expect(questStatus(def.id)).toBe('completed');
        }
      }
    }
    expect(seen.size).toBe(3);
  });

  it.each(['ru', 'en'] as const)('у каждой доставки в сюжетных и побочных квестах есть свой ответ (%s)', (locale) => {
    setLocale(locale);
    resetStory();
    startDialogue('generic_villager', 'villager_bors');
    const ids = manualQuestDefs()
      .filter((d) => d.stages.some((s) => s.objectives.some((o) => (o.type === 'fetch' && o.deliverTo) || (o.type === 'talk' && o.report))))
      .map((d) => d.id);
    expect(ids.length).toBeGreaterThanOrEqual(8);
    for (const id of ids) expect(deliveryReply([id], () => 'ЗАПАС').lines, id).not.toContain('ЗАПАС');
  });

  it.each([['install', 'пусть кружку моет'], ['install_rust', 'Ржавые ещё спросят']])('Борс различает, откуда запчасти: %s', (stage, line) => {
    startQuest('q_water_pump');
    addItem(getGame().player.inventory, 'pump_parts', 1);
    setQuestStage('q_water_pump', stage);
    startDialogue('generic_villager', 'villager_bors');
    expect(handOver('villager_bors').lines.join(' ')).toContain(line);
  });

  it('без своей ветки звучит общая фраза', () => {
    startDialogue('generic_villager', 'villager_bors');
    expect(deliveryReply(['нет_такого'], () => 'ЗАПАС').lines[0]).toBe('ЗАПАС');
  });

  it('разговор без «Отдать» предмет не забирает', () => {
    startQuest('q_missing_scav');
    addItem(getGame().player.inventory, 'filin_locket', 1);
    setQuestStage('q_missing_scav', 'return_dead');
    notify({ type: 'talk', npcId: 'villager_mila', deliver: false });
    expect(countItem(getGame().player.inventory, 'filin_locket')).toBe(1);
    expect(questStatus('q_missing_scav')).toBe('active');
  });
});

describe('плашка о квесте', () => {
  it('итог: название, исход и награды; промежуточные плашки того же квеста уходят', () => {
    startQuest('q_missing_scav');
    setQuestStage('q_missing_scav', 'return_alive');
    completeObjective('q_missing_scav', 'report');
    const n = nextNotice()!;
    expect(n.head).toBe('Квест выполнен: Пропавший мусорщик');
    expect(n.outcome).toBe('Филин вернулся домой');
    expect(n.rewards).toEqual(['+150 опыта', '+50 жетонов', 'Поселенцы Колодца: +10']);
    expect(nextNotice()).toBeUndefined();
  });

  it('новый квест и новая стадия показываются, шаг цели — нет', () => {
    startQuest('q_missing_scav');
    expect(nextNotice()?.kind).toBe('started');
    setQuestStage('q_missing_scav', 'return_alive');
    expect(nextNotice()?.kind).toBe('updated');
    startQuest('q_rat_nest');
    nextNotice();
    notify({ type: 'kill', enemyDefId: 'giant_rat' });
    expect(nextNotice()).toBeUndefined();
  });

  it('провал показывается, плашки прошлой игры — нет', () => {
    startQuest('q_missing_scav');
    failQuest('q_missing_scav');
    expect(nextNotice()?.kind).toBe('failed');
    startQuest('q_rat_nest');
    setGame(createGameState({ character: newCharacter('Другой'), inventory: emptyInventory() }, 8));
    expect(nextNotice()).toBeUndefined();
  });
});
