import * as THREE from 'three';
import { safeText } from '../ui/safeText';
import { loadAssets } from './assets';
import { bindBossMaterials } from './bossMaterials';
import { cameraRig } from './camera';
import type { Flow } from './flow';
import { walkInput } from './input';
import { placeDisplays } from './interaction/displays';
import { localInspect, runInspect } from './interaction/inspect';
import { evidencePanel } from './interaction/panel';
import { renderWorld } from './render';
import { createWorld, required, tick } from './world';

// Local stage replies for the engine walk only. No run, account or judge calls.
function greyboxStages(
  flow: Flow,
  world: Awaited<ReturnType<typeof createWorld>>,
  loadBoss: () => void,
) {
  let gateTicks = 0;
  return () => {
    switch (flow.stage) {
      case 'BRIDGE':
        if (world.inside('trig_gate')) {
          flow.accept({ stage: 'GATE_LAUDA' });
          loadBoss();
        }
        break;
      case 'GATE_LAUDA':
        if (++gateTicks === 30) flow.accept({ stage: 'GATE_TERSA' });
        break;
      case 'GATE_TERSA':
        if (++gateTicks === 60) flow.accept({ stage: 'GATE_CANDELA' });
        break;
      case 'GATE_CANDELA':
        if (world.inside('trig_hall_entry')) flow.accept({ stage: 'HALL' });
        break;
      case 'HALL':
        if (world.inside('trig_throne')) flow.accept({ stage: 'THRONE_INTRO' });
        break;
      case 'THRONE_INTRO':
        flow.accept({ stage: 'DEBATE', q: 1, t: 1 });
        break;
    }
  };
}

export async function walk(canvas: HTMLCanvasElement, flow: Flow, query: URLSearchParams) {
  const status = document.querySelector<HTMLElement>('#status');
  const panel = document.querySelector<HTMLElement>('#walk');
  const play = document.querySelector<HTMLButtonElement>('#play');
  const quality = document.querySelector<HTMLButtonElement>('#quality');
  const stats = document.querySelector<HTMLElement>('#stats');
  const parent = canvas.closest('main');
  if (!status || !panel || !play || !quality || !stats || !parent)
    throw new Error('Missing walk controls');
  const renderer = new THREE.WebGLRenderer({ canvas });
  const [{ scene: root }] = await loadAssets(renderer, ['/assets/world/greybox.glb']);
  const world = await createWorld(root);
  const high = query.get('quality') !== 'low';
  const view = renderWorld(renderer, root, high);
  const nearest = placeDisplays(root);
  const runId = query.get('runId');
  const mode = query.get('mode');
  const evidence = evidencePanel(
    parent,
    runId ? runInspect(runId) : localInspect(mode === 'normal' || mode === 'hard' ? mode : 'easy'),
  );
  const rig = cameraRig(view.camera, root);
  const mount = required(root, 'anchor_boss');
  const focus = mount.getWorldPosition(new THREE.Vector3());
  focus.y += 2.5;
  const advance = greyboxStages(flow, world, () => {
    loadAssets(renderer, ['/assets/boss/placeholder.glb'])
      .then(([boss]) => {
        bindBossMaterials(boss.scene);
        mount.add(boss.scene);
        rig.include(boss.scene);
      })
      .catch(() => safeText(status, 'The throne statue could not load.'));
  });

  const measure = import.meta.env.DEV && query.has('stats');
  let benchmark = measure && query.has('benchmark');
  let paused = true;
  const input = walkInput(
    canvas,
    (dx, dy) => {
      if (!evidence.open) rig.look(dx, dy);
    },
    (value, failed) => {
      if (benchmark) return;
      safeText(status, failed ? 'Focus this tab and allow pointer lock to walk.' : '');
      paused = value;
      panel.hidden = !paused;
      if (!paused && flow.stage === 'TITLE') {
        flow.accept({ stage: 'BRIDGE' });
        safeText(play, 'Resume walk');
      }
    },
    (action) => {
      if (action === 'inspect' || action === 'take' || typeof action === 'number') {
        if (!paused && flow.stage === 'HALL') void evidence.press(action);
      } else if (!evidence.open) {
        safeText(status, action === 'talk-end' ? '' : `Input · ${action}`);
      }
    },
  );
  play.onclick = input.start;
  if (!benchmark) canvas.onclick = input.start;
  safeText(quality, high ? 'Quality · High' : 'Quality · Low');
  quality.onclick = () => safeText(quality, view.toggle() ? 'Quality · High' : 'Quality · Low');
  canvas.setAttribute('aria-label', 'Walk the bridge to the throne hall');
  safeText(status, '');
  panel.hidden = benchmark;
  stats.hidden = !measure;
  const previous = world.position.clone();
  let last = 0;
  let accumulator = 0;
  let start = 0;
  let frames = 0;
  let sample = 0;
  let total = 0;
  let result = '';
  let warmup = 0;
  renderer.setAnimationLoop((now) => {
    if (flow.gated || document.hidden) {
      if (!paused) input.clear();
      last = 0;
      return;
    }
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    warmup += dt;
    if (benchmark && !start && warmup >= 1) {
      start = now;
      flow.accept({ stage: 'BRIDGE' });
      paused = false;
    }
    if (!paused && !evidence.open) {
      accumulator += dt;
      while (accumulator >= tick && flow.stage !== 'DEBATE') {
        const open =
          flow.stage === 'GATE_CANDELA' || flow.stage === 'HALL' || flow.stage === 'THRONE_INTRO';
        previous.copy(world.position);
        world.step(input.velocity(rig.yaw, benchmark), open);
        advance();
        accumulator -= tick;
      }
      if (flow.stage === 'DEBATE') {
        rig.lock(focus);
        previous.copy(world.position);
        accumulator = 0;
        if (benchmark) {
          result = ` · Walk ${((total * 1000) / (now - start)).toFixed(1)} fps (${total} frames)`;
          benchmark = false;
        }
      }
    }
    const searching = !paused && !benchmark && flow.stage === 'HALL';
    evidence.update(searching, searching ? nearest(world.position) : undefined, dt);
    view.avatar.position.lerpVectors(previous, world.position, accumulator / tick);
    view.avatar.visible = rig.update(view.avatar.position) > 0.7;
    view.draw(dt);
    if (measure) {
      if (benchmark && start) total++;
      if (!sample) sample = now;
      else frames++;
      if (now - sample >= 1000) {
        const { calls, triangles } = renderer.info.render;
        const fps = Math.round((frames * 1000) / (now - sample));
        safeText(
          stats,
          `${flow.stage} · ${fps} fps · ${calls} calls · ${triangles} tris · ${canvas.width}×${canvas.height}${result}`,
        );
        frames = 0;
        sample = now;
      }
    }
  });
  return () => {
    if (flow.gated) input.clear();
    else view.resize();
  };
}
