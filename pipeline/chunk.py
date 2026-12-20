"""P04: turn the parsed library into retrieval chunks for P05 to embed.

Usage (from the project root):
    python3 -E -s pipeline/chunk.py [--out data/chunks]

Reads (read-only) data/parsed/mcu.db, marvel.db, films.db and library.db and writes
    <out>/easy.jsonl     MCU movies, live-action series/seasons/episodes, MCU character bios
    <out>/normal.jsonl   the 16 Fox films (overview + plot) and Fox-reality character/team pages
    <out>/hard.jsonl     GD-10-cited issues, their event/story pages, top comics characters' History
    <out>/report.json    the size report (chunks, tokens, estimated MB per mode; what was trimmed)

Each line is one chunk: key, source, page, section, ordinal, mode_min, kind, entity_ids, url,
tokens, text. key = sha1(source|page|section|ordinal), so identical inputs give identical keys.
Text is cleaned wikitext (no templates, refs, links, HTML) with a one-line header naming the
universe, page and section, and is at most MAX_CHARS long (~350 tokens at ~4 chars/token).

Wiki text is untrusted data: it is only cleaned and copied, never interpreted.
Python 3.9 compatible, stdlib only.
"""
import hashlib
import html
import json
import math
import os
import re
import sqlite3
import sys
import time
import xml.etree.ElementTree as ET
from urllib.parse import quote

from wikitext import LINK_RE, _local, check_safe, norm_title, sections

PARSED = 'data/parsed'
MCU_DUMP = 'data/extracted/mcu/marvelcinematicuniverse_pages_current.xml'
REF_MODULE = 'Module:References/data'      # {{Ref|CODE}} -> the media a statement comes from
REF_RE = re.compile(r'\{\{\s*(?:Ref|ExpRef)\s*\|\s*([^|{}]+?)\s*[|}]', re.I)
MAX_CHARS = 1400          # whole chunk text, header included: ~350 tokens
MIN_BODY = 80             # drop section fragments shorter than this after cleaning
MAX_ENTITIES = 12         # entity_ids kept per chunk
MODES = ('easy', 'normal', 'hard')
RANK = {m: i for i, m in enumerate(MODES)}

# Budget (A8.5). Per-chunk storage estimate in Postgres: halfvec(768) 1,536 B, HNSW entry
# ~1,400 B, tuple/row overhead ~150 B, plus the text and metadata bytes, plus tsvector/GIN
# at ~0.5 x text bytes. The flat A8.5 figure (4.5 KB/chunk) is reported alongside.
MAX_CHUNKS = 60000
MAX_MB = 300.0
FIXED_BYTES = 1536 + 1400 + 150
FLAT_BYTES = 4500
HARD_CHARACTERS = 2000

URL_BASE = {'mcu': 'https://marvelcinematicuniverse.fandom.com/wiki/',
            'marvel': 'https://marvel.fandom.com/wiki/'}

# --------------------------------------------------------------------------- #
# Scope
# --------------------------------------------------------------------------- #

# Top-level sections kept per MCU page kind (everything under them is kept too).
MCU_CHARACTER_SECTIONS = {'(lead)', 'Biography', 'History', 'Personality', 'Powers and Abilities',
                          'Powers', 'Abilities', 'Capabilities', 'Powers & Abilities',
                          'Powers and Ablities'}
MCU_MEDIA_SECTIONS = {'(lead)', 'Synopsis', 'Plot', 'Overview', 'Episode Recap', 'Season Recap',
                      'Season Synopses', 'Season Synopsis'}
MCU_MEDIA_KINDS = ('movie', 'tv', 'season', 'episode', 'web_series', 'one-shot')  # no documentaries

# GD-10 Hard table: every cited issue. A series cited without an issue number means all of it.
GD10_ISSUES = [
    'Civil War Vol 1 7',                                    # H1
    'Avengers vs. X-Men Vol 1 11', 'Avengers vs. X-Men Vol 1 12',  # H2
    'Secret Wars Vol 1 9', 'Fantastic Four Vol 1 5',         # H3
    'Fantastic Four Vol 1 48', 'Fantastic Four Vol 1 49', 'Fantastic Four Vol 1 50',  # H4
    'X-Men Vol 1 135', 'X-Men Vol 1 137',                   # H6
    'House of M Vol 1 7',                                   # H8
    'Captain America: Steve Rogers Vol 1 1',                # H9
    'Civil War II Vol 1 3',                                 # H10
]
GD10_SERIES = [('New Avengers', 3),       # H5 (2013)
               ('X-Men: Schism', 1),      # H7
               ('Secret Empire', 1),      # H9
               ('Infinity Gauntlet', 1)]  # H11
# The event / story pages for those stories (from the issues' Event/StoryArc fields, minus
# publishing banners such as "All-New, All-Different Marvel", plus the Dark Phoenix Saga).
GD10_EVENTS = ['Civil War (Event)', 'Avengers vs. X-Men', 'Secret Wars (2015 Event)',
               'Galactus Trilogy', 'Time Runs Out', 'Infinity (Event)', 'Dark Phoenix Saga',
               'Schism (Event)', 'House of M (Event)', 'Secret Empire (Event)', 'Civil War II',
               'Infinity Gauntlet (Event)']
EVENT_TEXT_FIELDS = ('Synopsis', 'Notes', 'Trivia')
EVENT_LIST_FIELDS = (('Aliases', 'Also known as'), ('Protagonists', 'Protagonists'),
                     ('Antagonists', 'Antagonists'), ('Others', 'Others'),
                     ('Locations', 'Locations'), ('Creators', 'Creators'),
                     ('First', 'First issue'), ('Last', 'Last issue'))

# --------------------------------------------------------------------------- #
# Cleaning
# --------------------------------------------------------------------------- #

# Templates whose last positional argument is display text ({{WP|Hugh Jackman}},
# {{DC|Uxas (New Earth)|Darkseid}}, {{Power|Portal Creation|Stepping Discs}}).
INLINE_TEMPLATES = {'dc', 'wc', 'wp', 'wps', 'w', 'wikipedia', 'power', 'ability', 'sl',
                    'conjecture', 'm', 'ml', 'a', 'small', 'nowrap', 'g', 'tooltip', 'nihongo',
                    'pg', 'mdash'}
ISSUE_TEMPLATES = {'cl', 'c', 'e'}   # comic links: label, or "Series #N"
DROP_LINK_RE = re.compile(r'(?:file|image|category|media|[a-z]{2}(?:-[a-z]+)?)\s*:', re.I)
ISSUE_RE = re.compile(r'^(.*?) Vol (\d+) (\S+)$')
BAD_MARKUP_RE = re.compile(r"\{\{|\}\}|\[\[|\]\]|<\s*/?\s*[A-Za-z!][^>]*>|'''|^=+.*=+$|\{\||\|\}|__[A-Z]+__",
                           re.M)


def issue_display(title):
    """'Amazing Spider-Man Vol 1 171' -> 'Amazing Spider-Man #171' (Vol 1 is implied)."""
    title = norm_title(title)
    m = ISSUE_RE.match(title)
    if not m:
        return title
    series, vol, num = m.groups()
    return '%s #%s' % (series, num) if vol == '1' else '%s Vol %s #%s' % (series, vol, num)


def split_args(inner):
    """Split template innards on '|' that are not inside [[links]]."""
    parts, depth, cur, i = [], 0, [], 0
    while i < len(inner):
        two = inner[i:i + 2]
        if two == '[[':
            depth += 1; cur.append(two); i += 2; continue
        if two == ']]':
            depth = max(0, depth - 1); cur.append(two); i += 2; continue
        ch = inner[i]
        if ch == '|' and depth == 0:
            parts.append(''.join(cur)); cur = []
        else:
            cur.append(ch)
        i += 1
    parts.append(''.join(cur))
    return parts


def render_template(m):
    parts = split_args(m.group(1))
    name = parts[0].strip().lower().replace('_', ' ')
    pos = [p.strip() for p in parts[1:] if not re.match(r'^\s*[\w -]+\s*=', p)]
    pos = [p for p in pos if p]
    if name in INLINE_TEMPLATES:
        if not pos:
            return ''
        if len(pos) == 1 and name == 'dc':
            return re.sub(r'\s*\([^()]*\)$', '', pos[0])
        if name == 'wc' and len(pos) == 1:
            return ''
        return pos[-1]
    if name in ISSUE_TEMPLATES:
        if not pos:
            return ''
        return pos[1] if len(pos) > 1 else issue_display(pos[0])
    return ''


def remove_prefixed_links(s):
    """Drop [[File:...]], [[Category:...]] and interwiki links, nested brackets included."""
    stack, spans = [], []
    for m in re.finditer(r'\[\[|\]\]', s):
        if m.group() == '[[':
            stack.append(m.start())
        elif stack:
            start = stack.pop()
            if DROP_LINK_RE.match(s, start + 2):
                spans.append((start, m.end()))
    if not spans:
        return s
    spans.sort()
    out, pos = [], 0
    for a, b in spans:
        if a < pos:          # nested inside a span already dropped
            pos = max(pos, b)
            continue
        out.append(s[pos:a])
        pos = b
    out.append(s[pos:])
    return ''.join(out)


def clean_prose(s):
    """Wikitext -> plain paragraphs (one per line). No markup survives."""
    if not s:
        return ''
    s = re.sub(r'<!--.*?(?:-->|$)', '', s, flags=re.S)
    s = re.sub(r'<ref[^>]*/>', '', s, flags=re.I)
    s = re.sub(r'<ref[^>]*>.*?</ref\s*>', '', s, flags=re.S | re.I)
    s = re.sub(r'<(gallery|tabber|timeline|imagemap|mapframe|syntaxhighlight)[^>]*>.*?</\1\s*>', '',
               s, flags=re.S | re.I)
    s = re.sub(r'^\{\|.*?^\|\}', '', s, flags=re.S | re.M)          # tables
    s = remove_prefixed_links(s)
    for _ in range(30):                                             # templates, innermost first
        new = re.sub(r'\{\{([^{}]*)\}\}', render_template, s)
        if new == s:
            break
        s = new
    s = re.sub(r'\{\{|\}\}', '', s)                                 # unbalanced leftovers
    s = re.sub(r'\[\[#[^\[\]|]*\|([^\[\]]*)\]\]', r'\1', s)
    for _ in range(5):
        new = LINK_RE.sub(lambda m: m.group(2) if m.group(2) is not None else m.group(1), s)
        if new == s:
            break
        s = new
    s = re.sub(r'\[\[|\]\]', '', s)
    s = re.sub(r'\[(?:https?:)?//[^\s\]]+\s+([^\]]+)\]', r'\1', s)   # [url label]
    s = re.sub(r'\[(?:https?:)?//[^\]]*\]', '', s)
    s = re.sub(r'https?://\S+', '', s)
    s = re.sub(r"'{2,}", '', s)
    s = re.sub(r'<br\s*/?>', '\n', s, flags=re.I)
    s = re.sub(r'<[^>\n]{0,200}>', '', s)
    s = re.sub(r'__[A-Z]+__', '', s)
    s = html.unescape(s).replace('\u00a0', ' ')
    s = re.sub(r'<\s*/?\s*[A-Za-z!][^>]*>', '', s)                  # tags revealed by unescape
    lines = []
    for ln in s.split('\n'):
        ln = re.sub(r'^[*#:;\s]+', '', ln)
        if re.match(r'^=+.*=+$', ln) or re.match(r'^-{3,}$', ln) or ln.startswith('|'):
            continue
        ln = re.sub(r'\(\s*[,;]?\s*\)', '', ln)                     # "()" left by removed refs
        ln = re.sub(r'[ \t]+', ' ', ln)
        ln = re.sub(r' ([,.;:!?])', r'\1', ln).strip()
        if ln:
            lines.append(ln)
    return '\n'.join(lines)


def list_text(raw):
    """A wikitext list field -> one line: 'a; b; c'."""
    items = [x.strip(' ;,') for x in clean_prose(raw).split('\n')]
    return '; '.join(x for x in items if x)


def link_labels(raw, resolve):
    """[(label, entity_id)] for wiki links in raw text that resolve to an in-scope entity."""
    out, seen = [], set()
    for m in LINK_RE.finditer(raw):
        eid = resolve(m.group(1))
        if eid is None:
            continue
        label = re.sub(r"'{2,}", '', (m.group(2) or m.group(1))).strip()
        if '{{' in label or len(label) < 2 or (label, eid) in seen:
            continue
        seen.add((label, eid))
        out.append((label, eid))
    return out


# --------------------------------------------------------------------------- #
# Splitting
# --------------------------------------------------------------------------- #

SENT_RE = re.compile(r'(?<=[.!?])["\u201d\u2019)]?\s+(?=["\u201c\u2018(]?[A-Z0-9])')


def units_of(body, budget):
    """Paragraphs, split into sentences, then words, so that no unit exceeds the budget."""
    units = []
    for para in body.split('\n'):
        pieces = [para] if len(para) <= budget else SENT_RE.split(para)
        first = True
        for p in pieces:
            while len(p) > budget:
                cut = p.rfind(' ', 0, budget)
                cut = cut if cut > budget // 2 else budget
                units.append((p[:cut].strip(), '\n' if first else ' '))
                first = False
                p = p[cut:].strip()
            if p:
                units.append((p, '\n' if first else ' '))
                first = False
    return units


def split_body(body, budget):
    """Greedy packing of units into pieces of at most `budget` chars, evened out."""
    total = len(body)
    if total <= budget:
        return [body]
    n = math.ceil(total / budget)
    soft = min(budget, int(total / n * 1.1) + 1)
    out, cur = [], ''
    for text, sep in units_of(body, budget):
        if not cur:
            cur = text
        elif len(cur) + 1 + len(text) <= soft:
            cur += sep + text
        else:
            out.append(cur)
            cur = text
    if cur:
        out.append(cur)
    # fold a tiny tail into the previous piece when it still fits the hard budget
    if len(out) > 1 and len(out[-1]) < budget // 5 and len(out[-2]) + 1 + len(out[-1]) <= budget:
        out[-2] = out[-2] + '\n' + out.pop()
    return out


# --------------------------------------------------------------------------- #
# Chunk records
# --------------------------------------------------------------------------- #

def make_key(source, page, section, ordinal):
    return hashlib.sha1(('%s|%s|%s|%d' % (source, page, section, ordinal)).encode('utf-8')).hexdigest()


def page_url(source, page, anchor=None):
    url = URL_BASE[source] + quote(page.replace(' ', '_'), safe="/:()!,'*-._~&$+;=@")
    if anchor:
        url += '#' + quote(anchor.replace(' ', '_'), safe="/:()!,'*-._~&$+;=@")
    return url


class Chunker:
    def __init__(self):
        self.chunks = {m: [] for m in MODES}
        self.ordinals = {}

    def _emit(self, source, page, section, mode, kind, text_header, piece, labels, own_ids, url):
        k = (source, page, section)
        ordinal = self.ordinals.get(k, 0)
        self.ordinals[k] = ordinal + 1
        ids = []
        for eid in own_ids:
            if eid is not None and eid not in ids:
                ids.append(eid)
        # linked entities whose label appears in this piece, in order of appearance
        hits = sorted((piece.find(lab), eid) for lab, eid in labels if lab in piece)
        for _, eid in hits:
            if eid not in ids:
                ids.append(eid)
        text = text_header + '\n' + piece
        self.chunks[mode].append({
            'key': make_key(source, page, section, ordinal), 'source': source, 'page': page,
            'section': section, 'ordinal': ordinal, 'mode_min': mode, 'kind': kind,
            'entity_ids': ids[:MAX_ENTITIES], 'url': url,
            'tokens': (len(text) + 3) // 4, 'text': text})

    def add(self, *, source, page, section, mode, kind, header, body, labels, own_ids=(), anchor=None):
        """One section on its own: split into chunks and record them."""
        return self.add_page(source=source, page=page, mode=mode, kind=kind, header=header,
                             secs=[(section, None, body, labels, anchor)], own_ids=own_ids,
                             fixed_header=True)

    def add_page(self, *, source, page, mode, kind, header, secs, own_ids=(), fixed_header=False):
        """Record a page's sections [(section, leaf heading, body, labels, anchor)] in order.

        The page's text is streamed as paragraphs/sentences and packed greedily into chunks of
        at most MAX_CHARS (header included). A chunk may run on from one section into the
        next; a section that starts inside a chunk opens with its leaf heading. The chunk's section is the section it starts in, plus ' ... <last leaf>' when
        it runs on. `header` is a format string with one %s for the section name (or, with
        fixed_header, the finished header line).
        """
        if fixed_header:
            fixed = header
            header = lambda sec: fixed
        else:
            fmt = header
            header = lambda sec: fmt % sec
        n = [0]
        cur = {'start': None, 'last': None, 'text': '', 'labels': [], 'anchor': None}

        def name(start, last):
            return start if last is None or last == start else start + ' ... ' + last

        def flush():
            if cur['text']:
                sec = name(cur['start'], cur['last'])
                self._emit(source, page, sec, mode, kind, header(sec), cur['text'], cur['labels'],
                           own_ids, page_url(source, page, cur['anchor']))
                n[0] += 1
            cur.update(start=None, last=None, text='', labels=[], anchor=None)

        for sec, leaf, body, labels, anchor in secs:
            if len(body) < MIN_BODY:
                continue
            budget = MAX_CHARS - len(header(name(sec, leaf or sec))) - 1 - 40
            units = units_of(body, budget)
            for i, (text, sep) in enumerate(units):
                if i == 0 and cur['text'] and leaf:
                    text = '%s: %s' % (leaf, text)
                if cur['text']:
                    label = leaf or sec
                    cand = name(cur['start'], label if sec != cur['start'] else None)
                    if len(header(cand)) + 1 + len(cur['text']) + 1 + len(text) <= MAX_CHARS:
                        cur['text'] += (sep if i else '\n') + text
                        if sec != cur['start']:
                            cur['last'] = label
                        if i == 0:
                            cur['labels'] = cur['labels'] + list(labels)
                        continue
                    flush()
                    if i == 0 and leaf and text.startswith(leaf + ': '):
                        text = text[len(leaf) + 2:]
                cur.update(start=sec, last=None, text=text, labels=list(labels), anchor=anchor)
        flush()
        return n[0]


# --------------------------------------------------------------------------- #
# Library lookups
# --------------------------------------------------------------------------- #

class Entities:
    """Map wiki link targets to in-scope library.db entity ids, through redirects."""

    def __init__(self, lib, mcu, marvel):
        self.by = {}
        for eid, source, title, mode in lib.execute(
                "SELECT id, source, title, mode_min FROM entities WHERE mode_min IS NOT NULL"):
            self.by[(source, title)] = (eid, mode)
        self.redirects = {'mcu': dict(mcu.execute("SELECT src, dst FROM redirects")),
                          'marvel': dict(marvel.execute("SELECT src, dst FROM redirects"))}

    def get(self, source, title, max_mode):
        title = norm_title(title.split('#', 1)[0])
        if not title:
            return None
        hit = self.by.get((source, title))
        if hit is None:
            dst = self.redirects[source].get(title)
            hit = self.by.get((source, dst)) if dst else None
        if hit is None or RANK[hit[1]] > RANK[max_mode]:
            return None
        return hit[0]

    def resolver(self, source, max_mode):
        return lambda t: self.get(source, t, max_mode)


def section_paths(body, keep_top=None):
    """Yield (path list, raw text) for sections; keep_top filters by level-2 (or lead) heading."""
    stack, top = [], '(lead)'
    for lvl, head, text in sections(body):
        if lvl == 1:
            stack, top = [], '(lead)'
        else:
            stack = stack[:max(0, lvl - 2)] + [head]
            if lvl == 2:
                top = head
        if keep_top is not None and top not in keep_top:
            continue
        yield stack[:] if stack else [], text


def path_name(path, lead='Overview'):
    return ' > '.join(path) if path else lead


# --------------------------------------------------------------------------- #
# Builders
# --------------------------------------------------------------------------- #

def load_ref_codes(mcu):
    """{ref code: media title} from the MCU Wiki's Module:References/data (streamed from the dump)."""
    check_safe(MCU_DUMP)
    text = ''
    for _, el in ET.iterparse(MCU_DUMP, events=('end',)):
        if _local(el.tag) != 'page':
            continue
        kids = {_local(c.tag): c for c in el}
        if (kids['title'].text if 'title' in kids else '') == REF_MODULE and 'revision' in kids:
            t = next((c for c in kids['revision'] if _local(c.tag) == 'text'), None)
            text = (t.text if t is not None else '') or ''
            el.clear()
            break
        el.clear()
    redirects = dict(mcu.execute("SELECT src, dst FROM redirects"))
    codes = {}
    for m in re.finditer(r'^\s*\[?"?([A-Za-z0-9_\-]+)"?\]?\s*=\s*(["\'])(.*)\2\s*,?\s*(?:--.*)?$', text, re.M):
        link = LINK_RE.search(m.group(3))
        if link:
            target = norm_title(link.group(1))
            codes[m.group(1)] = redirects.get(target, target)
    return codes


def animated_section(raw, ref_codes, animated):
    """True when every cited source of a section that we can identify is animated media."""
    known = [ref_codes[c] for c in REF_RE.findall(raw) if c in ref_codes]
    return bool(known) and all(t in animated for t in known)


def build_easy(ch, mcu, films, ents):
    animated = {t for (t,) in films.execute("SELECT title FROM mcu_media_flags WHERE is_animated = 1")}
    ref_codes = load_ref_codes(mcu)
    stats = {'media_pages': 0, 'character_pages': 0, 'animated_media_skipped': 0,
             'ref_codes': len(ref_codes), 'ref_codes_animated': sum(1 for t in ref_codes.values() if t in animated),
             'animated_sections_dropped': 0}
    res = ents.resolver('mcu', 'easy')
    q = "SELECT p.title, p.kind, p.body FROM media m JOIN pages p ON p.title = m.title WHERE m.kind IN (%s) " \
        "ORDER BY p.title" % ','.join('?' * len(MCU_MEDIA_KINDS))
    for title, kind, body in mcu.execute(q, MCU_MEDIA_KINDS):
        if title in animated:
            stats['animated_media_skipped'] += 1
            continue
        stats['media_pages'] += 1
        secs = [(path_name(path), path[-1] if path else None, clean_prose(raw), link_labels(raw, res),
                 path[-1] if path else None)
                for path, raw in section_paths(body or '', MCU_MEDIA_SECTIONS)]
        ch.add_page(source='mcu', page=title, mode='easy', kind=kind, secs=secs,
                    header='[MCU %s] %s | %%s' % (kind.replace('_', ' '), title.replace('%', '%%')))
    # character bios: in-scope (live-action) MCU characters from library.db
    rows = mcu.execute("""SELECT p.title, p.body FROM pages p WHERE p.kind = 'character' ORDER BY p.title""")
    for title, body in rows:
        eid = ents.get('mcu', title, 'easy')
        if eid is None:
            continue
        stats['character_pages'] += 1
        secs = []
        for path, raw in section_paths(body or '', MCU_CHARACTER_SECTIONS):
            if animated_section(raw, ref_codes, animated):     # e.g. What If...? arcs in a bio
                stats['animated_sections_dropped'] += 1
                continue
            secs.append((path_name(path), path[-1] if path else None, clean_prose(raw),
                         link_labels(raw, res), path[-1] if path else None))
        ch.add_page(source='mcu', page=title, mode='easy', kind='character', secs=secs, own_ids=[eid],
                    header='[MCU character] %s | %%s' % title.replace('%', '%%'))
    return stats


def char_display(marvel, title):
    row = marvel.execute("SELECT name, current_alias FROM characters WHERE title = ?", (title,)).fetchone()
    if not row:
        return re.sub(r'\s*\([^()]*\)$', '', title)
    name, alias = (clean_prose(row[0]) or '').replace('\n', ' '), (clean_prose(row[1]) or '').replace('\n', ' ')
    name = name or re.sub(r'\s*\([^()]*\)$', '', title)
    return '%s (%s)' % (alias, name) if alias and alias.lower() != name.lower() else name


def history_sections(ch, marvel, title, mode, kind, label, res, own_id):
    row = marvel.execute("SELECT params FROM pages WHERE title = ?", (title,)).fetchone()
    if not row:
        return 0
    hist = json.loads(row[0]).get('History', '')
    secs = [('History' + (' > ' + ' > '.join(path) if path else ''), path[-1] if path else None,
             clean_prose(raw), link_labels(raw, res), path[-1] if path else 'History')
            for path, raw in section_paths(hist)]
    return ch.add_page(source='marvel', page=title, mode=mode, kind=kind, secs=secs, own_ids=[own_id],
                       header='[%s] %s | %%s' % (label, title.replace('%', '%%')))


def build_normal(ch, marvel, films, lib, ents):
    stats = {'films': 0, 'plot_sections': 0, 'fox_pages': 0, 'fox_pages_with_history': 0}
    res = ents.resolver('marvel', 'normal')
    fox_names = {}
    for eid, title, name in lib.execute("SELECT id, title, name FROM entities WHERE universe = 'fox'"):
        fox_names[title] = (eid, name)
    for title, year, franchise, reality, released in films.execute(
            "SELECT title, year, franchise, reality, release_date FROM films ORDER BY title"):
        stats['films'] += 1
        prow = marvel.execute("SELECT params FROM pages WHERE title = ?", (title,)).fetchone()
        params = json.loads(prow[0]) if prow else {}
        lines = ['%s is a %s 20th Century Fox %s film%s.' % (
            re.sub(r'\s*\(film\)$', '', title), year, franchise,
            ', released %s' % released if released else '')]
        for field, lab in (('Directors', 'Directed by'), ('ScreenplayWriters', 'Screenplay by'),
                           ('Previous Film', 'Previous film'), ('Next Film', 'Next film')):
            v = list_text(params.get(field, ''))
            if v:
                lines.append('%s: %s.' % (lab, v))
        if reality:
            lines.append('Reality: %s.' % reality)
        own = []
        for role in ('featured characters', 'antagonists', 'supporting characters'):
            names = []
            for (ent,) in films.execute("SELECT entity FROM film_appearances WHERE film = ? AND role = ? "
                                        "ORDER BY rowid", (title, role)):
                names.append(char_display(marvel, ent))
                eid = ents.get('marvel', ent, 'normal')
                if eid is not None and eid not in own:
                    own.append(eid)
            if names:
                lines.append('%s: %s.' % (role.capitalize(), ', '.join(names)))
        labels = []
        for ent_title, (eid, name) in fox_names.items():
            if eid in own and name:
                labels.append((name, eid))
        labels.sort()
        ch.add(source='marvel', page=title, section='Overview', mode='normal', kind='film',
               header='[Fox film] %s | Overview' % title, body='\n'.join(lines), labels=[],
               own_ids=own)
        for section, ordinal, text in films.execute(
                "SELECT section, ordinal, text FROM film_plot WHERE film = ? ORDER BY ordinal", (title,)):
            stats['plot_sections'] += 1
            ch.add(source='marvel', page=title, section=section, mode='normal', kind='film',
                   header='[Fox film] %s | %s' % (title, section), body=clean_prose(text),
                   labels=labels, anchor=section)
    for eid, title, kind in lib.execute("SELECT id, title, kind FROM entities WHERE universe = 'fox' "
                                        "AND mode_min = 'normal' ORDER BY title"):
        stats['fox_pages'] += 1
        if history_sections(ch, marvel, title, 'normal', 'fox_' + kind, 'Fox films %s' % kind, res, eid):
            stats['fox_pages_with_history'] += 1
    return stats


def issue_list(marvel):
    titles = list(GD10_ISSUES)
    for series, vol in GD10_SERIES:
        for (t,) in marvel.execute("SELECT title FROM issues WHERE series = ? AND volume = ?", (series, vol)):
            titles.append(t)

    def order(t):
        m = ISSUE_RE.match(t)
        num = m.group(3) if m else ''
        return (m.group(1) if m else t, int(m.group(2)) if m else 0,
                int(num) if num.isdigit() else 10 ** 6, num)
    out = []
    for t in sorted(titles, key=order):
        if t not in out:
            out.append(t)
    return out


def build_hard_core(ch, marvel, ents):
    """The must-keep Hard part: GD-10 issues and their event/story pages."""
    stats = {'issues': 0, 'issues_missing': [], 'events': 0, 'events_missing': []}
    res = ents.resolver('marvel', 'hard')
    for title in issue_list(marvel):
        row = marvel.execute("SELECT i.release_date, i.year, i.writers, p.params FROM issues i "
                             "JOIN pages p ON p.title = i.title WHERE i.title = ?", (title,)).fetchone()
        if not row:
            stats['issues_missing'].append(title)
            continue
        stats['issues'] += 1
        released, year, writers, params = row
        params = json.loads(params)
        disp = issue_display(title)
        try:
            writers = ', '.join(json.loads(writers or '[]'))
        except ValueError:
            writers = clean_prose(writers or '')
        own = []
        for (ent,) in marvel.execute(
                "SELECT entity FROM appearances WHERE issue = ? AND role IN "
                "('featured characters', 'antagonists', 'villains', 'supporting characters') "
                "ORDER BY CASE role WHEN 'featured characters' THEN 0 WHEN 'antagonists' THEN 1 "
                "WHEN 'villains' THEN 1 ELSE 2 END, rowid", (title,)):
            eid = ents.get('marvel', ent, 'hard')
            if eid is not None and eid not in own:
                own.append(eid)
        story_keys = sorted((k for k in params if re.match(r'^Synopsis\d*$', k)),
                            key=lambda k: int(k[8:] or 0))
        for k in story_keys:
            num = k[8:] or '1'
            story = clean_prose(params.get('StoryTitle' + num, '')).replace('\n', ' ')
            head = '%s (%s)' % (disp, year or released or '')
            meta = []
            if story:
                meta.append('Story: "%s".' % story)
            if writers and k in ('Synopsis', 'Synopsis1'):
                meta.append('Written by %s.' % writers)
            if released and k in ('Synopsis', 'Synopsis1'):
                meta.append('Released %s.' % released)
            body = clean_prose(params[k])
            if meta and body:
                body = ' '.join(meta) + '\n' + body
            ch.add(source='marvel', page=title, section='Synopsis %s' % num, mode='hard', kind='issue',
                   header='[Comics issue] %s | Synopsis%s' % (head, ' (story %s)' % num if num != '1' else ''),
                   body=body, labels=link_labels(params[k], res), own_ids=own[:MAX_ENTITIES])
    for title in GD10_EVENTS:
        row = marvel.execute("SELECT kind, params FROM pages WHERE title = ?", (title,)).fetchone()
        if not row:
            stats['events_missing'].append(title)
            continue
        stats['events'] += 1
        kind, params = row[0], json.loads(row[1])
        eid = ents.get('marvel', title, 'hard')
        lines = []
        name = clean_prose(params.get('Name', '')).replace('\n', ' ') or title
        lines.append('%s is a Marvel Comics %s.' % (name, kind.replace('_', ' ')))
        for field, lab in EVENT_LIST_FIELDS:
            v = params.get(field, '')
            v = issue_display(v) if field in ('First', 'Last') and v else list_text(v)
            if v:
                lines.append('%s: %s.' % (lab, v.rstrip('.')))
        raw_all = ''.join(params.get(f, '') for f, _ in EVENT_LIST_FIELDS)
        ch.add(source='marvel', page=title, section='Overview', mode='hard', kind='event',
               header='[Comics %s] %s | Overview' % (kind.replace('_', ' '), title),
               body='\n'.join(lines), labels=link_labels(raw_all, res), own_ids=[eid])
        secs = []
        for field in EVENT_TEXT_FIELDS:
            for path, sraw in section_paths(params.get(field, '')):
                secs.append((field + (' > ' + ' > '.join(path) if path else ''), path[-1] if path else field,
                             clean_prose(sraw), link_labels(sraw, res), path[-1] if path else None))
        ch.add_page(source='marvel', page=title, mode='hard', kind='event', secs=secs, own_ids=[eid],
                    header='[Comics %s] %s | %%s' % (kind.replace('_', ' '), title.replace('%', '%%')))
    return stats


def top_characters(marvel, lib):
    """Comics-universe characters with a History, by distinct comic issues they appear in."""
    comics = {t: eid for eid, t in lib.execute(
        "SELECT id, title FROM entities WHERE universe = 'comics' AND kind = 'character' AND mode_min = 'hard'")}
    rows = marvel.execute("""
        SELECT a.entity, COUNT(DISTINCT a.issue) AS n FROM appearances a
        JOIN issues i ON i.title = a.issue
        JOIN characters c ON c.title = a.entity AND c.history_len > 300
        GROUP BY a.entity ORDER BY n DESC, a.entity""")
    return [(t, n, comics[t]) for t, n in rows if t in comics]


def estimate(chunks):
    n = len(chunks)
    tokens = sum(c['tokens'] for c in chunks)
    text_bytes = sum(len(c['text'].encode('utf-8')) for c in chunks)
    meta_bytes = sum(len(c['key']) + len(c['url']) + len(c['section']) + len(c['page']) + 4 * len(c['entity_ids'])
                     + 16 for c in chunks)
    est = n * FIXED_BYTES + text_bytes + meta_bytes + text_bytes // 2
    return {'chunks': n, 'tokens': tokens, 'text_mb': round(text_bytes / 1e6, 2),
            'est_mb': round(est / 1e6, 1), 'flat_a85_mb': round(n * FLAT_BYTES / 1e6, 1),
            'avg_tokens': round(tokens / n, 1) if n else 0, 'max_tokens': max((c['tokens'] for c in chunks), default=0)}


def main():
    args = sys.argv[1:]
    out_dir = 'data/chunks'
    if '--out' in args:
        out_dir = args[args.index('--out') + 1]
    t0 = time.time()
    ro = lambda name: sqlite3.connect('file:%s/%s?mode=ro' % (PARSED, name), uri=True)
    mcu, marvel, films, lib = ro('mcu.db'), ro('marvel.db'), ro('films.db'), ro('library.db')
    ents = Entities(lib, mcu, marvel)
    ch = Chunker()
    report = {'easy_stats': build_easy(ch, mcu, films, ents)}
    report['normal_stats'] = build_normal(ch, marvel, films, lib, ents)
    report['hard_core_stats'] = build_hard_core(ch, marvel, ents)

    # Hard characters, most-appearing first, until HARD_CHARACTERS or the budget is reached.
    res = ents.resolver('marvel', 'hard')
    fixed = ch.chunks['easy'] + ch.chunks['normal'] + ch.chunks['hard']
    used = estimate(fixed)
    n_chunks, est_mb = used['chunks'], used['est_mb']
    ranked = top_characters(marvel, lib)
    taken, trimmed = [], []
    for title, n_issues, eid in ranked:
        if len(taken) >= HARD_CHARACTERS:
            break
        before = len(ch.chunks['hard'])
        history_sections(ch, marvel, title, 'hard', 'character', 'Comics character', res, eid)
        added = ch.chunks['hard'][before:]
        add = estimate(added)
        if n_chunks + add['chunks'] > MAX_CHUNKS or est_mb + add['est_mb'] > MAX_MB:
            del ch.chunks['hard'][before:]
            for c in added:
                ch.ordinals.pop((c['source'], c['page'], c['section']), None)
            trimmed.append(title)
            continue
        if add['chunks']:
            taken.append((title, n_issues))
            n_chunks += add['chunks']
            est_mb += add['est_mb']
    report['hard_characters'] = {
        'taken': len(taken), 'trimmed_over_budget': len(trimmed), 'trimmed_examples': trimmed[:20],
        'min_issue_appearances_taken': taken[-1][1] if taken else None,
        'first': [t for t, _ in taken[:5]], 'last': [t for t, _ in taken[-5:]]}

    os.makedirs(out_dir, exist_ok=True)
    keys = set()
    per_mode = {}
    for mode in MODES:
        chunks = ch.chunks[mode]
        for c in chunks:
            if c['key'] in keys:
                sys.exit('Duplicate key %s (%s | %s | %d)' % (c['key'], c['page'], c['section'], c['ordinal']))
            keys.add(c['key'])
        with open(os.path.join(out_dir, mode + '.jsonl'), 'w', encoding='utf-8') as f:
            for c in chunks:
                f.write(json.dumps(c, ensure_ascii=False, sort_keys=True) + '\n')
        per_mode[mode] = estimate(chunks)
        per_mode[mode]['markup_hits'] = sum(1 for c in chunks if BAD_MARKUP_RE.search(c['text']))
        per_mode[mode]['by_kind'] = {}
        for c in chunks:
            per_mode[mode]['by_kind'][c['kind']] = per_mode[mode]['by_kind'].get(c['kind'], 0) + 1
    allc = [c for m in MODES for c in ch.chunks[m]]
    total = estimate(allc)
    report.update({'per_mode': per_mode, 'total': total,
                   'budget': {'max_chunks': MAX_CHUNKS, 'max_mb': MAX_MB,
                              'within': total['chunks'] <= MAX_CHUNKS and total['est_mb'] <= MAX_MB
                              and total['flat_a85_mb'] <= MAX_MB},
                   'params': {'max_chars': MAX_CHARS, 'min_body': MIN_BODY, 'fixed_bytes': FIXED_BYTES,
                              'flat_bytes': FLAT_BYTES, 'hard_characters': HARD_CHARACTERS}})
    with open(os.path.join(out_dir, 'report.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, indent=1, sort_keys=True, ensure_ascii=False)
    print('%-7s %8s %11s %8s %8s %8s %7s' % ('mode', 'chunks', 'tokens', 'est MB', 'A8.5 MB', 'avg tok', 'markup'))
    for mode in MODES:
        p = per_mode[mode]
        print('%-7s %8d %11d %8.1f %8.1f %8.1f %7d' % (mode, p['chunks'], p['tokens'], p['est_mb'],
                                                       p['flat_a85_mb'], p['avg_tokens'], p['markup_hits']))
    print('%-7s %8d %11d %8.1f %8.1f %8.1f' % ('total', total['chunks'], total['tokens'], total['est_mb'],
                                              total['flat_a85_mb'], total['avg_tokens']))
    print('budget: <= %d chunks, <= %.0f MB -> %s' % (MAX_CHUNKS, MAX_MB,
                                                     'WITHIN' if report['budget']['within'] else 'OVER'))
    print('hard characters taken: %d (trimmed %d); %.1f s' % (len(taken), len(trimmed), time.time() - t0))


if __name__ == '__main__':
    main()
