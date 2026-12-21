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
  // A slow texture download must never hold the debate or its controls hostage.
  // The log is authoritative. Attach the WebGL view whenever it becomes ready.
  let view: Awaited<ReturnType<typeof throneScene>> | undefined;
  const scene: Awaited<ReturnType<typeof throneScene>> = {
    resize: () => view?.resize(),
    react: (state, reactions) => view?.react(state, reactions),
    speak(text, done) {
      if (view) view.speak(text, done);
      else done();
    },
    write: (text, interim) => view?.write(text, interim),
  };
  void throneScene(canvas, flow, query.get('quality') !== 'low')
    .then((loaded) => {
      view = loaded;
      view.resize();
      if (parent.querySelector('.argument')) safeText(status, '');
    })
    .catch(() => {
      if (parent.querySelector('.argument'))
        safeText(status, 'The 3D view is unavailable. You can still debate.');
    });
  safeText(status, 'Gathering evidence…');
  const start = await client.start().catch((error: unknown) => {
    safeText(
      status,
      error instanceof PlayError
        ? error.message
        : 'Couldn’t start the debate. Please try again.',
    );
  });
  if (start) {
    safeText(status, view ? '' : 'You can debate while the throne loads.');
    debate(parent, flow, scene, client, start);
    scene.resize();
  }
  return scene.resize;
}
