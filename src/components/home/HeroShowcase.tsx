'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Video } from 'lucide-react';
import { products } from '@/data/products';
import { getModelById } from '@/data/dataset';
import { cn, formatPrice } from '@/lib/utils';
import type { ShowcaseScene } from './showcase-scene';
import styles from './HeroShowcase.module.css';

const ITEMS = products.flatMap((product) => {
  const model = getModelById(product.id);
  // silver frame for the glasses; garments keep their first swatch
  const swatch = (model?.faceRig && product.colors.find((c) => c.name === 'Silver')) || product.colors[0];
  return model && swatch ? [{ product, model, swatch, original: swatch === product.colors[0] }] : [];
});
const FIRST = ITEMS.find((i) => i.product.id === 'jacket-001') ?? ITEMS[0];
const GLASSES = ITEMS.find((i) => i.model.faceRig);

export function HeroShowcase() {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ShowcaseScene | null>(null);
  const dragX = useRef<number | null>(null);
  const [activeId, setActiveId] = useState(FIRST.product.id);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const wantedRef = useRef(activeId);

  const active = ITEMS.find((i) => i.product.id === activeId) ?? FIRST;

  const show = async (entry: (typeof ITEMS)[number]) => {
    const scene = sceneRef.current;
    if (!scene) return;
    wantedRef.current = entry.product.id;
    setActiveId(entry.product.id);
    setState('loading');
    // a newer choice (or an unmount) makes this result irrelevant
    const current = () => wantedRef.current === entry.product.id && sceneRef.current === scene;
    try {
      await scene.show(entry.model, entry.swatch.hex, entry.original);
      if (current()) setState('ready');
    } catch {
      if (current()) setState('error');
    }
  };

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    let closed = false;
    let visible = true;
    const sync = () => sceneRef.current?.setRunning(visible && !document.hidden);
    const size = new ResizeObserver(() => sceneRef.current?.resize(host.clientWidth, host.clientHeight));
    const view = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      sync();
    });

    // three.js only in the browser, once the page itself is readable
    import('./showcase-scene')
      .then(({ ShowcaseScene }) => {
        if (closed) return;
        const scene = new ShowcaseScene(canvas, matchMedia('(prefers-reduced-motion: reduce)').matches);
        sceneRef.current = scene;
        scene.resize(host.clientWidth, host.clientHeight);
        size.observe(host);
        view.observe(host);
        document.addEventListener('visibilitychange', sync);
        sync();
        // the glasses are decoration next to the first garment: a failure must not hide it
        if (GLASSES) scene.load(GLASSES.model, GLASSES.swatch.hex, GLASSES.original).catch(() => {});
        return show(FIRST);
      })
      .catch(() => {
        if (!closed) setState('error');
      });

    return () => {
      closed = true;
      size.disconnect();
      view.disconnect();
      document.removeEventListener('visibilitychange', sync);
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  const endDrag = () => {
    dragX.current = null;
  };

  return (
    <div className={styles.stage}>
      <div
        ref={hostRef}
        className={styles.canvasHost}
        onPointerDown={(e) => {
          dragX.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (dragX.current === null) return;
          sceneRef.current?.turn((e.clientX - dragX.current) * 0.008);
          dragX.current = e.clientX;
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className={styles.halo} aria-hidden="true" />
        <canvas
          ref={canvasRef}
          className={cn(styles.canvas, state !== 'error' && styles.canvasOn)}
          role="img"
          aria-label={`Model 3D ${active.product.name}`}
        />
        {state === 'loading' && <span className={styles.spinner} role="status" aria-label="Memuat model 3D" />}
        {state === 'error' && <p className={styles.error}>Model 3D tidak dapat ditampilkan.</p>}
      </div>

      <div className={styles.rail} role="group" aria-label="Pilih produk 3D">
        {ITEMS.map((entry) => (
          <button
            key={entry.product.id}
            type="button"
            className={cn(styles.thumb, entry.product.id === activeId && styles.thumbActive)}
            aria-label={entry.product.name}
            aria-pressed={entry.product.id === activeId}
            title={entry.product.name}
            onClick={() => show(entry)}
          >
            <Image src={entry.product.images[0].src} alt="" fill sizes="64px" className={styles.thumbImage} />
          </button>
        ))}
      </div>

      <div className={styles.panel}>
        <div className={styles.panelText} aria-live="polite">
          <span className={styles.panelName}>{active.product.name}</span>
          <span className={styles.panelPrice}>{formatPrice(active.product.price)}</span>
        </div>
        <Link
          href={`/explore/${active.product.id}`}
          className={styles.detailLink}
          aria-label={`Detail ${active.product.name}`}
        >
          <ArrowUpRight size={18} strokeWidth={1.5} aria-hidden="true" />
        </Link>
        <Link href={`/try-on?product=${active.product.id}`} className={styles.tryLink}>
          <Video size={16} strokeWidth={1.75} aria-hidden="true" />
          Coba live
        </Link>
      </div>
    </div>
  );
}
