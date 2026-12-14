import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Container } from '@/components/ui/Container';
import { Button } from '@/components/ui/Button';
import { getProductById } from '@/data/products';
import type { Product } from '@/types';
import styles from './CompleteTheLook.module.css';

const OUTFIT = ['jacket-001', 'trouser-001', 'accessory-001']
  .map(getProductById)
  .filter((product): product is Product => Boolean(product));

export function CompleteTheLook() {
  return (
    <section className={styles.wrapper}>
      <Container size="xl">
        <div className={styles.inner}>

          {/* ── Image ── */}
          <div className={styles.visual}>
            {OUTFIT.map((product) => (
              <Link key={product.id} href={`/explore/${product.id}`} className={styles.tile}>
                <Image
                  src={product.images[0].src}
                  alt={product.images[0].alt}
                  fill
                  sizes="(max-width: 1099px) 50vw, 340px"
                  className={styles.image}
                />
              </Link>
            ))}
          </div>

          {/* ── Content ── */}
          <div className={styles.content}>
            <div className={styles.header}>
              <span className={styles.eyebrow}>Styling</span>
              <h2 className={styles.title}>COMPLETE THE LOOK.</h2>
              <p className={styles.description}>
                One piece is only the beginning. Discover combinations that make
                the whole outfit work.
              </p>
            </div>

            <div className={styles.products}>
              {OUTFIT.map((product, i) => (
                <div key={product.id} className={styles.productItem}>
                  <div className={styles.productMeta}>
                    <span className={styles.productCategory}>{product.category}</span>
                    <span className={styles.productName}>{product.name}</span>
                  </div>
                  <span className={styles.productNumber} aria-hidden="true">0{i + 1}</span>
                </div>
              ))}
            </div>

            <div className={styles.action}>
              <Button as="a" href="/looks" variant="outline" size="md">
                Explore Looks
              </Button>
            </div>
          </div>

        </div>
      </Container>
    </section>
  );
}
