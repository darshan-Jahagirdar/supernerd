"""Fetch every main-namespace page changed on a Fandom wiki since a dump date.

Usage (from the project root):
    python3 -E -s pipeline/topup.py <wiki-host> <since ISO time> <out_patch.xml>
    e.g. python3 -E -s pipeline/topup.py marvelcinematicuniverse.fandom.com \
             2026-11-24T10:26:38Z data/updates/mcu_patch.xml

Writes a small XML file in the same shape as the dump (<page> with ns, title,
redirect, revision/text). Pages deleted since the dump are written with a
<deleted/> marker so the parsers drop them. The parsers read patches first,
and the newest copy of a page wins.

Polite by design: generic User-Agent, maxlag, one request at a time with a
pause between them. Stdlib only, Python 3.9.
"""
import json
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

UA = 'SupernerdLibraryBuilder/0.1 (personal fan project)'
PAUSE = 0.5          # seconds between requests
BATCH = 50           # titles per content request (API max for normal users)
REDIRECT_RE = re.compile(r'^\s*#REDIRECT\s*\[\[([^\]|#]+)', re.I)


def api(host, params, tries=5):
    params = dict(params, format='json', formatversion='2', maxlag='5')
    url = f'https://{host}/api.php?' + urllib.parse.urlencode(params)
    for attempt in range(tries):
        req = urllib.request.Request(url, headers={'User-Agent': UA})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                data = json.loads(r.read().decode('utf-8'))
        except Exception as e:  # network blip: back off and retry
            wait = 2 ** attempt
            print(f'  request failed ({e}); retrying in {wait}s', flush=True)
            time.sleep(wait)
            continue
        if data.get('error', {}).get('code') == 'maxlag':
            time.sleep(5)
            continue
        if 'error' in data:
            sys.exit(f"API error: {data['error']}")
        time.sleep(PAUSE)
        return data
    sys.exit('Giving up after repeated failures.')


def changed_titles(host, since):
    """Every ns-0 title edited, created, moved or deleted since `since`."""
    titles, params = set(), {
        'action': 'query', 'list': 'recentchanges', 'rcend': since, 'rcnamespace': '0',
        'rctype': 'edit|new|log', 'rcprop': 'title|loginfo', 'rclimit': '500',
    }
    while True:
        data = api(host, params)
        for rc in data['query']['recentchanges']:
            titles.add(rc['title'])
            target = (rc.get('logparams') or {}).get('target_title')
            if target and (rc.get('logparams') or {}).get('target_ns', 0) == 0:
                titles.add(target)  # page moves: fetch the new title too
        print(f'  {len(titles):,} changed titles so far', flush=True)
        if 'continue' not in data:
            return sorted(titles)
        params.update(data['continue'])


def main(host, since, out):
    print(f'Listing changes on {host} since {since}...', flush=True)
    titles = changed_titles(host, since)
    root = ET.Element('mediawiki', {'source': host, 'since': since,
                                     'fetched': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())})
    counts = {'pages': 0, 'redirects': 0, 'deleted': 0}
    for i in range(0, len(titles), BATCH):
        chunk = titles[i:i + BATCH]
        data = api(host, {'action': 'query', 'prop': 'revisions', 'rvprop': 'content|timestamp',
                          'rvslots': 'main', 'titles': '|'.join(chunk)})
        for p in data['query'].get('pages', []):
            page = ET.SubElement(root, 'page')
            ET.SubElement(page, 'title').text = p['title']
            ET.SubElement(page, 'ns').text = str(p.get('ns', 0))
            if p.get('missing') or p.get('invalid'):
                ET.SubElement(page, 'deleted')
                counts['deleted'] += 1
                continue
            rev = p['revisions'][0]
            text = rev['slots']['main'].get('content', '')
            m = REDIRECT_RE.match(text)
            if m:
                ET.SubElement(page, 'redirect', {'title': m.group(1).strip()})
                counts['redirects'] += 1
            else:
                counts['pages'] += 1
            r = ET.SubElement(page, 'revision')
            ET.SubElement(r, 'timestamp').text = rev.get('timestamp', '')
            ET.SubElement(r, 'text').text = text
        print(f'  fetched {min(i + BATCH, len(titles)):,}/{len(titles):,}', flush=True)
    ET.ElementTree(root).write(out, encoding='utf-8', xml_declaration=True)
    print(f"Done: {counts['pages']:,} pages, {counts['redirects']:,} redirects, "
          f"{counts['deleted']:,} deleted -> {out}")


if __name__ == '__main__':
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
