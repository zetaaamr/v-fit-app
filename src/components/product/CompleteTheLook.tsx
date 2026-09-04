import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowUpRight, ImageOff } from 'lucide-react';
import type { Product } from '@/types';
import { getDemoUser } from '@/data/users';
import { getProductById } from '@/data/products';
import { getLooksByUser } from '@/data/looks';
import { formatPrice } from '@/lib/utils';
import styles from './CompleteTheLook.module.css';

export interface CompleteTheLookProps {
  currentProduct: Product;
}

export function CompleteTheLook({
  currentProduct,
}: CompleteTheLookProps) {
  const demoUser = getDemoUser();
  const savedLooks = getLooksByUser(demoUser.id);

  const matchingLook = savedLooks.find((look) =>
    look.products.includes(currentProduct.id)
  );

  const pairedProducts = matchingLook
    ? matchingLook.products
        .filter((productId) => productId !== currentProduct.id)
        .map((productId) => getProductById(productId))
        .filter((product): product is Product => Boolean(product))
    : [];

  if (pairedProducts.length === 0) {
    return null;
  }

  const lookTotal = [currentProduct, ...pairedProducts].reduce(
    (total, product) => total + product.price,
    0
  );

  return (
    <section
      className={styles.wrapper}
      aria-labelledby="complete-the-look-title"
    >
      <div className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Styling</p>

          <h2
            id="complete-the-look-title"
            className={styles.title}
          >
            Complete the look.
          </h2>

          <p className={styles.description}>
            Pair this piece with the rest of the curated look for an easy,
            considered outfit.
          </p>
        </div>

        {matchingLook && (
          <span className={styles.lookLabel}>
            Look {matchingLook.id.replace('look-', '').padStart(2, '0')}
          </span>
        )}
      </div>

      <div className={styles.items}>
        <ProductLookItem
          product={currentProduct}
          current
        />

        {pairedProducts.map((product) => (
          <ProductLookItem
            key={product.id}
            product={product}
          />
        ))}
      </div>

      <div className={styles.footer}>
        <div className={styles.totalGroup}>
          <span className={styles.totalLabel}>
            Look total
          </span>

          <span className={styles.total}>
            {formatPrice(lookTotal)}
          </span>
        </div>

        <Link
          href="/looks"
          className={styles.viewLook}
        >
          <span>View all looks</span>

          <ArrowUpRight
            size={15}
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </Link>
      </div>
    </section>
  );
}

interface ProductLookItemProps {
  product: Product;
  current?: boolean;
}

function ProductLookItem({
  product,
  current = false,
}: ProductLookItemProps) {
  const image = product.images[0];

  return (
    <Link
      href={`/explore/${product.id}`}
      className={`${styles.item} ${
        current ? styles.itemCurrent : ''
      }`}
      aria-current={current ? 'page' : undefined}
    >
      <div className={styles.image}>
        {image ? (
          <Image
            src={image.src}
            alt={image.alt}
            fill
            sizes="(max-width: 639px) 42vw, (max-width: 900px) 180px, 220px"
            className={styles.imageContent}
          />
        ) : (
          <div
            className={styles.imagePlaceholder}
            aria-hidden="true"
          >
            <ImageOff
              size={24}
              strokeWidth={1.25}
            />
          </div>
        )}
      </div>

      <div className={styles.itemMeta}>
        <span className={styles.category}>
          {product.category}
        </span>

        <span className={styles.name}>
          {product.name}
        </span>

        <span className={styles.price}>
          {formatPrice(product.price)}
        </span>
      </div>

      <span
        className={styles.itemArrow}
        aria-hidden="true"
      >
        <ArrowUpRight
          size={15}
          strokeWidth={1.5}
        />
      </span>
    </Link>
  );
}