'use client';

import React from 'react';
import { CheckCircle2, Info } from 'lucide-react';
import type { Product, User } from '@/types';
import {
  formatConfidence,
  recommendSize,
} from '@/lib/size';
import styles from './SizeRecommendation.module.css';

export interface SizeRecommendationProps {
  product: Product;
  user: User;
}

export function SizeRecommendation({
  product,
  user,
}: SizeRecommendationProps) {
  const recommendation =
    recommendSize({
      product,
      measurements: user.measurements,
      preferredFit: user.preferredFit,
    });

  return (
    <section
      className={styles.wrapper}
      aria-labelledby="size-recommendation-title"
    >
      <div className={styles.header}>
        <div>
          <p className={styles.eyebrow}>
            Smart Sizing
          </p>

          <h2
            id="size-recommendation-title"
            className={styles.title}
          >
            Find your best fit.
          </h2>
        </div>

        <span className={styles.confidence}>
          <CheckCircle2
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
          />

          {formatConfidence(
            recommendation.confidence
          )}{' '}
          fit
        </span>
      </div>

      <div className={styles.recommendation}>
        <div className={styles.primary}>
          <span className={styles.label}>
            Recommended size
          </span>

          <span className={styles.size}>
            {recommendation.size}
          </span>
        </div>

        <div className={styles.reason}>
          <div className={styles.reasonHeader}>
            <Info
              size={15}
              strokeWidth={1.5}
              aria-hidden="true"
            />

            <span>
              Why this size?
            </span>
          </div>

          <ul className={styles.explanation}>
            {recommendation.explanation.map(
              (item) => (
                <li key={item}>
                  {item}
                </li>
              )
            )}
          </ul>
        </div>
      </div>

      {recommendation.alternatives.length > 0 && (
        <div className={styles.alternatives}>
          <span className={styles.alternativesLabel}>
            Also consider
          </span>

          <div className={styles.alternativeList}>
            {recommendation.alternatives.map(
              (item) => (
                <span
                  key={item.size}
                  className={styles.alternative}
                >
                  {item.size}
                </span>
              )
            )}
          </div>
        </div>
      )}

      <p className={styles.disclaimer}>
        Recommendation is based on your saved profile
        and this garment&apos;s size chart.
      </p>
    </section>
  );
}