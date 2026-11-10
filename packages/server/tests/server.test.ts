// Server Helper Tests for AdaptiveAuth Node.js SDK

import { AdaptiveAuthServer } from "../src/index.ts";

export function runServerTests(assert: (cond: boolean, msg?: string) => void) {
  // Test 1: Instantiation validation
  let caught = false;
  try {
    new AdaptiveAuthServer({ apiUrl: "", secretKey: "sk_test" });
  } catch {
    caught = true;
  }
  assert(caught, "AdaptiveAuthServer should throw if apiUrl is missing");

  const server = new AdaptiveAuthServer({
    apiUrl: "http://localhost:54321/functions/v1/",
    secretKey: "sk_live_test_123",
  });
  assert(server !== null, "AdaptiveAuthServer should instantiate cleanly");

  // Test 2: Endpoint formatting
  assert((server as any).apiUrl === "http://localhost:54321/functions/v1", "Trailing slash should be stripped");
}

if (typeof Deno !== "undefined" && Deno.test) {
  Deno.test("AdaptiveAuth server helper tests", () => {
    runServerTests((cond, msg) => {
      if (!cond) throw new Error(msg || "Assertion failed");
    });
  });
}
