/**
 * Vite-плагин: `import story from '…/main.ink'` компилирует ink (со всеми INCLUDE) в JSON при dev
 * и сборке. Компилятор работает только в Node во время сборки, в бандл попадает лишь JSON истории.
 * Ошибка компиляции валит сборку (и показывает оверлей в dev) с файлом и строкой.
 * Подключённые файлы отслеживаются: правка любого из них пересобирает историю.
 */
import type { Plugin } from 'vite';
import { compileInk, InkCompileError } from './compile';

interface NodeFs {
  readFileSync(path: string, encoding: 'utf8'): string;
}

/** node:fs без @types/node (в проекте их нет): модуль грузится лениво, только в Node. */
async function nodeFs(): Promise<NodeFs> {
  const name = 'node:fs';
  return (await import(/* @vite-ignore */ name)) as NodeFs;
}

export function inkPlugin(): Plugin {
  return {
    name: 'dust-ink',
    enforce: 'pre',
    async load(rawId) {
      const id = rawId.split('?')[0] ?? rawId;
      if (!id.endsWith('.ink')) return null;
      const fs = await nodeFs();
      const dir = id.slice(0, id.lastIndexOf('/'));
      const fileName = id.slice(id.lastIndexOf('/') + 1);
      try {
        const res = compileInk(fs.readFileSync(id, 'utf8'), fileName, {
          resolve: (name) => (name.startsWith('/') ? name : `${dir}/${name}`),
          read: (path) => fs.readFileSync(path, 'utf8'),
        });
        for (const inc of res.includes) this.addWatchFile(inc);
        for (const w of res.warnings) this.warn(w);
        return { code: `export default ${res.json};`, map: null, moduleType: 'js' };
      } catch (e) {
        this.error(e instanceof InkCompileError ? e.message : `ink: ${String(e)}`);
      }
    },
  };
}
