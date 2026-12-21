import * as THREE from 'three';
import type { BossState } from '../../../shared/api';
import { loadAssets } from '../assets';
import { bossController } from '../boss/reactions';
import { engravings } from '../dialogue/engraving';
import type { Flow } from '../flow';
import { renderWorld } from '../render';
import { required } from '../world';

export async function throneScene(canvas: HTMLCanvasElement, flow: Flow, high: boolean) {
  canvas.setAttribute('aria-label', 'The God of Comics seated on the throne');
  const renderer = new THREE.WebGLRenderer({ canvas });
  const [{ scene: root }, statue] = await loadAssets(renderer, [
    '/assets/world/greybox.glb',
    '/assets/boss/placeholder.glb',
  ]);
  root.traverse((node) => {
    if (/^(col|trig)_/.test(node.name)) node.visible = false;
  });
  const seat = required(root, 'anchor_boss');
  seat.add(statue.scene);
  const boss = bossController(statue.scene);
  const stone = engravings(root);
  const view = renderWorld(renderer, root, high);
  view.avatar.visible = false;
  const { camera } = view;
  const base = seat.getWorldPosition(new THREE.Vector3());
  const floor = required(root, 'anchor_engrave_throne').getWorldPosition(new THREE.Vector3());
  const target = new THREE.Vector3();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let last = 0;
  let portrait = 0;
  let carving = 0;
  let draft = false;
  let next: (() => void) | undefined;

  renderer.setAnimationLoop((now) => {
    if (flow.gated || document.hidden) {
      last = 0;
      return;
    }
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    portrait -= dt;
    carving -= dt;
    if (carving <= 0 && next) {
      const done = next;
      next = undefined;
      done();
    }
    const shake = boss.update(dt);
    const narrow = Math.max(1, 1 / camera.aspect);
    if (portrait > 0) {
      target.copy(base);
      target.y += 5.3;
      camera.position.set(reduced.matches ? 0 : shake, target.y + 0.2, base.z + 4.6 * narrow);
    } else if (draft || carving > 0) {
      target.copy(floor);
      camera.position.set(0, 3.4 * narrow, floor.z + 3.4 * narrow);
    } else {
      target.copy(base);
      target.y += 3.6;
      camera.position.set(0, target.y, base.z + 7.3 * narrow);
    }
    camera.lookAt(target);
    stone.update(dt);
    view.draw(dt);
  });

  return {
    resize: view.resize,
    react(state: BossState, reactions: string[]) {
      boss.react(state, reactions);
    },
    speak(text: string, done: () => void) {
      draft = false;
      portrait = 1.5;
      carving = 4;
      stone.write('throne', text, { delay: portrait });
      next = done;
    },
    write(text: string, interim: boolean) {
      draft = interim && !!text;
      portrait = 0;
      carving = interim ? 0 : 4;
      stone.write('throne', text, { interim });
    },
  };
}
