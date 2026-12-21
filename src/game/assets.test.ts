import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

function glbs(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return glbs(path);
    return entry.name.toLowerCase().endsWith('.glb') ? [path] : [];
  });
}

function gltfJson(path: string) {
  const data = readFileSync(path);
  expect(data.readUInt32LE(0)).toBe(0x46546c67);
  const length = data.readUInt32LE(12);
  return JSON.parse(data.toString('utf8', 20, 20 + length));
}

const shipped = glbs('public/assets');

it('ships every GLB with WebP textures and no Basis/KTX2 (the CSP forbids its eval)', () => {
  expect(shipped.length).toBeGreaterThanOrEqual(5);
  for (const path of shipped) {
    const gltf = gltfJson(path);
    const used: string[] = gltf.extensionsUsed ?? [];
    expect(used, path).not.toContain('KHR_texture_basisu');
    expect(used, path).toContain('EXT_meshopt_compression');
    for (const image of gltf.images ?? []) expect(image.mimeType, path).toBe('image/webp');
    for (const texture of gltf.textures ?? []) {
      expect(texture.extensions?.KHR_texture_basisu, path).toBeUndefined();
      expect(texture.extensions?.EXT_texture_webp?.source, path).toBeTypeOf('number');
    }
    if (gltf.images?.length) expect(gltf.extensionsRequired, path).toContain('EXT_texture_webp');
  }
});

it('keeps KTX2Loader and the Basis transcoder out of the client', () => {
  const files = (function walk(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return walk(path);
      return /\.ts$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [path] : [];
    });
  })('src');
  for (const path of files) {
    const source = readFileSync(path, 'utf8');
    expect(source, path).not.toMatch(/from\s+['"][^'"]*(KTX2Loader|basis)[^'"]*['"]/);
  }
});
