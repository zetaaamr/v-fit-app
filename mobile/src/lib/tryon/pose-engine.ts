/* ==========================================================================
   V-FIT — Pose Engine (MediaPipe PoseLandmarker / BlazePose, 33 landmarks)

   Browser only. The WASM runtime and the model are self-hosted from /public
   so the feature works without any third-party CDN:
     /public/mediapipe/wasm/*                 (copied from node_modules)
     /public/models/pose_landmarker_lite.task (downloaded, see scripts)
   Run `npm run setup:ml` after `npm install` to fetch both.
   ========================================================================== */

import type { PoseLandmarker } from '@mediapipe/tasks-vision';

export interface Landmark {
  /** normalised 0..1 (relative to the video width) */
  x: number;
  /** normalised 0..1 (relative to the video height) */
  y: number;
  z?: number;
  visibility?: number;
}

const WASM_PATH = '/mediapipe/wasm';
const MODEL_PATH = '/models/pose_landmarker_lite.task';

let landmarkerPromise: Promise<PoseLandmarker> | null = null;
let lastTimestamp = 0;

/**
 * Lazily creates a single shared PoseLandmarker.
 * Tries the GPU delegate first and falls back to CPU.
 */
export function loadPoseLandmarker(): Promise<PoseLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { FilesetResolver, PoseLandmarker } = await import(
        '@mediapipe/tasks-vision'
      );
      const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);

      const create = (delegate: 'GPU' | 'CPU') =>
        PoseLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL_PATH, delegate },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });

      try {
        return await create('GPU');
      } catch {
        return await create('CPU');
      }
    })().catch((error) => {
      landmarkerPromise = null; // allow retry
      throw error;
    });
  }
  return landmarkerPromise;
}

/**
 * Runs pose detection on the current video frame.
 * Returns the 33 normalised landmarks of the first person, or null.
 */
export function detectLandmarks(
  landmarker: PoseLandmarker,
  video: HTMLVideoElement
): Landmark[] | null {
  // MediaPipe requires strictly increasing timestamps
  const now = Math.max(performance.now(), lastTimestamp + 1);
  lastTimestamp = now;

  const result = landmarker.detectForVideo(video, now);
  const first = result.landmarks?.[0];
  return first && first.length >= 29 ? (first as Landmark[]) : null;
}
