import React from 'react';
import { Container } from '@/components/ui/Container';
import styles from './HowItWorks.module.css';

const STEPS = [
  {
    number: '01',
    title: 'Pilih Pakaian',
    desc: 'Browse koleksi kami dan pilih pakaian yang ingin kamu coba.',
  },
  {
    number: '02',
    title: 'Coba Virtual',
    desc: 'Gunakan kamera atau upload foto untuk melihat pakaian langsung di badanmu.',
  },
  {
    number: '03',
    title: 'Belanja Percaya Diri',
    desc: 'Dapatkan rekomendasi ukuran yang tepat dan belanja tanpa ragu.',
  },
];

export function HowItWorks() {
  return (
    <section className={styles.wrapper}>
      <Container size="xl">
        <div className={styles.inner}>
          <div className={styles.header}>
            <h2 className={styles.title}>BELANJA LEBIH PERCAYA DIRI.</h2>
            <p className={styles.description}>
              Dari memilih ukuran yang tepat hingga melihat pakaian sesuai gaya hidupmu —
              V-FIT membantu kamu membuat keputusan fashion yang lebih baik sebelum membeli.
            </p>
          </div>
          
          <div className={styles.steps}>
            {STEPS.map((step) => (
              <div key={step.number} className={styles.step}>
                <span className={styles.stepNumber} aria-hidden="true">{step.number}</span>
                <h3 className={styles.stepTitle}>{step.title}</h3>
                <p className={styles.stepDesc}>{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}
