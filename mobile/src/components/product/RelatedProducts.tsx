import React, {
  useEffect,
  useState,
} from 'react';

import Link from 'next/link';
import Image from 'next/image';

import type {
  Product,
} from '@/types';

import { formatPrice } from '@/lib/utils';

import styles from './RelatedProducts.module.css';

export interface RelatedProductsProps {
  currentProduct: Product;
  products: Product[];
}

export function RelatedProducts({
  currentProduct,
  products,
}: RelatedProductsProps) {
  const [
    failedImages,
    setFailedImages,
  ] = useState<Set<string>>(
    () => new Set()
  );

  useEffect(() => {
    setFailedImages(
      new Set()
    );
  }, [
    currentProduct.id,
  ]);

  const markImageFailed = (
    src: string
  ) => {
    setFailedImages(
      (current) => {
        if (current.has(src)) {
          return current;
        }

        const next =
          new Set(current);

        next.add(src);

        return next;
      }
    );
  };

  const related =
    products
      .filter(
        (product) =>
          product.id !==
          currentProduct.id
      )
      .sort(
        (a, b) => {
          const sameCategoryA =
            a.category ===
            currentProduct.category
              ? 1
              : 0;

          const sameCategoryB =
            b.category ===
            currentProduct.category
              ? 1
              : 0;

          return (
            sameCategoryB -
            sameCategoryA
          );
        }
      )
      .slice(0, 3);

  if (
    related.length === 0
  ) {
    return null;
  }

  return (
    <section
      className={
        styles.wrapper
      }
      aria-labelledby="related-products-title"
    >
      <div
        className={styles.header}
      >
        <div>
          <p
            className={
              styles.eyebrow
            }
          >
            Keep Exploring
          </p>

          <h2
            id="related-products-title"
            className={
              styles.title
            }
          >
            You may also like.
          </h2>
        </div>

        <Link
          href="/explore"
          className={
            styles.viewAll
          }
        >
          View all
        </Link>
      </div>

      <div
        className={styles.grid}
      >
        {related.map(
          (product) => {
            const image =
              product.images[0];

            const imageFailed =
              image
                ? failedImages.has(
                    image.src
                  )
                : true;

            return (
              <Link
                key={product.id}
                href={`/explore/${product.id}`}
                className={
                  styles.card
                }
              >
                <div
                  className={
                    styles.image
                  }
                >
                  {image &&
                  !imageFailed ? (
                    <Image
                      src={image.src}
                      alt={image.alt}
                      fill
                      sizes="(max-width: 639px) 33vw, 220px"
                      className={
                        styles.imageContent
                      }
                      onError={() =>
                        markImageFailed(
                          image.src
                        )
                      }
                    />
                  ) : (
                    <div
                      className={
                        styles.placeholder
                      }
                    >
                      {product.category}
                    </div>
                  )}
                </div>

                <div
                  className={
                    styles.info
                  }
                >
                  <span
                    className={
                      styles.category
                    }
                  >
                    {product.category}
                  </span>

                  <span
                    className={styles.name}
                  >
                    {product.name}
                  </span>

                  <span
                    className={
                      styles.price
                    }
                  >
                    {formatPrice(
                      product.price
                    )}
                  </span>
                </div>
              </Link>
            );
          }
        )}
      </div>
    </section>
  );
}