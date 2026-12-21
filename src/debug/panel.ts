/** Терминальная debug-панель (DOM поверх canvas, ретро-терминал). Только dev, только по-русски. */
import { getGame, hasGame } from '../model/game';
import { ATTRIBUTES, SKILLS } from '../model/types';
import {
  dbg, dialog, enemyTypes, flag, flags, give, god, grid, heal, itemSearch, killAll, locations, lof, money, quest, questDone, questFail,
  quests, fast, revealMap, revealWorld, seed, skip, state, stat, tapTeleport, tp, unflag, xp, HELP, setPanelToggle,
} from './api';
import { overlayState } from './overlay';

const CSS = `
#dbg-panel{position:fixed;inset:0;z-index:99999;background:rgba(0,12,4,.96);color:#5dff8a;font:13px/1.35 ui-monospace,Menlo,Consolas,monospace;display:none;flex-direction:column;-webkit-user-select:none;user-select:none}
#dbg-panel.open{display:flex}
#dbg-panel button,#dbg-panel input,#dbg-panel select{font:inherit;color:#5dff8a;background:#04210f;border:1px solid #2a8a48;border-radius:0;padding:6px 10px;min-height:36px}
#dbg-panel input,#dbg-panel select{-webkit-user-select:text;user-select:text;min-width:0}
#dbg-panel button:active,#dbg-panel button.on{background:#2a8a48;color:#001a08}
#dbg-head{display:flex;gap:4px;padding:4px;border-bottom:1px solid #2a8a48;flex-wrap:nowrap;overflow-x:auto;align-items:center}
#dbg-head .t{flex:1;text-align:right;color:#2a8a48;white-space:nowrap;padding:0 6px}
#dbg-body{flex:1;overflow:auto;padding:8px;-webkit-overflow-scrolling:touch}
#dbg-body .row{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 8px;align-items:center}
#dbg-body h4{margin:10px 0 6px;color:#9dffb8;font-weight:normal;border-bottom:1px dashed #2a8a48}
#dbg-body .item{padding:6px 4px;border-bottom:1px dotted #145a2a}
#dbg-body .dim{color:#2a8a48}
#dbg-out{white-space:pre-wrap;color:#c8ffd8;max-height:30vh;overflow:auto;border:1px solid #145a2a;padding:4px;margin-top:6px;-webkit-user-select:text;user-select:text}
`;

type Tab = { id: string; name: string; build: (body: HTMLElement) => void };

let root: HTMLElement | undefined;
let body: HTMLElement | undefined;
let out: HTMLElement | undefined;
let current = 'map';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  const { class: cls, ...rest } = props as Record<string, unknown>;
  if (cls) e.className = cls as string;
  Object.assign(e, rest);
  for (const k of kids) e.append(k);
  return e;
}

function say(v: unknown): void {
  const text = typeof v === 'string' ? v : JSON.stringify(v, null, 1);
  if (out) out.textContent = text ?? '';
  console.info('[dbg]', v);
}

const btn = (label: string, fn: () => unknown, on?: () => boolean): HTMLButtonElement => {
  const b = el('button', { textContent: label });
  b.onclick = () => {
    try {
      const r = fn();
      if (typeof r === 'string') say(r);
    } catch (e) {
      say(`ОШИБКА: ${(e as Error).message}`);
    }
    if (on) b.classList.toggle('on', on());
    if (label.startsWith('ТЕЛЕПОРТ') || label.startsWith('→')) close();
  };
  if (on?.()) b.classList.add('on');
  return b;
};

const row = (...kids: Node[]): HTMLElement => el('div', { class: 'row' }, ...kids);
const num = (v: string, ph: string, w = 80): HTMLInputElement => {
  const i = el('input', { value: v, placeholder: ph, type: 'text', inputMode: 'numeric' });
  i.style.width = `${w}px`;
  return i;
};
const txt = (ph: string, w = 150): HTMLInputElement => {
  const i = el('input', { placeholder: ph, type: 'text' });
  i.style.width = `${w}px`;
  return i;
};

const TABS: Tab[] = [
  {
    id: 'map',
    name: 'КАРТА',
    build(b) {
      b.append(
        row(
          btn('Вся карта', () => revealMap(!state.reveal), () => state.reveal),
          btn('Открыть мир', () => revealWorld()),
          btn('Тап = телепорт', () => tapTeleport(!state.tapTeleport), () => state.tapTeleport),
        ),
      );
      if (!hasGame()) return b.append('Игра не начата');
      const f = txt('поиск локации', 200);
      const list = el('div');
      const draw = (): void => {
        list.textContent = '';
        const q = f.value.toLowerCase();
        for (const l of locations().filter((l) => !q || l.id.includes(q) || l.name.toLowerCase().includes(q))) {
          const it = el('div', { class: 'item' });
          it.append(btn(`→ ${l.name}`, () => tp(l.id)), ` ${l.id} [${l.kind}] ${l.wx},${l.wy}${l.discovered ? '' : ' (скрыта)'}`);
          list.append(it);
        }
      };
      f.oninput = draw;
      draw();
      b.append(el('h4', {}, 'ТЕЛЕПОРТ В ЛОКАЦИЮ'), f, list);
    },
  },
  {
    id: 'char',
    name: 'ПЕРСОНАЖ',
    build(b) {
      if (!hasGame()) return b.append('Игра не начата');
      const q = txt('предмет: id или имя', 200);
      const n = num('1', 'шт', 50);
      const list = el('div');
      const draw = (): void => {
        list.textContent = '';
        for (const d of itemSearch(q.value).slice(0, 40)) {
          const it = el('div', { class: 'item' });
          it.append(btn('+', () => give(d.id, Math.max(1, parseInt(n.value, 10) || 1))), ` ${d.name} `, el('span', { class: 'dim' }, `${d.id} ${d.kind}`));
          list.append(it);
        }
      };
      q.oninput = draw;
      draw();
      const xpIn = num('1000', 'опыт');
      const mIn = num('500', 'жетоны');
      const stIn = el('select');
      for (const s of [...ATTRIBUTES, ...SKILLS]) stIn.append(el('option', { value: s, textContent: s }));
      const stVal = num('10', 'знач', 60);
      b.append(
        row(btn('Лечение', () => heal()), btn('God mode', () => god(), () => state.god)),
        row(xpIn, btn('Опыт', () => xp(parseInt(xpIn.value, 10) || 0)), mIn, btn('Жетоны', () => money(parseInt(mIn.value, 10) || 0))),
        row(stIn, stVal, btn('Установить', () => stat(stIn.value, parseInt(stVal.value, 10) || 0))),
        el('h4', {}, 'ВЫДАТЬ ПРЕДМЕТ'),
        row(q, n),
        list,
      );
    },
  },
  {
    id: 'quest',
    name: 'КВЕСТЫ',
    build(b) {
      if (!hasGame()) return b.append('Игра не начата');
      const list = el('div');
      const draw = (): void => {
        list.textContent = '';
        for (const qd of quests()) {
          const it = el('div', { class: 'item' });
          it.append(`${qd.title} `, el('span', { class: 'dim' }, `${qd.id} — ${qd.status}${qd.stage ? ` / ${qd.stage}` : ''}`));
          const r = row();
          if (qd.status === 'none') r.append(btn('Старт', () => quest(qd.id) && draw()));
          for (const s of qd.stages) r.append(btn(`→ ${s}`, () => (quest(qd.id, s), draw(), undefined)));
          for (const o of qd.outcomes) r.append(btn(`Исход ${o}`, () => (questDone(qd.id, o), draw(), undefined)));
          if (qd.status === 'active') r.append(btn('Провал', () => (questFail(qd.id), draw(), undefined)));
          it.append(r);
          list.append(it);
        }
      };
      draw();
      const fl = txt('фильтр флагов', 160);
      const flist = el('div');
      const drawFlags = (): void => {
        flist.textContent = '';
        for (const [k, v] of Object.entries(flags(fl.value))) {
          const it = el('div', { class: 'item' });
          const vi = txt('', 90);
          vi.value = String(v);
          it.append(`${k} = `, vi, btn('OK', () => flag(k, parseValue(vi.value))), btn('✕', () => (unflag(k), drawFlags(), undefined)));
          flist.append(it);
        }
      };
      fl.oninput = drawFlags;
      drawFlags();
      const nk = txt('имя флага', 150);
      const nv = txt('значение', 90);
      const kn = txt('узел ink, напр. mentor_rusty', 200);
      b.append(
        el('h4', {}, 'ДИАЛОГ'),
        row(kn, btn('Запустить', () => (close(), dialog(kn.value.trim())))),
        el('h4', {}, 'КВЕСТЫ'),
        list,
        el('h4', {}, 'ФЛАГИ'),
        row(nk, nv, btn('Поставить', () => (flag(nk.value.trim(), parseValue(nv.value)), drawFlags(), undefined))),
        fl,
        flist,
      );
    },
  },
  {
    id: 'combat',
    name: 'БОЙ',
    build(b) {
      b.append(
        row(btn('Быстрый ИИ', () => fast(), () => state.fast), btn('Убить всех', () => killAll()), btn('God mode', () => god(), () => state.god)),
        row(btn('Сетка', () => grid(), () => overlayState.grid), btn('Линии огня', () => lof(), () => overlayState.lof)),
        el('div', { class: 'dim' }, 'Линии: зелёная — чисто, жёлтая/оранжевая — укрытие 1/2, красная — нет линии. Типы врагов: ' + enemyTypes().join(', ')),
      );
    },
  },
  {
    id: 'world',
    name: 'МИР',
    build(b) {
      const s = num('', 'сид', 120);
      if (hasGame()) s.value = String(getGame().worldSeed);
      b.append(
        el('h4', {}, 'НОВАЯ ИГРА С СИДОМ (персонаж сохраняется)'),
        row(s, btn('Создать', () => (close(), seed(parseInt(s.value, 10) || 1))), btn('Случайный', () => (close(), seed()))),
        el('h4', {}, 'ПРОПУСТИТЬ ВРЕМЯ'),
        row(btn('+1 ч', () => skip(60)), btn('+6 ч', () => skip(360)), btn('+1 день', () => skip(1440)), btn('+7 дней', () => skip(7 * 1440))),
      );
    },
  },
  {
    id: 'console',
    name: 'КОНСОЛЬ',
    build(b) {
      const inp = txt('dbg.xp(1000)', 280);
      inp.style.width = '70%';
      const run = (): void => {
        try {
          const r = new Function('dbg', `return (${inp.value})`)(dbg);
          say(r === undefined ? 'ok' : r);
        } catch (e) {
          say(`ОШИБКА: ${(e as Error).message}`);
        }
      };
      inp.onkeydown = (e) => {
        if (e.key === 'Enter') run();
      };
      b.append(row(inp, btn('▶', run)), el('pre', { class: 'dim' }, HELP.map(([c, d]) => `${c.padEnd(28)} ${d}`).join('\n')));
    },
  },
];

function parseValue(s: string): number | boolean | string {
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s.trim() !== '' && !Number.isNaN(Number(s))) return Number(s);
  return s;
}

function render(): void {
  if (!body) return;
  body.textContent = '';
  const tab = TABS.find((t) => t.id === current) ?? TABS[0]!;
  tab.build(body);
  out = el('div', { id: 'dbg-out' });
  body.append(out);
  root?.querySelectorAll<HTMLButtonElement>('#dbg-head button[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === current));
}

function open(): void {
  ensure();
  root!.classList.add('open');
  render();
}

function close(): void {
  root?.classList.remove('open');
}

export function toggle(): void {
  if (root?.classList.contains('open')) close();
  else open();
}

function ensure(): void {
  if (root) return;
  document.head.append(el('style', { textContent: CSS }));
  const head = el('div', { id: 'dbg-head' });
  for (const t of TABS) {
    const b = el('button', { textContent: t.name });
    b.dataset.tab = t.id;
    b.onclick = () => {
      current = t.id;
      render();
    };
    head.append(b);
  }
  head.append(el('span', { class: 't' }, 'DEBUG'), btn('✕', () => close()));
  body = el('div', { id: 'dbg-body' });
  root = el('div', { id: 'dbg-panel' }, head, body);
  // Клавиши внутри панели не должны попадать в игру.
  for (const ev of ['keydown', 'keyup', 'keypress'] as const) root.addEventListener(ev, (e) => e.stopPropagation());
  document.body.append(root);
}

/** Триггеры: `~`, три пальца, долгий тап по правому верхнему углу. */
export function installPanel(): void {
  setPanelToggle(toggle);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Backquote' || e.key === '~' || e.key === '`') {
      if ((e.target as HTMLElement | null)?.tagName === 'INPUT') return;
      e.preventDefault();
      toggle();
    }
  });
  window.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length >= 3) toggle();
    },
    { passive: true },
  );
  // Долгий тап по углу (≈ часы HUD): окно 64×64 px в правом верхнем углу.
  let timer: number | undefined;
  const stop = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.clientX > window.innerWidth - 64 && e.clientY < 64) timer = window.setTimeout(toggle, 700);
    },
    true,
  );
  window.addEventListener('pointerup', stop, true);
  window.addEventListener('pointercancel', stop, true);
}
