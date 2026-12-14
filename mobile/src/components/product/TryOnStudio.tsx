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

import styles from './TryOnStudio.module.css';

interface TryOnStudioProps {
  product?: Product;
  selectedSize?: ClothingSize;
  selectedColor?: string;
}

type PoseAlignment = {
  left: number;
  top: number;
  width: number;
  height: number;
  rotation: number;
};

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const SEGMENTATION_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

const buildGarmentSvg = (product: Product, color: string) => {
  const swatch =
    product.colors.find((entry) => entry.name === color) ?? product.colors[0] ?? {
      name: 'Sand',
      hex: '#D9C5A6',
    };

  const fill = swatch.hex;

  const shapes: Record<string, string> = {
    top: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 440">
        <rect x="80" y="46" width="200" height="210" rx="34" fill="${fill}" opacity="0.96"/>
        <path d="M118 96 L86 164 L68 246 L120 228 L136 168 L178 136 L182 136 L224 168 L240 228 L292 246 L274 164 L246 96 Z" fill="${fill}" opacity="0.92"/>
        <rect x="102" y="250" width="32" height="132" rx="14" fill="${fill}" opacity="0.9"/>
        <rect x="226" y="250" width="32" height="132" rx="14" fill="${fill}" opacity="0.9"/>
        <path d="M142 64 L110 12 L165 40 L181 76 Z" fill="${fill}" opacity="0.8"/>
        <path d="M218 64 L250 12 L195 40 L179 76 Z" fill="${fill}" opacity="0.8"/>
        <path d="M117 92 L152 66 L181 76 L181 105 L117 92 Z" fill="rgba(255,255,255,0.16)"/>
        <path d="M243 92 L208 66 L181 76 L181 105 L243 92 Z" fill="rgba(255,255,255,0.16)"/>
      </svg>
    `,
    dress: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 520">
        <path d="M132 74 C150 44, 210 44, 228 74 L262 152 L290 450 L70 450 L98 152 Z" fill="${fill}" opacity="0.96"/>
        <path d="M126 84 L92 158 L162 206 L154 450 L206 450 L198 206 L268 158 L234 84 Z" fill="${fill}" opacity="0.88"/>
        <path d="M135 78 L180 118 L225 78" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="12" strokeLinecap="round"/>
        <path d="M170 118 L180 198 L190 118" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="8" strokeLinecap="round"/>
      </svg>
    `,
    bottom: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 420">
        <path d="M112 42 L148 92 L150 164 L124 404 L78 404 L96 146 L74 92 Z" fill="${fill}" opacity="0.96"/>
        <path d="M248 42 L212 92 L210 164 L236 404 L282 404 L264 146 L286 92 Z" fill="${fill}" opacity="0.96"/>
        <path d="M150 72 L210 72 L202 164 L158 164 Z" fill="${fill}" opacity="0.9"/>
        <path d="M122 162 L170 162 L166 404 L128 404 Z" fill="rgba(255,255,255,0.14)"/>
        <path d="M238 162 L190 162 L194 404 L232 404 Z" fill="rgba(255,255,255,0.14)"/>
      </svg>
    `,
    outerwear: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 440">
        <path d="M86 112 L110 68 L180 42 L250 68 L274 112 L298 286 L238 350 L226 404 L134 404 L122 350 L62 286 Z" fill="${fill}" opacity="0.96"/>
        <path d="M106 132 L133 100 L180 118 L227 100 L254 132 L238 316 L180 356 L122 316 Z" fill="rgba(255,255,255,0.12)"/>
        <rect x="118" y="250" width="34" height="116" rx="14" fill="${fill}" opacity="0.84"/>
        <rect x="208" y="250" width="34" height="116" rx="14" fill="${fill}" opacity="0.84"/>
      </svg>
    `,
    default: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 420">
        <path d="M116 70 L142 60 L180 92 L218 60 L244 70 L264 150 L242 228 L252 344 L108 344 L118 228 L96 150 Z" fill="${fill}" opacity="0.95"/>
        <rect x="124" y="238" width="26" height="106" rx="12" fill="${fill}" opacity="0.82"/>
        <rect x="210" y="238" width="26" height="106" rx="12" fill="${fill}" opacity="0.82"/>
      </svg>
    `,
  };

  const fallback = shapes[product.category] ?? shapes.default;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(fallback)}`;
};

export function TryOnStudio({
  product,
  selectedSize,
  selectedColor,
}: TryOnStudioProps) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const previewFrameRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);
  const imageSegmenterRef = useRef<ImageSegmenter | null>(null);
  const bodyMaskRef = useRef<{
    values: Float32Array;
    width: number;
    height: number;
  } | null>(null);
  const poseFrameRef = useRef<number | null>(null);
  const segmentationFrameRef = useRef<number | null>(null);
  const lastDetectionRef = useRef(0);
  const lastSegmentationRef = useRef(0);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [showUploadPreview, setShowUploadPreview] = useState(false);
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [overlayScale, setOverlayScale] = useState(1);
  const [overlayX, setOverlayX] = useState(0);
  const [overlayY, setOverlayY] = useState(0);
  const [overlayRotation, setOverlayRotation] = useState(0);
  const [autoPose, setAutoPose] = useState<PoseAlignment | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [garmentAsset, setGarmentAsset] = useState<string | null>(null);
  const [poseReady, setPoseReady] = useState(false);
  const [segmentationReady, setSegmentationReady] = useState(false);

  const activeColor = selectedColor ?? product?.colors[0]?.name ?? 'Sand';

  const garmentDataUrl = useMemo(() => {
    if (!product) {
      return '';
    }

    return buildGarmentSvg(product, activeColor);
  }, [product, activeColor]);

  useEffect(() => {
    setGarmentAsset(null);

    if (!product?.tryOnImage) {
      return;
    }

    let cancelled = false;
    const garmentImage = new Image();

    garmentImage.onload = () => {
      if (cancelled) {
        return;
      }

      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');

      if (!context) {
        setCameraError('Browser tidak bisa menyiapkan gambar produk untuk try-on.');
        return;
      }

      const sourceX = garmentImage.naturalWidth * 0.14;
      const sourceY = garmentImage.naturalHeight * 0.03;
      const sourceWidth = garmentImage.naturalWidth * 0.72;
      const sourceHeight = garmentImage.naturalHeight * 0.94;
      canvas.width = 720;
      canvas.height = 900;
      context.drawImage(
        garmentImage,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        0,
        0,
        canvas.width,
        canvas.height
      );
      setGarmentAsset(canvas.toDataURL('image/png'));
    };

    garmentImage.onerror = () => {
      if (!cancelled) {
        setCameraError('Gambar produk untuk try-on gagal dimuat.');
      }
    };

    garmentImage.src = product.tryOnImage;

    return () => {
      cancelled = true;
    };
  }, [product]);

  useEffect(() => {
    if (!product) {
      return;
    }

    let cancelled = false;

    const startCamera = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Kamera browser tidak support di perangkat ini.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        setCameraReady(true);
        setCameraError(null);
      } catch {
        setCameraError('Izin kamera belum aktif. Kamu tetap bisa upload foto dari galeri.');
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (poseFrameRef.current) {
        cancelAnimationFrame(poseFrameRef.current);
      }
    };
  }, [product]);

  useEffect(() => {
    if (!product) {
      return;
    }

    let cancelled = false;

    const loadPoseLandmarker = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
        );

        const landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
        });

        if (cancelled) {
          landmarker.close();
          return;
        }

        poseLandmarkerRef.current = landmarker;
        setPoseReady(true);
      } catch {
        if (!cancelled) {
          setCameraError(
            'AI pose detection gagal dimuat, mode manual tetap aktif untuk demo.'
          );
        }
      }
    };

    void loadPoseLandmarker();

    return () => {
      cancelled = true;
      setPoseReady(false);
      poseLandmarkerRef.current?.close();
      poseLandmarkerRef.current = null;
      if (poseFrameRef.current) {
        cancelAnimationFrame(poseFrameRef.current);
      }
    };
  }, [product]);

  useEffect(() => {
    if (!product) {
      return;
    }

    let cancelled = false;

    const loadImageSegmenter = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
        );
        const segmenter = await ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: SEGMENTATION_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          outputConfidenceMasks: true,
        });

        if (cancelled) {
          segmenter.close();
          return;
        }

        imageSegmenterRef.current = segmenter;
        setSegmentationReady(true);
      } catch {
        if (!cancelled) {
          setCameraError(
            'Segmentasi tubuh tidak tersedia. Try-on tetap bisa memakai pose detection.'
          );
        }
      }
    };

    void loadImageSegmenter();

    return () => {
      cancelled = true;
      setSegmentationReady(false);
      imageSegmenterRef.current?.close();
      imageSegmenterRef.current = null;
      bodyMaskRef.current = null;
      if (segmentationFrameRef.current) {
        cancelAnimationFrame(segmentationFrameRef.current);
      }
    };
  }, [product]);

  const alignGarmentToPose = (
    source: HTMLVideoElement | HTMLImageElement,
    landmarks: ReturnType<PoseLandmarker['detect']>['landmarks'][number]
  ) => {
    const frame = previewFrameRef.current;
    if (!frame) {
      return;
    }

    const frameRect = frame.getBoundingClientRect();
    const sourceWidth =
      source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
    const sourceHeight =
      source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;

    if (!sourceWidth || !sourceHeight || !frameRect.width || !frameRect.height) {
      return;
    }

    const coverScale = Math.max(
      frameRect.width / sourceWidth,
      frameRect.height / sourceHeight
    );
    const renderedWidth = sourceWidth * coverScale;
    const renderedHeight = sourceHeight * coverScale;
    const offsetX = (frameRect.width - renderedWidth) / 2;
    const offsetY = (frameRect.height - renderedHeight) / 2;
    const toFramePoint = (landmark: (typeof landmarks)[number]) => ({
      x: landmark.x * renderedWidth + offsetX,
      y: landmark.y * renderedHeight + offsetY,
    });

    const leftShoulder = landmarks[11];
    const rightShoulder = landmarks[12];
    const leftHip = landmarks[23];
    const rightHip = landmarks[24];

    if (
      !leftShoulder ||
      !rightShoulder ||
      !leftHip ||
      !rightHip ||
      Math.min(
        leftShoulder.visibility ?? 0,
        rightShoulder.visibility ?? 0,
        leftHip.visibility ?? 0,
        rightHip.visibility ?? 0
      ) < 0.25
    ) {
      return;
    }

    const shoulderLeft = toFramePoint(leftShoulder);
    const shoulderRight = toFramePoint(rightShoulder);
    const hipLeft = toFramePoint(leftHip);
    const hipRight = toFramePoint(rightHip);
    const shoulderCenter = {
      x: (shoulderLeft.x + shoulderRight.x) / 2,
      y: (shoulderLeft.y + shoulderRight.y) / 2,
    };
    const hipCenter = {
      x: (hipLeft.x + hipRight.x) / 2,
      y: (hipLeft.y + hipRight.y) / 2,
    };
    const shoulderWidth = Math.hypot(
      shoulderRight.x - shoulderLeft.x,
      shoulderRight.y - shoulderLeft.y
    );
    const hipWidth = Math.hypot(hipRight.x - hipLeft.x, hipRight.y - hipLeft.y);
    const torsoHeight = Math.hypot(
      hipCenter.x - shoulderCenter.x,
      hipCenter.y - shoulderCenter.y
    );

    if (shoulderWidth < 24 || torsoHeight < 28) {
      return;
    }

    const category = product?.category;
    const width =
      category === 'bottom'
        ? Math.max(hipWidth * 1.8, shoulderWidth * 1.45)
        : shoulderWidth * (category === 'dress' ? 1.8 : 1.9);
    const height =
      category === 'bottom'
        ? torsoHeight * 1.9
        : category === 'dress'
          ? torsoHeight * 3.1
          : torsoHeight * 1.65;
    const anchor = category === 'bottom' ? hipCenter : shoulderCenter;
    const top =
      category === 'bottom'
        ? hipCenter.y - shoulderWidth * 0.12
        : shoulderCenter.y - shoulderWidth * 0.12;
    const rotation =
      (Math.atan2(
        shoulderRight.y - shoulderLeft.y,
        shoulderRight.x - shoulderLeft.x
      ) *
        180) /
      Math.PI;
    const nextPose = {
      left: anchor.x - width / 2,
      top,
      width,
      height,
      rotation,
    };

    setAutoPose((previous) => {
      if (!previous) {
        return nextPose;
      }

      const smooth = (current: number, next: number) => current * 0.65 + next * 0.35;
      return {
        left: smooth(previous.left, nextPose.left),
        top: smooth(previous.top, nextPose.top),
        width: smooth(previous.width, nextPose.width),
        height: smooth(previous.height, nextPose.height),
        rotation: smooth(previous.rotation, nextPose.rotation),
      };
    });
  };

  useEffect(() => {
    const video = videoRef.current;

    if (!video || !cameraReady || !poseReady || !poseLandmarkerRef.current || showUploadPreview) {
      if (poseFrameRef.current) {
        cancelAnimationFrame(poseFrameRef.current);
      }
      return;
    }

    const detectPose = () => {
      if (!video || video.readyState < 2) {
        poseFrameRef.current = requestAnimationFrame(detectPose);
        return;
      }

      const now = performance.now();
      if (now - lastDetectionRef.current > 66) {
        lastDetectionRef.current = now;
        const result = poseLandmarkerRef.current?.detectForVideo(video, now);
        const landmarks = result?.landmarks[0];
        if (landmarks) {
          alignGarmentToPose(video, landmarks);
        }
      }

      poseFrameRef.current = requestAnimationFrame(detectPose);
    };

    poseFrameRef.current = requestAnimationFrame(detectPose);

    return () => {
      if (poseFrameRef.current) {
        cancelAnimationFrame(poseFrameRef.current);
      }
    };
  }, [cameraReady, poseReady, showUploadPreview, product]);

  useEffect(() => {
    const video = videoRef.current;

    if (
      !video ||
      !cameraReady ||
      !segmentationReady ||
      !imageSegmenterRef.current ||
      showUploadPreview
    ) {
      if (segmentationFrameRef.current) {
        cancelAnimationFrame(segmentationFrameRef.current);
      }
      return;
    }

    const segmentBody = () => {
      if (!video || video.readyState < 2) {
        segmentationFrameRef.current = requestAnimationFrame(segmentBody);
        return;
      }

      const now = performance.now();
      if (now - lastSegmentationRef.current > 180) {
        lastSegmentationRef.current = now;
        const segmenter = imageSegmenterRef.current;
        if (segmenter) {
          const result = segmenter.segmentForVideo(video, now);
          const labels = segmenter.getLabels();
          const personIndex = labels.findIndex((label) =>
            label.toLowerCase().includes('person')
          );
          const mask = result.confidenceMasks?.[
            personIndex >= 0 ? personIndex : Math.max(0, (result.confidenceMasks?.length ?? 1) - 1)
          ];

          if (mask) {
            bodyMaskRef.current = {
              values: new Float32Array(mask.getAsFloat32Array()),
              width: mask.width,
              height: mask.height,
            };
          }
          result.close();
        }
      }

      segmentationFrameRef.current = requestAnimationFrame(segmentBody);
    };

    segmentationFrameRef.current = requestAnimationFrame(segmentBody);

    return () => {
      if (segmentationFrameRef.current) {
        cancelAnimationFrame(segmentationFrameRef.current);
      }
    };
  }, [cameraReady, segmentationReady, showUploadPreview, product]);

  useEffect(() => {
    const image = imageRef.current;
    if (!showUploadPreview || !image || !poseReady || !poseLandmarkerRef.current || !image.complete) {
      return;
    }

    let cancelled = false;
    const detectUploadedImage = async () => {
      const landmarker = poseLandmarkerRef.current;
      if (!landmarker) {
        return;
      }

      try {
        await landmarker.setOptions({ runningMode: 'IMAGE' });
        if (cancelled) {
          return;
        }

        const result = landmarker.detect(image);
        const landmarks = result.landmarks[0];
        if (landmarks) {
          alignGarmentToPose(image, landmarks);
        }

        const segmenter = imageSegmenterRef.current;
        if (segmenter) {
          await segmenter.setOptions({ runningMode: 'IMAGE' });
          if (!cancelled) {
            const segmentation = segmenter.segment(image);
            const labels = segmenter.getLabels();
            const personIndex = labels.findIndex((label) =>
              label.toLowerCase().includes('person')
            );
            const mask = segmentation.confidenceMasks?.[
              personIndex >= 0
                ? personIndex
                : Math.max(0, (segmentation.confidenceMasks?.length ?? 1) - 1)
            ];

            if (mask) {
              bodyMaskRef.current = {
                values: new Float32Array(mask.getAsFloat32Array()),
                width: mask.width,
                height: mask.height,
              };
            }
            segmentation.close();
          }
        }
      } catch {
        if (!cancelled) {
          setCameraError('Pose foto gagal dideteksi. Kamera live tetap bisa digunakan.');
        }
      } finally {
        if (!cancelled) {
          await landmarker.setOptions({ runningMode: 'VIDEO' });
          await imageSegmenterRef.current?.setOptions({ runningMode: 'VIDEO' });
        }
      }
    };

    void detectUploadedImage();

    return () => {
      cancelled = true;
    };
  }, [showUploadPreview, uploadedImage, product, poseReady]);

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

  const resetAdjustments = () => {
    setOverlayScale(1);
    setOverlayX(0);
    setOverlayY(0);
    setOverlayRotation(0);
    setAutoPose(null);
  };

  const previewSource = uploadedImage ?? null;
  const activeGarmentImage = garmentAsset ?? garmentDataUrl;
  const frame = previewFrameRef.current;
  const effectiveWidth = autoPose
    ? autoPose.width * overlayScale
    : (frame?.clientWidth ?? 640) * 0.58 * overlayScale;
  const effectiveHeight = autoPose
    ? autoPose.height * overlayScale
    : (frame?.clientHeight ?? 640) * 0.7 * overlayScale;
  const effectiveLeft = autoPose
    ? autoPose.left + autoPose.width / 2 + overlayX
    : `calc(50% + ${overlayX}px)`;
  const effectiveTop = autoPose
    ? autoPose.top + overlayY
    : `calc(50% + ${overlayY}px)`;
  const effectiveRotation = (autoPose?.rotation ?? 0) + overlayRotation;

  const composeResultImage = async () => {
    const overlayImage = new Image();
    overlayImage.src = activeGarmentImage;

    await overlayImage.decode();

    const canvas = document.createElement('canvas');
    const frameWidth = previewFrameRef.current?.clientWidth ?? 640;
    const frameHeight = previewFrameRef.current?.clientHeight ?? 640;
    const outputScale = 960 / frameWidth;
    canvas.width = 960;
    canvas.height = Math.round(frameHeight * outputScale);
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      return null;
    }

    const source = previewSource ? imageRef.current : videoRef.current;
    if (!source) {
      return null;
    }

    const sourceWidth =
      source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
    const sourceHeight =
      source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
    if (!sourceWidth || !sourceHeight) {
      return null;
    }

    const sourceRatio = sourceWidth / sourceHeight;
    const frameRatio = frameWidth / frameHeight;
    let cropX = 0;
    let cropY = 0;
    let cropWidth = sourceWidth;
    let cropHeight = sourceHeight;

    if (sourceRatio > frameRatio) {
      cropWidth = sourceHeight * frameRatio;
      cropX = (sourceWidth - cropWidth) / 2;
    } else {
      cropHeight = sourceWidth / frameRatio;
      cropY = (sourceHeight - cropHeight) / 2;
    }

    ctx.drawImage(
      source,
      cropX,
      cropY,
      cropWidth,
      cropHeight,
      0,
      0,
      canvas.width,
      canvas.height
    );

    const left = autoPose?.left ?? frameWidth / 2 - effectiveWidth / 2;
    const top = autoPose?.top ?? (frameHeight - effectiveHeight) / 2;
    const centerX = (left + effectiveWidth / 2 + overlayX) * outputScale;
    const centerY = (top + effectiveHeight / 2 + overlayY) * outputScale;

    const garmentCanvas = document.createElement('canvas');
    garmentCanvas.width = canvas.width;
    garmentCanvas.height = canvas.height;
    const garmentContext = garmentCanvas.getContext('2d');

    if (!garmentContext) {
      return null;
    }

    garmentContext.translate(centerX, centerY);
    garmentContext.rotate((effectiveRotation * Math.PI) / 180);
    garmentContext.globalCompositeOperation = garmentAsset ? 'multiply' : 'source-over';
    garmentContext.drawImage(
      overlayImage,
      (-effectiveWidth * outputScale) / 2,
      (-effectiveHeight * outputScale) / 2,
      effectiveWidth * outputScale,
      effectiveHeight * outputScale
    );
    garmentContext.globalCompositeOperation = 'source-over';
    garmentContext.resetTransform();

    const bodyMask = bodyMaskRef.current;
    if (bodyMask) {
      const maskSourceCanvas = document.createElement('canvas');
      maskSourceCanvas.width = bodyMask.width;
      maskSourceCanvas.height = bodyMask.height;
      const maskSourceContext = maskSourceCanvas.getContext('2d');
      const maskOutputCanvas = document.createElement('canvas');
      maskOutputCanvas.width = canvas.width;
      maskOutputCanvas.height = canvas.height;
      const maskOutputContext = maskOutputCanvas.getContext('2d');

      if (maskSourceContext && maskOutputContext) {
        const maskImage = maskSourceContext.createImageData(
          bodyMask.width,
          bodyMask.height
        );

        for (let index = 0; index < bodyMask.values.length; index += 1) {
          const confidence = bodyMask.values[index] ?? 0;
          const alpha = Math.round(
            Math.max(0, Math.min(1, (confidence - 0.35) / 0.65)) * 255
          );
          const pixelIndex = index * 4;
          maskImage.data[pixelIndex] = 255;
          maskImage.data[pixelIndex + 1] = 255;
          maskImage.data[pixelIndex + 2] = 255;
          maskImage.data[pixelIndex + 3] = alpha;
        }

        maskSourceContext.putImageData(maskImage, 0, 0);

        const sourceCropX = (cropX / sourceWidth) * bodyMask.width;
        const sourceCropY = (cropY / sourceHeight) * bodyMask.height;
        const sourceCropWidth = (cropWidth / sourceWidth) * bodyMask.width;
        const sourceCropHeight = (cropHeight / sourceHeight) * bodyMask.height;

        maskOutputContext.drawImage(
          maskSourceCanvas,
          sourceCropX,
          sourceCropY,
          sourceCropWidth,
          sourceCropHeight,
          0,
          0,
          canvas.width,
          canvas.height
        );

        garmentContext.globalCompositeOperation = 'destination-in';
        garmentContext.drawImage(maskOutputCanvas, 0, 0);
        garmentContext.globalCompositeOperation = 'source-over';
      }
    }

    ctx.drawImage(garmentCanvas, 0, 0);

    return canvas.toDataURL('image/png');
  };

  const handleCapture = async () => {
    setIsProcessing(true);

    try {
      const captured = await composeResultImage();
      if (!captured) {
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
        `/try-on/result?product=${product.id}&size=${encodeURIComponent(payload.selectedSize)}&color=${encodeURIComponent(activeColor)}`
      );
    } catch {
      setCameraError('Gagal membuat preview try-on. Coba ulangi atau upload foto.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (result) {
        setUploadedImage(result);
        setShowUploadPreview(true);
      }
    };
    reader.readAsDataURL(file);
  };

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
        <div className={styles.previewCard}>
          <div className={styles.previewFrame} ref={previewFrameRef}>
            {previewSource ? (
              <img
                ref={imageRef}
                src={previewSource}
                alt="User preview"
                className={styles.userPreview}
                onLoad={() => {
                  const image = imageRef.current;
                  if (image && poseLandmarkerRef.current) {
                    const result = poseLandmarkerRef.current.detect(image);
                    const landmarks = result.landmarks[0];
                    if (landmarks) {
                      alignGarmentToPose(image, landmarks);
                    }
                  }
                }}
              />
            ) : (
              <video ref={videoRef} className={styles.userPreview} playsInline muted autoPlay />
            )}

            <img
              src={activeGarmentImage}
              alt={`${product.name} garment overlay`}
              className={styles.garmentOverlay}
              style={{
                left: effectiveLeft,
                top: effectiveTop,
                width: effectiveWidth,
                height: effectiveHeight,
                transform: autoPose
                  ? `translate(-50%, 0) rotate(${effectiveRotation}deg)`
                  : `translate(-50%, -50%) rotate(${effectiveRotation}deg)`,
                mixBlendMode: garmentAsset ? 'multiply' : 'normal',
              }}
            />

            {!previewSource && !cameraReady && (
              <div className={styles.previewFallback}>Camera belum aktif</div>
            )}
          </div>

          {cameraError && <p className={styles.errorText}>{cameraError}</p>}

          {segmentationReady && (
            <p className={styles.errorText}>
              Body segmentation aktif — hasil akan dibatasi mengikuti area tubuh.
            </p>
          )}

          <div className={styles.controlsRow}>
            <Button type="button" variant="accent" onClick={handleCapture} disabled={isProcessing}>
              {isProcessing ? 'Memproses...' : 'Ambil Hasil'}
            </Button>

            <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
              <Upload size={16} />
              Upload Foto
            </Button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUpload}
            className={styles.hiddenInput}
          />
        </div>

        <aside className={styles.sidebar}>
          <div className={styles.infoBox}>
            <div className={styles.infoHeader}>
              <Camera size={18} />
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
                onChange={(event) => setOverlayScale(Number(event.target.value))}
              />
            </label>

            <label className={styles.sliderRow}>
              <span>Putar</span>
              <input
                type="range"
                min="-20"
                max="20"
                step="1"
                value={overlayRotation}
                onChange={(event) => setOverlayRotation(Number(event.target.value))}
              />
            </label>

            <div className={styles.positionControls}>
              <button type="button" onClick={() => setOverlayX((value) => value - 10)}>
                ←
              </button>
              <button type="button" onClick={() => setOverlayX((value) => value + 10)}>
                →
              </button>
              <button type="button" onClick={() => setOverlayY((value) => value - 10)}>
                ↑
              </button>
              <button type="button" onClick={() => setOverlayY((value) => value + 10)}>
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
              <CheckCircle2 size={18} />
              <span>Hasil cepat</span>
            </div>

            <p className={styles.smallText}>
              Pose detection dan body segmentation membantu menyesuaikan dan membatasi pakaian mengikuti area tubuh Anda.
            </p>
            <Link href={`/explore/${product.id}`} className={styles.linkButton}>
              Kembali ke produk
            </Link>
          </div>
        </aside>
      </div>

      {showUploadPreview && uploadedImage && (
        <div className={styles.uploadPreviewBox}>
          <div className={styles.previewLabel}>
            <ImageDown size={16} />
            <span>Foto yang dipilih</span>
          </div>
          <img src={uploadedImage} alt="Uploaded user preview" className={styles.uploadPreviewImage} />
        </div>
      )}
    </div>
  );
}
