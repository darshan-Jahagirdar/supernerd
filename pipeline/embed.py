"""P05: embed data/chunks/*.jsonl with Gemini and cache the vectors in data/embeddings/.

    python3 -E -s pipeline/embed.py --estimate            # tokens and cost, no requests
    python3 -E -s pipeline/embed.py --sample 300          # ~100 chunks per mode, billable
    python3 -E -s pipeline/embed.py --full --max-usd 3    # everything not cached yet, billable
    python3 -E -s pipeline/embed.py --status              # cache coverage and spend so far

Model: MODEL_EMBEDDING (default gemini-embedding-001), 768 dims (--dims), task type
RETRIEVAL_DOCUMENT. Vectors are L2-normalized here (the API only normalizes 3072-dim output)
and cached as float16, the precision of the DB's halfvec.

Cache: data/embeddings/<model>-<dims>.jsonl, one line per chunk {key, h, e}: h = sha1 of the
text (first 16 hex), e = base64 little-endian float16. Lines are appended and fsynced per
batch, so a stopped run resumes where it left off. A chunk whose text changed is embedded
again (A8.7). The later line for a key wins.

Spend: every billable run appends to data/embeddings/ledger.jsonl. Tokens are counted with the
free countTokens endpoint per batch where it works, else estimated as chars/4.
GEMINI_API_KEY comes from the environment or the ignored .env and goes only in a request header.
"""
import argparse
import base64
import hashlib
import json
import math
import os
import struct
import sys
import time
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import envfile  # noqa: E402

ROOT = envfile.ROOT
CHUNK_DIR = os.path.join(ROOT, 'data', 'chunks')
EMB_DIR = os.environ.get('SUPERNERD_EMB_DIR') or os.path.join(ROOT, 'data', 'embeddings')  # override: tests
LEDGER = os.path.join(EMB_DIR, 'ledger.jsonl')
MODES = ('easy', 'normal', 'hard')
API = os.environ.get('GEMINI_API_BASE') or 'https://generativelanguage.googleapis.com/v1beta/models/'  # override: mock tests
DEFAULT_MODEL = 'gemini-embedding-001'
USD_PER_M = 0.15            # gemini-embedding-001 paid tier, standard (checked 2026-12-20)
BATCH = 100                 # texts per batchEmbedContents call
MAX_TRIES = 8


def model_name():
    return envfile.get('MODEL_EMBEDDING', DEFAULT_MODEL)


def cache_path(model, dims):
    return os.path.join(EMB_DIR, '%s-%d.jsonl' % (model.replace('/', '_'), dims))


def text_hash(text):
    return hashlib.sha1(text.encode('utf-8')).hexdigest()[:16]


def pack(vec):
    return base64.b64encode(struct.pack('<%de' % len(vec), *vec)).decode('ascii')


def unpack(s):
    raw = base64.b64decode(s)
    return list(struct.unpack('<%de' % (len(raw) // 2), raw))


def normalize(vec):
    n = math.sqrt(sum(x * x for x in vec))
    return [x / n for x in vec] if n else vec


def read_chunks():
    """Yield chunk dicts from all three mode files, in file order."""
    for mode in MODES:
        with open(os.path.join(CHUNK_DIR, '%s.jsonl' % mode), encoding='utf-8') as f:
            for line in f:
                yield json.loads(line)


def read_cache(path):
    """key -> (hash, packed vector). Later lines win."""
    out = {}
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    r = json.loads(line)
                except ValueError:
                    continue          # a torn last line from an interrupted write
                out[r['key']] = (r['h'], r['e'])
    return out


def est_tokens(text):
    return (len(text) + 3) // 4


# ---------------------------------------------------------------- HTTP

def _post(url, body, timeout=120):
    key = envfile.need('GEMINI_API_KEY')
    data = json.dumps(body).encode('utf-8')
    delay = 2.0
    for attempt in range(1, MAX_TRIES + 1):
        req = urllib.request.Request(url, data=data, method='POST', headers={
            'Content-Type': 'application/json', 'x-goog-api-key': key})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            detail = e.read().decode('utf-8', 'replace')[:400]
            if e.code in (429, 500, 502, 503, 504) and attempt < MAX_TRIES:
                wait = e.headers.get('Retry-After')
                wait = float(wait) if wait and wait.isdigit() else delay
                print('  HTTP %d, retry %d in %.0fs' % (e.code, attempt, wait), flush=True)
                time.sleep(wait)
                delay = min(delay * 2, 90)
                continue
            raise SystemExit('Gemini HTTP %d: %s' % (e.code, detail))
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if attempt < MAX_TRIES:
                print('  network error (%s), retry %d in %.0fs' % (type(e).__name__, attempt, delay),
                      flush=True)
                time.sleep(delay)
                delay = min(delay * 2, 90)
                continue
            raise SystemExit('Gemini network error: %s' % e)


def embed_texts(texts, task='RETRIEVAL_DOCUMENT', dims=768, model=None):
    """Return L2-normalized vectors for texts (≤ BATCH per call), plus raw response metadata."""
    model = model or model_name()
    body = {'requests': [{
        'model': 'models/' + model,
        'content': {'parts': [{'text': t}]},
        'taskType': task,
        'outputDimensionality': dims,
    } for t in texts]}
    resp = _post(API + model + ':batchEmbedContents', body)
    embs = resp.get('embeddings') or []
    if len(embs) != len(texts):
        raise SystemExit('Gemini returned %d embeddings for %d texts' % (len(embs), len(texts)))
    vecs = []
    for e in embs:
        v = e.get('values') or []
        if len(v) != dims:
            raise SystemExit('Gemini returned a %d-dim vector, expected %d' % (len(v), dims))
        vecs.append(normalize(v))
    meta = {k: v for k, v in resp.items() if k != 'embeddings'}
    return vecs, meta


_count_ok = [True]


def count_tokens(texts, model=None):
    """Total tokens for texts via countTokens (free). None if the endpoint is unavailable."""
    if not _count_ok[0]:
        return None
    model = model or model_name()
    try:
        resp = _post(API + model + ':countTokens',
                     {'contents': [{'parts': [{'text': t}]} for t in texts]}, timeout=60)
        n = resp.get('totalTokens')
        return int(n) if n is not None else None
    except SystemExit as e:
        print('  countTokens unavailable, falling back to chars/4 (%s)' % str(e)[:160], flush=True)
        _count_ok[0] = False
        return None


# ---------------------------------------------------------------- ledger

def ledger_rows():
    rows = []
    if os.path.exists(LEDGER):
        with open(LEDGER, encoding='utf-8') as f:
            rows = [json.loads(x) for x in f if x.strip()]
    return rows


def spent_usd():
    return sum(r.get('usd', 0.0) for r in ledger_rows())


def write_ledger(entry):
    os.makedirs(EMB_DIR, exist_ok=True)
    with open(LEDGER, 'a', encoding='utf-8') as f:
        f.write(json.dumps(entry, sort_keys=True) + '\n')


# ---------------------------------------------------------------- runs

def pick_sample(chunks, n):
    """About n/3 chunks per mode: the lowest sha1 keys, so the pick is stable and spread out."""
    per = max(1, n // len(MODES))
    out = []
    for mode in MODES:
        ks = sorted((c for c in chunks if c['mode_min'] == mode), key=lambda c: c['key'])
        out.extend(ks[:per])
    return out


def run(todo, model, dims, label, max_usd, tpm, cpm):
    path = cache_path(model, dims)
    os.makedirs(EMB_DIR, exist_ok=True)
    before = spent_usd()
    est_total = sum(est_tokens(c['text']) for c in todo)
    print('%s: %d chunks to embed, ~%d tokens (chars/4), ~$%.4f; spent so far $%.4f, cap $%.2f'
          % (label, len(todo), est_total, est_total * USD_PER_M / 1e6, before, max_usd), flush=True)
    if before + est_total * USD_PER_M / 1e6 > max_usd:
        raise SystemExit('estimated spend would pass --max-usd; nothing sent')
    t0 = time.time()
    window = []               # (time, est tokens) of recent calls, for the rate limit
    done = counted = estimated = 0
    usd = 0.0
    metas = set()
    with open(path, 'a', encoding='utf-8') as out:
        for i in range(0, len(todo), BATCH):
            batch = todo[i:i + BATCH]
            texts = [c['text'] for c in batch]
            est = sum(est_tokens(t) for t in texts)
            # rate limit: calls and estimated tokens over the last 60 s
            while True:
                now = time.time()
                window = [(t, n) for t, n in window if now - t < 60]
                if len(window) < cpm and sum(n for _, n in window) + est <= tpm:
                    break
                time.sleep(max(0.5, 60 - (now - window[0][0])))
            window.append((time.time(), est))
            n = count_tokens(texts, model)
            vecs, meta = embed_texts(texts, 'RETRIEVAL_DOCUMENT', dims, model)
            if meta:
                metas.add(json.dumps(meta, sort_keys=True)[:300])
            for c, v in zip(batch, vecs):
                out.write(json.dumps({'key': c['key'], 'h': text_hash(c['text']), 'e': pack(v)}) + '\n')
            out.flush()
            os.fsync(out.fileno())
            done += len(batch)
            estimated += est
            counted += n if n is not None else est
            usd = counted * USD_PER_M / 1e6
            if before + usd > max_usd:
                print('stopping: spend reached --max-usd', flush=True)
                break
            if (i // BATCH) % 20 == 0 or done == len(todo):
                rate = done / max(1e-6, time.time() - t0)
                print('  %d/%d chunks · %d tokens · $%.4f · %.0f chunks/s'
                      % (done, len(todo), counted, usd, rate), flush=True)
    entry = {
        'time': time.strftime('%Y-%m-%dT%H:%M:%S%z'), 'run': label, 'model': model, 'dims': dims,
        'texts': done, 'tokens': counted, 'tokens_est_chars4': estimated,
        'token_source': 'countTokens' if _count_ok[0] else 'chars/4',
        'usd_per_m': USD_PER_M, 'usd': round(usd, 6), 'seconds': round(time.time() - t0, 1),
    }
    write_ledger(entry)
    print(json.dumps(entry, sort_keys=True))
    if metas:
        print('response metadata seen: %s' % '; '.join(sorted(metas)))
    return entry


def status(chunks, model, dims):
    cache = read_cache(cache_path(model, dims))
    per = {m: [0, 0, 0] for m in MODES}     # chunks, cached+current, est tokens missing
    for c in chunks:
        p = per[c['mode_min']]
        p[0] += 1
        hit = cache.get(c['key'])
        if hit and hit[0] == text_hash(c['text']):
            p[1] += 1
        else:
            p[2] += est_tokens(c['text'])
    for m in MODES:
        print('%-6s %6d chunks, %6d cached, ~%d tokens still to embed' % ((m,) + tuple(per[m])))
    miss = sum(p[2] for p in per.values())
    print('still to embed: ~%d tokens ≈ $%.2f at $%.2f/M' % (miss, miss * USD_PER_M / 1e6, USD_PER_M))
    rows = ledger_rows()
    for r in rows:
        print('ledger: %s %s %d texts %d tokens (%s) $%.4f' % (
            r['time'], r['run'], r['texts'], r['tokens'], r.get('token_source'), r['usd']))
    print('total spent: $%.4f' % spent_usd())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument('--estimate', action='store_true', help='count tokens and cost; send nothing')
    g.add_argument('--status', action='store_true', help='cache coverage and spend so far')
    g.add_argument('--sample', type=int, metavar='N', help='embed ~N chunks spread over the modes')
    g.add_argument('--full', action='store_true', help='embed every chunk not cached yet')
    ap.add_argument('--dims', type=int, default=768)
    ap.add_argument('--max-usd', type=float, default=3.0, help='stop before total spend passes this')
    ap.add_argument('--tpm', type=int, default=500000, help='token budget per minute (estimated)')
    ap.add_argument('--cpm', type=int, default=60, help='batch calls per minute')
    ap.add_argument('--limit', type=int, default=0, help='embed at most this many chunks')
    a = ap.parse_args()

    model = model_name()
    chunks = list(read_chunks())
    if a.status:
        return status(chunks, model, a.dims)
    if a.estimate:
        tok = sum(est_tokens(c['text']) for c in chunks)
        print('%d chunks, ~%d tokens (chars/4) ≈ $%.2f at $%.2f/M (%s, %d dims)'
              % (len(chunks), tok, tok * USD_PER_M / 1e6, USD_PER_M, model, a.dims))
        return status(chunks, model, a.dims)

    cache = read_cache(cache_path(model, a.dims))
    pool = pick_sample(chunks, a.sample) if a.sample else chunks
    todo = [c for c in pool
            if not (c['key'] in cache and cache[c['key']][0] == text_hash(c['text']))]
    if a.limit:
        todo = todo[:a.limit]
    if not todo:
        print('nothing to embed: all %d chunks are cached' % len(pool))
        return
    envfile.need('GEMINI_API_KEY')
    run(todo, model, a.dims, 'sample' if a.sample else 'full', a.max_usd, a.tpm, a.cpm)


if __name__ == '__main__':
    main()
