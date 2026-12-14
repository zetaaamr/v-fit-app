/* ==========================================================================
   V-FIT — Hero showcase scene
   Real dataset models floating on a transparent canvas (one WebGL context for
   all of them). Files load on first use; the glasses stay as a companion.
   ========================================================================== */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { DatasetModel } from '@/data/dataset';
import { loadGlasses } from '@/lib/tryon3d/face-overlay';

const FOV = 28;
/** half-height of the framed area, in scene units */
const FRAME = 1.42;

async function loadTiled(model: DatasetModel, color: string): Promise<THREE.Object3D> {
  const tile = model.fabricTile!;
  const tex = new THREE.TextureLoader();
  const [map, normalMap, obj] = await Promise.all([
    tex.loadAsync(tile.map),
    tile.normal ? tex.loadAsync(tile.normal) : null,
    new OBJLoader().loadAsync(model.path),
  ]);
  for (const t of [map, normalMap]) {
    if (!t) continue;
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.repeat.setScalar(tile.repeat);
    t.anisotropy = 4;
  }
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({
    color,
    map,
    normalMap,
    roughness: tile.roughness ?? 0.8,
    side: THREE.DoubleSide,
  });
  obj.traverse((c) => {
    if (c instanceof THREE.Mesh) c.material = material;
  });
  return obj;
}

async function loadObj(model: DatasetModel): Promise<THREE.Object3D> {
  const loader = new OBJLoader();
  if (model.mtlPath) loader.setMaterials(await new MTLLoader().loadAsync(model.mtlPath));
  const obj = await loader.loadAsync(model.path);
  const dropped: THREE.Mesh[] = [];
  obj.traverse((c) => {
    if (!(c instanceof THREE.Mesh)) return;
    const mats: THREE.Material[] = Array.isArray(c.material) ? c.material : [c.material];
    for (const m of mats) m.side = THREE.DoubleSide;
    // the file's mannequin is not part of the garment
    if (mats.every((m) => model.liveRig?.drop?.includes(m.name))) dropped.push(c);
  });
  for (const m of dropped) {
    m.removeFromParent();
    m.geometry.dispose();
  }
  return obj;
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((c) => {
    if (!(c instanceof THREE.Mesh)) return;
    c.geometry.dispose();
    for (const m of Array.isArray(c.material) ? c.material : [c.material]) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
}

interface Item {
  group: THREE.Group;
  accessory: boolean;
  scale: number;
}

export class ShowcaseScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 50);
  private readonly rings = new THREE.Group();
  private readonly jobs = new Map<string, Promise<void>>();
  private readonly items = new Map<string, Item>();
  private readonly env: THREE.WebGLRenderTarget;
  private readonly still: boolean;
  private active = '';
  private yaw = -0.35;
  private spin = 0;
  private time = 0;
  private last = 0;
  private frame = 0;
  private running = false;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, still: boolean) {
    this.still = still;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.env = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 0.34;

    // front key + two cold silver rims, so dark garments separate from the navy
    for (const [hex, power, x, y, z] of [
      [0xffffff, 1.45, -1.5, 3, 4],
      [0xbfd2f5, 2.8, 4, 2.5, -2.5],
      [0xdfe8f8, 2.1, -4, 1.5, -2.5],
    ]) {
      const light = new THREE.DirectionalLight(hex, power);
      light.position.set(x, y, z);
      this.scene.add(light);
    }

    const metal = new THREE.MeshStandardMaterial({ color: 0xdde6f4, metalness: 1, roughness: 0.18 });
    for (const [r, tube] of [[0.98, 0.012], [1.14, 0.004]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 12, 160), metal);
      ring.rotation.x = Math.PI / 2;
      this.rings.add(ring);
    }
    this.rings.position.y = -1.16;
    this.scene.add(this.rings);
  }

  /** Make a product the centre piece; resolves once it is on stage. */
  async show(model: DatasetModel, color: string, original: boolean) {
    this.active = model.id;
    await this.load(model, color, original);
    this.draw();
  }

  load(model: DatasetModel, color: string, original: boolean): Promise<void> {
    const known = this.jobs.get(model.id);
    if (known) return known;
    const job = this.build(model, color, original);
    this.jobs.set(model.id, job);
    job.catch(() => this.jobs.delete(model.id)); // a failed download may be tried again
    return job;
  }

  private async build(model: DatasetModel, color: string, original: boolean) {
    let object: THREE.Object3D;
    if (model.faceRig) {
      object = (await loadGlasses(model.path, model.faceRig, color, original)).root.children[0];
    } else if (model.format === 'obj') {
      object = model.fabricTile ? await loadTiled(model, color) : await loadObj(model);
    } else {
      object = (await new GLTFLoader().loadAsync(model.path)).scene;
    }
    if (this.disposed) {
      disposeTree(object);
      return;
    }
    const holder = new THREE.Group();
    holder.add(object); // also takes the glasses out of their face-driven root
    const box = new THREE.Box3().setFromObject(holder);
    const size = box.getSize(new THREE.Vector3());
    object.position.sub(box.getCenter(new THREE.Vector3()));
    holder.scale.setScalar(Math.min(2.15 / size.y, 1.75 / Math.hypot(size.x, model.faceRig ? size.z : 0)));
    const group = new THREE.Group();
    group.add(holder);
    group.visible = false;
    this.scene.add(group);
    this.items.set(model.id, { group, accessory: Boolean(model.faceRig), scale: 0 });
    this.draw();
  }

  turn(radians: number) {
    this.yaw += radians;
    this.spin = radians * 20;
    if (this.still) this.draw();
  }

  resize(width: number, height: number) {
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    const dist = FRAME / Math.tan((FOV / 2) * THREE.MathUtils.DEG2RAD) / Math.min(1, this.camera.aspect * 1.05);
    this.camera.position.set(0, 0.12, dist);
    this.camera.lookAt(0, -0.14, 0);
    this.camera.updateProjectionMatrix();
    this.draw();
  }

  /** Off-screen or hidden tab: stop the loop. Reduced motion: drawn on demand only. */
  setRunning(on: boolean) {
    if (this.disposed || this.still || on === this.running) return;
    this.running = on;
    cancelAnimationFrame(this.frame);
    if (on) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  private readonly tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, Math.max(0, now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.spin *= Math.exp(-3 * dt);
    this.yaw += (0.32 + this.spin) * dt;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  /** One immediate frame; with motion off every item is already in its final place. */
  private draw() {
    if (this.disposed) return;
    this.update(this.still ? 10 : 0);
    this.renderer.render(this.scene, this.camera);
  }

  private update(dt: number) {
    const ease = 1 - Math.exp(-5.5 * dt);
    const activeItem = this.items.get(this.active);
    for (const [id, item] of this.items) {
      const main = id === this.active;
      const companion = !main && item.accessory && activeItem && !activeItem.accessory;
      item.scale += ((main ? 1 : companion ? 0.4 : 0) - item.scale) * ease;
      item.group.visible = item.scale > 0.01;
      item.group.scale.setScalar(Math.max(item.scale, 0.001));
      const bob = Math.sin(this.time * 1.1 + (item.accessory ? 2 : 0)) * 0.035;
      // the glasses sit in a front corner next to a garment, centred on their own
      const side = item.accessory ? 1 - THREE.MathUtils.smoothstep(item.scale, 0.4, 1) : 0;
      item.group.position.set(0.62 * side, bob - 0.74 * side, 0.95 * side);
      item.group.rotation.set(item.accessory ? 0.12 : 0, main || !item.accessory ? this.yaw : Math.sin(this.time * 0.5) * 0.5 - 0.3, 0);
    }
    this.rings.rotation.z = Math.sin(this.time * 0.6) * 0.02;
  }

  dispose() {
    if (this.disposed) return;
    this.setRunning(false);
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    disposeTree(this.scene);
    this.env.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
