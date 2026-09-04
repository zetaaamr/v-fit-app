'use client';

import React from 'react';
import { Heart, RotateCcw, Search } from 'lucide-react';
import type { ClothingSize, ProductCategory } from '@/types';
import { Button } from '@/components/ui/Button';
import styles from './ExploreControls.module.css';

export type ExploreCategory = 'all' | ProductCategory;

export interface ExploreControlsProps {
  query: string;
  category: ExploreCategory;
  size: ClothingSize | 'all';
  showWishlistOnly: boolean;
  wishlistCount: number;
  resultCount: number;
  onQueryChange: (value: string) => void;
  onCategoryChange: (value: ExploreCategory) => void;
  onSizeChange: (value: ClothingSize | 'all') => void;
  onWishlistToggle: () => void;
  onClear: () => void;
}

const CATEGORIES: Array<{
  value: ExploreCategory;
  label: string;
}> = [
  { value: 'all', label: 'All' },
  { value: 'top', label: 'Tops' },
  { value: 'bottom', label: 'Bottoms' },
  { value: 'dress', label: 'Dresses' },
];

const SIZES: Array<ClothingSize> = [
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
];

export function ExploreControls({
  query,
  category,
  size,
  showWishlistOnly,
  wishlistCount,
  resultCount,
  onQueryChange,
  onCategoryChange,
  onSizeChange,
  onWishlistToggle,
  onClear,
}: ExploreControlsProps) {
  const hasFilters =
    query.trim().length > 0 ||
    category !== 'all' ||
    size !== 'all' ||
    showWishlistOnly;

  return (
    <div className={styles.wrapper}>
      <div className={styles.topRow}>
        <div className={styles.search}>
          <label htmlFor="explore-search" className={styles.visuallyHidden}>
            Search products
          </label>

          <Search
            size={17}
            strokeWidth={1.5}
            className={styles.searchIcon}
            aria-hidden="true"
          />

          <input
            id="explore-search"
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Search the collection"
            className={styles.searchInput}
            autoComplete="off"
          />
        </div>

        <div className={styles.meta}>
          <span className={styles.resultCount}>
            {resultCount} {resultCount === 1 ? 'piece' : 'pieces'}
          </span>

          {hasFilters && (
            <button
              type="button"
              className={styles.clearButton}
              onClick={onClear}
            >
              <RotateCcw size={13} strokeWidth={1.5} aria-hidden="true" />
              Clear
            </button>
          )}
        </div>
      </div>

      <div className={styles.bottomRow}>
        <div
          className={styles.categoryGroup}
          aria-label="Filter by category"
        >
          {CATEGORIES.map((item) => {
            const isActive = category === item.value;

            return (
              <button
                key={item.value}
                type="button"
                className={`${styles.categoryButton} ${
                  isActive ? styles.categoryButtonActive : ''
                }`}
                aria-pressed={isActive}
                onClick={() => onCategoryChange(item.value)}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className={styles.secondaryControls}>
          <label htmlFor="explore-size" className={styles.selectLabel}>
            Size
          </label>

          <select
            id="explore-size"
            value={size}
            onChange={(event) =>
              onSizeChange(event.target.value as ClothingSize | 'all')
            }
            className={styles.select}
          >
            <option value="all">All sizes</option>

            {SIZES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={`${styles.wishlistButton} ${
              showWishlistOnly ? styles.wishlistButtonActive : ''
            }`}
            aria-pressed={showWishlistOnly}
            onClick={onWishlistToggle}
          >
            <Heart
              size={15}
              strokeWidth={1.5}
              fill={showWishlistOnly ? 'currentColor' : 'none'}
              aria-hidden="true"
            />

            <span>Wishlist</span>

            <span className={styles.wishlistCount}>
              {wishlistCount}
            </span>
          </button>
        </div>
      </div>

      {hasFilters && (
        <p className={styles.filterSummary} aria-live="polite">
          Showing {resultCount} {resultCount === 1 ? 'piece' : 'pieces'}
          {category !== 'all' ? ` in ${getCategoryLabel(category)}` : ''}
          {size !== 'all' ? ` available in ${size}` : ''}
          {showWishlistOnly ? ' from your wishlist' : ''}
          {query.trim() ? ` matching “${query.trim()}”` : ''}
        </p>
      )}
    </div>
  );
}

function getCategoryLabel(category: ExploreCategory): string {
  const match = CATEGORIES.find((item) => item.value === category);

  return match?.label ?? 'All';
}