import {
  BlendFunction,
  BloomEffect,
  Effect,
  EffectAttribute,
  EffectComposer,
  EffectPass,
  RenderPass,
} from 'postprocessing';
import * as THREE from 'three';
import { halfHeight, radius } from './world';

// Reconstruct world height from the composer's scene depth. Combine with bloom
// in one EffectPass so the mist doesn't require a second full-resolution draw.
function heightFog(camera: THREE.PerspectiveCamera) {
  return new Effect(
    'HeightFog',
    `
    uniform mat4 inverseProjection;
    uniform mat4 viewToWorld;
    void mainImage(const in vec4 color, const in vec2 uv, const in float depth, out vec4 result) {
      vec4 view = inverseProjection * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
      vec3 point = view.xyz / view.w;
      float height = (viewToWorld * vec4(point, 1.0)).y;
      float mist = exp(-0.19 * max(height, 0.0)) * (1.0 - exp(-0.014 * length(point)));
      result = vec4(mix(color.rgb, vec3(0.18, 0.255, 0.37), mist * 0.65), color.a);
    }`,
    {
      attributes: EffectAttribute.DEPTH,
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([
        ['inverseProjection', new THREE.Uniform(camera.projectionMatrixInverse)],
        ['viewToWorld', new THREE.Uniform(camera.matrixWorld)],
      ]),
    },
  );
}

export function renderWorld(renderer: THREE.WebGLRenderer, root: THREE.Object3D, high: boolean) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 1, 0.03, 120);
  scene.background = new THREE.Color(0x526581);
  // The greybox has no baked lightmaps.
  const sun = new THREE.DirectionalLight(0xffe4bf, 2.25);
  sun.position.set(-6, 10, 5);
  scene.add(root, sun, new THREE.HemisphereLight(0xe9f3ff, 0x92839a, 1.7));
  const avatar = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius, 2 * (halfHeight - radius), 8, 16),
    new THREE.MeshStandardMaterial({ color: 0xd39644, roughness: 0.48 }),
  );
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 24),
    new THREE.MeshBasicMaterial({
      color: 0x10131b,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -halfHeight;
  avatar.add(shadow);
  scene.add(avatar);

  renderer.info.autoReset = false;
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new BloomEffect({
    intensity: 0.35,
    luminanceThreshold: 0.88,
    mipmapBlur: true,
    levels: high ? 4 : 2,
  });
  composer.addPass(new EffectPass(camera, bloom, heightFog(camera)));
  function resize() {
    const { clientWidth: width, clientHeight: height } = renderer.domElement;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, high ? 1.5 : 1));
    composer.setSize(width, height, false);
  }
  resize();

  return {
    camera,
    avatar,
    resize,
    toggle() {
      high = !high;
      bloom.mipmapBlurPass.levels = high ? 4 : 2;
      resize();
      return high;
    },
    draw(dt: number) {
      renderer.info.reset();
      composer.render(dt);
    },
  };
}
