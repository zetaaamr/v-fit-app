/* ==========================================================================
   V-FIT — Face accessory overlay (glasses)
   The real GLB, placed on the head pose from FaceSolver. An invisible head
   (the tracked face mesh + a skull ellipsoid) writes depth only, so the far
   temple arm disappears behind the face when the head turns.

   Same camera as RigOverlay: orthographic, 1 unit = 1 video pixel.
   ========================================================================== */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Landmark } from '@/lib/tryon/pose-engine';
import { facePoint, glassesMatrix } from './face-solver';
import type { FacePose, GlassesRig } from './face-solver';
import { countOverlay } from './overlay-count';

/** the face mesh is pushed back this much (× face width): lenses never sink into cheeks or lashes */
const OCCLUDER_BACK = 0.06;
/** the hidden head is this much narrower than the face: the near temple arm must stay outside it */
const OCCLUDER_NARROW = 0.18;

/** Hidden-head vertex for a face landmark: pushed back and narrowed toward the head's middle. */
export function occluderPoint(p: THREE.Vector3, pose: FacePose, right: THREE.Vector3, fwd: THREE.Vector3): THREE.Vector3 {
  const side = (p.x - pose.anchor.x) * right.x + (p.y - pose.anchor.y) * right.y + (p.z - pose.anchor.z) * right.z;
  return p.addScaledVector(right, -side * OCCLUDER_NARROW).addScaledVector(fwd, -OCCLUDER_BACK * pose.width);
}
/** half-width of the hidden skull (× face width) */
export const SKULL_HALF_WIDTH = 0.4;

/** The glasses model with webcam materials; created once per product. */
export class Glasses {
  readonly root = new THREE.Group();
  /** hides the arm tips, which are behind the ear */
  readonly earPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 1e6);
  readonly rig: GlassesRig;
  private readonly frames: { mat: THREE.MeshPhysicalMaterial; color: THREE.Color }[] = [];

  constructor(scene: THREE.Object3D, rig: GlassesRig, color: string, original: boolean) {
    this.rig = rig;
    scene.traverse((c) => {
      if (!(c instanceof THREE.Mesh)) return;
      const src = c.material as THREE.MeshStandardMaterial;
      if (/glass/i.test(src.name)) {
        // the dataset leaves the lens untinted (a renderer's default): brown sunglass tint
        c.material = new THREE.MeshPhysicalMaterial({
          name: src.name,
          color: '#2a1a12',
          roughness: 0.08,
          metalness: 0,
          clearcoat: 1,
          transparent: true,
          opacity: 0.68,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        c.renderOrder = 2;
      } else {
        // no transmission: it samples an opaque scene, and behind this one is the video
        const mat = new THREE.MeshPhysicalMaterial({
          name: src.name,
          color: src.color,
          roughness: src.roughness,
          metalness: src.metalness,
          clearcoat: 0.6,
          side: THREE.DoubleSide,
          clippingPlanes: [this.earPlane],
        });
        this.frames.push({ mat, color: src.color.clone() });
        c.material = mat;
        c.renderOrder = 1;
      }
      src.dispose();
      c.frustumCulled = false;
    });
    this.root.add(scene);
    this.root.matrixAutoUpdate = false;
    this.setColor(color, original);
  }

  /** Original swatch → dataset colour; other swatches recolour the frame. */
  setColor(hex: string, original: boolean) {
    for (const f of this.frames) {
      if (original) f.mat.color.copy(f.color);
      else f.mat.color.set(hex);
    }
  }

  setPose(pose: FacePose) {
    glassesMatrix(this.rig, pose, this.root.matrix);
    this.root.matrixWorldNeedsUpdate = true;
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(pose.quat);
    this.earPlane.setFromNormalAndCoplanarPoint(fwd, pose.anchor.clone().addScaledVector(fwd, -pose.earDepth * 1.04));
  }

  dispose() {
    this.root.traverse((c) => {
      if (!(c instanceof THREE.Mesh)) return;
      c.geometry.dispose();
      (c.material as THREE.Material).dispose();
    });
  }
}

export async function loadGlasses(path: string, rig: GlassesRig, color: string, original: boolean): Promise<Glasses> {
  const gltf = await new GLTFLoader().loadAsync(path);
  return new Glasses(gltf.scene, rig, color, original);
}

export class FaceOverlay {
  readonly renderer: THREE.WebGLRenderer;
  readonly width: number;
  readonly height: number;
  readonly glasses: Glasses;
  private disposed = false;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.OrthographicCamera;
  private readonly face: THREE.Mesh;
  private readonly skull: THREE.Mesh;
  private readonly v = new THREE.Vector3();

  constructor(width: number, height: number, glasses: Glasses, triangles: number[]) {
    this.width = width;
    this.height = height;
    this.glasses = glasses;
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    countOverlay(1);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.localClippingEnabled = true;
    this.camera = new THREE.OrthographicCamera(0, width, height, 0, 1, 6000);
    this.camera.position.set(0, 0, 3000);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 1.3));
    const key = new THREE.DirectionalLight(0xffffff, 1.8);
    key.position.set(-400, 800, 900);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.7);
    fill.position.set(500, 100, 700);
    this.scene.add(fill);

    const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(468 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(triangles);
    this.face = new THREE.Mesh(geo, depthOnly);
    this.skull = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), depthOnly);
    for (const m of [this.face, this.skull]) {
      m.renderOrder = 0;
      m.frustumCulled = false;
      this.scene.add(m);
    }
    this.scene.add(glasses.root);
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  setPose(pose: FacePose, lm: Landmark[]) {
    this.glasses.setPose(pose);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(pose.quat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(pose.quat);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(pose.quat);
    const pos = this.face.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < 468; i++) {
      occluderPoint(facePoint(lm[i], this.width, this.height, this.v), pose, right, fwd);
      pos.setXYZ(i, this.v.x, this.v.y, this.v.z);
    }
    pos.needsUpdate = true;
    // narrower than the frame, so the near arm stays in front of it
    const w = pose.width;
    this.skull.position.copy(pose.anchor).addScaledVector(fwd, -pose.earDepth).addScaledVector(up, 0.1 * w);
    this.skull.quaternion.copy(pose.quat);
    this.skull.scale.set(SKULL_HALF_WIDTH * w, 0.6 * w, 0.5 * w);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    countOverlay(-1);
    this.scene.remove(this.glasses.root); // owned by the component
    this.face.geometry.dispose();
    this.skull.geometry.dispose();
    (this.face.material as THREE.Material).dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
