/**
 * V-FIT Dataset Manifest
 * Hanya berisi model 3D yang BENAR-BENAR ADA di /public/dataset/
 *
 * Aturan mapping:
 *   - path  → relatif dari /public  (URL untuk browser)
 *   - mtl   → opsional, hanya untuk OBJ
 *   - format → 'glb' | 'obj' | 'fbx'
 */

export type ModelFormat = 'glb' | 'obj' | 'fbx';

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
  /** Format file */
  format: ModelFormat;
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
    fileSize: 24_056_537,
    keepOriginalMaterials: true,
  },
  {
    id: 'dragon-001',
    name: 'Dragon New Year Look',
    category: 'dress',
    path: '/dataset/dragon-001/model.obj',
    mtlPath: '/dataset/dragon-001/model.mtl',
    format: 'obj',
    description:
      'Outfit Chinese New Year dengan detail naga. Diekspor dari Style3D dengan tekstur lengkap (diffuse, normal, roughness, metal).',
    fileSize: 203_951_750,
    keepOriginalMaterials: true,
  },
  {
    id: 'outfit-001',
    name: 'Orange Outfit Variant A',
    category: 'outerwear',
    path: '/dataset/outfit-001/model.obj',
    mtlPath: '/dataset/outfit-001/model.mtl',
    format: 'obj',
    description:
      'Outfit lengkap varian A dari CLO Virtual Fashion dengan material Sherpa fleece dan fabric detail.',
    fileSize: 190_131_449,
    keepOriginalMaterials: true,
  },
  {
    id: 'outfit-002',
    name: 'Orange Outfit Variant B',
    category: 'outerwear',
    path: '/dataset/outfit-002/model.obj',
    mtlPath: '/dataset/outfit-002/model.mtl',
    format: 'obj',
    description:
      'Outfit lengkap varian B dari CLO Virtual Fashion dengan material Sherpa fleece dan fabric detail.',
    fileSize: 190_131_449,
    keepOriginalMaterials: true,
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
  },
];

export function getModelById(id: string): DatasetModel | undefined {
  return datasetModels.find((m) => m.id === id);
}

export function getModelsByCategory(category: DatasetModel['category']): DatasetModel[] {
  return datasetModels.filter((m) => m.category === category);
}
