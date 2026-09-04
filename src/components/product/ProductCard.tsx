'use client';

import React, {
  useEffect,
  useState,
} from 'react';

import Image from 'next/image';
import Link from 'next/link';

import {
  Heart,
  Shirt,
} from 'lucide-react';

import type {
  Product,
} from '@/types';

import { formatPrice } from '@/lib/utils';

import { IconButton } from '@/components/ui/IconButton';
import { Button } from '@/components/ui/Button';

import styles from './ProductCard.module.css';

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
  const [
    wishlisted,
    setWishlisted,
  ] = useState(
    isWishlisted
  );

  const [
    imageFailed,
    setImageFailed,
  ] = useState(false);

  const primaryImage =
    product.images[0];

  useEffect(() => {
    setWishlisted(
      isWishlisted
    );
  }, [
    isWishlisted,
  ]);

  useEffect(() => {
    setImageFailed(false);
  }, [
    product.id,
    primaryImage?.src,
  ]);

  const handleWishlist = () => {
    const next =
      !wishlisted;

    setWishlisted(next);

    onWishlist?.(
      product.id,
      next
    );
  };

  const handleTryOn = (
    event:
      React.MouseEvent<HTMLButtonElement>
  ) => {
    event.preventDefault();
    event.stopPropagation();

    onTryOn?.(
      product.id
    );
  };

  return (
    <article
      className={styles.card}
    >
      <div
        className={
          styles.imageWrapper
        }
      >
        <Link
          href={`/explore/${product.id}`}
          className={
            styles.imageLink
          }
          aria-label={`View ${product.name}`}
        >
          {primaryImage &&
          !imageFailed ? (
            <Image
              src={primaryImage.src}
              alt={primaryImage.alt}
              fill
              className={
                styles.image
              }
              sizes="(max-width: 639px) 50vw, (max-width: 900px) 50vw, (max-width: 1199px) 33vw, 25vw"
              onError={() =>
                setImageFailed(true)
              }
            />
          ) : (
            <div
              className={
                styles.imagePlaceholder
              }
              aria-hidden="true"
            >
              <Shirt
                size={32}
                strokeWidth={1.5}
              />

              <span>
                {product.category}
              </span>
            </div>
          )}
        </Link>

        <div
          className={
            styles.wishlistBtn
          }
        >
          <IconButton
            label={
              wishlisted
                ? `Remove ${product.name} from wishlist`
                : `Add ${product.name} to wishlist`
            }
            icon={
              <Heart
                size={15}
                fill={
                  wishlisted
                    ? 'currentColor'
                    : 'none'
                }
                strokeWidth={1.5}
                aria-hidden="true"
              />
            }
            onClick={
              handleWishlist
            }
            variant="outline"
            size="sm"
            style={{
              backgroundColor:
                'var(--color-surface)',

              color:
                wishlisted
                  ? 'var(--color-accent)'
                  : 'var(--color-text-primary)',

              borderColor:
                wishlisted
                  ? 'var(--color-accent)'
                  : 'var(--color-border)',
            }}
          />
        </div>
      </div>

      <div
        className={styles.body}
      >
        <Link
          href={`/explore/${product.id}`}
          className={
            styles.infoLink
          }
          aria-label={`View details for ${product.name}`}
        >
          <span
            className={
              styles.category
            }
          >
            {product.category}
          </span>

          <h3
            className={styles.name}
          >
            {product.name}
          </h3>

          <p
            className={styles.price}
          >
            {formatPrice(
              product.price
            )}
          </p>
        </Link>
      </div>

      <div
        className={
          styles.actions
        }
      >
        <Button
          variant="primary"
          size="sm"
          fullWidth
          onClick={
            handleTryOn
          }
        >
          Try It On
        </Button>
      </div>
    </article>
  );
}