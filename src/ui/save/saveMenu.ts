/**
 * Экраны сохранений для терминальных меню (главное меню «ЗАГРУЗИТЬ», КПК → СИСТ):
 * список слотов, подтверждение перезаписи, экспорт и импорт файла, сообщения об ошибках.
 * Контроллер не рисует сам: хост берёт `title()` и `items()` и перестраивает TermMenu по `refresh()`.
 */
import { t } from '../../core/i18n';
import type { GameState } from '../../model/gameState';
import {
  MANUAL_SLOTS,
  SAVE_SLOTS,
  SaveError,
  exportFileName,
  exportSave,
  importSave,
  listSaves,
  loadGame,
  saveGame,
  type SaveMeta,
  type SaveSlot,
} from '../../save';
import type { TermMenuItem } from '../terminal';
import { downloadBlob, pickFile } from './files';
import { formatSlotLine, slotName } from './format';
import { invalidateLatest } from './latest';

export type SaveAction = 'save' | 'load' | 'export' | 'import';

type View =
  | { kind: 'files' }
  | { kind: 'slots'; action: SaveAction }
  | { kind: 'confirm'; action: SaveAction; slot: SaveSlot }
  | { kind: 'busy'; text: string }
  | { kind: 'message'; text: string; back: View | null };

export interface SaveMenuHost {
  /** Перестроить экран (title/items поменялись). */
  refresh(): void;
  /** Игра загружена и поставлена — перейти в неё. */
  enterGame(g: GameState): void;
}

export interface SaveMenuOptions {
  /** Спрашивать перед загрузкой: в КПК текущий прогресс потеряется. */
  confirmLoad?: boolean;
  /** Ширина строки меню в символах — для ужатия строк слотов. */
  maxChars?: () => number;
}

export function saveErrorText(e: unknown): string {
  if (e instanceof SaveError) return e.message.toUpperCase();
  return `${t('save.error')}: ${e instanceof Error ? e.message : String(e)}`.toUpperCase();
}

export class SaveMenu {
  private view: View | null = null;
  private saves = new Map<SaveSlot, SaveMeta>();
  private gen = 0;

  constructor(
    private readonly host: SaveMenuHost,
    private readonly opts: SaveMenuOptions = {},
  ) {}

  /** Открыт ли какой-то экран сохранений (иначе хост показывает свой корень). */
  get active(): boolean {
    return this.view !== null;
  }

  /** Закрыть экраны сохранений, вернуть хосту его корень. */
  close(): void {
    this.reset();
    this.host.refresh();
  }

  /** Сбросить без перерисовки (хост закрыт или ушёл с вкладки); незавершённые операции не покажут результат. */
  reset(): void {
    this.view = null;
    this.gen += 1;
  }

  /** Обёртка колбэка асинхронной операции: после reset() он молча игнорируется. */
  private live<A extends unknown[]>(fn: (...a: A) => void): (...a: A) => void {
    const gen = this.gen;
    return (...a: A) => {
      if (gen === this.gen) fn(...a);
    };
  }

  /** Шаг назад (кнопка «Назад»): из подтверждения — к слотам, из слотов — в корень. */
  back(): void {
    const v = this.view;
    if (!v) return;
    if (v.kind === 'confirm') this.show({ kind: 'slots', action: v.action });
    else if (v.kind === 'slots' && (v.action === 'export' || v.action === 'import'))
      this.show({ kind: 'files' });
    else if (v.kind === 'message') this.show(v.back);
    else if (v.kind !== 'busy') this.close();
  }

  /** Открыть список слотов для действия или выбор «экспорт / импорт». */
  open(what: SaveAction | 'files'): void {
    if (what === 'files') {
      this.show({ kind: 'files' });
      return;
    }
    this.show({ kind: 'busy', text: t('save.reading') });
    listSaves()
      .then(
        this.live((all) => {
          this.saves = new Map(all.map((e) => [e.slot, e.meta]));
          this.show({ kind: 'slots', action: what });
        }),
      )
      .catch(this.live((e: unknown) => this.message(saveErrorText(e), null)));
  }

  /** Показать сообщение (например, ошибку «Продолжить»), по OK — в корень. */
  message(text: string, back: View | null = null): void {
    this.show({ kind: 'message', text, back });
  }

  title(): string {
    const v = this.view;
    if (!v) return '';
    switch (v.kind) {
      case 'files':
        return t('save.titleFiles');
      case 'slots':
        return t(
          v.action === 'save'
            ? 'save.titleSave'
            : v.action === 'load'
              ? 'save.titleLoad'
              : v.action === 'export'
                ? 'save.titleExport'
                : 'save.titleImport',
        );
      case 'confirm':
        return `${slotName(v.slot)}: ${t(v.action === 'load' ? 'save.loadConfirm' : 'save.overwrite')}`;
      case 'busy':
      case 'message':
        return v.text;
    }
  }

  /** Строки слотов длинные — меню рисуется мелким шрифтом. */
  get small(): boolean {
    return this.view?.kind === 'slots';
  }

  items(): TermMenuItem[] {
    const v = this.view;
    if (!v) return [];
    const back: TermMenuItem = {
      label: t('term.back'),
      action: () => this.back(),
    };
    switch (v.kind) {
      case 'files':
        return [
          { label: t('save.export'), action: () => this.open('export') },
          { label: t('save.import'), action: () => this.open('import') },
          back,
        ];
      case 'slots':
        return [...this.slotItems(v.action), back];
      case 'confirm':
        return [
          { label: t('term.no'), action: () => this.back() },
          { label: t('term.yes'), action: () => this.run(v.action, v.slot) },
        ];
      case 'busy':
        return [];
      case 'message':
        return [{ label: t('save.ok'), action: () => this.back() }];
    }
  }

  private slotItems(action: SaveAction): TermMenuItem[] {
    const slots = action === 'load' || action === 'export' ? SAVE_SLOTS : MANUAL_SLOTS;
    const maxChars = Math.max(24, (this.opts.maxChars?.() ?? 80) - 2);
    return slots.map((slot) => {
      const meta = this.saves.get(slot);
      const label = formatSlotLine(slot, meta, maxChars);
      const needsData = action === 'load' || action === 'export';
      if (needsData && !meta) return { label, disabled: true };
      const confirm =
        (action === 'save' || action === 'import') && meta !== undefined
          ? true
          : action === 'load' && this.opts.confirmLoad === true;
      return {
        label,
        action: () =>
          confirm ? this.show({ kind: 'confirm', action, slot }) : this.run(action, slot),
      };
    });
  }

  private run(action: SaveAction, slot: SaveSlot): void {
    const list: View = { kind: 'slots', action };
    switch (action) {
      case 'save':
        this.show({ kind: 'busy', text: t('save.writing') });
        saveGame(slot)
          .then(() => invalidateLatest())
          .then(this.live(() => this.message(`${t('save.saved')}: ${slotName(slot)}`, null)))
          .catch(this.live((e: unknown) => this.message(saveErrorText(e), list)));
        return;
      case 'load':
        this.show({ kind: 'busy', text: t('save.reading') });
        loadGame(slot)
          .then(
            this.live((g: GameState) => {
              this.view = null;
              this.host.enterGame(g);
            }),
          )
          .catch(this.live((e: unknown) => this.message(saveErrorText(e), list)));
        return;
      case 'export':
        this.show({ kind: 'busy', text: t('save.reading') });
        exportSave(slot)
          .then(
            this.live((blob: Blob) => {
              const name = exportFileName(slot);
              downloadBlob(blob, name);
              this.message(`${t('save.exported')}: ${name}`, list);
            }),
          )
          .catch(this.live((e: unknown) => this.message(saveErrorText(e), list)));
        return;
      case 'import':
        // диалог выбора файла откроется только синхронно из тапа — до любых await
        void pickFile().then(
          this.live((file: File | null) => {
            if (!file) return;
            this.show({ kind: 'busy', text: t('save.reading') });
            importSave(file, slot)
              .then(() => invalidateLatest())
              .then(
                this.live(() =>
                  this.message(`${t('save.imported')}: ${slotName(slot)}`, {
                    kind: 'files',
                  }),
                ),
              )
              .catch(this.live((e: unknown) => this.message(saveErrorText(e), { kind: 'files' })));
          }),
        );
        return;
    }
  }

  private show(v: View | null): void {
    if (v?.kind === 'slots' && this.view?.kind !== 'busy' && this.view?.kind !== 'slots') {
      // список мог устареть (сохранили, импортировали) — перечитать
      this.open(v.action);
      return;
    }
    this.view = v;
    this.host.refresh();
  }
}
