import React from 'react';
import Image from 'next/image';
import { Shirt, Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import styles from './Hero.module.css';

export function Hero() {
  return (
    <section className={styles.hero} aria-labelledby="hero-headline">
      <Container size="2xl">
        <div className={styles.heroInner}>
          
          {/* ── Left: Content ── */}
          <div className={styles.content}>
            <span className={styles.eyebrow}>
              Virtual Fashion &middot; Smart Fit &middot; Confident Style
            </span>
            <h1 id="hero-headline" className={styles.headline}>
              YOUR NEXT LOOK,
              <span className={styles.accent}>ON YOU.</span>
            </h1>
            <p className={styles.subline}>
              Try clothes virtually, find your best fit, and shop with more confidence.
            </p>
            <div className={styles.actions}>
              <Button 
                as="a"
                href="/try-on"
                variant="primary" 
                size="lg" 
              >
                Try It On
              </Button>
              <Button 
                as="a"
                href="/explore"
                variant="secondary" 
                size="lg" 
              >
                Explore Collection &rarr;
              </Button>
            </div>
          </div>

          {/* ── Right: Visual ── */}
          <div className={styles.visual}>
            <div className={styles.imageWrapper}>
              <Image
                src="/images/home-hero.png"
                alt="Fashion model wearing a minimal oversized blazer"
                fill
                priority
                sizes="(max-width: 1023px) 100vw, 60vw"
                className={styles.image}
              />
            </div>

            {/* Floating UI Cards */}
            <div className={`${styles.floatingCard} ${styles.cardA}`} aria-hidden="true">
              <div className={styles.cardIcon}>
                <Shirt size={16} />
              </div>
              <div className={styles.cardText}>
                <span className={styles.cardLabel}>Virtual Try-On</span>
                <span className={styles.cardValue}>Essential Oversized Tee</span>
              </div>
            </div>

            <div className={`${styles.floatingCard} ${styles.cardB}`} aria-hidden="true">
              <div className={styles.cardIcon}>
                <Check size={16} className={styles.cardHighlight} />
              </div>
              <div className={styles.cardText}>
                <span className={styles.cardLabel}>Recommended Size</span>
                <span className={styles.cardValue}>
                  M &middot; <span className={styles.cardHighlight}>94% Fit</span>
                </span>
              </div>
            </div>
            
          </div>
          
        </div>
      </Container>
    </section>
  );
}
