"""Build the entity and alias layer (P03): data/parsed/library.db.

Usage (from the project root):
    python3 -E -s pipeline/build_entities.py [--reuse-disambig]

Inputs (opened read-only, never changed):
    data/parsed/marvel.db, data/parsed/mcu.db, data/parsed/films.db
    data/extracted/marvel/enmarveldatabase_pages_current.xml   (disambiguation pages)
    data/extracted/mcu/marvelcinematicuniverse_pages_current.xml + data/updates/mcu_patch.xml
    pipeline/links_overrides.csv                               (hand fixes, committed)
Outputs:
    data/parsed/library.db   rebuilt from scratch each run
    data/review/links_top200.csv

--reuse-disambig copies the disambig and recovered tables from the previous
library.db instead of streaming both dumps again (about 30 s).

Recovered pages: parse_marvel.py only looks for the infobox in a page's first
400 characters, so some big pages (Peter Parker (Earth-616), Loki Laufeyson
(Earth-616), S.H.I.E.L.D.) are missing from marvel.db. The same dump stream
that reads disambiguation pages recovers their infobox fields here, without
changing marvel.db.

Tables (A9, plus a few debugging columns):
    entities      id, name, kind, universe (mcu|fox|comics), mode_min, title,
                  source, reality, pop (appearances that count for its mode)
    aliases       alias_norm, entity_id, mode_min, weight, source
    entity_links  a, b, relation (same_as|variant_of), method, confidence
    disambig      source, page, target, is_main   (raw disambiguation rows)
    recovered     title, kind, reality, name, current_alias, aliases  (pages marvel.db missed)

Universes and modes (A8.1):
    mcu     mcu.db characters, teams, items and events that appear in at least
            one live-action MCU title (animated-only ones are left out). easy.
    fox     marvel.db characters in the Fox film realities, plus every other
            character listed in a Fox film's appearances. normal.
    comics  every other marvel.db character, team, item and event. hard.
            Earth-199999 pages (the Marvel Database's copy of the MCU) are not
            entities: they only bridge MCU names to Earth-616 titles.

Alias weight = source weight x (1 + log10(1 + pop))^2, so for a shared name
("Tony", "Captain America") the most-appearing character wins inside each
universe. Python 3.9 compatible, stdlib only.
"""
import csv
import math
import os
import re
import sqlite3
import sys
import time
from collections import Counter, defaultdict

from parse_marvel import reality_of
from resolver import norm
from wikitext import LINK_RE, clean, iter_pages, norm_title, template_params

MARVEL_DB = 'data/parsed/marvel.db'
MCU_DB = 'data/parsed/mcu.db'
FILMS_DB = 'data/parsed/films.db'
OUT_DB = 'data/parsed/library.db'
TOP_CSV = 'data/review/links_top200.csv'
OVERRIDES = 'pipeline/links_overrides.csv'
ALIAS_OVERRIDES = 'pipeline/alias_overrides.csv'
MARVEL_DUMP = 'data/extracted/marvel/enmarveldatabase_pages_current.xml'
MCU_DUMP = 'data/extracted/mcu/marvelcinematicuniverse_pages_current.xml'
MCU_PATCHES = ['data/updates/mcu_patch.xml']

MODE_OF = {'mcu': 'easy', 'fox': 'normal', 'comics': 'hard'}
MCU_REALITY = 'Earth-199999'
CHAR_ROLES = ('featured characters', 'supporting characters', 'antagonists', 'other characters')

# Source kinds -> base weight. Titles and codenames are what people say most.
SOURCE_W = {
    'title': 1.0, 'codename': 1.0, 'name': 0.95, 'disambig_main': 0.9,
    'name_short': 0.85, 'nick_last': 0.85, 'redirect': 0.8, 'codename_short': 0.5,
    'alias_field': 0.5, 'disambig': 0.5, 'nick': 0.45, 'first': 0.4, 'surname': 0.35,
    'alias_short': 0.35,   # a one-word entry in an aliases field: often a cover name ("Wanda" for Peggy Carter)
}
VARIANT_FACTOR = 0.3   # MCU Name/Variant subpages rank below the main page
MIN_POP_SHORT = 5      # comics entities need this many appearances for one-word name aliases
MAX_ALIAS_LEN = 100

MARVEL_KINDS = {'character': 'character', 'team': 'team', 'organization': 'team',
                'item': 'item', 'event': 'event'}
MCU_KINDS = {'character': 'character', 'organization': 'team', 'item': 'item',
             'armor': 'item', 'event': 'event', 'conflict': 'event', 'war': 'event'}

QUAL_RE = re.compile(r'\s*\([^()]*\)\s*$')
NICK_RE = re.compile(r'["\u201c\u201d]([^"\u201c\u201d]+)["\u201c\u201d]')
PARTICLES = {'von', 'van', 'de', 'del', 'della', 'der', 'di', 'da', 'du', 'la', 'le',
             'al', 'el', 'bin', 'ibn', 'ten', 'ter', 'den', 'zu'}
SUFFIXES = {'jr', 'sr', 'ii', 'iii', 'iv', 'v', 'phd', 'md', 'esq'}
TITLE_WORDS = {'mr', 'mrs', 'ms', 'miss', 'mister', 'dr', 'doctor', 'captain', 'professor',
               'sir', 'lady', 'lord', 'king', 'queen', 'general', 'colonel', 'major',
               'agent', 'detective', 'officer', 'prince', 'princess', 'baron', 'baroness',
               'count', 'countess', 'madame', 'the', 'sergeant', 'commander', 'admiral'}
DISAMBIG_RE = re.compile(r'\{\{\s*disambig', re.I)
TEMPLATE_RE = re.compile(r'\{\{\s*Marvel Database:\s*(Character|Team|Organization|Item|Event)\s+Template', re.I)
DISAMBIG_SUFFIX = ' (disambiguation)'
IMAGE_RE = re.compile(r'\.(jpe?g|png|gif|webp|svg)\s*$', re.I)
FIELD_RE = re.compile(r'^\|\s*([\w ]+?)\s*=\s*(.*)$')
IMAGE_TITLE_RE = re.compile(r'^(.+?) \((Earth-[^()]+)\)')


def ro(path):
    return sqlite3.connect(f'file:{path}?mode=ro', uri=True)


def strip_qual(title):
    """'Bolivar Trask (Trask Industries) (Earth-41578)' -> 'Bolivar Trask'."""
    prev = None
    while prev != title:
        prev, title = title, QUAL_RE.sub('', title)
    return title.strip()


def split_list(s):
    return [p.strip() for p in re.split(r'[;\n]', s or '') if p.strip()]


def name_forms(raw):
    """A personal name -> [(form, source)].

    'Anthony Edward "Tony" Stark' -> Anthony Edward Stark (name), Anthony Stark
    (name_short), Tony Stark (nick_last), Tony (nick), Anthony (first), Stark (surname).
    'Victor Werner von Doom' also gives 'von Doom' and 'Doom' (surname).
    """
    out = []
    raw = clean(raw)
    for part in split_list(raw):
        part = QUAL_RE.sub('', re.sub(r'\([^()]*\)', ' ', part)).strip()
        nicks = [n.strip() for n in NICK_RE.findall(part) if n.strip()]
        base = re.sub(r'\s+', ' ', NICK_RE.sub(' ', part)).strip()
        toks = base.split()
        suffix = []   # "Jr." stays on the full and short names: Frank Castle Jr. is not Frank Castle
        while len(toks) > 1 and norm(toks[-1]) in SUFFIXES:
            suffix.insert(0, toks.pop())
        sfx = (' ' + ' '.join(suffix)) if suffix else ''
        while len(toks) > 1 and norm(toks[0]) in TITLE_WORDS:
            toks.pop(0)
        if not toks:
            continue
        out.append((' '.join(toks) + sfx, 'name'))
        for n in nicks:
            out.append((n, 'nick'))
        if len(toks) == 1:
            continue
        j = next((i for i in range(1, len(toks)) if norm(toks[i]) in PARTICLES), len(toks) - 1)
        surname = ' '.join(toks[j:])
        out.append((toks[0] + ' ' + surname + sfx, 'name_short'))
        out.append((toks[0], 'first'))
        out.append((surname, 'surname'))
        if j < len(toks) - 1:
            out.append((toks[-1], 'surname'))
        for n in nicks:
            out.append((n + ' ' + surname + sfx, 'nick_last'))
    return out


def codename_forms(raw, source='codename'):
    """'Doctor Doom' -> Doctor Doom (codename), Doom (codename_short)."""
    out = []
    for part in split_list(clean(raw)):
        part = strip_qual(part)
        out.append((part, source))
        toks = part.split()
        if source == 'codename' and len(toks) > 1 and norm(toks[0]) in TITLE_WORDS:
            out.append((' '.join(toks[1:]), 'codename_short'))
    return out


# ---------------------------------------------------------------- disambiguation

def disambig_rows(source, title, text):
    """One disambiguation page -> [(source, page_name, target_title, is_main)]."""
    page = title[:-len(DISAMBIG_SUFFIX)] if title.endswith(DISAMBIG_SUFFIX) else title
    rows = []

    def add(target, is_main):
        target = norm_title(target.split('|')[0]) if target else ''
        if target and not target.startswith(('File:', 'Category:', 'Image:')) and ':' not in target[:12]:
            rows.append((source, page, target, is_main))

    def entry(value, is_main):
        m = LINK_RE.search(value)
        if m:
            add(m.group(1), is_main)
        elif ';' in value or not IMAGE_RE.search(value):
            v, _, image = value.partition(';')
            v = v.strip()
            if v and '{{' not in v and '<' not in v:
                # "Reed Richards; Reed Richards (Earth-2099) from Doom 2099 Vol 2 1.jpg" means the
                # Earth-2099 Reed: take the reality from the image name when the names agree.
                im = IMAGE_TITLE_RE.match(image.strip())
                if im and '(' not in v and im.group(1) == v:
                    v = f'{v} ({im.group(2)})'
                add(v, is_main)

    if source == 'mcu':
        for m in re.finditer(r'\{\{\s*Disambiguation[^|}]*', text):
            params, _ = template_params(text, m.start())
            if params.get('link'):
                add(params['link'], 0)
        for ln in text.split('\n'):
            if ln.lstrip().startswith('*'):
                m = LINK_RE.search(ln)
                if m:
                    add(m.group(1), 0)
        return rows

    field = None
    for ln in text.split('\n'):
        m = FIELD_RE.match(ln.strip())
        if m:
            field, value = m.group(1).lower(), m.group(2).strip()
            if not value:
                continue
            if field == 'main':
                add(value, 1)
            elif field.startswith('main_article'):
                entry(value, 1)
            elif field.startswith(('alternative', 'include', 'group', 'list', 'others')) \
                    and not field.endswith('header'):
                entry(value, 0)
            continue
        s = ln.strip()
        if not s or s.startswith(('{{', '}}', '[[pt', '[[tr', '[[es', '[[fr', '[[de', '[[it', '[[ja')):
            continue
        if field and field.startswith('exclude'):
            continue
        if ';' in s and IMAGE_RE.search(s):   # gallery line: "Title; image.jpg" or "[[T|label]]; image"
            entry(s, 0)
    return rows


def scan_dumps(known_marvel):
    """Stream both dumps once: disambiguation rows, plus marvel pages that marvel.db missed."""
    rows, recovered = [], []
    for source, dump, patches in (('mcu', MCU_DUMP, MCU_PATCHES), ('marvel', MARVEL_DUMP, [])):
        t0, n = time.time(), 0
        for title, redirect, text in iter_pages(dump, patches):
            if redirect is not None:
                continue
            if DISAMBIG_RE.search(text) or '[[Category:Disambiguations]]' in text:
                n += 1
                rows.extend(disambig_rows(source, title, text))
            elif source == 'marvel' and title not in known_marvel:
                m = TEMPLATE_RE.search(text)
                if m:
                    params, _ = template_params(text, m.start())
                    recovered.append((
                        title, m.group(1).lower(), reality_of(title, params),
                        clean(params.get('Name') or params.get('Title') or '') or None,
                        clean(params.get('CurrentAlias')) or None, clean(params.get('Aliases')) or None))
        print(f'  scan {source}: {n} disambiguation pages, {time.time() - t0:.0f}s')
    print(f'  recovered {len(recovered)} marvel pages missing from marvel.db')
    return rows, recovered


# ---------------------------------------------------------------- build

class Builder:
    def __init__(self):
        self.ents = []          # dicts, in insertion order; id assigned later
        self.by_key = {}        # (source, title) -> entity dict
        self.alias = {}         # (alias_norm, ent_key) -> (weight, source)

    def add_entity(self, **e):
        key = (e['source'], e['title'])
        if key in self.by_key:
            return self.by_key[key]
        e.setdefault('variant_of', None)
        self.by_key[key] = e
        self.ents.append(e)
        return e

    def add_alias(self, ent, text, source):
        if ent.get('mode_min') is None:
            return
        a = norm(text)
        if not a or len(a) > MAX_ALIAS_LEN or a.isdigit():
            return
        if source == 'alias_field' and ' ' not in a:
            source = 'alias_short'
        if source in ('first', 'nick', 'surname', 'codename_short', 'alias_short') and ent['universe'] == 'comics' \
                and ent['pop'] < MIN_POP_SHORT:
            return
        w = SOURCE_W[source] * (1 + math.log10(1 + ent['pop'])) ** 2
        if ent.get('variant_of'):
            w *= VARIANT_FACTOR
        k = (a, (ent['source'], ent['title']))
        if k not in self.alias or self.alias[k][0] < w:
            self.alias[k] = (round(w, 4), source)


def load_marvel(b, mdb, fdb, recovered):
    fox_realities = {r for (r,) in fdb.execute('SELECT DISTINCT reality FROM films')}
    film_chars = {e for (e,) in fdb.execute(
        f"SELECT DISTINCT entity FROM film_appearances WHERE role IN ({','.join('?' * len(CHAR_ROLES))})",
        CHAR_ROLES)}
    film_pop = Counter(e for (_, e) in fdb.execute('SELECT DISTINCT film, entity FROM film_appearances'))
    issue_pop = dict(mdb.execute('SELECT entity, COUNT(DISTINCT issue) FROM appearances GROUP BY entity'))
    print(f'  marvel: {len(issue_pop)} entities with appearances')

    chars = {}
    for row in mdb.execute('SELECT title, name, current_alias, reality, aliases FROM characters'):
        chars[row[0]] = row
    extra_pages = []
    for title, kind, reality, name, codename, aliases in recovered:
        if kind == 'character':
            chars.setdefault(title, (title, name, codename, reality, aliases))
        else:
            extra_pages.append((title, kind, reality, name))
    bridge = []
    for title, name, codename, reality, aliases in chars.values():
        if reality == MCU_REALITY:
            bridge.append((title, name, codename))
            continue
        if reality in fox_realities or (title in film_chars and reality not in ('Earth-616',)):
            universe, pop = 'fox', film_pop.get(title, 0)
        else:
            universe, pop = 'comics', issue_pop.get(title, 0)
        e = b.add_entity(source='marvel', title=title, name=strip_qual(title), kind='character',
                         universe=universe, mode_min=MODE_OF[universe], reality=reality, pop=pop)
        b.add_alias(e, strip_qual(title), 'title')
        for form, src in name_forms(name or ''):
            b.add_alias(e, form, src)
        for form, src in codename_forms(codename or ''):
            b.add_alias(e, form, src)
        for a in split_list(aliases):
            b.add_alias(e, strip_qual(a), 'alias_field')

    for title, kind, reality, name in mdb.execute(
            f"SELECT title, kind, reality, name FROM pages WHERE kind IN ({','.join('?' * len(MARVEL_KINDS))})",
            list(MARVEL_KINDS)).fetchall() + extra_pages:
        if kind == 'character' or reality == MCU_REALITY:
            continue
        universe = 'fox' if reality in fox_realities else 'comics'
        pop = film_pop.get(title, 0) if universe == 'fox' else issue_pop.get(title, 0)
        e = b.add_entity(source='marvel', title=title, name=strip_qual(title), kind=MARVEL_KINDS[kind],
                         universe=universe, mode_min=MODE_OF[universe], reality=reality, pop=pop)
        b.add_alias(e, strip_qual(title), 'title')
        if name and norm(name) != norm(strip_qual(title)):
            b.add_alias(e, strip_qual(clean(name)), 'name')
    return chars, bridge


def load_mcu(b, udb, fdb):
    live = {t for (t,) in fdb.execute('SELECT title FROM mcu_media_flags WHERE is_animated = 0')}
    pop = Counter()
    for media, entity in udb.execute('SELECT DISTINCT media, entity FROM media_appearances'):
        if media in live:
            pop[entity] += 1
    out_of_scope = 0
    rows = udb.execute("""SELECT c.title, COALESCE(c.base, ''), COALESCE(c.variant, ''), c.real_name, c.aliases
                          FROM characters c ORDER BY (COALESCE(c.variant, '') <> ''), c.title""").fetchall()
    for title, base, variant, real_name, aliases in rows:
        in_scope = pop[title] > 0
        if not in_scope:
            out_of_scope += 1
        e = b.add_entity(source='mcu', title=title, name=title if not variant else f'{base} ({variant})',
                         kind='character', universe='mcu', mode_min='easy' if in_scope else None,
                         reality=variant or None, pop=pop[title])
        if variant:
            parent = b.by_key.get(('mcu', base))
            e['variant_of'] = parent
        b.add_alias(e, base or title, 'title')
        for form, src in name_forms(real_name or ''):
            b.add_alias(e, form, src)
        for a in split_list(aliases):
            for form, src in codename_forms(a, 'alias_field'):
                b.add_alias(e, form, src)
        if real_name and norm(real_name) != norm(base or title):   # the title is a codename
            for form, src in codename_forms(base or title):
                b.add_alias(e, form, src)
    for title, kind, variant, name in udb.execute(
            f"SELECT title, kind, variant, name FROM pages WHERE kind IN ({','.join('?' * len(MCU_KINDS))})",
            list(MCU_KINDS)):
        if kind == 'character':
            continue
        in_scope = pop[title] > 0
        e = b.add_entity(source='mcu', title=title, name=title, kind=MCU_KINDS[kind], universe='mcu',
                         mode_min='easy' if in_scope else None, reality=variant or None, pop=pop[title])
        b.add_alias(e, title.split('/')[0], 'title')
        if name and norm(name) != norm(title):
            b.add_alias(e, clean(name), 'name')
    print(f'  mcu: {len(rows)} characters, {out_of_scope} with no live-action appearance (no aliases)')


def add_redirect_aliases(b, db, source):
    n = 0
    for src, dst in db.execute('SELECT src, dst FROM redirects'):
        e = b.by_key.get((source, dst))
        if e is None or '/' in src:
            continue
        b.add_alias(e, strip_qual(src), 'redirect')
        n += 1
    print(f'  redirects {source}: {n} point at entities')


def follow(title, redirects, disambig_main, by_key, source, depth=0, hop=True):
    """Title -> entity, through redirects and, for main entries, another disambiguation page's main.

    Secondary entries do not hop: "Reed Richards" listed on the "Doom" page is some Reed, not
    the main Reed Richards.
    """
    title = redirects.get(title, title)
    e = by_key.get((source, title))
    if e is not None or depth > 1 or not hop:
        return e
    nxt = disambig_main.get((source, title.replace(DISAMBIG_SUFFIX, '')))
    return follow(nxt, redirects, disambig_main, by_key, source, depth + 1) if nxt else None


def add_disambig_aliases(b, rows, redirects):
    disambig_main = {}
    for source, page, target, is_main in rows:
        if is_main:
            disambig_main.setdefault((source, page), target)
    stats = Counter()
    for source, page, target, is_main in rows:
        e = follow(target, redirects[source], disambig_main, b.by_key, source, hop=bool(is_main))
        if e is None:
            stats['unresolved'] += 1
            continue
        stats['resolved'] += 1
        b.add_alias(e, strip_qual(page), 'disambig_main' if is_main else 'disambig')
    print(f'  disambig aliases: {dict(stats)}')
    return disambig_main


# ---------------------------------------------------------------- links

def build_links(b, mdb, chars, bridge, redirects, disambig_main):
    """Auto-match MCU and Fox entities to their Earth-616 counterpart, by real name and reality."""
    m_redirects = redirects['marvel']
    by_title = {e['title']: e for e in b.ents if e['source'] == 'marvel'}

    def e616(base):
        t = m_redirects.get(f'{base} (Earth-616)', f'{base} (Earth-616)')
        e = by_title.get(t)
        # The wiki may redirect "X (Earth-616)" to the character's home reality
        # ("Gamora (Earth-616)" -> "... (Earth-7528)"); that page is still the comics character.
        return e if e is not None and e['universe'] == 'comics' and e['kind'] == 'character' else None

    # Earth-616 characters by name key (full name and first+last).
    idx = defaultdict(set)
    code_idx = defaultdict(set)
    for title, name, codename, reality, _ in chars.values():
        if reality != 'Earth-616' or title not in by_title:
            continue
        idx[norm(strip_qual(title))].add(title)
        for form, src in name_forms(name or ''):
            if src in ('name', 'name_short'):
                idx[norm(form)].add(title)
        for form, src in codename_forms(codename or ''):
            if src == 'codename':
                code_idx[norm(form)].add(title)
    # Earth-199999 (Marvel Database's MCU pages) by name key -> base title.
    bidx = defaultdict(set)
    for title, name, codename in bridge:
        bidx[norm(strip_qual(title))].add(title)
        for form, src in name_forms(name or ''):
            if src in ('name', 'name_short', 'nick_last'):
                bidx[norm(form)].add(title)

    def plain(t):
        """'Loki Laufeyson (Earth-616)' is the main page; '... (Ikol) (Earth-616)' is not."""
        return t.count('(') == 1

    def pick(titles):
        """Most-appearing title, if it clearly beats the rest (3x). Main pages beat sub-pages."""
        ranked = sorted(titles, key=lambda t: -by_title[t]['pop'])
        if any(plain(t) for t in ranked):
            ranked = [t for t in ranked if plain(t)]
        if len(ranked) == 1 or by_title[ranked[0]]['pop'] >= 3 * max(1, by_title[ranked[1]]['pop']):
            return by_title[ranked[0]]
        return None

    def forms(raw):
        return [f for f, s in name_forms(raw or '') if s in ('name', 'name_short')]

    def keys(raw):
        return [norm(f) for f in forms(raw)]

    links = {}   # (a_key, b_key) -> (relation, method, confidence)

    def link(a, bb, relation, method, conf):
        if a is not None and bb is not None and a is not bb:
            links[((a['source'], a['title']), (bb['source'], bb['title']))] = (relation, method, conf)

    stats = Counter()
    mcu_rows = {r[0]: r for r in ro(MCU_DB).execute(
        "SELECT title, COALESCE(variant, ''), real_name FROM characters")}
    for e in b.ents:
        if e['source'] == 'mcu' and e.get('variant_of'):
            link(e, e['variant_of'], 'variant_of', 'subpage', 1.0)
    for e in b.ents:
        if e['source'] != 'mcu' or e['kind'] != 'character' or e['mode_min'] is None or e.get('variant_of'):
            continue
        real = mcu_rows[e['title']][2] or ''
        raw_names = forms(real)
        if norm(e['title']) not in {norm(f) for f in raw_names}:
            raw_names.append(e['title'])       # "Natasha Romanoff", "Ben Urich", "Rocket Raccoon"
        names = [norm(f) for f in raw_names]
        target, method = None, None
        # 1. Bridge: the Marvel Database's Earth-199999 page for this person -> same name on Earth-616.
        bt = set()
        for k in names:
            bt |= bidx.get(k, set())
        if len(bt) > 1 and any(plain(t) for t in bt):
            bt = {t for t in bt if plain(t)}
        if len(bt) == 1:
            target, method = e616(strip_qual(next(iter(bt)))), 'bridge_199999'
        # 2. "<real name> (Earth-616)", then "<MCU title> (Earth-616)", through redirects.
        for f in raw_names:
            if target is None:
                t = e616(f)
                if t is not None and (' ' in f.strip() or t['pop'] >= 20):   # "Gretchen" alone is too weak
                    target, method = t, 'name_616'
        # 3. Real name (two or more words) on Earth-616, by name field.
        if target is None:
            cand = set()
            for k in names:
                if ' ' in k:
                    cand |= idx.get(k, set())
            t = pick(cand) if cand else None
            if t is not None and plain(t['title']):
                target, method = t, 'real_name'
        # 4. The MCU title as a codename ("Drax the Destroyer", "Red Skull"). One-word codenames
        #    are common words ("Luke", "Prince"), so they must also share a name with the real name.
        if target is None:
            cand = code_idx.get(norm(e['title']), set())
            t = pick(cand) if cand else None
            if t is not None and plain(t['title']) and t['pop'] >= 20:
                real_toks = {w for w in norm(real).split() if len(w) > 2 and w not in PARTICLES}
                t_toks = set(norm(strip_qual(t['title'])).split()) | set(norm(chars[t['title']][1] or '').split())
                if len(e['title'].split()) >= 2 or real_toks & t_toks:
                    target, method = t, 'codename'
        if target is not None:
            conf = {'bridge_199999': 0.9, 'name_616': 0.8, 'real_name': 0.7}.get(method, 0.5)
            link(e, target, 'same_as', method, conf)
            stats[f'mcu:{method}'] += 1
        else:
            stats['mcu:unmatched'] += 1
    fox_ents = [e for e in b.ents if e['universe'] == 'fox' and e['kind'] == 'character']
    for e in fox_ents:
        target = e616(strip_qual(e['title']))
        method = 'title_base'
        if target is None:
            cand = set()
            for k in keys(chars[e['title']][1] if e['title'] in chars else ''):
                if ' ' in k:
                    cand |= idx.get(k, set())
            t = pick(cand) if cand else None
            target, method = (t, 'real_name') if t is not None and plain(t['title']) else (None, None)
        if target is not None:
            link(e, target, 'same_as', method, 0.8 if method == 'title_base' else 0.6)
            stats[f'fox:{method}'] += 1
        else:
            stats['fox:unmatched'] += 1
    # MCU Earth-XXXX variant subpages <-> the Fox entity of that reality with the same 616 counterpart.
    to616 = defaultdict(set)
    for (ak, bk), (rel, _, _) in links.items():
        if rel == 'same_as':
            to616[bk].add(ak)
    for e in b.ents:
        par = e.get('variant_of')
        if e['source'] != 'mcu' or not par or not (e['reality'] or '').startswith('Earth-'):
            continue
        tgt = next((bk for (ak, bk), v in links.items() if ak == ('mcu', par['title']) and v[0] == 'same_as'), None)
        for ak in to616.get(tgt, ()):
            fe = b.by_key[ak]
            if fe['universe'] == 'fox' and fe['reality'] == e['reality']:
                link(e, fe, 'same_as', 'variant_reality', 0.8)
                stats['mcu_variant:fox'] += 1
    print(f'  links auto: {dict(sorted(stats.items()))}')
    return links


def apply_alias_overrides(b, path):
    """alias_overrides.csv: alias, source, title, tier (a SOURCE_W key), note. Adds names the wikis miss."""
    if not os.path.exists(path):
        return
    n = 0
    with open(path, newline='', encoding='utf-8') as f:
        for row in csv.DictReader(f):
            e = b.by_key.get((row['source'].strip(), row['title'].strip()))
            if e is None:
                print(f"  alias override skipped (unknown entity): {row['title']}")
                continue
            b.add_alias(e, row['alias'], (row.get('tier') or 'codename').strip())
            n += 1
    print(f'  alias overrides: {n}')


def apply_overrides(b, links, path):
    """links_overrides.csv: action (set|add|remove), a_source, a_title, b_source, b_title, relation, note.

    set    = drop a's existing same_as links into b's universe, then add a -> b
    add    = add a -> b
    remove = drop a -> b (b_title '*' drops all of a's same_as links into b_source)
    none   = reviewed: a has no counterpart (MCU or Fox original); changes nothing
    """
    if not os.path.exists(path):
        return Counter()
    stats = Counter()
    with open(path, newline='', encoding='utf-8') as f:
        for row in csv.DictReader(f):
            act = (row.get('action') or '').strip()
            if not act or act.startswith('#'):
                continue
            ak = (row['a_source'].strip(), row['a_title'].strip())
            if act == 'none':
                stats['none'] += 1
                continue
            bk = (row['b_source'].strip(), row['b_title'].strip())
            rel = (row.get('relation') or 'same_as').strip()
            if ak not in b.by_key or (bk[1] != '*' and bk not in b.by_key):
                print(f'  override skipped (unknown entity): {ak} -> {bk}')
                stats['skipped'] += 1
                continue
            if act in ('set', 'remove'):
                bu = b.by_key[bk]['universe'] if bk[1] != '*' else None
                for k in [k for k in links if k[0] == ak and links[k][0] == rel]:
                    tgt = b.by_key[k[1]]
                    if (act == 'set' and tgt['universe'] == bu) or \
                       (act == 'remove' and (k[1] == bk or (bk[1] == '*' and tgt['source'] == bk[0]))):
                        del links[k]
            if act in ('set', 'add'):
                links[(ak, bk)] = (rel, 'override', 1.0)
            stats[act] += 1
    print(f'  overrides: {dict(stats)}')
    return stats


# ---------------------------------------------------------------- output

SCHEMA = """
CREATE TABLE entities (id INTEGER PRIMARY KEY, name TEXT, kind TEXT, universe TEXT, mode_min TEXT,
                       title TEXT, source TEXT, reality TEXT, pop INTEGER);
CREATE TABLE aliases (alias_norm TEXT, entity_id INTEGER, mode_min TEXT, weight REAL, source TEXT);
CREATE TABLE entity_links (a INTEGER, b INTEGER, relation TEXT, method TEXT, confidence REAL);
CREATE TABLE disambig (source TEXT, page TEXT, target TEXT, is_main INTEGER);
CREATE TABLE recovered (title TEXT PRIMARY KEY, kind TEXT, reality TEXT, name TEXT, current_alias TEXT,
                        aliases TEXT);
"""
INDEXES = """
CREATE UNIQUE INDEX idx_ent_title ON entities(source, title);
CREATE INDEX idx_ent_universe ON entities(universe);
CREATE INDEX idx_alias_norm ON aliases(alias_norm, mode_min);
CREATE INDEX idx_alias_entity ON aliases(entity_id);
CREATE INDEX idx_links_a ON entity_links(a);
CREATE INDEX idx_links_b ON entity_links(b);
"""


def write_db(b, links, disambig, recovered, path):
    if os.path.exists(path):
        os.remove(path)
    db = sqlite3.connect(path)
    db.executescript(SCHEMA)
    # Stable ids: universe order, then source title.
    order = {'mcu': 0, 'fox': 1, 'comics': 2}
    for i, e in enumerate(sorted(b.ents, key=lambda e: (order[e['universe']], e['source'], e['title'])), 1):
        e['id'] = i
    db.executemany('INSERT INTO entities VALUES (?,?,?,?,?,?,?,?,?)',
                   [(e['id'], e['name'], e['kind'], e['universe'], e['mode_min'], e['title'], e['source'],
                     e['reality'], e['pop']) for e in b.ents])
    db.executemany('INSERT INTO aliases VALUES (?,?,?,?,?)',
                   sorted((a, b.by_key[k]['id'], b.by_key[k]['mode_min'], w, s)
                          for (a, k), (w, s) in b.alias.items()))
    db.executemany('INSERT INTO entity_links VALUES (?,?,?,?,?)',
                   sorted((b.by_key[ak]['id'], b.by_key[bk]['id'], rel, method, conf)
                          for (ak, bk), (rel, method, conf) in links.items()))
    db.executemany('INSERT INTO disambig VALUES (?,?,?,?)', disambig)
    db.executemany('INSERT INTO recovered VALUES (?,?,?,?,?,?)', recovered)
    db.executescript(INDEXES)
    db.commit()
    return db


def write_top200(db, path):
    """Top 150 MCU characters (live-action titles) + top 50 Fox characters (films), with their links."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    notes = {}
    if os.path.exists(OVERRIDES):
        with open(OVERRIDES, newline='', encoding='utf-8') as f:
            for r in csv.DictReader(f):
                notes[(r['a_source'].strip(), r['a_title'].strip())] = f"{r['action']}: {r.get('note') or ''}".strip()
    picks = []
    for universe, n in (('mcu', 150), ('fox', 50)):
        picks += db.execute("""SELECT id, universe, source, title, pop FROM entities
                               WHERE universe = ? AND kind = 'character' AND mode_min IS NOT NULL
                                 AND NOT (source = 'mcu' AND title LIKE '%/%')
                               ORDER BY pop DESC, title LIMIT ?""", (universe, n)).fetchall()
    with open(path, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['rank', 'universe', 'source', 'title', 'pop', 'comics_616', 'method', 'confidence',
                    'fox_counterparts', 'override_note'])
        for i, (eid, universe, source, title, pop) in enumerate(picks, 1):
            row = db.execute("""SELECT e.title, l.method, l.confidence FROM entity_links l
                                JOIN entities e ON e.id = l.b
                                WHERE l.a = ? AND l.relation = 'same_as' AND e.universe = 'comics'""",
                             (eid,)).fetchone() or ('', 'unmatched', '')
            fox = ''
            if universe == 'mcu' and row[0]:
                fox = '; '.join(t for (t,) in db.execute(
                    """SELECT DISTINCT fe.title FROM entity_links l JOIN entities ce ON ce.id = l.b
                       JOIN entities fe ON fe.id = l.a
                       WHERE ce.title = ? AND fe.universe = 'fox' AND l.relation = 'same_as'
                       ORDER BY fe.pop DESC LIMIT 4""", (row[0],)))
            w.writerow([i, universe, source, title, pop, row[0], row[1], row[2], fox, notes.get((source, title), '')])
    return len(picks)


def report(db):
    q = lambda sql, *a: db.execute(sql, a).fetchall()
    print('entities by universe/kind/mode:')
    for r in q('SELECT universe, kind, COALESCE(mode_min, "(out)"), COUNT(*) FROM entities GROUP BY 1, 2, 3'):
        print('   ', *r)
    print('aliases:', q('SELECT COUNT(*), COUNT(DISTINCT alias_norm) FROM aliases')[0])
    print('aliases by mode:', q('SELECT mode_min, COUNT(*) FROM aliases GROUP BY 1'))
    print('links:', q('SELECT relation, method, COUNT(*) FROM entity_links GROUP BY 1, 2'))
    mcu_in = q("""SELECT COUNT(*) FROM entities WHERE universe = 'mcu' AND kind = 'character'
                  AND mode_min IS NOT NULL AND title NOT LIKE '%/%'""")[0][0]
    mcu_linked = q("""SELECT COUNT(DISTINCT e.id) FROM entities e JOIN entity_links l ON l.a = e.id
                      JOIN entities c ON c.id = l.b AND c.universe = 'comics'
                      WHERE e.universe = 'mcu' AND e.kind = 'character' AND e.mode_min IS NOT NULL
                        AND e.title NOT LIKE '%/%' AND l.relation = 'same_as'""")[0][0]
    fox_n = q("SELECT COUNT(*) FROM entities WHERE universe = 'fox' AND kind = 'character'")[0][0]
    fox_linked = q("""SELECT COUNT(DISTINCT e.id) FROM entities e JOIN entity_links l ON l.a = e.id
                      JOIN entities c ON c.id = l.b AND c.universe = 'comics'
                      WHERE e.universe = 'fox' AND e.kind = 'character'""")[0][0]
    print(f'coverage: MCU main characters linked to comics {mcu_linked}/{mcu_in}; '
          f'Fox characters linked {fox_linked}/{fox_n}')
    w = q("""SELECT SUM(e.pop), SUM(CASE WHEN EXISTS (SELECT 1 FROM entity_links l JOIN entities c ON c.id = l.b
                                  WHERE l.a = e.id AND l.relation = 'same_as' AND c.universe = 'comics')
                                  THEN e.pop ELSE 0 END)
             FROM entities e WHERE e.universe = ? AND e.kind = 'character' AND e.mode_min IS NOT NULL
               AND e.title NOT LIKE '%/%'""", 'mcu')[0]
    print(f'coverage: MCU live-action character appearances whose character is linked: {w[1]}/{w[0]} '
          f'({100 * w[1] / max(1, w[0]):.0f}%)')
    with open(TOP_CSV, newline='', encoding='utf-8') as f:
        rows = list(csv.DictReader(f))
    for u in ('mcu', 'fox'):
        sub = [r for r in rows if r['universe'] == u]
        print(f"coverage: top-200 review, {u}: {sum(1 for r in sub if r['comics_616'])}/{len(sub)} linked")
    no_alias = q("""SELECT COUNT(*) FROM entities e WHERE e.mode_min IS NOT NULL
                      AND NOT EXISTS (SELECT 1 FROM aliases a WHERE a.entity_id = e.id)""")[0][0]
    print(f'coverage: in-scope entities with no alias: {no_alias}')


def main(argv):
    t0 = time.time()
    b = Builder()
    mdb, udb, fdb = ro(MARVEL_DB), ro(MCU_DB), ro(FILMS_DB)
    if '--reuse-disambig' in argv and os.path.exists(OUT_DB):
        old = ro(OUT_DB)
        disambig = old.execute('SELECT source, page, target, is_main FROM disambig').fetchall()
        recovered = old.execute('SELECT * FROM recovered').fetchall()
        print(f'  reused {len(disambig)} disambig rows, {len(recovered)} recovered pages')
        old.close()
    else:
        known = {t for (t,) in mdb.execute('SELECT title FROM pages')}
        disambig, recovered = scan_dumps(known)
    print('loading entities')
    load_mcu(b, udb, fdb)
    chars, bridge = load_marvel(b, mdb, fdb, recovered)
    redirects = {'marvel': dict(mdb.execute('SELECT src, dst FROM redirects')),
                 'mcu': dict(udb.execute('SELECT src, dst FROM redirects'))}
    add_redirect_aliases(b, mdb, 'marvel')
    add_redirect_aliases(b, udb, 'mcu')
    disambig_main = add_disambig_aliases(b, disambig, redirects)
    apply_alias_overrides(b, ALIAS_OVERRIDES)
    links = build_links(b, mdb, chars, bridge, redirects, disambig_main)
    apply_overrides(b, links, OVERRIDES)
    db = write_db(b, links, disambig, recovered, OUT_DB)
    n = write_top200(db, TOP_CSV)
    report(db)
    print(f'wrote {OUT_DB} and {TOP_CSV} ({n} rows) in {time.time() - t0:.0f}s')


if __name__ == '__main__':
    main(sys.argv[1:])
