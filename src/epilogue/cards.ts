/** Карточки эпилога из `content/epilogue/cards.json` с переводом (`content/i18n/en/epilogue.json` по id). */
import raw from '../../content/epilogue/cards.json';
import { genderize, overlayOf } from '../core/i18n';
import { selectCards, validateCards, type EpilogueCardDef, type EpilogueGender } from './logic';

const errors = validateCards(raw);
if (errors.length > 0) console.warn('[epilogue] cards.json:', errors.join('; '));

/** Все карточки как в файле (русский текст). */
export const EPILOGUE_CARDS: readonly EpilogueCardDef[] = errors.length === 0 ? (raw as EpilogueCardDef[]) : [];

/** Карточки для текущих флагов и пола, с текстами на текущем языке и формами по полу. */
export function epilogueFor(flags: Readonly<Record<string, unknown>>, gender: EpilogueGender): EpilogueCardDef[] {
  return selectCards(EPILOGUE_CARDS, flags, gender).map((c) => {
    // оверлей берём напрямую: `tc` склонял бы по полу провайдера, а пол задан явно
    const o = overlayOf('epilogue', c.id) as { title?: string; text?: string } | undefined;
    return { ...c, title: genderize(o?.title || c.title, gender), text: genderize(o?.text || c.text, gender) };
  });
}
