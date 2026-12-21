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
  existsSync(path: string): boolean;
}

/** В файле есть текст для игрока (кириллица вне комментариев) — значит, ему нужно зеркало перевода. */
function hasText(src: string): boolean {
  return src.split('\n').some((line) => /[А-Яа-яЁё]/.test(line.replace(/\/\/.*$/, '')));
}

/** node:fs без @types/node (в проекте их нет): модуль грузится лениво, только в Node. */
async function nodeFs(): Promise<NodeFs> {
  const name = 'node:fs';
  return (await import(/* @vite-ignore */ name)) as NodeFs;
}

/** Контекст `configureVitest` (только нужная часть, без типов vitest в плагине). */
interface VitestPluginContext {
  defineCacheKeyGenerator?: (gen: (ctx: { id: string }) => string | undefined | null | false) => void;
}

export function inkPlugin(): Plugin & { configureVitest(ctx: VitestPluginContext): void } {
  return {
    name: 'dust-ink',
    enforce: 'pre',
    // fsModuleCache Vitest хеширует только сам main.ink и не видит правок в INCLUDE-файлах:
    // без этого тесты читают устаревшую историю. Историю не кэшируем — она собирается за доли секунды.
    configureVitest(ctx) {
      ctx.defineCacheKeyGenerator?.(({ id }) => (id.split('?')[0]?.endsWith('.ink') ? false : undefined));
    },
    // Новое зеркало `en/<путь>.ink` в dev: пересобрать локализованные истории.
    configureServer(server) {
      server.watcher.on('add', (path) => {
        if (!path.endsWith('.ink')) return;
        let hit = false;
        for (const mod of server.moduleGraph.idToModuleMap.values()) {
          if (mod.id?.includes('.ink?') && /(?:\?|&)locale=/.test(mod.id)) {
            server.moduleGraph.invalidateModule(mod);
            hit = true;
          }
        }
        if (hit) server.ws.send({ type: 'full-reload' });
      });
    },
    async load(rawId) {
      const [id = rawId, query = ''] = rawId.split('?');
      if (!id.endsWith('.ink')) return null;
      // `main.ink?locale=en`: каждый INCLUDE берётся из en/<путь>, если зеркало есть, иначе русский файл
      const locale = /(?:^|&)locale=(\w+)/.exec(query)?.[1];
      const fs = await nodeFs();
      const dir = id.slice(0, id.lastIndexOf('/'));
      const fileName = id.slice(id.lastIndexOf('/') + 1);
      const fallbacks: string[] = [];
      try {
        const res = compileInk(fs.readFileSync(id, 'utf8'), fileName, {
          resolve: (name) => {
            if (name.startsWith('/')) return name;
            if (locale) {
              const mirror = `${dir}/${locale}/${name}`;
              if (fs.existsSync(mirror)) return mirror;
              // addWatchFile для несуществующего файла нельзя: vite dev заносит его в граф импортов → 500.
              // Появление нового зеркала ловит configureServer ниже.
              if (hasText(fs.readFileSync(`${dir}/${name}`, 'utf8'))) fallbacks.push(name);
            }
            return `${dir}/${name}`;
          },
          read: (path) => fs.readFileSync(path, 'utf8'),
        });
        for (const inc of res.includes) this.addWatchFile(inc);
        for (const w of res.warnings) this.warn(w);
        const code = `export default ${res.json};\nexport const fallbacks = ${JSON.stringify(fallbacks)};`;
        return { code, map: null, moduleType: 'js' };
      } catch (e) {
        this.error(e instanceof InkCompileError ? e.message : `ink: ${String(e)}`);
      }
    },
  };
}
