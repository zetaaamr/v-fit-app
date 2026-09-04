'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Container } from '@/components/ui/Container';
import { ProductCard } from '@/components/product/ProductCard';
import { products } from '@/data/products';
import type { ClothingSize } from '@/types';
import {
  ExploreControls,
  type ExploreCategory,
} from './ExploreControls';
import styles from './ProductGrid.module.css';

export function ProductGrid() {
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [category, setCategory] =
    useState<ExploreCategory>('all');
  const [size, setSize] =
    useState<ClothingSize | 'all'>('all');
  const [showWishlistOnly, setShowWishlistOnly] = useState(false);
  const [wishlist, setWishlist] = useState<Set<string>>(
    () => new Set()
  );

  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return products.filter((product) => {
      const matchesQuery =
        normalizedQuery.length === 0 ||
        product.name.toLowerCase().includes(normalizedQuery) ||
        product.category.toLowerCase().includes(normalizedQuery) ||
        product.description.toLowerCase().includes(normalizedQuery);

      const matchesCategory =
        category === 'all' ||
        product.category === category;

      const matchesSize =
        size === 'all' ||
        product.sizes.includes(size);

      const matchesWishlist =
        !showWishlistOnly ||
        wishlist.has(product.id);

      return (
        matchesQuery &&
        matchesCategory &&
        matchesSize &&
        matchesWishlist
      );
    });
  }, [
    query,
    category,
    size,
    showWishlistOnly,
    wishlist,
  ]);

  const handleWishlist = (
    productId: string,
    isWishlisted: boolean
  ) => {
    setWishlist((current) => {
      const next = new Set(current);

      if (isWishlisted) {
        next.add(productId);
      } else {
        next.delete(productId);
      }

      return next;
    });
  };

  const handleTryOn = (productId: string) => {
    router.push(`/try-on?product=${encodeURIComponent(productId)}`);
  };

  const handleClear = () => {
    setQuery('');
    setCategory('all');
    setSize('all');
    setShowWishlistOnly(false);
  };

  const wishlistCount = wishlist.size;

  return (
    <section
      className={styles.section}
      aria-labelledby="collection-heading"
    >
      <Container size="xl">
        <ExploreControls
          query={query}
          category={category}
          size={size}
          showWishlistOnly={showWishlistOnly}
          wishlistCount={wishlistCount}
          resultCount={filteredProducts.length}
          onQueryChange={setQuery}
          onCategoryChange={setCategory}
          onSizeChange={setSize}
          onWishlistToggle={() =>
            setShowWishlistOnly((current) => !current)
          }
          onClear={handleClear}
        />

        <div className={styles.collectionHeader}>
          <div>
            <p className={styles.eyebrow}>
              SHOP THE COLLECTION
            </p>

            <h2
              id="collection-heading"
              className={styles.heading}
            >
              The Edit
            </h2>
          </div>
        </div>

        {filteredProducts.length > 0 ? (
          <div className={styles.grid}>
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isWishlisted={wishlist.has(product.id)}
                onWishlist={handleWishlist}
                onTryOn={handleTryOn}
              />
            ))}
          </div>
        ) : (
          <div className={styles.empty}>
            <span className={styles.emptyEyebrow}>
              NO MATCHES
            </span>

            <h3 className={styles.emptyTitle}>
              Nothing found just yet.
            </h3>

            <p className={styles.emptyDescription}>
              Try adjusting your search or removing one of the
              filters to discover more pieces.
            </p>

            <button
              type="button"
              className={styles.emptyButton}
              onClick={handleClear}
            >
              Clear filters
            </button>
          </div>
        )}
      </Container>
    </section>
  );
}