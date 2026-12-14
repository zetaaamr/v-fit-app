'use client';

/* ==========================================================================
   V-FIT — Camera Try-On (3D)
   Webcam → MediaPipe PoseLandmarker (33 landmarks) → PoseSolver (position,
   scale, yaw, roll, joints) → 3D garment mesh (three.js) → composited on one
   canvas. Turning around shows the side and back of the garment.
   Glasses (dataset faceRig): MediaPipe FaceLandmarker → FaceSolver → the real
   GLB on the head; the pose model then only runs for the skeleton view.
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
import { detectFace, loadFaceEngine } from '@/lib/tryon/face-engine';
import type { FaceEngine } from '@/lib/tryon/face-engine';
import { FaceSolver } from '@/lib/tryon3d/face-solver';
import { FaceOverlay, loadGlasses } from '@/lib/tryon3d/face-overlay';
import type { Glasses } from '@/lib/tryon3d/face-overlay';
import { extractBodyPoints, smoothLandmarks } from '@/lib/tryon/body-detection';
import { GarmentRig } from '@/lib/tryon3d/garment-rig';
import type { RigPose } from '@/lib/tryon3d/garment-rig';
import { isTryOnGarment, specFromProduct } from '@/lib/tryon3d/garment-spec';
import { RealGarment, loadRealGarment } from '@/lib/tryon3d/real-garment';
import { getModelById } from '@/data/dataset';
import { PoseSolver, viewLabel } from '@/lib/tryon3d/pose-solver';
import { RigOverlay } from '@/lib/tryon3d/overlay-renderer';
import { LOWER_QUALITY, pickQuality, shouldDowngrade } from '@/lib/tryon3d/cloth-sim';
import type { ClothQuality, DeviceHints } from '@/lib/tryon3d/cloth-sim';
import { drawSkeleton } from '@/lib/tryon3d/skeleton-overlay';

import { Garment3DViewer } from './Garment3DViewer';
import styles from './CameraTryOn.module.css';

export interface CameraTryOnProps {
  product: Product;
  selectedSize?: ClothingSize;
  selectedColor?: string;
}

type VfitWindow = Window & { __vfitStats?: Record<string, unknown> };

/** JavaScript channel the V-FIT Flutter app injects into its WebView (absent in browsers). */
const vfitApp = () =>
  (window as Window & { VFitApp?: { postMessage(m: string): void } }).VFitApp;

/** GPU name / cores / memory for picking the starting quality. */
function readDeviceHints(): DeviceHints {
  let gpu = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    if (gl && info) gpu = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    gl?.getExtension('WEBGL_lose_context')?.loseContext(); // don't hold a context
  } catch {
    // unknown GPU → medium
  }
  return {
    gpu,
    cores: navigator.hardwareConcurrency,
    memoryGB: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  };
}

const QUALITY_LABEL: Record<ClothQuality, string> = { low: 'Low', medium: 'Medium', high: 'High' };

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
  const faceEngineRef = useRef<FaceEngine | null>(null);
  const glassesRef = useRef<Glasses | null>(null);
  const faceOverlayRef = useRef<FaceOverlay | null>(null);

  const [cameraState, setCameraState] = useState<CameraState>('idle');
  const [mlState, setMLState] = useState<MLState>('idle');
  const [webglError, setWebglError] = useState(false);
  const [confidence, setConfidence] = useState(0);
  const [viewName, setViewName] = useState('Depan');
  const [showGarment, setShowGarment] = useState(true);
  const [showSkeleton, setShowSkeleton] = useState(false);
  /** 'auto' = picked from the device, lowered at runtime if frames get slow */
  const [qualityMode, setQualityMode] = useState<ClothQuality | 'auto'>('auto');
  const [quality, setQuality] = useState<ClothQuality>('medium');
  const [fps, setFps] = useState(0);
  /** which shape the webcam shows: the real dataset mesh or the procedural fallback */
  const [liveModel, setLiveModel] = useState<'real' | 'procedural'>('procedural');
  const liveModelRef = useRef(liveModel);
  liveModelRef.current = liveModel;
  const isGarment = isTryOnGarment(product);
  /** face accessory: tracked with face landmarks instead of the body */
  const faceModel = isGarment ? undefined : getModelById(product.id);
  const isFace = !!faceModel?.faceRig;
  const isFaceRef = useRef(isFace);
  isFaceRef.current = isFace;
  const [faceFound, setFaceFound] = useState(false);

  useEffect(() => {
    if (qualityMode === 'auto') setQuality(pickQuality(readDeviceHints()));
    else setQuality(qualityMode);
  }, [qualityMode]);
  const qualityRef = useRef(quality);
  const qualityModeRef = useRef(qualityMode);
  useEffect(() => {
    qualityRef.current = quality;
    qualityModeRef.current = qualityMode;
  }, [quality, qualityMode]);

  const initialColor =
    product.colors.find(
      (c) => c.name.toLowerCase() === selectedColor?.toLowerCase()
    ) ?? product.colors[0];
  const [colorName, setColorName] = useState(initialColor?.name ?? '');
  const activeColor =
    product.colors.find((c) => c.name === colorName) ?? product.colors[0];
  const colorHex = activeColor?.hex ?? '#7B6958';
  // state (not just the prop) so the Flutter app can change it without reloading the page
  const [size, setSize] = useState<ClothingSize>(selectedSize ?? 'M');

  // ── 3D garment rig (rebuilt when the product / size changes) ────────────────

  const colorRef = useRef(colorHex);
  // the first swatch is the product's own colourway → full dataset look
  const isOriginal = activeColor?.name === product.colors[0]?.name;
  const originalRef = useRef(isOriginal);
  useEffect(() => {
    colorRef.current = colorHex;
    originalRef.current = isOriginal;
    rigRef.current?.setColor(colorHex, isOriginal);
    glassesRef.current?.setColor(colorHex, isOriginal);
    // Also update the static dataset model color
    overlayRef.current?.setModelColor(colorHex);
  }, [colorHex, isOriginal]);

  useEffect(() => {
    if (!isTryOnGarment(product)) return; // accessories: no body garment
    const rig = new GarmentRig(specFromProduct(product, size), colorRef.current, {
      quality,
      look: product.look,
      original: originalRef.current,
    });
    rigRef.current = rig;

    // Real product mesh skinned to the same skeleton; the procedural shape
    // above stays until it arrives (and if it can't be loaded).
    const dataset = getModelById(product.id);
    const abort = new AbortController();
    if (dataset?.liveRig) {
      loadRealGarment(dataset.liveRig.out, abort.signal)
        .then((data) => {
          if (abort.signal.aborted || rigRef.current !== rig) return;
          rig.attachReal(
            new RealGarment(data, colorRef.current, originalRef.current, {
              sway: quality !== 'low',
              tile: dataset.fabricTile,
            })
          );
          setLiveModel('real');
        })
        .catch((err) => {
          if (!abort.signal.aborted) console.warn('[V-FIT] live product model unavailable, using procedural shape', err);
        });
    }
    setLiveModel('procedural');
    return () => {
      abort.abort();
      rigRef.current = null;
      rig.dispose();
    };
  }, [product, size, quality]);

  // Glasses: the dataset GLB itself, worn on the tracked head
  useEffect(() => {
    const model = getModelById(product.id);
    if (!model?.faceRig) return;
    let cancelled = false;
    setLiveModel('procedural'); // = the real model is not there yet
    loadGlasses(model.path, model.faceRig, colorRef.current, originalRef.current)
      .then((glasses) => {
        if (cancelled) return glasses.dispose();
        glasses.setColor(colorRef.current, originalRef.current); // swatch may have changed meanwhile
        glassesRef.current = glasses;
        setLiveModel('real');
      })
      .catch((err) => {
        if (!cancelled) console.warn('[V-FIT] glasses model unavailable', err);
      });
    return () => {
      cancelled = true;
      faceOverlayRef.current?.dispose();
      faceOverlayRef.current = null;
      glassesRef.current?.dispose();
      glassesRef.current = null;
      setFaceFound(false);
    };
  }, [product]);

  const showGarmentRef = useRef(showGarment);
  const showSkeletonRef = useRef(showSkeleton);
  useEffect(() => {
    showGarmentRef.current = showGarment;
    showSkeletonRef.current = showSkeleton;
  }, [showGarment, showSkeleton]);

  // ── Camera ────────────────────────────────────────────────────────────────

  /** load what this product needs; pose is only extra (skeleton view) for glasses */
  const loadModels = useCallback((face: boolean, pose: boolean) => {
    const fail = (err: unknown) => {
      console.error('[V-FIT] Failed to load ML model', err);
      setMLState('error');
    };
    const primaryReady = face ? faceEngineRef.current : landmarkerRef.current;
    setMLState(primaryReady ? 'ready' : 'loading');
    if (face && !faceEngineRef.current) {
      loadFaceEngine()
        .then((engine) => {
          faceEngineRef.current = engine;
          if (isFaceRef.current) setMLState('ready');
        })
        .catch(fail);
    }
    if (pose && !landmarkerRef.current) {
      loadPoseLandmarker()
        .then((landmarker) => {
          landmarkerRef.current = landmarker;
          if (!isFaceRef.current) setMLState('ready');
        })
        // glasses keep working without the skeleton view
        .catch((err) => (isFaceRef.current ? console.warn('[V-FIT] skeleton unavailable', err) : fail(err)));
    }
  }, []);

  /** bumped on every start/stop: a stale getUserMedia result must not survive */
  const requestIdRef = useRef(0);

  const releaseStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  const stopCamera = useCallback(() => {
    requestIdRef.current++;
    releaseStream();
    setCameraState('idle');
    setConfidence(0);
    setFaceFound(false);
    setFps(0);
  }, []);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      return;
    }
    const id = ++requestIdRef.current;
    releaseStream(); // never keep two camera streams alive
    setCameraState('requesting');

    loadModels(isFaceRef.current, !isFaceRef.current || showSkeletonRef.current);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 960 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      const video = videoRef.current;
      // stopped / restarted / unmounted while the permission prompt was open
      if (id !== requestIdRef.current || !video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      video.srcObject = stream;
      await video.play();
      if (id !== requestIdRef.current) return; // stopCamera already released it
      setCameraState('active');
    } catch (err) {
      if (id !== requestIdRef.current) return; // play() aborted by a stop: not an error
      const name = (err as Error).name;
      setCameraState(
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'denied'
          : 'error'
      );
    }
  }, [loadModels]);

  // product or skeleton view changed while the camera is on
  useEffect(() => {
    if (cameraState === 'active') loadModels(isFace, !isFace || showSkeleton);
  }, [cameraState, isFace, showSkeleton, loadModels]);

  useEffect(() => () => {
    requestIdRef.current++;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  // ── Render loop ───────────────────────────────────────────────────────────

  useEffect(() => {
    if (cameraState !== 'active') return;

    const videoEl = videoRef.current;
    if (!videoEl) return;
    let raf = 0;
    let vfc = 0;
    let cancelled = false;
    let lastVideoTime = -1;
    let smoothed: Landmark[] | null = null;
    let lastUiUpdate = 0;
    let lastPose: RigPose | null = null;
    let lastFrame = performance.now();
    let fpsFrames = 0;
    let fpsSince = lastFrame;
    let frameNo = 0;
    let workAvg = 0;
    let detectAvg = 0;
    let slowSeconds = 0;
    let qualitySince = lastFrame;
    let qualitySeen = qualityRef.current;
    /** MediaPipe's first inferences compile GPU shaders (slow); time from here */
    let firstDetectAt = Infinity;
    let wasHealthy = false;
    const downgrades: { from: ClothQuality; to: ClothQuality; workMs: number; fps: number }[] = [];
    const solver = new PoseSolver();
    const faceSolver = new FaceSolver();
    let faceLostFrames = 0;
    let faceStats: Record<string, number> | null = null;
    // One pass per camera frame (requestVideoFrameCallback) instead of per
    // display refresh: a 144 Hz monitor would otherwise redo the same 30 FPS
    // frame ~5×. Fallback: rAF + "has the video advanced?" check.
    const hasVfc = 'requestVideoFrameCallback' in videoEl;
    const schedule = () => {
      if (cancelled) return;
      if (hasVfc) vfc = videoEl.requestVideoFrameCallback(() => render());
      else raf = requestAnimationFrame(render);
    };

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
        setWebglError(true);
        overlayRef.current = null;
      }
      return overlayRef.current;
    };

    const ensureFaceOverlay = (w: number, h: number): FaceOverlay | null => {
      const glasses = glassesRef.current;
      const engine = faceEngineRef.current;
      if (!glasses || !engine) return null;
      const cur = faceOverlayRef.current;
      if (cur && cur.glasses === glasses && cur.width === w && cur.height === h) return cur;
      cur?.dispose();
      try {
        faceOverlayRef.current = new FaceOverlay(w, h, glasses, engine.triangles);
      } catch (err) {
        console.error('[V-FIT] WebGL unavailable', err);
        setWebglError(true);
        faceOverlayRef.current = null;
      }
      return faceOverlayRef.current;
    };

    /** Glasses: face landmarks → head pose → GLB. Returns the head yaw, or null without a face. */
    const renderFace = (ctx: CanvasRenderingContext2D, video: HTMLVideoElement, w: number, h: number, dt: number) => {
      const engine = faceEngineRef.current;
      if (!engine) return null;
      const t0 = performance.now();
      if (firstDetectAt === Infinity) firstDetectAt = t0;
      let lm: Landmark[] | null = null;
      try {
        lm = detectFace(engine.landmarker, video);
      } catch (err) {
        console.warn('[V-FIT] face detection error', err);
      }
      detectAvg += (performance.now() - t0 - detectAvg) * 0.1;
      const pose = lm ? faceSolver.solve(lm, w, h, dt) : null;
      faceStats = pose && { yaw: +pose.yaw.toFixed(3), width: Math.round(pose.width), x: Math.round(pose.anchor.x), y: Math.round(h - pose.anchor.y), ear: +(pose.earDepth / pose.width).toFixed(2) };
      if (!lm || !pose) {
        // glasses must not float where a face used to be
        if (++faceLostFrames > 5) faceSolver.reset();
        return null;
      }
      faceLostFrames = 0;
      if (showGarmentRef.current) {
        const overlay = ensureFaceOverlay(w, h);
        if (overlay) {
          overlay.setPose(pose, lm);
          overlay.render();
          compositeOverlay(ctx, overlay, w, h);
        }
      }
      return pose.yaw;
    };

    const compositeOverlay = (
      ctx: CanvasRenderingContext2D,
      overlay: { canvas: HTMLCanvasElement },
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
      const video = videoEl;
      const canvas = canvasRef.current;
      if (!hasVfc && video.currentTime === lastVideoTime) return schedule(); // no new frame
      const frameNow = performance.now();
      const dt = (frameNow - lastFrame) / 1000; // drives the cloth simulation
      lastFrame = frameNow;

      if (canvas && video.readyState >= 2 && video.videoWidth > 0) {
        fpsFrames++;
        frameNo++;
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

          const face = isFaceRef.current;
          const faceYaw = face ? renderFace(ctx, video, w, h, dt) : null;
          const landmarker = !face || showSkeletonRef.current ? landmarkerRef.current : null;
          if (!landmarker) smoothed = null; // no stale skeleton when it is switched back on
          if (landmarker && video.currentTime !== lastVideoTime) {
            lastVideoTime = video.currentTime;
            const t0 = performance.now();
            if (firstDetectAt === Infinity) firstDetectAt = t0;
            try {
              const raw = detectLandmarks(landmarker, video);
              smoothed = raw ? smoothLandmarks(raw, smoothed) : null;
            } catch (err) {
              console.warn('[V-FIT] detection error', err);
              smoothed = null;
            }
            detectAvg += (performance.now() - t0 - detectAvg) * 0.1;
          }
          lastVideoTime = video.currentTime;

          const solved = smoothed ? solver.solve(smoothed, w, h) : null;
          const now = performance.now();

          if (solved) {
            lastPose = solved.pose;
            if (showGarmentRef.current && !face) {
              const overlay = ensureOverlay(w, h);
              if (overlay) {
                overlay.rig.setPose(solved.pose, dt);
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
          } else if (lastPose && showGarmentRef.current && !face) {
            // never draw a rig that was swapped out (quality / product change)
            const overlay = overlayRef.current?.rig === rigRef.current ? ensureOverlay(w, h) : null;
            if (overlay) {
              overlay.rig.setPose(lastPose, dt); // cloth settles while tracking is lost
              overlay.updateStaticPose(lastPose);
              overlay.render();
              compositeOverlay(ctx, overlay, w, h);
            }
          }

          workAvg += (performance.now() - frameNow - workAvg) * 0.1;
          if (now - lastUiUpdate > 250) {
            lastUiUpdate = now;
            setConfidence(solved ? solved.confidence : 0);
            if (face) {
              setFaceFound(faceYaw !== null);
              if (faceYaw !== null) setViewName(viewLabel(faceYaw));
            } else if (solved) setViewName(viewLabel(solved.yaw));
          }
        }
      }

      if (frameNow - fpsSince >= 1000) {
        const measured = Math.round((fpsFrames * 1000) / (frameNow - fpsSince));
        fpsFrames = 0;
        fpsSince = frameNow;
        setFps(measured);
        const q = qualityRef.current;
        if (q !== qualitySeen) {
          qualitySeen = q;
          qualitySince = frameNow;
          slowSeconds = 0;
          wasHealthy = false;
        }
        // Auto: ignore 3 s of warm-up after the model's first inference and after
        // every quality change. A level that already ran fine steps down after
        // 2 slow seconds; one that never did gets 6 s (cold GPU shader caches
        // make the first seconds of a fresh page slow on any device).
        if (qualityModeRef.current === 'auto' && frameNow - Math.max(qualitySince, firstDetectAt) > 3000) {
          const slow = shouldDowngrade(workAvg, measured);
          if (!slow) wasHealthy = true;
          slowSeconds = slow ? slowSeconds + 1 : 0;
          const lower = LOWER_QUALITY[q];
          if (lower && slowSeconds >= (wasHealthy ? 2 : 6)) {
            slowSeconds = 0;
            downgrades.push({ from: q, to: lower, workMs: +workAvg.toFixed(1), fps: measured });
            setQuality(lower);
          }
        }
        (window as VfitWindow).__vfitStats = {
          fps: measured,
          workMs: +workAvg.toFixed(2),
          detectMs: +detectAvg.toFixed(2),
          quality: q,
          mode: qualityModeRef.current,
          frames: frameNo,
          downgrades,
          face: faceStats,
          model: liveModelRef.current,
          garmentMs: +(rigRef.current?.realGarmentMs ?? 0).toFixed(2),
        };
      }
      schedule();
    };

    schedule();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (hasVfc) videoEl.cancelVideoFrameCallback(vfc);
      overlayRef.current?.dispose();
      overlayRef.current = null;
      faceOverlayRef.current?.dispose();
      faceOverlayRef.current = null;
    };
  }, [cameraState]);

  // Tell the V-FIT Flutter app (WebView channel) so it can offer its 2D fallback.
  useEffect(() => {
    const issue =
      cameraState === 'denied' ? 'camera-denied'
      : cameraState === 'error' ? 'camera-error'
      : mlState === 'error' ? 'ml-error'
      : webglError ? 'webgl-error'
      : null;
    if (issue) vfitApp()?.postMessage(issue);
  }, [cameraState, mlState, webglError]);

  // ── Capture ───────────────────────────────────────────────────────────────

  const capture = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // In the Flutter WebView downloads do not work: hand the PNG to the app, which saves it.
    const app = vfitApp();
    if (app) {
      try {
        app.postMessage(`capture:${canvas.toDataURL('image/png')}`);
      } catch {
        app.postMessage('capture-failed');
      }
      return;
    }
    const link = document.createElement('a');
    link.download = `vfit-${product.id}-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }, [product.id]);

  // V-FIT Flutter app: its native controls drive this page through window.vfit,
  // and it is told the camera state so it can show its own start button / errors.
  useEffect(() => {
    if (!vfitApp()) return;
    const w = window as Window & { vfit?: unknown };
    w.vfit = {
      start: startCamera,
      capture,
      setColor: (name: string) => setColorName(name),
      setSize: (s: string) => {
        if ((product.sizes as string[]).includes(s)) setSize(s as ClothingSize);
      },
    };
    return () => {
      delete w.vfit;
    };
  }, [startCamera, capture, product.sizes]);

  useEffect(() => {
    vfitApp()?.postMessage(`state:${cameraState}`);
  }, [cameraState]);

  // ── Derived UI ────────────────────────────────────────────────────────────

  const bodyFound = confidence > 0;
  /** the thing this product is worn on is in view */
  const tracked = isFace ? faceFound : bodyFound;
  const statusText =
    mlState === 'loading'
      ? 'Loading ML model…'
      : mlState === 'error'
        ? 'ML model failed'
        : tracked
          ? `Tampak ${viewName}`
          : isFace
            ? 'Mencari wajah…'
            : 'Looking for body…';
  const statusDot =
    mlState === 'loading'
      ? styles.statusDotLoading
      : tracked
        ? styles.statusDotActive
        : styles.statusDotInactive;

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <span className={styles.eyebrow}>Virtual Try-On · 3D + ML</span>
        <h1 className={styles.title}>See it on you, live</h1>
        <p className={styles.subtitle}>
          {isGarment ? (
            <>
              Model machine learning (MediaPipe Pose) membaca 33 titik tubuh dan
              arah badanmu, lalu baju 3D {product.name} dipasang dan ikut berputar.
              Coba menoleh atau berputar pelan untuk melihat sisi kiri, kanan, dan
              belakangnya.
            </>
          ) : isFace ? (
            <>
              Model machine learning (MediaPipe Face) membaca 478 titik wajahmu,
              lalu kacamata 3D {product.name} dipasang di mata, hidung, dan
              telingamu. Coba menoleh, mengangguk, atau memiringkan kepala.
            </>
          ) : (
            <>
              {product.name} adalah aksesori, jadi tidak dipasang sebagai pakaian
              3D. Kamera tetap bisa dipakai untuk melihat deteksi pose.
            </>
          )}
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
              {fps > 0 && ` · ${fps} FPS`}
              {(isGarment || isFace) && liveModel === 'real' && ' · Model 3D asli'}
            </div>
          )}

          {cameraState === 'active' && !isGarment && !isFace && (
            <div className={styles.hint}>
              {product.name} adalah aksesori — try-on pakaian 3D tidak tersedia
              untuk produk ini.
            </div>
          )}

          {cameraState === 'active' && isFace && mlState === 'ready' && !faceFound && (
            <div className={styles.hint}>Hadapkan wajahmu ke kamera</div>
          )}

          {cameraState === 'active' && isGarment && mlState === 'ready' && !bodyFound && (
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

          {cameraState === 'active' && webglError && (
            <div className={styles.cameraOverlay}>
              <p>
                WebGL tidak tersedia di perangkat atau browser ini, jadi pakaian 3D
                tidak bisa ditampilkan.
              </p>
            </div>
          )}

          {cameraState === 'active' && tracked && (
            <div className={styles.captureBtn}>
              <Button variant="accent" size="sm" onClick={capture}>
                <Download size={14} strokeWidth={1.5} />
                Capture
              </Button>
            </div>
          )}
        </div>

        <div className={styles.viewerBox}>
          <Garment3DViewer
            product={product}
            color={colorHex}
            size={size}
            interactive
            showViewButtons
            paused={cameraState === 'active'}
          />
          <span className={styles.viewerLabel}>Model 3D</span>
        </div>

        <div className={styles.sidebar}>
          <div className={styles.productCard}>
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
                    {isFace ? 'Kacamata' : 'Pakaian'}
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
                {isGarment && (
                  <div className={styles.controlRow} role="group" aria-label="Kualitas kain">
                    {(['auto', 'low', 'medium', 'high'] as const).map((q) => (
                      <Button
                        key={q}
                        variant={qualityMode === q ? 'accent' : 'outline'}
                        size="sm"
                        aria-pressed={qualityMode === q}
                        title={
                          q === 'auto'
                            ? 'Dipilih dari perangkat, turun otomatis kalau frame lambat'
                            : q === 'low'
                              ? 'Rigging saja, tanpa simulasi kain'
                              : q === 'medium'
                                ? 'Simulasi kain ringan'
                                : 'Simulasi kain lebih detail'
                        }
                        onClick={() => setQualityMode(q)}
                      >
                        {q === 'auto' ? `Auto (${QUALITY_LABEL[quality]})` : QUALITY_LABEL[q]}
                      </Button>
                    ))}
                  </div>
                )}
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
                isFace
                  ? 'Dekatkan wajah ke kamera sampai mata, hidung, dan telinga terlihat jelas'
                  : 'Berdiri agak mundur agar bahu sampai pinggul (idealnya sampai lutut) terlihat',
                isFace
                  ? 'Menoleh pelan ke kiri dan kanan untuk melihat kacamata dari samping'
                  : 'Putar badan pelan-pelan untuk melihat sisi kiri, kanan, dan belakang',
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
          MediaPipe {isFace ? 'Face' : 'Pose'} + three.js
        </span>
      </div>
    </div>
  );
}
