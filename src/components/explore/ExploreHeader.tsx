import { Container } from '@/components/ui/Container';
import styles from './ExploreHeader.module.css';

export function ExploreHeader() {
  return (
    <header className={styles.header}>
      <Container size="xl">
        <div className={styles.content}>
          <p className={styles.eyebrow}>KOLEKSI V-FIT</p>

          <h1 className={styles.title}>
            KOLEKSI
            <span> TERBARU.</span>
          </h1>

          <p className={styles.description}>
            Temukan pakaian pilihan untuk lemari pakaian modern. Coba langsung
            di badanmu sebelum kamu memutuskan.
          </p>
        </div>
      </Container>
    </header>
  );
}