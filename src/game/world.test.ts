import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { cameraRig } from './camera';
import { createWorld, required } from './world';

async function greybox() {
  const bytes = await readFile('public/assets/world/greybox.glb');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // Decode real geometry in Node without needing a GPU texture transcoder.
  loader.register(() => ({
    name: 'geometry-only',
    loadMaterial: async () => new THREE.MeshBasicMaterial(),
  }));
  return (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene;
}

it('walks the P07a bridge, stops at closed doors, crosses the hall and climbs the dais', async () => {
  const root = await greybox();
  const world = await createWorld(root);
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.03, 120);
  const rig = cameraRig(camera, root);
  const doorApproach = new THREE.Vector3(0, 0.915, 6);
  expect(rig.update(doorApproach)).toBeLessThan(1.7);
  const forward = new THREE.Vector3(0, 0, -4);
  const seen = new Set<string>();
  for (let i = 0; i < 900; i++) {
    world.step(forward, i >= 360);
    for (const trigger of ['trig_gate', 'trig_hall_entry', 'trig_throne']) {
      if (world.inside(trigger)) seen.add(trigger);
    }
    if (i === 359) expect(world.position.z).toBeCloseTo(8.64, 1);
  }
  expect([...seen]).toEqual(['trig_gate', 'trig_hall_entry', 'trig_throne']);
  expect(world.position.z).toBeCloseTo(-21.04, 1);
  expect(world.position.y).toBeCloseTo(1.635, 1);
  expect(required(root, 'sn_gate_door_left').position.x).toBeCloseTo(-3.05);
  expect(rig.update(doorApproach)).toBeCloseTo(3.8);
  for (let i = 0; i < 300; i++) world.step(new THREE.Vector3(4, 0, 0), true);
  expect(world.position.x).toBeCloseTo(10.725, 1);
  world.dispose();
});

it('shortens follow, lock and shot positions at walls, including when looking away', async () => {
  const root = await greybox();
  const camera = new THREE.PerspectiveCamera(65, 16 / 9, 0.03, 120);
  const rig = cameraRig(camera, root);
  const player = new THREE.Vector3(0, 0.915, -31.5);
  rig.look(-Math.PI / 0.002, 0);
  expect(rig.update(player)).toBeLessThan(0.5);
  expect(camera.position.z).toBeGreaterThan(-32);
  rig.setShot((eye, target) => {
    eye.set(20, 1.55, -30);
    target.set(24, 1.55, -30);
  });
  rig.update(player.set(10.6, 0.915, -30));
  expect(camera.position.x).toBeLessThan(11.06);
  rig.setShot();
  rig.lock(new THREE.Vector3(0, 2, -24));
  rig.update(player);
  expect(camera.position.x).toBeLessThan(11.06);
  rig.lock();
  const corner = new THREE.Vector3();
  camera.updateProjectionMatrix();
  for (const dy of [-500, 325, 550]) {
    rig.look(0, dy);
    for (let i = 0; i < 360; i++) {
      rig.look(Math.PI / 0.36, 0);
      rig.update(player);
      camera.updateMatrixWorld();
      for (const x of [-1, 1]) {
        for (const y of [-1, 1]) {
          corner.set(x, y, -1).unproject(camera);
          expect(corner.x).toBeLessThan(11.06);
          expect(corner.z).toBeGreaterThan(-32);
          expect(corner.y).toBeGreaterThan(0);
        }
      }
    }
  }
});
