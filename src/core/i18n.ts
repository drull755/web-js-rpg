import ru from '../../content/i18n/ru.json';

export type StringKey = keyof typeof ru;

/** Строка интерфейса по ключу. Пока только русский (spec 10.3). */
export function t(key: StringKey): string {
  return ru[key];
}
