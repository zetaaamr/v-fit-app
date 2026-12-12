/**
 * V-FIT Dataset Manifest
 * Hanya berisi model 3D yang BENAR-BENAR ADA di /public/dataset/
 *
 * Aturan mapping:
 *   - path  → relatif dari /public  (URL untuk browser)
 *   - mtl   → opsional, hanya untuk OBJ
 *   - format → 'glb' | 'obj' | 'fbx'
 */

import type { GlassesRig } from '@/lib/tryon3d/face-solver';

export type ModelFormat = 'glb' | 'gltf' | 'obj' | 'fbx';

export interface DatasetModel {
  /** ID unik model */
  id: string;
  /** Nama display */
  name: string;
  /** Kategori fashion */
  category: 'dress' | 'top' | 'bottom' | 'outerwear' | 'accessory';
  /** Path URL ke file utama (dari /public) */
  path: string;
  /** Path URL ke .mtl (hanya OBJ) */
  mtlPath?: string;
  /** Peta PBR yang tidak didukung langsung oleh format MTL. */
  textureMaps?: {
    roughness?: string;
    metalness?: string;
  };
  /**
   * Kain seragam: satu potongan kecil dari tekstur atlas, diulang lewat UV model
   * (sama kerapatan teksel) dan diwarnai dengan warna produk. Menggantikan
   * MTL + peta 4096² sehingga loading jauh lebih ringan.
   */
  fabricTile?: {
    map: string;
    normal?: string;
    /** pengulangan di UV 0..1 = ukuran atlas / ukuran tile */
    repeat: number;
    roughness?: number;
    /** map berwarna (bukan luminance): tampil apa adanya, UV glTF, tidak diwarnai swatch */
    colored?: boolean;
  };
  /** Format file */
  format: ModelFormat;
  /**
   * Model asli untuk webcam live: mesh dataset disederhanakan + di-skin ke
   * skeleton V-FIT (scripts/build-live-garment.ts → `out`). `joints` = posisi
   * sendi avatar tempat baju dimodelkan, dalam satuan file (dibaca dari render
   * depan/samping); `drop` = material non-baju (mis. avatar).
   */
  liveRig?: {
    out: string;
    joints: Record<
      | 'shoulderL' | 'shoulderR' | 'elbowL' | 'elbowR' | 'wristL' | 'wristR'
      | 'hipL' | 'hipR' | 'kneeL' | 'kneeR' | 'ankleL' | 'ankleR',
      [number, number, number]
    >;
    drop?: string[];
    /** celana: setiap panel ikut tulang paha/betis sisinya + collision kaki */
    legwear?: boolean;
    /** lengan & badan satu mesh: garis lubang lengan [y, |x|], dari atas ke bawah */
    sleeveSplit?: [number, number][];
    /** target vertex count after simplification */
    targetVertices?: number;
  };
  /** Aksesori wajah (kacamata): titik jangkar model, dipasang lewat landmark wajah */
  faceRig?: GlassesRig;
  /** Deskripsi singkat */
  description?: string;
  /** Ukuran file dalam bytes (untuk info) */
  fileSize?: number;
  /**
   * Jika true, jangan ganti material wireframe — tampilkan warna asli dari file.
   * Default: false (ganti wireframe colors dengan fabric uniform).
   */
  keepOriginalMaterials?: boolean;
}

/**
 * Dataset aktual V-FIT — semua model yang ada di /public/dataset/
 */
export const datasetModels: DatasetModel[] = [
  {
    id: 'dress-001',
    name: 'Suit with Corset',
    category: 'dress',
    path: '/dataset/dress-001/model.obj',
    mtlPath: '/dataset/dress-001/model.mtl',
    format: 'obj',
    description:
      'Gaun formal multi-piece dengan detail korset dan rok. Diekspor dari 3ds Max — warna asli multi-color dari material wireframe.',
    fileSize: 23_444_250,
    keepOriginalMaterials: true,
    // Avatar 3ds Max (cm), pose A, menghadap +Z; +X = kiri pemakai.
    liveRig: {
      out: '/dataset/dress-001/live.vfg',
      drop: ['wire_204204204'], // avatar abu-abu, bukan baju
      joints: {
        shoulderL: [17, 149, 0], shoulderR: [-17, 149, 0],
        elbowL: [31, 130, 2], elbowR: [-31, 130, 2],
        wristL: [47, 117, 5], wristR: [-47, 117, 5],
        hipL: [9, 92, 0], hipR: [-9, 92, 0],
        kneeL: [12, 50, 0], kneeR: [-12, 50, 0],
        ankleL: [20, 9, 0], ankleR: [-20, 9, 0],
      },
    },
  },
  {
    id: 'dragon-001',
    name: 'Dragon New Year Look',
    category: 'dress',
    path: '/dataset/dragon-001/model.obj',
    // Seluruh model memakai satu kain bouclé (FABRIC_1_FRONT_2418). Tile 512 px
    // dipotong 1:1 dari uniformDiffuse/uniformNormal 4096² → repeat 8 = kerapatan
    // teksel sama, tapi 0,8 MB alih-alih ±30 MB PNG. Roughness = MTL Pr 0,51
    // (peta roughness 255 × 0,51), metalness 0 (peta metal hitam).
    fabricTile: {
      map: '/dataset/dragon-001/tile-diffuse.jpg',
      normal: '/dataset/dragon-001/tile-normal.png',
      repeat: 8,
      roughness: 0.51,
    },
    format: 'obj',
    description:
      'Outfit Chinese New Year dengan material merah polos.',
    fileSize: 6_857_596,
    // Avatar CLO (mm), tanpa lengan di file → sendi lengan hanya perkiraan pose A.
    liveRig: {
      out: '/dataset/dragon-001/live.vfg',
      joints: {
        shoulderL: [175, 1443, 0], shoulderR: [-175, 1443, 0],
        elbowL: [290, 1200, 0], elbowR: [-290, 1200, 0],
        wristL: [370, 980, 20], wristR: [-370, 980, 20],
        hipL: [90, 915, 0], hipR: [-90, 915, 0],
        kneeL: [95, 490, 0], kneeR: [-95, 490, 0],
        ankleL: [95, 80, 0], ankleR: [-95, 80, 0],
      },
    },
  },
  {
    id: 'trouser-001',
    name: "Women's Wide Leg Trouser",
    category: 'bottom',
    // model.glb dari DATASET/trouser-001 (scripts/convert-textured-glb.mjs), avatar dibuang
    path: '/dataset/trouser-001/model.glb',
    // kain asli CLO: rajut bergaris + normal map rajut (UV model, berulang)
    fabricTile: {
      map: '/dataset/trouser-001/stripes.jpg',
      normal: '/dataset/trouser-001/knit-normal.jpg',
      repeat: 1,
      roughness: 0.85,
      colored: true,
    },
    format: 'glb',
    description: 'Celana wide leg rajut bergaris dengan pinggang serut, dari CLO Virtual Fashion.',
    fileSize: 15_168_472,
    keepOriginalMaterials: true,
    // Avatar CLO "Mara" ada di OBJ (mm): sendi diukur dari penampang lengan/kakinya.
    liveRig: {
      out: '/dataset/trouser-001/live.vfg',
      drop: ['motif', 'stitch'], // jahitan & bordir transparan: terlalu kecil untuk webcam
      legwear: true,
      joints: {
        shoulderL: [165, 1440, -15], shoulderR: [-165, 1440, -15],
        elbowL: [255, 1180, -30], elbowR: [-255, 1180, -30],
        wristL: [378, 940, 15], wristR: [-378, 940, 15],
        hipL: [92, 905, -15], hipR: [-92, 905, -15],
        kneeL: [89, 500, -25], kneeR: [-89, 500, -25],
        ankleL: [95, 85, -38], ankleR: [-95, 85, -38],
      },
    },
  },
  {
    id: 'jacket-001',
    name: 'Leather Biker Jacket',
    category: 'outerwear',
    // model.glb dari DATASET/jacket-001 (scripts/convert-textured-glb.mjs)
    path: '/dataset/jacket-001/model.glb',
    // atlas PBR asli 2048² → 1024² (scripts/make-garment-textures.ps1)
    fabricTile: {
      map: '/dataset/jacket-001/base.png',
      normal: '/dataset/jacket-001/normal.jpg',
      repeat: 1,
      roughness: 0.55,
      colored: true,
    },
    format: 'glb',
    description: 'Jaket biker kulit full grain dengan panel quilting di bahu, siku, dan punggung.',
    fileSize: 1_453_528,
    keepOriginalMaterials: true,
    // Blender (meter), tanpa avatar: lengan = pusat penampang lengan baju, bahu =
    // puncak lengan, pinggul & kaki = proporsi avatar CLO (perkiraan).
    liveRig: {
      out: '/dataset/jacket-001/live.vfg',
      // lengan & badan satu mesh: garis lubang lengan, lalu celah di bawah ketiak
      sleeveSplit: [[1.58, 0.2], [1.32, 0.175], [1.3, 0.174], [1.25, 0.183], [1.2, 0.196], [1.15, 0.212], [1.1, 0.225], [1.0, 0.25]],
      joints: {
        shoulderL: [0.185, 1.5, -0.02], shoulderR: [-0.185, 1.5, -0.02],
        elbowL: [0.275, 1.235, -0.028], elbowR: [-0.275, 1.235, -0.028],
        wristL: [0.379, 0.97, 0.045], wristR: [-0.379, 0.97, 0.045],
        hipL: [0.095, 0.95, -0.02], hipR: [-0.095, 0.95, -0.02],
        kneeL: [0.1, 0.51, -0.02], kneeR: [-0.1, 0.51, -0.02],
        ankleL: [0.1, 0.09, -0.02], ankleR: [-0.1, 0.09, -0.02],
      },
    },
  },
  {
    id: 'accessory-001',
    name: 'Retro Sunglasses',
    category: 'accessory',
    path: '/dataset/accessory-001/model.glb',
    format: 'glb',
    description: 'Kacamata retro dengan desain klasik.',
    fileSize: 76_116,
    keepOriginalMaterials: true,
    // diukur dari mesh (menghadap +Z): belakang jembatan hidung setinggi pusat
    // lensa, lebar luar frame, dan tekukan gagang di belakang telinga
    faceRig: { bridge: [0.1332, 0.0919, 0.0747], width: 0.2007, earZ: -0.1145 },
  },
];

export function getModelById(id: string): DatasetModel | undefined {
  return datasetModels.find((m) => m.id === id);
}

export function getModelsByCategory(category: DatasetModel['category']): DatasetModel[] {
  return datasetModels.filter((m) => m.category === category);
}
