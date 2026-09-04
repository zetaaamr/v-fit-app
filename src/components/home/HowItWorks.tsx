import React from 'react';
import { Container } from '@/components/ui/Container';
import styles from './HowItWorks.module.css';

const STEPS = [
  {
    number: '01',
    title: 'Try',
    desc: 'Choose a piece and see it on you virtually.',
  },
  {
    number: '02',
    title: 'Fit',
    desc: 'Get a smart size recommendation based on your profile and the garment.',
  },
  {
    number: '03',
    title: 'Style',
    desc: 'Discover combinations that complete the look.',
  },
];

export function HowItWorks() {
  return (
    <section className={styles.wrapper}>
      <Container size="xl">
        <div className={styles.inner}>
          <div className={styles.header}>
            <h2 className={styles.title}>SHOP WITH MORE CONFIDENCE.</h2>
            <p className={styles.description}>
              From choosing the right size to seeing how a piece works with your
              wardrobe, V-FIT helps you make better fashion decisions before you buy.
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
