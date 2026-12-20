import * as THREE from 'three';
import { safeText } from '../ui/safeText';

// Dev inspection only. Use authored volumes so a missing floor or blocked
// threshold is visible when reviewing the GLB, even before the engine exists.
export function viewerWalk(
  world: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  canvas: HTMLCanvasElement,
  panel: HTMLElement,
) {
  function required(name: string) {
    const node = world.getObjectByName(name);
    if (!node) throw new Error(`Missing greybox node ${name}`);
    return node;
  }
  const spawn = required('anchor_spawn');
  const throne = required('anchor_boss');
  const occupied = !!throne.getObjectByName('sn_boss_body');
  const solids: THREE.Box3[] = [];
  const floors: THREE.Box3[] = [];
  const leaves = new Map<string, THREE.Box3>();
  const triggers = new Map<string, THREE.Box3>();
  world.traverse((node) => {
    if (!/^(col|trig)_/.test(node.name)) return;
    node.visible = false;
    if (node.name === 'col_boss' && !occupied) return;
    const bounds = new THREE.Box3().setFromObject(node);
    if (node.name.startsWith('trig_')) triggers.set(node.name, bounds);
    else if (bounds.max.y < 0.01 || node.name.startsWith('col_step_')) floors.push(bounds);
    else {
      if (node.name.startsWith('col_door_')) leaves.set(node.name, bounds);
      solids.push(bounds);
    }
  });
  const doors = ['left', 'right'].map((side) => {
    const bounds = leaves.get(`col_door_${side}`);
    if (!bounds) throw new Error('Missing door collider');
    return { door: required(`sn_gate_door_${side}`), bounds };
  });
  const gate = triggers.get('trig_gate');
  if (!gate) throw new Error('Missing gate trigger');
  const info = document.createElement('p');
  safeText(info, 'WASD to walk · Shift to hurry · Drag to look');
  const status = document.createElement('output');
  panel.append(info, status, document.createElement('br'));
  const keys = new Set<string>();
  window.addEventListener('keydown', (e) => keys.add(e.code));
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  camera.rotation.order = 'YXZ';
  camera.fov = 65;
  camera.near = 0.03;
  camera.updateProjectionMatrix();
  canvas.setAttribute('aria-label', info.textContent ?? '');
  canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    camera.rotation.y -= e.movementX * 0.004;
    camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x - e.movementY * 0.004, -1.5, 1.5);
  };

  const pos = camera.position;
  function bridge() {
    spawn.getWorldPosition(pos);
    pos.y += 1.65;
    camera.rotation.set(0.25, 0, 0);
  }
  bridge();
  for (const [label, action] of [
    ['Bridge', bridge],
    [
      'Throne',
      () => {
        throne.getWorldPosition(pos);
        pos.z += 8;
        pos.y = 1.65;
        camera.rotation.set(0.34, 0, 0);
      },
    ],
  ] as const) {
    const button = document.createElement('button');
    safeText(button, label);
    button.onclick = action;
    panel.append(button);
  }

  function move(x: number, z: number) {
    const radius = 0.28;
    let floor = -Infinity;
    for (const { min, max } of floors) {
      if (x >= min.x && x <= max.x && z >= min.z && z <= max.z) floor = Math.max(floor, max.y);
    }
    if (!Number.isFinite(floor) || floor > pos.y - 1.65 + 0.22) return;
    for (const { min, max } of solids) {
      if (x > min.x - radius && x < max.x + radius && z > min.z - radius && z < max.z + radius)
        return;
    }
    pos.set(x, floor + 1.65, z);
  }

  let opening = 0;
  return (dt: number) => {
    const x = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    const z = Number(keys.has('KeyS')) - Number(keys.has('KeyW'));
    const { y } = camera.rotation;
    const step = (Math.min(0.04, dt) * (keys.has('ShiftLeft') ? 8 : 3.4)) / (Math.hypot(x, z) || 1);
    if (x || z) {
      move(pos.x + step * (x * Math.cos(y) + z * Math.sin(y)), pos.z);
      move(pos.x, pos.z + step * (z * Math.cos(y) - x * Math.sin(y)));
    }
    // Slide the two leaves into the wall and move their colliders with them.
    const next = THREE.MathUtils.damp(opening, pos.z < gate.max.z ? 3.05 : 0, 4, dt);
    doors.forEach(({ door, bounds }, i) => {
      const sign = i === 0 ? -1 : 1;
      door.position.x = sign * next;
      bounds.min.x += sign * (next - opening);
      bounds.max.x += sign * (next - opening);
    });
    opening = next;
    let region = 'Walk';
    for (const [name, box] of triggers) if (box.containsPoint(pos)) region = name;
    const readout = `${region} · x ${pos.x.toFixed(1)} · z ${pos.z.toFixed(1)}`;
    if (status.textContent !== readout) safeText(status, readout);
  };
}
