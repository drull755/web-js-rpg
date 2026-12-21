/**
 * Пункты меню «НАСТРОЙКИ» — общие для главного меню и КПК → СИСТ. На телефоне (812×375) в экран
 * влезает четыре строки по 48 px, поэтому настройки разбиты на страницы: последний пункт страницы —
 * «ДАЛЕЕ», на последней — «НАЗАД». Страница помнится между перерисовками (смена темы пересоздаёт сцену).
 */
import { getLocale, localeName, t, tk } from '../core/i18n';
import { gameSettings } from './settings';
import { hintsVisible, toggleHints } from '../tutorial/state';
import type { TermMenuItem } from './terminal';
import { theme } from './theme';

export const SETTINGS_PAGES = 3;

/** Текущая страница настроек (0..SETTINGS_PAGES-1). */
export const settingsPage = { index: 0 };

export interface SettingsMenuHost {
  /** Перерисовать экран настроек (после смены игровой настройки или страницы). */
  refresh(): void;
  /** Вернуться из настроек. */
  back(): void;
  /** Переключить язык; undefined — язык сейчас менять нельзя (в бою). */
  switchLanguage?: () => void;
}

const onOff = (v: boolean): string => (v ? t('term.on') : t('term.off'));

/** Заголовок экрана настроек с номером страницы. */
export function settingsTitle(): string {
  return `${t('term.settingsTitle')} ${settingsPage.index + 1}/${SETTINGS_PAGES}`;
}

export function settingsMenuItems(host: SettingsMenuHost): TermMenuItem[] {
  const page = Math.min(Math.max(0, settingsPage.index), SETTINGS_PAGES - 1);
  const s = gameSettings.settings;
  const set = (fn: () => void) => () => {
    fn();
    host.refresh();
  };
  const next: TermMenuItem = {
    label: t('term.next'),
    action: () => {
      settingsPage.index = (page + 1) % SETTINGS_PAGES;
      host.refresh();
    },
  };
  switch (page) {
    case 0: {
      const ts = theme.settings;
      const phosphor = ts.phosphor === 'green' ? t('term.phosphor.green') : t('term.phosphor.amber');
      return [
        { label: `${t('term.phosphor')}: ${phosphor}`, action: () => theme.togglePhosphor() },
        { label: `${t('term.crt')}: ${onOff(ts.crtEffects)}`, action: () => theme.toggleCrt() },
        host.switchLanguage
          ? { label: `${t('term.language')}: ${localeName(getLocale())}`, action: host.switchLanguage }
          : { label: t('term.languageBlocked'), disabled: true },
        next,
      ];
    }
    case 1:
      return [
        { label: `${t('set.combatSpeed')}: ${tk(`set.combatSpeed.${s.combatSpeed}`)}`, action: set(() => gameSettings.cycleCombatSpeed()) },
        { label: `${t('set.textSpeed')}: ${tk(`set.textSpeed.${s.textSpeed}`)}`, action: set(() => gameSettings.cycleTextSpeed()) },
        { label: `${t('set.effects')}: ${onOff(s.effects)}`, action: set(() => gameSettings.toggle('effects')) },
        next,
      ];
    default:
      return [
        { label: `${t('set.shake')}: ${onOff(s.shake)}`, action: set(() => gameSettings.toggle('shake')) },
        { label: `${t('set.vibration')}: ${onOff(s.vibration)}`, action: set(() => gameSettings.toggle('vibration')) },
        { label: `${t('set.hints')}: ${onOff(hintsVisible())}`, action: set(() => toggleHints()) },
        {
          label: t('term.back'),
          action: () => {
            settingsPage.index = 0;
            host.back();
          },
        },
      ];
  }
}
