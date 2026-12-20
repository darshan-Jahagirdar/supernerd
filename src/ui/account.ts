import { handleRequest, meResponse, type Me } from '../../shared/api';
import { auth } from '../auth';
import { safeText } from './safeText';

function element<T extends HTMLElement = HTMLElement>(parent: ParentNode, selector: string) {
  const match = parent.querySelector<T>(selector);
  if (!match) throw new Error('Missing account element');
  return match;
}

export function mountAccount() {
  const root = element<HTMLElement>(document, '#account');
  const title = element(root, 'h2');
  const note = element(root, '#account-note');
  const error = element(root, '#account-error');
  const form = element<HTMLFormElement>(root, 'form');
  const input = element<HTMLInputElement>(form, 'input');
  const save = element<HTMLButtonElement>(form, 'button');
  const google = element<HTMLButtonElement>(root, '#google');
  const logout = element<HTMLButtonElement>(root, '#logout');
  const retry = element<HTMLButtonElement>(root, '#retry');
  root.hidden = false;
  const initialTitle = title.cloneNode(true);
  let revision = 0;
  let profile: Me | undefined;

  function render(me?: Me) {
    profile = me;
    form.hidden = !me || !!me.handle;
    retry.hidden = true;
    google.hidden = !!me;
    logout.hidden = !me;
    if (!me) {
      title.replaceChildren(...initialTitle.cloneNode(true).childNodes);
      safeText(note, 'Sign in to play or ask the Sage’s Library.');
      input.value = '';
    } else if (!me.handle) {
      safeText(title, 'Name your challenger');
      safeText(note, 'Your handle will appear on your win card.');
      input.focus();
    } else {
      safeText(title, me.handle);
      safeText(note, `${me.runsLeft} runs left · ${me.libraryLeft} library questions left today`);
    }
  }

  function unavailable(status?: number) {
    safeText(
      error,
      status === 429
        ? 'Too many requests. Try again in a minute.'
        : 'Couldn’t reach your account. Please try again.',
    );
    retry.hidden = false;
  }

  async function load() {
    const current = ++revision;
    safeText(error, '');
    retry.hidden = true;
    try {
      const { data, error: sessionError } = await auth.getSession();
      if (current !== revision) return;
      if (!data.session || sessionError) {
        render();
        if (sessionError || new URLSearchParams(location.search).has('error')) {
          safeText(error, 'Sign-in was interrupted. Please try again.');
        }
        return;
      }
      logout.hidden = false;
      google.hidden = true;
      const response = await fetch('/api/me', {
        headers: { Authorization: `Bearer ${data.session.access_token}` },
      });
      const result = response.ok ? meResponse.parse(await response.json()) : null;
      if (current !== revision) return;
      if (result) render(result);
      else if (response.status === 401) {
        render();
        safeText(error, 'Please sign in with Google again.');
      } else unavailable(response.status);
    } catch {
      if (current === revision) unavailable();
    }
  }

  google.onclick = async () => {
    google.disabled = true;
    safeText(error, '');
    try {
      const { error: failure } = await auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: new URL('/', location.origin).href },
      });
      if (failure) throw failure;
    } catch {
      safeText(error, 'Couldn’t start Google sign-in. Please try again.');
      google.disabled = false;
    }
  };
  logout.onclick = async () => {
    logout.disabled = true;
    try {
      const { error: failure } = await auth.signOut({ scope: 'local' });
      if (failure) throw failure;
    } catch {
      safeText(error, 'Couldn’t sign out. Please try again.');
    } finally {
      logout.disabled = false;
    }
  };
  retry.onclick = load;
  form.onsubmit = async (event) => {
    event.preventDefault();
    const current = revision;
    const body = handleRequest.safeParse({ handle: input.value });
    if (!body.success || !profile || save.disabled) return;
    save.disabled = true;
    safeText(error, '');
    try {
      const { data } = await auth.getSession();
      if (current !== revision) return;
      if (!data.session) return void load();
      const response = await fetch('/api/me/handle', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${data.session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body.data),
      });
      const saved = response.ok ? handleRequest.parse(await response.json()) : null;
      if (current !== revision) return;
      if (saved) render({ ...profile, ...saved });
      else if (response.status === 409) safeText(error, 'That handle is taken. Try another.');
      else if (response.status === 400) safeText(error, 'Please choose a different handle.');
      else if (response.status === 401) void load();
      else unavailable(response.status);
    } catch {
      if (current === revision) unavailable();
    } finally {
      save.disabled = false;
    }
  };

  // Supabase emits INITIAL_SESSION after processing the PKCE callback.
  // Keep getSession outside the auth callback to avoid holding the auth lock.
  auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      revision++;
      render();
      safeText(error, '');
    } else if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
      setTimeout(load, 0);
    }
  });
}
