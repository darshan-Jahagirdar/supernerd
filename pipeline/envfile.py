"""Load settings from the process environment, falling back to the repo's ignored .env file.

Values never go into command arguments, logs or output. Only presence is ever reported.
"""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENV_PATH = os.path.join(ROOT, '.env')


def load_env(path=ENV_PATH):
    """Copy KEY=VALUE lines from .env into os.environ for keys not already set (non-empty)."""
    if not os.path.exists(path):
        return
    with open(path, encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith('#') or '=' not in line:
                continue
            k, v = line.split('=', 1)
            k = k.strip()
            if k.startswith('export '):
                k = k[7:].strip()
            v = v.strip()
            if len(v) >= 2 and v[0] == v[-1] and v[0] in '"\'':
                v = v[1:-1]
            if v and not os.environ.get(k):
                os.environ[k] = v


def need(name):
    """Return a required setting, or exit naming only the missing key."""
    load_env()
    v = os.environ.get(name, '')
    if not v:
        raise SystemExit('missing setting: %s (set it in the environment or .env)' % name)
    return v


def get(name, default=''):
    load_env()
    return os.environ.get(name, '') or default
