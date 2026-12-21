import * as THREE from 'three';
import data from '../../../content/souvenirs.json';
import { souvenirsSchema } from '../../../shared/content-schema';
import { required } from '../world';

export const souvenirs = souvenirsSchema.parse(data);
export type Souvenir = (typeof souvenirs)[number];

// Abstract display pieces until the final props arrive. P07a already supplies
// the stepped shelves, shrine, glass cases and outward-facing anchor transforms.
export function placeDisplays(root: THREE.Object3D) {
  const block = new THREE.BoxGeometry();
  const stone = new THREE.OctahedronGeometry(0.32);
  const ring = new THREE.TorusGeometry(0.49, 0.022, 6, 32);
  const gold = new THREE.MeshStandardMaterial({
    color: 0xffca66,
    emissive: 0x563000,
    roughness: 0.16,
    metalness: 0.45,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x243347 });
  const veil = new THREE.MeshStandardMaterial({
    color: 0x170e28,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
  });
  const targets = souvenirs.map((item) => {
    const anchor = required(root, item.anchor);
    const position = anchor.getWorldPosition(new THREE.Vector3());
    const display = new THREE.Group();
    display.name = item.id;
    anchor.add(display);
    function bar(
      material: THREE.Material,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
    ) {
      const mesh = new THREE.Mesh(block, material);
      mesh.position.set(x, y, z);
      mesh.scale.set(w, h, d);
      display.add(mesh);
      return mesh;
    }
    const jewel = new THREE.Mesh(
      stone,
      new THREE.MeshStandardMaterial({
        color: 0x6296b8,
        roughness: 0.65,
        flatShading: true,
      }),
    );
    jewel.position.y = 0.44;
    display.add(jewel);
    const base = bar(dark, 0, 0.05, 0, 0.74, 0.1, 0.64);
    const inlay = bar(gold, 0, 0.05, 0.32, 0.46, 0.025, 0.01);
    switch (item.treatment) {
      case 'Dusty':
        jewel.material.color.set(0x96846f);
        jewel.material.roughness = 1;
        inlay.material = dark;
        bar(dark, 0, 0.49, 0.21, 0.025, 0.3, 0.05).rotation.z = 0.35;
        break;
      case 'Polished':
        jewel.material.color.set(0xffdb93);
        jewel.material.roughness = 0.1;
        jewel.material.metalness = 0.48;
        break;
      case 'Shrine':
      case 'Centrepiece': {
        const halo = new THREE.Mesh(ring, gold);
        halo.position.y = 0.55;
        jewel.position.y = 0.55;
        jewel.material = gold;
        display.add(halo);
        if (item.treatment === 'Shrine') {
          base.material = gold;
          display.scale.setScalar(1.4);
          display.position.z = 0.45;
        }
        break;
      }
      case 'Turned':
        // The Cerebro anchor already faces the wall. Give it a distinct back.
        bar(dark, 0, 0.44, -0.27, 0.59, 0.59, 0.12);
        break;
      case 'Veiled':
        bar(veil, 0, 0.47, 0, 0.8, 0.89, 0.73);
        break;
      case 'Caged':
        for (let i = -2; i <= 2; i++) {
          bar(dark, i * 0.19, 0.47, 0.35, 0.035, 0.88, 0.035);
        }
        bar(dark, 0, 0.92, 0, 0.84, 0.06, 0.77);
        break;
      case 'Corner':
        display.scale.set(0.86, 0.28, 0.86);
        display.rotation.y = 0.4;
        break;
      case 'Sealed':
        display.scale.setScalar(1.8);
        jewel.material.color.set(0xbadfff);
        jewel.material.emissive.set(0x275274);
        break;
      case 'Neutral':
        break;
      default:
        throw new Error('Unknown display treatment');
    }
    return { item, position, jewel };
  });

  let active: (typeof targets)[number] | undefined;
  return (player?: THREE.Vector3) => {
    let nearest: typeof active;
    let best = Infinity;
    if (player) {
      for (const target of targets) {
        const { position, item } = target;
        const dx = Math.abs(position.x - player.x);
        const dz = Math.abs(position.z - player.z);
        if (dx * dx + dz * dz > 2.6 ** 2) continue;
        // Rank by distance to the accessible edge. Upper shelves are recessed
        // and the plinths reach a metre forward, just before the throne trigger.
        const plinth = item.sealed || item.treatment === 'Shrine';
        const depth = plinth ? Math.max(0, dz - 1.1) : dz;
        const width = plinth || item.treatment === 'Corner' ? dx : Math.max(0, dx - 1.5);
        const score = width ** 2 + depth ** 2;
        if (score < best) {
          best = score;
          nearest = target;
        }
      }
    }
    if (nearest !== active) {
      active?.jewel.scale.setScalar(1);
      nearest?.jewel.scale.setScalar(1.15);
      active = nearest;
    }
    return active?.item;
  };
}
