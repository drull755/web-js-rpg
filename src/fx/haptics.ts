/**
 * Тактильный отклик: `navigator.vibrate` при попадании по игроку и при смерти врага.
 * Отдельная настройка «ВИБРАЦИЯ»; где API нет (iOS Safari, десктоп) — молча ничего.
 */
import { gameSettings } from '../ui/settings';

export type HapticKind = 'hurt' | 'hurtCrit' | 'kill' | 'explosion';

/** Паттерны, мс: коротко, чтобы не раздражало. */
export const HAPTIC_PATTERNS: Readonly<Record<HapticKind, number | number[]>> = {
  hurt: 40,
  hurtCrit: [60, 40, 60],
  kill: 25,
  explosion: [80, 30, 40],
};

interface VibrateNavigator {
  vibrate?: (pattern: number | number[]) => boolean;
}

/** Навигатор подменяется в тестах. */
export function haptic(kind: HapticKind, nav: VibrateNavigator | undefined = globalThis.navigator as VibrateNavigator | undefined, enabled = gameSettings.settings.vibration): boolean {
  if (!enabled || !nav || typeof nav.vibrate !== 'function') return false;
  try {
    return nav.vibrate(HAPTIC_PATTERNS[kind]);
  } catch {
    return false; // WebView без разрешения VIBRATE или политика браузера
  }
}
