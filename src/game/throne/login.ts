// Keep `?start=throne` (and `quality=low`) through Google OAuth.
// redirectTo asks Supabase to come back to the throne URL. If that URL isn't on the
// Supabase redirect allow-list yet, Supabase returns to the site root with `?code=`,
// so a same-tab marker restores the start parameters there.
const KEY = 'throne-login';

export function throneSearch(query: URLSearchParams) {
  const search = new URLSearchParams({ start: 'throne' });
  if (query.get('quality') === 'low') search.set('quality', 'low');
  return search;
}

export function throneRedirect(query: URLSearchParams) {
  const search = throneSearch(query);
  sessionStorage.setItem(KEY, search.toString());
  return `${location.origin}/?${search}`;
}

export function restoreThroneStart(query: URLSearchParams) {
  const saved = sessionStorage.getItem(KEY);
  if (!query.has('code') || saved === null) return;
  sessionStorage.removeItem(KEY);
  if (query.has('start')) return;
  // Older markers held '1'; treat them as a plain throne start.
  for (const [key, value] of new URLSearchParams(saved === '1' ? 'start=throne' : saved)) {
    if ((key === 'start' && value === 'throne') || (key === 'quality' && value === 'low'))
      query.set(key, value);
  }
}
