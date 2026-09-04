import React from 'react';
import Image from 'next/image';
import { Container } from '@/components/ui/Container';
import { Button } from '@/components/ui/Button';
import styles from './CompleteTheLook.module.css';

const OUTFIT_ITEMS = [
  { number: '01', category: 'Top', name: 'Relaxed Cotton Overshirt' },
  { number: '02', category: 'Bottom', name: 'Wide-Leg Linen Pants' },
  { number: '03', category: 'Accessories', name: 'Minimal Leather Tote' },
];

export function CompleteTheLook() {
  return (
    <section className={styles.wrapper}>
      <Container size="xl">
        <div className={styles.inner}>

          {/* ── Image ── */}
          <div className={styles.visual}>
            <Image
              src="/images/home-hero.png"
              alt="Model wearing a curated outfit: Relaxed Cotton Overshirt with Wide-Leg Linen Pants"
              fill
              sizes="(max-width: 1023px) 100vw, 55vw"
              className={styles.image}
            />
            <div className={styles.imageLabel} aria-hidden="true">
              <span className={styles.imageLabelText}>Editorial Look No. 01</span>
            </div>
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
              {OUTFIT_ITEMS.map((item) => (
                <div key={item.number} className={styles.productItem}>
                  <div className={styles.productMeta}>
                    <span className={styles.productCategory}>{item.category}</span>
                    <span className={styles.productName}>{item.name}</span>
                  </div>
                  <span className={styles.productNumber} aria-hidden="true">{item.number}</span>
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
