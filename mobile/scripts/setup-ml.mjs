// Copies the MediaPipe WASM runtime into /public and downloads the pose + face models.
// Idempotent and non-fatal: safe to run on every `npm install`.
import { cp, mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wasmSrc = path.join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const wasmDest = path.join(root, 'public', 'mediapipe', 'wasm');
const HOST = 'https://storage.googleapis.com/mediapipe-models';
const MODELS = {
  'pose_landmarker_lite.task': `${HOST}/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`,
  'face_landmarker.task': `${HOST}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
};

const exists = (p) => stat(p).then(() => true, () => false);

async function main() {
  if (await exists(wasmSrc)) {
    await mkdir(wasmDest, { recursive: true });
    await cp(wasmSrc, wasmDest, { recursive: true });
    console.log('[setup:ml] WASM runtime copied to public/mediapipe/wasm');
  } else {
    console.warn('[setup:ml] @mediapipe/tasks-vision not installed yet - skipping WASM copy');
  }

  for (const [name, url] of Object.entries(MODELS)) {
    const dest = path.join(root, 'public', 'models', name);
    if (await exists(dest)) {
      console.log(`[setup:ml] ${name} already present`);
      continue;
    }
    console.log(`[setup:ml] Downloading ${name}...`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} while downloading ${name}`);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, Buffer.from(await res.arrayBuffer()));
    console.log(`[setup:ml] Model saved to public/models/${name}`);
  }
}

main().catch((err) => {
  // Never break `npm install`; the user can retry with `npm run setup:ml`.
  console.warn(`[setup:ml] Skipped: ${err.message}. Run "npm run setup:ml" when online.`);
});

