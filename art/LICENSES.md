# Art provenance and tools

## P06

All three meshes and PBR maps were built locally. No stock meshes, downloaded textures or external image uploads. The shared concept files stay in [ref/](ref/).

| Asset | Source and treatment |
| --- | --- |
| Candela | Right-hand face in [the gate](ref/concept_01_gate.webp). Local landmark reconstruction, new surface topology, carved lids, gilt filigree and branching emissive fissure. |
| Arch | Pointed doorway, clustered piers and tracery from the same concept. Procedural trim sheet and a Cycles diffuse bake on UV2. |
| Shield | [Hall display](ref/concept_02_hall.webp). Original mesh and weathering based on Captain America's shield. The Marvel design remains third-party IP. No separate Marvel licence was obtained in P06. |

### Image-to-3D choice

[MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) ran locally with the [float16 v1 task](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task). No account, credit limit, per-export fee or hosted free tier. MediaPipe code is [Apache-2.0](https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE). The documentation does not assign a separate licence to landmark coordinates or the artist-built mesh. No model weights, canonical mesh or library code are included. Rights in the input art still matter.

The centre and right faces returned 478 landmarks each. The left profile failed detection at the tested crop. For Candela, 468 non-iris points were pose-corrected and fitted with a smooth symmetric depth surface. Blender supplied the relief, eyelids, lips, jewellery and backing. This approach suits a frontal sculpture. It cannot infer a reliable back or a complete seated figure. [TripoSR](https://github.com/VAST-AI-Research/TripoSR) is a local MIT-licensed alternative for general objects with a documented default memory requirement of about 6 GB VRAM. It was not benchmarked here.

### Re-export

Open a packed source through Blender MCP and export a raw GLB with +Y up, tangents, extras and both UV sets where present. Keep Blender compression off. Use [gltfpack 1.3](https://github.com/zeux/meshoptimizer/releases/tag/v1.3) on PATH. From the repo root run the appropriate command.

```sh
node art/pack.mjs /tmp/candela.glb public/assets/gate/candela.glb
node art/pack.mjs /tmp/arch.glb public/assets/gate/arch.glb
node art/pack.mjs /tmp/shield.glb public/assets/hall/shield.glb
```

The packer preserves named nodes and extras, checks the KTX2 formats and mipmaps, and applies the tested simplification only to Candela. The dev viewer loads [Basis Universal](https://github.com/BinomialLLC/basis_universal/blob/master/LICENSE) (Apache-2.0) from the pinned Three.js dependency. No CDN is needed.
