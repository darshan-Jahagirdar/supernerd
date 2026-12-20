"""Parse the Marvel Database (Fandom) XML dump into a SQLite library.

Usage (from the project root):
    python3 -E -s pipeline/parse_marvel.py <dump.xml> <out.db> [patch.xml ...]

Patches come from topup.py; list them oldest first. The newest copy of a page wins.

Streams the dump (never loads it whole), keeps only main-namespace pages,
and writes:
    pages        every content page: kind, reality, all template fields (JSON)
    characters   one row per character page, key fields cleaned
    issues       one row per comic issue
    appearances  who/what appears in which issue story, and in what role
    realities    Earth numbers and their names
    redirects    alias titles -> real page (e.g. "Cap" style nicknames)

Python 3.9 compatible, stdlib only.
"""
import json
import re
import sqlite3
import sys
import time

from wikitext import clean, first_link, iter_pages, line_tags, resolve_redirects, template_params

# The infobox, at the start of a line anywhere in the first INFOBOX_WINDOW characters. Big pages
# (Peter Parker (Earth-616), S.H.I.E.L.D.) open with other templates or prose before it, and some
# put it right after a notice template's closing braces or a one-line comment
# ("}}{{Marvel Database:Character Template", "<!-- note -->{{Marvel Database:...").
KIND_RE = re.compile(r'^(?:[ \t]*(?:\}\}|<!--.*?-->|-->))*[ \t]*(\{\{)\s*Marvel Database:\s*([A-Za-z ]+?)\s+Template',
                     re.I | re.M)
INFOBOX_WINDOW = 30000
REALITY_IN_TITLE_RE = re.compile(r'\(([^()]+)\)\s*$')
ISSUE_TITLE_RE = re.compile(r'^(.*?) Vol (\d+) (.+)$')
APPEARING_KEY_RE = re.compile(r'^Appearing(\d+)$')
SECTION_RE = re.compile(r"^'''\s*(.+?)\s*:?\s*'''\s*:?\s*$")

# --------------------------------------------------------------------------- #
# Marvel-specific helpers
# --------------------------------------------------------------------------- #

def norm_reality(r):
    """'616' / 'earth-616' / 'Earth 616' -> 'Earth-616'; names pass through."""
    if not r:
        return None
    r = r.strip()
    m = re.match(r'^(?:earth[-\s]?)?(\d+(?:\.\d+)?[A-Za-z-]*)$', r, re.I)
    return 'Earth-' + m.group(1) if m else r


def reality_of(title, params):
    r = first_link(params.get('Reality', '')) or clean(params.get('Reality', ''))
    if r:
        return norm_reality(r)
    m = REALITY_IN_TITLE_RE.search(title)
    return norm_reality(m.group(1)) if m else None


def parse_appearances(value):
    """Yield (role, entity_title, tags) from one Appearing# field."""
    role = 'unsorted'
    for raw in value.split('\n'):
        line = raw.strip()
        if not line:
            continue
        sec = SECTION_RE.match(line)
        if sec:
            role = sec.group(1).strip().lower()
            continue
        if not line.startswith('*'):
            continue
        ent = first_link(line)
        if not ent:
            continue
        yield role, ent, line_tags(line)


# --------------------------------------------------------------------------- #
# Main
# --------------------------------------------------------------------------- #

SCHEMA = """
CREATE TABLE pages (title TEXT PRIMARY KEY, kind TEXT, reality TEXT, name TEXT,
                    params TEXT, text_len INTEGER);
CREATE TABLE characters (title TEXT PRIMARY KEY, name TEXT, current_alias TEXT,
                    reality TEXT, identity TEXT, gender TEXT, first_appearance TEXT,
                    aliases TEXT, affiliation TEXT, history_len INTEGER);
CREATE TABLE issues (title TEXT PRIMARY KEY, series TEXT, volume INTEGER, number TEXT,
                    release_date TEXT, year TEXT, month TEXT, story_titles TEXT,
                    writers TEXT, events TEXT, story_arcs TEXT);
CREATE TABLE appearances (issue TEXT, story INTEGER, entity TEXT, role TEXT, tags TEXT);
CREATE TABLE realities (title TEXT PRIMARY KEY, earth_number TEXT, aliases TEXT,
                    status TEXT, first_appearance TEXT);
CREATE TABLE redirects (src TEXT PRIMARY KEY, dst TEXT);
"""

INDEXES = """
CREATE INDEX idx_pages_kind ON pages(kind);
CREATE INDEX idx_chars_reality ON characters(reality);
CREATE INDEX idx_app_entity ON appearances(entity);
CREATE INDEX idx_app_issue ON appearances(issue);
CREATE INDEX idx_redirects_dst ON redirects(dst);
"""


def main(dump, out, patches=()):
    db = sqlite3.connect(out)
    db.executescript('PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;')
    db.executescript(SCHEMA)

    buf = {k: [] for k in ('pages', 'characters', 'issues', 'appearances', 'realities', 'redirects')}
    sql = {
        'pages': 'INSERT OR REPLACE INTO pages VALUES (?,?,?,?,?,?)',
        'characters': 'INSERT OR REPLACE INTO characters VALUES (?,?,?,?,?,?,?,?,?,?)',
        'issues': 'INSERT OR REPLACE INTO issues VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        'appearances': 'INSERT INTO appearances VALUES (?,?,?,?,?)',
        'realities': 'INSERT OR REPLACE INTO realities VALUES (?,?,?,?,?)',
        'redirects': 'INSERT OR REPLACE INTO redirects VALUES (?,?)',
    }

    def flush(force=False):
        for k, rows in buf.items():
            if rows and (force or len(rows) >= 5000):
                db.executemany(sql[k], rows)
                rows.clear()

    t0, seen = time.time(), 0
    for title, redirect, text in iter_pages(dump, patches):
        if redirect is not None:
            buf['redirects'].append((title, redirect))
            continue
        m = KIND_RE.search(text[:INFOBOX_WINDOW])
        if not m:
            continue
        kind = m.group(2).strip().lower().replace(' ', '_')
        params, _ = template_params(text, m.start(1))
        reality = reality_of(title, params)
        name = clean(params.get('Name') or params.get('Title') or '') or None
        buf['pages'].append((title, kind, reality, name,
                             json.dumps(params, ensure_ascii=False), len(text)))

        if kind == 'character':
            buf['characters'].append((
                title, name, clean(params.get('CurrentAlias')) or None, reality,
                clean(params.get('Identity')) or None, clean(params.get('Gender')) or None,
                clean(params.get('First')) or None, clean(params.get('Aliases')) or None,
                clean(params.get('Affiliation')) or None, len(params.get('History', ''))))
        elif kind == 'comic':
            im = ISSUE_TITLE_RE.match(title)
            series, vol, num = (im.group(1), int(im.group(2)), im.group(3)) if im else (None, None, None)
            stories = sorted((k for k in params if re.match(r'^StoryTitle\d+$', k)),
                             key=lambda k: int(k[10:]))
            writers = sorted(set(clean(v) for k, v in params.items() if k.startswith('Writer') and clean(v)))
            events = [first_link(v) or clean(v) for k, v in params.items() if re.match(r'^Event\d*$', k) and v]
            arcs = [first_link(v) or clean(v) for k, v in params.items() if re.match(r'^StoryArc\d*$', k) and v]
            buf['issues'].append((
                title, series, vol, num, clean(params.get('ReleaseDate')) or None,
                clean(params.get('Year')) or None, clean(params.get('Month')) or None,
                json.dumps([clean(params[k]) for k in stories], ensure_ascii=False),
                json.dumps(writers, ensure_ascii=False), json.dumps(events, ensure_ascii=False),
                json.dumps(arcs, ensure_ascii=False)))
            for k, v in params.items():
                am = APPEARING_KEY_RE.match(k)
                if am and v:
                    for role, ent, tags in parse_appearances(v):
                        buf['appearances'].append((title, int(am.group(1)), ent, role, tags))
        elif kind == 'reality':
            buf['realities'].append((
                title, clean(params.get('EarthNumber')) or None, clean(params.get('Aliases')) or None,
                clean(params.get('Status')) or None, clean(params.get('First')) or None))

        seen += 1
        if seen % 20000 == 0:
            flush()
            print(f'  {seen:,} content pages  ({time.time() - t0:.0f}s)', flush=True)
        else:
            flush()

    flush(force=True)
    print('Resolving redirects...', flush=True)
    resolve_redirects(db, 'appearances', 'entity')
    print('Indexing...', flush=True)
    db.executescript(INDEXES)
    db.commit()
    db.close()
    print(f'Done: {seen:,} content pages in {time.time() - t0:.0f}s -> {out}')


if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], sys.argv[3:])
