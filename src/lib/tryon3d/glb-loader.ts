/* ==========================================================================
   V-FIT – GLB Garment Loader
   Loads real 3D garment GLB files from /public/models/garments/
   These are SMPLX-rigged garments from TechAngelX/softwear – full body
   avatar mesh with clothing. Falls back to procedural GarmentRig if GLB
   is not available for the garment type.
   ========================================================================== */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GarmentKind } from './garment-spec';
import type { ProductCategory } from '@/types';

/**
 * Maps garment kind + category → GLB filename in /public/models/garments/
 * Dataset source:
 *   atldress.glb      → Suit with Corset (Skirt, Bolero, Brassiere, Corset, Shorts)
 *   mondriandress.glb → Medieval Girl Outfit Thick
 *   smartshirttop.glb → Medieval Girl Outfit Thin
 */
const GLB_MAP: Partial<Record<string, string>> = {
  // Tops → medieval thin outfit (layered top)
  'top:overshirt':    'smartshirttop.glb',
  'top:blazer':       'smartshirttop.glb',
  'outerwear:blazer': 'smartshirttop.glb',
  // Dresses → suit with corset (detailed 7-piece outfit)
  'dress:slipDress':  'atldress.glb',
  'dress:wrapDress':  'mondriandress.glb',
  // bottom/* → null (use procedural GarmentRig)
};

export interface GlbLoadResult {
  /**
   * The raw GLTF object. Caller must add gltf.scene to their own scene.
   * Do NOT clone – SkinnedMesh cloning is unreliable. Each call returns
   * the same cached gltf; callers should not share scenes simultaneously.
   */
  gltf: GLTF;
  /** Total model height in world units (Y axis) */
  height: number;
  /** Y coordinate of model's vertical center */
  centerY: number;
}

const loader = new GLTFLoader();
/** Promise cache keyed by URL – raw gltf, NOT pre-processed */
const cache = new Map<string, Promise<GlbLoadResult>>();

function glbFile(kind: GarmentKind, category: ProductCategory): string | null {
  return GLB_MAP[`${category}:${kind}`] ?? null;
}

function loadRaw(url: string): Promise<GlbLoadResult> {
  if (!cache.has(url)) {
    cache.set(
      url,
      new Promise<GlbLoadResult>((resolve, reject) => {
        loader.load(
          url,
          (gltf) => {
            const scene = gltf.scene;

            // Material quality settings
            scene.traverse((obj) => {
              if (obj instanceof THREE.Mesh) {
                obj.castShadow = true;
                obj.receiveShadow = true;
                const mats = Array.isArray(obj.material)
                  ? obj.material
                  : [obj.material];
                mats.forEach((m) => {
                  if (m instanceof THREE.MeshStandardMaterial) {
                    m.envMapIntensity = 0.6;
                    m.needsUpdate = true;
                  }
                });
              }
            });

            // Center X/Z, put feet at Y=0
            const box = new THREE.Box3().setFromObject(scene);
            const size0 = new THREE.Vector3();
            box.getSize(size0);
            const center = new THREE.Vector3();
            box.getCenter(center);

            scene.position.x -= center.x;
            scene.position.z -= center.z;
            scene.position.y -= box.min.y;

            // Normalise scale: target height = 2.0 world units (human scale)
            const targetHeight = 2.0;
            const scale = targetHeight / Math.max(size0.y, 0.001);
            scene.scale.setScalar(scale);

            // Recompute bounding box after scale + repositioning
            const finalBox = new THREE.Box3().setFromObject(scene);
            const finalSize = new THREE.Vector3();
            finalBox.getSize(finalSize);

            resolve({
              gltf,
              height: finalSize.y,
              centerY: finalSize.y / 2,
            });
          },
          undefined,
          reject
        );
      })
    );
  }
  return cache.get(url)!;
}

/**
 * Load a GLB garment for the given kind+category.
 * Returns null if no GLB is mapped → caller should use procedural fallback.
 *
 * Returns the raw cached GlbLoadResult. The caller is responsible for adding
 * gltf.scene to their Three.js scene and removing it on cleanup.
 */
export function loadGarmentGlb(
  kind: GarmentKind,
  category: ProductCategory
): Promise<GlbLoadResult> | null {
  const file = glbFile(kind, category);
  if (!file) return null;
  return loadRaw(`/models/garments/${file}`);
}

/** Apply a hex color to all MeshStandardMaterial instances in a subtree */
export function applyColor(root: THREE.Object3D, hexColor: string): void {
  const col = new THREE.Color(hexColor);
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.color.set(col);
          m.needsUpdate = true;
        }
      });
    }
  });
}
