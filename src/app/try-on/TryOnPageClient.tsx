'use client';

/* ==========================================================================
   V-FIT — Try-On Page Client Wrapper
   
   Handles the split between:
   - No product selected → show handoff/empty state
   - Product selected → show CameraTryOn with ML detection
   ========================================================================== */

import React from 'react';

import type { ClothingSize, Product } from '@/types';

import { TryOnHandoff } from '@/components/product/TryOnHandoff';
import { CameraTryOn } from '@/components/product/CameraTryOn';

export interface TryOnPageClientProps {
  product: Product | null;
  selectedSize: ClothingSize | null;
  selectedColor: string | null;
}

export function TryOnPageClient({
  product,
  selectedSize,
  selectedColor,
}: TryOnPageClientProps) {
  if (!product) {
    return (
      <TryOnHandoff
        product={undefined}
        selectedSize={undefined}
        selectedColor={undefined}
      />
    );
  }

  return (
    <CameraTryOn
      product={product}
      selectedSize={selectedSize ?? undefined}
      selectedColor={selectedColor ?? undefined}
    />
  );
}

