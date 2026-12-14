/* ==========================================================================
   V-FIT — Skeleton debug overlay (2D, mirrored preview coordinates)
   ========================================================================== */

import type { BodyPoints, Point } from '@/lib/tryon/body-detection';

const BONES: Array<[keyof BodyPoints, keyof BodyPoints]> = [
  ['shoulderL', 'shoulderR'],
  ['shoulderL', 'elbowL'],
  ['elbowL', 'wristL'],
  ['shoulderR', 'elbowR'],
  ['elbowR', 'wristR'],
  ['shoulderL', 'hipL'],
  ['shoulderR', 'hipR'],
  ['hipL', 'hipR'],
  ['hipL', 'kneeL'],
  ['kneeL', 'ankleL'],
  ['hipR', 'kneeR'],
  ['kneeR', 'ankleR'],
];

const JOINTS = [
  'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR',
  'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR',
] as const;

export function drawSkeleton(ctx: CanvasRenderingContext2D, body: BodyPoints) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillStyle = '#7B6958';
  ctx.lineWidth = 2;
  for (const [a, b] of BONES) {
    const p = body[a] as Point;
    const q = body[b] as Point;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  }
  for (const key of JOINTS) {
    const p = body[key];
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
