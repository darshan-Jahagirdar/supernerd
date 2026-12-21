import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import basisJS from 'three/addons/libs/basis/basis_transcoder.js?url';
import basisWasm from 'three/addons/libs/basis/basis_transcoder.wasm?url';

class TextureLoader extends KTX2Loader {
  override async init() {
    await super.init();
    // The loader creates workers lazily from this URL after init resolves.
    if (import.meta.env.PROD && this.workerSourceURL.startsWith('blob:')) {
      URL.revokeObjectURL(this.workerSourceURL);
      this.workerSourceURL = '/assets/ktx2-worker.js';
    }
  }
}

export function loadAssets(renderer: THREE.WebGLRenderer, paths: string[]) {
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
  const ktx2 = new TextureLoader(manager).setTranscoderPath('basis/').detectSupport(renderer);
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2);
  return Promise.all(urls.map((url) => loader.loadAsync(url.href))).finally(() => ktx2.dispose());
}
