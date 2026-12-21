// Swap a shipped GLB's KTX2 (KHR_texture_basisu) textures for WebP (EXT_texture_webp) in place.
// Only the image bytes and texture JSON change: the meshopt geometry bytes are copied as they are.
// Run from the repo root:
// node art/webp.mjs public/assets/world/greybox.glb [more.glb ...]
// Why: the Basis transcoder needs eval, which the production CSP forbids (A19 D23).
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import vm from 'node:vm';
import sharp from 'sharp';

const files = process.argv.slice(2);
assert(files.length && files.every((f) => f.endsWith('.glb')), 'Expected one or more .glb paths');

const require = createRequire(import.meta.url);
const basisDir = 'three/examples/jsm/libs/basis/';
// three ships the Emscripten wrapper as a plain script inside an ESM package, so run it as CommonJS.
const BASIS = (() => {
  const module = { exports: {} };
  const file = require.resolve(`${basisDir}basis_transcoder.js`);
  const wrap = vm.runInThisContext(
    `(function (module, exports, require, __filename, __dirname) {${readFileSync(file, 'utf8')}\n})`,
  );
  wrap(module, module.exports, require, file, dirname(file));
  return module.exports;
})();
const basis = await BASIS({ wasmBinary: readFileSync(require.resolve(`${basisDir}basis_transcoder.wasm`)) });
basis.initializeBasis();
const RGBA32 = basis.transcoder_texture_format.cTFRGBA32.value;

// Decode the top mip of a KTX2/Basis image to raw RGBA pixels.
function decodeKtx2(bytes) {
  const file = new basis.KTX2File(new Uint8Array(bytes));
  try {
    assert(file.isValid(), 'Invalid KTX2');
    const width = file.getWidth();
    const height = file.getHeight();
    assert(file.startTranscoding(), 'KTX2 transcode start failed');
    const out = new Uint8Array(file.getImageTranscodedSizeInBytes(0, 0, 0, RGBA32));
    assert(file.transcodeImage(out, 0, 0, 0, RGBA32, 0, -1, -1), 'KTX2 transcode failed');
    return { width, height, alpha: file.getHasAlpha(), pixels: out };
  } finally {
    file.close();
    file.delete();
  }
}

const align = (n) => (n + 3) & ~3;

function readGlb(data) {
  assert.equal(data.readUInt32LE(0), 0x46546c67, 'Not a GLB');
  const jsonLength = data.readUInt32LE(12);
  const json = JSON.parse(data.toString('utf8', 20, 20 + jsonLength));
  const binStart = 20 + jsonLength;
  assert.equal(data.readUInt32LE(binStart + 4), 0x004e4942, 'Missing BIN chunk');
  const bin = data.subarray(binStart + 8, binStart + 8 + data.readUInt32LE(binStart));
  return { json, bin };
}

function writeGlb(json, bin) {
  const text = Buffer.from(JSON.stringify(json));
  const jsonChunk = Buffer.alloc(align(text.length), 0x20);
  text.copy(jsonChunk);
  const binChunk = Buffer.alloc(align(bin.length));
  bin.copy(binChunk);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8);
  const chunk = (type, body) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(body.length, 0);
    h.writeUInt32LE(type, 4);
    return [h, body];
  };
  return Buffer.concat([header, ...chunk(0x4e4f534a, jsonChunk), ...chunk(0x004e4942, binChunk)]);
}

for (const path of files) {
  const data = readFileSync(path);
  const { json, bin } = readGlb(data);
  const textures = json.textures ?? [];
  const ktx2 = new Set(textures.map((t) => t.extensions?.KHR_texture_basisu?.source).filter((i) => i != null));
  if (!ktx2.size) {
    console.log({ path, skipped: 'no KTX2 textures', bytes: data.length });
    continue;
  }
  assert.equal(json.buffers[0].uri, undefined, 'Buffer 0 must be the GLB BIN chunk');
  const normalSources = new Set(
    (json.materials ?? [])
      .map((m) => m.normalTexture?.index)
      .filter((i) => i != null)
      .map((i) => textures[i].extensions.KHR_texture_basisu.source),
  );

  // Every slice of the BIN chunk: plain buffer views and meshopt-compressed payloads.
  const slices = [];
  json.bufferViews.forEach((view, index) => {
    if (view.buffer === 0) slices.push({ owner: view, index, offset: view.byteOffset ?? 0, length: view.byteLength });
    const meshopt = view.extensions?.EXT_meshopt_compression;
    if (meshopt?.buffer === 0)
      slices.push({ owner: meshopt, index, offset: meshopt.byteOffset ?? 0, length: meshopt.byteLength });
  });
  slices.sort((a, b) => a.offset - b.offset);

  const replacements = new Map();
  const report = [];
  for (const source of ktx2) {
    const image = json.images[source];
    assert.equal(image.mimeType, 'image/ktx2');
    const view = json.bufferViews[image.bufferView];
    const bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    const { width, height, alpha, pixels } = decodeKtx2(bytes);
    assert(width <= 2048 && height <= 2048, 'Texture over 2048²');
    let pipeline = sharp(Buffer.from(pixels), { raw: { width, height, channels: 4 } });
    if (!alpha) pipeline = pipeline.removeAlpha();
    // Normals stay near-lossless (no chroma subsampling); colour, MR and lightmaps take lossy q90.
    const webp = normalSources.has(source)
      ? await pipeline.webp({ nearLossless: true, quality: 80, effort: 6 }).toBuffer()
      : await pipeline.webp({ quality: 90, effort: 6 }).toBuffer();
    replacements.set(image.bufferView, webp);
    image.mimeType = 'image/webp';
    report.push(`${image.name ?? source} ${width}x${height} ${(bytes.length / 1024).toFixed(1)} -> ${(webp.length / 1024).toFixed(1)} KB`);
  }

  const parts = [];
  let cursor = 0;
  for (const slice of slices) {
    const body = replacements.get(slice.index) && slice.owner === json.bufferViews[slice.index]
      ? replacements.get(slice.index)
      : bin.subarray(slice.offset, slice.offset + slice.length);
    const padded = align(cursor);
    if (padded > cursor) parts.push(Buffer.alloc(padded - cursor));
    slice.owner.byteOffset = padded;
    slice.owner.byteLength = body.length;
    parts.push(body);
    cursor = padded + body.length;
  }
  json.buffers[0].byteLength = cursor;

  for (const texture of textures) {
    const basisu = texture.extensions?.KHR_texture_basisu;
    if (!basisu) continue;
    delete texture.extensions.KHR_texture_basisu;
    texture.extensions.EXT_texture_webp = { source: basisu.source };
  }
  const swap = (list) => [...new Set((list ?? []).map((e) => (e === 'KHR_texture_basisu' ? 'EXT_texture_webp' : e)))];
  json.extensionsUsed = swap(json.extensionsUsed);
  json.extensionsRequired = swap(json.extensionsRequired);

  const out = writeGlb(json, Buffer.concat(parts));
  writeFileSync(path, out);
  console.log({ path, before: data.length, after: out.length, textures: report });
}
