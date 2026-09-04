import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  ImageOff,
  Sparkles,
} from 'lucide-react';

import type {
  ClothingSize,
  Product,
} from '@/types';

import { formatPrice } from '@/lib/utils';

import styles from './TryOnHandoff.module.css';

export interface TryOnHandoffProps {
  product?: Product;
  selectedSize?: ClothingSize;
  selectedColor?: string;
}

export function TryOnHandoff({
  product,
  selectedSize,
  selectedColor,
}: TryOnHandoffProps) {
  if (!product) {
    return (
      <div className={styles.empty}>
        <Sparkles
          size={22}
          strokeWidth={1.25}
          aria-hidden="true"
        />

        <p>
          Choose a product from the collection
          to start your virtual try-on.
        </p>

        <Link
          href="/explore"
          className={styles.backLink}
        >
          <ArrowLeft
            size={14}
            strokeWidth={1.5}
            aria-hidden="true"
          />

          Explore the collection
        </Link>
      </div>
    );
  }

  const image =
    product.images[0];

  return (
    <div className={styles.handoff}>
      <div className={styles.copy}>
        <span className={styles.eyebrow}>
          TRY-ON SETUP
        </span>

        <h1 className={styles.title}>
          Ready to see it on you?
        </h1>

        <p className={styles.description}>
          Your product selection is ready.
          Phase 4 will add the photo upload
          and rendering workflow without changing
          this handoff.
        </p>
      </div>

      <div className={styles.selection}>
        <div className={styles.image}>
          {image ? (
            <Image
              src={image.src}
              alt={image.alt}
              fill
              sizes="180px"
              className={styles.imageContent}
            />
          ) : (
            <div
              className={styles.placeholder}
              aria-hidden="true"
            >
              <ImageOff
                size={28}
                strokeWidth={1.25}
              />
            </div>
          )}
        </div>

        <div
          className={styles.productCopy}
        >
          <span className={styles.category}>
            {product.category}
          </span>

          <h2
            className={
              styles.productName
            }
          >
            {product.name}
          </h2>

          <span className={styles.price}>
            {formatPrice(product.price)}
          </span>

          <div className={styles.options}>
            {selectedColor && (
              <span>
                <strong>
                  Color
                </strong>{' '}
                {selectedColor}
              </span>
            )}

            {selectedSize && (
              <span>
                <strong>
                  Size
                </strong>{' '}
                {selectedSize}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className={styles.footer}>
        <Link
          href={`/explore/${product.id}`}
          className={styles.backLink}
        >
          <ArrowLeft
            size={14}
            strokeWidth={1.5}
            aria-hidden="true"
          />

          Back to product
        </Link>

        <span className={styles.status}>
          Try-On Engine · Phase 4
        </span>
      </div>
    </div>
  );
}