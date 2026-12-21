// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest';
import { restoreThroneStart, throneRedirect } from './login';

beforeEach(() => sessionStorage.clear());

it('asks Google sign-in to return to the throne, keeping low quality', () => {
  expect(throneRedirect(new URLSearchParams('start=throne'))).toBe(
    `${location.origin}/?start=throne`,
  );
  expect(throneRedirect(new URLSearchParams('start=throne&quality=low'))).toBe(
    `${location.origin}/?start=throne&quality=low`,
  );
});

it('restores the throne start when Supabase falls back to the site root', () => {
  throneRedirect(new URLSearchParams('start=throne&quality=low'));
  const query = new URLSearchParams('code=abc');
  restoreThroneStart(query);
  expect(query.get('start')).toBe('throne');
  expect(query.get('quality')).toBe('low');
  expect(sessionStorage.length).toBe(0);
});

it('clears the marker when the start parameter survived OAuth', () => {
  throneRedirect(new URLSearchParams('start=throne'));
  const query = new URLSearchParams('start=throne&code=abc');
  restoreThroneStart(query);
  expect(query.toString()).toBe('start=throne&code=abc');
  expect(sessionStorage.length).toBe(0);
});

it('ignores a callback without a marker', () => {
  const query = new URLSearchParams('code=abc');
  restoreThroneStart(query);
  expect(query.has('start')).toBe(false);
});
