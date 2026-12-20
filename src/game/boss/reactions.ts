import * as THREE from 'three';
import type { BossState } from '../../../shared/api';
import { bindBossMaterials } from '../bossMaterials';
import { required } from '../world';

const lids = { closed: 0, open: 1, wide: 2 };
const { damp, smoothstep } = THREE.MathUtils;

export function bossController(root: THREE.Object3D) {
  bindBossMaterials(root);
  const face = required(root, 'sn_boss_face') as THREE.Mesh;
  const indices = face.morphTargetDictionary;
  const weights = face.morphTargetInfluences;
  if (!indices || !weights) throw new Error('Missing face morphs');
  function uniform(mesh: string, name: string) {
    const node = required(root, mesh) as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    return node.material.uniforms[name];
  }
  const cracks = uniform('sn_boss_cracks', 'crackLevel');
  const halo = uniform('sn_boss_halo', 'haloIntensity');
  const brightness = halo.value;
  let state: BossState = { eyes: 'closed', crackLevel: 0, halo: 1 };
  let eye = 0;
  let time = 0;
  let age = 0;
  let burst = false;
  let smile = 0;
  let squint = false;
  let blink = false;
  let eyeSpeed = 9;

  return {
    react(bossState: BossState, reactions: readonly string[]) {
      state = bossState;
      age = 0;
      burst = reactions.includes('burst');
      eyeSpeed = reactions.includes('eyes') ? 5 : 9;
      smile =
        reactions.includes('gloat') || reactions.includes('smirk')
          ? 1
          : reactions.includes('sheep')
            ? 0.6
            : 0;
      squint = reactions.includes('projecting');
      blink = reactions.includes('sheep');
    },
    // Apply the returned camera offset after the rig sets its pose each frame.
    update(dt: number) {
      time += dt;
      age += dt;
      const accent = smoothstep(age, 0, 0.2) * (1 - smoothstep(age, 1, 1.65));
      const pulse = burst ? 1 - smoothstep(age, 0.04, 0.85) : 0;
      const target = burst && age < 1 ? 2 : lids[state.eyes];
      eye = damp(eye, target, eyeSpeed, dt);
      const aperture = eye * (1 - (squint ? 0.72 * accent : blink && age < 0.3 ? 0.95 : 0));
      weights[indices.open] = 1 - Math.abs(aperture - 1);
      weights[indices.wide] = Math.max(0, aperture - 1);
      weights[indices.smirk] = smile * accent;
      cracks.value = damp(cracks.value, state.crackLevel, 3.5, dt);
      const flicker =
        state.crackLevel === 4 || (burst && age < 1.7)
          ? 1 + 0.44 * Math.sin(time * 31) + 0.35 * Math.sin(time * 53)
          : 1;
      halo.value = (brightness * state.halo + 5 * pulse) * flicker;
      return 0.075 * pulse * Math.sin(age * 74);
    },
  };
}
