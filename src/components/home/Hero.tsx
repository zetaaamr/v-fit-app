import React from 'react';
import Link from 'next/link';
import { Container } from '@/components/ui/Container';
import styles from './Hero.module.css';

const PALETTE_SWATCHES = [
  { color: '#C9A96E', label: 'Gold' },
  { color: '#F5F3EE', label: 'Warm White' },
  { color: '#9E9B95', label: 'Stone' },
  { color: '#1A1A1A', label: 'Onyx' },
  { color: '#2E2E2E', label: 'Graphite' },
  { color: '#6B8F5E', label: 'Sage' },
];

export function Hero() {
  return (
    <section className={styles.hero} aria-labelledby="hero-headline">
      <Container size="2xl">
        <div className={styles.heroInner}>

          {/* ── Left: Editorial content ── */}
          <div className={styles.content}>
            <span className={styles.eyebrow} aria-hidden="true">
              — V·FIT 2026
            </span>
            <h1 id="hero-headline" className={styles.headline}>
              TEMUKAN
              <span className={styles.accentLine}>GAYAMU.</span>
            </h1>
            <p className={styles.subline}>
              Coba baju secara virtual. Tampil percaya diri sebelum beli.
            </p>
            <div className={styles.actions}>
              <Link href="/try-on" className={styles.ctaPrimary}>
                Mulai Virtual Try-On
              </Link>
              <Link href="/explore" className={styles.ctaSecondary}>
                Lihat Koleksi
              </Link>
            </div>
          </div>

          {/* ── Right: Fashion lookbook panel ── */}
          <div className={styles.visual} aria-hidden="true">
            <div className={styles.visualInner}>
              <div className={styles.lookbookLabel}>
                <span className={styles.lookbookEyebrow}>Koleksi</span>
                <span className={styles.lookbookTitle}>MUSIM INI</span>
              </div>

              <div className={styles.swatchGrid}>
                {PALETTE_SWATCHES.map((s) => (
                  <div
                    key={s.label}
                    className={styles.swatch}
                    style={{ backgroundColor: s.color }}
                    title={s.label}
                  />
                ))}
              </div>

              <div className={styles.lookbookAccentBar} />
              <div className={styles.lookbookAccentDot} />

              <div className={styles.lookbookCaption}>
                <span>Paleta warna editorial musim ini.</span>
                <span>Virtual Try-On · AR Fashion</span>
              </div>
            </div>
          </div>

        </div>
      </Container>
    </section>
  );
}
