"""Resolver acceptance test for P03.

Usage (from the project root):
    python3 -E -s pipeline/test_resolver.py [library.db]

For each name and mode, checks the best entity per universe:
  - Easy gives the MCU entity and nothing from the Fox films or the comics.
  - Normal adds the Fox film entity where one exists.
  - Hard also gives the Earth-616 entity.
"Captain America" is mode-aware: Sam Wilson in the MCU, Steve Rogers in the comics.
Exits 1 if any case fails. Python 3.9 compatible, stdlib only.
"""
import sys

from resolver import DEFAULT_DB, open_db, resolve

# name -> (MCU title, Fox title or None, Earth-616 title)
CASES = [
    ('Tony', 'Iron Man', None, 'Anthony Stark (Earth-616)'),
    ('Iron Man', 'Iron Man', None, 'Anthony Stark (Earth-616)'),
    ('Logan', 'Wolverine', 'James Howlett (Earth-41578)', 'James Howlett (Earth-616)'),
    ('Wolverine', 'Wolverine', 'James Howlett (Earth-41578)', 'James Howlett (Earth-616)'),
    ('Doom', 'Doctor Doom', 'Victor von Doom (Earth-121698)', 'Victor von Doom (Earth-616)'),
    ('Victor von Doom', 'Doctor Doom', 'Victor von Doom (Earth-121698)', 'Victor von Doom (Earth-616)'),
    ('Wanda', 'Scarlet Witch', None, 'Wanda Maximoff (Earth-616)'),
    ('Scarlet Witch', 'Scarlet Witch', None, 'Wanda Maximoff (Earth-616)'),
    ('Sam Wilson', 'Captain America', None, 'Samuel Wilson (Earth-616)'),
    ('Captain America', 'Captain America', None, 'Steven Rogers (Earth-616)'),
    # P17b nickname overrides (pipeline/alias_overrides.csv): the main MCU pages.
    ('Bucky', 'Winter Soldier', None, 'James Buchanan Barnes (Earth-616)'),
    ('Natasha', 'Natasha Romanoff', None, 'Natalia Romanova (Earth-616)'),
]


def check(db, name, mcu, fox, comics):
    """Returns a list of (mode, ok, detail)."""
    out = []
    for mode in ('easy', 'normal', 'hard'):
        best = resolve(db, name, mode)['best']
        got = {u: best[u]['title'] for u in best if best[u]['kind'] == 'character'}
        want = {'mcu': mcu}
        if mode in ('normal', 'hard') and fox:
            want['fox'] = fox
        if mode == 'hard':
            want['comics'] = comics
        ok = all(got.get(u) == t for u, t in want.items())
        if mode == 'easy':
            ok = ok and set(best) == {'mcu'}
        if mode == 'normal':
            ok = ok and 'comics' not in best
        detail = ', '.join(f'{u}={got.get(u)}' for u in ('mcu', 'fox', 'comics') if u in got or u in want)
        out.append((mode, ok, detail))
    return out


def main(argv):
    db = open_db(argv[0] if argv else DEFAULT_DB)
    fails = 0
    for name, mcu, fox, comics in CASES:
        for mode, ok, detail in check(db, name, mcu, fox, comics):
            fails += not ok
            print(f"{'PASS' if ok else 'FAIL'}  {name!r:20} {mode:6}  {detail}")
    total = len(CASES) * 3
    print(f'{total - fails}/{total} passed')
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main(sys.argv[1:])
