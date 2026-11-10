// Drawing Verification & Biometric Stroke-Matching Algorithm

export interface Point {
  x: number;
  y: number;
  t?: number;
}

export type Stroke = Point[];
export type RawDrawing = Stroke[];

export interface NormalizedPoint {
  x: number;
  y: number;
}

export type NormalizedStroke = NormalizedPoint[];
export type NormalizedDrawing = NormalizedStroke[];

export interface DrawingTemplate {
  samples: NormalizedDrawing[];
  threshold: number;
  strokeCount: number;
}

export interface VerificationResult {
  matched: boolean;
  score: number; // 0 to 1
  distance: number;
  threshold: number;
  reason?: string;
}

const RESAMPLE_POINTS_COUNT = 64;
const MIN_TOTAL_POINTS = 15;
const MIN_ARC_LENGTH = 50; // pixels
const MIN_BOUND_SIZE = 15; // pixels
const MAX_ASPECT_RATIO = 7.0; // reject simple horizontal/vertical lines

/**
 * Validates complexity of raw drawing before processing
 */
export function validateDrawingComplexity(drawing: RawDrawing): { valid: boolean; reason?: string } {
  if (!drawing || !Array.isArray(drawing) || drawing.length === 0) {
    return { valid: false, reason: "Drawing must contain at least one stroke" };
  }

  let totalPoints = 0;
  let totalArcLength = 0;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

  for (const stroke of drawing) {
    if (!Array.isArray(stroke) || stroke.length === 0) continue;
    totalPoints += stroke.length;

    for (let i = 0; i < stroke.length; i++) {
      const pt = stroke[i];
      if (typeof pt.x !== "number" || typeof pt.y !== "number" || isNaN(pt.x) || isNaN(pt.y)) {
        return { valid: false, reason: "Invalid point coordinates in stroke" };
      }
      minX = Math.min(minX, pt.x);
      maxX = Math.max(maxX, pt.x);
      minY = Math.min(minY, pt.y);
      maxY = Math.max(maxY, pt.y);

      if (i > 0) {
        const prev = stroke[i - 1];
        totalArcLength += Math.hypot(pt.x - prev.x, pt.y - prev.y);
      }
    }
  }

  if (totalPoints < MIN_TOTAL_POINTS) {
    return { valid: false, reason: `Drawing too simple: minimum ${MIN_TOTAL_POINTS} points required` };
  }

  if (totalArcLength < MIN_ARC_LENGTH) {
    return { valid: false, reason: "Drawing too short: cumulative path length is too small" };
  }

  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);

  if (width < MIN_BOUND_SIZE && height < MIN_BOUND_SIZE) {
    return { valid: false, reason: "Drawing too small: resembles a dot or tap" };
  }

  // Reject simple single lines (extreme aspect ratio with few direction changes)
  const aspectRatio = Math.max(width / height, height / width);
  if (aspectRatio > MAX_ASPECT_RATIO && drawing.length === 1) {
    return { valid: false, reason: "Drawing lacks complexity: simple straight line detected" };
  }

  return { valid: true };
}

/**
 * Resamples a single stroke to exactly N equidistant points along its arc length
 */
export function resampleStroke(stroke: Point[], numPoints: number = RESAMPLE_POINTS_COUNT): NormalizedPoint[] {
  if (stroke.length === 0) return [];
  if (stroke.length === 1) {
    return Array.from({ length: numPoints }, () => ({ x: stroke[0].x, y: stroke[0].y }));
  }

  // Calculate cumulative distances
  const distances: number[] = [0];
  let totalLength = 0;
  for (let i = 1; i < stroke.length; i++) {
    const d = Math.hypot(stroke[i].x - stroke[i - 1].x, stroke[i].y - stroke[i - 1].y);
    totalLength += d;
    distances.push(totalLength);
  }

  if (totalLength === 0) {
    return Array.from({ length: numPoints }, () => ({ x: stroke[0].x, y: stroke[0].y }));
  }

  const interval = totalLength / (numPoints - 1);
  const resampled: NormalizedPoint[] = [{ x: stroke[0].x, y: stroke[0].y }];

  let currentDist = interval;
  let segIndex = 0;

  for (let i = 1; i < numPoints - 1; i++) {
    while (segIndex < distances.length - 1 && distances[segIndex + 1] < currentDist) {
      segIndex++;
    }

    const d0 = distances[segIndex];
    const d1 = distances[segIndex + 1] ?? d0;
    const p0 = stroke[segIndex];
    const p1 = stroke[segIndex + 1] ?? p0;

    const t = d1 > d0 ? (currentDist - d0) / (d1 - d0) : 0;
    resampled.push({
      x: p0.x + t * (p1.x - p0.x),
      y: p0.y + t * (p1.y - p0.y),
    });

    currentDist += interval;
  }

  const lastPt = stroke[stroke.length - 1];
  resampled.push({ x: lastPt.x, y: lastPt.y });
  return resampled;
}

/**
 * Normalizes drawing:
 * 1. Filter out empty strokes
 * 2. Translate centroid to origin (0, 0)
 * 3. Scale to unit bounding box [-1, 1]
 * 4. Resample each stroke to N=64 points
 */
export function normalizeDrawing(drawing: RawDrawing, numPoints: number = RESAMPLE_POINTS_COUNT): NormalizedDrawing {
  const nonEmptyStrokes = drawing.filter(s => Array.isArray(s) && s.length > 0);
  if (nonEmptyStrokes.length === 0) return [];

  // Compute centroid of all points
  let sumX = 0, sumY = 0, totalCount = 0;
  for (const stroke of nonEmptyStrokes) {
    for (const pt of stroke) {
      sumX += pt.x;
      sumY += pt.y;
      totalCount++;
    }
  }

  const centerX = totalCount > 0 ? sumX / totalCount : 0;
  const centerY = totalCount > 0 ? sumY / totalCount : 0;

  // Find max distance from centroid for scale factor
  let maxExtent = 0;
  for (const stroke of nonEmptyStrokes) {
    for (const pt of stroke) {
      const dx = Math.abs(pt.x - centerX);
      const dy = Math.abs(pt.y - centerY);
      maxExtent = Math.max(maxExtent, dx, dy);
    }
  }

  const scale = maxExtent > 0 ? 1 / maxExtent : 1;

  // Translate, scale, and resample
  return nonEmptyStrokes.map(stroke => {
    const centeredAndScaled: Point[] = stroke.map(pt => ({
      x: (pt.x - centerX) * scale,
      y: (pt.y - centerY) * scale,
    }));
    return resampleStroke(centeredAndScaled, numPoints);
  });
}

/**
 * Dynamic Time Warping distance between two 64-point normalized strokes
 */
export function dtwStrokeDistance(s1: NormalizedStroke, s2: NormalizedStroke, windowSize: number = 10): number {
  const n = s1.length;
  const m = s2.length;
  if (n === 0 || m === 0) return 1.0;

  // DTW matrix with windowing constraint
  const dtw: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(Infinity));
  dtw[0][0] = 0;

  const w = Math.max(windowSize, Math.abs(n - m));

  for (let i = 1; i <= n; i++) {
    const jStart = Math.max(1, i - w);
    const jEnd = Math.min(m, i + w);
    for (let j = jStart; j <= jEnd; j++) {
      const p1 = s1[i - 1];
      const p2 = s2[j - 1];
      const cost = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      dtw[i][j] = cost + Math.min(dtw[i - 1][j], dtw[i][j - 1], dtw[i - 1][j - 1]);
    }
  }

  return dtw[n][m] / Math.max(n, m);
}

/**
 * Computes distance between two normalized multi-stroke drawings
 */
export function computeDrawingDistance(d1: NormalizedDrawing, d2: NormalizedDrawing): number {
  if (d1.length === 0 || d2.length === 0) return 1.0;

  // Strict check on stroke count difference
  const strokeCountDiff = Math.abs(d1.length - d2.length);
  if (strokeCountDiff > 1) {
    return 1.0; // Major difference in stroke count
  }

  let totalDistance = 0;
  const minStrokes = Math.min(d1.length, d2.length);

  for (let s = 0; s < minStrokes; s++) {
    const strokeDist = dtwStrokeDistance(d1[s], d2[s]);
    totalDistance += strokeDist;
  }

  let avgDist = totalDistance / minStrokes;

  // Add penalty if stroke counts differ by 1
  if (strokeCountDiff === 1) {
    avgDist += 0.25;
  }

  return Math.min(1.0, avgDist);
}

/**
 * Creates enrollment template from 3 raw drawing samples
 */
export function createEnrollmentTemplate(samples: RawDrawing[]): { template: DrawingTemplate | null; error?: string } {
  if (!samples || samples.length !== 3) {
    return { template: null, error: "Enrollment requires exactly 3 drawing samples" };
  }

  const normalizedSamples: NormalizedDrawing[] = [];

  for (let i = 0; i < samples.length; i++) {
    const compCheck = validateDrawingComplexity(samples[i]);
    if (!compCheck.valid) {
      return { template: null, error: `Sample ${i + 1} rejected: ${compCheck.reason}` };
    }
    normalizedSamples.push(normalizeDrawing(samples[i]));
  }

  const strokeCount = normalizedSamples[0].length;
  // Ensure stroke count is reasonably consistent across samples
  for (let i = 1; i < normalizedSamples.length; i++) {
    if (Math.abs(normalizedSamples[i].length - strokeCount) > 1) {
      return { template: null, error: "Enrollment samples have inconsistent stroke counts" };
    }
  }

  // Pairwise distances between samples (d01, d12, d02)
  const d01 = computeDrawingDistance(normalizedSamples[0], normalizedSamples[1]);
  const d12 = computeDrawingDistance(normalizedSamples[1], normalizedSamples[2]);
  const d02 = computeDrawingDistance(normalizedSamples[0], normalizedSamples[2]);

  const distances = [d01, d12, d02];
  const meanDist = distances.reduce((a, b) => a + b, 0) / 3;
  const variance = distances.reduce((acc, d) => acc + Math.pow(d - meanDist, 2), 0) / 3;
  const stdDist = Math.sqrt(variance);

  // Dynamic threshold = mean + 2 * std, bounded to safe range [0.20, 0.40]
  const rawThreshold = meanDist + 2.0 * stdDist;
  const threshold = Math.max(0.20, Math.min(0.40, rawThreshold));

  return {
    template: {
      samples: normalizedSamples,
      threshold,
      strokeCount,
    },
  };
}

/**
 * Verifies a candidate raw drawing against the stored template
 */
export function verifyDrawing(candidate: RawDrawing, template: DrawingTemplate): VerificationResult {
  const compCheck = validateDrawingComplexity(candidate);
  if (!compCheck.valid) {
    return {
      matched: false,
      score: 0,
      distance: 1.0,
      threshold: template.threshold,
      reason: compCheck.reason,
    };
  }

  const normalizedCandidate = normalizeDrawing(candidate);

  // Compute distance against each enrollment sample and pick the best (minimum) distance
  let minDistance = Infinity;
  for (const sample of template.samples) {
    const dist = computeDrawingDistance(normalizedCandidate, sample);
    minDistance = Math.min(minDistance, dist);
  }

  const score = Math.max(0, Math.min(1, Math.exp(-minDistance / 0.25)));
  const matched = minDistance <= template.threshold;

  return {
    matched,
    score: parseFloat(score.toFixed(4)),
    distance: parseFloat(minDistance.toFixed(4)),
    threshold: template.threshold,
    reason: matched ? undefined : `Distance (${minDistance.toFixed(3)}) exceeded threshold (${template.threshold.toFixed(3)})`,
  };
}
