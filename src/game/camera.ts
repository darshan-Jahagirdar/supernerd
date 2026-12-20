import * as THREE from 'three';
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh';

type Shot = (eye: THREE.Vector3, target: THREE.Vector3) => void;

export function cameraRig(camera: THREE.PerspectiveCamera, root: THREE.Object3D) {
  // Double-sided proxies include visible overhangs and the hidden collision volumes.
  // Share transforms with the scene so sliding doors don't leave stale obstructions.
  const surfaces: THREE.Mesh[] = [];
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  function include(object: THREE.Object3D) {
    object.updateWorldMatrix(true, true);
    object.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || node.name.startsWith('trig_')) return;
      node.geometry.boundsTree ??= new MeshBVH(node.geometry, { indirect: true });
      const proxy = new THREE.Mesh(node.geometry, material);
      proxy.matrixWorld = node.matrixWorld;
      proxy.raycast = acceleratedRaycast;
      surfaces.push(proxy);
    });
  }
  include(root);
  const ray = new THREE.Raycaster();
  ray.firstHitOnly = true;
  const hits: THREE.Intersection[] = [];
  const pivot = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const target = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const angles = new THREE.Euler(0, 0, 0, 'YXZ');
  let yaw = 0;
  let pitch = 0.09;
  let debate: THREE.Vector3 | undefined;
  let shot: Shot | undefined;

  return {
    include,
    get yaw() {
      return yaw;
    },
    look(dx: number, dy: number) {
      if (debate || shot) return;
      yaw -= dx * 0.002;
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.002, -0.65, 1.1);
    },
    lock(focus?: THREE.Vector3) {
      debate = focus;
    },
    setShot(sample?: Shot) {
      shot = sample;
    },
    update(player: THREE.Vector3) {
      pivot.copy(player);
      pivot.y += 0.63;
      target.copy(pivot);
      if (shot) {
        shot(eye, target);
      } else if (debate) {
        target.copy(debate);
        eye.copy(pivot).add(offset.set(1.2, 0.45, 2.4));
      } else {
        eye
          .set(0, 0, 3.8)
          .applyEuler(angles.set(-pitch, yaw, 0))
          .add(pivot);
      }
      camera.position.copy(eye);
      camera.lookAt(target);
      direction.subVectors(eye, pivot);
      let distance = direction.length();
      direction.normalize();
      // Sweep the centre and all four near-plane corners along the boom.
      const h = camera.near * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      for (let i = 0; i < 5; i++) {
        const x = i === 0 ? 0 : i & 1 ? 1 : -1;
        const y = i === 0 ? 0 : i & 2 ? 1 : -1;
        offset
          .set(x * h * camera.aspect, y * h, i === 0 ? 0 : -camera.near)
          .applyQuaternion(camera.quaternion)
          .add(pivot);
        ray.set(offset, direction);
        ray.far = distance + 0.08;
        hits.length = 0;
        ray.intersectObjects(surfaces, false, hits);
        if (hits.length) distance = Math.min(distance, Math.max(0, hits[0].distance - 0.08));
      }
      camera.position.copy(pivot).addScaledVector(direction, distance);
      if (debate || shot) camera.lookAt(target);
      return distance;
    },
  };
}
