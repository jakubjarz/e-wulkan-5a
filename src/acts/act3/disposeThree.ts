// src/acts/act3/disposeThree.ts
import * as THREE from 'three';

export function disposeThreeScene(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene
): void {
  renderer.setAnimationLoop(null);

  scene.traverse((obj) => {
    if ('geometry' in obj && obj.geometry instanceof THREE.BufferGeometry) {
      obj.geometry.dispose();
    }
    if ('material' in obj && obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat && typeof mat === 'object') {
          for (const value of Object.values(mat as Record<string, unknown>)) {
            if (value instanceof THREE.Texture) {
              value.dispose();
            }
          }
          if (typeof (mat as THREE.Material).dispose === 'function') {
            (mat as THREE.Material).dispose();
          }
        }
      }
    }
  });

  scene.clear();

  const gl = renderer.getContext();
  const canvas = renderer.domElement;
  renderer.dispose();

  if (gl && !gl.isContextLost()) {
    renderer.forceContextLoss();
  }

  canvas.width = 1;
  canvas.height = 1;
  canvas.width = 0;
  canvas.height = 0;
  canvas.remove();
}
