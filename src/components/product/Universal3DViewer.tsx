'use client';

/**
 * V-FIT — Universal3DViewer (Pure Three.js, NO R3F)
 *
 * Mendukung:
 *   .glb / .gltf  → GLTFLoader (auto AnimationMixer)
 *   .obj          → OBJLoader + MTLLoader (fabric fallback jika MTL hitam)
 *   .fbx          → FBXLoader  (auto AnimationMixer)
 *
 * Features:
 *   - Auto-center (bounding box center → origin)
 *   - Auto-scale  (tinggi dinormalkan ke 2.0 unit)
 *   - Auto-play animasi jika ada
 *   - OrbitControls dengan damping + polar/zoom limits
 *   - Studio lighting: hemisphere + directional key/rim
 *   - Camera FOV-aware auto-fit setiap ganti produk
 *   - Spinner + ErrorBoundary
 *
 * Tidak bergantung pada @react-three/fiber atau @react-three/drei —
 * menggunakan three.js langsung via useEffect dan canvas ref.
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { DatasetModel } from '@/data/dataset';

/* ============================================================
   TYPES
   ============================================================ */
export interface Universal3DViewerProps {
  model: DatasetModel;
  color?: string;
  autoRotate?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/* ============================================================
   HELPERS
   ============================================================ */

/** Center + scale model ke tinggi standar 2.0 unit. Returns {centerY, height}. */
function autofitModel(obj: THREE.Object3D, targetHeight = 2.0) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Center X/Z, kaki di Y=0
  obj.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));

  // Normalize scale
  const maxDim = Math.max(size.x, size.y, size.z);
  if (maxDim > 0) obj.scale.setScalar(targetHeight / maxDim);

  // Recompute setelah transform
  const finalBox = new THREE.Box3().setFromObject(obj);
  const finalSize = new THREE.Vector3();
  finalBox.getSize(finalSize);
  return { height: finalSize.y, centerY: finalSize.y / 2 };
}

/** Buat MeshStandardMaterial fabric untuk OBJ tanpa texture. */
function makeFabricMaterial(hex = '#D4C5B0') {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness: 0.75,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
}

/**
 * Perbaiki material OBJ:
 * 1. Deteksi material wireframe 3ds Max (nama "wire_*") → ganti semua dengan fabric
 * 2. Deteksi material hitam/transparan → ganti dengan fabric
 * 3. Material normal → tweak roughness/metalness untuk tampilan kain
 */
function fixObjMaterials(obj: THREE.Object3D, hex: string) {
  obj.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;

    const fabric = makeFabricMaterial(hex);
    const mats = Array.isArray(child.material) ? child.material : [child.material];

    const fixed = mats.map((m) => {
      if (!m) return fabric;

      // 3ds Max wireframe materials → selalu ganti dengan fabric
      // Nama format: "wire_RRRGGGBBB" (mis. wire_177028149)
      if (m.name && m.name.startsWith('wire_')) {
        return fabric;
      }

      m.side = THREE.DoubleSide;
      m.needsUpdate = true;
      const s = m as THREE.MeshStandardMaterial;

      // Material hitam (tidak ada texture, warna hampir 0) → fabric
      if (s.color && s.color.r < 0.03 && s.color.g < 0.03 && s.color.b < 0.03) {
        return fabric;
      }

      // Material normal → tweak untuk tampilan kain
      s.roughness = 0.72;
      s.metalness = 0.0;
      s.needsUpdate = true;
      return s;
    });

    child.material = Array.isArray(child.material) ? fixed : fixed[0];
  });
}

/** Setup studio lighting pada scene. */
function setupLights(scene: THREE.Scene) {
  // Hemisphere (sky + ground)
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe8e0d4, 0.7));

  // Key light (depan kiri atas)
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-2, 5, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 0.1;
  key.shadow.camera.far = 20;
  scene.add(key);

  // Rim light (belakang kanan)
  const rim = new THREE.DirectionalLight(0xfff4e6, 0.6);
  rim.position.set(3, 3, -4);
  scene.add(rim);

  // Fill light (depan kanan bawah, lembut)
  const fill = new THREE.DirectionalLight(0xf0f4ff, 0.3);
  fill.position.set(2, 1, 3);
  scene.add(fill);
}

/** Posisikan kamera agar model terlihat penuh (FOV-aware). */
function fitCamera(camera: THREE.PerspectiveCamera, centerY: number, height: number) {
  const fovRad = camera.fov * (Math.PI / 180);
  const dist = (height * 1.45) / (2 * Math.tan(fovRad / 2));
  camera.position.set(0, centerY, Math.max(dist, 0.5));
  camera.lookAt(0, centerY, 0);
  camera.updateProjectionMatrix();
}

/* ============================================================
   LOADER FUNCTIONS
   ============================================================ */

function loadGlb(
  path: string,
  onLoad: (obj: THREE.Object3D, mixer?: THREE.AnimationMixer) => void,
  onProgress?: (pct: number) => void,
  onError?: (err: unknown) => void
) {
  const loader = new GLTFLoader();
  loader.load(
    path,
    (gltf) => {
      const model = gltf.scene;
      model.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.castShadow = true;
          c.receiveShadow = true;
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          mats.forEach((m) => {
            if (m instanceof THREE.MeshStandardMaterial) {
              m.envMapIntensity = 0.6;
              m.needsUpdate = true;
            }
          });
        }
      });
      let mixer: THREE.AnimationMixer | undefined;
      if (gltf.animations?.length) {
        mixer = new THREE.AnimationMixer(model);
        const action = mixer.clipAction(gltf.animations[0]);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.play();
      }
      onLoad(model, mixer);
    },
    (xhr) => onProgress?.((xhr.loaded / (xhr.total || 1)) * 100),
    onError
  );
}

function loadObj(
  path: string,
  mtlPath: string | undefined,
  color: string,
  onLoad: (obj: THREE.Object3D) => void,
  onProgress?: (pct: number) => void,
  onError?: (err: unknown) => void
) {
  const applyObj = (obj: THREE.Group) => {
    fixObjMaterials(obj, color);
    onLoad(obj);
  };

  const objLoader = new OBJLoader();

  if (mtlPath) {
    const mtlLoader = new MTLLoader();
    mtlLoader.load(
      mtlPath,
      (mats) => {
        mats.preload();
        objLoader.setMaterials(mats);
        objLoader.load(path, applyObj, (xhr) => onProgress?.((xhr.loaded / (xhr.total || 1)) * 100), () => {
          // MTL loaded but OBJ failed — retry without MTL
          new OBJLoader().load(path, applyObj, undefined, onError);
        });
      },
      undefined,
      () => {
        // MTL failed — load without material
        new OBJLoader().load(path, applyObj, (xhr) => onProgress?.((xhr.loaded / (xhr.total || 1)) * 100), onError);
      }
    );
  } else {
    objLoader.load(path, applyObj, (xhr) => onProgress?.((xhr.loaded / (xhr.total || 1)) * 100), onError);
  }
}

function loadFbx(
  path: string,
  onLoad: (obj: THREE.Object3D, mixer?: THREE.AnimationMixer) => void,
  onProgress?: (pct: number) => void,
  onError?: (err: unknown) => void
) {
  const loader = new FBXLoader();
  loader.load(
    path,
    (fbx) => {
      fbx.traverse((c) => {
        if (c instanceof THREE.Mesh) { c.castShadow = true; c.receiveShadow = true; }
      });
      let mixer: THREE.AnimationMixer | undefined;
      if (fbx.animations?.length) {
        mixer = new THREE.AnimationMixer(fbx);
        mixer.clipAction(fbx.animations[0]).play();
      }
      onLoad(fbx, mixer);
    },
    (xhr) => onProgress?.((xhr.loaded / (xhr.total || 1)) * 100),
    onError
  );
}

/* ============================================================
   MAIN COMPONENT
   ============================================================ */

export function Universal3DViewer({
  model,
  color = '#D4C5B0',
  autoRotate = true,
  className,
  style,
}: Universal3DViewerProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Keep stable refs for color/autoRotate so the effect doesn't re-run on every change
  const colorRef = useRef(color);
  colorRef.current = color;
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // ── Renderer ──────────────────────────────────────────────
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      setError('WebGL tidak tersedia di browser ini.');
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    // ── Scene ─────────────────────────────────────────────────
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f4f2ef');

    // Floor plane (untuk shadow catcher)
    const floorGeo = new THREE.PlaneGeometry(10, 10);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.06 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    setupLights(scene);

    // ── Camera ────────────────────────────────────────────────
    const camera = new THREE.PerspectiveCamera(
      35,
      mount.clientWidth / mount.clientHeight,
      0.01,
      1000
    );
    camera.position.set(0, 1.0, 4.4);

    // ── Controls ──────────────────────────────────────────────
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.3;
    controls.maxDistance = 8;
    controls.maxPolarAngle = Math.PI / 2;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 0.6;

    // ── Animation mixer ref ───────────────────────────────────
    let mixer: THREE.AnimationMixer | undefined;

    // ── Load model ────────────────────────────────────────────
    setLoading(true);
    setError(null);

    const handleLoaded = (obj: THREE.Object3D, m?: THREE.AnimationMixer) => {
      mixer = m;
      scene.add(obj);
      const { centerY, height } = autofitModel(obj);
      fitCamera(camera, centerY, height);
      controls.target.set(0, centerY, 0);
      controls.update();
      setLoading(false);
    };

    const handleError = (err: unknown) => {
      console.error('[Universal3DViewer] Load error:', err);
      setError('Model tidak dapat dimuat.');
      setLoading(false);
    };

    const fmt = model.format;
    if (fmt === 'glb' || fmt === 'gltf' as string) {
      loadGlb(model.path, handleLoaded, setProgress, handleError);
    } else if (fmt === 'obj') {
      loadObj(model.path, model.mtlPath, colorRef.current, handleLoaded, setProgress, handleError);
    } else if (fmt === 'fbx') {
      loadFbx(model.path, handleLoaded, setProgress, handleError);
    } else {
      setError(`Format "${fmt}" belum didukung.`);
      setLoading(false);
    }

    // ── Animate loop ──────────────────────────────────────────
    let frameId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const delta = clock.getDelta();
      mixer?.update(delta);
      controls.autoRotate = autoRotateRef.current;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // ── Resize ────────────────────────────────────────────────
    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mount);

    // ── Cleanup ───────────────────────────────────────────────
    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      mixer?.stopAllAction();
      renderer.dispose();
      if (mount.contains(renderer.domElement)) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [model.id, model.path, model.mtlPath, model.format]); // Re-run hanya kalau model ganti

  return (
    <div
      ref={mountRef}
      className={className}
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
        background: 'radial-gradient(ellipse at 50% 40%, #f8f7f5 0%, #eeece8 100%)',
        ...style,
      }}
    >
      {/* Loading overlay */}
      {loading && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 10,
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          gap: '10px',
          background: 'radial-gradient(ellipse at 50% 40%, #f8f7f5 0%, #eeece8 100%)',
        }}>
          <style>{`@keyframes vfit-spin{to{transform:rotate(360deg)}}`}</style>
          <div style={{
            width: '28px', height: '28px',
            border: '2.5px solid #E5E5E5',
            borderTopColor: '#111',
            borderRadius: '50%',
            animation: 'vfit-spin 0.75s linear infinite',
          }} />
          {progress > 0 && progress < 100 && (
            <span style={{
              fontFamily: 'Inter,sans-serif', fontSize: '11px',
              letterSpacing: '0.06em', color: '#AAAAAA',
              textTransform: 'uppercase',
            }}>
              {Math.round(progress)}%
            </span>
          )}
        </div>
      )}

      {/* Error overlay */}
      {error && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 10,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexDirection: 'column', gap: '8px',
          background: '#F7F5F2',
        }}>
          <span style={{ fontSize: '24px' }}>⚠️</span>
          <span style={{
            fontFamily: 'Inter,sans-serif', fontSize: '11px',
            color: '#999', textAlign: 'center',
            maxWidth: '160px', lineHeight: '1.5',
          }}>
            {error}
          </span>
        </div>
      )}
    </div>
  );
}

export default Universal3DViewer;
