import { afterEach, describe, expect, it } from 'vitest';
import cardsRaw from '../content/epilogue/cards.json';
import { epilogueFor } from '../src/epilogue/cards';
import {
  buildSummary,
  ENDINGS,
  epilogueDue,
  paginate,
  selectCards,
  shouldLaunch,
  validateCards,
  type EpilogueCardDef,
  type EpilogueGender,
} from '../src/epilogue/logic';
import { overlayIds, overlayRaw, setLocale } from '../src/core/i18n';

const cards = cardsRaw as EpilogueCardDef[];
const GENDERS: EpilogueGender[] = ['m', 'f'];

afterEach(() => setLocale('ru'));

describe('данные эпилога', () => {
  it('cards.json соответствует формату', () => {
    expect(validateCards(cardsRaw)).toEqual([]);
  });

  it('у каждой карточки есть английский перевод по id', () => {
    for (const c of cards) {
      const o = overlayRaw('epilogue', c.id) as { title?: string; text?: string } | undefined;
      expect(o?.title, c.id).toBeTruthy();
      expect(o?.text, c.id).toBeTruthy();
    }
    expect(overlayIds('epilogue').filter((id) => !cards.some((c) => c.id === id))).toEqual([]);
  });

  it('все пять финалов и оба пола получают непустую последовательность', () => {
    for (const ending of ENDINGS) {
      for (const gender of GENDERS) {
        const picked = selectCards(cards, { ending }, gender);
        expect(picked.length, `${ending}/${gender}`).toBeGreaterThan(0);
        // порядок неубывающий
        for (let i = 1; i < picked.length; i++) expect(picked[i]!.order).toBeGreaterThanOrEqual(picked[i - 1]!.order);
        // карточки чужих финалов не попадают
        for (const c of picked) if (c.ending) expect(c.ending).toContain(ending);
      }
    }
  });

  it('локализация: en-тексты и формы по полу', () => {
    setLocale('en');
    const en = epilogueFor({ ending: 'iron' }, 'm');
    expect(en[0]?.title).toBe('IRON ORDER');
    setLocale('ru');
    const f = epilogueFor({ ending: 'iron' }, 'f').at(-1)!;
    const m = epilogueFor({ ending: 'iron' }, 'm').at(-1)!;
    expect(f.text).not.toBe(m.text);
    expect(f.text).not.toContain('{g:');
  });
});

describe('выбор карточек', () => {
  const mk = (id: string, order: number, extra: Partial<EpilogueCardDef> = {}): EpilogueCardDef => ({ id, order, title: id, text: id, ...extra });
  const set: EpilogueCardDef[] = [
    mk('b', 20),
    mk('a', 20),
    mk('first', 10, { ending: ['silence', 'iron'] }),
    mk('only_f', 30, { gender: 'f' }),
    mk('only_m', 30, { gender: 'm' }),
    mk('elder', 40, { ending: ['new_air'], when: 'ending_variant2 = elder' }),
    mk('mother', 40, { when: 'ending_variant2 = mother AND gender = f' }),
    mk('variant_in', 50, { when: 'ending_variant in {order, machine}' }),
    mk('nata', 60, { when: 'NOT ch8_nata = awake' }),
    mk('quoted', 70, { when: 'gender == "f"' }),
    mk('ending_flag', 80, { when: 'ending_iron' }),
  ];
  const ids = (flags: Record<string, unknown>, g: EpilogueGender) => selectCards(set, flags, g).map((c) => c.id);

  it('без финала карточек нет', () => {
    expect(ids({}, 'm')).toEqual([]);
    expect(ids({ ending: '' }, 'f')).toEqual([]);
  });

  it('порядок по order, при равных по id', () => {
    expect(ids({ ending: 'silence' }, 'm')).toEqual(['first', 'a', 'b', 'only_m', 'nata']);
  });

  it('фильтр по финалу, полу и условию when', () => {
    expect(ids({ ending: 'new_air', ending_variant2: 'elder' }, 'f')).toEqual(['a', 'b', 'only_f', 'elder', 'nata', 'quoted']);
    expect(ids({ ending: 'new_air' }, 'm')).toEqual(['a', 'b', 'only_m', 'nata']);
    expect(ids({ ending: 'iron', ending_variant2: 'mother' }, 'f')).toEqual(['first', 'a', 'b', 'only_f', 'mother', 'nata', 'quoted', 'ending_flag']);
    expect(ids({ ending: 'iron', ending_variant2: 'mother' }, 'm')).toEqual(['first', 'a', 'b', 'only_m', 'nata', 'ending_flag']);
  });

  it('вариант финала и множества', () => {
    expect(ids({ ending: 'operator', ending_variant: 'machine' }, 'm')).toContain('variant_in');
    expect(ids({ ending: 'operator', ending_variant: 'use' }, 'm')).not.toContain('variant_in');
    expect(ids({ ending: 'operator', ch8_nata: 'awake' }, 'm')).not.toContain('nata');
  });
});

describe('запуск и итоги', () => {
  it('эпилог положен, пока есть ending и нет epilogue_done', () => {
    expect(epilogueDue({})).toBe(false);
    expect(epilogueDue({ ending: 'iron' })).toBe(true);
    expect(epilogueDue({ ending: 'iron', epilogue_done: true })).toBe(false);
  });

  it('не запускается при открытом диалоге или уже открытом эпилоге', () => {
    const flags = { ending: 'silence' };
    expect(shouldLaunch(flags, { dialogueOpen: false, epilogueOpen: false })).toBe(true);
    expect(shouldLaunch(flags, { dialogueOpen: true, epilogueOpen: false })).toBe(false);
    expect(shouldLaunch(flags, { dialogueOpen: false, epilogueOpen: true })).toBe(false);
  });

  it('итоги берутся из stats, уровня и квестов', () => {
    const s = buildSummary({
      time: { day: 9 },
      player: { character: { name: 'Ната', level: 7 } },
      quests: [{ status: 'completed' }, { status: 'active' }, { status: 'completed' }, { status: 'failed' }],
      stats: { fights: 12, kills: 30, daysSurvived: 41 },
    });
    expect(s).toEqual({ name: 'Ната', level: 7, days: 41, fights: 12, kills: 30, quests: 2 });
  });

  it('длинный текст режется на страницы по высоте', () => {
    const lines = Array.from({ length: 25 }, (_, i) => `строка ${i}`);
    const pages = paginate(3, 'T', lines, 10);
    expect(pages.map((p) => p.lines.length)).toEqual([10, 10, 5]);
    expect(pages.every((p) => p.card === 3 && p.parts === 3)).toBe(true);
    expect(paginate(0, 'T', [], 10)).toHaveLength(1);
  });
});
