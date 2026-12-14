'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Heart, Trash2 } from 'lucide-react';

import { getDemoUser } from '@/data/users';
import { products } from '@/data/products';
import { Button } from '@/components/ui/Button';
import { formatPrice } from '@/lib/utils';

import styles from './WishlistGrid.module.css';

export function WishlistGrid() {
  const demoUser = getDemoUser();
  const savedIds = demoUser.savedLooks.length > 0 ? ['jacket-001', 'dress-001', 'trouser-001'] : [];
  const [wishlist, setWishlist] = useState<string[]>(savedIds);

  const items = useMemo(
    () => products.filter((product) => wishlist.includes(product.id)),
    [wishlist]
  );

  const removeItem = (id: string) => {
    setWishlist((current) => current.filter((item) => item !== id));
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}>MY WISHLIST</span>
          <h1 className={styles.title}>Saved pieces</h1>
        </div>
        <div className={styles.savedCount}>
          <Heart size={16} />
          {items.length} items
        </div>
      </div>

      {items.length === 0 ? (
        <div className={styles.emptyState}>
          <Heart size={32} />
          <h2>No pieces saved yet</h2>
          <p>Start saving looks you love while browsing the collection.</p>
          <Link href="/explore" className={styles.primaryLink}>
            Go to collection
          </Link>
        </div>
      ) : (
        <div className={styles.grid}>
          {items.map((product) => (
            <article key={product.id} className={styles.card}>
              <div className={styles.image}>
                <Image
                  src={product.images[0].src}
                  alt={product.images[0].alt}
                  fill
                  sizes="(max-width: 860px) 100vw, 400px"
                  className={styles.photo}
                />
                <span className={styles.category}>{product.category}</span>
              </div>

              <div className={styles.body}>
                <div className={styles.metaRow}>
                  <h2>{product.name}</h2>
                  <button type="button" onClick={() => removeItem(product.id)} aria-label={`Remove ${product.name}`}>
                    <Trash2 size={16} />
                  </button>
                </div>

                <p>{product.description}</p>

                <div className={styles.footer}>
                  <strong>{formatPrice(product.price)}</strong>
                  <Button as="a" href={`/explore/${product.id}`} variant="outline" size="sm">
                    View item
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
