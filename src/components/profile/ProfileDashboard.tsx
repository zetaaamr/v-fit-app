'use client';

import { Activity, Heart, Ruler, UserRound } from 'lucide-react';

import { getDemoUser } from '@/data/users';
import { products } from '@/data/products';

import styles from './ProfileDashboard.module.css';

const fitLabelMap = {
  slim: 'Slim fit',
  regular: 'Regular fit',
  relaxed: 'Relaxed fit',
  oversized: 'Oversized fit',
} as const;

export function ProfileDashboard() {
  const user = getDemoUser();
  const history = user.tryOnHistory.slice(0, 2);

  return (
    <div className={styles.wrapper}>
      <div className={styles.hero}>
        <div className={styles.avatar}>
          <UserRound size={32} />
        </div>

        <div>
          <span className={styles.eyebrow}>PROFILE</span>
          <h1 className={styles.title}>{user.name}</h1>
        </div>
      </div>

      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <Ruler size={18} />
          <span>Height</span>
          <strong>{user.measurements.height} cm</strong>
        </div>
        <div className={styles.statCard}>
          <Activity size={18} />
          <span>Body fit</span>
          <strong>{fitLabelMap[user.preferredFit]}</strong>
        </div>
        <div className={styles.statCard}>
          <Heart size={18} />
          <span>Saved looks</span>
          <strong>{user.savedLooks.length}</strong>
        </div>
      </div>

      <div className={styles.layout}>
        <section className={styles.panel}>
          <h2>Measurements</h2>
          <div className={styles.measurements}>
            <div>
              <span>Chest</span>
              <strong>{user.measurements.chest} cm</strong>
            </div>
            <div>
              <span>Waist</span>
              <strong>{user.measurements.waist} cm</strong>
            </div>
            <div>
              <span>Weight</span>
              <strong>{user.measurements.weight} kg</strong>
            </div>
          </div>
        </section>

        <section className={styles.panel}>
          <h2>Try-on history</h2>
          <div className={styles.historyList}>
            {history.map((id) => {
              const product = products.find((item) => item.id === id);

              return (
                <div key={id} className={styles.historyItem}>
                  <span className={styles.dot} />
                  <div>
                    <strong>{product?.name ?? 'Recent item'}</strong>
                    <p>{product?.category ?? 'Fashion'} · {product?.colors[0]?.name ?? 'Neutral'}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
