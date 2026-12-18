# Vendored libraries

Copied into the project so the games do not load them from the internet while they run.

| Folder | Library | Version | License | Source |
|---|---|---|---|---|
| `three/` | Three.js and add-ons | 0.160.0 | [MIT](three/LICENSE) | [npm package](https://www.npmjs.com/package/three/v/0.160.0) |
| `tasks-vision/` | MediaPipe Tasks Vision | 0.10.14 | [Apache 2.0](tasks-vision/LICENSE) | [npm package](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/0.10.14) |
| `cannon-es/` | cannon-es (3D physics) | 0.20.0 | MIT (`cannon-es/LICENSE`) | https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js |

The import map in `web/index.html` points to Three.js's `build/three.module.min.js` and
`examples/jsm/`. Keep the original add-on paths for `RoomEnvironment`, `RoundedBoxGeometry`,
`GLTFLoader`, `SkeletonUtils` and `BufferGeometryUtils` (imported by `GLTFLoader`).

`web/kit/tracking/pose.js` loads `vision_bundle.mjs` on demand. Keep the entire `wasm/`
folder from the same package, including the SIMD and non-SIMD builds. The package's
`vision_bundle.mjs.map` is named `vision_bundle_mjs.js.map` here to match the bundle's
source map reference. The [pose models](../models/) are separate from the runtime.

Games use cannon-es through `web/kit/physics.js` (shared helpers); used by goal, hungry-truck,
traffic-light and toy-hunt.
