import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { cameraRig } from './camera';
import { placeDisplays, souvenirs } from './interaction/displays';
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

it('can approach every display on foot in the hall before the throne takes control', async () => {
  const root = await greybox();
  const world = await createWorld(root);
  const nearest = placeDisplays(root);
  const anchors = new Set<string>();
  root.traverse((node) => {
    if (/^anchor_(souvenir|relic)_/.test(node.name)) anchors.add(node.name);
  });
  expect(anchors.size).toBe(18);
  expect(new Set(souvenirs.map((s) => s.anchor))).toEqual(anchors);
  expect(nearest(world.position)).toBeUndefined();
  const velocity = new THREE.Vector3();
  function walkTo(x: number, z: number) {
    for (let i = 0; i < 600; i++) {
      velocity.set(x - world.position.x, 0, z - world.position.z);
      if (velocity.length() < 0.06) return;
      world.step(velocity.normalize().multiplyScalar(4), true);
      expect(world.inside('trig_throne')).toBe(false);
    }
    throw new Error(`Blocked walking to ${x},${z} at ${world.position.toArray()}`);
  }
  walkTo(0, 5);
  expect(world.inside('trig_hall_entry')).toBe(true);
  for (const item of souvenirs) {
    const anchor = required(root, item.anchor);
    const display = required(root, item.id);
    expect(display.parent).toBe(anchor);
    const { x, z } = anchor.getWorldPosition(new THREE.Vector3());
    if (item.treatment === 'Corner') {
      walkTo(8.7, 5);
    } else if (item.sealed || item.treatment === 'Shrine') {
      walkTo(Math.sign(x) * 4, -13.55);
      walkTo(x, -13.55);
    } else {
      walkTo(Math.sign(x) * 4.45, z);
    }
    expect(nearest(world.position)?.id, item.id).toBe(item.id);
    if (item.sealed || item.treatment === 'Shrine') walkTo(Math.sign(x) * 4, -13.55);
    walkTo(0, 5);
  }
  world.dispose();
});

it('renders the JSON treatments on the authored shelves, plinths and corner', async () => {
  const root = await greybox();
  placeDisplays(root);
  for (const { id, treatment } of souvenirs) {
    const display = required(root, id);
    const jewel = display.children[0] as THREE.Mesh<
      THREE.OctahedronGeometry,
      THREE.MeshStandardMaterial
    >;
    const meshes = display.children as THREE.Mesh[];
    switch (treatment) {
      case 'Dusty':
        expect(jewel.material.roughness).toBe(1);
        expect(display.getWorldPosition(new THREE.Vector3()).y).toBeLessThan(1);
        break;
      case 'Polished':
        expect(jewel.material.roughness).toBeLessThan(0.2);
        break;
      case 'Centrepiece':
      case 'Shrine':
        expect(meshes.some((m) => m.geometry instanceof THREE.TorusGeometry)).toBe(true);
        expect(display.scale.x).toBe(treatment === 'Shrine' ? 1.4 : 1);
        break;
      case 'Turned':
        expect(display.getWorldDirection(new THREE.Vector3()).x).toBeCloseTo(-1);
        break;
      case 'Veiled':
        expect(meshes.some((m) => (m.material as THREE.Material).transparent)).toBe(true);
        break;
      case 'Caged':
        expect(meshes.filter((m) => m.scale.x < 0.05 && m.scale.y > 0.8)).toHaveLength(5);
        break;
      case 'Corner':
        expect(display.scale.y).toBeLessThan(0.3);
        break;
      case 'Sealed': {
        const glass = required(root, `sn_hall_${id.toLowerCase()}`);
        expect(
          new THREE.Box3()
            .setFromObject(glass)
            .containsBox(new THREE.Box3().setFromObject(display)),
        ).toBe(true);
        break;
      }
      default:
        expect(treatment).toBe('Neutral');
        expect(jewel.material.roughness).toBe(0.65);
    }
  }
});
