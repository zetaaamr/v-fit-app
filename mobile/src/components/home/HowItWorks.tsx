import React from 'react';
import { Shirt, ShoppingBag, Video } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import styles from './HowItWorks.module.css';

const STEPS = [
  {
    number: '01',
    icon: Shirt,
    title: 'Pilih Pakaian',
    desc: 'Browse koleksi kami dan pilih pakaian yang ingin kamu coba.',
  },
  {
    number: '02',
    icon: Video,
    title: 'Coba Virtual',
    desc: 'Gunakan kamera atau upload foto untuk melihat pakaian langsung di badanmu.',
  },
  {
    number: '03',
    icon: ShoppingBag,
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
                <div className={styles.stepTop} aria-hidden="true">
                  <span className={styles.stepIcon}><step.icon size={22} strokeWidth={1.5} /></span>
                  <span className={styles.stepNumber}>{step.number}</span>
                </div>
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
