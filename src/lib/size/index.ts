import type {
  ClothingSize,
  PreferredFit,
  Product,
  SizeChartEntry,
  UserMeasurements,
} from '@/types';

export interface SizeRecommendationInput {
  measurements: UserMeasurements;
  preferredFit: PreferredFit;
  product: Product;
}

export interface SizeRecommendation {
  size: ClothingSize;
  confidence: number;
  explanation: string[];
  alternatives: Array<{
    size: ClothingSize;
    score: number;
  }>;
}

type ScoredSize = {
  entry: SizeChartEntry;
  score: number;
};

const FIT_ADJUSTMENTS: Record<
  PreferredFit,
  number
> = {
  slim: -2,
  regular: 0,
  relaxed: 2,
  oversized: 4,
};

function dimensionScore(
  body: number,
  garment: number,
  tolerance: number
): number {
  if (garment <= 0) {
    return 0.75;
  }

  const difference = garment - body;

  if (difference < -2) {
    return 0;
  }

  if (difference <= tolerance) {
    return 1;
  }

  const penalty = Math.min(
    1,
    (difference - tolerance) / (tolerance * 2)
  );

  return 1 - penalty;
}

function calculateSizeScore(
  measurements: UserMeasurements,
  preferredFit: PreferredFit,
  entry: SizeChartEntry
): number {
  const fitAdjustment =
    FIT_ADJUSTMENTS[preferredFit];

  const targetEase = 4 + fitAdjustment;

  const chestEase =
    entry.chest > 0
      ? Math.max(0, entry.chest - measurements.chest)
      : targetEase;

  const waistEase =
    entry.waist > 0
      ? Math.max(0, entry.waist - measurements.waist)
      : targetEase;

  const chestScore = dimensionScore(
    measurements.chest,
    entry.chest,
    Math.max(4, targetEase)
  );

  const waistScore = dimensionScore(
    measurements.waist,
    entry.waist,
    Math.max(4, targetEase)
  );

  const easeScore =
    Math.max(
      0,
      1 -
        Math.abs(chestEase - targetEase) /
          12
    ) * 0.25;

  return (
    chestScore * 0.4 +
    waistScore * 0.35 +
    easeScore
  );
}

function confidenceFromScores(
  best: number,
  secondBest: number | undefined
): number {
  const separation =
    secondBest === undefined
      ? 0.08
      : Math.max(0, best - secondBest);

  const confidence =
    0.78 +
    best * 0.13 +
    separation * 0.45;

  return Math.min(
    0.97,
    Math.max(0.72, confidence)
  );
}

function buildExplanation(
  measurements: UserMeasurements,
  preferredFit: PreferredFit,
  entry: SizeChartEntry
): string[] {
  const explanation: string[] = [];

  if (entry.chest > 0) {
    const chestDifference =
      entry.chest - measurements.chest;

    if (chestDifference >= 4) {
      explanation.push(
        'Chest measurement leaves comfortable room.'
      );
    } else if (chestDifference >= 0) {
      explanation.push(
        'Chest measurement is closely matched.'
      );
    }
  }

  if (entry.waist > 0) {
    const waistDifference =
      entry.waist - measurements.waist;

    if (waistDifference >= 4) {
      explanation.push(
        'Waist measurement leaves comfortable room.'
      );
    } else if (waistDifference >= 0) {
      explanation.push(
        'Waist measurement is closely matched.'
      );
    }
  }

  explanation.push(
    `${capitalizeFit(preferredFit)} fit preference is taken into account.`
  );

  if (entry.length > 0) {
    explanation.push(
      `Garment length is ${entry.length} cm.`
    );
  }

  return explanation.slice(0, 3);
}

function capitalizeFit(
  fit: PreferredFit
): string {
  return fit.charAt(0).toUpperCase() + fit.slice(1);
}

export function recommendSize({
  measurements,
  preferredFit,
  product,
}: SizeRecommendationInput): SizeRecommendation {
  const scored: ScoredSize[] =
    product.sizeChart
      .filter((entry) =>
        product.sizes.includes(entry.size)
      )
      .map((entry) => ({
        entry,
        score: calculateSizeScore(
          measurements,
          preferredFit,
          entry
        ),
      }))
      .sort(
        (a, b) => b.score - a.score
      );

  if (scored.length === 0) {
    return {
      size: product.sizes[0] ?? 'M',
      confidence: 0.72,
      explanation: [
        'A default size was selected because this product has no complete size chart.',
      ],
      alternatives: [],
    };
  }

  const best = scored[0];
  const secondBest = scored[1];

  const confidence = confidenceFromScores(
    best.score,
    secondBest?.score
  );

  return {
    size: best.entry.size,
    confidence,
    explanation: buildExplanation(
      measurements,
      preferredFit,
      best.entry
    ),
    alternatives: scored
      .slice(1, 3)
      .map((item) => ({
        size: item.entry.size,
        score: item.score,
      })),
  };
}

export function formatConfidence(
  confidence: number
): string {
  return `${Math.round(
    confidence * 100
  )}%`;
}