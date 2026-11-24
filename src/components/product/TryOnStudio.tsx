'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FilesetResolver,
  ImageSegmenter,
  PoseLandmarker,
} from '@mediapipe/tasks-vision';
import {
  Camera,
  CheckCircle2,
  ImageDown,
  RefreshCcw,
  Sparkles,
  Upload,
} from 'lucide-react';

import type { ClothingSize, Product } from '@/types';
import { Button } from '@/components/ui/Button';
import {
  computeGarmentRect,
  computeSizeScaleFactor,
  isLandmarkUsable,
  normToFrame,
  smoothGarmentRect,
} from '@/lib/tryon/geometry';
import type { CoverLayout, GarmentRect, NormLandmark } from '@/lib/tryon/geometry';

import styles from './TryOnStudio.module.css';

// ─── Props ────────────────────────────────────────────────────────────────────

interface TryOnStudioProps {
  product?: Product;
  selectedSize?: ClothingSize;
  selectedColor?: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const SEGMENTATION_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

/** 10 MB – generous limit that covers high-res phone photos without blocking reasonable use. */
const MAX_UPLOAD_SIZE = 10 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

/** Pose detection runs at ~15 fps (every 66 ms). */
const POSE_INTERVAL_MS = 66;
/** Segmentation runs at ~5.5 fps (every 180 ms). */
const SEG_INTERVAL_MS = 180;

// ─── Garment SVG fallback ─────────────────────────────────────────────────────

/**
 * Builds a category-specific SVG garment silhouette colored with the selected
 * color swatch. Used when no matching raster asset exists for the chosen color.
 *
 * SVGs use a fixed viewBox so the caller can resize freely. The hex color is
 * embedded directly — no untrusted external content is injected.
 */
function buildGarmentSvg(product: Product, color: string): string {
  const swatch =
    product.colors.find((c) => c.name === color) ??
    product.colors[0] ?? { name: 'Sand', hex: '#D9C5A6' };

  const f = swatch.hex; // fill shorthand

  // Highlight and shadow tones derived from fill for subtle depth.
  const hi = 'rgba(255,255,255,0.18)';
  const sh = 'rgba(0,0,0,0.12)';

  const shapes: Partial<Record<Product['category'] | 'default', string>> = {
    top: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 420">
  <!-- Body -->
  <path d="M120 70 C120 50 240 50 240 70 L262 130 L290 230 L70 230 L98 130 Z" fill="${f}" opacity="0.97"/>
  <!-- Left sleeve -->
  <path d="M120 70 L64 110 L50 210 L100 200 L118 130 Z" fill="${f}" opacity="0.95"/>
  <!-- Right sleeve -->
  <path d="M240 70 L296 110 L310 210 L260 200 L242 130 Z" fill="${f}" opacity="0.95"/>
  <!-- Torso below sleeves -->
  <path d="M100 200 L260 200 L270 350 L90 350 Z" fill="${f}" opacity="0.97"/>
  <!-- Collar shadow -->
  <path d="M148 68 C148 48 212 48 212 68 L200 90 L180 95 L160 90 Z" fill="${sh}" opacity="0.5"/>
  <!-- Shoulder highlight -->
  <path d="M118 72 L148 68 L180 80 L212 68 L242 72 L240 90 L180 98 L120 90 Z" fill="${hi}"/>
  <!-- Hem fold -->
  <rect x="90" y="344" width="180" height="10" rx="5" fill="${sh}" opacity="0.4"/>
</svg>`,

    outerwear: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 460">
  <!-- Body -->
  <path d="M108 68 C108 46 252 46 252 68 L282 150 L310 320 L50 320 L78 150 Z" fill="${f}" opacity="0.97"/>
  <!-- Left sleeve -->
  <path d="M108 68 L44 112 L28 290 L84 282 L106 160 Z" fill="${f}" opacity="0.95"/>
  <!-- Right sleeve -->
  <path d="M252 68 L316 112 L332 290 L276 282 L254 160 Z" fill="${f}" opacity="0.95"/>
  <!-- Lapel left -->
  <path d="M134 68 L110 130 L180 170 L180 90 Z" fill="${sh}" opacity="0.35"/>
  <!-- Lapel right -->
  <path d="M226 68 L250 130 L180 170 L180 90 Z" fill="${sh}" opacity="0.35"/>
  <!-- Button placket -->
  <rect x="174" y="90" width="12" height="230" rx="6" fill="${sh}" opacity="0.25"/>
  <!-- Shoulder highlight -->
  <path d="M108 70 L180 88 L252 70 L252 92 L180 110 L108 92 Z" fill="${hi}"/>
  <!-- Hem fold -->
  <rect x="50" y="314" width="260" height="10" rx="5" fill="${sh}" opacity="0.35"/>
</svg>`,

    bottom: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 480">
  <!-- Waistband -->
  <rect x="80" y="20" width="200" height="40" rx="10" fill="${f}" opacity="0.97"/>
  <!-- Left leg -->
  <path d="M80 55 L150 55 L158 300 L118 440 L72 440 L86 300 Z" fill="${f}" opacity="0.96"/>
  <!-- Right leg -->
  <path d="M210 55 L280 55 L274 300 L288 440 L242 440 L202 300 Z" fill="${f}" opacity="0.96"/>
  <!-- Crotch gusset -->
  <path d="M150 55 L180 110 L210 55 Z" fill="${f}" opacity="0.97"/>
  <!-- Waistband highlight -->
  <rect x="80" y="20" width="200" height="14" rx="7" fill="${hi}"/>
  <!-- Left crease -->
  <path d="M124 100 L118 400" stroke="${sh}" strokeWidth="4" strokeLinecap="round" opacity="0.4" fill="none"/>
  <!-- Right crease -->
  <path d="M246 100 L252 400" stroke="${sh}" strokeWidth="4" strokeLinecap="round" opacity="0.4" fill="none"/>
</svg>`,

    dress: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 580">
  <!-- Bodice -->
  <path d="M136 52 C136 34 224 34 224 52 L248 130 L262 220 L98 220 L112 130 Z" fill="${f}" opacity="0.97"/>
  <!-- Skirt flare -->
  <path d="M98 215 L262 215 L298 490 L62 490 Z" fill="${f}" opacity="0.96"/>
  <!-- Neckline detail -->
  <path d="M148 50 C148 36 212 36 212 50 L200 76 L180 82 L160 76 Z" fill="${sh}" opacity="0.4"/>
  <!-- Waist seam -->
  <path d="M98 215 Q180 230 262 215" fill="none" stroke="${sh}" strokeWidth="4" opacity="0.35"/>
  <!-- Left strap -->
  <path d="M148 50 L136 10 L124 50 Z" fill="${f}" opacity="0.9"/>
  <!-- Right strap -->
  <path d="M212 50 L224 10 L236 50 Z" fill="${f}" opacity="0.9"/>
  <!-- Skirt highlight -->
  <path d="M128 230 L108 480" stroke="${hi}" strokeWidth="8" strokeLinecap="round" opacity="0.5" fill="none"/>
  <!-- Hem -->
  <ellipse cx="180" cy="488" rx="118" ry="8" fill="${sh}" opacity="0.25"/>
</svg>`,
  };

  const svg = shapes[product.category] ?? shapes['top']!;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// ─── Garment asset resolution ─────────────────────────────────────────────────

/**
 * Determines whether the product's raster try-on image may be used for the
 * currently selected color.
 *
 * A raster asset is considered color-matched when the product data records an
 * explicit `tryOnImageColor` field that equals the selected color.  For
 * products that have a tryOnImage but no `tryOnImageColor`, the raster asset
 * is treated as color-unverified and the SVG fallback is used instead — this
 * prevents silently showing a "Cocoa" jacket for an "Ivory" selection.
 *
 * The Product type has been extended with the optional `tryOnImageColor` field.
 */
function resolveGarmentSource(
  product: Product,
  selectedColor: string,
): 'raster' | 'svg' {
  if (!product.tryOnImage) return 'svg';
  // If the product explicitly records which color the raster image depicts,
  // only use it for that specific color.
  const colorTag = (product as Product & { tryOnImageColor?: string }).tryOnImageColor;
  if (colorTag) {
    return colorTag === selectedColor ? 'raster' : 'svg';
  }
  // No color tag: cannot verify which color the raster depicts — use SVG.
  return 'svg';
}

// ─── Component ────────────────────────────────────────────────────────────────

export function TryOnStudio({
  product,
  selectedSize,
  selectedColor,
}: TryOnStudioProps) {
  const router = useRouter();

  // DOM refs (not in React state — these never trigger re-renders on change).
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const previewFrameRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Resource refs.
  const streamRef = useRef<MediaStream | null>(null);
  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);
  const imageSegmenterRef = useRef<ImageSegmenter | null>(null);
  const bodyMaskRef = useRef<{
    values: Float32Array;
    width: number;
    height: number;
  } | null>(null);

  // Animation frame handles.
  const poseFrameRef = useRef<number | null>(null);
  const segmentationFrameRef = useRef<number | null>(null);

  // Timestamps for throttling inference.
  const lastDetectionRef = useRef(0);
  const lastSegmentationRef = useRef(0);

  // Anti-stale-result token for uploaded photo processing.
  const lastUploadIdRef = useRef(0);

  // Phase 4A: ref to track active processing, not surfaced in UI.
  const isProcessingRef = useRef(false);

  // ── UI state ──────────────────────────────────────────────────────────────

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [showUploadPreview, setShowUploadPreview] = useState(false);
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);

  // Manual adjustment controls (combined additively with auto-pose).
  const [overlayScale, setOverlayScale] = useState(1);
  const [overlayX, setOverlayX] = useState(0);
  const [overlayY, setOverlayY] = useState(0);
  const [overlayRotation, setOverlayRotation] = useState(0);

  /**
   * Auto-pose holds the smoothed garment rectangle computed from MediaPipe
   * landmarks (in frame pixels, using GarmentRect coordinates).
   * null = no valid pose detected yet.
   */
  const [autoPose, setAutoPose] = useState<GarmentRect | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [garmentAsset, setGarmentAsset] = useState<string | null>(null);
  const [poseReady, setPoseReady] = useState(false);
  const [segmentationReady, setSegmentationReady] = useState(false);

  // ── Derived values ────────────────────────────────────────────────────────

  const activeColor = selectedColor ?? product?.colors[0]?.name ?? 'Sand';

  /**
   * SVG fallback data-URL, regenerated whenever product or color changes.
   * Always available as a last resort garment representation.
   */
  const garmentDataUrl = useMemo(
    () => (product ? buildGarmentSvg(product, activeColor) : ''),
    [product, activeColor],
  );

  /**
   * Size-aware proportional scale factor.
   * Applied once to the auto-pose geometry; never applied to manual scale.
   */
  const sizeScale = useMemo(
    () => (product ? computeSizeScaleFactor(product, selectedSize) : 1),
    [product, selectedSize],
  );

  // ── Garment asset loading ─────────────────────────────────────────────────

  /**
   * Loads the product's raster try-on image only when it is verified to match
   * the selected color (via tryOnImageColor). Falls back to null otherwise so
   * the garmentDataUrl SVG is used.
   *
   * Phase 4A: cancelled flag prevents setState after unmount.
   */
  useEffect(() => {
    setGarmentAsset(null);

    if (!product) return;

    const source = resolveGarmentSource(product, activeColor);
    if (source === 'svg' || !product.tryOnImage) return;

    let cancelled = false;
    const img = new Image();

    img.onload = () => {
      if (cancelled) return;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setCameraError('Browser tidak bisa menyiapkan gambar produk untuk try-on.');
        return;
      }
      // Crop tight margins and standardise output dimensions.
      const sx = img.naturalWidth * 0.14;
      const sy = img.naturalHeight * 0.03;
      const sw = img.naturalWidth * 0.72;
      const sh = img.naturalHeight * 0.94;
      canvas.width = 720;
      canvas.height = Math.round(720 * (sh / sw)); // preserve aspect ratio
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      setGarmentAsset(canvas.toDataURL('image/png'));
    };

    img.onerror = () => {
      if (!cancelled) {
        // Non-fatal: fall through to SVG fallback.
        setCameraError('Gambar produk untuk try-on gagal dimuat. Menggunakan ilustrasi.');
      }
    };

    img.src = product.tryOnImage;

    return () => {
      cancelled = true;
    };
  }, [product, activeColor]);

  // Reset autoPose when the input source changes so stale geometry doesn't
  // persist onto a new photo or when switching back to camera.
  useEffect(() => {
    setAutoPose(null);
  }, [uploadedImage, showUploadPreview]);

  // ── Camera lifecycle (Phase 4A preserved) ────────────────────────────────

  useEffect(() => {
    if (!product || showUploadPreview) return;

    let cancelled = false;

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Kamera browser tidak support di perangkat ini.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        setCameraReady(true);
        setCameraError(null);
      } catch (error: unknown) {
        if (cancelled && streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          return;
        }

        const name = error instanceof Error ? error.name : '';
        const msg =
          name === 'NotAllowedError'
            ? 'Izin kamera ditolak. Silakan izinkan akses kamera untuk menggunakan fitur ini.'
            : name === 'NotFoundError'
              ? 'Kamera tidak ditemukan. Pastikan perangkat kamera terhubung dan tersedia.'
              : 'Gagal mengakses kamera. Periksa izin dan perangkat kamera Anda.';
        setCameraError(msg);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setCameraReady(false);
    };
  }, [product, showUploadPreview]);

  // ── Pose Landmarker lifecycle (Phase 4A preserved) ────────────────────────

  useEffect(() => {
    if (!product) return;

    let cancelled = false;

    const load = async () => {
      poseLandmarkerRef.current?.close();
      poseLandmarkerRef.current = null;
      setPoseReady(false);

      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm',
        );
        const landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
        });

        if (cancelled) { landmarker.close(); return; }

        poseLandmarkerRef.current = landmarker;
        setPoseReady(true);
      } catch (error: unknown) {
        if (!cancelled) {
          const msg =
            error instanceof Error
              ? `Gagal memuat pose detection model: ${error.message}`
              : 'Gagal memuat pose detection model. Periksa koneksi internet Anda.';
          setCameraError(msg);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
      setPoseReady(false);
      poseLandmarkerRef.current?.close();
      poseLandmarkerRef.current = null;
      if (poseFrameRef.current) {
        cancelAnimationFrame(poseFrameRef.current);
        poseFrameRef.current = null;
      }
    };
  }, [product]);

  // ── Image Segmenter lifecycle (Phase 4A preserved) ────────────────────────

  useEffect(() => {
    if (!product) return;

    let cancelled = false;

    const load = async () => {
      imageSegmenterRef.current?.close();
      imageSegmenterRef.current = null;
      bodyMaskRef.current = null;
      setSegmentationReady(false);

      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm',
        );
        const segmenter = await ImageSegmenter.createFromOptions(vision, {
          baseOptions: { modelAssetPath: SEGMENTATION_MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          outputConfidenceMasks: true,
        });

        if (cancelled) { segmenter.close(); return; }

        imageSegmenterRef.current = segmenter;
        setSegmentationReady(true);
      } catch (error: unknown) {
        if (!cancelled) {
          const msg =
            error instanceof Error
              ? `Gagal memuat segmentation model: ${error.message}`
              : 'Gagal memuat segmentation model. Try-on tetap bisa memakai pose detection.';
          setCameraError(msg);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
      setSegmentationReady(false);
      imageSegmenterRef.current?.close();
      imageSegmenterRef.current = null;
      bodyMaskRef.current = null;
      if (segmentationFrameRef.current) {
        cancelAnimationFrame(segmentationFrameRef.current);
        segmentationFrameRef.current = null;
      }
    };
  }, [product]);

  // ── Garment alignment helper ──────────────────────────────────────────────

  /**
   * Computes a GarmentRect from a MediaPipe landmarks array and the
   * source element, then smooths into autoPose state.
   *
   * Uses geometry.ts helpers so the same logic applies to both live
   * camera and uploaded image paths.
   */
  const applyLandmarksToOverlay = (
    source: HTMLVideoElement | HTMLImageElement,
    landmarks: NormLandmark[],
  ) => {
    const frame = previewFrameRef.current;
    if (!frame) return;

    const srcW =
      source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
    const srcH =
      source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;

    if (!srcW || !srcH) return;

    const layout: CoverLayout = {
      frameW: frame.clientWidth || frame.getBoundingClientRect().width,
      frameH: frame.clientHeight || frame.getBoundingClientRect().height,
      sourceW: srcW,
      sourceH: srcH,
    };

    if (!layout.frameW || !layout.frameH) return;

    // Required landmarks: shoulders (11,12) and hips (23,24).
    const lm11 = landmarks[11];
    const lm12 = landmarks[12];
    const lm23 = landmarks[23];
    const lm24 = landmarks[24];

    if (
      !isLandmarkUsable(lm11) ||
      !isLandmarkUsable(lm12) ||
      !isLandmarkUsable(lm23) ||
      !isLandmarkUsable(lm24)
    ) {
      return;
    }

    const sl = normToFrame(lm11, layout);
    const sr = normToFrame(lm12, layout);
    const hl = normToFrame(lm23, layout);
    const hr = normToFrame(lm24, layout);

    // Optional lower-body landmarks (25–28).
    const lm25 = landmarks[25];
    const lm26 = landmarks[26];
    const lm27 = landmarks[27];
    const lm28 = landmarks[28];

    const kneeL = isLandmarkUsable(lm25) ? normToFrame(lm25, layout) : null;
    const kneeR = isLandmarkUsable(lm26) ? normToFrame(lm26, layout) : null;
    const ankleL = isLandmarkUsable(lm27) ? normToFrame(lm27, layout) : null;
    const ankleR = isLandmarkUsable(lm28) ? normToFrame(lm28, layout) : null;

    const kneeMid =
      kneeL && kneeR
        ? { x: (kneeL.x + kneeR.x) / 2, y: (kneeL.y + kneeR.y) / 2 }
        : kneeL ?? kneeR;

    const ankleMid =
      ankleL && ankleR
        ? { x: (ankleL.x + ankleR.x) / 2, y: (ankleL.y + ankleR.y) / 2 }
        : ankleL ?? ankleR;

    const rect = computeGarmentRect(
      product?.category ?? 'top',
      sl, sr, hl, hr,
      kneeMid ?? null,
      ankleMid ?? null,
      sizeScale,
    );

    if (!rect) return;

    setAutoPose((prev) => (prev ? smoothGarmentRect(prev, rect, 0.35) : rect));
  };

  // ── Live camera pose detection loop ──────────────────────────────────────

  useEffect(() => {
    const video = videoRef.current;

    if (!video || !cameraReady || !poseReady || !poseLandmarkerRef.current || showUploadPreview) {
      if (poseFrameRef.current) {
        cancelAnimationFrame(poseFrameRef.current);
        poseFrameRef.current = null;
      }
      return;
    }

    const tick = () => {
      if (!video || video.readyState < 2) {
        poseFrameRef.current = requestAnimationFrame(tick);
        return;
      }

      const now = performance.now();
      if (now - lastDetectionRef.current > POSE_INTERVAL_MS) {
        lastDetectionRef.current = now;
        try {
          const result = poseLandmarkerRef.current?.detectForVideo(video, now);
          const lms = result?.landmarks?.[0];
          if (lms && Array.isArray(lms)) {
            applyLandmarksToOverlay(video, lms);
          }
        } catch {
          // Transient detection errors are non-fatal inside the animation loop.
        }
      }

      poseFrameRef.current = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      if (poseFrameRef.current) {
        cancelAnimationFrame(poseFrameRef.current);
        poseFrameRef.current = null;
      }
    };
  }, [cameraReady, poseReady, showUploadPreview, product, sizeScale]);

  // ── Live camera segmentation loop ────────────────────────────────────────

  useEffect(() => {
    const video = videoRef.current;

    if (!video || !cameraReady || !segmentationReady || !imageSegmenterRef.current || showUploadPreview) {
      if (segmentationFrameRef.current) {
        cancelAnimationFrame(segmentationFrameRef.current);
        segmentationFrameRef.current = null;
      }
      return;
    }

    const tick = () => {
      if (!video || video.readyState < 2) {
        segmentationFrameRef.current = requestAnimationFrame(tick);
        return;
      }

      const now = performance.now();
      if (now - lastSegmentationRef.current > SEG_INTERVAL_MS) {
        lastSegmentationRef.current = now;
        try {
          const seg = imageSegmenterRef.current;
          if (seg) {
            const result = seg.segmentForVideo(video, now);
            const labels = seg.getLabels();
            const idx = labels.findIndex((l) => l.toLowerCase().includes('person'));
            const mask = result.confidenceMasks?.[idx >= 0 ? idx : 0];
            if (mask) {
              bodyMaskRef.current = {
                values: new Float32Array(mask.getAsFloat32Array()),
                width: mask.width,
                height: mask.height,
              };
            }
            result.close();
          }
        } catch {
          // Non-fatal.
        }
      }

      segmentationFrameRef.current = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      if (segmentationFrameRef.current) {
        cancelAnimationFrame(segmentationFrameRef.current);
        segmentationFrameRef.current = null;
      }
    };
  }, [cameraReady, segmentationReady, showUploadPreview]);

  // ── Uploaded image pose detection ─────────────────────────────────────────

  useEffect(() => {
    const image = imageRef.current;
    // Guard: only run when in upload mode and image is loaded.
    if (!showUploadPreview || !image || !poseReady || !poseLandmarkerRef.current || !image.complete) {
      return;
    }

    const currentUploadId = ++lastUploadIdRef.current;
    let cancelled = false;

    const run = async () => {
      const landmarker = poseLandmarkerRef.current;
      if (!landmarker) return;

      try {
        await landmarker.setOptions({ runningMode: 'IMAGE' });
        if (cancelled) return;

        const result = landmarker.detect(image);
        const lms = result.landmarks?.[0];
        if (lms && Array.isArray(lms)) {
          applyLandmarksToOverlay(image, lms);
        }

        const seg = imageSegmenterRef.current;
        if (seg) {
          await seg.setOptions({ runningMode: 'IMAGE' });
          if (!cancelled) {
            const segResult = seg.segment(image);
            const labels = seg.getLabels();
            const idx = labels.findIndex((l) => l.toLowerCase().includes('person'));
            const mask = segResult.confidenceMasks?.[idx >= 0 ? idx : 0];
            if (mask) {
              bodyMaskRef.current = {
                values: new Float32Array(mask.getAsFloat32Array()),
                width: mask.width,
                height: mask.height,
              };
            }
            segResult.close();
          }
        }
      } catch (error: unknown) {
        if (!cancelled) {
          const msg =
            error instanceof Error
              ? `Gagal mendeteksi pose: ${error.message}`
              : 'Gagal mendeteksi pose pada foto. Coba foto lain atau gunakan kamera.';
          setCameraError(msg);
        }
      } finally {
        if (!cancelled && lastUploadIdRef.current === currentUploadId) {
          // Restore VIDEO mode so the camera loop works if the user switches back.
          await landmarker.setOptions({ runningMode: 'VIDEO' }).catch(() => {});
          await imageSegmenterRef.current?.setOptions({ runningMode: 'VIDEO' }).catch(() => {});
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [showUploadPreview, uploadedImage, product, poseReady, sizeScale]);

  // ── No-product guard ──────────────────────────────────────────────────────

  if (!product) {
    return (
      <div className={styles.emptyState}>
        <Sparkles size={26} strokeWidth={1.3} />
        <p>Pilih produk dari koleksi untuk memulai try-on kamera.</p>
        <Link href="/explore" className={styles.emptyLink}>
          Lihat koleksi
        </Link>
      </div>
    );
  }

  // ── Accessory notice ──────────────────────────────────────────────────────

  if (product.category === 'accessory') {
    return (
      <div className={styles.emptyState}>
        <Sparkles size={26} strokeWidth={1.3} />
        <p>
          Kategori aksesori belum mendukung virtual try-on berbasis pose.
          Silakan pilih produk top, bottom, dress, atau outerwear.
        </p>
        <Link href={`/explore/${product.id}`} className={styles.emptyLink}>
          Kembali ke produk
        </Link>
      </div>
    );
  }

  // ── Render-time derived values ────────────────────────────────────────────

  const previewSource = uploadedImage ?? null;

  /**
   * Active garment image: raster asset when color-verified, SVG fallback
   * otherwise. garmentAsset is null when resolveGarmentSource returns 'svg'.
   */
  const activeGarmentImage = garmentAsset ?? garmentDataUrl;

  const frame = previewFrameRef.current;
  const frameW = frame?.clientWidth ?? 640;
  const frameH = frame?.clientHeight ?? 640;

  /**
   * Overlay geometry: when autoPose is set, use its dimensions adjusted by
   * manual controls. The CSS transform anchor for width is the center point
   * (translate(-50%, 0) so left = centerX).
   *
   * When no pose is available, center the overlay at 50%/50%.
   *
   * Manual scale and rotation are additive; offsets shift the final position.
   */
  const overlayWidth = autoPose
    ? autoPose.width * overlayScale
    : frameW * 0.55 * overlayScale;

  const overlayHeight = autoPose
    ? autoPose.height * overlayScale
    : frameH * 0.68 * overlayScale;

  const overlayCssLeft: string | number = autoPose
    ? autoPose.centerX + overlayX
    : `calc(50% + ${overlayX}px)`;

  const overlayCssTop: string | number = autoPose
    ? autoPose.topY + overlayY
    : `calc(50% + ${overlayY}px)`;

  /**
   * When autoPose is set: translate(-50%, 0) keeps centerX as the pivot.
   * When no pose: translate(-50%, -50%) centers on the frame.
   */
  const overlayTransform = autoPose
    ? `translate(-50%, 0) rotate(${(autoPose.rotation + overlayRotation).toFixed(2)}deg)`
    : `translate(-50%, -50%) rotate(${overlayRotation}deg)`;

  // ── Handlers ──────────────────────────────────────────────────────────────

  const resetAdjustments = () => {
    setOverlayScale(1);
    setOverlayX(0);
    setOverlayY(0);
    setOverlayRotation(0);
    // Keep autoPose — reset only manual offsets, not the detected position.
  };

  /**
   * Compose the final result image onto a canvas.
   *
   * To ensure the canvas matches the live preview exactly, we snapshot the
   * overlay geometry at the moment the button is pressed rather than relying
   * on closure values that could be stale relative to a concurrent animation.
   *
   * The segmentation mask is used to record the pipeline output but is NOT
   * applied as a garment clip mask here, because doing so would prevent the
   * garment from extending naturally beyond the user's body outline, producing
   * unrealistic hard cuts. The person mask is preserved in bodyMaskRef for
   * future use (e.g. background replacement) but is excluded from the garment
   * composition to maintain honest prototype behaviour.
   */
  const composeResultImage = async (): Promise<string | null> => {
    // Snapshot geometry at capture time.
    const capturedAutoPose = autoPose;
    const capturedScale = overlayScale;
    const capturedX = overlayX;
    const capturedY = overlayY;
    const capturedRotation = overlayRotation;

    const overlayImg = new Image();
    overlayImg.src = activeGarmentImage;
    await overlayImg.decode();

    const fW = previewFrameRef.current?.clientWidth ?? 640;
    const fH = previewFrameRef.current?.clientHeight ?? 640;
    const OUTPUT_W = 960;
    const outputScale = OUTPUT_W / fW;

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_W;
    canvas.height = Math.round(fH * outputScale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const source = previewSource ? imageRef.current : videoRef.current;
    if (!source) return null;

    const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
    const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
    if (!srcW || !srcH) return null;

    // Cover-crop: match the preview's object-fit: cover.
    const srcRatio = srcW / srcH;
    const fRatio = fW / fH;
    let cropX = 0, cropY = 0, cropW = srcW, cropH = srcH;
    if (srcRatio > fRatio) {
      cropW = srcH * fRatio;
      cropX = (srcW - cropW) / 2;
    } else {
      cropH = srcW / fRatio;
      cropY = (srcH - cropH) / 2;
    }

    ctx.drawImage(source, cropX, cropY, cropW, cropH, 0, 0, canvas.width, canvas.height);

    // Compute overlay center in canvas pixels (matches the live preview exactly).
    const capturedWidth = capturedAutoPose
      ? capturedAutoPose.width * capturedScale
      : fW * 0.55 * capturedScale;

    const capturedHeight = capturedAutoPose
      ? capturedAutoPose.height * capturedScale
      : fH * 0.68 * capturedScale;

    const centerXFrame = capturedAutoPose
      ? capturedAutoPose.centerX + capturedX
      : fW / 2 + capturedX;

    // topY + half-height gives the visual center for the rotation pivot.
    const topYFrame = capturedAutoPose
      ? capturedAutoPose.topY + capturedY
      : fH / 2 - capturedHeight / 2 + capturedY;

    const centerX = centerXFrame * outputScale;
    const centerY = (topYFrame + capturedHeight / 2) * outputScale;

    const totalRotation = (capturedAutoPose?.rotation ?? 0) + capturedRotation;

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate((totalRotation * Math.PI) / 180);
    // Use screen blend for the raster asset (which may have a light background),
    // source-over for clean SVG silhouettes.
    ctx.globalCompositeOperation = garmentAsset ? 'multiply' : 'source-over';
    ctx.drawImage(
      overlayImg,
      (-capturedWidth * outputScale) / 2,
      (-capturedHeight * outputScale) / 2,
      capturedWidth * outputScale,
      capturedHeight * outputScale,
    );
    ctx.restore();

    return canvas.toDataURL('image/png');
  };

  const handleCapture = async () => {
    if (isProcessingRef.current) return;
    isProcessingRef.current = true;
    setIsProcessing(true);

    try {
      const captured = await composeResultImage();
      if (!captured) {
        setCameraError('Gagal membuat gambar hasil. Pastikan kamera atau foto aktif.');
        return;
      }

      const payload = {
        image: captured,
        productId: product.id,
        productName: product.name,
        selectedColor: activeColor,
        selectedSize: selectedSize ?? 'M',
      };

      sessionStorage.setItem('vfit_tryon_result', JSON.stringify(payload));
      router.push(
        `/try-on/result?product=${product.id}&size=${encodeURIComponent(payload.selectedSize)}&color=${encodeURIComponent(activeColor)}`,
      );
    } catch {
      setCameraError('Gagal membuat preview try-on. Coba ulangi atau upload foto.');
    } finally {
      setIsProcessing(false);
      isProcessingRef.current = false;
    }
  };

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    // Reset input value so the same file can be re-selected after an error.
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setCameraError('Format file tidak didukung. Gunakan JPEG, PNG, atau WebP.');
      event.target.value = '';
      return;
    }

    if (file.size > MAX_UPLOAD_SIZE) {
      setCameraError('Ukuran file terlalu besar. Maksimal 10 MB.');
      event.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (result) {
        setCameraError(null);
        setUploadedImage(result);
        setShowUploadPreview(true);
      }
    };
    reader.onerror = () => {
      setCameraError('Gagal membaca file. Pastikan file tidak rusak.');
    };
    reader.readAsDataURL(file);
  };

  const handleSwitchToCamera = () => {
    setShowUploadPreview(false);
    setUploadedImage(null);
    bodyMaskRef.current = null;
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // ── JSX ───────────────────────────────────────────────────────────────────

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}>VIRTUAL TRY-ON</span>
          <h1 className={styles.title}>{product.name}</h1>
        </div>
        <div className={styles.meta}>
          <span>{product.category}</span>
          <span>{selectedSize ?? 'M'}</span>
          <span>{activeColor}</span>
        </div>
      </div>

      <div className={styles.layout}>
        {/* ── Preview panel ── */}
        <div className={styles.previewCard}>
          <div className={styles.previewFrame} ref={previewFrameRef}>
            {previewSource ? (
              <img
                ref={imageRef}
                src={previewSource}
                alt="Foto yang akan dicoba"
                className={styles.userPreview}
                onLoad={() => {
                  /**
                   * Phase 4B: This onLoad fires synchronously when the image
                   * loads. The useEffect below (keyed on showUploadPreview +
                   * uploadedImage) handles the async mode-switch + detect
                   * pipeline. This handler is intentionally left empty to
                   * avoid calling detect() while the model is still in VIDEO
                   * mode (which would throw).
                   */
                }}
              />
            ) : (
              <video
                ref={videoRef}
                className={styles.userPreview}
                playsInline
                muted
                autoPlay
                aria-label="Kamera live untuk virtual try-on"
              />
            )}

            {/* Garment overlay */}
            <img
              src={activeGarmentImage}
              alt={`${product.name} overlay pakaian`}
              className={styles.garmentOverlay}
              style={{
                left: overlayCssLeft,
                top: overlayCssTop,
                width: overlayWidth,
                height: overlayHeight,
                transform: overlayTransform,
                mixBlendMode: garmentAsset ? 'multiply' : 'normal',
              }}
              aria-hidden="true"
            />

            {/* Camera not ready indicator */}
            {!previewSource && !cameraReady && (
              <div className={styles.previewFallback} aria-live="polite">
                Kamera belum aktif
              </div>
            )}

            {/* Pose detected indicator */}
            {autoPose && (
              <div className={styles.poseIndicator} aria-live="polite" aria-atomic="true">
                Pose terdeteksi
              </div>
            )}
          </div>

          {/* Error message */}
          {cameraError && (
            <p className={styles.errorText} role="alert">
              {cameraError}
            </p>
          )}

          <div className={styles.controlsRow}>
            <Button
              type="button"
              variant="accent"
              onClick={handleCapture}
              disabled={isProcessing}
              aria-busy={isProcessing}
            >
              {isProcessing ? 'Memproses…' : 'Ambil Hasil'}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Upload foto dari galeri"
            >
              <Upload size={16} />
              Upload Foto
            </Button>

            {showUploadPreview && (
              <Button
                type="button"
                variant="ghost"
                onClick={handleSwitchToCamera}
                aria-label="Kembali ke kamera live"
              >
                <Camera size={16} />
                Pakai Kamera
              </Button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_IMAGE_TYPES.join(',')}
            onChange={handleUpload}
            className={styles.hiddenInput}
            aria-label="Pilih foto dari perangkat"
          />
        </div>

        {/* ── Sidebar ── */}
        <aside className={styles.sidebar}>
          <div className={styles.infoBox}>
            <div className={styles.infoHeader}>
              <Camera size={18} aria-hidden="true" />
              <span>Fit Controls</span>
            </div>

            <label className={styles.sliderRow}>
              <span>Ukuran</span>
              <input
                type="range"
                min="0.7"
                max="1.4"
                step="0.01"
                value={overlayScale}
                onChange={(e) => setOverlayScale(Number(e.target.value))}
                aria-label="Sesuaikan ukuran overlay pakaian"
              />
            </label>

            <label className={styles.sliderRow}>
              <span>Rotasi</span>
              <input
                type="range"
                min="-20"
                max="20"
                step="1"
                value={overlayRotation}
                onChange={(e) => setOverlayRotation(Number(e.target.value))}
                aria-label="Putar overlay pakaian"
              />
            </label>

            <div className={styles.positionControls}>
              <button
                type="button"
                onClick={() => setOverlayX((v) => v - 10)}
                aria-label="Geser kiri"
              >
                ←
              </button>
              <button
                type="button"
                onClick={() => setOverlayX((v) => v + 10)}
                aria-label="Geser kanan"
              >
                →
              </button>
              <button
                type="button"
                onClick={() => setOverlayY((v) => v - 10)}
                aria-label="Geser atas"
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => setOverlayY((v) => v + 10)}
                aria-label="Geser bawah"
              >
                ↓
              </button>
            </div>

            <Button type="button" variant="ghost" onClick={resetAdjustments}>
              <RefreshCcw size={16} />
              Reset posisi
            </Button>
          </div>

          <div className={styles.infoBox}>
            <div className={styles.infoHeader}>
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>Hasil cepat</span>
            </div>

            <p className={styles.smallText}>
              Pose detection menyesuaikan posisi pakaian secara otomatis.
              Gunakan kontrol di atas untuk penyesuaian manual jika diperlukan.
            </p>

            <Link href={`/explore/${product.id}`} className={styles.linkButton}>
              Kembali ke produk
            </Link>
          </div>
        </aside>
      </div>

      {/* Upload thumbnail */}
      {showUploadPreview && uploadedImage && (
        <div className={styles.uploadPreviewBox}>
          <div className={styles.previewLabel}>
            <ImageDown size={16} aria-hidden="true" />
            <span>Foto yang dipilih</span>
          </div>
          <img
            src={uploadedImage}
            alt="Foto yang diupload untuk try-on"
            className={styles.uploadPreviewImage}
          />
        </div>
      )}
    </div>
  );
}
