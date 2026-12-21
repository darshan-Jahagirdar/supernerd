import { auth } from '../../auth';
import { safeText } from '../../ui/safeText';
import type { Flow } from '../flow';
import { client, PlayError } from './client';
import { debate } from './debate';
import { throneScene } from './scene';
import './throne.css';

export async function throne(canvas: HTMLCanvasElement, flow: Flow, query: URLSearchParams) {
  const parent = canvas.closest('main');
  const status = document.querySelector('#status');
  if (!parent || !status) throw new Error('Missing throne UI');
  const { data } = await auth.getSession();
  if (!data.session) {
    const button = document.querySelector<HTMLButtonElement>('#google');
    const account = document.querySelector<HTMLElement>('#account');
    const note = document.querySelector('#account-note');
    if (!button || !account || !note) throw new Error('Missing sign-in');
    account.hidden = button.hidden = false;
    safeText(note, 'Sign in to begin an Easy throne debate. This uses one daily run.');
    safeText(status, '');
    button.onclick = async () => {
      button.disabled = true;
      sessionStorage.setItem('throne-login', '1');
      const { error } = await auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${location.origin}/` },
      });
      if (error) {
        button.disabled = false;
        safeText(note, 'Google sign-in failed. Try again.');
      }
    };
    return () => {};
  }
  // Remove the PKCE callback query before providing the replay link.
  history.replaceState(
    null,
    '',
    query.get('quality') === 'low' ? '/?start=throne&quality=low' : '/?start=throne',
  );
  parent.classList.add('throne');
  const scene = await throneScene(canvas, flow, query.get('quality') !== 'low');
  safeText(status, 'Gathering evidence…');
  const start = await client.start().catch((error: unknown) => {
    safeText(
      status,
      error instanceof PlayError
        ? error.message
        : 'Couldn’t start the debate. Check the local server.',
    );
  });
  if (start) {
    safeText(status, '');
    debate(parent, flow, scene, client, start);
    scene.resize();
  }
  return scene.resize;
}
