/**
 * Глава 6: случайные прогулки по каждому узлу на обоих языках. Ни один разговор не падает и не
 * запирает игрока, в английской истории нет русского текста. Отдельный файл, чтобы идти параллельно.
 */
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

const CH6: Knot[] = [
  ['ch6_high_keeper_feofan', 'ch6_high_keeper_feofan'], ['ch6_catalog', 'ch6_catalog'], ['ch6_steward_pakhom', 'ch6_steward_pakhom'],
  ['ch6_ilya', 'scribe_ilya'], ['ch6_reader_nina', 'ch6_reader_nina'], ['ch6_reader_asya', 'ch6_reader_asya'], ['ch6_mikhey', 'ch5_brother_mikhey'],
  ['ch6_heretic_luka', 'ch6_heretic_luka'], ['ch6_sc_bell'], ['ch6_sc_stacks_door'], ['ch6_sc_cell'], ['ch6_sc_vault'],
  ['ch6_cc_passage'], ['ch6_ss_letter'], ['ch6_ss_registry'], ['ch6_bt_safe'],
];
const FATES = ['', 'schism', 'readers', 'blind', 'purged', 'puppet'];
const CH6_ITEMS = ['ch3_choir_key', 'ch6_feofan_letters', 'ch6_printing_plate', 'ch6_catalog_passport', 'ch6_agronomy_book', 'ch6_letter_copy', 'ch6_capitul_seal'];

function setup6(i: number): void {
  base(i, { ...DONE, ch6_nina_route: i % 3 > 0, act1_order_data: i % 4 === 0 });
  if (i % 3) for (const it of CH6_ITEMS) give(it);
  if (i % 2) setFlag('ch6_feofan_met', true);
  if (i % 4 === 1) setFlag('ilya_scorned', true);
  if (i % 4 > 1) for (const q of ['ch6_side_forbidden_book', 'ch6_side_catalog', 'ch6_side_bell_tower']) startQuest(q);
  const f = FATES[i % FATES.length]!;
  if (i <= 12 || !f) return;
  setFlag('ch6_order_fate', f);
  setFlag('clue_nabat_alive', true);
  if (f === 'schism') {
    setFlag('ch6_feofan_fate', 'deposed');
    setFlag('ch6_ilya_keeper', true);
  }
  if (f === 'purged') setFlag('ch6_order_hostile', true);
}

describe.each(['ru', 'en'] as const)('прогулки по диалогам: %s', (loc) => {
  it.each(CH6)('%s', (...k) => runWalk(loc, k as Knot, setup6), 60_000);
});
