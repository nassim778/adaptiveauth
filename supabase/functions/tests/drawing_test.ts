// Unit tests for Drawing Normalization, Complexity Checks, and DTW Matching

import {
  validateDrawingComplexity,
  normalizeDrawing,
  resampleStroke,
  createEnrollmentTemplate,
  verifyDrawing,
  type RawDrawing,
} from "../_shared/drawing.ts";

// Helper to generate a curved drawing (e.g. an "S" or loop)
function createSampleS(offsetX = 0, offsetY = 0, noise = 0): RawDrawing {
  const points = [];
  for (let t = 0; t <= Math.PI * 2; t += 0.2) {
    const x = 100 + Math.sin(t) * 50 + offsetX + (Math.random() - 0.5) * noise;
    const y = 100 + Math.sin(2 * t) * 40 + offsetY + (Math.random() - 0.5) * noise;
    points.push({ x, y, t: Date.now() });
  }
  return [points];
}

// Helper to generate a different shape (e.g. a star or triangle)
function createSampleTriangle(): RawDrawing {
  const points = [];
  // Side 1
  for (let i = 0; i < 10; i++) points.push({ x: 50 + i * 10, y: 150 - i * 10 });
  // Side 2
  for (let i = 0; i < 10; i++) points.push({ x: 150 + i * 10, y: 50 + i * 10 });
  // Side 3
  for (let i = 0; i < 10; i++) points.push({ x: 250 - i * 20, y: 150 });
  return [points];
}

export function runDrawingTests(assert: (cond: boolean, msg?: string) => void) {
  // Test 1: Simple dot / tap rejected
  const dotDrawing: RawDrawing = [[{ x: 50, y: 50 }, { x: 51, y: 51 }]];
  const dotCheck = validateDrawingComplexity(dotDrawing);
  assert(!dotCheck.valid, "Dot or tap must be rejected");

  // Test 2: Simple straight line rejected
  const linePoints = [];
  for (let i = 0; i < 20; i++) {
    linePoints.push({ x: 10 + i * 10, y: 50 }); // Perfectly horizontal line
  }
  const lineDrawing: RawDrawing = [linePoints];
  const lineCheck = validateDrawingComplexity(lineDrawing);
  assert(!lineCheck.valid, "Simple straight line must be rejected");

  // Test 3: Complex drawing accepted
  const complex = createSampleS();
  const complexCheck = validateDrawingComplexity(complex);
  assert(complexCheck.valid, "Complex curved drawing must be accepted");

  // Test 4: Stroke resampling produces exactly 64 points
  const resampled = resampleStroke(complex[0], 64);
  assert(resampled.length === 64, "Resampled stroke must have exactly 64 points");

  // Test 5: Normalization centers at (0, 0) and fits unit box
  const normalized = normalizeDrawing(complex, 64);
  assert(normalized.length === 1, "Must retain stroke count");
  assert(normalized[0].length === 64, "Must have 64 points");

  for (const pt of normalized[0]) {
    assert(pt.x >= -1.001 && pt.x <= 1.001, "Normalized X must be bounded in [-1, 1]");
    assert(pt.y >= -1.001 && pt.y <= 1.001, "Normalized Y must be bounded in [-1, 1]");
  }

  // Test 6: 3 samples enrollment creates template with derived threshold
  const sample1 = createSampleS(0, 0, 1.0);
  const sample2 = createSampleS(0, 0, 1.0);
  const sample3 = createSampleS(0, 0, 1.0);

  const { template, error } = createEnrollmentTemplate([sample1, sample2, sample3]);
  assert(template !== null, `Enrollment template creation failed: ${error}`);
  assert(template!.threshold >= 0.20 && template!.threshold <= 0.40, "Dynamic threshold must be clamped within safe bounds");

  // Test 7: Same drawing with small noise passes verification
  const verificationCandidate = createSampleS(0, 0, 2.0);
  const matchResult = verifyDrawing(verificationCandidate, template!);
  assert(matchResult.matched, `Candidate with slight noise should match (distance: ${matchResult.distance}, threshold: ${matchResult.threshold})`);
  assert(matchResult.score > 0.5, "Matching score should be high");

  // Test 8: Completely different drawing fails verification
  const differentDrawing = createSampleTriangle();
  const differentResult = verifyDrawing(differentDrawing, template!);
  assert(!differentResult.matched, "Different pattern must fail verification");
}

// Deno test runner compatibility
if (typeof Deno !== "undefined" && Deno.test) {
  Deno.test("Drawing verification algorithms", () => {
    runDrawingTests((cond, msg) => {
      if (!cond) throw new Error(msg || "Assertion failed");
    });
  });
}
