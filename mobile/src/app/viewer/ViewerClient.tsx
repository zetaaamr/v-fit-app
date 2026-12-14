'use client';

import { useEffect, useState } from 'react';

import { Garment3DViewer } from '@/components/product/Garment3DViewer';

import type { Product } from '@/types';

type AppWindow = Window & {
  VFitApp?: { postMessage(m: string): void };
  vfitView?: { setColor(name: string): void };
};

export function ViewerClient({ product, initialColor }: { product: Product; initialColor: string | null }) {
  const [colorName, setColorName] = useState(initialColor ?? product.colors[0]?.name ?? '');
  const hex = (product.colors.find((c) => c.name === colorName) ?? product.colors[0])?.hex ?? '#D4C5B0';

  // The app changes the colour without reloading the model, and swaps its placeholder out once we are up.
  useEffect(() => {
    const w = window as AppWindow;
    w.vfitView = { setColor: setColorName };
    w.VFitApp?.postMessage('viewer:ready');
    return () => {
      delete w.vfitView;
    };
  }, []);

  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Garment3DViewer product={product} color={hex} interactive />
    </div>
  );
}
