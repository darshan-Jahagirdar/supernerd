declare module 'troika-three-text' {
  import type { InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';

  export function configureTextBuilder(options: { useWorker: boolean }): void;
  export class Text extends Mesh<InstancedBufferGeometry, ShaderMaterial> {
    text: string;
    font: string;
    fontSize: number;
    anchorX: string;
    anchorY: string;
    textAlign: string;
    maxWidth: number;
    overflowWrap: string;
    lineHeight: number;
    fillOpacity: number;
    textRenderInfo: { blockBounds: number[] } | null;
    sync(callback: (error?: Error) => void): void;
    dispose(): void;
  }
}
