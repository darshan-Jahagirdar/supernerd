"""Resolve a player's words to library entities for one mode (P03).

Usage (from the project root):
    python3 -E -s pipeline/resolver.py <mode> <name> [library.db]

    mode: easy | normal | hard. A mode sees aliases with mode_min <= mode,
    so Easy sees only MCU entities, Normal adds the Fox films, Hard adds the
    comics.

The same norm() builds aliases.alias_norm in build_entities.py, so the
player's text and the stored aliases are normalized the same way.

Python 3.9 compatible, stdlib only.
"""
import re
import sqlite3
import sys
import unicodedata

MODES = ('easy', 'normal', 'hard')
MODE_RANK = {m: i for i, m in enumerate(MODES)}
UNIVERSES = ('mcu', 'fox', 'comics')
DEFAULT_DB = 'data/parsed/library.db'


def norm(s):
    """Text -> alias key: lowercase ASCII words, single spaces.

    "Victor von Doom" -> "victor von doom"; "Spider-Man" -> "spider man";
    "Dr. Strange" -> "dr strange"; "Darkhölme" -> "darkholme".
    """
    if not s:
        return ''
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(c for c in s if not unicodedata.combining(c))
    s = s.lower().replace('&', ' and ')
    s = re.sub(r"['\u2019\u2018.]", '', s)  # O'Neil -> oneil, Dr. -> dr
    s = re.sub(r'[^a-z0-9]+', ' ', s)
    return s.strip()


def open_db(path=DEFAULT_DB):
    return sqlite3.connect(f'file:{path}?mode=ro', uri=True)


def resolve(db, text, mode, limit=10):
    """Resolve `text` for `mode`.

    Returns {'query', 'mode', 'best': {universe: entity}, 'candidates': [...]}.
    Each entity is a dict: id, title, name, universe, kind, weight, links
    (its entity_links counterparts that the mode can see). `best` holds the
    top-weighted entity per universe the mode allows; `candidates` is every
    match, best first.
    """
    if mode not in MODE_RANK:
        raise ValueError(f'unknown mode {mode!r}')
    key = norm(text)
    allowed = MODES[:MODE_RANK[mode] + 1]
    marks = ','.join('?' * len(allowed))
    rows = db.execute(f"""
        SELECT e.id, e.title, e.name, e.universe, e.kind, MAX(a.weight) w
        FROM aliases a JOIN entities e ON e.id = a.entity_id
        WHERE a.alias_norm = ? AND a.mode_min IN ({marks})
        GROUP BY e.id ORDER BY w DESC, e.id""", (key, *allowed)).fetchall()
    cands = [dict(id=r[0], title=r[1], name=r[2], universe=r[3], kind=r[4],
                  weight=r[5]) for r in rows]
    best = {}
    for c in cands:
        best.setdefault(c['universe'], c)
    for c in best.values():
        c['links'] = linked(db, c['id'], allowed)
    return {'query': text, 'mode': mode, 'best': best, 'candidates': cands[:limit]}


def linked(db, entity_id, allowed):
    marks = ','.join('?' * len(allowed))
    rows = db.execute(f"""
        SELECT e.title, e.universe, l.relation FROM entity_links l
        JOIN entities e ON e.id = CASE WHEN l.a = ? THEN l.b ELSE l.a END
        WHERE (l.a = ? OR l.b = ?) AND e.mode_min IN ({marks})
        ORDER BY e.universe, e.title""", (entity_id, entity_id, entity_id, *allowed)).fetchall()
    return [dict(title=r[0], universe=r[1], relation=r[2]) for r in rows]


def main(argv):
    if len(argv) < 2:
        sys.exit(__doc__)
    db = open_db(argv[2] if len(argv) > 2 else DEFAULT_DB)
    out = resolve(db, argv[1], argv[0])
    for u in UNIVERSES:
        if u in out['best']:
            b = out['best'][u]
            print(f"{u:7} {b['title']}  (w={b['weight']})")
            for ln in b['links']:
                print(f"          {ln['relation']}: {ln['title']} [{ln['universe']}]")
    print('candidates:', ', '.join(f"{c['title']} [{c['universe']}] {c['weight']}"
                                   for c in out['candidates']))


if __name__ == '__main__':
    main(sys.argv[1:])
