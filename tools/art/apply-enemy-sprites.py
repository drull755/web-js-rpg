#!/usr/bin/env python3
"""Точечно ставит своим врагам кадр из листа actors: меняет только "sprite", убирает "tint"
(и "scale" у тех, чей новый кадр уже крупный — 32×32/48×48). Остальные поля и форматирование не трогает.
Запуск: python3 tools/art/apply-enemy-sprites.py"""
import json, os, re, sys

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
SPRITES = {
    'ch2_mast_crawler': 'enemy-mast-crawler', 'ch2_repair_drone': 'enemy-repair-drone', 'ch2_boss_jammer': 'enemy-boss-jammer',
    'ch3_boss_crane': 'enemy-boss-crane',
    'ch4_mud_lurker': 'enemy-mud-lurker', 'ch4_midge_cloud': 'enemy-midge-cloud', 'ch4_boss_brood': 'enemy-boss-brood',
    'ch5_glass_scorpion': 'enemy-glass-scorpion', 'ch5_weather_drone': 'enemy-weather-drone', 'ch5_boss_maw': 'enemy-boss-maw',
    'ch6_ruin_stalker': 'enemy-ruin-stalker', 'ch6_nabat_scout': 'enemy-nabat-scout', 'ch6_boss_binder': 'enemy-boss-binder',
    'ch7_sapper_spider': 'enemy-sapper-spider', 'ch7_repair_spider': 'enemy-repair-spider', 'ch7_boss_hammer': 'enemy-boss-hammer',
    'ch8_seeker': 'enemy-seeker', 'ch8_siege_drone': 'enemy-siege-drone', 'ch8_boss_prime_seeker': 'enemy-boss-prime-seeker',
    'ch9_spotter_drone': 'enemy-spotter-drone', 'ch9_echo': 'enemy-echo', 'ch9_boss_avalanche': 'enemy-boss-avalanche',
    'ch10_praetorian': 'enemy-praetorian', 'ch10_swarm': 'enemy-swarm', 'ch10_assembler': 'enemy-assembler',
    'ch10_thermite_spider': 'enemy-thermite-spider', 'ch10_boss_nabat': 'enemy-boss-nabat',
}
DROP_SCALE = {'ch4_boss_brood', 'ch5_boss_maw', 'ch10_boss_nabat'}
# фаза 2 Переплётчика: вместо красного оттенка — свой кадр «ядра без оболочки»
PHASE_SPRITE = {'ch6_boss_binder': 'enemy-boss-binder-core'}


def top_level_span(text, start):
    """Границы объекта врага, начинающегося с '{' в позиции start."""
    depth, i, in_str = 0, start, False
    while i < len(text):
        c = text[i]
        if in_str:
            if c == '\\': i += 1
            elif c == '"': in_str = False
        elif c == '"': in_str = True
        elif c in '{[': depth += 1
        elif c in '}]':
            depth -= 1
            if depth == 0: return i + 1
        i += 1
    raise ValueError('незакрытый объект')


def strip_field(body, name, depth1_only=True):
    """Удаляет поле name (строка/число) на верхнем уровне объекта вместе с переводом строки."""
    out, depth, i, in_str = [], 0, 0, False
    pat = re.compile(r'[ \t]*"%s":\s*("[^"]*"|-?[0-9.]+),?[ \t]*\n?' % name)
    while i < len(body):
        c = body[i]
        if not in_str and depth == 1 and body.startswith('"%s"' % name, i):
            ls = body.rfind('\n', 0, i) + 1
            m = pat.match(body, ls)
            if m:
                del out[len(out) - (i - ls):]
                i = m.end()
                continue
        if in_str:
            if c == '\\': out.append(c); i += 1; out.append(body[i]); i += 1; continue
            if c == '"': in_str = False
        elif c == '"': in_str = True
        elif c in '{[': depth += 1
        elif c in '}]': depth -= 1
        out.append(c)
        i += 1
    return ''.join(out)


def main():
    edir = os.path.join(ROOT, 'content', 'enemies')
    done = set()
    for f in sorted(os.listdir(edir)):
        if not re.match(r'ch\d+\.json$', f): continue
        p = os.path.join(edir, f)
        text = open(p, encoding='utf-8').read()
        for eid, sprite in SPRITES.items():
            m = re.search(r'"id":\s*"%s"' % re.escape(eid), text)
            if not m: continue
            start = text.rfind('{', 0, m.start())
            end = top_level_span(text, start)
            body = text[start:end]
            body = re.sub(r'("sprite":\s*)"[^"]*"', r'\1"%s"' % sprite, body, count=1)
            body = strip_field(body, 'tint')
            if eid in DROP_SCALE: body = strip_field(body, 'scale')
            if eid in PHASE_SPRITE:
                body = re.sub(r'"tint":\s*"[^"]*"', '"sprite": "%s"' % PHASE_SPRITE[eid], body)
            text = text[:start] + body + text[end:]
            done.add(eid)
        json.loads(text)
        open(p, 'w', encoding='utf-8').write(text)
    missing = set(SPRITES) - done
    print('обновлено врагов:', len(done), 'не найдено:', sorted(missing))
    return 1 if missing else 0


sys.exit(main())
