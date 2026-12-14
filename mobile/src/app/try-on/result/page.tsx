'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Shirt, Sparkles } from 'lucide-react';

import { getProductById } from '@/data/products';
import { Button } from '@/components/ui/Button';
import styles from './page.module.css';

function TryOnResultContent() {
  const searchParams = useSearchParams();
  const [resultImage, setResultImage] = useState<string>('');

  useEffect(() => {
    const raw = sessionStorage.getItem('vfit_tryon_result');
    if (!raw) {
      return;
    }

    try {
      const parsed = JSON.parse(raw) as {
        image?: string;
      };

      if (parsed.image) {
        setResultImage(parsed.image);
      }
    } catch {
      setResultImage('');
    }
  }, []);

  const productId = searchParams.get('product') ?? '';
  const product = useMemo(() => getProductById(productId), [productId]);
  const size = searchParams.get('size') ?? 'M';
  const color = searchParams.get('color') ?? product?.colors[0]?.name ?? 'Sand';

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.header}>
          <span className={styles.eyebrow}>TRY-ON RESULT</span>
          <h1 className={styles.title}>Look siap kamu coba</h1>
        </div>

        {resultImage ? (
          <div className={styles.resultLayout}>
            <div className={styles.imageWrap}>
              <img src={resultImage} alt="Virtual try-on result" className={styles.resultImage} />
            </div>

            <div className={styles.summary}>
              <div className={styles.badgeRow}>
                <Sparkles size={16} />
                <span>REKOMENDASI</span>
              </div>

              <h2>{product?.name ?? 'Produk terpilih'}</h2>
              <p>
                Warna: <strong>{color}</strong>
              </p>
              <p>
                Ukuran: <strong>{size}</strong>
              </p>

              <div className={styles.actions}>
                <Button type="button" variant="accent">
                  <Shirt size={16} />
                  Save look
                </Button>
                <Link href={product ? `/explore/${product.id}` : '/explore'} className={styles.secondaryLink}>
                  Kembali ke produk
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className={styles.emptyState}>
            <CheckCircle2 size={28} />
            <p>Belum ada hasil try-on yang dibuat. Kembali ke halaman try-on dan ambil foto Anda.</p>
            <Link href="/try-on" className={styles.primaryLink}>
              Buka Try-On
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default function TryOnResultPage() {
  return (
    <Suspense fallback={<div className={styles.page}>Memuat hasil try-on...</div>}>
      <TryOnResultContent />
    </Suspense>
  );
}
