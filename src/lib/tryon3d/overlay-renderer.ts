/* ==========================================================================
   V-FIT — Webcam overlay renderer (v2)
   
   Mendukung DUA mode:
   1. GarmentRig (procedural) — deformable, mengikuti joint tubuh
   2. Static OBJ/GLB model — model asli dari dataset, diposisikan
      mengikuti torso (posisi, skala, yaw) tapi tanpa deformasi joint
   
   Renderer menggunakan OrthographicCamera dengan unit = pixel video,
   sehingga RigPose dari PoseSolver langsung terpakai.
   ========================================================================== */

import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GarmentRig, RigPose } from './garment-rig';
import { QUALITY_PRESETS } from './cloth-sim';
import { autofitObject } from './autofit';
import { countOverlay } from './overlay-count';

/* ── Static model helpers ─────────────────────────────────────────────── */

/** Auto-center dan normalkan model ke tinggi standar. */
function normalizeModel(obj: THREE.Object3D): { height: number; centerY: number } {
  // Normalkan ke dimensi terbesar 1.0 (1 unit = 1 "torso height"), kaki di Y=0
  const size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  return autofitObject(obj, size.y / maxDim);
}

/** Ganti material wireframe 3ds Max dengan fabric material. */
function fixMaterials(obj: THREE.Object3D, hex: string) {
  const fabric = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness: 0.72,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  obj.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    const fixed = mats.map((m) => {
      if (!m) return fabric;
      // 3ds Max wireframe materials
      if (m.name && m.name.startsWith('wire_')) return fabric.clone();
      // Pitch black
      const s = m as THREE.MeshStandardMaterial;
      if (s.color && s.color.r < 0.03 && s.color.g < 0.03 && s.color.b < 0.03) {
        return fabric.clone();
      }
      s.roughness = 0.72;
      s.metalness = 0.0;
      s.needsUpdate = true;
      return s;
    });
    child.material = Array.isArray(child.material) ? fixed : fixed[0];
  });
}

/** Recolor semua mesh ke warna baru. */
function recolorModel(obj: THREE.Object3D, hex: string) {
  const c = new THREE.Color(hex);
  obj.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    mats.forEach((m) => {
      if (m instanceof THREE.MeshStandardMaterial) {
        m.color.set(c);
        m.needsUpdate = true;
      }
    });
  });
}

/* ── Loader ────────────────────────────────────────────────────────── */

export interface DatasetModelRef {
  path: string;
  mtlPath?: string;
  format: 'obj' | 'glb' | 'fbx';
  /** Jika true, pertahankan material asli dari file (jangan ganti wireframe). */
  keepOriginalMaterials?: boolean;
}

function loadStaticModel(
  ref: DatasetModelRef,
  color: string,
  onLoad: (obj: THREE.Object3D) => void,
  onError?: (err: unknown) => void
) {
  if (ref.format === 'obj') {
    const objLoader = new OBJLoader();
    const doLoad = () => {
      objLoader.load(
        ref.path,
        (obj) => {
          if (!ref.keepOriginalMaterials) {
            fixMaterials(obj, color);
          }
          obj.traverse((child) => {
            if (!(child instanceof THREE.Mesh)) return;
            const materials = Array.isArray(child.material)
              ? child.material
              : [child.material];
            materials.forEach((material) => {
              material.side = THREE.DoubleSide;
              material.needsUpdate = true;
            });
          });
          normalizeModel(obj);
          onLoad(obj);
        },
        undefined,
        onError
      );
    };
    if (ref.mtlPath) {
      const mtlLoader = new MTLLoader();
      // Set resource path to the same folder as the MTL for texture resolution
      const mtlDir = ref.mtlPath.substring(0, ref.mtlPath.lastIndexOf('/') + 1);
      mtlLoader.setResourcePath(mtlDir);
      mtlLoader.load(
        ref.mtlPath,
        (mats) => {
          mats.preload();
          objLoader.setMaterials(mats);
          doLoad();
        },
        undefined,
        () => doLoad() // MTL gagal → load tanpa material
      );
    } else {
      doLoad();
    }
  } else if (ref.format === 'glb') {
    const loader = new GLTFLoader();
    loader.load(
      ref.path,
      (gltf) => {
        const model = gltf.scene;
        if (!ref.keepOriginalMaterials) {
          fixMaterials(model, color);
        }
        normalizeModel(model);
        onLoad(model);
      },
      undefined,
      onError
    );
  }
}

/* ── RigOverlay ────────────────────────────────────────────────────── */

export class RigOverlay {
  readonly renderer: THREE.WebGLRenderer;
  private disposed = false;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.OrthographicCamera;

  /** Model statis dari dataset (jika dimuat). */
  private staticModel: THREE.Object3D | null = null;
  private staticWrapper = new THREE.Group();
  private modelLoaded = false;

  constructor(
    readonly width: number,
    readonly height: number,
    readonly rig: GarmentRig,
    private datasetRef?: DatasetModelRef,
    private initialColor?: string
  ) {
    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      // Low quality drops MSAA; rigs without a quality keep the old default
      antialias: rig.quality ? QUALITY_PRESETS[rig.quality].antialias : true,
      // laptops with an iGPU + RTX: ask for the discrete GPU
      powerPreference: 'high-performance',
    });
    countOverlay(1);
    this.renderer.setPixelRatio(1);
    // The camera below stays in video pixels; only the drawing buffer shrinks
    // (Low/Medium), and the composite stretches it back over the video.
    const s = rig.quality ? QUALITY_PRESETS[rig.quality].renderScale : 1;
    this.renderer.setSize(Math.round(width * s), Math.round(height * s), false);
    this.renderer.setClearColor(0x000000, 0);

    this.camera = new THREE.OrthographicCamera(0, width, height, 0, 1, 6000);
    this.camera.position.set(0, 0, 3000);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 1.15));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(-400, 800, 900);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(500, 100, 700);
    this.scene.add(fill);

    // Tambahkan procedural rig (selalu ada sebagai fallback)
    this.scene.add(rig.root);

    // Tambahkan wrapper untuk model statis
    this.scene.add(this.staticWrapper);

    // Jika ada dataset reference, load model statis
    if (datasetRef) {
      this.loadDatasetModel(datasetRef, initialColor ?? '#D4C5B0');
    }
  }

  private loadDatasetModel(ref: DatasetModelRef, color: string) {
    loadStaticModel(
      ref,
      color,
      (obj) => {
        this.staticModel = obj;
        this.staticWrapper.add(obj);
        this.modelLoaded = true;
        // Sembunyikan procedural rig saat model statis sudah dimuat
        this.rig.root.visible = false;
      },
      (err) => {
        console.warn('[RigOverlay] Gagal load model dataset, pakai procedural rig:', err);
        // Tetap pakai procedural rig
      }
    );
  }

  /** Recolor model statis. */
  setModelColor(hex: string) {
    if (this.staticModel) {
      recolorModel(this.staticModel, hex);
    }
  }

  /** Update posisi model statis berdasarkan RigPose. */
  updateStaticPose(pose: RigPose) {
    if (!this.modelLoaded || !this.staticModel) return;

    // Posisi: pakai torsoPos dari pose (titik tengah torso = antara bahu & pinggul)
    this.staticWrapper.position.copy(pose.torsoPos);

    // Rotasi: pakai torsoQuat
    this.staticWrapper.quaternion.copy(pose.torsoQuat);

    // Skala: scale = pixel-per-torso-unit.
    // Model dinormalisasi ke tinggi ~1.0 (di normalizeModel).
    // Faktor 2.5 agar model menutupi area torso + rok/celana.
    const s = pose.scale * 2.5;
    this.staticWrapper.scale.set(
      s * pose.widthScale,
      s,
      s * pose.widthScale
    );

    // Model di-normalize dengan kaki di Y=0 dan tinggi ~1.0.
    // torsoPos adalah titik tengah badan (antara bahu & pinggul).
    // Kita perlu geser model ke bawah agar bagian tengah model 
    // sejajar dengan torsoPos. Karena model height ~1.0,
    // geser setengah ke bawah = -0.5
    this.staticModel.position.y = -0.5;
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    countOverlay(-1);
    this.scene.remove(this.rig.root);
    if (this.staticModel) {
      this.staticWrapper.remove(this.staticModel);
    }
    this.scene.remove(this.staticWrapper);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
