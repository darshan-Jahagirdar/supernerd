"""Extract the Fox X-Men and Fantastic Four films, and flag animated MCU media.

Usage (from the project root):
    python3 -E -s pipeline/extract_films.py [marvel.db] [mcu.db] [out.db]

Defaults: data/parsed/marvel.db, data/parsed/mcu.db, data/parsed/films.db.
Both source DBs are opened read-only; the output DB is rebuilt from scratch.

Writes (Normal-mode film data, A8.1):
    films             one row per Fox film: title, year, franchise, reality
    film_appearances  who/what appears in each film, and in what role
    film_plot         each film's Plot field, cleaned, one row per section
Writes (mode filter for mcu.db, A8.1):
    mcu_media_flags   one row per mcu.db media title, with is_animated (0/1)

The MCU-era Deadpool & Wolverine and The Fantastic Four: First Steps are not
here: they are Easy-mode films and come from mcu.db.

Python 3.9 compatible, stdlib only.
"""
import json
import os
import re
import sqlite3
import sys
import time
from collections import Counter

from wikitext import clean, first_link, line_tags, resolve_redirects, sections

# marvel.db page title -> franchise. Deadpool 1-2 and The New Mutants count as
# Fox X-Men films (current default; the owner may veto it in progress.md).
FILMS = {
    'X-Men (film)': 'x-men',
    'X2 (film)': 'x-men',
    'X-Men: The Last Stand': 'x-men',
    'X-Men Origins: Wolverine (film)': 'x-men',
    'X-Men: First Class (film)': 'x-men',
    'The Wolverine (film)': 'x-men',
    'X-Men: Days of Future Past (film)': 'x-men',
    'Deadpool (film)': 'x-men',
    'X-Men: Apocalypse': 'x-men',
    'Logan (film)': 'x-men',
    'Deadpool 2': 'x-men',
    'Dark Phoenix (film)': 'x-men',
    'The New Mutants (film)': 'x-men',
    'Fantastic Four (2005 film)': 'fantastic-four',
    'Fantastic Four: Rise of the Silver Surfer (film)': 'fantastic-four',
    'Fantastic Four (2015 film)': 'fantastic-four',
}

SECTION_RE = re.compile(r"^'''\s*(.+?)\s*:?\s*'''\s*:?\s*$")
YEAR_RE = re.compile(r'\b(19|20)\d{2}\b')
EARTH_RE = re.compile(r'\((Earth-[^()]+)\)\s*$')
MAIN_ROLES = ('featured characters', 'supporting characters', 'antagonists')
ROLE_FIXES = {'realties': 'realities'}  # typos seen in the wiki's role headers

# Animated MCU media: the wiki's lead sentence says so ("is an animated ...",
# "web animated series", "animated short film"), or the page is in an
# "Animated ..." category.
ANIMATED_RE = re.compile(r'\banimat', re.I)
ANIMATED_CAT_RE = re.compile(r'\[\[Category:\s*Animated\b', re.I)
LEAD_BOLD_RE = re.compile(r"^'''.+", re.M)
# Animated titles the two rules above miss, with the evidence.
EXTRA_ANIMATED = {
    'The Untold Tales of the Eternals': 'manual: season text says "animated short episodes"',
}
# The shows P02 names; each run reports each one's flag (or that it is absent).
LISTED_ANIMATED = ("What If...?", "X-Men '97", "I Am Groot",
                   "Your Friendly Neighborhood Spider-Man", "Eyes of Wakanda", "Marvel Zombies")

SCHEMA = """
CREATE TABLE films (title TEXT PRIMARY KEY, year INTEGER, franchise TEXT, reality TEXT,
                    release_date TEXT);
CREATE TABLE film_appearances (film TEXT, entity TEXT, role TEXT, tags TEXT);
CREATE TABLE film_plot (film TEXT, section TEXT, ordinal INTEGER, text TEXT);
CREATE TABLE mcu_media_flags (title TEXT PRIMARY KEY, kind TEXT, series TEXT,
                    is_animated INTEGER, reason TEXT);
CREATE INDEX idx_fapp_film ON film_appearances(film);
CREATE INDEX idx_fapp_entity ON film_appearances(entity);
CREATE INDEX idx_fplot_film ON film_plot(film);
CREATE INDEX idx_flags_animated ON mcu_media_flags(is_animated);
"""


# --------------------------------------------------------------------------- #
# Films (marvel.db)
# --------------------------------------------------------------------------- #

def parse_appearances(value):
    """Yield (role, entity_title, tags) from a film's Appearances field.

    Same shape as the comic Appearing# fields: '''Role:''' headers, then
    bulleted lines (nested ** lines included) whose first link is the entity.
    """
    role = 'unsorted'
    for raw in value.split('\n'):
        line = raw.strip()
        if not line:
            continue
        sec = SECTION_RE.match(line)
        if sec:
            role = sec.group(1).strip().lower()
            role = ROLE_FIXES.get(role, role)
            continue
        if not line.startswith('*'):
            continue
        ent = first_link(line)
        if ent:
            yield role, ent, line_tags(line)


def plot_sections(value):
    """Yield (section, ordinal, text): cleaned paragraphs, one row per section."""
    ordinal = 0
    for _level, heading, content in sections(value or ''):
        paras = [clean(p) for p in re.split(r'\n\s*\n', content)]
        text = '\n\n'.join(p for p in paras if p)
        if text:
            yield ('Plot' if heading == '(lead)' else heading), ordinal, text
            ordinal += 1


def film_reality(rows):
    """Most common Earth among the film's main cast (all roles as fallback)."""
    for pick in (lambda r: r[0] in MAIN_ROLES, lambda r: True):
        c = Counter(m.group(1) for r in rows if pick(r) for m in [EARTH_RE.search(r[1])] if m)
        if c:
            return c.most_common(1)[0][0]
    return None


def extract_films(db):
    missing = []
    for title, franchise in FILMS.items():
        row = db.execute("SELECT params FROM m.pages WHERE title = ? AND kind = 'film'",
                         (title,)).fetchone()
        if row is None:
            missing.append(title)
            continue
        params = json.loads(row[0])
        apps, seen = [], set()
        for role, ent, tags in parse_appearances(params.get('Appearances', '')):
            if (role, ent) not in seen:
                seen.add((role, ent))
                apps.append((role, ent, tags))
        release = clean(params.get('Release Date') or params.get('US Release Date')) or None
        ym = YEAR_RE.search(release or '')
        db.execute('INSERT INTO films VALUES (?,?,?,?,?)',
                   (title, int(ym.group()) if ym else None, franchise, None, release))
        db.executemany('INSERT INTO film_appearances VALUES (?,?,?,?)',
                       [(title, ent, role, tags) for role, ent, tags in apps])
        db.executemany('INSERT INTO film_plot VALUES (?,?,?,?)',
                       [(title, s, o, t) for s, o, t in plot_sections(params.get('Plot'))])
    # Resolve links through marvel.db's redirects (unqualified `redirects`
    # resolves to the attached m.redirects), then drop duplicates it creates.
    resolve_redirects(db, 'film_appearances', 'entity')
    db.execute("""DELETE FROM film_appearances WHERE rowid NOT IN
                  (SELECT min(rowid) FROM film_appearances GROUP BY film, entity, role)""")
    for (title,) in db.execute('SELECT title FROM films').fetchall():
        rows = db.execute('SELECT role, entity FROM film_appearances WHERE film = ?',
                          (title,)).fetchall()
        db.execute('UPDATE films SET reality = ? WHERE title = ?', (film_reality(rows), title))
    return missing


# --------------------------------------------------------------------------- #
# Animated flags (mcu.db)
# --------------------------------------------------------------------------- #

def lead_sentence(body):
    """The page's opening sentence: the first line that starts in bold."""
    m = LEAD_BOLD_RE.search(body or '')
    if not m:
        return ''
    line = re.sub(r'<ref[^>]*>.*?</ref>|<ref[^>]*/>', '', m.group(), flags=re.S)
    return line.split('. ', 1)[0]


def own_animated(title, body):
    if title in EXTRA_ANIMATED:
        return EXTRA_ANIMATED[title]
    if ANIMATED_CAT_RE.search(body or ''):
        return 'category'
    if ANIMATED_RE.search(lead_sentence(body)):
        return 'lead sentence'
    return None


def flag_animated(db):
    rows = db.execute("""SELECT md.title, md.kind, p.body, json_extract(p.params, '$.season')
                         FROM u.media md LEFT JOIN u.pages p ON p.title = md.title""").fetchall()
    top = {}  # series / film / short -> reason or None
    for title, kind, body, _ in rows:
        if kind not in ('season', 'episode'):
            top[title] = own_animated(title, body)
    out = []
    for title, kind, body, season in rows:
        series, reason = None, None
        if kind in ('season', 'episode'):
            link = first_link(season) if kind == 'episode' else title
            if link and '/' in link:
                series = link.split('/', 1)[0]
            if series in top:
                reason = ('series: ' + top[series]) if top[series] else None
            else:
                reason = own_animated(title, body)
        else:
            reason = top[title]
        out.append((title, kind, series, 1 if reason else 0, reason))
    db.executemany('INSERT INTO mcu_media_flags VALUES (?,?,?,?,?)', out)


# --------------------------------------------------------------------------- #
# Main
# --------------------------------------------------------------------------- #

def main(marvel, mcu, out):
    t0 = time.time()
    for path in (marvel, mcu):
        if not os.path.exists(path):
            sys.exit(f'Missing source DB: {path}')
    if os.path.exists(out):
        os.remove(out)
    db = sqlite3.connect(out, uri=True)
    db.execute('ATTACH DATABASE ? AS m', (f'file:{os.path.abspath(marvel)}?mode=ro',))
    db.executescript(SCHEMA)

    missing = extract_films(db)
    # Attach mcu.db only now, so `redirects` above could only mean marvel.db's.
    db.execute('ATTACH DATABASE ? AS u', (f'file:{os.path.abspath(mcu)}?mode=ro',))
    flag_animated(db)
    db.commit()

    films = db.execute('SELECT count(*) FROM films').fetchone()[0]
    apps = db.execute('SELECT count(*) FROM film_appearances').fetchone()[0]
    plots = db.execute('SELECT count(*), count(DISTINCT film) FROM film_plot').fetchone()
    anim = db.execute('SELECT count(*) FROM mcu_media_flags WHERE is_animated = 1').fetchone()[0]
    media = db.execute('SELECT count(*) FROM mcu_media_flags').fetchone()[0]
    listed = []
    for show in LISTED_ANIMATED:
        r = db.execute('SELECT is_animated FROM mcu_media_flags WHERE title = ?', (show,)).fetchone()
        listed.append(f"{show}={'absent' if r is None else r[0]}")
    db.close()
    print('Listed animated shows: ' + ', '.join(listed))
    if missing:
        print('Missing film pages: ' + ', '.join(missing))
    print(f'Done: {films} films, {apps:,} appearances, {plots[0]} plot sections '
          f'({plots[1]} films with a plot); {anim}/{media} mcu media flagged animated '
          f'in {time.time() - t0:.1f}s -> {out}')


if __name__ == '__main__':
    args = sys.argv[1:]
    if len(args) > 3 or (args and args[0] in ('-h', '--help')):
        sys.exit(__doc__)
    defaults = ['data/parsed/marvel.db', 'data/parsed/mcu.db', 'data/parsed/films.db']
    main(*(args + defaults[len(args):]))
