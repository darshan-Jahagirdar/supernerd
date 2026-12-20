import * as THREE from 'three';
import { safeText } from '../../ui/safeText';
import { loadAssets } from '../assets';
import { gateController } from '../boss/gates';
import { bossController } from '../boss/reactions';
import type { Flow } from '../flow';
import { renderWorld } from '../render';
import { required } from '../world';
import { engravings, surfaceFor } from './engraving';
import { dialogueOverlay } from './overlay';
import { dialogueQueue } from './queue';
import { debate, gate } from './scripts';

export async function mock(canvas: HTMLCanvasElement, flow: Flow, query: URLSearchParams) {
  const parent = canvas.closest('main');
  const stats = document.querySelector('#stats');
  const status = document.querySelector('#status');
  if (!parent || !(stats instanceof HTMLElement) || !status) throw new Error('Missing dialogue UI');
  const atGate = query.get('mock') === 'gate';
  const script = atGate ? gate : debate;
  const floor = atGate ? 'gate' : 'throne';
  const renderer = new THREE.WebGLRenderer({ canvas });
  const [{ scene: root }, statue] = await loadAssets(renderer, [
    '/assets/world/greybox.glb',
    '/assets/boss/placeholder.glb',
  ]);
  root.traverse((node) => {
    if (/^(col|trig)_/.test(node.name)) node.visible = false;
  });
  required(root, 'anchor_boss').add(statue.scene);
  const boss = bossController(statue.scene);
  const faces = gateController(root);
  const stone = engravings(root);
  const view = renderWorld(renderer, root, query.get('quality') !== 'low');
  view.avatar.visible = false;
  const { camera } = view;
  const pose = new THREE.Vector3();
  const target = new THREE.Vector3();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let surface = '';
  const portraitSeconds = 1.6;
  let closeup = false;
  let age = 0;
  let index = -1;
  let typing = false;
  let hold = 0;
  let last = 0;
  let frames = 0;
  let elapsed = 0;
  let slowest = Infinity;
  let cueFrames = 0;
  let cueSeconds = 0;
  let report = '';
  let label = '';

  function frame(name: string, portrait = false) {
    surface = name;
    closeup = portrait;
    const anchor = stone.anchors.get(name);
    if (!anchor) throw new Error('Missing engraving surface');
    anchor.getWorldPosition(target);
    if (portrait) {
      required(root, 'anchor_boss').getWorldPosition(target);
      target.y += 5.3;
      pose.copy(target).add(new THREE.Vector3(0, 0.2, 4.6));
    } else if (name === 'gate' || name === 'hall' || name === 'throne') {
      pose.copy(target).add(new THREE.Vector3(0, 3.15, 3.25));
    } else {
      target.y += 1.48;
      pose.copy(target).add(new THREE.Vector3(0, 0, 4.65));
    }
    camera.position.copy(pose);
    camera.lookAt(target);
  }

  const queue = dialogueQueue((line) => {
    faces.speak(line?.speaker ?? '', line ? script[index].reactions : []);
    overlay.subtitle(line?.speaker ?? '', line?.text ?? '');
    if (!line) return;
    frame(surfaceFor(line), line.speaker === 'boss');
    stone.write(surface, line.text, { delay: closeup ? portraitSeconds : 0 });
  });
  const overlay = dialogueOverlay(parent, (value, final) => {
    if (!typing) {
      queue.clear();
      frame(floor);
      frames = elapsed = cueFrames = cueSeconds = 0;
    }
    typing = !final;
    hold = final && value ? 4 : 0;
    label = 'Your answer';
    overlay.subtitle('You', value);
    stone.write(floor, value, { interim: !final });
  });

  function advance() {
    if (cueSeconds > 0) slowest = Math.min(slowest, cueFrames / cueSeconds);
    cueFrames = cueSeconds = 0;
    index = (index + 1) % script.length;
    if (!index) {
      if (frames && elapsed >= 4 * script.length - 0.1) {
        report = ` · Full loop ${(frames / elapsed).toFixed(1)} fps (${frames} frames) · Slowest cue ${slowest.toFixed(1)} fps`;
      }
      frames = elapsed = 0;
      slowest = Infinity;
    }
    const { line, bossState, reactions } = script[index];
    if (bossState) boss.react(bossState, reactions);
    age = 0;
    label = [
      `${index + 1}/${script.length}`,
      ...reactions,
      bossState?.eyes,
      bossState && `cracks ${bossState.crackLevel}`,
    ]
      .filter(Boolean)
      .join(' · ');
    queue.play([line]);
  }

  canvas.setAttribute('aria-label', atGate ? 'Gate dialogue' : 'Throne debate');
  safeText(status, '');
  stats.hidden = false;
  let sampleTime = 0;
  let samples = 0;
  renderer.setAnimationLoop((now) => {
    if (flow.gated || document.hidden) {
      last = 0;
      return;
    }
    const seconds = last ? (now - last) / 1000 : 0;
    const dt = Math.min(seconds, 0.1);
    last = now;
    if (!typing && hold <= 0) {
      if (index >= 0) {
        frames++;
        cueFrames++;
        cueSeconds += seconds;
        elapsed += seconds;
      }
      age += dt;
      queue.update(dt);
      if (!queue.busy) advance();
      if (closeup && age >= portraitSeconds) frame(surface);
    } else hold -= dt;
    const shake = boss.update(dt);
    camera.position.copy(pose);
    if (closeup && !reduced.matches) camera.position.x += shake;
    faces.update(dt);
    stone.update(dt);
    view.draw(dt);
    sampleTime += seconds;
    samples++;
    if (sampleTime >= 0.5 || (age === 0 && !typing && hold <= 0)) {
      const fps = sampleTime ? Math.round(samples / sampleTime) : 0;
      safeText(stats, `${label} · ${surface} · ${fps} fps${report} · T to type`);
      samples = sampleTime = 0;
    }
  });
  return view.resize;
}
