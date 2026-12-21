/**
 * Компиляция ink в JSON — только для сборки (Vite-плагин) и тестов, в рантайм-бандл не попадает:
 * компилятор живёт в `inkjs/full`, рантайм грузит только движок (`inkjs`).
 */
import { Compiler, CompilerOptions } from 'inkjs/full';
import type { IFileHandler } from 'inkjs/compiler/IFileHandler';

/** Чтение файлов для INCLUDE: имя относительно каталога главного файла → полный путь → текст. */
export interface InkFiles {
  resolve(name: string): string;
  read(path: string): string;
}

export class InkCompileError extends Error {
  constructor(
    readonly file: string,
    readonly errors: string[],
  ) {
    super(`Ошибка компиляции ink (${file}):\n  ${errors.join('\n  ')}`);
    this.name = 'InkCompileError';
  }
}

export interface InkCompileResult {
  /** Скомпилированная история (story.ToJson()). */
  json: string;
  warnings: string[];
  /** Полные пути всех подключённых через INCLUDE файлов (для слежения в dev). */
  includes: string[];
}

/** Компилирует ink. При ошибках бросает InkCompileError со всеми сообщениями компилятора. */
export function compileInk(source: string, filename: string, files?: InkFiles): InkCompileResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const includes: string[] = [];
  // компилятор требует обработчик файлов, даже если INCLUDE нет
  const handler: IFileHandler = {
    ResolveInkFilename: (name: string) => (files ? files.resolve(name) : name),
    LoadInkFileContents: (path: string) => {
      if (!files) throw new Error(`INCLUDE ${path}: чтение файлов не передано`);
      includes.push(path);
      return files.read(path);
    },
  };
  const options = new CompilerOptions(
    filename,
    [],
    false,
    (message: string, type: number) => {
      // ErrorType: 0 — сообщение автора (TODO), 1 — предупреждение, 2 — ошибка
      if (type === 2) errors.push(message);
      else warnings.push(message);
    },
    handler,
  );
  let json: string | undefined;
  try {
    json = new Compiler(source, options).Compile()?.ToJson() ?? undefined;
  } catch (e) {
    if (errors.length === 0) errors.push(e instanceof Error ? e.message : String(e));
  }
  if (errors.length > 0 || !json) throw new InkCompileError(filename, errors.length ? errors : ['компилятор не вернул историю']);
  return { json, warnings, includes };
}
