/**
 * Сохранения (spec 11). Импорт модуля подписывает автосохранение на уход приложения в фон
 * (событие `background` из src/platform/lifecycle.ts).
 */
import { appEvents } from '../core/events';
import { autosave } from './store';

export * from './store';
export { SaveError, validateGameState } from './schema';
export { migrate, migrations } from './migrations';
export type { Migration, RawState } from './migrations';

let subscribed = false;

/** Подписка на фон; вызывается при импорте, повторный вызов ничего не делает. */
export function initAutosave(): void {
  if (subscribed) return;
  subscribed = true;
  appEvents.on('background', () => void autosave());
}

initAutosave();
