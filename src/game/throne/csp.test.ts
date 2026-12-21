import { expect, it } from 'vitest';
import vercel from '../../../vercel.json';

it('allows the throne decoder and local assets without relaxing script sources', () => {
  const headers = vercel.headers.find(({ source }) => source === '/(.*)')?.headers;
  const policies = headers?.filter(({ key }) => key.toLowerCase() === 'content-security-policy');
  expect(policies).toHaveLength(1);
  const directives = policies?.[0].value.split(';').map((part) => part.trim().split(/\s+/)) ?? [];
  const sources = (name: string) => directives.find(([key]) => key === name)?.slice(1);

  // Vite dev doesn't enforce the deployed CSP. KTX2Loader creates a blob worker
  // and fetches the Basis wrapper and WebAssembly binary from this origin.
  expect(sources('worker-src')).toEqual(["'self'", 'blob:']);
  expect(sources('script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"]);
  expect(sources('connect-src')).toContain("'self'");
  expect(sources('default-src')).toEqual(["'self'"]);
  expect(sources('font-src') ?? sources('default-src')).toContain("'self'");
  expect(sources('img-src')).toEqual(["'self'", 'blob:']);
});
