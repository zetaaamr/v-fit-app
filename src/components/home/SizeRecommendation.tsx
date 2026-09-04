import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import styles from './SizeRecommendation.module.css';

export function SizeRecommendation() {
  return (
    <section className={styles.wrapper}>
      <Container size="xl">
        <div className={styles.inner}>

          <div className={styles.content}>
            <span className={styles.eyebrow}>Smart Sizing</span>
            <h2 className={styles.title}>THE RIGHT SIZE, BEFORE YOU ORDER.</h2>
            <p className={styles.description}>
              V-FIT combines your profile with garment measurements to recommend the
              size most likely to fit you comfortably.
            </p>
          </div>

          <div className={styles.preview} aria-hidden="true">
            <p className={styles.garmentLabel}>Structured Linen Blazer &nbsp;·&nbsp; Sand</p>

            <div className={styles.previewHeader}>
              <div className={styles.sizeGroup}>
                <span className={styles.previewLabel}>Recommended Size</span>
                <div className={styles.sizeValue}>M</div>
              </div>
              <div>
                <div className={styles.confidenceBadge}>
                  <CheckCircle2 size={14} />
                  94% FIT
                </div>
              </div>
            </div>

            <div className={styles.whySection}>
              <span className={styles.whyLabel}>Why this size?</span>
              <p className={styles.whyText}>
                Based on your profile and this garment&apos;s size chart, M offers
                the best balance for your preferred fit.
              </p>
            </div>
          </div>

        </div>
      </Container>
    </section>
  );
}
