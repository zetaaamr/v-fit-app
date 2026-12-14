/* ==========================================================================
   V-FIT — Garment look (per-product visual identity)

   A product's look = its fabric (surface relief, roughness, sheen) + its
   colour layout taken from the dataset: colours per body zone (by height),
   trim (collars, straps, pockets, seams) and hardware (buttons, zips), plus
   optionally a real fabric tile cut from the dataset texture.

   Fabric reliefs are small procedural canvas tiles (bump maps), one pattern
   per fabric, so a sherpa jacket, a satin dress and a denim short no longer
   share one generic material.
   ========================================================================== */

import * as THREE from 'three';
import type { GarmentKind } from './garment-spec';

export type FabricKind =
  | 'poplin' // shirting, plain weave
  | 'twill' // suiting / chino, diagonal rib
  | 'denim'
  | 'jersey' // T-shirt knit
  | 'rib' // rib knit (tank tops)
  | 'satin'
  | 'boucle'
  | 'sherpa'
  | 'nylon'
  | 'linen';

export interface GarmentLook {
  fabric: FabricKind;
  /**
   * Body colours by height (torso units: hip line 0, shoulder line 1), top →
   * bottom; a vertex takes the first zone with y ≥ `from`. Only used for the
   * product's original colourway.
   */
  zones?: { from: number; color: string }[];
  /** collars, straps, pockets, seams */
  trim?: string;
  /** buttons, zips, buckles */
  hardware?: string;
  /** sleeves / legs, when they differ from the body */
  limbs?: string;
  /** contrasting centre-front panel (e.g. corset lacing) */
  panel?: { color: string; top: number; bottom: number; halfWidth: number };
  /** real fabric tile (from the dataset texture) */
  texture?: { map?: string; normal?: string; repeat: number; normalScale?: number };
  /** override the fabric's roughness (e.g. the dataset's PBR value) */
  roughness?: number;
}

export interface FabricPreset {
  roughness: number;
  metalness: number;
  /** cloth sheen (MeshPhysicalMaterial) — fleece, velvet, satin */
  sheen: number;
  sheenRoughness: number;
  bump: number;
  /** pattern tile repeats over the mesh UVs */
  repeat: number;
}

export const FABRICS: Record<FabricKind, FabricPreset> = {
  poplin: { roughness: 0.72, metalness: 0, sheen: 0, sheenRoughness: 1, bump: 0.35, repeat: 1 },
  twill: { roughness: 0.85, metalness: 0, sheen: 0, sheenRoughness: 1, bump: 0.7, repeat: 1 },
  denim: { roughness: 0.9, metalness: 0, sheen: 0, sheenRoughness: 1, bump: 1.0, repeat: 1 },
  jersey: { roughness: 0.93, metalness: 0, sheen: 0.2, sheenRoughness: 0.9, bump: 0.45, repeat: 1.5 },
  rib: { roughness: 0.9, metalness: 0, sheen: 0.15, sheenRoughness: 0.9, bump: 0.8, repeat: 1 },
  satin: { roughness: 0.32, metalness: 0.08, sheen: 0.6, sheenRoughness: 0.35, bump: 0.08, repeat: 1 },
  boucle: { roughness: 0.95, metalness: 0, sheen: 0.3, sheenRoughness: 0.8, bump: 1.1, repeat: 1 },
  sherpa: { roughness: 1, metalness: 0, sheen: 1, sheenRoughness: 0.6, bump: 1.6, repeat: 0.8 },
  nylon: { roughness: 0.5, metalness: 0.04, sheen: 0, sheenRoughness: 1, bump: 0.25, repeat: 1 },
  linen: { roughness: 0.88, metalness: 0, sheen: 0, sheenRoughness: 1, bump: 0.6, repeat: 1 },
};

/** Fabric when a product has no dataset look. */
export const DEFAULT_FABRIC: Record<GarmentKind, FabricKind> = {
  blazer: 'twill',
  overshirt: 'twill',
  tshirt: 'jersey',
  shirt: 'poplin',
  jacket: 'nylon',
  tank: 'rib',
  trousers: 'twill',
  wideLeg: 'linen',
  shorts: 'denim',
  skirt: 'twill',
  slipDress: 'satin',
  wrapDress: 'jersey',
  jumpsuit: 'twill',
  romper: 'poplin',
};

/** Colour of the zone a vertex at height y belongs to (null = no zones). */
export function zoneColor(look: GarmentLook | undefined, y: number): string | null {
  if (!look?.zones?.length) return null;
  for (const z of look.zones) if (y >= z.from) return z.color;
  return look.zones[look.zones.length - 1].color;
}

// ── procedural relief tiles ─────────────────────────────────────────────────

const TILE = 128;

/** Deterministic PRNG so every load draws the same pattern. */
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function draw(fabric: FabricKind, g: CanvasRenderingContext2D) {
  const r = rng(fabric.length * 7919);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, TILE, TILE);
  const line = (x0: number, y0: number, x1: number, y1: number, c: string, w = 1) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  };
  switch (fabric) {
    case 'poplin':
    case 'linen':
      // plain weave; linen gets irregular slubs
      for (let i = 0; i < TILE; i += 2) {
        g.fillStyle = i % 4 === 0 ? '#9a9a9a' : '#6e6e6e';
        g.fillRect(i, 0, 1, TILE);
        g.fillStyle = i % 4 === 0 ? '#707070' : '#9c9c9c';
        g.fillRect(0, i, TILE, 1);
      }
      if (fabric === 'linen') {
        for (let k = 0; k < 40; k++) {
          const y = Math.floor(r() * TILE);
          g.fillStyle = r() > 0.5 ? '#b0b0b0' : '#5a5a5a';
          g.fillRect(Math.floor(r() * TILE), y, 8 + r() * 24, 1);
        }
      }
      break;
    case 'twill':
    case 'denim': {
      const step = fabric === 'denim' ? 4 : 3;
      for (let k = -TILE; k < TILE * 2; k += step) line(k, 0, k + TILE, TILE, '#a8a8a8', fabric === 'denim' ? 2 : 1.2);
      if (fabric === 'denim') {
        for (let k = 0; k < 200; k++) {
          g.fillStyle = `rgba(255,255,255,${0.1 + r() * 0.2})`;
          g.fillRect(r() * TILE, r() * TILE, 1, 3 + r() * 4);
        }
      }
      break;
    }
    case 'jersey':
    case 'rib': {
      // knit: columns of V stitches (rib = deep wale grooves)
      const cw = fabric === 'rib' ? 8 : 4;
      for (let x = 0; x < TILE; x += cw) {
        if (fabric === 'rib') {
          g.fillStyle = '#4a4a4a';
          g.fillRect(x, 0, 2, TILE);
        }
        for (let y = 0; y < TILE; y += cw) {
          line(x, y, x + cw / 2, y + cw, '#b4b4b4', 1);
          line(x + cw, y, x + cw / 2, y + cw, '#b4b4b4', 1);
        }
      }
      break;
    }
    case 'satin':
      // long floats: soft horizontal streaks
      for (let y = 0; y < TILE; y++) {
        g.fillStyle = `rgba(255,255,255,${0.04 + r() * 0.08})`;
        g.fillRect(0, y, TILE, 1);
      }
      break;
    case 'boucle':
    case 'sherpa': {
      // loops / curly clumps
      const n = fabric === 'sherpa' ? 140 : 260;
      for (let k = 0; k < n; k++) {
        const x = r() * TILE;
        const y = r() * TILE;
        const rad = fabric === 'sherpa' ? 3 + r() * 5 : 1.5 + r() * 2.5;
        for (const [dx, dy] of [[0, 0], [TILE, 0], [-TILE, 0], [0, TILE], [0, -TILE]]) {
          const grad = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
          grad.addColorStop(0, '#e0e0e0');
          grad.addColorStop(1, 'rgba(60,60,60,0)');
          g.fillStyle = grad;
          g.beginPath();
          g.arc(x + dx, y + dy, rad, 0, Math.PI * 2);
          g.fill();
        }
      }
      break;
    }
    case 'nylon':
      // ripstop grid
      for (let k = 0; k < TILE; k += 16) {
        line(k, 0, k, TILE, '#a0a0a0', 1.5);
        line(0, k, TILE, k, '#a0a0a0', 1.5);
      }
      break;
  }
}

/** Relief (bump) tile for a fabric; a flat 1×1 texture where there is no DOM. */
export function makeFabricTexture(fabric: FabricKind): THREE.Texture {
  let t: THREE.Texture;
  if (typeof document === 'undefined') {
    t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  } else {
    const c = document.createElement('canvas');
    c.width = TILE;
    c.height = TILE;
    const g = c.getContext('2d');
    if (g) draw(fabric, g);
    t = new THREE.CanvasTexture(c);
  }
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  const rep = FABRICS[fabric].repeat;
  t.repeat.set(rep, rep);
  t.needsUpdate = true;
  return t;
}
