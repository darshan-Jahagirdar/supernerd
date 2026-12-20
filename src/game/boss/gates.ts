import * as THREE from 'three';
import { gates } from '../../../shared/content-schema';
import { required } from '../world';

// P07a has a single fixed masonry mesh per face. Animate light at the
// sculpted eyes and mouth relative to the face mount, leaving the stone fixed.
export function gateController(root: THREE.Object3D) {
  const faces = gates.map((gate) => {
    const anchor = required(root, `anchor_face_${gate}`);
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.7, 1.35, 0.26),
    });
    const eyes = new THREE.Group();
    const shape = new THREE.SphereGeometry(1, 16, 10);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(shape, material);
      eye.position.x = side * 0.74;
      eye.scale.set(0.34, 0.09, 0.09);
      eyes.add(eye);
    }
    eyes.position.set(0, 2.98, 1.54);
    const mouth = new THREE.Mesh(shape, material);
    mouth.position.set(0, 1.48, 1.48);
    mouth.scale.set(0.65, 0.03, 0.04);
    anchor.add(eyes, mouth);
    return { gate, eyes, mouth, amount: 0 };
  });
  let speaker = '';
  let age = 0;
  let reactions: readonly string[] = [];
  return {
    speak(next: string, events: readonly string[] = []) {
      reactions = events;
      speaker = next;
      age = 0;
    },
    update(dt: number) {
      age += dt;
      const accent = 1 - THREE.MathUtils.smoothstep(age, 1, 2);
      const blink = reactions.includes('sheep') && age > 0.4 && age < 0.65;
      const widen = reactions.includes('eyes') || reactions.includes('burst');
      const opening = reactions.includes('projecting') ? -0.7 : widen ? 0.7 : 0;
      const smile = reactions.includes('smirk') || reactions.includes('gloat');
      const shout = reactions.includes('burst') && age < 0.7;
      for (const face of faces) {
        const active = speaker === face.gate;
        face.amount = THREE.MathUtils.damp(face.amount, active ? 1 : 0, 11, dt);
        const { eyes, mouth, amount } = face;
        eyes.visible = mouth.visible = amount > 0.01;
        eyes.scale.y = amount * (blink ? 0.05 : 1 + opening * accent);
        mouth.rotation.z = smile ? 0.1 * accent : 0;
        mouth.scale.x = reactions.includes('gloat') ? 0.65 + 0.1 * accent : 0.65;
        mouth.scale.y =
          amount * (shout ? 0.105 : 0.04 + 0.025 * Math.sin(age * 18) + 0.012 * Math.sin(age * 27));
      }
    },
  };
}
