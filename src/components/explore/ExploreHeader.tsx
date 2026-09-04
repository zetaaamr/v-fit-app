import { Container } from '@/components/ui/Container';
import styles from './ExploreHeader.module.css';

export function ExploreHeader() {
  return (
    <header className={styles.header}>
      <Container size="xl">
        <div className={styles.content}>
          <p className={styles.eyebrow}>THE V-FIT COLLECTION</p>

          <h1 className={styles.title}>
            FIND YOUR
            <span> NEXT LOOK.</span>
          </h1>

          <p className={styles.description}>
            Explore pieces selected for modern wardrobes, then see how they
            work on you before you decide.
          </p>
        </div>
      </Container>
    </header>
  );
}