import React from 'react';
import Link from 'next/link';
import { Video } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { HeroShowcase } from './HeroShowcase';
import styles from './Hero.module.css';

export function Hero() {
  return (
    <section className={styles.hero} aria-labelledby="hero-headline">
      <Container size="2xl">
        <div className={styles.heroInner}>

          {/* ── Left: Editorial content ── */}
          <div className={styles.content}>
            <span className={styles.eyebrow}>Virtual try-on 3D · V·FIT 2026</span>
            <h1 id="hero-headline" className={styles.headline}>
              TEMUKAN
              <span className={styles.accentLine}>GAYAMU.</span>
            </h1>
            <p className={styles.subline}>
              Coba pakaian dan kacamata 3D langsung di webcam. Tampil percaya diri sebelum beli.
            </p>
            <div className={styles.actions}>
              <Link href="/try-on" className={styles.ctaPrimary}>
                <Video size={18} strokeWidth={1.75} aria-hidden="true" />
                Mulai Virtual Try-On
              </Link>
              <Link href="/explore" className={styles.ctaSecondary}>
                Lihat Koleksi
              </Link>
            </div>
          </div>

          {/* ── Right: real 3D products ── */}
          <HeroShowcase />

        </div>
      </Container>
    </section>
  );
}
