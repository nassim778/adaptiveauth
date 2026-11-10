// Unit tests for Haversine Geo-distance Calculations

import { haversineKm } from "../_shared/db.ts";

export function runHaversineTests(assert: (cond: boolean, msg?: string) => void) {
  // Test 1: Zero distance for identical coordinates
  const distZero = haversineKm(51.5074, -0.1278, 51.5074, -0.1278);
  assert(Math.abs(distZero) < 0.001, "Distance to self must be 0");

  // Test 2: Known distance between London and Paris (~343 km)
  // London: 51.5074 N, 0.1278 W; Paris: 48.8566 N, 2.3522 E
  const distLondonParis = haversineKm(51.5074, -0.1278, 48.8566, 2.3522);
  assert(distLondonParis > 340 && distLondonParis < 346, `London to Paris distance expected ~343km, got ${distLondonParis}`);

  // Test 3: Short distance within default 50km radius (e.g. Central London to Heathrow Airport ~23 km)
  // Heathrow: 51.4700 N, 0.4543 W
  const distHeathrow = haversineKm(51.5074, -0.1278, 51.4700, -0.4543);
  assert(distHeathrow < 30 && distHeathrow > 20, `Heathrow distance expected ~23km, got ${distHeathrow}`);
  assert(distHeathrow <= 50, "Heathrow should be within 50km radius");

  // Test 4: Distance beyond 50km radius (e.g. London to Oxford ~83 km)
  // Oxford: 51.7520 N, 1.2577 W
  const distOxford = haversineKm(51.5074, -0.1278, 51.7520, -1.2577);
  assert(distOxford > 80 && distOxford < 90, `Oxford distance expected ~83km, got ${distOxford}`);
  assert(distOxford > 50, "Oxford should be outside 50km radius");
}

if (typeof Deno !== "undefined" && Deno.test) {
  Deno.test("Haversine distance tests", () => {
    runHaversineTests((cond, msg) => {
      if (!cond) throw new Error(msg || "Assertion failed");
    });
  });
}
