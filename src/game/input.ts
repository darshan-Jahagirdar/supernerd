import * as THREE from 'three';

type Action = 'inspect' | 'take' | 'talk-start' | 'talk-end' | 'type' | 1 | 2 | 3 | 4;
const actions = new Map<string, Action>([
  ['KeyE', 'inspect'],
  ['Enter', 'take'],
  ['KeyV', 'talk-start'],
  ['KeyT', 'type'],
  ['Digit1', 1],
  ['Digit2', 2],
  ['Digit3', 3],
  ['Digit4', 4],
]);

export function walkInput(
  canvas: HTMLCanvasElement,
  look: (dx: number, dy: number) => void,
  pause: (paused: boolean, failed?: boolean) => void,
  action: (value: Action) => void,
) {
  const keys = new Set<string>();
  const velocity = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const locked = () => document.pointerLockElement === canvas;
  function clear() {
    if (keys.has('KeyV')) action('talk-end');
    keys.clear();
    if (locked()) document.exitPointerLock();
    pause(true);
  }
  document.addEventListener('pointerlockchange', () => {
    if (locked()) pause(false);
    else clear();
  });
  document.addEventListener('pointerlockerror', () => pause(true, true));
  window.addEventListener('blur', clear);
  document.addEventListener('mousemove', (event) => {
    if (locked()) look(event.movementX, event.movementY);
  });
  window.addEventListener('keydown', (event) => {
    if (!locked() || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code === 'Escape') return clear();
    keys.add(event.code);
    const value = actions.get(event.code);
    if (value) action(value);
  });
  window.addEventListener('keyup', (event) => {
    if (keys.delete(event.code) && event.code === 'KeyV') action('talk-end');
  });
  return {
    clear,
    async start() {
      try {
        await canvas.requestPointerLock();
      } catch {
        pause(true, true);
      }
    },
    velocity(yaw: number, benchmark: boolean) {
      const x = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
      const z = Number(keys.has('KeyS')) - Number(benchmark || keys.has('KeyW'));
      return velocity.set(x, 0, z).normalize().applyAxisAngle(up, yaw).multiplyScalar(4);
    },
  };
}
