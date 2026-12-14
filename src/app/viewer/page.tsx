import type { Metadata } from 'next';

import { getProductById } from '@/data/products';

import { ViewerClient } from './ViewerClient';

export const metadata: Metadata = {
  title: '3D Viewer',
  robots: { index: false },
};

interface ViewerPageProps {
  searchParams: Promise<{ product?: string; color?: string }>;
}

/** The product's real dataset model, full screen. Used by the V-FIT Flutter app (?app=1). */
export default async function ViewerPage({ searchParams }: ViewerPageProps) {
  const { product: id, color } = await searchParams;
  const product = id ? getProductById(id) : undefined;
  if (!product) return null;
  return <ViewerClient product={product} initialColor={color ?? null} />;
}
