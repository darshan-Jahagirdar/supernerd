import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import basisJS from 'three/addons/libs/basis/basis_transcoder.js?url';
import basisWasm from 'three/addons/libs/basis/basis_transcoder.wasm?url';
import { safeText } from '../ui/safeText';
import { bindBossMaterials } from './bossMaterials';
import { viewerWalk } from './viewerWalk';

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
    const uniform = material instanceof THREE.ShaderMaterial && material.uniforms[key];
    const max = key === 'crackLevel' ? (uniform ? 4 : 1) : 5;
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
  path: string | string[],
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  quality: 'High' | 'Low' = 'High',
) {
  const paths = Array.isArray(path) ? path : [path];
  const urls = paths.map((path) => {
    const url = new URL(path, location.origin);
    if (url.origin !== location.origin || !/\.glb$/i.test(url.pathname))
      throw new Error('Expected local GLB');
    return url;
  });
  // Vite can prebundle KTX2Loader away from its sibling Basis files.
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((resource) => {
    if (resource === 'basis/basis_transcoder.js') return basisJS;
    if (resource === 'basis/basis_transcoder.wasm') return basisWasm;
    const resolved = new URL(resource, location.origin);
    if (resolved.origin !== location.origin && resolved.protocol !== 'data:')
      throw new Error('External GLB resource');
    return resolved.href;
  });
  const ktx2 = new KTX2Loader(manager).setTranscoderPath('basis/').detectSupport(renderer);
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2);
  const assets = await Promise.all(urls.map((url) => loader.loadAsync(url.href))).finally(() =>
    ktx2.dispose(),
  );
  const model = new THREE.Group();
  const world = assets.find(({ scene }) => scene.getObjectByName('anchor_spawn'))?.scene;
  const mount = world?.getObjectByName('anchor_boss');
  const walk =
    world &&
    mount &&
    assets.every(({ scene }) => scene === world || scene.getObjectByName('sn_boss_body'));
  let offset = 0;
  for (const asset of assets) {
    bindBossMaterials(asset.scene);
    if (walk && asset.scene !== world) {
      mount.add(asset.scene);
      continue;
    }
    // Repeated viewer parameters create a comparison at equal display heights.
    // Keep the authored root, scale, animation targets and anchors intact.
    const slot = new THREE.Group();
    slot.add(asset.scene);
    if (!walk && assets.length > 1) {
      const box = new THREE.Box3().setFromObject(slot);
      const size = box.getSize(new THREE.Vector3());
      const height = size.y || size.x || 1;
      const width = size.x / height;
      slot.scale.setScalar(1 / height);
      slot.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-1 / height);
      slot.position.x += offset + width / 2;
      offset += width + 0.18;
    }
    model.add(slot);
  }
  scene.add(model);
  const key = new THREE.DirectionalLight(0xffffff, 2.5);
  key.position.set(3, 5, 4);
  scene.add(key);

  const box = new THREE.Box3().setFromObject(model);
  const bounds = box.getBoundingSphere(new THREE.Sphere());
  const radius = bounds.radius > 0 ? bounds.radius : 1;
  const halfAngle = Math.atan(
    Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(1, camera.aspect),
  );
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(bounds.center);
  const halfSize = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const distance =
    assets.length === 1
      ? (1.1 * radius) / Math.sin(halfAngle)
      : halfSize.z +
        (1.15 * Math.max(halfSize.y, halfSize.x / camera.aspect)) /
          Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.copy(bounds.center).add(new THREE.Vector3(0, 0, distance));
  camera.near = radius / 1000;
  camera.far = radius * 100;
  camera.updateProjectionMatrix();
  controls.maxDistance = radius * 50;
  controls.update();
  renderer.domElement.setAttribute('aria-label', 'GLB preview. Drag to orbit and scroll to zoom.');

  const panel = document.createElement('aside');
  if (!walk && assets.length > 1) panel.className = 'comparison';
  const stats = document.createElement('output');
  const title = document.createElement('h2');
  safeText(title, urls.map((url) => url.pathname.split('/').pop()).join(' · ') || 'Asset');
  panel.append(stats, title);
  let updateWalk: ((dt: number) => void) | undefined;
  if (walk) {
    controls.dispose();
    scene.background = new THREE.Color(0x738499);
    scene.fog = new THREE.Fog(0x738499, 22, 68);
    updateWalk = viewerWalk(world, camera, renderer.domElement, panel);
  }
  const mixers = assets.map((asset) => clipControls(panel, asset.scene, asset.animations));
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
    const lids = object.name === 'sn_boss_face' && object.morphTargetDictionary;
    if (weights && lids) {
      slider(panel, 'Eyelids · closed → open → wide', 0, 2, (v) => {
        weights[lids.open] = 1 - Math.abs(v - 1);
        weights[lids.wide] = Math.max(0, v - 1);
      });
    }
    weights?.forEach((weight, index) => {
      if (lids && (index === lids.open || index === lids.wide)) return;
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
    const dt = Math.max(0, (now - previous) / 1000);
    updateWalk?.(dt);
    for (const mixer of mixers) mixer.update(dt);
    previous = now;
    renderer.render(scene, camera);
    frames++;
    if (now - start >= 500) {
      const { calls, triangles } = renderer.info.render;
      const fps = Math.round((frames * 1000) / (now - start));
      safeText(
        stats,
        `${quality} · ${fps} fps · ${calls} ${calls === 1 ? 'call' : 'calls'} · ${triangles} triangles`,
      );
      start = now;
      frames = 0;
    }
  });
}
