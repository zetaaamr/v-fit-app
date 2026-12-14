/* ==========================================================================
   V-FIT — Procedural 3D garment rig (three.js)

   Builds a real 3D mesh (front / back / sides all modelled) for each garment
   kind and drives it from a RigPose:
     • the torso shell is attached to a torso transform (yaw/roll/scale)
     • sleeves and legs are tapered tubes stretched between joints
   The same rig is used by the webcam overlay (live pose) and by the product
   card viewer (canonical pose on a mannequin).

   Units: "torso units" (shoulder-mid → hip-mid = 1). Torso-local frame:
   +Y up, +Z front, +X = the wearer's left. Origin = hip-mid.
   ========================================================================== */

import * as THREE from 'three';
import { SKIRT_HEM } from './garment-spec';
import type { GarmentSpec } from './garment-spec';
import { FlexLimb } from './flex-limb';
import { applyFit, sameFit } from './body-fit';
import type { BodyFit } from './body-fit';
import { ClothSim, QUALITY_PRESETS, subdivideRings } from './cloth-sim';
import { DEFAULT_FABRIC, FABRICS, makeFabricTexture, zoneColor } from './garment-look';
import type { FabricKind, GarmentLook } from './garment-look';
import type { RealGarment } from './real-garment';
import type { Binding, ClothQuality, ClothSettings } from './cloth-sim';

// ─── Pose types ───────────────────────────────────────────────────────────────

export type JointName =
  | 'shoulderL' | 'shoulderR'
  | 'elbowL' | 'elbowR'
  | 'wristL' | 'wristR'
  | 'hipL' | 'hipR'
  | 'kneeL' | 'kneeR'
  | 'ankleL' | 'ankleR';

export type Joints = Record<JointName, THREE.Vector3>;

export interface RigPose {
  /** world size of one torso unit (px in the webcam overlay, 1 in the viewer) */
  scale: number;
  /** horizontal girth multiplier fitted to the user's shoulder width */
  widthScale: number;
  torsoPos: THREE.Vector3;
  torsoQuat: THREE.Quaternion;
  joints: Joints;
  /** measured body proportions; when absent, widthScale is used uniformly */
  fit?: BodyFit;
}

const isArmJoint = (j: JointName) => /^(shoulder|elbow|wrist)/.test(j);

export function canonicalPose(): RigPose {
  const v = (x: number, y: number) => new THREE.Vector3(x, y, 0);
  return {
    scale: 1,
    widthScale: 1,
    torsoPos: v(0, 0),
    torsoQuat: new THREE.Quaternion(),
    joints: {
      shoulderL: v(0.44, 1), shoulderR: v(-0.44, 1),
      elbowL: v(0.65, 0.43), elbowR: v(-0.65, 0.43),
      wristL: v(0.77, -0.05), wristR: v(-0.77, -0.05),
      hipL: v(0.2, 0), hipR: v(-0.2, 0),
      kneeL: v(0.23, -0.9), kneeR: v(-0.23, -0.9),
      ankleL: v(0.25, -1.76), ankleR: v(-0.25, -1.76),
    },
  };
}

// ─── Ring-stack geometry ──────────────────────────────────────────────────────

const SEGS = 56;

interface Ring {
  y: number;
  /** half-width (x) */
  a: number;
  /** half-depth (z) */
  b: number;
  /** lowers the front-centre of the ring (necklines) */
  dyFront?: number;
  /** lowers the back-centre of the ring */
  dyBack?: number;
}

/** φ = 0 is the FRONT centre (+Z). */
function ringPoint(r: Ring, phi: number): THREE.Vector3 {
  const front = Math.max(0, Math.cos(phi));
  const back = Math.max(0, -Math.cos(phi));
  const y = r.y - (r.dyFront ?? 0) * front * front - (r.dyBack ?? 0) * back * back;
  return new THREE.Vector3(r.a * Math.sin(phi), y, r.b * Math.cos(phi));
}

/** Open tube through a list of rings (top → bottom). Seam sits at the back. */
function ringStack(rings: Ring[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let vAcc = 0;

  rings.forEach((ring, i) => {
    if (i > 0) vAcc += Math.abs(rings[i - 1].y - ring.y) + 0.02;
    for (let j = 0; j < SEGS; j++) {
      const phi = (j / SEGS) * Math.PI * 2 + Math.PI;
      const p = ringPoint(ring, phi);
      pos.push(p.x, p.y, p.z);
      uv.push((j / SEGS) * 14, vAcc * 14);
    }
  });

  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < SEGS; j++) {
      const a = i * SEGS + j;
      const b = i * SEGS + ((j + 1) % SEGS);
      const c = (i + 1) * SEGS + j;
      const d = (i + 1) * SEGS + ((j + 1) % SEGS);
      idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Linear interpolation of the half-width / half-depth at height y. */
function profileAt(rings: Ring[], y: number): { a: number; b: number } {
  if (y >= rings[0].y) return { a: rings[0].a, b: rings[0].b };
  for (let i = 0; i < rings.length - 1; i++) {
    const hi = rings[i];
    const lo = rings[i + 1];
    if (y <= hi.y && y >= lo.y) {
      const t = (hi.y - y) / Math.max(1e-6, hi.y - lo.y);
      return { a: hi.a + (lo.a - hi.a) * t, b: hi.b + (lo.b - hi.b) * t };
    }
  }
  const last = rings[rings.length - 1];
  return { a: last.a, b: last.b };
}

/** A decal that hugs the front (side = 1) or back (side = -1) surface. */
function surfacePatch(
  rings: Ring[],
  map: (u: number, v: number) => [number, number],
  side: 1 | -1,
  offset = 0.012,
  nu = 6,
  nv = 8
): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let iu = 0; iu <= nu; iu++) {
    for (let iv = 0; iv <= nv; iv++) {
      const [x, y] = map(iu / nu, iv / nv);
      const p = profileAt(rings, y);
      const z = p.b * Math.sqrt(Math.max(0, 1 - (x / p.a) * (x / p.a)));
      pos.push(x, y, side * (z + offset));
    }
  }
  for (let iu = 0; iu < nu; iu++) {
    for (let iv = 0; iv < nv; iv++) {
      const a = iu * (nv + 1) + iv;
      const b = a + 1;
      const c = a + (nv + 1);
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const rect =
  (x0: number, x1: number, y0: number, y1: number) =>
  (u: number, v: number): [number, number] => [
    x0 + (x1 - x0) * u,
    y0 + (y1 - y0) * v,
  ];

const quad =
  (p00: [number, number], p10: [number, number], p11: [number, number], p01: [number, number]) =>
  (u: number, v: number): [number, number] => [
    (1 - u) * (1 - v) * p00[0] + u * (1 - v) * p10[0] + u * v * p11[0] + (1 - u) * v * p01[0],
    (1 - u) * (1 - v) * p00[1] + u * (1 - v) * p10[1] + u * v * p11[1] + (1 - u) * v * p01[1],
  ];

function ringTube(ring: Ring, radius: number, yOffset = 0): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < 40; i++) {
    const p = ringPoint(ring, (i / 40) * Math.PI * 2);
    p.y += yOffset;
    pts.push(p);
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 80, radius, 8, true);
}

// ─── Materials ────────────────────────────────────────────────────────────────
// Per-fabric presets + reliefs live in garment-look.ts.

// ─── Rig ──────────────────────────────────────────────────────────────────────

interface Limb {
  mesh: THREE.Mesh;
  flex: FlexLimb;
  /** root → middle → end joint of the 2-bone chain */
  chain: [JointName, JointName, JointName];
  /** set → tube ends at this fraction of the first bone (short sleeve / leg) */
  reach?: number;
}
interface Cap {
  mesh: THREE.Mesh;
  joint: JointName;
}

export interface RigOptions {
  /** add a neutral mannequin under the garment (stand-alone viewer) */
  mannequin?: boolean;
  /** live try-on quality; omitted = rigging only, exactly as before */
  quality?: ClothQuality;
  /** the product's visual identity (fabric, colour zones, trim, texture) */
  look?: GarmentLook;
  /** the chosen swatch is the product's original colourway (shows the full look) */
  original?: boolean;
}

interface TorsoPart {
  geo: THREE.BufferGeometry;
  /** un-fitted torso-local vertex positions */
  rest: Float32Array;
  /** vertices driven by the cloth simulation (null = rig only) */
  binding: Binding | null;
}

export class GarmentRig {
  readonly root = new THREE.Group();
  readonly quality?: ClothQuality;
  private readonly spec: GarmentSpec;
  private readonly cloth: ClothSettings | null;
  private sim: ClothSim | null = null;
  /** loose band (waist seam → hem) that the cloth simulation drives */
  private simRings: Ring[] = [];
  /** torso children before this index are the mannequin, never simulated */
  private garmentStart = 0;
  private readonly torso = new THREE.Group();
  private readonly limbs: Limb[] = [];
  private readonly caps: Cap[] = [];
  private readonly look?: GarmentLook;
  readonly fabricKind: FabricKind;
  private readonly relief: THREE.Texture;
  private readonly loaded: THREE.Texture[] = [];
  private disposed = false;
  private readonly fabric: THREE.MeshPhysicalMaterial;
  private readonly limbFabric: THREE.MeshPhysicalMaterial;
  private readonly trim: THREE.MeshStandardMaterial;
  private readonly light: THREE.MeshStandardMaterial;
  private readonly hardware: THREE.MeshStandardMaterial;
  private readonly panelMat: THREE.MeshStandardMaterial;
  private readonly skin: THREE.MeshStandardMaterial;
  /** last swatch, so setColor can be re-applied */
  private color = '#7b6958';
  private original = true;
  private readonly torsoRest: TorsoPart[] = [];
  private lastFit: BodyFit | null = null;
  private readonly limbEnd = new THREE.Vector3();
  private readonly limbMid = new THREE.Vector3();

  constructor(spec: GarmentSpec, color: string, opts: RigOptions = {}) {
    this.spec = spec;
    this.quality = opts.quality;
    this.cloth = opts.quality ? QUALITY_PRESETS[opts.quality].cloth : null;
    this.root.add(this.torso);

    // ── materials: the product's fabric, not one generic cloth ──────────────
    this.look = opts.look;
    this.fabricKind = opts.look?.fabric ?? DEFAULT_FABRIC[spec.kind];
    const fab = FABRICS[this.fabricKind];
    this.relief = makeFabricTexture(this.fabricKind);
    const cloth = {
      roughness: opts.look?.roughness ?? fab.roughness,
      metalness: fab.metalness,
      sheen: fab.sheen,
      sheenRoughness: fab.sheenRoughness,
      sheenColor: new THREE.Color(0xffffff),
      bumpMap: this.relief,
      bumpScale: fab.bump,
      side: THREE.DoubleSide,
    };
    this.fabric = new THREE.MeshPhysicalMaterial(cloth);
    this.limbFabric = new THREE.MeshPhysicalMaterial(cloth);
    const base = { roughness: 0.8, metalness: 0, side: THREE.DoubleSide };
    this.trim = new THREE.MeshStandardMaterial(base);
    this.light = new THREE.MeshStandardMaterial(base);
    this.hardware = new THREE.MeshStandardMaterial({
      ...base,
      // dataset hardware (zips, snaps) reads as metal / plastic, not cloth
      roughness: opts.look?.hardware ? 0.4 : 0.8,
      metalness: opts.look?.hardware ? 0.35 : 0,
    });
    this.panelMat = new THREE.MeshStandardMaterial({ ...base, roughness: cloth.roughness });
    this.skin = new THREE.MeshStandardMaterial({ color: '#d9d2c8', roughness: 0.8 });
    this.loadLookTextures();
    this.setColor(color, opts.original ?? true);

    if (opts.mannequin) this.buildMannequin();
    this.garmentStart = this.torso.children.length;

    switch (spec.kind) {
      case 'blazer':
        this.buildBlazer();
        break;
      case 'overshirt':
        this.buildOvershirt();
        break;
      case 'trousers':
        this.buildTrousers(false);
        break;
      case 'wideLeg':
        this.buildTrousers(true);
        break;
      case 'slipDress':
        this.buildDress(false);
        break;
      case 'wrapDress':
        this.buildDress(true);
        break;
      case 'tshirt':
        this.buildTshirt();
        break;
      case 'shirt':
        this.buildShirt();
        break;
      case 'jacket':
        this.buildJacket();
        break;
      case 'tank':
        this.buildTank();
        break;
      case 'shorts':
        this.buildTrousers(false, true);
        break;
      case 'skirt':
        this.buildSkirt(SKIRT_HEM[spec.length ?? 'knee']);
        break;
      case 'jumpsuit':
        this.buildJumpsuit(false);
        break;
      case 'romper':
        this.buildJumpsuit(true);
        break;
    }

    this.addLookPanel();
    this.bakeTorso();
    if (this.cloth && this.simRings.length >= 2) {
      const sim = new ClothSim(this.simRings, this.cloth.cols, this.cloth.iterations);
      this.torsoRest.forEach((part, i) => {
        if (i >= this.garmentStart) part.binding = sim.bind(part.rest);
      });
      this.sim = sim;
    }
    this.setPose(canonicalPose());
  }

  /** number of simulated cloth points (0 = rigging only) */
  get clothParticles() {
    return this.sim?.count ?? 0;
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * @param original the swatch is the product's original colourway: show the
   *        dataset look (colour zones, contrasting sleeves). Other swatches
   *        recolour the main fabric; the product's trim / hardware stay.
   */
  setColor(hex: string, original = this.original) {
    this.color = hex;
    this.original = original;
    this.real?.setColor(hex, original);
    const look = this.look;
    const c = new THREE.Color(hex);
    const zones = original && !!look?.zones?.length && this.hasZoneColors;
    // zones live in vertex colours; the material colour then stays white
    if (this.fabric.vertexColors !== zones) {
      this.fabric.vertexColors = zones;
      this.fabric.needsUpdate = true;
    }
    this.fabric.color.set(zones ? 0xffffff : c);
    this.limbFabric.color.set(original && look?.limbs ? look.limbs : c);
    if (look?.trim) this.trim.color.set(look.trim);
    else this.trim.color.copy(c).lerp(new THREE.Color(0x000000), 0.28);
    this.light.color.copy(c).lerp(new THREE.Color(0xffffff), 0.14);
    if (look?.hardware) this.hardware.color.set(look.hardware);
    else this.hardware.color.copy(this.trim.color);
    if (look?.panel) this.panelMat.color.set(look.panel.color);
  }

  /** true once the torso meshes carry per-vertex zone colours */
  private hasZoneColors = false;

  /** Real fabric tile from the dataset (browser only; async, disposed with the rig). */
  private loadLookTextures() {
    const tex = this.look?.texture;
    if (!tex || typeof document === 'undefined') return;
    const loader = new THREE.TextureLoader();
    const prep = (t: THREE.Texture) => {
      if (this.disposed) {
        t.dispose();
        return null;
      }
      // mirrored repeat hides the seams of a tile cut out of an atlas
      t.wrapS = THREE.MirroredRepeatWrapping;
      t.wrapT = THREE.MirroredRepeatWrapping;
      t.repeat.set(tex.repeat, tex.repeat);
      this.loaded.push(t);
      return t;
    };
    if (tex.map) {
      loader.load(tex.map, (t) => {
        if (!prep(t)) return;
        t.colorSpace = THREE.SRGBColorSpace;
        for (const m of [this.fabric, this.limbFabric]) {
          m.map = t; // luminance detail × swatch colour
          m.needsUpdate = true;
        }
      });
    }
    if (tex.normal) {
      loader.load(tex.normal, (t) => {
        if (!prep(t)) return;
        for (const m of [this.fabric, this.limbFabric]) {
          m.normalMap = t;
          m.normalScale.setScalar(tex.normalScale ?? 1);
          m.bumpMap = null; // the real relief replaces the procedural one
          m.needsUpdate = true;
        }
      });
    }
  }

  /**
   * @param dt seconds since the previous frame; drives the cloth simulation.
   *           Omitted → cloth snaps to the rigged shape (static pose).
   */
  setPose(p: RigPose, dt?: number) {
    this.torso.position.copy(p.torsoPos);
    this.torso.quaternion.copy(p.torsoQuat);
    this.torso.scale.setScalar(p.scale);
    const fit = p.fit ?? { shoulder: p.widthScale, hip: p.widthScale, leg: 1 };
    if (this.real) {
      // the real product mesh is skinned on the GPU; the procedural shape
      // (hidden fallback) needs no update
      this.real.update(p, fit, dt);
      return;
    }
    this.fitTorso(fit);

    if (this.sim) {
      const j = p.joints;
      this.sim.step(
        {
          pos: this.torso.position,
          quat: this.torso.quaternion,
          scale: p.scale,
          fit,
          legs: [
            [j.hipL, j.kneeL, j.ankleL],
            [j.hipR, j.kneeR, j.ankleR],
          ],
        },
        dt ?? 0
      );
      for (const part of this.torsoRest) {
        if (!part.binding) continue;
        const attr = part.geo.getAttribute('position') as THREE.BufferAttribute;
        applyFit(part.rest, attr.array as Float32Array, fit);
        this.sim.apply(part.binding, attr.array as Float32Array);
        attr.needsUpdate = true;
        part.geo.computeVertexNormals();
        part.geo.computeBoundingSphere();
      }
    }

    for (const l of this.limbs) {
      const [a, b, c] = l.chain;
      const girth = isArmJoint(a) ? fit.shoulder : fit.hip;
      if (l.reach === undefined) {
        l.mesh.visible = l.flex.update(p.joints[a], p.joints[b], p.joints[c], p.scale * girth);
      } else {
        // straight tube along the first bone, ending at `reach`
        const start = p.joints[a];
        this.limbEnd.lerpVectors(start, p.joints[b], l.reach);
        this.limbMid.lerpVectors(start, this.limbEnd, 0.5);
        l.mesh.visible = l.flex.update(start, this.limbMid, this.limbEnd, p.scale * girth);
      }
    }
    for (const c of this.caps) {
      c.mesh.position.copy(p.joints[c.joint]);
      c.mesh.scale.setScalar(p.scale * (isArmJoint(c.joint) ? fit.shoulder : fit.hip));
    }
  }

  /** Reshape the torso shell to the measured proportions (skipped while unchanged). */
  private fitTorso(fit: BodyFit) {
    if (this.lastFit && sameFit(this.lastFit, fit)) return;
    this.lastFit = { ...fit };
    for (const { geo, rest, binding } of this.torsoRest) {
      if (binding && this.sim) continue; // rewritten every frame in setPose
      const attr = geo.getAttribute('position') as THREE.BufferAttribute;
      applyFit(rest, attr.array as Float32Array, fit);
      attr.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
    }
  }

  /** Move every torso mesh's own transform into its vertices, so fitting works in one torso-local frame. */
  private bakeTorso() {
    for (const o of this.torso.children) {
      const mesh = o as THREE.Mesh;
      mesh.updateMatrix();
      mesh.geometry.applyMatrix4(mesh.matrix);
      mesh.position.set(0, 0, 0);
      mesh.rotation.set(0, 0, 0);
      mesh.scale.set(1, 1, 1);
      const rest = Float32Array.from(mesh.geometry.getAttribute('position').array);
      this.torsoRest.push({ geo: mesh.geometry, rest, binding: null });
      // colour zones by rest height (fixed: fitting / cloth only move vertices)
      if (this.look?.zones?.length && mesh.material === this.fabric) {
        const col = new Float32Array(rest.length);
        const c = new THREE.Color();
        for (let i = 0; i < rest.length; i += 3) {
          c.set(zoneColor(this.look, rest[i + 1]) ?? 0xffffff);
          col[i] = c.r;
          col[i + 1] = c.g;
          col[i + 2] = c.b;
        }
        mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        this.hasZoneColors = true;
      }
    }
    this.setColor(this.color, this.original); // zones exist now
  }

  /** Main body shell; remembers its rings for look details (panels). */
  private addShell(rings: Ring[]) {
    this.shellRings = rings;
    this.add(ringStack(this.withZoneEdges(rings)), this.fabric);
  }

  /**
   * Colour zones are per-vertex, so with rings far apart a band would smear
   * across the gap. Rings just above / below each zone edge (on the same
   * surface: shape unchanged) keep the bands crisp.
   */
  private withZoneEdges(rings: Ring[]): Ring[] {
    const zones = this.look?.zones;
    if (!zones?.length) return rings;
    const out = [...rings];
    const top = rings[0].y;
    const bottom = rings[rings.length - 1].y;
    for (const z of zones) {
      for (const y of [z.from + 0.015, z.from - 0.015]) {
        if (y >= top || y <= bottom || out.some((r) => Math.abs(r.y - y) < 0.005)) continue;
        const p = profileAt(rings, y);
        out.push({ y, a: p.a, b: p.b });
      }
    }
    return out.sort((a, b) => b.y - a.y);
  }
  private shellRings: Ring[] = [];

  /** Contrasting centre-front panel from the look (e.g. corset lacing). */
  private addLookPanel() {
    const p = this.look?.panel;
    if (!p || !this.shellRings.length) return;
    this.add(
      surfacePatch(this.shellRings, rect(-p.halfWidth, p.halfWidth, p.top, p.bottom), 1, 0.012, 2, 12),
      this.panelMat
    );
  }

  /**
   * With cloth on: subdivide the loose band (waist seam y ≤ 0 → hem) so the
   * simulation has rows to bend, and remember it. Shape is unchanged.
   */
  private clothBand(rings: Ring[]): Ring[] {
    if (!this.cloth) return rings;
    const i = rings.findIndex((r) => r.y <= 0);
    if (i < 0 || i === rings.length - 1) return rings;
    this.simRings = subdivideRings(rings.slice(i), this.cloth.subdiv);
    return [...rings.slice(0, i), ...this.simRings];
  }

  /**
   * Swap the procedural shape for the real product mesh (skinned to the same
   * skeleton). The procedural meshes stay as a hidden fallback.
   */
  attachReal(real: RealGarment) {
    if (this.disposed) {
      real.dispose();
      return;
    }
    this.real?.dispose();
    if (this.real) this.root.remove(this.real.mesh);
    for (const c of this.root.children) c.visible = false;
    this.real = real;
    this.root.add(real.mesh);
    real.setColor(this.color, this.original);
  }

  /** the live garment is the real dataset mesh (not the procedural fallback) */
  get usingRealModel() {
    return !!this.real;
  }

  /** CPU ms the real mesh took last frame (0 when procedural) */
  get realGarmentMs() {
    return this.real?.lastMs ?? 0;
  }

  private real: RealGarment | null = null;

  dispose() {
    this.real?.dispose();
    if (this.real) this.root.remove(this.real.mesh);
    this.real = null;
    this.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    this.disposed = true;
    this.relief.dispose();
    this.loaded.forEach((t) => t.dispose());
    [this.fabric, this.limbFabric, this.trim, this.light, this.hardware, this.panelMat, this.skin].forEach((m) =>
      m.dispose()
    );
  }

  // ── Building blocks ─────────────────────────────────────────────────────────

  private add(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = this.torso) {
    const mesh = new THREE.Mesh(geo, mat);
    parent.add(mesh);
    return mesh;
  }

  /**
   * One skinned tube over a 2-bone chain; vertices are written in world space.
   * `reach` (0–1) ends the tube part-way down the FIRST bone instead — short
   * sleeves / shorts legs, which stay straight and never cross the elbow / knee.
   */
  private addLimb(
    mat: THREE.Material,
    chain: [JointName, JointName, JointName],
    radii: [number, number, number],
    endFrac = 1,
    overlap = 0,
    reach?: number
  ) {
    const flex = new FlexLimb(radii, endFrac, overlap);
    const mesh = this.add(flex.geometry, mat, this.root);
    mesh.frustumCulled = false; // geometry moves every frame
    this.limbs.push({ mesh, flex, chain, reach });
  }

  private addShortSleeves(rShoulder: number, rHem: number, reach: number) {
    for (const s of ['L', 'R'] as const) {
      const sh = `shoulder${s}` as JointName;
      const chain: [JointName, JointName, JointName] = [sh, `elbow${s}`, `wrist${s}`];
      this.addLimb(this.limbFabric, chain, [rShoulder, (rShoulder + rHem) / 2, rHem], 1, 0.06, reach);
      this.addCap(this.limbFabric, sh, rShoulder);
    }
  }

  /** Shoulder straps over the top ring (dresses, tank tops). */
  private addStraps(top: Ring, x: number, r: number) {
    for (const s of [1, -1] as const) {
      const front = ringPoint(top, 0).setX(s * x);
      const back = ringPoint(top, Math.PI).setX(s * x);
      const over = new THREE.Vector3(s * x, 1.02, 0);
      const curve = new THREE.CatmullRomCurve3([front.clone().setZ(front.z * 0.9), over, back.clone().setZ(back.z * 0.9)]);
      this.add(new THREE.TubeGeometry(curve, 24, r, 8, false), this.trim);
    }
  }

  /** Waistband for bottoms / skirts. */
  private addWaistband(e: number) {
    this.add(
      ringStack([
        { y: 0.255, a: 0.39 * e, b: 0.24 * e },
        { y: 0.14, a: 0.4 * e, b: 0.245 * e },
      ]),
      this.trim
    );
  }

  private addCap(mat: THREE.Material, joint: JointName, r: number) {
    const mesh = this.add(new THREE.SphereGeometry(r, 20, 14), mat, this.root);
    this.caps.push({ mesh, joint });
  }

  private addButton(x: number, y: number, rings: Ring[], radius = 0.02) {
    const p = profileAt(rings, y);
    const z = p.b * Math.sqrt(Math.max(0, 1 - (x / p.a) * (x / p.a)));
    const m = this.add(new THREE.SphereGeometry(radius, 12, 10), this.hardware);
    m.position.set(x, y, z + 0.014);
    m.scale.z = 0.6;
  }

  private addSleeves(rShoulder: number, rElbow: number, rCuff: number, cuffFrac: number) {
    for (const s of ['L', 'R'] as const) {
      const sh = `shoulder${s}` as JointName;
      const el = `elbow${s}` as JointName;
      const wr = `wrist${s}` as JointName;
      // overlap sinks the sleeve head into the shoulder cap → no gap at the seam
      this.addLimb(this.limbFabric, [sh, el, wr], [rShoulder, rElbow, rCuff], cuffFrac, 0.06);
      this.addCap(this.limbFabric, sh, rShoulder);
    }
  }

  private addLegs(rThigh: number, rKnee: number, rAnkle: number, mat: THREE.Material, reach?: number) {
    for (const s of ['L', 'R'] as const) {
      const hip = `hip${s}` as JointName;
      const knee = `knee${s}` as JointName;
      const ankle = `ankle${s}` as JointName;
      // overlap starts the leg inside the trouser seat so the crotch stays closed
      this.addLimb(mat, [hip, knee, ankle], [rThigh, rKnee, rAnkle], 1.03, 0.12, reach);
    }
  }

  // ── Mannequin ───────────────────────────────────────────────────────────────

  private buildMannequin() {
    const rings: Ring[] = [
      { y: 1.02, a: 0.43, b: 0.17 },
      { y: 0.84, a: 0.4, b: 0.21 },
      { y: 0.6, a: 0.37, b: 0.22 },
      { y: 0.38, a: 0.31, b: 0.18 },
      { y: 0, a: 0.36, b: 0.21 },
      { y: -0.15, a: 0.35, b: 0.2 },
    ];
    this.add(ringStack(rings), this.skin);

    const head = this.add(new THREE.SphereGeometry(0.2, 28, 20), this.skin);
    head.position.set(0, 1.4, 0.01);
    head.scale.set(0.9, 1.1, 1);
    const neck = this.add(new THREE.CylinderGeometry(0.07, 0.085, 0.25, 16), this.skin);
    neck.position.set(0, 1.12, 0);

    for (const s of ['L', 'R'] as const) {
      const sh = `shoulder${s}` as JointName;
      const el = `elbow${s}` as JointName;
      const wr = `wrist${s}` as JointName;
      const hip = `hip${s}` as JointName;
      const knee = `knee${s}` as JointName;
      const ankle = `ankle${s}` as JointName;
      this.addLimb(this.skin, [sh, el, wr], [0.09, 0.07, 0.05]);
      this.addCap(this.skin, sh, 0.09);
      this.addCap(this.skin, wr, 0.05);
      this.addLimb(this.skin, [hip, knee, ankle], [0.17, 0.115, 0.075], 1, 0.08);
      this.addCap(this.skin, ankle, 0.075);
    }
  }

  // ── Garments ────────────────────────────────────────────────────────────────

  private buildBlazer() {
    const e = this.spec.ease;
    const rings: Ring[] = this.clothBand([
      { y: 1.09, a: 0.17, b: 0.15, dyFront: 0.22 },
      { y: 1.0, a: 0.5 * e, b: 0.21 * e, dyFront: 0.14 },
      { y: 0.84, a: 0.47 * e, b: 0.26 * e },
      { y: 0.6, a: 0.45 * e, b: 0.275 * e },
      { y: 0.38, a: 0.4 * e, b: 0.245 * e },
      { y: 0.0, a: 0.43 * e, b: 0.265 * e },
      { y: -0.28, a: 0.44 * e, b: 0.265 * e },
    ]);
    this.addShell(rings);
    this.add(ringTube(rings[0], 0.04, 0.01), this.light); // collar
    this.addSleeves(0.165 * e, 0.125 * e, 0.105 * e, 0.78);

    for (const s of [1, -1] as const) {
      // lapels
      this.add(
        surfacePatch(
          rings,
          quad([s * 0.15, 1.0], [s * 0.27, 0.88], [s * 0.015, 0.5], [s * 0.015, 0.86]),
          1,
          0.014
        ),
        this.light
      );
      // flap pockets
      this.add(surfacePatch(rings, rect(s * 0.1, s * 0.32, 0.07, -0.01), 1, 0.01, 4, 2), this.trim);
    }
    this.addButton(0.0, 0.5, rings, 0.024);
    this.addButton(0.0, 0.3, rings, 0.024);
    // back centre seam
    this.add(surfacePatch(rings, rect(-0.006, 0.006, 1.0, -0.27), -1, 0.008, 1, 12), this.trim);
  }

  private buildOvershirt() {
    const e = this.spec.ease;
    const rings: Ring[] = this.clothBand([
      { y: 1.09, a: 0.18, b: 0.16, dyFront: 0.1 },
      { y: 1.0, a: 0.56 * e, b: 0.24 * e, dyFront: 0.06 },
      { y: 0.84, a: 0.54 * e, b: 0.31 * e },
      { y: 0.55, a: 0.53 * e, b: 0.32 * e },
      { y: 0.3, a: 0.52 * e, b: 0.31 * e },
      { y: 0.0, a: 0.52 * e, b: 0.31 * e },
      { y: -0.3, a: 0.52 * e, b: 0.31 * e },
    ]);
    this.addShell(rings);
    this.add(ringTube(rings[0], 0.035, 0.015), this.fabric); // collar
    this.addSleeves(0.19 * e, 0.16 * e, 0.15 * e, 0.72);

    // placket + buttons
    this.add(surfacePatch(rings, rect(-0.045, 0.045, 0.93, -0.29), 1, 0.01, 2, 12), this.trim);
    [0.78, 0.56, 0.34, 0.12, -0.1].forEach((y) => this.addButton(0, y, rings, 0.02));
    // chest pockets
    for (const s of [1, -1] as const) {
      this.add(surfacePatch(rings, rect(s * 0.14, s * 0.34, 0.62, 0.4), 1, 0.01, 4, 4), this.trim);
    }
    this.add(surfacePatch(rings, rect(-0.006, 0.006, 1.0, -0.29), -1, 0.008, 1, 12), this.trim);
  }

  private buildTrousers(wide: boolean, short = false) {
    const e = this.spec.ease;
    const rings: Ring[] = [
      { y: 0.25, a: 0.385 * e, b: 0.235 * e },
      { y: 0.15, a: 0.395 * e, b: 0.24 * e },
      { y: 0.0, a: 0.435 * e, b: 0.265 * e },
      { y: -0.28, a: 0.42 * e, b: 0.255 * e },
    ];
    this.addShell(rings);
    this.addWaistband(e);

    // shorts: straight, slightly flared legs ending mid-thigh (never cross the knee)
    if (short) this.addLegs(0.235 * e, 0.24 * e, 0.245 * e, this.limbFabric, 0.55);
    else if (wide) this.addLegs(0.25 * e, 0.27 * e, 0.34 * e, this.limbFabric);
    else this.addLegs(0.22 * e, 0.17 * e, 0.14 * e, this.limbFabric);

    // fly + button + back pockets
    this.add(surfacePatch(rings, rect(-0.012, 0.012, 0.24, -0.15), 1, 0.008, 1, 8), this.trim);
    this.addButton(0, 0.2, rings, 0.022);
    for (const s of [1, -1] as const) {
      this.add(surfacePatch(rings, rect(s * 0.07, s * 0.27, 0.06, -0.12), -1, 0.01, 4, 3), this.trim);
    }
  }

  private buildDress(wrap: boolean) {
    const e = this.spec.ease;
    const bodice: Ring[] = wrap
      ? [
          { y: 0.92, a: 0.38 * e, b: 0.21 * e, dyFront: 0.14, dyBack: 0.04 },
          { y: 0.7, a: 0.42 * e, b: 0.26 * e },
          { y: 0.4, a: 0.355 * e, b: 0.215 * e },
          { y: 0.0, a: 0.44 * e, b: 0.27 * e },
        ]
      : [
          { y: 0.82, a: 0.4 * e, b: 0.215 * e, dyFront: 0.06, dyBack: 0.12 },
          { y: 0.7, a: 0.425 * e, b: 0.255 * e },
          { y: 0.38, a: 0.36 * e, b: 0.22 * e },
          { y: 0.0, a: 0.44 * e, b: 0.265 * e },
        ];
    const skirt: Ring[] = wrap
      ? [
          { y: -0.5, a: 0.5 * e, b: 0.32 * e },
          { y: -0.85, a: 0.56 * e, b: 0.4 * e },
          { y: -1.15, a: 0.61 * e, b: 0.46 * e },
        ]
      : [
          { y: -0.55, a: 0.52 * e, b: 0.34 * e },
          { y: -1.05, a: 0.6 * e, b: 0.43 * e },
          { y: -1.6, a: 0.7 * e, b: 0.53 * e },
        ];
    const rings = this.clothBand([...bodice, ...skirt]);
    this.addShell(rings);

    this.addStraps(bodice[0], 0.2, wrap ? 0.04 : 0.012);

    if (wrap) {
      // wrap-over flap + sash + bow
      this.add(
        surfacePatch(rings, quad([-0.2, 0.8], [0.02, 0.8], [0.24, 0.42], [0.02, 0.4]), 1, 0.014),
        this.trim
      );
      this.add(ringTube({ y: 0.4, a: 0.36 * e, b: 0.22 * e }, 0.022, 0), this.trim);
      const bow = this.add(new THREE.BoxGeometry(0.1, 0.05, 0.03), this.trim);
      bow.position.set(0.2, 0.38, 0.235 * e);
      bow.rotation.z = 0.4;
      const bow2 = this.add(new THREE.BoxGeometry(0.1, 0.05, 0.03), this.trim);
      bow2.position.set(0.28, 0.35, 0.225 * e);
      bow2.rotation.z = -0.4;
    }
  }

  // ── Tops ────────────────────────────────────────────────────────────────────

  /** Kaos: crew neck, boxy jersey body, short sleeves, loose hem (cloth). */
  private buildTshirt() {
    const e = this.spec.ease;
    const rings: Ring[] = this.clothBand([
      { y: 1.09, a: 0.16, b: 0.15, dyFront: 0.05 },
      { y: 1.0, a: 0.52 * e, b: 0.22 * e, dyFront: 0.03 },
      { y: 0.84, a: 0.5 * e, b: 0.28 * e },
      { y: 0.55, a: 0.48 * e, b: 0.29 * e },
      { y: 0.3, a: 0.47 * e, b: 0.28 * e },
      { y: 0.0, a: 0.48 * e, b: 0.29 * e },
      { y: -0.18, a: 0.49 * e, b: 0.29 * e },
    ]);
    this.addShell(rings);
    this.add(ringTube(rings[0], 0.025, 0.005), this.trim); // rib neckband
    this.add(ringTube(rings[rings.length - 1], 0.012, 0.01), this.fabric); // hem stitch
    this.addShortSleeves(0.19 * e, 0.175 * e, 0.45);
  }

  /** Kemeja: point collar, placket, tapered waist, long sleeves, curved shirttail (cloth). */
  private buildShirt() {
    const e = this.spec.ease;
    const rings: Ring[] = this.clothBand([
      { y: 1.1, a: 0.15, b: 0.14, dyFront: 0.08 },
      { y: 1.0, a: 0.49 * e, b: 0.21 * e, dyFront: 0.05 },
      { y: 0.84, a: 0.46 * e, b: 0.26 * e },
      { y: 0.55, a: 0.44 * e, b: 0.27 * e },
      { y: 0.32, a: 0.41 * e, b: 0.25 * e },
      { y: 0.0, a: 0.44 * e, b: 0.27 * e },
      // shirttail: centre front / back lower than the side seams
      { y: -0.24, a: 0.45 * e, b: 0.27 * e, dyFront: 0.08, dyBack: 0.08 },
    ]);
    this.addShell(rings);
    this.add(ringTube(rings[0], 0.03, 0.02), this.light); // collar stand
    for (const s of [1, -1] as const) {
      // collar points
      this.add(surfacePatch(rings, quad([s * 0.02, 1.05], [s * 0.17, 1.0], [s * 0.12, 0.89], [s * 0.02, 0.97]), 1, 0.016, 4, 4), this.light);
    }
    this.add(surfacePatch(rings, rect(-0.035, 0.035, 0.98, -0.3), 1, 0.01, 2, 12), this.trim); // placket
    [0.86, 0.66, 0.46, 0.26, 0.06, -0.14].forEach((y) => this.addButton(0, y, rings, 0.016));
    this.add(surfacePatch(rings, rect(-0.42, 0.42, 0.87, 0.85), -1, 0.008, 8, 1), this.trim); // back yoke seam
    this.addSleeves(0.165 * e, 0.13 * e, 0.11 * e, 0.92);
  }

  /** Jaket (bomber): padded body gathered into a rib hem, rib collar, zip, long sleeves to rib cuffs. Rigging only (elastic hem). */
  private buildJacket() {
    const e = this.spec.ease;
    const rings: Ring[] = [
      { y: 1.1, a: 0.17, b: 0.16, dyFront: 0.04 },
      { y: 1.0, a: 0.55 * e, b: 0.25 * e, dyFront: 0.02 },
      { y: 0.84, a: 0.53 * e, b: 0.32 * e },
      { y: 0.55, a: 0.52 * e, b: 0.33 * e },
      { y: 0.25, a: 0.5 * e, b: 0.32 * e },
      { y: 0.08, a: 0.46 * e, b: 0.29 * e },
      { y: -0.05, a: 0.43 * e, b: 0.27 * e },
    ];
    this.addShell(rings);
    this.add(ringStack([{ y: 1.17, a: 0.165, b: 0.155 }, { y: 1.08, a: 0.18, b: 0.17 }]), this.trim); // rib collar
    this.add(ringStack([{ y: 0.09, a: 0.465 * e, b: 0.295 * e }, { y: -0.06, a: 0.435 * e, b: 0.275 * e }]), this.trim); // rib hem
    this.add(surfacePatch(rings, rect(-0.012, 0.012, 1.08, -0.05), 1, 0.012, 1, 12), this.light); // zip
    this.addButton(0, 0.98, rings, 0.022); // zip pull
    for (const s of [1, -1] as const) {
      // slanted welt pockets
      this.add(surfacePatch(rings, quad([s * 0.16, 0.42], [s * 0.2, 0.44], [s * 0.3, 0.2], [s * 0.26, 0.18]), 1, 0.012, 2, 4), this.trim);
    }
    // padded sleeves narrowing into rib cuffs at the wrist
    this.addSleeves(0.2 * e, 0.17 * e, 0.105 * e, 0.95);
  }

  /** Tank top: no sleeves, deep arm holes, straps over the shoulders, loose hem (cloth). */
  private buildTank() {
    const e = this.spec.ease;
    const rings: Ring[] = this.clothBand([
      { y: 0.92, a: 0.36 * e, b: 0.21 * e, dyFront: 0.1, dyBack: 0.06 },
      { y: 0.75, a: 0.42 * e, b: 0.26 * e },
      { y: 0.5, a: 0.42 * e, b: 0.26 * e },
      { y: 0.3, a: 0.4 * e, b: 0.25 * e },
      { y: 0.0, a: 0.44 * e, b: 0.27 * e },
      { y: -0.15, a: 0.45 * e, b: 0.27 * e },
    ]);
    this.addShell(rings);
    this.add(ringTube(rings[0], 0.012, 0), this.trim); // bound neckline
    this.addStraps(rings[0], 0.2, 0.035);
  }

  // ── Skirts ──────────────────────────────────────────────────────────────────

  /** Rok: waistband, fitted over the hip, A-line to the hem; the whole skirt below the hip is cloth. */
  private buildSkirt(hem: number) {
    const e = this.spec.ease;
    const flare = Math.abs(hem);
    const rings: Ring[] = this.clothBand([
      { y: 0.25, a: 0.385 * e, b: 0.235 * e },
      { y: 0.12, a: 0.41 * e, b: 0.25 * e },
      { y: 0.0, a: 0.45 * e, b: 0.275 * e },
      { y: hem * 0.5, a: (0.47 + 0.05 * flare) * e, b: (0.3 + 0.05 * flare) * e },
      { y: hem, a: (0.47 + 0.12 * flare) * e, b: (0.3 + 0.11 * flare) * e },
    ]);
    this.addShell(rings);
    this.addWaistband(e);
    this.add(surfacePatch(rings, rect(-0.006, 0.006, 0.14, -0.2), -1, 0.008, 1, 6), this.trim); // back zip
    this.addButton(0, 0.2, rings, 0.018);
  }

  // ── One-piece ───────────────────────────────────────────────────────────────

  /** Jumpsuit / romper: one shell from neck to crotch, belted waist, short sleeves, full or short legs. Rigging only. */
  private buildJumpsuit(romper: boolean) {
    const e = this.spec.ease;
    const rings: Ring[] = [
      { y: 1.09, a: 0.17, b: 0.15, dyFront: 0.12 },
      { y: 1.0, a: 0.5 * e, b: 0.22 * e, dyFront: 0.08 },
      { y: 0.84, a: 0.47 * e, b: 0.27 * e },
      { y: 0.55, a: 0.45 * e, b: 0.28 * e },
      { y: 0.34, a: 0.41 * e, b: 0.26 * e },
      { y: 0.15, a: 0.42 * e, b: 0.26 * e },
      { y: 0.0, a: 0.45 * e, b: 0.275 * e },
      { y: -0.28, a: 0.43 * e, b: 0.26 * e },
    ];
    this.addShell(rings);
    this.add(ringTube(rings[0], 0.02, 0.005), this.trim); // neckline
    this.add(ringTube({ y: 0.34, a: 0.415 * e, b: 0.265 * e }, 0.025, 0), this.trim); // belt
    this.add(surfacePatch(rings, rect(-0.03, 0.03, 0.95, 0.38), 1, 0.01, 2, 8), this.trim); // placket
    [0.82, 0.66, 0.5].forEach((y) => this.addButton(0, y, rings, 0.016));
    this.addShortSleeves(0.18 * e, 0.17 * e, 0.4);
    if (romper) this.addLegs(0.24 * e, 0.245 * e, 0.25 * e, this.limbFabric, 0.4);
    else this.addLegs(0.23 * e, 0.2 * e, 0.19 * e, this.limbFabric);
  }
}

