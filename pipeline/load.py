"""P05: load the library into the shared Supabase project (D21) through PostgREST upserts.

    python3 -E -s pipeline/load.py --export          # write data/load/*.csv, send nothing
    python3 -E -s pipeline/load.py --load            # upsert sources, entities, links, aliases, chunks
    python3 -E -s pipeline/load.py --load --tables chunks
    python3 -E -s pipeline/load.py --size            # pg_database_size and per-table sizes
    python3 -E -s pipeline/load.py --smoke           # six hybrid queries, 2 per mode (billable, tiny)

Needs supabase/migrations/101_library_schema.sql applied. Rows are upserted on their primary
keys, so a stopped load can simply run again. Nothing is ever deleted or truncated: rows that
are no longer produced stay until someone removes them on purpose.

Chunks are loaded only when data/embeddings/ holds a current vector for them (same text hash).
The 768-dim cached vectors are cut to the DB's 512 dims and renormalized (migration 102).
Settings come from the environment or the ignored .env: VITE_SUPABASE_URL,
SUPABASE_SERVICE_ROLE_KEY (request header only), GEMINI_API_KEY (for --smoke).
--size runs SQL through the Supabase CLI (`supabase db query --linked`), which must be linked.
"""
import argparse
import csv
import hashlib
import json
import os
import re
import socket
import sqlite3
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import embed     # noqa: E402
import envfile   # noqa: E402

ROOT = envfile.ROOT
PARSED = os.path.join(ROOT, 'data', 'parsed')
LOAD_DIR = os.path.join(ROOT, 'data', 'load')
MODE_RANK = {'easy': 1, 'normal': 2, 'hard': 3}
TABLES = ('sources', 'entities', 'entity_links', 'aliases', 'chunks')
PK = {'sources': 'id', 'entities': 'id', 'entity_links': 'a,b,relation',
      'aliases': 'alias_norm,entity_id', 'chunks': 'key'}
WORKERS = [4]   # chunk batches in flight; lower it if batches hit the 8 s timeout as HNSW grows
BATCH = {'sources': 2000, 'entities': 4000, 'entity_links': 4000, 'aliases': 5000, 'chunks': 50}
SOURCE_KIND = {'movie': 'film', 'one-shot': 'film', 'film': 'film', 'episode': 'episode',
               'tv': 'series', 'season': 'series', 'web_series': 'series', 'issue': 'issue'}
SUFFIX = re.compile(r'\s*\((?:film|TV series|one-shot|web series)\)$')
TRAILING_PAREN = re.compile(r'\s*\([^()]*\)$')
YEAR = re.compile(r'(1[89]\d\d|20\d\d)')
CLI = os.environ.get('SUPABASE_CLI') or '/opt/homebrew/bin/supabase'
# Vectors are cached at 768 dims; the DB holds 512 (A8.5 fallback, migration 102). The model is
# Matryoshka, so the first 512 values, renormalized, equal the API's 512-dim output.
CACHE_DIMS = 768
DB_DIMS = 512

# On the owner's Mac every DNS lookup of the Supabase host takes ~5 s (measured 2026-12-20;
# the AAAA query times out, the A record is fine), which made each request ~5 s. Cache
# lookups for the life of the process.
_getaddrinfo = socket.getaddrinfo
_dns = {}


def _cached_getaddrinfo(*args, **kw):
    key = (args, tuple(sorted(kw.items())))
    if key not in _dns:
        _dns[key] = _getaddrinfo(*args, **kw)
    return _dns[key]


socket.getaddrinfo = _cached_getaddrinfo


def ro(name):
    return sqlite3.connect('file:%s?mode=ro' % os.path.join(PARSED, name), uri=True)


def source_id(wiki, title):
    return int(hashlib.sha1(('%s|%s' % (wiki, title)).encode('utf-8')).hexdigest()[:15], 16)


def header_label(text):
    first = text.split('\n', 1)[0]
    if '] ' in first:
        first = first.split('] ', 1)[1]
    return first.rsplit(' | ', 1)[0] if ' | ' in first else first


def year_of(s):
    m = YEAR.search(s or '')
    return int(m.group(1)) if m else None


# ---------------------------------------------------------------- rows

class Meta:
    """Citation metadata from the parsed DBs (read-only)."""

    def __init__(self):
        mcu, films, marvel = ro('mcu.db'), ro('films.db'), ro('marvel.db')
        self.media = {t: (k, rel, season) for t, k, rel, season in
                      mcu.execute('SELECT title, kind, released, season FROM media')}
        self.series = dict(films.execute('SELECT title, series FROM mcu_media_flags'))
        self.fox_year = dict(films.execute('SELECT title, year FROM films'))
        self.issue_year = {t: year_of(y) for t, y in marvel.execute('SELECT title, year FROM issues')}
        for c in (mcu, films, marvel):
            c.close()

    def label(self, wiki, kind, page, text):
        head = header_label(text)
        if wiki == 'mcu':
            m = self.media.get(page)
            year = year_of(m[1]) if m else None
            ys = ' (%d)' % year if year else ''
            if kind == 'episode':
                series = SUFFIX.sub('', self.series.get(page) or '')
                name = TRAILING_PAREN.sub('', page)
                season = (m[2] or '').strip() if m else ''
                if series and season.isdigit():
                    return '%s S%s: %s%s' % (series, season, name, ys), year
                return '%s%s' % (name, ys), year
            if kind == 'season':
                base, _, rest = page.partition('/')
                return '%s%s' % ((SUFFIX.sub('', base) + ' ' + rest) if rest else page, ys), year
            if kind in ('movie', 'one-shot', 'tv', 'web_series'):
                return '%s%s' % (SUFFIX.sub('', page), ys), year
            return '%s (MCU)' % head, None
        if kind == 'film':
            year = self.fox_year.get(page)
            return '%s%s' % (SUFFIX.sub('', page), ' (%d)' % year if year else ''), year
        if kind == 'issue':
            return head, self.issue_year.get(page)
        if kind.startswith('fox_') and '(Earth-' not in head:
            return '%s (Fox films)' % head, None
        return head, None


def chunk_rows():
    """(sources, chunks) from data/chunks; chunk rows carry 'h' for the cache check."""
    meta = Meta()
    sources, chunks = {}, []
    for c in embed.read_chunks():
        wiki, page = c['source'], c['page']
        sid = source_id(wiki, page)
        url, _, anchor = c['url'].partition('#')
        s = sources.get(sid)
        if s is None:
            label, year = meta.label(wiki, c['kind'], page, c['text'])
            sources[sid] = s = {'id': sid, 'wiki': wiki, 'kind': SOURCE_KIND.get(c['kind'], 'page'),
                                'title': page, 'label': label, 'year': year, 'url': url,
                                'mode_min': c['mode_min']}
        elif MODE_RANK[c['mode_min']] < MODE_RANK[s['mode_min']]:
            s['mode_min'] = c['mode_min']
        chunks.append({'key': c['key'], 'source_id': sid, 'section': c['section'],
                       'ordinal': c['ordinal'], 'mode_min': c['mode_min'], 'kind': c['kind'],
                       'entity_ids': c['entity_ids'], 'anchor': anchor or None, 'text': c['text'],
                       'h': embed.text_hash(c['text'])})
    return sorted(sources.values(), key=lambda r: r['id']), chunks


def library_rows():
    lib = ro('library.db')
    ents = [{'id': i, 'name': n, 'kind': k, 'universe': u, 'mode_min': m, 'title': t}
            for i, n, k, u, m, t in lib.execute(
                'SELECT id, name, kind, universe, mode_min, title FROM entities '
                'WHERE mode_min IS NOT NULL ORDER BY id')]
    links = [{'a': a, 'b': b, 'relation': r} for a, b, r in lib.execute(
        'SELECT l.a, l.b, l.relation FROM entity_links l JOIN entities x ON x.id = l.a '
        'JOIN entities y ON y.id = l.b WHERE x.mode_min IS NOT NULL AND y.mode_min IS NOT NULL '
        'GROUP BY l.a, l.b, l.relation ORDER BY l.a, l.b, l.relation')]
    best = {}
    for alias, eid, mode, w in lib.execute(
            'SELECT a.alias_norm, a.entity_id, a.mode_min, a.weight FROM aliases a '
            'JOIN entities e ON e.id = a.entity_id '
            'WHERE a.mode_min IS NOT NULL AND e.mode_min IS NOT NULL'):
        k = (alias, eid)
        old = best.get(k)
        if old is None:
            best[k] = [mode, w]
        else:
            if MODE_RANK[mode] < MODE_RANK[old[0]]:
                old[0] = mode
            old[1] = max(old[1], w)
    aliases = [{'alias_norm': a, 'entity_id': e, 'mode_min': m, 'weight': round(w, 4)}
               for (a, e), (m, w) in sorted(best.items())]
    lib.close()
    return ents, links, aliases


def vec_text(vec):
    """pgvector text form. float16 holds ~3.3 significant digits, so 4 lose nothing."""
    return '[' + ','.join('%.4g' % x for x in vec) + ']'


def with_embeddings(chunks, cache):
    out, missing = [], 0
    for c in chunks:
        hit = cache.get(c['key'])
        if not hit or hit[0] != c['h']:
            missing += 1
            continue
        r = dict(c)
        del r['h']
        r['embedding'] = vec_text(embed.normalize(embed.unpack(hit[1])[:DB_DIMS]))
        out.append(r)
    return out, missing


# ---------------------------------------------------------------- PostgREST

def rest(method, path, body=None, headers=None, timeout=120):
    base = envfile.need('VITE_SUPABASE_URL').rstrip('/')
    key = envfile.need('SUPABASE_SERVICE_ROLE_KEY')
    h = {'apikey': key, 'Content-Type': 'application/json'}
    if not key.startswith('sb_'):          # legacy JWT keys also need the bearer header
        h['Authorization'] = 'Bearer ' + key
    h.update(headers or {})
    data = json.dumps(body).encode('utf-8') if body is not None else None
    delay = 2.0
    for attempt in range(1, 7):
        req = urllib.request.Request(base + '/rest/v1/' + path, data=data, method=method, headers=h)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode('utf-8')
                return json.loads(raw) if raw.strip() else None
        except urllib.error.HTTPError as e:
            detail = e.read().decode('utf-8', 'replace')[:400]
            if e.code in (429, 500, 502, 503, 504) and attempt < 6:
                print('  HTTP %d on %s, retry %d in %.0fs' % (e.code, path.split('?')[0], attempt, delay),
                      flush=True)
                time.sleep(delay)
                delay = min(delay * 2, 60)
                continue
            raise SystemExit('Supabase HTTP %d on %s: %s' % (e.code, path.split('?')[0], detail))
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if attempt < 6:
                time.sleep(delay)
                delay = min(delay * 2, 60)
                continue
            raise SystemExit('Supabase network error: %s' % e)


def upsert(table, rows, workers=1):
    """Upsert rows in batches. Each batch must finish inside the API role's 8 s statement
    timeout, which is why chunk batches are small and sent on a few threads instead."""
    n = BATCH[table]
    t0 = time.time()
    batches = [rows[i:i + n] for i in range(0, len(rows), n)]

    def send(b):
        rest('POST', '%s?on_conflict=%s' % (table, PK[table]), b,
             {'Prefer': 'resolution=merge-duplicates,return=minimal'})
        return len(b)

    done = 0
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for j, sent in enumerate(pool.map(send, batches)):
            done += sent
            if j % 25 == 0 or done == len(rows):
                print('  %s %d/%d (%.0fs)' % (table, done, len(rows), time.time() - t0), flush=True)


def existing_keys(table, col):
    keys, offset = set(), 0
    while True:
        page = rest('GET', '%s?select=%s&order=%s&limit=1000&offset=%d' % (table, col, col, offset))
        keys.update(r[col] for r in page)
        if len(page) < 1000:
            return keys
        offset += 1000


# ---------------------------------------------------------------- commands

def do_export(sources, ents, links, aliases, chunks):
    os.makedirs(LOAD_DIR, exist_ok=True)
    for name, rows in (('sources', sources), ('entities', ents), ('entity_links', links),
                       ('aliases', aliases), ('chunks', chunks)):
        if not rows:
            continue
        path = os.path.join(LOAD_DIR, name + '.csv')
        with open(path, 'w', newline='', encoding='utf-8') as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            w.writeheader()
            for r in rows:
                w.writerow({k: ('{%s}' % ','.join(map(str, v)) if isinstance(v, list) else v)
                            for k, v in r.items()})
        print('wrote %s (%d rows)' % (os.path.relpath(path, ROOT), len(rows)))


def do_load(tables, sources, ents, links, aliases, chunks):
    data = {'sources': sources, 'entities': ents, 'entity_links': links, 'aliases': aliases}
    for t in TABLES[:-1]:
        if t in tables:
            upsert(t, data[t])
    if 'chunks' in tables:
        have = existing_keys('chunks', 'key')
        todo = [c for c in chunks if c['key'] not in have]
        print('  chunks: %d with vectors, %d already in the DB, %d to send'
              % (len(chunks), len(chunks) - len(todo), len(todo)), flush=True)
        if todo:
            upsert('chunks', todo, workers=WORKERS[0])


SIZE_SQL = """
select 'database' as name, pg_database_size(current_database()) as bytes
union all
select c.relname, pg_total_relation_size(c.oid)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
union all
select 'rows:chunks', count(*) from public.chunks
union all
select 'rows:sources', count(*) from public.sources
union all
select 'rows:entities', count(*) from public.entities
union all
select 'rows:aliases', count(*) from public.aliases
union all
select 'rows:entity_links', count(*) from public.entity_links
union all
select 'index:' || c.relname, pg_relation_size(c.oid)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'i' and c.relname like 'chunks%'
"""


def sql(query):
    out = subprocess.run([CLI, 'db', 'query', '--linked', '-o', 'json', query], cwd=ROOT,
                         capture_output=True, text=True, timeout=300)
    txt = out.stdout
    if out.returncode or '{' not in txt:
        raise SystemExit('supabase db query failed: %s' % (out.stderr or txt)[-400:])
    return json.loads(txt[txt.index('{'):])['rows']


def do_size():
    rows = sql(SIZE_SQL)
    for r in rows:
        b = int(r['bytes'])
        if r['name'].startswith('rows:'):
            print('%-28s %12d rows' % (r['name'][5:], b))
        else:
            print('%-28s %10.1f MB' % (r['name'], b / 1048576.0))
    db = [int(r['bytes']) for r in rows if r['name'] == 'database'][0] / 1048576.0
    print('pg_database_size: %.1f MB of the 350 MB target (A8.5); free-tier limit 500 MB' % db)
    return db


SMOKE = [
    ('easy', "Why did Bucky kill Tony's parents"),
    ('easy', 'What happened when Thanos snapped his fingers with the Infinity Gauntlet'),
    ('normal', 'How did Jean Grey become the Dark Phoenix'),
    ('normal', 'Who is Laura and how is she connected to Logan'),
    ('hard', 'Why did Cyclops and Wolverine split the X-Men in Schism'),
    ('hard', 'What happened when the Phoenix Force possessed Cyclops during Avengers vs. X-Men'),
]


def do_smoke(k):
    model = embed.model_name()
    texts = [q for _, q in SMOKE]
    tokens = embed.count_tokens(texts, model)
    vecs, _ = embed.embed_texts(texts, 'RETRIEVAL_QUERY', DB_DIMS, model)
    tokens = tokens if tokens is not None else sum(embed.est_tokens(t) for t in texts)
    embed.write_ledger({'time': time.strftime('%Y-%m-%dT%H:%M:%S%z'), 'run': 'smoke-queries',
                        'model': model, 'dims': DB_DIMS, 'texts': len(texts), 'tokens': tokens,
                        'tokens_est_chars4': sum(embed.est_tokens(t) for t in texts),
                        'token_source': 'countTokens', 'usd_per_m': embed.USD_PER_M,
                        'usd': round(tokens * embed.USD_PER_M / 1e6, 6), 'seconds': 0})
    ok = True
    for (mode, q), v in zip(SMOKE, vecs):
        t0 = time.time()
        rows = rest('POST', 'rpc/match_chunks', {
            'query_embedding': vec_text(v),
            'query_text': q, 'mode': mode, 'k': k})
        ms = (time.time() - t0) * 1000
        ids = sorted({r['source_id'] for r in rows})
        src = {s['id']: s for s in rest('GET', 'sources?select=id,label,wiki&id=in.(%s)'
                                        % ','.join(map(str, ids)))} if ids else {}
        modes = {}
        for r in rows:
            modes[r['mode_min']] = modes.get(r['mode_min'], 0) + 1
        bad = [r for r in rows if MODE_RANK[r['mode_min']] > MODE_RANK[mode]]
        ok = ok and not bad and bool(rows)
        print('\n[%s] %s  (%d rows, %.0f ms, by mode %s%s)'
              % (mode, q, len(rows), ms, json.dumps(modes, sort_keys=True),
                 ', OUT OF MODE: %d' % len(bad) if bad else ''))
        for r in rows:
            s = src.get(r['source_id'], {})
            print('   %.3f (vec %.3f, text %.3f) %-6s %s | %s'
                  % (r['score'], r['similarity'], r['text_rank'], r['mode_min'],
                     s.get('label', '?'), r['section'][:60]))
    print('\nsmoke: %s; query embedding %d tokens' % ('pass (no out-of-mode rows)' if ok else 'FAIL', tokens))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--export', action='store_true', help='write data/load/*.csv')
    ap.add_argument('--load', action='store_true', help='upsert into Supabase')
    ap.add_argument('--tables', default=','.join(TABLES), help='comma list, default all')
    ap.add_argument('--size', action='store_true', help='measure the live DB size')
    ap.add_argument('--smoke', action='store_true', help='run the six smoke queries')
    ap.add_argument('--k', type=int, default=8)
    ap.add_argument('--workers', type=int, default=4, help='parallel chunk batches')
    ap.add_argument('--batch', type=int, default=0, help='chunk rows per request (default 50)')
    ap.add_argument('--cache-dims', type=int, default=CACHE_DIMS)
    a = ap.parse_args()
    if not (a.export or a.load or a.size or a.smoke):
        ap.error('pick at least one of --export, --load, --size, --smoke')
    tables = [t.strip() for t in a.tables.split(',') if t.strip()]
    WORKERS[0] = max(1, a.workers)
    if a.batch:
        BATCH['chunks'] = a.batch
    for t in tables:
        if t not in TABLES:
            ap.error('unknown table %s' % t)

    if a.export or a.load:
        sources, chunks = chunk_rows()
        ents, links, aliases = library_rows()
        cache = embed.read_cache(embed.cache_path(embed.model_name(), a.cache_dims))
        loadable, missing = with_embeddings(chunks, cache)
        print('rows: %d sources, %d entities, %d links, %d aliases, %d chunks '
              '(%d with current vectors, %d without)' % (len(sources), len(ents), len(links),
                                                         len(aliases), len(chunks), len(loadable), missing))
        if a.export:
            do_export(sources, ents, links, aliases, loadable)
        if a.load:
            do_load(tables, sources, ents, links, aliases, loadable)
    if a.size:
        do_size()
    if a.smoke:
        do_smoke(a.k)


if __name__ == '__main__':
    main()
