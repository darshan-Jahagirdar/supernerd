import * as THREE from 'three';

// glTF carries the initial values as extras. Bind real uniforms on load.
// Red increases from the root of a crack to its finest branches.
export function bindBossMaterials(root: THREE.Object3D) {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const source = node.material;
    if (!(source instanceof THREE.MeshStandardMaterial)) return;
    const { crackLevel, haloIntensity } = source.userData;
    const cracks = node.name === 'sn_boss_cracks' && typeof crackLevel === 'number';
    const halo = node.name === 'sn_boss_halo' && typeof haloIntensity === 'number';
    if (!cracks && !halo) return;

    node.material = new THREE.ShaderMaterial({
      name: source.name,
      uniforms: cracks
        ? { crackLevel: { value: crackLevel } }
        : { haloIntensity: { value: haloIntensity }, tint: { value: source.emissive } },
      vertexColors: cracks,
      defines: cracks ? { CRACK_MASK: 1 } : {},
      vertexShader: `
        varying float threshold;
        void main() {
          #ifdef CRACK_MASK
            threshold = color.r * 4.0;
          #else
            threshold = 0.0;
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }
      `,
      fragmentShader: `
        varying float threshold;
        uniform float crackLevel;
        uniform float haloIntensity;
        uniform vec3 tint;
        void main() {
          #ifdef CRACK_MASK
            if (crackLevel <= threshold) discard;
            gl_FragColor = vec4(2.0, 0.27 + 0.09 * crackLevel, 0.035, 1.);
          #else
            if (haloIntensity <= 0.0) discard;
            gl_FragColor = vec4(tint * haloIntensity, 1.);
          #endif
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  });
}
