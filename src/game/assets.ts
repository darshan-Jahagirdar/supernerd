import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Textures ship as WebP (EXT_texture_webp), which GLTFLoader decodes natively.
// No KTX2Loader: its Basis transcoder needs eval, which the CSP forbids (A19 D23).
export function loadAssets(paths: string[]) {
  const urls = paths.map((path) => {
    const url = new URL(path, location.origin);
    if (url.origin !== location.origin || !/\.glb$/i.test(url.pathname))
      throw new Error('Expected local GLB');
    return url;
  });
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((resource) => {
    const resolved = new URL(resource, location.origin);
    if (resolved.origin !== location.origin && resolved.protocol !== 'data:')
      throw new Error('External GLB resource');
    return resolved.href;
  });
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  return Promise.all(urls.map((url) => loader.loadAsync(url.href)));
}
