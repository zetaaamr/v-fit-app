'use client';

import React, {
  useEffect,
  useState,
} from 'react';

import Image from 'next/image';

import { Box, ImageOff } from 'lucide-react';

import type {
  ClothingSize,
  Product,
  ProductImage,
} from '@/types';

import { Garment3DViewer } from './Garment3DViewer';

import styles from './ProductGallery.module.css';

export interface ProductGalleryProps {
  productName: string;
  images: ProductImage[];
  /** when provided, an interactive 3D model is shown as the first view */
  model3d?: {
    product: Pick<Product, 'id' | 'name' | 'category'>;
    color: string;
    size?: ClothingSize;
  };
}

export function ProductGallery({
  productName,
  images,
  model3d,
}: ProductGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [mode3d, setMode3d] = useState(Boolean(model3d));

  const [failedImages, setFailedImages] = useState<Set<string>>(
    () => new Set()
  );

  useEffect(() => {
    setActiveIndex(0);
    setMode3d(Boolean(model3d));
    setFailedImages(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productName, images]);

  const markImageFailed = (src: string) => {
    setFailedImages((current) => {
      if (current.has(src)) {
        return current;
      }

      const next = new Set(current);

      next.add(src);

      return next;
    });
  };

  const hasImages = images.length > 0;

  const activeImage = images[activeIndex];

  const activeImageFailed = activeImage
    ? failedImages.has(activeImage.src)
    : false;

  if (!hasImages && !model3d) {
    return (
      <div className={styles.gallery}>
        <div className={styles.mainImagePlaceholder}>
          <ImageOff
            size={32}
            strokeWidth={1.25}
            aria-hidden="true"
          />

          <span>No product imagery available</span>
        </div>
      </div>
    );
  }

  const showThumbs = images.length > 1 || (model3d && hasImages);

  return (
    <div className={styles.gallery}>
      <div className={styles.mainImage}>
        {model3d && mode3d ? (
          <Garment3DViewer
            product={model3d.product}
            color={model3d.color}
            size={model3d.size}
            interactive
            showViewButtons
          />
        ) : activeImage && !activeImageFailed ? (
          <Image
            src={activeImage.src}
            alt={activeImage.alt || `${productName} product image`}
            fill
            priority={activeIndex === 0}
            sizes="(max-width: 767px) 100vw, (max-width: 1099px) 58vw, 54vw"
            className={styles.image}
            onError={() => markImageFailed(activeImage.src)}
          />
        ) : (
          <div
            className={styles.mainImagePlaceholder}
            aria-hidden="true"
          >
            <ImageOff size={32} strokeWidth={1.25} />

            <span>Image unavailable</span>
          </div>
        )}
      </div>

      {showThumbs && (
        <div
          className={styles.thumbnails}
          role="list"
          aria-label={`${productName} images`}
        >
          {model3d && (
            <button
              type="button"
              className={`${styles.thumbnail} ${
                mode3d ? styles.thumbnailActive : ''
              }`}
              onClick={() => setMode3d(true)}
              aria-label="View interactive 3D model"
              aria-pressed={mode3d}
            >
              <div
                className={styles.thumbnailPlaceholder}
                aria-hidden="true"
              >
                <Box size={20} strokeWidth={1.4} />
              </div>
            </button>
          )}

          {images.map((image, index) => {
            const isActive = !mode3d && index === activeIndex;
            const imageFailed = failedImages.has(image.src);

            return (
              <button
                key={`${image.src}-${index}`}
                type="button"
                className={`${styles.thumbnail} ${
                  isActive ? styles.thumbnailActive : ''
                }`}
                onClick={() => {
                  setMode3d(false);
                  setActiveIndex(index);
                }}
                aria-label={`View image ${index + 1} of ${images.length}`}
                aria-pressed={isActive}
              >
                {imageFailed ? (
                  <div
                    className={styles.thumbnailPlaceholder}
                    aria-hidden="true"
                  >
                    <ImageOff size={18} strokeWidth={1.25} />
                  </div>
                ) : (
                  <Image
                    src={image.src}
                    alt=""
                    fill
                    sizes="80px"
                    className={styles.thumbnailImage}
                    onError={() => markImageFailed(image.src)}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
