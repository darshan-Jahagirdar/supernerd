// Run from the repo root with an uncompressed, embedded Blender export.
// node art/pack.mjs /tmp/arch.glb public/assets/gate/arch.glb
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

const [, , input, output] = process.argv;
assert(input?.endsWith('.glb') && output?.endsWith('.glb'), 'Expected input.glb output.glb');
assert(resolve(input) !== resolve(output), 'Keep the raw export separate');
const asset = basename(output, '.glb');
const temp = mkdtempSync(join(tmpdir(), 'sn-pack-'));
try {
  const path = join(temp, 'packed.glb');
  execFileSync('gltfpack', [
    '-i', input, '-o', path, '-cc', '-ce', 'ext', '-kn', '-km', '-ke',
    '-tc', '-tu', 'normal', '-tq', '9', '-vp', '16', '-vn', '12', '-vt', '14',
    ...(asset === 'candela' ? ['-si', '0.50', '-se', '0.001'] : []),
  ]);
  const data = readFileSync(path);
  const end = 20 + data.readUInt32LE(12);
  const gltf = JSON.parse(data.toString('utf8', 20, end));
  for (const ext of ['EXT_meshopt_compression', 'KHR_texture_basisu']) {
    assert(gltf.extensionsRequired.includes(ext), ext);
  }
  assert(gltf.nodes.some((n) => n.name?.startsWith('sn_')), 'Missing named art node');
  const primitives = gltf.meshes.flatMap((mesh) => mesh.primitives);
  const triangles = primitives.reduce((sum, p) => sum + gltf.accessors[p.indices].count / 3, 0);
  if (asset === 'shield') assert(triangles <= 15000);
  if (asset === 'arch') {
    assert(primitives.every((p) => p.attributes.TEXCOORD_1 !== undefined));
    assert(gltf.materials.some((m) => m.emissiveTexture?.texCoord === 1));
  }
  // Read the KTX2 Data Format Descriptor to check the actual Basis encoding.
  const encodings = gltf.images.map((image) => {
    assert.equal(image.mimeType, 'image/ktx2');
    const start = end + 8 + (gltf.bufferViews[image.bufferView].byteOffset ?? 0);
    const width = data.readUInt32LE(start + 20);
    const height = data.readUInt32LE(start + 24);
    assert(width <= 2048 && height <= 2048);
    assert(data.readUInt32LE(start + 40) > 1, 'Missing mipmaps');
    return data[start + data.readUInt32LE(start + 48) + 12];
  });
  function checkTexture(info, encoding) {
    if (!info) return;
    const source = gltf.textures[info.index].extensions.KHR_texture_basisu.source;
    assert.equal(encodings[source], encoding, 'Unexpected KTX2 color model');
  }
  for (const mat of gltf.materials) {
    checkTexture(mat.pbrMetallicRoughness?.baseColorTexture, 163); // ETC1S
    checkTexture(mat.emissiveTexture, 163);
    checkTexture(mat.normalTexture, 166); // UASTC
  }
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, data);
  console.log({ asset, triangles, primitives: primitives.length, bytes: data.length });
} finally {
  rmSync(temp, { recursive: true, force: true });
}
