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
const blockout = asset === 'greybox' || asset === 'placeholder';
const temp = mkdtempSync(join(tmpdir(), 'sn-pack-'));
try {
  const path = join(temp, 'packed.glb');
  execFileSync('gltfpack', [
    '-i', input, '-o', path, '-cc', '-ce', 'ext', '-kn', '-km', '-ke',
    '-tc', '-tu', 'normal', '-tq', '9', '-vp', '16', '-vn', '12', '-vt', '14',
    // Keep helper bounds and morphs in metres on the named nodes.
    ...(blockout ? ['-vpf', '-kv'] : []),
    ...(asset === 'candela' ? ['-si', '0.50', '-se', '0.001'] : []),
  ]);
  const data = readFileSync(path);
  const end = 20 + data.readUInt32LE(12);
  const gltf = JSON.parse(data.toString('utf8', 20, end));
  assert(gltf.extensionsRequired.includes('EXT_meshopt_compression'));
  if (asset !== 'placeholder') assert(gltf.extensionsRequired.includes('KHR_texture_basisu'));
  assert(gltf.nodes.some((n) => n.name?.startsWith('sn_')), 'Missing named art node');
  const primitives = gltf.meshes.flatMap((mesh) => mesh.primitives);
  const triangles = primitives.reduce((sum, p) => sum + gltf.accessors[p.indices].count / 3, 0);
  if (asset === 'shield') assert(triangles <= 15000);
  if (asset === 'greybox') {
    assert(triangles <= 600000);
    const names = new Set(gltf.nodes.map((n) => n.name));
    assert.equal(names.size, gltf.nodes.length, 'Duplicate world node');
    const faces = ['lauda', 'tersa', 'candela'];
    const souvenirs = Array.from({ length: 16 }, (_, i) => String(i + 1).padStart(2, '0'));
    for (const name of [
      'anchor_spawn', 'anchor_boss', 'anchor_throne_seat',
      'anchor_relic_mjolnir', 'anchor_relic_stormbreaker',
      ...faces.map((id) => `anchor_face_${id}`),
      ...[...faces, 'gate', 'hall', 'throne'].map((id) => `anchor_engrave_${id}`),
      ...souvenirs.map((id) => `anchor_souvenir_${id}`),
      'trig_gate', 'trig_hall_entry', 'trig_throne',
      'sn_gate_door_left', 'sn_gate_door_right', 'col_door_left', 'col_door_right',
    ]) assert(names.has(name), name);
    for (const node of gltf.nodes) {
      if (/^(col|trig)_/.test(node.name)) assert(node.mesh != null, node.name);
      if (node.name.startsWith('anchor_engrave_')) {
        assert(node.extras.width > 0 && node.extras.height > 0, node.name);
      }
    }
    assert(gltf.materials.some((m) => m.emissiveTexture?.texCoord === 1));
  }
  if (asset === 'placeholder') {
    assert(triangles <= 150000);
    for (const part of ['body', 'head', 'face', 'halo', 'cracks']) {
      const node = gltf.nodes.find((n) => n.name === `sn_boss_${part}`);
      assert(node?.mesh != null, part);
      const mesh = gltf.meshes[node.mesh];
      if (part === 'face') {
        assert.deepEqual(mesh.extras.targetNames, ['open', 'wide', 'smirk']);
        assert.deepEqual(mesh.weights, [0, 0, 0]);
      }
      if (part === 'cracks') assert(mesh.primitives[0].attributes.COLOR_0 != null);
    }
    assert(gltf.materials.some((m) => m.extras?.crackLevel === 0));
    assert(gltf.materials.some((m) => m.extras?.haloIntensity > 0));
  }
  if (asset === 'arch') {
    assert(primitives.every((p) => p.attributes.TEXCOORD_1 !== undefined));
    assert(gltf.materials.some((m) => m.emissiveTexture?.texCoord === 1));
  }
  // Read the KTX2 Data Format Descriptor to check the actual Basis encoding.
  const encodings = (gltf.images ?? []).map((image) => {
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
