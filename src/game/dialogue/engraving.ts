import font from '@fontsource/source-serif-4/files/source-serif-4-latin-600-normal.woff?url';
import * as THREE from 'three';
import { configureTextBuilder, Text } from 'troika-three-text';
import type { Line } from '../../../shared/api';
import { safeText } from '../../ui/safeText';

// The site CSP disallows blob workers. Typeset only on changes, never per frame.
configureTextBuilder({ useWorker: false });
const prefix = 'anchor_engrave_';
const limit = 2;

export function surfaceFor(line: Line) {
  return (
    line.surface?.replace(/^anchor_engrave_/, '') ??
    (line.speaker === 'boss' ? 'throne' : line.speaker)
  );
}

// Keep the resolver local to the bundled Latin subset. Subtitles retain the original.
export function inscription(value: string) {
  const text = value
    .trim()
    .replace(/\s+/gu, ' ')
    .replace(/[^ -~À-ÿ‘’“”–—…]/gu, '?');
  return text.length > 120 ? `${text.slice(0, 119)}…` : text;
}

function carving() {
  const mesh = new Text();
  const material = new THREE.ShaderMaterial({
    depthWrite: false,
    uniforms: { front: { value: 0 } },
    vertexShader: `
      varying float glyph;
      void main() {
        glyph = float(gl_InstanceID);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    // Troika supplies the signed distance and applies the glyph alpha afterwards.
    fragmentShader: `
      uniform float front;
      varying float glyph;
      void main() {
        float cut = front - glyph - vTroikaGlyphUV.x;
        if (cut < 0.) discard;
        float rim = smoothstep(-0.022, 0., troikaGetFragDistValue() / vTroikaGlyphDimensions.y);
        vec3 gold = mix(vec3(0.32, 0.105, 0.012), vec3(2.6, 1.45, 0.33), rim);
        gl_FragColor = vec4(gold + vec3(3., 1.6, 0.4) * exp(-1.8 * cut), 1.);
        #include <colorspace_fragment>
      }`,
  });
  mesh.material = material;
  mesh.font = font;
  mesh.anchorX = 'center';
  mesh.anchorY = 'middle';
  mesh.textAlign = 'center';
  mesh.overflowWrap = 'break-word';
  mesh.lineHeight = 1.12;
  mesh.visible = false;
  return { mesh, material };
}

export function engravings(root: THREE.Object3D) {
  const anchors = new Map<string, THREE.Object3D>();
  root.traverse((node) => {
    if (node.name.startsWith(prefix)) anchors.set(node.name.slice(prefix.length), node);
  });
  // Reuse the meshes and materials, including across interim transcript revisions.
  const slots = Array.from({ length: limit }, () => ({
    ...carving(),
    surface: '',
    age: 0,
    revision: 0,
    interim: false,
    delay: 0,
    ready: false,
  }));

  function write(surface: string, value: string, { interim = false, delay = 0 } = {}) {
    const anchor = anchors.get(surface);
    if (!anchor) return;
    const slot = slots.find((s) => s.surface === surface) ?? slots[0];
    slots.splice(slots.indexOf(slot), 1);
    slots.push(slot);
    const { mesh } = slot;
    const text = inscription(value);
    slot.interim = interim;
    slot.delay = delay;
    slot.age = 0;
    slot.surface = surface;
    if (mesh.parent !== anchor) anchor.add(mesh);
    const { width, height } = anchor.userData;
    // An unchanged Troika layout never calls sync back. Reuse the current
    // result (or its in-flight request) even when the speaker changes.
    if (mesh.text === text && mesh.maxWidth === width * 0.96 && mesh.fontSize === height * 0.37) {
      mesh.visible = slot.ready;
      return;
    }
    const revision = ++slot.revision;
    slot.ready = mesh.visible = false;
    safeText(mesh, text);
    if (!text) return;
    mesh.fontSize = height * 0.37;
    mesh.maxWidth = width * 0.96;
    const ready = (error?: Error) => {
      if (error || revision !== slot.revision || !mesh.textRenderInfo) return;
      const [left, bottom, right, top] = mesh.textRenderInfo.blockBounds;
      mesh.scale.setScalar(Math.min(1, width / (right - left), height / (top - bottom)));
      slot.ready = mesh.visible = true;
    };
    mesh.sync(ready);
  }

  return {
    anchors,
    write,
    update(dt: number) {
      for (const slot of slots) {
        const { mesh, interim } = slot;
        if (!mesh.visible) continue;
        slot.age += dt;
        const progress = interim ? 1 : THREE.MathUtils.clamp((slot.age - slot.delay) / 1.25, 0, 1);
        mesh.material.uniforms.front.value = progress * (mesh.geometry.instanceCount + 4);
        mesh.fillOpacity = interim ? 1 : THREE.MathUtils.clamp((4 - slot.age) / 0.7, 0, 1);
        mesh.visible = mesh.fillOpacity > 0;
      }
    },
    dispose() {
      for (const slot of slots) {
        slot.revision++;
        slot.mesh.removeFromParent();
        slot.material.dispose();
        slot.mesh.dispose();
      }
    },
  };
}
