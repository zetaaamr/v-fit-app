// Copies the MediaPipe WASM runtime into /public and downloads the pose model.
// Idempotent and non-fatal: safe to run on every `npm install`.
import { cp, mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wasmSrc = path.join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const wasmDest = path.join(root, 'public', 'mediapipe', 'wasm');
const modelDest = path.join(root, 'public', 'models', 'pose_landmarker_lite.task');
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

const exists = (p) => stat(p).then(() => true, () => false);

async function main() {
  if (await exists(wasmSrc)) {
    await mkdir(wasmDest, { recursive: true });
    await cp(wasmSrc, wasmDest, { recursive: true });
    console.log('[setup:ml] WASM runtime copied to public/mediapipe/wasm');
  } else {
    console.warn('[setup:ml] @mediapipe/tasks-vision not installed yet - skipping WASM copy');
  }

  if (await exists(modelDest)) {
    console.log('[setup:ml] Pose model already present');
    return;
  }

  console.log('[setup:ml] Downloading pose_landmarker_lite.task (~6 MB)...');
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`HTTP ${res.status} while downloading model`);
  await mkdir(path.dirname(modelDest), { recursive: true });
  await writeFile(modelDest, Buffer.from(await res.arrayBuffer()));
  console.log('[setup:ml] Model saved to public/models/pose_landmarker_lite.task');
}

main().catch((err) => {
  // Never break `npm install`; the user can retry with `npm run setup:ml`.
  console.warn(`[setup:ml] Skipped: ${err.message}. Run "npm run setup:ml" when online.`);
});

