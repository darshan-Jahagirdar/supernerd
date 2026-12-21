// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import lines from '../../../content/lines.json';
import { souvenirs } from './displays';
import { type Inspect, localInspect, runInspect } from './inspect';
import { evidencePanel } from './panel';

vi.mock('../../auth', () => ({
  auth: { getSession: async () => ({ data: { session: { access_token: 'test' } } }) },
}));
afterEach(() => vi.unstubAllGlobals());

function mount(inspect: Inspect = localInspect('easy')) {
  const parent = document.createElement('main');
  const panel = evidencePanel(parent, inspect);
  const hand = () => Array.from(parent.querySelectorAll('li span'), (s) => s.textContent);
  const text = (selector: string) => parent.querySelector(selector)?.textContent;
  return { update: panel.update, press: panel.press, parent, text, hand };
}

it('offers available Easy cards, shows every blurb and plays both relic lines without changing the hand', async () => {
  const { parent, update, press, text, hand } = mount();
  for (const [i, item] of souvenirs.entries()) {
    update(true, item, 0);
    expect(text('.proximity')).toContain(item.name);
    await press('inspect');
    if (item.sealed) {
      expect(parent.querySelector('.inspection:not([hidden])')).toBeNull();
      const line = lines.find((l) => l.id === item.line);
      expect(text('.relic-line strong')).toBe(line?.speaker);
      expect(text('.relic-line span')).toBe(line?.text);
      update(true, item, 10);
      expect(parent.querySelector('.relic-line:not([hidden])')).toBeNull();
    } else {
      expect(text('.inspection')).toContain(item.blurb);
      expect(text('.inspection small')).toBe(item.treatment);
      if (i < 4) {
        expect(text('.offer')).toContain(item.cards?.easy?.text);
        expect(hand()[i]).toBe('Empty');
        await press('take');
        expect(hand()[i]).toBe(item.name);
      } else if (item.cards?.easy) {
        expect(text('.instruction')).toContain('Swap');
      } else {
        expect(text('.instruction')).toBe('No card for this mode.');
        await press(1);
      }
      await press('inspect');
    }
  }
  expect(hand()).toEqual(souvenirs.slice(0, 4).map((s) => s.name));
  update(true, undefined, 0);
  await press('inspect');
  expect(parent.querySelector('.inspection:not([hidden]), .proximity:not([hidden])')).toBeNull();
  update(false, souvenirs[0], 0);
  expect(parent.querySelector('.evidence:not([hidden])')).toBeNull();
});

it('allows declining, ignores repeated actions and swaps only the selected slot after success', async () => {
  const inspect = vi.fn(localInspect('easy'));
  const { update, press, hand, text } = mount(inspect);
  for (const item of souvenirs.slice(0, 4)) {
    update(true, item, 0);
    await press('inspect');
    await press('take');
    await press('inspect');
  }
  const before = hand();
  const fifth = { ...souvenirs[0], id: 'extra', name: 'Test card' };
  update(true, fifth, 0);
  await press('inspect');
  expect(text('.instruction')).toContain('Swap');
  await press('take');
  await press('inspect');
  expect(hand()).toEqual(before);
  await press('inspect');
  inspect.mockRejectedValueOnce(new Error());
  await press(2);
  expect(hand()).toEqual(before);
  expect(text('.instruction')).toContain('try again');
  await press('inspect');
  await press('inspect');
  await Promise.all([press(2), press(3)]);
  expect(inspect).toHaveBeenLastCalledWith(fifth, false, 'S2');
  expect(hand()).toEqual([before[0], fifth.name, before[2], before[3]]);
  await press('inspect');
  await press('inspect');
  expect(text('.instruction')).toBe('In your hand');
  await press(1);
  expect(inspect).toHaveBeenLastCalledWith(fifth, true, undefined);
});

it('uses authenticated preview and swap requests, validates responses and keeps markup literal', async () => {
  const runId = crypto.randomUUID();
  const inspect = runInspect(runId);
  const markup = '<img src=x onerror=alert(1)>';
  const item = { ...souvenirs[0], name: markup, blurb: markup };
  const card = {
    id: item.id,
    title: markup,
    text: markup,
    citations: [{ key: 'db', label: markup, url: 'https://example.org/page' }],
  };
  const fetch = vi.fn().mockImplementation(async () => Response.json({ card }));
  vi.stubGlobal('fetch', fetch);
  const { parent, update, press, hand, text } = mount(inspect);
  update(true, item, 0);
  await press('inspect');
  expect(fetch).toHaveBeenCalledWith(
    '/api/run/inspect',
    expect.objectContaining({
      method: 'POST',
      headers: { Authorization: 'Bearer test', 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId, souvenirId: item.id, preview: true }),
    }),
  );
  expect(text('cite')).toBe(markup);
  await press('take');
  expect(hand()[0]).toBe(markup);
  expect(parent.querySelector('img')).toBeNull();
  await inspect(item, false, 'S2');
  expect(JSON.parse(fetch.mock.lastCall?.[1].body)).toEqual({
    runId,
    souvenirId: item.id,
    dropCardId: 'S2',
    preview: false,
  });
  fetch.mockResolvedValueOnce(Response.json({ card: { id: item.id } }));
  await expect(inspect(item, true)).rejects.toThrow();
  fetch.mockResolvedValueOnce(Response.json({ error: 'hand_full' }, { status: 409 }));
  await expect(inspect(item, false)).rejects.toThrow();
});

it('restores a full hand from a preview and preserves the chosen swap slot across previews', async () => {
  const fifth = { ...souvenirs[0], id: 'extra', name: 'Test card' };
  const inspect = vi.fn<Inspect>(async (item, preview) => ({
    ...(await localInspect('easy')(item, preview)),
    held: preview ? ['S1', 'S2', 'S3', 'S4'] : undefined,
  }));
  const { update, press, hand, text } = mount(inspect);
  update(true, fifth, 0);
  await press('inspect');
  expect(text('.instruction')).toContain('Swap');
  await press(1);
  expect(inspect).toHaveBeenLastCalledWith(fifth, false, 'S1');
  await press('inspect');
  inspect.mockResolvedValueOnce({ held: ['S2', 'S3', 'S4', 'extra'] });
  update(true, souvenirs[4], 0);
  await press('inspect');
  expect(hand()).toEqual([fifth.name, ...souvenirs.slice(1, 4).map((s) => s.name)]);
});
