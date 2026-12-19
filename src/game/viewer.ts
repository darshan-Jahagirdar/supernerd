import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { safeText } from '../ui/safeText';

function slider(
  panel: HTMLElement,
  name: string,
  value: number,
  max: number,
  change: (v: number) => void,
) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(Math.min(0, value));
  input.max = String(Math.max(max, value));
  input.step = '0.01';
  input.valueAsNumber = value;
  const caption = document.createElement('span');
  const refresh = () => safeText(caption, `${name} · ${input.valueAsNumber.toFixed(2)}`);
  refresh();
  input.addEventListener('input', () => {
    change(input.valueAsNumber);
    refresh();
  });
  label.append(caption, input);
  panel.append(label);
}

function materialControls(panel: HTMLElement, material: THREE.Material) {
  const name = material.name || 'Material';
  for (const key of ['crackLevel', 'haloIntensity']) {
    const max = key === 'crackLevel' ? 1 : 5;
    const uniform = material instanceof THREE.ShaderMaterial && material.uniforms[key];
    if (uniform && typeof uniform.value === 'number') {
      slider(panel, `${name} / ${key}`, uniform.value, max, (v) => {
        uniform.value = v;
      });
      continue;
    }
    // GLB has no custom shader uniforms. Preview named emissive surfaces or numeric
    // material extras using the standard material's emissive strength.
    if (!(material instanceof THREE.MeshStandardMaterial)) continue;
    const initial = material.userData[key];
    const matches = key === 'crackLevel' ? /crack/i.test(name) : /halo/i.test(name);
    if (!matches && typeof initial !== 'number') continue;
    const value = typeof initial === 'number' ? initial : material.emissiveIntensity;
    const setIntensity = (v: number) => {
      if (material.emissive.getHex() === 0) material.emissive.copy(material.color);
      material.emissiveIntensity = v;
    };
    if (typeof initial === 'number') setIntensity(value);
    slider(panel, `${name} / ${key}`, value, max, setIntensity);
  }
}

function clipControls(panel: HTMLElement, root: THREE.Object3D, clips: THREE.AnimationClip[]) {
  const mixer = new THREE.AnimationMixer(root);
  const buttons: HTMLButtonElement[] = [];
  function play(index: number) {
    mixer.stopAllAction();
    buttons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === index));
    });
    if (index >= 0) mixer.clipAction(clips[index]).reset().play();
  }
  if (clips.length) {
    for (const [index, clip] of clips.entries()) {
      const button = document.createElement('button');
      safeText(button, clip.name || `Clip ${index + 1}`);
      button.onclick = () => play(index);
      buttons.push(button);
      panel.append(button);
    }
    const stop = document.createElement('button');
    safeText(stop, 'Stop');
    stop.onclick = () => play(-1);
    panel.append(stop);
    play(0);
  }
  return mixer;
}

export async function viewAsset(
  path: string,
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
) {
  const url = new URL(path, location.origin);
  if (url.origin !== location.origin || !/\.glb$/i.test(url.pathname))
    throw new Error('Expected local GLB');
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((resource) => {
    const resolved = new URL(resource, url);
    if (resolved.origin !== location.origin && resolved.protocol !== 'data:')
      throw new Error('External GLB resource');
    return resolved.href;
  });
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const { scene: model, animations } = await loader.loadAsync(url.href);
  scene.add(model);
  const key = new THREE.DirectionalLight(0xffffff, 2.5);
  key.position.set(3, 5, 4);
  scene.add(key);

  const bounds = new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere());
  const radius = bounds.radius > 0 ? bounds.radius : 1;
  const halfAngle = Math.atan(
    Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(1, camera.aspect),
  );
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(bounds.center);
  camera.position
    .copy(bounds.center)
    .add(new THREE.Vector3(0, 0, (1.1 * radius) / Math.sin(halfAngle)));
  camera.near = radius / 1000;
  camera.far = radius * 100;
  camera.updateProjectionMatrix();
  controls.maxDistance = radius * 50;
  controls.update();
  renderer.domElement.setAttribute('aria-label', 'GLB preview. Drag to orbit and scroll to zoom.');

  const panel = document.createElement('aside');
  const stats = document.createElement('output');
  const title = document.createElement('h2');
  safeText(title, url.pathname.split('/').pop() || 'Asset');
  panel.append(stats, title);
  const mixer = clipControls(panel, model, animations);
  const materials = new Set<THREE.Material>();
  model.traverse((object) => {
    if (
      !(
        object instanceof THREE.Mesh ||
        object instanceof THREE.Line ||
        object instanceof THREE.Points
      )
    )
      return;
    const weights = object.morphTargetInfluences;
    const names = Object.keys(object.morphTargetDictionary ?? {});
    weights?.forEach((weight, index) => {
      const name =
        names.find((n) => object.morphTargetDictionary?.[n] === index) ?? `Morph ${index + 1}`;
      slider(panel, `${object.name || 'Mesh'} / ${name}`, weight, 1, (v) => {
        weights[index] = v;
      });
    });
    for (const material of [object.material].flat()) materials.add(material);
  });
  for (const material of materials) materialControls(panel, material);
  document.body.append(panel);

  let previous = performance.now();
  let start = previous;
  let frames = 0;
  renderer.setAnimationLoop((now) => {
    mixer.update(Math.max(0, (now - previous) / 1000));
    previous = now;
    renderer.render(scene, camera);
    frames++;
    if (now - start >= 500) {
      const { calls, triangles } = renderer.info.render;
      const fps = Math.round((frames * 1000) / (now - start));
      safeText(stats, `${fps} fps · ${calls} calls · ${triangles} triangles`);
      start = now;
      frames = 0;
    }
  });
}
