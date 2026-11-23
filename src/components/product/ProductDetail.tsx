'use client';

import React, {
  useEffect,
  useState,
} from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ChevronDown,
  Heart,
  Ruler,
  Sparkles,
} from 'lucide-react';

import type {
  ClothingSize,
  Product,
} from '@/types';

import { formatPrice } from '@/lib/utils';
import { products } from '@/data/products';
import { getDemoUser } from '@/data/users';
import { recommendSize } from '@/lib/size';

import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

import { ProductGallery } from './ProductGallery';
import { SizeRecommendation } from './SizeRecommendation';
import { RelatedProducts } from './RelatedProducts';
import { CompleteTheLook } from './CompleteTheLook';

import styles from './ProductDetail.module.css';

export interface ProductDetailProps {
  product: Product;
}

export function ProductDetail({
  product,
}: ProductDetailProps) {
  const demoUser = getDemoUser();

  const [
    selectedColor,
    setSelectedColor,
  ] = useState(
    product.colors[0]?.name ?? ''
  );

  const [
    selectedSize,
    setSelectedSize,
  ] = useState<ClothingSize | null>(null);

  const [
    detailsOpen,
    setDetailsOpen,
  ] = useState(true);

  const [
    sizeChartOpen,
    setSizeChartOpen,
  ] = useState(false);

  const [
    wishlisted,
    setWishlisted,
  ] = useState(false);

  useEffect(() => {
    setSelectedColor(
      product.colors[0]?.name ?? ''
    );

    setSelectedSize(null);
    setDetailsOpen(true);
    setSizeChartOpen(false);
    setWishlisted(false);
  }, [
    product.id,
    product.colors,
  ]);

  const sizeRecommendation =
    recommendSize({
      measurements:
        demoUser.measurements,
      preferredFit:
        demoUser.preferredFit,
      product,
    });

  const tryOnParams =
    new URLSearchParams({
      product: product.id,
      size:
        selectedSize ??
        sizeRecommendation.size,
    });

  if (selectedColor) {
    tryOnParams.set(
      'color',
      selectedColor
    );
  }

  const tryOnHref =
    `/try-on?${tryOnParams.toString()}`;

  const handleWishlist = () => {
    setWishlisted(
      (current) => !current
    );
  };

  return (
    <div className={styles.page}>
      <div className={styles.breadcrumbRow}>
        <Link
          href="/explore"
          className={styles.backLink}
        >
          <ArrowLeft
            size={15}
            strokeWidth={1.5}
            aria-hidden="true"
          />

          <span>
            Back to Collection
          </span>
        </Link>
      </div>

      <div className={styles.layout}>
        <ProductGallery
          productName={product.name}
          images={product.images}
          model3d={{
            product,
            color:
              product.colors.find((c) => c.name === selectedColor)?.hex ??
              product.colors[0]?.hex ??
              '#7B6958',
            size: selectedSize ?? sizeRecommendation.size,
          }}
        />

        <aside
          className={styles.info}
        >
          <div
            className={styles.categoryRow}
          >
            <span
              className={styles.category}
            >
              {product.category}
            </span>

            <Badge
              variant="accent"
              label="Virtual Try-On"
            />
          </div>

          <div
            className={styles.headingGroup}
          >
            <div
              className={styles.titleRow}
            >
              <h1
                className={styles.title}
              >
                {product.name}
              </h1>

              <button
                type="button"
                className={`${styles.wishlistButton} ${
                  wishlisted
                    ? styles.wishlistButtonActive
                    : ''
                }`}
                onClick={
                  handleWishlist
                }
                aria-label={
                  wishlisted
                    ? `Remove ${product.name} from wishlist`
                    : `Add ${product.name} to wishlist`
                }
                aria-pressed={
                  wishlisted
                }
              >
                <Heart
                  size={20}
                  strokeWidth={1.5}
                  fill={
                    wishlisted
                      ? 'currentColor'
                      : 'none'
                  }
                  aria-hidden="true"
                />
              </button>
            </div>

            <p
              className={styles.price}
            >
              {formatPrice(
                product.price
              )}
            </p>
          </div>

          <p
            className={styles.description}
          >
            {product.description}
          </p>

          <div
            className={styles.divider}
          />

          {product.colors.length >
            0 && (
            <section
              className={
                styles.optionSection
              }
            >
              <div
                className={
                  styles.optionHeader
                }
              >
                <span
                  className={
                    styles.optionLabel
                  }
                >
                  Color
                </span>

                <span
                  className={
                    styles.optionValue
                  }
                >
                  {selectedColor}
                </span>
              </div>

              <div
                className={
                  styles.colorOptions
                }
              >
                {product.colors.map(
                  (color) => {
                    const isActive =
                      selectedColor ===
                      color.name;

                    return (
                      <button
                        key={color.name}
                        type="button"
                        className={`${styles.colorButton} ${
                          isActive
                            ? styles.colorButtonActive
                            : ''
                        }`}
                        onClick={() =>
                          setSelectedColor(
                            color.name
                          )
                        }
                        aria-label={`Select ${color.name}`}
                        aria-pressed={
                          isActive
                        }
                      >
                        <span
                          className={
                            styles.colorSwatch
                          }
                          style={{
                            backgroundColor:
                              color.hex,
                          }}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  }
                )}
              </div>
            </section>
          )}

          <section
            className={
              styles.optionSection
            }
          >
            <div
              className={
                styles.optionHeader
              }
            >
              <span
                className={
                  styles.optionLabel
                }
              >
                Size
              </span>

              {selectedSize && (
                <span
                  className={
                    styles.optionValue
                  }
                >
                  {selectedSize}
                </span>
              )}
            </div>

            <div
              className={
                styles.sizeOptions
              }
              role="group"
              aria-label="Select size"
            >
              {product.sizes.map(
                (size) => {
                  const isActive =
                    selectedSize ===
                    size;

                  return (
                    <button
                      key={size}
                      type="button"
                      className={`${styles.sizeButton} ${
                        isActive
                          ? styles.sizeButtonActive
                          : ''
                      }`}
                      onClick={() =>
                        setSelectedSize(
                          size
                        )
                      }
                      aria-pressed={
                        isActive
                      }
                    >
                      {size}
                    </button>
                  );
                }
              )}
            </div>

            <button
              type="button"
              className={
                styles.sizeGuideButton
              }
              onClick={() =>
                setSizeChartOpen(
                  (current) =>
                    !current
                )
              }
              aria-expanded={
                sizeChartOpen
              }
            >
              <Ruler
                size={14}
                strokeWidth={1.5}
                aria-hidden="true"
              />

              <span>
                View size guide
              </span>

              <ChevronDown
                size={14}
                strokeWidth={1.5}
                className={
                  sizeChartOpen
                    ? styles.chevronOpen
                    : ''
                }
                aria-hidden="true"
              />
            </button>

            {sizeChartOpen && (
              <div
                className={
                  styles.sizeChart
                }
              >
                <div
                  className={
                    styles.sizeChartHeader
                  }
                >
                  <span>
                    Size
                  </span>

                  <span>
                    Chest
                  </span>

                  <span>
                    Waist
                  </span>

                  <span>
                    Length
                  </span>
                </div>

                {product.sizeChart.map(
                  (entry) => (
                    <div
                      key={
                        entry.size
                      }
                      className={
                        styles.sizeChartRow
                      }
                    >
                      <span>
                        {entry.size}
                      </span>

                      <span>
                        {entry.chest} cm
                      </span>

                      <span>
                        {entry.waist} cm
                      </span>

                      <span>
                        {entry.length} cm
                      </span>
                    </div>
                  )
                )}
              </div>
            )}
          </section>

          <SizeRecommendation
            product={product}
            user={demoUser}
          />

          <div
            className={
              styles.tryOnPanel
            }
          >
            <div
              className={
                styles.tryOnIcon
              }
            >
              <Sparkles
                size={18}
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </div>

            <div
              className={
                styles.tryOnCopy
              }
            >
              <span
                className={
                  styles.tryOnTitle
                }
              >
                See it on you
              </span>

              <p
                className={
                  styles.tryOnDescription
                }
              >
                Preview this piece
                virtually before
                making your decision.
              </p>
            </div>
          </div>

          <div
            className={styles.actions}
          >
            <Button
              as="a"
              href={tryOnHref}
              variant="primary"
              size="lg"
              fullWidth
            >
              Try It On
            </Button>

            <button
              type="button"
              className={
                styles.wishlistAction
              }
              onClick={
                handleWishlist
              }
              aria-pressed={
                wishlisted
              }
            >
              <Heart
                size={15}
                strokeWidth={1.5}
                fill={
                  wishlisted
                    ? 'currentColor'
                    : 'none'
                }
                aria-hidden="true"
              />

              {wishlisted
                ? 'Saved to Wishlist'
                : 'Save to Wishlist'}
            </button>
          </div>

          <div
            className={styles.details}
          >
            <button
              type="button"
              className={
                styles.detailsTrigger
              }
              onClick={() =>
                setDetailsOpen(
                  (current) =>
                    !current
                )
              }
              aria-expanded={
                detailsOpen
              }
            >
              <span>
                Product Details
              </span>

              <ChevronDown
                size={15}
                strokeWidth={1.5}
                className={
                  detailsOpen
                    ? styles.chevronOpen
                    : ''
                }
                aria-hidden="true"
              />
            </button>

            {detailsOpen && (
              <div
                className={
                  styles.detailsContent
                }
              >
                <p>
                  {product.description}
                </p>

                <ul>
                  <li>
                    Designed for
                    everyday wear.
                  </li>

                  <li>
                    Available in
                    multiple sizes
                    and colorways.
                  </li>

                  <li>
                    Virtual Try-On
                    is available
                    through V-FIT.
                  </li>
                </ul>
              </div>
            )}
          </div>
        </aside>
      </div>

      <CompleteTheLook
        currentProduct={product}
      />

      <RelatedProducts
        currentProduct={product}
        products={products}
      />
    </div>
  );
}