import { expect, it } from 'vitest';
import vercel from '../../../vercel.json';

function policy() {
  const headers = vercel.headers.find(({ source }) => source === '/(.*)')?.headers;
  const policies = headers?.filter(({ key }) => key.toLowerCase() === 'content-security-policy');
  expect(policies).toHaveLength(1);
  const directives = policies?.[0].value.split(';').map((part) => part.trim().split(/\s+/)) ?? [];
  return (name: string) => directives.find(([key]) => key === name)?.slice(1);
}

it('never allows eval in scripts (A14, D23)', () => {
  const sources = policy();
  // The Basis/KTX2 transcoder needed eval; textures are WebP instead.
  expect(sources('script-src')).not.toContain("'unsafe-eval'");
  expect(sources('default-src')).not.toContain("'unsafe-eval'");
  expect(sources('script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"]);
});

it('loads local assets without extra worker or script sources', () => {
  const sources = policy();
  // Vite dev doesn't enforce the deployed CSP. GLTFLoader turns embedded WebP images
  // into blob URLs and fetches them, so connect-src and img-src need blob:.
  // No workers ship (troika runs on the main thread), so worker-src falls back to script-src.
  expect(sources('worker-src')).toBeUndefined();
  expect(sources('connect-src')).toEqual(expect.arrayContaining(["'self'", 'blob:']));
  expect(sources('default-src')).toEqual(["'self'"]);
  expect(sources('font-src') ?? sources('default-src')).toContain("'self'");
  expect(sources('img-src')).toEqual(["'self'", 'blob:']);
});
