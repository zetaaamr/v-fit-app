'use client';

/**
 * V-FIT — Garment3DViewer
 * Wrapper tipis di atas Universal3DViewer.
 * Memetakan product.id → DatasetModel, lalu render Universal3DViewer.
 * Jika tidak ada model di dataset → tampilkan placeholder bersih.
 */

import React from 'react';
import dynamic from 'next/dynamic';
import type { Product } from '@/types';
import type { ClothingSize } from '@/types';
import type { DatasetModel } from '@/data/dataset';
import type { Universal3DViewerProps } from './Universal3DViewer';
import styles from './Garment3DViewer.module.css';

// next/dynamic dengan ssr:false — WAJIB untuk Three.js / R3F agar tidak crash di server
const Universal3DViewer = dynamic<Universal3DViewerProps>(
  () => import('./Universal3DViewer').then((m) => m.Universal3DViewer),
  {
    ssr: false,
    loading: () => (
      <div className={styles.host}>
        <div className={styles.placeholder}>
          <div className={styles.spinner} aria-label="Memuat model 3D" />
        </div>
      </div>
    ),
  }
);

/* ── Dataset mapping: product.id → DatasetModel ── */
const MODEL_MAP: Record<string, DatasetModel> = {
  'dress-001': {
    id: 'dress-001',
    name: 'Suit with Corset',
    category: 'dress',
    path: '/dataset/dress-001/model.obj',
    mtlPath: '/dataset/dress-001/model.mtl',
    format: 'obj',
    keepOriginalMaterials: true,
  },
  'dragon-001': {
    id: 'dragon-001',
    name: 'Dragon New Year Look',
    category: 'dress',
    path: '/dataset/dragon-001/model.obj',
    mtlPath: '/dataset/dragon-001/model.mtl',
    format: 'obj',
    keepOriginalMaterials: true,
  },
  'outfit-001': {
    id: 'outfit-001',
    name: 'Sherpa Fleece Outfit A',
    category: 'outerwear',
    path: '/dataset/outfit-001/model.obj',
    mtlPath: '/dataset/outfit-001/model.mtl',
    format: 'obj',
    keepOriginalMaterials: true,
  },
  'outfit-002': {
    id: 'outfit-002',
    name: 'Sherpa Fleece Outfit B',
    category: 'outerwear',
    path: '/dataset/outfit-002/model.obj',
    mtlPath: '/dataset/outfit-002/model.mtl',
    format: 'obj',
    keepOriginalMaterials: true,
  },
  'accessory-001': {
    id: 'accessory-001',
    name: 'Retro Sunglasses',
    category: 'accessory',
    path: '/dataset/accessory-001/model.glb',
    format: 'glb',
    keepOriginalMaterials: true,
  },
};

export interface Garment3DViewerProps {
  product: Pick<Product, 'id' | 'name' | 'category'>;
  color: string;
  size?: ClothingSize;
  interactive?: boolean;
  showViewButtons?: boolean;
  autoRotate?: boolean;
  className?: string;
}

const CATEGORY_ICON: Record<string, string> = {
  top: '👕',
  bottom: '👖',
  dress: '👗',
  outerwear: '🧥',
};

function Placeholder({ product, color }: { product: Garment3DViewerProps['product']; color: string }) {
  return (
    <div className={styles.host}>
      <div className={styles.placeholder}>
        <div
          className={styles.colorDot}
          style={{ backgroundColor: color }}
          aria-hidden="true"
        />
        <span className={styles.icon} aria-hidden="true">
          {CATEGORY_ICON[product.category] ?? '👗'}
        </span>
        <span className={styles.label}>Model 3D segera hadir</span>
      </div>
    </div>
  );
}

function LoadingFallback() {
  return (
    <div className={styles.host}>
      <div className={styles.placeholder}>
        <div className={styles.spinner} aria-label="Memuat model 3D" />
      </div>
    </div>
  );
}

export function Garment3DViewer({
  product,
  color,
  autoRotate = true,
}: Garment3DViewerProps) {
  const datasetModel = MODEL_MAP[product.id];

  if (!datasetModel) {
    return <Placeholder product={product} color={color} />;
  }

  return (
    <div className={styles.host}>
      <Universal3DViewer
        model={datasetModel}
        color={color}
        autoRotate={autoRotate}
        style={{ position: 'absolute', inset: 0 }}
      />
    </div>
  );
}
