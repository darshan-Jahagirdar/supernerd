"""Shared wikitext helpers for the Fandom dump parsers (stdlib, Python 3.9)."""
import re
import sys
import xml.etree.ElementTree as ET

NS = '{http://www.mediawiki.org/xml/export-0.11/}'

TOKEN_RE = re.compile(r'\{\{|\}\}|\[\[|\]\]|\|')
LINK_RE = re.compile(r'\[\[([^\[\]|#]+)(?:#[^\[\]|]*)?(?:\|([^\[\]]*))?\]\]')
TPL_NAME_RE = re.compile(r'\{\{\s*([^|{}\n]+?)\s*[|}]')
HEADING_RE = re.compile(r'^(={2,6})\s*(.+?)\s*\1\s*$', re.M)


def norm_title(t):
    """Normalize a link target to page-title form."""
    t = t.replace('_', ' ').strip()
    t = re.sub(r'\s+', ' ', t)
    return t[:1].upper() + t[1:] if t else t


def template_params(text, start=None):
    """Split the template that opens at `start` into ({field: raw value}, end).

    Splits on '|' only at that template's own level, so pipes inside nested
    {{templates}} or [[links|labels]] stay with their value. `end` is the
    offset just past the closing braces (or len(text) if unclosed).
    """
    if start is None:
        start = text.find('{{')
    if start < 0:
        return {}, 0
    depth_t = depth_l = 0
    parts, seg_start, end = [], None, len(text)
    for m in TOKEN_RE.finditer(text, start):
        tok = m.group()
        if tok == '{{':
            depth_t += 1
            if depth_t == 1 and seg_start is None:
                seg_start = m.end()
        elif tok == '}}':
            depth_t -= 1
            if depth_t == 0:
                parts.append(text[seg_start:m.start()])
                end = m.end()
                break
        elif tok == '[[':
            depth_l += 1
        elif tok == ']]':
            depth_l = max(0, depth_l - 1)
        elif tok == '|' and depth_t == 1 and depth_l == 0:
            parts.append(text[seg_start:m.start()])
            seg_start = m.end()
    params = {}
    for p in parts[1:]:  # parts[0] is the template name
        if '=' in p:
            k, v = p.split('=', 1)
            k = k.strip()
            if k:
                params[k] = v.strip()
    return params, end


def clean(s):
    """Wikitext -> plain text, good enough for names and short fields."""
    if not s:
        return ''
    s = re.sub(r'<!--.*?-->', '', s, flags=re.S)
    s = re.sub(r'<ref[^>/]*/>', '', s)
    s = re.sub(r'<ref[^>]*>.*?</ref>', '', s, flags=re.S)
    prev = None
    while prev != s:  # strip templates from the innermost out
        prev = s
        s = re.sub(r'\{\{[^{}]*\}\}', '', s)
    s = LINK_RE.sub(lambda m: (m.group(2) if m.group(2) else m.group(1)), s)
    s = re.sub(r"'{2,}", '', s)
    s = re.sub(r'<br\s*/?>', '\n', s)
    s = re.sub(r'<[^>]+>', '', s)
    lines = [re.sub(r'^[*#:;\s]+', '', ln).strip() for ln in s.split('\n')]
    return '; '.join(ln for ln in lines if ln)


def first_link(s):
    m = LINK_RE.search(s or '')
    return norm_title(m.group(1)) if m else None


def line_tags(line):
    """Template names on a line, e.g. 'apn,g' — kept as cheap metadata."""
    return ','.join(sorted(set(t.strip().lower() for t in TPL_NAME_RE.findall(line))))


def sections(body):
    """Split body wikitext into [(level, heading, content)]; level 1 = lead."""
    out, pos, cur = [], 0, (1, '(lead)')
    for m in HEADING_RE.finditer(body):
        out.append((cur[0], cur[1], body[pos:m.start()]))
        cur, pos = (len(m.group(1)), clean(m.group(2))), m.end()
    out.append((cur[0], cur[1], body[pos:]))
    return out


def _local(tag):
    return tag.rsplit('}', 1)[-1]


def iter_pages(dump, patches=()):
    """Yield (title, redirect_target, text) for every main-namespace page.

    Patches (from topup.py) are read before the dump, the last patch given
    first, and the first copy of a title seen wins: the newest version of
    each page. Pages a patch marks <deleted/> are dropped.
    """
    seen = set()
    for path in list(reversed(patches)) + [dump]:
        check_safe(path)
        for _, el in ET.iterparse(path, events=('end',)):
            if _local(el.tag) != 'page':
                continue
            kids = {_local(c.tag): c for c in el}
            title = kids['title'].text if 'title' in kids else None
            if title is None or (kids['ns'].text if 'ns' in kids else '0') != '0' or title in seen:
                el.clear()
                continue
            seen.add(title)
            if 'deleted' in kids:
                el.clear()
                continue
            redirect = kids['redirect'].get('title') if 'redirect' in kids else None
            text = ''
            if redirect is None and 'revision' in kids:
                t = next((c for c in kids['revision'] if _local(c.tag) == 'text'), None)
                text = (t.text if t is not None else '') or ''
            el.clear()
            yield title, (norm_title(redirect) if redirect is not None else None), text


def resolve_redirects(db, table, col):
    """Point links at the real page, not a redirect ("Tony Stark" -> "Iron Man").

    Two passes cover redirect chains (A -> B -> C).
    """
    for _ in range(2):
        db.execute(f"""UPDATE {table} SET {col} = (SELECT dst FROM redirects WHERE src = {table}.{col})
                       WHERE {col} IN (SELECT src FROM redirects)""")


def check_safe(path):
    """Refuse dumps that declare a DTD/entities (XML-bomb / XXE vectors)."""
    with open(path, 'rb') as f:
        head = f.read(1 << 16)
    if b'<!DOCTYPE' in head or b'<!ENTITY' in head:
        sys.exit('Refusing: dump declares a DTD/entities.')
