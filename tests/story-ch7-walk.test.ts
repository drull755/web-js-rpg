/** Глава 7: случайные прогулки по каждому узлу на обоих языках (см. story-ch6-walk). */
import { afterEach, describe, it } from 'vitest';
import { setLocale } from '../src/core/i18n';
import { clearGame, setFlag } from '../src/model/game';
import { startQuest } from '../src/quests';
import { currentView, endDialogue } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { base, DONE, give, runWalk, type Knot } from './story-ch67-fixtures';

afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  setLocale('ru');
  clearGame();
});

const CH7: Knot[] = [
  ['ch7_sapper_rada', 'ch7_sapper_rada'], ['ch7_medic_frol', 'ch7_medic_frol'], ['ch7_sergeant_kolyvan', 'ch7_sergeant_kolyvan'], ['ch7_feofan', 'ch6_high_keeper_feofan'],
  ['ch7_cp_booth'], ['ch7_mf_passage'], ['ch7_ss_terminal'], ['ch7_ss_scheme'], ['ch7_br_letter'], ['ch7_br_lockers'], ['ch7_br_yard'], ['ch7_br_wall'],
  ['ch7_fd_gate'], ['ch7_fd_conveyor'], ['ch7_fd_reactor'], ['elder_marta', 'elder_marta'],
];
const FOUNDRY = ['', 'destroyed', 'halted', 'turned', 'active'];

function setup7(i: number): void {
  base(i, { ...DONE, ch6_done: true, ch6_feofan_fate: 'fled', ch7_nabat_met: i % 3 > 0, ch6_key_given: i % 4 === 0, ch3_rust_ally: i % 5 === 1, ch6_nabat_fooled: i % 6 === 2 });
  if (i % 3) {
    for (const it of ['ch3_choir_key', 'ch7_last_letter', 'ch7_order_one']) give(it);
    give('ch7_dog_tag', 8);
    give('ch7_shaped_charge', 2);
    if (i % 4) give('ch7_nabat_chip', i % 4);
  }
  if (i % 4 > 1) setFlag('ch7_minefield_passed', true);
  if (i % 7 === 1) setFlag('ch7_mf_spiders', true);
  if (i % 7 === 2) setFlag('ch7_mf_spiders_done', true);
  if (i % 5 > 2) for (const q of ['ch7_side_mines', 'ch7_side_dog_tags']) startQuest(q);
  if (i % 5 === 3) setFlag('ch7_rada_ally', true);
  if (i % 9 === 4) setFlag('ch7_kolyvan_peace', true);
  const f = FOUNDRY[i % FOUNDRY.length]!;
  if (i <= 14 || !f) return;
  setFlag('ch7_way_any', true);
  setFlag('ch7_foundry', f);
  if (f === 'active') setFlag('ch7_nabat_pact', true);
}

describe.each(['ru', 'en'] as const)('прогулки по диалогам: %s', (loc) => {
  it.each(CH7)('%s', (...k) => runWalk(loc, k as Knot, setup7), 60_000);
});
