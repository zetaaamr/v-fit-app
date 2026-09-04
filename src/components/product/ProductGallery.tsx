'use client';

import React, {
  useEffect,
  useState,
} from 'react';

import Image from 'next/image';

import { ImageOff } from 'lucide-react';

import type {
  ProductImage,
} from '@/types';

import styles from './ProductGallery.module.css';

export interface ProductGalleryProps {
  productName: string;
  images: ProductImage[];
}

export function ProductGallery({
  productName,
  images,
}: ProductGalleryProps) {
  const [
    activeIndex,
    setActiveIndex,
  ] = useState(0);

  const [
    failedImages,
    setFailedImages,
  ] = useState<Set<string>>(
    () => new Set()
  );

  useEffect(() => {
    setActiveIndex(0);
    setFailedImages(
      new Set()
    );
  }, [
    productName,
    images,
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

  const hasImages =
    images.length > 0;

  const activeImage =
    images[activeIndex];

  const activeImageFailed =
    activeImage
      ? failedImages.has(
          activeImage.src
        )
      : false;

  if (!hasImages) {
    return (
      <div className={styles.gallery}>
        <div
          className={
            styles.mainImagePlaceholder
          }
        >
          <ImageOff
            size={32}
            strokeWidth={1.25}
            aria-hidden="true"
          />

          <span>
            No product imagery
            available
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={styles.gallery}
    >
      <div
        className={
          styles.mainImage
        }
      >
        {activeImage &&
        !activeImageFailed ? (
          <Image
            src={activeImage.src}
            alt={
              activeImage.alt ||
              `${productName} product image`
            }
            fill
            priority={
              activeIndex === 0
            }
            sizes="(max-width: 767px) 100vw, (max-width: 1099px) 58vw, 54vw"
            className={
              styles.image
            }
            onError={() =>
              markImageFailed(
                activeImage.src
              )
            }
          />
        ) : (
          <div
            className={
              styles.mainImagePlaceholder
            }
            aria-hidden="true"
          >
            <ImageOff
              size={32}
              strokeWidth={1.25}
            />

            <span>
              Image unavailable
            </span>
          </div>
        )}
      </div>

      {images.length > 1 && (
        <div
          className={
            styles.thumbnails
          }
          role="list"
          aria-label={`${productName} images`}
        >
          {images.map(
            (
              image,
              index
            ) => {
              const isActive =
                index ===
                activeIndex;

              const imageFailed =
                failedImages.has(
                  image.src
                );

              return (
                <button
                  key={`${image.src}-${index}`}
                  type="button"
                  className={`${styles.thumbnail} ${
                    isActive
                      ? styles.thumbnailActive
                      : ''
                  }`}
                  onClick={() =>
                    setActiveIndex(
                      index
                    )
                  }
                  aria-label={`View image ${index + 1} of ${images.length}`}
                  aria-pressed={
                    isActive
                  }
                >
                  {imageFailed ? (
                    <div
                      className={
                        styles.thumbnailPlaceholder
                      }
                      aria-hidden="true"
                    >
                      <ImageOff
                        size={18}
                        strokeWidth={1.25}
                      />
                    </div>
                  ) : (
                    <Image
                      src={image.src}
                      alt=""
                      fill
                      sizes="80px"
                      className={
                        styles.thumbnailImage
                      }
                      onError={() =>
                        markImageFailed(
                          image.src
                        )
                      }
                    />
                  )}
                </button>
              );
            }
          )}
        </div>
      )}
    </div>
  );
}