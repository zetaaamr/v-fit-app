/* ==========================================================================
   V-FIT — Fit a loaded model to a standard frame
   Feet at y = 0, centred on X/Z, scaled to `targetHeight`.

   The offset must be scaled too: the old code subtracted the bounding-box
   centre in the file's own units and *then* scaled the object, so a model
   whose feet sit at y = 952 in the file (CLO exports) ended up ~950 units
   below the camera — loaded, but never on screen.
   ========================================================================== */

import * as THREE from 'three';

/** Returns the fitted height, vertical centre and widest horizontal extent (it turns). */
export function autofitObject(obj: THREE.Object3D, targetHeight: number) {
  obj.position.set(0, 0, 0);
  obj.scale.setScalar(1);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const s = size.y > 0 && Number.isFinite(size.y) ? targetHeight / size.y : 1;
  obj.scale.setScalar(s);
  obj.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  obj.updateMatrixWorld(true);
  const height = size.y * s;
  return { height, centerY: height / 2, width: Math.max(size.x, size.z) * s };
}
