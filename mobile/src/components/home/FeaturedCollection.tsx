'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Container } from '@/components/ui/Container';
import { Button } from '@/components/ui/Button';
import { ProductCard } from '@/components/product/ProductCard';
import { products } from '@/data/products';
import styles from './FeaturedCollection.module.css';

export function FeaturedCollection() {
  const router = useRouter();
  const featuredProducts = products.slice(0, 4);

  return (
    <section className={styles.wrapper}>
      <Container size="xl">
        <div className={styles.header}>
          <div className={styles.headerText}>
            <span className={styles.eyebrow}>Pilihan Editor</span>
            <h2 className={styles.title}>PILIHAN EDITOR.</h2>
            <p className={styles.description}>
              Pilihan terbaik untuk memulai tampilan berikutmu.
            </p>
          </div>
          <Button as="a" href="/explore" variant="ghost" size="md">
            Lihat Semua &rarr;
          </Button>
        </div>

        <div className={styles.grid}>
          {featuredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onTryOn={(id) => router.push(`/try-on?product=${id}`)}
            />
          ))}
        </div>
      </Container>
    </section>
  );
}
