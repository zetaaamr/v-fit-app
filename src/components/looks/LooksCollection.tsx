'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Sparkles } from 'lucide-react';

import { looks } from '@/data/looks';
import { getProductById, products } from '@/data/products';
import { Button } from '@/components/ui/Button';

import styles from './LooksCollection.module.css';

const productMap = Object.fromEntries(products.map((product) => [product.id, product]));

export function LooksCollection() {
  return (
    <div className={styles.wrapper}>
      <div className={styles.topbar}>
        <div>
          <span className={styles.eyebrow}>CURATED OUTFITS</span>
          <h1 className={styles.title}>Your V-FIT looks</h1>
        </div>

        <Link href="/explore" className={styles.linkButton}>
          Explore collection
          <ArrowRight size={16} />
        </Link>
      </div>

      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Saved looks</span>
          <strong>{looks.length}</strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Pieces styled</span>
          <strong>{products.length}</strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Style mood</span>
          <strong>Editorial minimal</strong>
        </div>
      </div>

      <div className={styles.grid}>
        {looks.map((look) => {
          const lookProducts = look.products
            .map((id) => productMap[id])
            .filter(Boolean);
          const primary = lookProducts[0];

          return (
            <article key={look.id} className={styles.card}>
              <div className={styles.preview}>
                <div className={styles.photos}>
                  {lookProducts.map((item) => (
                    <div key={item.id} className={styles.photo}>
                      <Image
                        src={item.images[0].src}
                        alt={item.images[0].alt}
                        fill
                        sizes="(max-width: 760px) 50vw, 320px"
                        className={styles.photoImage}
                      />
                    </div>
                  ))}
                </div>
                <div className={styles.previewBadge}>
                  <Sparkles size={14} />
                  {lookProducts.length} pieces
                </div>
                <div className={styles.previewTitle}>{primary?.name ?? 'Styled look'}</div>
              </div>

              <div className={styles.body}>
                <h2>{lookProducts.map((item) => item?.name).filter(Boolean).join(' · ') || 'Styled look'}</h2>
                <p>
                  Crafted for a clean, elevated silhouette with soft tailoring and everyday versatility.
                </p>

                <div className={styles.tags}>
                  {lookProducts.slice(0, 2).map((item) => (
                    <span key={item?.id ?? item?.name ?? Math.random()}>{item?.category ?? 'fashion'}</span>
                  ))}
                </div>

                <div className={styles.footer}>
                  <Button as="a" href={`/explore/${primary?.id ?? 'jacket-001'}`} variant="outline" size="sm">
                    View pieces
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
