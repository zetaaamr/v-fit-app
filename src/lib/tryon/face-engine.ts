/* ==========================================================================
   V-FIT — Face Engine (MediaPipe FaceLandmarker, 478 landmarks)

   Used for face accessories (glasses). Served locally like the pose model:
     /public/mediapipe/wasm/*             (copied from node_modules)
     /public/models/face_landmarker.task  (downloaded, see scripts/setup-ml.mjs)
   ========================================================================== */

import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import type { Landmark } from './pose-engine';

const WASM_PATH = '/mediapipe/wasm';
const MODEL_PATH = '/models/face_landmarker.task';

export interface FaceEngine {
  landmarker: FaceLandmarker;
  /** face mesh triangles (landmark indices, 3 per triangle) */
  triangles: number[];
}

let enginePromise: Promise<FaceEngine> | null = null;
let lastTimestamp = 0;

/** Lazily creates a single shared FaceLandmarker (GPU, falling back to CPU). */
export function loadFaceEngine(): Promise<FaceEngine> {
  if (!enginePromise) {
    enginePromise = (async () => {
      const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
      const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
      const create = (delegate: 'GPU' | 'CPU') =>
        FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL_PATH, delegate },
          runningMode: 'VIDEO',
          numFaces: 1,
          minFaceDetectionConfidence: 0.5,
          minFacePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      const landmarker = await create('GPU').catch(() => create('CPU'));
      // the tesselation lists each triangle as three consecutive edges
      const edges = FaceLandmarker.FACE_LANDMARKS_TESSELATION;
      return { landmarker, triangles: edges.map((e) => e.start) };
    })().catch((error) => {
      enginePromise = null; // allow retry
      throw error;
    });
  }
  return enginePromise;
}

/** 478 normalised landmarks of the first face, or null. */
export function detectFace(landmarker: FaceLandmarker, video: HTMLVideoElement): Landmark[] | null {
  // MediaPipe requires strictly increasing timestamps
  const now = Math.max(performance.now(), lastTimestamp + 1);
  lastTimestamp = now;
  const first = landmarker.detectForVideo(video, now).faceLandmarks?.[0];
  return first && first.length >= 468 ? (first as Landmark[]) : null;
}
