import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Text } from 'troika-three-text';
import { expect, it, vi } from 'vitest';
import { gates, reactionSchema } from '../../../shared/content-schema';
import { gateController } from '../boss/gates';
import { bossController } from '../boss/reactions';
import { required } from '../world';
import { engravings, inscription, surfaceFor } from './engraving';
import { debate, gate } from './scripts';

async function asset(path: string) {
  const bytes = await readFile(`public/assets/${path}.glb`);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  if (path.startsWith('world'))
    loader.register(() => ({
      name: 'geometry-only',
      loadMaterial: async () => new THREE.MeshBasicMaterial(),
    }));
  return (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene;
}

it('covers all six P07a surfaces and every reaction in each script', async () => {
  const root = await asset('world/greybox');
  const stone = engravings(root);
  expect(stone.anchors.size).toBe(6);
  expect(new Set([...gate, ...debate].map(({ line }) => surfaceFor(line)))).toEqual(
    new Set(stone.anchors.keys()),
  );
  expect(surfaceFor({ speaker: 'system', text: '', surface: 'anchor_engrave_gate' })).toBe('gate');
  for (const script of [gate, debate]) {
    expect(new Set(script.flatMap((c) => c.reactions))).toEqual(new Set(reactionSchema.options));
  }
  stone.dispose();
  const faces = gateController(root);
  for (const cue of gate) {
    faces.speak(cue.line.speaker, cue.reactions);
    faces.update(0.6);
    for (const name of gates) {
      const face = required(root, `anchor_face_${name}`);
      expect(face.children).toHaveLength(2);
      for (const node of face.children) expect(node.visible).toBe(name === cue.line.speaker);
    }
  }
});

it('caps inscriptions, ignores stale layout results, replaces interim words and fades', async () => {
  const root = await asset('world/greybox');
  const stone = engravings(root);
  const callbacks: Array<() => void> = [];
  const sync = vi.spyOn(Text.prototype, 'sync').mockImplementation(function (this: Text, ready) {
    Object.defineProperty(this, 'textRenderInfo', {
      value: { blockBounds: [-3, -1, 3, 1] },
      configurable: true,
    });
    this.geometry.instanceCount = 10;
    callbacks.push(ready);
  });
  try {
    stone.write('gate', 'first', { interim: true });
    const mesh = required(root, 'anchor_engrave_gate').children[0] as Text;
    stone.write('gate', '<b>new</b>', { interim: true });
    callbacks[0]();
    expect(mesh.visible).toBe(false);
    callbacks[1]();
    stone.update(8);
    expect(mesh.visible).toBe(true);
    expect(mesh.text).toBe('<b>new</b>');
    expect(mesh.scale.x).toBeLessThan(1);
    stone.write('gate', '<b>new</b>');
    stone.update(0.5);
    expect(mesh.material.uniforms.front.value).toBeGreaterThan(0);
    expect(mesh.material.uniforms.front.value).toBeLessThan(10);
    stone.update(3);
    expect(mesh.fillOpacity).toBeLessThan(1);
    stone.update(1);
    expect(mesh.visible).toBe(false);
    stone.write('hall', 'next');
    stone.write('throne', 'last');
    expect(required(root, 'anchor_engrave_gate').children).toHaveLength(0);
    expect(inscription('a'.repeat(300))).toHaveLength(120);
  } finally {
    sync.mockRestore();
    stone.dispose();
  }
});

it('drives the real seated morphs, heals cracks, pulses and settles from a burst', async () => {
  const root = await asset('boss/placeholder');
  const boss = bossController(root);
  const face = required(root, 'sn_boss_face') as THREE.Mesh;
  const weights = () => face.morphTargetInfluences ?? [];
  const uniform = (name: string, key: string) => {
    const node = required(root, `sn_boss_${name}`) as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.ShaderMaterial
    >;
    return node.material.uniforms[key].value;
  };
  const halo = () => uniform('halo', 'haloIntensity');
  const level = () => uniform('cracks', 'crackLevel');
  boss.react({ eyes: 'open', crackLevel: 2, halo: 0.6 }, ['eyes']);
  boss.update(2);
  expect(weights()[0]).toBeCloseTo(1);
  expect(level()).toBeCloseTo(2);
  boss.react({ eyes: 'open', crackLevel: 1, halo: 0.8 }, ['smirk']);
  boss.update(0.5);
  expect(weights()[2]).toBe(1);
  expect(level()).toBeLessThan(1.5);
  boss.react({ eyes: 'wide', crackLevel: 4, halo: 0.2 }, ['eyes', 'burst']);
  expect(Math.abs(boss.update(0.02))).toBeGreaterThan(0);
  expect(halo()).toBeGreaterThan(1);
  expect(boss.update(2)).toBeCloseTo(0);
  expect(weights()[1]).toBeCloseTo(1);
  expect(weights()[2]).toBe(0);
  expect(level()).toBeCloseTo(4);
  const dim = halo();
  boss.update(0.1);
  expect(halo()).not.toBe(dim);
  boss.react({ eyes: 'closed', crackLevel: 0, halo: 0 }, []);
  boss.update(3);
  expect(halo()).toBe(0);
  expect(weights()[1]).toBe(0);
  expect(root.position.length()).toBe(0);
});
