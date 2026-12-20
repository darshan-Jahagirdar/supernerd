import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

export const tick = 1 / 60;
export const radius = 0.32;
export const halfHeight = 0.9;
const skin = 0.015;

export function required(root: THREE.Object3D, name: string) {
  const node = root.getObjectByName(name);
  if (!node) throw new Error(`Missing world node ${name}`);
  return node;
}

export async function createWorld(root: THREE.Object3D) {
  await RAPIER.init();
  root.updateMatrixWorld(true);
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = tick;
  const triggers = new Map<string, RAPIER.Collider>();
  const doors: Array<(opening: number) => void> = [];
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || !/^(col|trig)_/.test(node.name)) return;
    node.visible = false;
    // P07a volumes are authored boxes. Preserve their local centres and world transforms.
    node.geometry.computeBoundingBox();
    const bounds: THREE.Box3 = node.geometry.boundingBox;
    const centre = node.localToWorld(bounds.getCenter(new THREE.Vector3()));
    const half = bounds
      .getSize(new THREE.Vector3())
      .multiply(node.getWorldScale(new THREE.Vector3()))
      .multiplyScalar(0.5);
    const sensor = node.name.startsWith('trig_');
    const collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(Math.abs(half.x), Math.abs(half.y), Math.abs(half.z))
        .setTranslation(centre.x, centre.y, centre.z)
        .setRotation(node.getWorldQuaternion(new THREE.Quaternion()))
        .setSensor(sensor)
        .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.KINEMATIC_FIXED),
    );
    if (sensor) triggers.set(node.name, collider);
    if (node.name.startsWith('col_door_')) {
      const leaf = required(root, node.name.replace('col_', 'sn_gate_'));
      const start = leaf.position.x;
      const from = node.position.x;
      doors.push((opening) => {
        const offset = Math.sign(centre.x) * (2 * half.x + 0.05) * opening;
        leaf.position.x = start + offset;
        node.position.x = from + offset;
        leaf.updateMatrixWorld(true);
        node.updateMatrixWorld(true);
        collider.setTranslation({ ...centre, x: centre.x + offset });
      });
    }
  });

  const position = required(root, 'anchor_spawn').getWorldPosition(new THREE.Vector3());
  position.y += halfHeight + skin;
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      position.x,
      position.y,
      position.z,
    ),
  );
  const capsule = world.createCollider(
    RAPIER.ColliderDesc.capsule(halfHeight - radius, radius),
    body,
  );
  const controller = world.createCharacterController(skin);
  controller.enableAutostep(0.23, 0.15, false);
  controller.enableSnapToGround(0.25);
  world.step();
  let opening = 0;
  let fallSpeed = 0;
  return {
    position,
    inside(name: string) {
      const trigger = triggers.get(name);
      return !!trigger && world.intersectionPair(capsule, trigger);
    },
    step(velocity: THREE.Vector3, open: boolean) {
      if (open && opening < 1) {
        opening = Math.min(1, opening + tick);
        for (const move of doors) move(opening);
      }
      fallSpeed += world.gravity.y * tick;
      controller.computeColliderMovement(
        capsule,
        {
          x: velocity.x * tick,
          y: fallSpeed * tick,
          z: velocity.z * tick,
        },
        RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      );
      if (controller.computedGrounded()) fallSpeed = 0;
      position.add(controller.computedMovement());
      body.setNextKinematicTranslation(position);
      world.step();
      position.copy(body.translation());
    },
    dispose: () => world.free(),
  };
}
