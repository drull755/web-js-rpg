import { afterEach, describe, expect, it } from 'vitest';
import { genderize, setLocale, t } from '../src/core/i18n';
import { newCharacter } from '../src/model/character';
import { clearGame, newGame } from '../src/model/game';
import { emptyInventory } from '../src/model/inventory';
import { findNpcDef } from '../src/npcs/content';
import { checkCondition } from '../src/quests/engine';
import { getQuestDef } from '../src/quests';
import { restoreState, snapshot } from '../src/save';
import { currentView, setStorySource, startDialogue, inkVariable } from '../src/story';
import { compileInk } from '../src/story/compile';
import mainStory from '../content/story/main.ink';
import mainStoryEn from '../content/story/main.ink?locale=en';
import type { Gender } from '../src/model/types';

function start(gender: Gender): void {
  newGame({ character: newCharacter('Тест', gender), inventory: emptyInventory() }, 1);
}

afterEach(() => {
  clearGame();
  setLocale('ru');
  setStorySource(null);
});

describe('пол героя: модель и сохранения', () => {
  it('newCharacter по умолчанию мужчина, пол задаётся вторым аргументом', () => {
    expect(newCharacter('x').gender).toBe('m');
    expect(newCharacter('x', 'f').gender).toBe('f');
  });

  it('старое сохранение без gender читается как мужчина, формат не меняется', () => {
    start('m');
    const raw = JSON.parse(JSON.stringify(snapshot(newGameState()))) as { player: { character: Record<string, unknown> } };
    delete raw.player.character.gender;
    expect(restoreState(raw).player.character.gender).toBe('m');
  });

  it('женский пол переживает сохранение, мусорное значение — ошибка схемы', () => {
    start('f');
    const raw = JSON.parse(JSON.stringify(snapshot(newGameState()))) as { player: { character: Record<string, unknown> } };
    expect(restoreState(raw).player.character.gender).toBe('f');
    raw.player.character.gender = 'x';
    expect(() => restoreState(raw)).toThrow(/gender/);
  });
});

import { getGame } from '../src/model/game';
function newGameState() {
  return getGame();
}

describe('пол героя: ink', () => {
  it('gender синхронизируется перед каждым разговором, g() выбирает форму (ru)', () => {
    start('m');
    expect(startDialogue('mentor_rusty', 'mentor_rusty').lines.join(' ')).toContain('Очнулся, значит');
    expect(inkVariable('gender')).toBe('m');
    start('f');
    const v = startDialogue('mentor_rusty', 'mentor_rusty');
    expect(inkVariable('gender')).toBe('f');
    expect(v.lines.join(' ')).toContain('Очнулась, значит');
  });

  it('g() работает и в английской истории', () => {
    setLocale('en');
    start('f');
    const { json } = compileInk(
      'INCLUDE externals.ink\nINCLUDE common.ink\n=== t ===\nGood to see you, {g("sir", "ma\'am")}.\n-> END',
      't.ink',
      { resolve: (n) => new URL(`../content/story/${n === 'externals.ink' ? '' : 'en/'}${n}`, import.meta.url).pathname, read: (p) => nodeRead(p) },
    );
    setStorySource(json);
    expect(startDialogue('t').lines).toEqual(["Good to see you, ma'am."]);
    start('m');
    expect(startDialogue('t').lines).toEqual(['Good to see you, sir.']);
    expect(currentView()).not.toBeNull();
  });

  it('английская главная история собирается с gender и g()', () => {
    expect(JSON.stringify(mainStoryEn)).toContain('"gender"');
    expect(JSON.stringify(mainStory)).toContain('"g"');
  });
});

describe('пол героя: тексты и квесты', () => {
  it('genderize выбирает форму {g:он|она}', () => {
    expect(genderize('Ты {g:услышал|услышала}.', 'm')).toBe('Ты услышал.');
    expect(genderize('Ты {g:услышал|услышала}.', 'f')).toBe('Ты услышала.');
    expect(genderize('без форм')).toBe('без форм');
  });

  it('t() подставляет форму по полу героя в игре', () => {
    start('f');
    expect(genderize('{g:он|она}')).toBe('она');
    start('m');
    expect(genderize('{g:он|она}')).toBe('он');
    expect(t('create.gender.f')).toBe('ЖЕН');
  });

  it('текст квеста и реплики NPC подбираются по полу', () => {
    start('f');
    const q = getQuestDef('side_sanya_runaway')!;
    expect(JSON.stringify(q)).toContain('ты услышала');
    expect(JSON.stringify(q)).not.toContain('{g:');
    expect((findNpcDef('villager_mila')?.lines ?? []).join(' ')).toContain('одна');
    start('m');
    expect(JSON.stringify(getQuestDef('side_sanya_runaway')!)).toContain('ты услышал');
  });

  it('условие квеста { gender }', () => {
    start('f');
    expect(checkCondition({ gender: 'f' })).toBe(true);
    expect(checkCondition({ gender: 'm' })).toBe(false);
    expect(checkCondition({ not: { gender: 'm' } })).toBe(true);
    start('m');
    expect(checkCondition({ gender: 'f' })).toBe(false);
  });
});

interface NodeFs {
  readFileSync(p: string, enc: 'utf8'): string;
}
const fsName = 'node:fs';
const nodeFs = (await import(/* @vite-ignore */ fsName)) as NodeFs;
function nodeRead(p: string): string {
  return nodeFs.readFileSync(p, 'utf8');
}
