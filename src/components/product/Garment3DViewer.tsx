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
import { getModelById } from '@/data/dataset';
import type { Universal3DViewerProps } from './Universal3DViewer';
import styles from './Garment3DViewer.module.css';

// next/dynamic dengan ssr:false — WAJIB untuk Three.js / R3F agar tidak crash di server
const Universal3DViewer = dynamic<Universal3DViewerProps>(
  () => import('./Universal3DViewer').then((m) => m.Universal3DViewer),
  {
    ssr: false,
    loading: () => (
      <div className={styles.host}>
        <div className={styles.loading}>
          <div className={styles.spinner} aria-label="Memuat model 3D" />
        </div>
      </div>
    ),
  }
);

export interface Garment3DViewerProps {
  product: Pick<Product, 'id' | 'name' | 'category'>;
  color: string;
  size?: ClothingSize;
  interactive?: boolean;
  showViewButtons?: boolean;
  autoRotate?: boolean;
  /** stop rendering while the live camera try-on runs (frees the GPU) */
  paused?: boolean;
  className?: string;
}

function UnavailableModel({ name }: { name: string }) {
  return (
    <div className={styles.host} role="alert">
      <span className={styles.unavailable}>
        Aset 3D {name} tidak tersedia.
      </span>
    </div>
  );
}

export function Garment3DViewer({
  product,
  color,
  autoRotate = true,
  paused = false,
}: Garment3DViewerProps) {
  const datasetModel = getModelById(product.id);

  if (!datasetModel) {
    return <UnavailableModel name={product.name} />;
  }

  return (
    <div className={styles.host}>
      <Universal3DViewer
        model={datasetModel}
        color={color}
        autoRotate={autoRotate}
        paused={paused}
        style={{ position: 'absolute', inset: 0 }}
      />
    </div>
  );
}
