// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import type { Line } from '../../../shared/api';
import { dialogueOverlay } from './overlay';
import { dialogueQueue } from './queue';

afterEach(() => vi.unstubAllGlobals());

it('shows literal subtitles and streams drafts, Enter, and cancellation', () => {
  const parent = document.createElement('main');
  document.body.append(parent);
  const send = vi.fn();
  const overlay = dialogueOverlay(parent, send);
  const value = '<img src=x onerror=alert(1)> & <b>text</b>';
  overlay.subtitle('boss', value);
  expect(parent.querySelector('span')?.textContent).toBe(value);
  expect(parent.querySelector('img,b')).toBeNull();
  const input = parent.querySelector('input') as HTMLInputElement;
  const key = (code: string) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code }));
  key('KeyT');
  expect(document.activeElement).toBe(input);
  key('Enter');
  expect(input.hidden).toBe(false);
  input.value = value;
  input.dispatchEvent(new Event('input'));
  expect(send).toHaveBeenLastCalledWith(value, false);
  key('Enter');
  expect(send).toHaveBeenLastCalledWith(value, true);
  expect(input.hidden).toBe(true);
  key('KeyT');
  key('Escape');
  expect(send).toHaveBeenLastCalledWith('', true);
  overlay.dispose();
  parent.remove();
});

const line: Line = { speaker: 'lauda', text: 'One', audio: { kind: 'static', src: '/one.wav' } };
const reply: Line = { speaker: 'boss', text: 'Two' };

function stubAudio() {
  const sound = {
    play: vi.fn(async () => {}),
    pause: vi.fn(),
    load: vi.fn(),
    removeAttribute: vi.fn(),
    onended: () => {},
  };
  function MockAudio() {
    return sound;
  }
  const audio = vi.fn(MockAudio);
  vi.stubGlobal('Audio', audio);
  vi.stubGlobal('location', new URL('http://localhost/'));
  return { sound, audio };
}

it('queues batches in order and keeps a subtitle until its static audio ends', () => {
  const { sound, audio } = stubAudio();
  const show = vi.fn();
  const queue = dialogueQueue(show);
  queue.play([line, reply]);
  queue.play([reply]);
  expect(audio).toHaveBeenCalledWith('http://localhost/one.wav');
  expect(sound.play).toHaveBeenCalledOnce();
  queue.update(4);
  expect(queue.busy).toBe(true);
  expect(show).toHaveBeenCalledTimes(1);
  sound.onended();
  queue.update(0.1);
  expect(sound.pause).toHaveBeenCalledOnce();
  queue.update(4);
  queue.update(4);
  expect(show.mock.calls.flat()).toEqual([line, reply, reply, null]);
  expect(queue.busy).toBe(false);
});

it('recovers from blocked playback and stalls, skips external and live audio and clears', async () => {
  const { sound, audio } = stubAudio();
  sound.play.mockRejectedValueOnce(new Error('blocked'));
  const queue = dialogueQueue(vi.fn());
  queue.play([
    line,
    { ...line, audio: { kind: 'static', src: '//other.invalid/a.wav' } },
    { ...line, audio: { kind: 'live', token: 'fixture' } },
    line,
  ]);
  await Promise.resolve();
  queue.update(4);
  queue.update(4);
  queue.update(4);
  expect(audio).toHaveBeenCalledTimes(2);
  queue.update(35);
  expect(queue.busy).toBe(false);
  queue.play([line, reply]);
  queue.clear();
  expect(sound.pause).toHaveBeenCalledTimes(3);
  expect(queue.busy).toBe(false);
});
