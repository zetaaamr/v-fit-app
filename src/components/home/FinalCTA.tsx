import React from 'react';
import { Container } from '@/components/ui/Container';
import { Button } from '@/components/ui/Button';
import styles from './FinalCTA.module.css';

export function FinalCTA() {
  return (
    <section className={styles.wrapper}>
      <Container size="xl">
        <div className={styles.inner}>
          <span className={styles.eyebrow}>V-FIT</span>
          <h2 className={styles.title}>READY TO SEE YOUR NEXT LOOK?</h2>
          <p className={styles.description}>
            Try a piece virtually, find your best fit, and shop with more confidence.
          </p>
          <div className={styles.actions}>
            {/* On dark bg: accent fills nicely */}
            <Button as="a" href="/try-on" variant="accent" size="lg">
              Try It On
            </Button>
            {/* Secondary on dark: use ghost which shows white text */}
            <Button
              as="a"
              href="/explore"
              variant="ghost"
              size="lg"
              style={{ color: 'rgba(247,245,240,0.8)', borderColor: 'rgba(247,245,240,0.25)' }}
            >
              Explore Collection
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
