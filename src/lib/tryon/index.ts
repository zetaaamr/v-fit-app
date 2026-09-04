/* ==========================================================================
   V-FIT — Virtual Try-On Architecture
   
   Architecture:
     TryOnInput → TryOnProcessor → TryOnResult

   Phase 0: MockTryOnProcessor returns a controlled local mock result.
   Future:   Replace `processor` with an AITryOnProcessor that calls an
             external service — zero changes required to page-level code.
   ========================================================================== */

import type { TryOnInput, TryOnResult, ClothingSize } from '@/types';
import { getProductById } from '@/data/products';
import { users } from '@/data/users';

// ─── Processor Interface ──────────────────────────────────────────────────────

/**
 * The TryOnProcessor interface is the stable contract between UI and implementation.
 * Swap the concrete class without touching any page components.
 */
export interface TryOnProcessor {
  process(input: TryOnInput): Promise<TryOnResult>;
}

// ─── Size Recommendation Logic (simple, local) ────────────────────────────────

/**
 * Recommends a ClothingSize based on user chest/waist measurements and
 * the product's size chart. Falls back to 'M' if no match is found.
 * This will be replaced by a smarter ML-powered engine in a later phase.
 */
function recommendSize(
  chest: number,
  waist: number,
  sizeChart: { size: ClothingSize; chest: number; waist: number }[]
): ClothingSize {
  // Find the first size whose chart dimensions contain the user measurements
  for (const entry of sizeChart) {
    const chestFits = entry.chest === 0 || chest <= entry.chest + 4;
    const waistFits = entry.waist === 0 || waist <= entry.waist + 4;
    if (chestFits && waistFits) {
      return entry.size;
    }
  }
  return 'M';
}

// ─── Mock Processor ───────────────────────────────────────────────────────────

/**
 * MockTryOnProcessor — Phase 0 implementation.
 * Returns a deterministic mock result using local data only.
 * Replace with AITryOnProcessor when integrating an external service.
 */
export class MockTryOnProcessor implements TryOnProcessor {
  async process(input: TryOnInput): Promise<TryOnResult> {
    // Simulate async processing delay
    await new Promise((resolve) => setTimeout(resolve, 800));

    const product = getProductById(input.productId);
    const user = users.find((u) => u.id === input.userId);

    const sizeRecommendation: ClothingSize =
      product && user
        ? recommendSize(
            user.measurements.chest,
            user.measurements.waist,
            product.sizeChart
          )
        : 'M';

    return {
      resultImage: input.userPhoto, // Phase 0: echo the input photo as placeholder
      confidence: 0.85,
      sizeRecommendation,
      timestamp: new Date().toISOString(),
    };
  }
}

// ─── Singleton Export ─────────────────────────────────────────────────────────

/**
 * The active processor instance.
 * To switch implementations, change this one line — page code is unaffected.
 */
export const processor: TryOnProcessor = new MockTryOnProcessor();

/**
 * Convenience function for calling the processor.
 */
export async function processTryOn(input: TryOnInput): Promise<TryOnResult> {
  return processor.process(input);
}
