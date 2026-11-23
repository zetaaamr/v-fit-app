'use client';

import React, { useEffect, useState } from 'react';

import Link from 'next/link';

import { Heart } from 'lucide-react';

import type { Product } from '@/types';

import { formatPrice } from '@/lib/utils';

import { IconButton } from '@/components/ui/IconButton';

import { Garment3DViewer } from './Garment3DViewer';

import styles from './ProductCard.module.css';

const CATEGORY_LABELS: Record<string, string> = {
  top: 'Atasan',
  bottom: 'Bawahan',
  dress: 'Dress',
  outerwear: 'Outer',
};

export interface ProductCardProps {
  product: Product;

  onWishlist?: (
    productId: string,
    isWishlisted: boolean
  ) => void;

  onTryOn?: (
    productId: string
  ) => void;

  isWishlisted?: boolean;
}

export function ProductCard({
  product,
  onWishlist,
  onTryOn,
  isWishlisted = false,
}: ProductCardProps) {
  const [wishlisted, setWishlisted] = useState(isWishlisted);
  const [colorName, setColorName] = useState(product.colors[0]?.name ?? '');

  useEffect(() => {
    setWishlisted(isWishlisted);
  }, [isWishlisted]);

  useEffect(() => {
    setColorName(product.colors[0]?.name ?? '');
  }, [product.id, product.colors]);

  const activeColor =
    product.colors.find((c) => c.name === colorName) ?? product.colors[0];

  const handleWishlist = () => {
    const next = !wishlisted;
    setWishlisted(next);
    onWishlist?.(product.id, next);
  };

  const handleTryOn = (
    event: React.MouseEvent<HTMLButtonElement>
  ) => {
    event.preventDefault();
    event.stopPropagation();
    onTryOn?.(product.id);
  };

  return (
    <article className={styles.card}>
      {/* Accent color line — product's first color */}
      <div
        className={styles.accentLine}
        style={{ '--accent-line-color': activeColor?.hex } as React.CSSProperties}
      />

      <div className={styles.imageWrapper}>
        <Link
          href={`/explore/${product.id}`}
          className={styles.imageLink}
          aria-label={`View ${product.name}`}
        >
          <Garment3DViewer
            product={product}
            color={activeColor?.hex ?? '#C9A96E'}
          />
        </Link>


        <div className={styles.wishlistBtn}>
          <IconButton
            label={
              wishlisted
                ? `Remove ${product.name} from wishlist`
                : `Add ${product.name} to wishlist`
            }
            icon={
              <Heart
                size={15}
                fill={wishlisted ? 'currentColor' : 'none'}
                strokeWidth={1.5}
                aria-hidden="true"
              />
            }
            onClick={handleWishlist}
            variant="outline"
            size="sm"
            style={{
              backgroundColor: 'var(--color-surface)',
              color: wishlisted
                ? 'var(--color-accent)'
                : 'var(--color-text-primary)',
              borderColor: wishlisted
                ? 'var(--color-accent)'
                : 'var(--color-border)',
              borderRadius: 0,
            }}
          />
        </div>
      </div>

      <div className={styles.body}>
        <Link
          href={`/explore/${product.id}`}
          className={styles.infoLink}
          aria-label={`View details for ${product.name}`}
        >
          <span className={styles.category}>{CATEGORY_LABELS[product.category] ?? product.category}</span>

          <div className={styles.infoLinkInner}>
            <h3 className={styles.name}>{product.name}</h3>
            <p className={styles.price}>{formatPrice(product.price)}</p>
          </div>
        </Link>

        {product.colors.length > 1 && (
          <div className={styles.swatches} role="group" aria-label="Color">
            {product.colors.map((c) => (
              <button
                key={c.name}
                type="button"
                title={c.name}
                aria-label={c.name}
                aria-pressed={c.name === activeColor?.name}
                className={`${styles.swatch} ${
                  c.name === activeColor?.name ? styles.swatchActive : ''
                }`}
                style={{ backgroundColor: c.hex }}
                onClick={() => setColorName(c.name)}
              />
            ))}
          </div>
        )}
      </div>

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.tryOnBtn}
          onClick={handleTryOn}
        >
          COBA SEKARANG
        </button>
      </div>
    </article>
  );
}
