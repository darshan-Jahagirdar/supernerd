import * as THREE from 'three';
import { safeText } from '../ui/safeText';
import { desktopRequired, Flow } from './flow';

function preview(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  camera.position.set(0, 0.65, 6.5);
  camera.lookAt(0, 0, 0);
  scene.fog = new THREE.FogExp2(0x111d35, 0.055);
  const brass = new THREE.MeshStandardMaterial({
    color: 0xffc36e,
    metalness: 0.55,
    roughness: 0.3,
  });
  const slate = new THREE.MeshStandardMaterial({ color: 0x243552, flatShading: true });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffd693 });
  const key = new THREE.DirectionalLight(0xffe2b2, 3.5);
  key.position.set(4, 6, 2);
  const rim = new THREE.DirectionalLight(0x70adff, 4);
  rim.position.set(-3, 2, -3);
  scene.add(key, rim);

  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.77),
    new THREE.MeshStandardMaterial({ color: 0xff982d, emissive: 0x6b2809, flatShading: true }),
  );
  crystal.scale.y = 1.45;
  crystal.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(crystal.geometry),
      new THREE.LineBasicMaterial({ color: 0xffde9b }),
    ),
  );
  scene.add(crystal);

  const orbits = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const radius = 1.35 + i * 0.17;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, i === 1 ? 0.023 : 0.012, 8, 128),
      brass,
    );
    ring.rotation.set([0, 1.2, -0.6][i], [0, 0, 1.25][i], 0.45 * i);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.055), glow);
    bead.position.x = radius;
    ring.add(bead);
    orbits.add(ring);
  }
  scene.add(orbits);
  for (let i = 0; i < 4; i++) {
    const r = 0.95 + i * 0.48;
    const step = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.17, 32), slate);
    step.position.y = -1.89 - i * 0.17;
    const edge = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 64), brass);
    edge.rotation.x = Math.PI / 2;
    edge.position.y = 0.08;
    step.add(edge);
    scene.add(step);
  }
  const stars = new THREE.BufferGeometry();
  stars.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      Array.from({ length: 1800 }, () => (Math.random() - 0.5) * 24),
      3,
    ),
  );
  const dust = new THREE.Points(stars, new THREE.PointsMaterial({ color: 0xffdb99, size: 0.026 }));
  dust.position.z = -9;
  scene.add(dust);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  return (seconds: number) => {
    const t = reduced.matches ? 0 : seconds;
    crystal.rotation.y = 0.4 + t * 0.35;
    crystal.position.y = Math.sin(t * 1.3) * 0.08;
    orbits.rotation.z = t * 0.1;
    dust.rotation.y = t * 0.012;
  };
}

async function start(canvas: HTMLCanvasElement, status: Element) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080e1b);
  scene.add(new THREE.HemisphereLight(0xfff4df, 0x8ba5cf, 1.4));
  const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 100);
  const query = import.meta.env.DEV ? new URLSearchParams(location.search) : null;
  const paths = query?.getAll('viewer') ?? [];
  const quality = query?.get('quality') === 'low' ? 'Low' : 'High';
  const pixelRatioCap = quality === 'High' ? 1.5 : 1;
  function resize() {
    if (!canvas.clientHeight) return;
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    if (!paths.length && canvas.clientWidth >= 900) {
      const { clientWidth: w, clientHeight: h } = canvas;
      camera.setViewOffset(w, h, -w * 0.19, 0, w, h);
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, pixelRatioCap));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  }
  resize();
  window.addEventListener('resize', resize);

  if (import.meta.env.DEV && paths.length) {
    const { viewAsset } = await import('./viewer');
    await viewAsset(paths, renderer, scene, camera, quality);
  } else {
    const update = preview(scene, camera);
    renderer.setAnimationLoop((time) => {
      update(time / 1000);
      renderer.render(scene, camera);
    });
  }
  safeText(status, '');
}

const canvas = document.querySelector('canvas');
const status = document.querySelector('#status');
const desktop = document.querySelector<HTMLElement>('#desktop');
const header = document.querySelector('header');
const main = document.querySelector('main');
if (canvas && status && desktop && header && main) {
  const query = import.meta.env.DEV ? new URLSearchParams(location.search) : null;
  if (import.meta.env.DEV && query?.has('code') && sessionStorage.getItem('throne-login')) {
    sessionStorage.removeItem('throne-login');
    query.set('start', 'throne');
  }
  const viewer = query?.has('viewer');
  const flow = new Flow();
  const pointer = matchMedia('(pointer: fine)');
  let changed: (() => void) | undefined;

  const gate = () => {
    flow.gated = !viewer && desktopRequired(window.innerWidth, pointer.matches);
    desktop.hidden = !flow.gated;
    header.hidden = flow.gated;
    main.hidden = flow.gated;
    changed?.();
    if (flow.stage !== 'BOOT') return;
    flow.boot(false);
    if (import.meta.env.DEV && query?.get('start') === 'throne') {
      void import('./throne')
        .then(({ throne }) => throne(canvas, flow, query))
        .then((resize) => {
          changed = resize;
          resize();
        })
        .catch(() => safeText(status, 'Unable to load the throne. Check WebGL and the local server.'));
      return;
    }
    const mode = query?.get('mock');
    if (import.meta.env.DEV && query && !viewer && (mode === 'debate' || mode === 'gate')) {
      void import('./dialogue/mock')
        .then(({ mock }) => mock(canvas, flow, query))
        .then((resize) => {
          changed = resize;
          resize();
        })
        .catch(() => safeText(status, 'Unable to start the dialogue mock.'));
      return;
    }
    if (import.meta.env.DEV && query?.has('walk') && !viewer) {
      void import('./walk')
        .then(({ walk }) => walk(canvas, flow, query))
        .then((resize) => {
          changed = resize;
          resize();
        })
        .catch((error) => {
          console.error(error);
          safeText(status, 'Unable to start the greybox walk.');
        });
      return;
    }
    if (!viewer) {
      void import('../ui/account')
        .then(({ mountAccount }) => mountAccount())
        .catch(() => {
          safeText(status, 'Sign-in is unavailable. Please reload the page.');
        });
    }
    start(canvas, status).catch(() => {
      safeText(status, 'Unable to load the scene. Check WebGL 2 and the local GLB path.');
    });
  };
  pointer.addEventListener('change', gate);
  window.addEventListener('resize', gate);
  gate();
}
