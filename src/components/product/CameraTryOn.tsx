'use client';

/* ==========================================================================
   V-FIT — Camera Try-On (3D)
   Webcam → MediaPipe PoseLandmarker (33 landmarks) → PoseSolver (position,
   scale, yaw, roll, joints) → 3D garment mesh (three.js) → composited on one
   canvas. Turning around shows the side and back of the garment.
   ========================================================================== */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  Camera,
  CameraOff,
  Download,
  Eye,
  EyeOff,
  Lightbulb,
  RotateCw,
  Sparkles,
  Video,
  VideoOff,
} from 'lucide-react';
import type { PoseLandmarker } from '@mediapipe/tasks-vision';

import type { ClothingSize, Product } from '@/types';
import { formatPrice } from '@/lib/utils';
import { Button } from '@/components/ui/Button';

import { detectLandmarks, loadPoseLandmarker } from '@/lib/tryon/pose-engine';
import type { Landmark } from '@/lib/tryon/pose-engine';
import { extractBodyPoints, smoothLandmarks } from '@/lib/tryon/body-detection';
import { GarmentRig } from '@/lib/tryon3d/garment-rig';
import type { RigPose } from '@/lib/tryon3d/garment-rig';
import { specFromProduct } from '@/lib/tryon3d/garment-spec';
import { PoseSolver, viewLabel } from '@/lib/tryon3d/pose-solver';
import { RigOverlay } from '@/lib/tryon3d/overlay-renderer';
import { drawSkeleton } from '@/lib/tryon3d/skeleton-overlay';

import { Garment3DViewer } from './Garment3DViewer';
import styles from './CameraTryOn.module.css';

export interface CameraTryOnProps {
  product: Product;
  selectedSize?: ClothingSize;
  selectedColor?: string;
}

type CameraState = 'idle' | 'requesting' | 'active' | 'denied' | 'error';
type MLState = 'idle' | 'loading' | 'ready' | 'error';

export function CameraTryOn({
  product,
  selectedSize,
  selectedColor,
}: CameraTryOnProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const rigRef = useRef<GarmentRig | null>(null);
  const overlayRef = useRef<RigOverlay | null>(null);

  const [cameraState, setCameraState] = useState<CameraState>('idle');
  const [mlState, setMLState] = useState<MLState>('idle');
  const [confidence, setConfidence] = useState(0);
  const [viewName, setViewName] = useState('Depan');
  const [showGarment, setShowGarment] = useState(true);
  const [showSkeleton, setShowSkeleton] = useState(false);

  const initialColor =
    product.colors.find(
      (c) => c.name.toLowerCase() === selectedColor?.toLowerCase()
    ) ?? product.colors[0];
  const [colorName, setColorName] = useState(initialColor?.name ?? '');
  const activeColor =
    product.colors.find((c) => c.name === colorName) ?? product.colors[0];
  const colorHex = activeColor?.hex ?? '#7B6958';
  const size: ClothingSize = selectedSize ?? 'M';

  // ── 3D garment rig (rebuilt when the product / size changes) ────────────────

  const colorRef = useRef(colorHex);
  useEffect(() => {
    colorRef.current = colorHex;
    rigRef.current?.setColor(colorHex);
    // Also update the static dataset model color
    overlayRef.current?.setModelColor(colorHex);
  }, [colorHex]);

  useEffect(() => {
    const rig = new GarmentRig(specFromProduct(product, size), colorRef.current);
    rigRef.current = rig;
    return () => {
      rigRef.current = null;
      rig.dispose();
    };
  }, [product, size]);

  const showGarmentRef = useRef(showGarment);
  const showSkeletonRef = useRef(showSkeleton);
  useEffect(() => {
    showGarmentRef.current = showGarment;
    showSkeletonRef.current = showSkeleton;
  }, [showGarment, showSkeleton]);

  // ── Camera ────────────────────────────────────────────────────────────────

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraState('idle');
    setConfidence(0);
  }, []);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      return;
    }
    setCameraState('requesting');

    if (!landmarkerRef.current) {
      setMLState('loading');
      loadPoseLandmarker()
        .then((landmarker) => {
          landmarkerRef.current = landmarker;
          setMLState('ready');
        })
        .catch((err) => {
          console.error('[V-FIT] Failed to load pose model', err);
          setMLState('error');
        });
    } else {
      setMLState('ready');
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 960 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      video.srcObject = stream;
      await video.play();
      setCameraState('active');
    } catch (err) {
      const name = (err as Error).name;
      setCameraState(
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'denied'
          : 'error'
      );
    }
  }, []);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  // ── Render loop ───────────────────────────────────────────────────────────

  useEffect(() => {
    if (cameraState !== 'active') return;

    let raf = 0;
    let cancelled = false;
    let lastVideoTime = -1;
    let smoothed: Landmark[] | null = null;
    let lastUiUpdate = 0;
    let lastPose: RigPose | null = null;
    const solver = new PoseSolver();

    const ensureOverlay = (w: number, h: number): RigOverlay | null => {
      const rig = rigRef.current;
      if (!rig) return null;
      const cur = overlayRef.current;
      if (cur && cur.rig === rig && cur.width === w && cur.height === h) return cur;
      cur?.dispose();
      try {
        // Live try-on uses the deformable procedural rig. It remains attached
        // to the tracked landmarks instead of depending on a large static OBJ
        // loader that may flash or disappear while the camera is running.
        overlayRef.current = new RigOverlay(w, h, rig);
      } catch (err) {
        console.error('[V-FIT] WebGL unavailable', err);
        overlayRef.current = null;
      }
      return overlayRef.current;
    };

    const compositeOverlay = (
      ctx: CanvasRenderingContext2D,
      overlay: RigOverlay,
      w: number,
      h: number
    ) => {
      ctx.save();
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(overlay.canvas, 0, 0, w, h);
      ctx.restore();
    };

    const render = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState >= 2 && video.videoWidth > 0) {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');

        if (ctx) {
          // mirrored camera frame
          ctx.save();
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(video, 0, 0, w, h);
          ctx.restore();

          const landmarker = landmarkerRef.current;
          if (landmarker && video.currentTime !== lastVideoTime) {
            lastVideoTime = video.currentTime;
            try {
              const raw = detectLandmarks(landmarker, video);
              smoothed = raw ? smoothLandmarks(raw, smoothed) : null;
            } catch (err) {
              console.warn('[V-FIT] detection error', err);
              smoothed = null;
            }
          }

          const solved = smoothed ? solver.solve(smoothed, w, h) : null;
          const now = performance.now();

          if (solved) {
            lastPose = solved.pose;
            if (showGarmentRef.current) {
              const overlay = ensureOverlay(w, h);
              if (overlay) {
                overlay.rig.setPose(solved.pose);
                // Also update static dataset model position
                overlay.updateStaticPose(solved.pose);
                overlay.render();
                compositeOverlay(ctx, overlay, w, h);
              }
            }
            if (showSkeletonRef.current && smoothed) {
              const body = extractBodyPoints(smoothed, w, h);
              if (body) drawSkeleton(ctx, body);
            }
          } else if (lastPose) {
            const overlay = overlayRef.current;
            if (
              showGarmentRef.current &&
              overlay &&
              overlay.width === w &&
              overlay.height === h
            ) {
              overlay.rig.setPose(lastPose);
              overlay.updateStaticPose(lastPose);
              overlay.render();
              compositeOverlay(ctx, overlay, w, h);
            }
          }

          if (now - lastUiUpdate > 250) {
            lastUiUpdate = now;
            setConfidence(solved ? solved.confidence : 0);
            if (solved) setViewName(viewLabel(solved.yaw));
          }
        }
      }
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      overlayRef.current?.dispose();
      overlayRef.current = null;
    };
  }, [cameraState]);

  // ── Capture ───────────────────────────────────────────────────────────────

  const capture = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `vfit-${product.id}-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }, [product.id]);

  // ── Derived UI ────────────────────────────────────────────────────────────

  const bodyFound = confidence > 0;
  const statusText =
    mlState === 'loading'
      ? 'Loading ML model…'
      : mlState === 'error'
        ? 'ML model failed'
        : bodyFound
          ? `Tampak ${viewName}`
          : 'Looking for body…';
  const statusDot =
    mlState === 'loading'
      ? styles.statusDotLoading
      : bodyFound
        ? styles.statusDotActive
        : styles.statusDotInactive;

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <span className={styles.eyebrow}>Virtual Try-On · 3D + ML</span>
        <h1 className={styles.title}>See it on you, live</h1>
        <p className={styles.subtitle}>
          Model machine learning (MediaPipe Pose) membaca 33 titik tubuh dan
          arah badanmu, lalu baju 3D {product.name} dipasang dan ikut berputar.
          Coba menoleh atau berputar pelan untuk melihat sisi kiri, kanan, dan
          belakangnya.
        </p>
      </div>

      <div className={styles.content}>
        <div className={styles.cameraContainer}>
          <video
            ref={videoRef}
            className={styles.video}
            playsInline
            muted
            autoPlay
          />
          <canvas ref={canvasRef} className={styles.canvas} />

          {cameraState === 'active' && (
            <div className={styles.statusBadge}>
              <span className={`${styles.statusDot} ${statusDot}`} />
              {statusText}
            </div>
          )}

          {cameraState === 'active' && mlState === 'ready' && !bodyFound && (
            <div className={styles.hint}>
              Mundur sedikit sampai bahu dan pinggulmu terlihat jelas
            </div>
          )}

          {cameraState === 'active' && bodyFound && (
            <div className={styles.confidenceBar}>
              <span className={styles.confidenceLabel}>Confidence</span>
              <div className={styles.confidenceTrack}>
                <div
                  className={styles.confidenceFill}
                  style={{ width: `${Math.round(confidence * 100)}%` }}
                />
              </div>
              <span className={styles.confidenceValue}>
                {Math.round(confidence * 100)}%
              </span>
            </div>
          )}

          {cameraState === 'idle' && (
            <div className={styles.cameraOverlay}>
              <Camera size={48} strokeWidth={1} className={styles.cameraIcon} />
              <p>Nyalakan kamera untuk mulai virtual try-on 3D.</p>
              <Button variant="accent" size="md" onClick={startCamera}>
                <Video size={16} strokeWidth={1.5} />
                Nyalakan Kamera
              </Button>
            </div>
          )}

          {cameraState === 'requesting' && (
            <div className={styles.cameraOverlay}>
              <div className={styles.loadingSpinner} />
              <p>Meminta izin akses kamera…</p>
            </div>
          )}

          {(cameraState === 'denied' || cameraState === 'error') && (
            <div className={styles.cameraOverlay}>
              <CameraOff size={48} strokeWidth={1} className={styles.cameraIcon} />
              <p>
                {cameraState === 'denied'
                  ? 'Akses kamera ditolak. Izinkan kamera lewat ikon gembok di address bar, lalu coba lagi.'
                  : 'Kamera tidak bisa diakses. Pastikan ada webcam dan tidak dipakai aplikasi lain.'}
              </p>
              <Button variant="outline" size="sm" onClick={startCamera}>
                Coba Lagi
              </Button>
            </div>
          )}

          {cameraState === 'active' && mlState === 'error' && (
            <div className={styles.cameraOverlay}>
              <p>
                Model ML gagal dimuat. Jalankan <code>npm run setup:ml</code>{' '}
                lalu refresh halaman.
              </p>
            </div>
          )}

          {cameraState === 'active' && bodyFound && (
            <div className={styles.captureBtn}>
              <Button variant="accent" size="sm" onClick={capture}>
                <Download size={14} strokeWidth={1.5} />
                Capture
              </Button>
            </div>
          )}
        </div>

        <div className={styles.sidebar}>
          <div className={styles.productCard}>
            <div className={styles.viewerBox}>
              <Garment3DViewer
                product={product}
                color={colorHex}
                size={size}
                interactive
                showViewButtons
              />
            </div>
            <div className={styles.productInfo}>
              <span className={styles.productCategory}>{product.category}</span>
              <span className={styles.productName}>{product.name}</span>
              <span className={styles.productPrice}>
                {formatPrice(product.price)}
              </span>
              <div className={styles.productMeta}>
                <span>
                  <strong>Color</strong> {activeColor?.name}
                </span>
                <span>
                  <strong>Size</strong> {size}
                </span>
              </div>
            </div>
          </div>

          <div className={styles.swatches} role="group" aria-label="Pilih warna">
            {product.colors.map((c) => (
              <button
                key={c.name}
                type="button"
                title={c.name}
                aria-label={c.name}
                aria-pressed={c.name === activeColor?.name}
                className={`${styles.swatch} ${
                  c.name === activeColor?.name ? styles.swatchActive : ''
                }`}
                style={{ background: c.hex }}
                onClick={() => setColorName(c.name)}
              />
            ))}
          </div>

          <div className={styles.controls}>
            {cameraState !== 'active' ? (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                onClick={startCamera}
                loading={cameraState === 'requesting'}
              >
                <Video size={16} strokeWidth={1.5} />
                Nyalakan Kamera
              </Button>
            ) : (
              <>
                <div className={styles.controlRow}>
                  <Button
                    variant={showGarment ? 'accent' : 'outline'}
                    size="md"
                    onClick={() => setShowGarment((v) => !v)}
                  >
                    {showGarment ? (
                      <Eye size={14} strokeWidth={1.5} />
                    ) : (
                      <EyeOff size={14} strokeWidth={1.5} />
                    )}
                    Pakaian
                  </Button>
                  <Button
                    variant={showSkeleton ? 'accent' : 'outline'}
                    size="md"
                    onClick={() => setShowSkeleton((v) => !v)}
                  >
                    <Activity size={14} strokeWidth={1.5} />
                    Skeleton
                  </Button>
                </div>
                <Button variant="ghost" size="sm" fullWidth onClick={stopCamera}>
                  <VideoOff size={14} strokeWidth={1.5} />
                  Matikan Kamera
                </Button>
              </>
            )}
          </div>

          <div className={styles.tips}>
            <p className={styles.tipsTitle}>Tips untuk hasil terbaik</p>
            <div className={styles.tipsList}>
              {[
                'Berdiri agak mundur agar bahu sampai pinggul (idealnya sampai lutut) terlihat',
                'Putar badan pelan-pelan untuk melihat sisi kiri, kanan, dan belakang',
                'Pencahayaan terang dan background polos membuat deteksi lebih stabil',
              ].map((tip, i) => (
                <div key={tip} className={styles.tipItem}>
                  {i === 1 ? (
                    <RotateCw size={14} strokeWidth={1.5} className={styles.tipIcon} />
                  ) : (
                    <Lightbulb size={14} strokeWidth={1.5} className={styles.tipIcon} />
                  )}
                  <span>{tip}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className={styles.footer}>
        <Link href={`/explore/${product.id}`} className={styles.backLink}>
          <ArrowLeft size={14} strokeWidth={1.5} aria-hidden="true" />
          Back to product
        </Link>
        <span className={styles.mlBadge}>
          <Sparkles size={12} strokeWidth={1.5} />
          MediaPipe Pose + three.js
        </span>
      </div>
    </div>
  );
}
