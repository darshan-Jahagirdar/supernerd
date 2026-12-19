"""Parse the Marvel Cinematic Universe Wiki (Fandom) XML dump into SQLite.

Usage (from the project root):
    python3 -E -s pipeline/parse_mcu.py <dump.xml> <out.db> [patch.xml ...]

Patches come from topup.py; list them oldest first. The newest copy of a page wins.

Unlike the comics wiki, MCU pages often open with banners before the infobox,
use lowercase fields, and keep the story in body sections (Biography ->
"Meeting James Barnes" ...). Variants are subpages: "Scarlet Witch/Stark-Exiled
Hulk". Writes:
    pages              every infobox page: kind, variant, fields (JSON), body wikitext
    characters         one row per character page, key fields cleaned
    media              films, series, seasons, episodes, one-shots, specials
    media_appearances  who/what appears in each film/episode, and how
    redirects          alias titles -> real page

Python 3.9 compatible, stdlib only.
"""
import json
import re
import sqlite3
import sys
import time

from wikitext import clean, first_link, iter_pages, line_tags, resolve_redirects, sections, template_params

INFOBOXES = [
    'Character', 'Actor', 'Location', 'Filmmaker', 'Organization', 'Item', 'Conflict',
    'Event', 'Episode', 'Music', 'Universe', 'War', 'Vehicle', 'Book', 'Race', 'Project',
    'InUniverseMedia', 'Soundtrack', 'Comic', 'Armor', 'Timeline', 'Song', 'Season',
    'Comicmaker', 'Movie', 'Game', 'DVD', 'Concept', 'TV', 'Theme Park', 'Guidebook',
    'Web Series', 'Trial', 'Phase', 'One-Shot', 'Documentary', 'Author',
]
INFOBOX_RE = re.compile(r'\{\{\s*(' + '|'.join(re.escape(n) for n in INFOBOXES) + r')\s*(?:\n|\|)')
MEDIA_KINDS = {'movie', 'episode', 'tv', 'season', 'one-shot', 'web_series', 'documentary'}
# Appearances subsections we skip: the list is too generic to help retrieval.
SKIP_ROLES = {'locations'}
NOTE_RE = re.compile(r'<small>\s*\((.*?)\)\s*</small>', re.S)


def kind_of(name):
    return name.strip().lower().replace(' ', '_')


def aliases_of(value):
    """'alias' may be a nested {{Alias|primary=..|codenames=..}} template."""
    if not value:
        return None
    i = value.find('{{Alias')
    if i >= 0:
        sub, _ = template_params(value, i)
        vals = [clean(v) for v in sub.values() if clean(v)]
        return '; '.join(vals) or None
    return clean(value) or None


def parse_media_appearances(body):
    """Yield (role, entity, tags) from a film/episode page body.

    Cast lines look like "*[[Actor]] as [[Character]]"; everything under
    "Appearances" and "Mentioned Characters" is "*[[Entity]] <small>(note)</small>".
    """
    in_app = False
    for level, heading, content in sections(body):
        h = heading.lower()
        if level == 2:
            in_app = h == 'appearances'
        if h in ('cast', 'starring', 'guest stars', 'co-starring', 'main cast', 'guest starring'):
            role = 'cast'
        elif h.startswith('mentioned'):
            role = 'mentioned characters'
        elif in_app and level >= 3:
            role = h
        else:
            continue
        if role in SKIP_ROLES:
            continue
        for raw in content.split('\n'):
            line = raw.strip()
            if not line.startswith('*'):
                continue
            if role == 'cast':
                if ' as ' not in line:
                    continue
                ent = first_link(line.split(' as ', 1)[1])
            else:
                ent = first_link(line)
            if not ent:
                continue
            notes = '; '.join(clean(n) for n in NOTE_RE.findall(line))
            tags = ','.join(t for t in (line_tags(line), notes) if t)
            yield role, ent, tags


SCHEMA = """
CREATE TABLE pages (title TEXT PRIMARY KEY, kind TEXT, variant TEXT, name TEXT,
                    params TEXT, body TEXT, text_len INTEGER);
CREATE TABLE characters (title TEXT PRIMARY KEY, base TEXT, variant TEXT, real_name TEXT,
                    aliases TEXT, species TEXT, gender TEXT, status TEXT, actor TEXT,
                    affiliation TEXT, movies TEXT, tv_series TEXT, bio_len INTEGER);
CREATE TABLE media (title TEXT PRIMARY KEY, kind TEXT, released TEXT, season TEXT,
                    director TEXT, writer TEXT, prev TEXT, next TEXT);
CREATE TABLE media_appearances (media TEXT, entity TEXT, role TEXT, tags TEXT);
CREATE TABLE redirects (src TEXT PRIMARY KEY, dst TEXT);
"""

INDEXES = """
CREATE INDEX idx_pages_kind ON pages(kind);
CREATE INDEX idx_chars_base ON characters(base);
CREATE INDEX idx_mapp_entity ON media_appearances(entity);
CREATE INDEX idx_mapp_media ON media_appearances(media);
CREATE INDEX idx_redirects_dst ON redirects(dst);
"""


def main(dump, out, patches=()):
    db = sqlite3.connect(out)
    db.executescript('PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;')
    db.executescript(SCHEMA)
    sql = {
        'pages': 'INSERT OR REPLACE INTO pages VALUES (?,?,?,?,?,?,?)',
        'characters': 'INSERT OR REPLACE INTO characters VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
        'media': 'INSERT OR REPLACE INTO media VALUES (?,?,?,?,?,?,?,?)',
        'media_appearances': 'INSERT INTO media_appearances VALUES (?,?,?,?)',
        'redirects': 'INSERT OR REPLACE INTO redirects VALUES (?,?)',
    }
    buf = {k: [] for k in sql}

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
        m = INFOBOX_RE.search(text[:30000])
        if not m:
            continue
        kind = kind_of(m.group(1))
        params, end = template_params(text, m.start())
        body = text[end:]
        base, _, variant = title.partition('/')
        variant = variant or None
        name = clean(params.get('title') or params.get('name') or params.get('real name') or '') or None
        buf['pages'].append((title, kind, variant, name,
                             json.dumps(params, ensure_ascii=False), body, len(text)))

        if kind == 'character':
            # Biography = the level-2 "Biography" heading plus all its subsections.
            bio_len, in_bio = 0, False
            for lvl, h, c in sections(body):
                if lvl == 2:
                    in_bio = h.lower() == 'biography'
                if in_bio:
                    bio_len += len(c)
            buf['characters'].append((
                title, base, variant, clean(params.get('real name')) or None,
                aliases_of(params.get('alias')), clean(params.get('species')) or None,
                clean(params.get('gender')) or None, clean(params.get('status')) or None,
                clean(params.get('actor')) or None, clean(params.get('affiliation')) or None,
                clean(params.get('movie')) or None, clean(params.get('tv series')) or None,
                bio_len))
        elif kind in MEDIA_KINDS:
            released = params.get('release') or params.get('first aired') or params.get('released') \
                or params.get('dates') or params.get('first')
            buf['media'].append((
                title, kind, clean(released) or None, clean(params.get('season')) or None,
                clean(params.get('director')) or None, clean(params.get('writer')) or None,
                first_link(params.get('Prev') or params.get('previous') or ''),
                first_link(params.get('Next') or params.get('next') or '')))
            for role, ent, tags in parse_media_appearances(body):
                buf['media_appearances'].append((title, ent, role, tags))

        seen += 1
        if seen % 10000 == 0:
            print(f'  {seen:,} infobox pages  ({time.time() - t0:.0f}s)', flush=True)
        flush()

    flush(force=True)
    print('Resolving redirects...', flush=True)
    resolve_redirects(db, 'media_appearances', 'entity')
    print('Indexing...', flush=True)
    db.executescript(INDEXES)
    db.commit()
    db.close()
    print(f'Done: {seen:,} infobox pages in {time.time() - t0:.0f}s -> {out}')


if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], sys.argv[3:])
