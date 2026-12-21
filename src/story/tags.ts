/**
 * Теги ink (формат — content/story/README.md):
 *   строки:  `# speaker: Имя`, `# portrait: ключ`
 *   выборы:  `* [Текст #check: speech 60 #lock]`, `* Уйти #exit`
 * Чистые функции без ink и Phaser — проверяются в тестах.
 */
import { ATTRIBUTES, SKILLS, type AttributeId, type SkillId } from '../model/types';
import { attrName, skillName } from '../ui/format';

export interface ParsedTags {
  speaker?: string;
  portrait?: string;
  check?: { id: SkillId | AttributeId; value: number };
  /** Выбор неактивен, если проверка не пройдена. */
  lock: boolean;
  /** «Уйти»: им же закрывается диалог по кнопке «Назад». */
  exit: boolean;
  /** Прочие теги как есть. */
  other: string[];
}

const isCheckId = (id: string): id is SkillId | AttributeId =>
  (SKILLS as readonly string[]).includes(id) || (ATTRIBUTES as readonly string[]).includes(id);

export function isAttributeId(id: string): id is AttributeId {
  return (ATTRIBUTES as readonly string[]).includes(id);
}

export function parseTags(tags: readonly string[] | null | undefined): ParsedTags {
  const out: ParsedTags = { lock: false, exit: false, other: [] };
  for (const raw of tags ?? []) {
    const tag = raw.trim();
    const m = /^([\w-]+)\s*:\s*(.*)$/.exec(tag);
    const key = (m ? m[1] : tag)?.toLowerCase() ?? '';
    const val = (m ? m[2] : '')?.trim() ?? '';
    if (key === 'speaker' && val) out.speaker = val;
    else if (key === 'portrait' && val) out.portrait = val;
    else if (key === 'check') {
      const cm = /^(\w+)\s+(\d+)$/.exec(val);
      const id = cm?.[1];
      if (!cm || !id || !isCheckId(id)) throw new Error(`ink: неверный тег «${tag}», нужно «check: <навык|атрибут> <число>»`);
      out.check = { id, value: Number(cm[2]) };
    } else if (key === 'lock' && !m) out.lock = true;
    else if (key === 'exit' && !m) out.exit = true;
    else out.other.push(tag);
  }
  return out;
}

/** «КРАСНОРЕЧИЕ» → «Красноречие». */
function capitalize(s: string): string {
  const low = s.toLocaleLowerCase('ru');
  return low.charAt(0).toLocaleUpperCase('ru') + low.slice(1);
}

/** Подпись проверки для UI: `[Красноречие 60]`, `[Харизма 6]`. */
export function checkLabel(id: SkillId | AttributeId, value: number): string {
  const name = isAttributeId(id) ? attrName(id) : skillName(id);
  return `[${capitalize(name)} ${value}]`;
}
