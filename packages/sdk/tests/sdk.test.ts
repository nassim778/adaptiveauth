// SDK Unit Tests for AdaptiveAuth Client SDK

import { ApiClient } from "../src/api.ts";
import { createShadowHost } from "../src/ui/shadow-dom.ts";
import { YourSec } from "../src/index.ts";

export function runSdkTests(assert: (cond: boolean, msg?: string) => void) {
  // Test 1: ApiClient initialization
  const api = new ApiClient("http://localhost:54321/functions/v1/", "pk_test_123");
  assert(api !== null, "ApiClient should be instantiated");

  // Test 2: Shadow DOM Host creation
  const mockContainer = {
    innerHTML: "",
    appendChild: (child: any) => {
      mockContainer.children.push(child);
      return child;
    },
    children: [] as any[],
  };

  // Mock DOM environment if document is missing
  if (typeof document === "undefined") {
    (globalThis as any).document = {
      querySelector: () => mockContainer,
      createElement: (tag: string) => {
        const el: any = {
          tagName: tag.toUpperCase(),
          className: "",
          style: {},
          textContent: "",
          innerHTML: "",
          children: [] as any[],
          appendChild: (c: any) => { el.children.push(c); return c; },
          addEventListener: () => {},
          attachShadow: () => ({
            children: [] as any[],
            appendChild: (c: any) => c,
          }),
        };
        return el;
      },
    };
  }

  const { host, shadow } = createShadowHost(mockContainer as unknown as HTMLElement);
  assert(host !== null, "Host element should be created");
  assert(shadow !== null, "Shadow root should be attached");

  // Test 3: YourSec initialization
  YourSec.init({
    publicKey: "pk_test_demo",
    apiUrl: "http://localhost:54321/functions/v1",
  });
  assert(YourSec !== null, "YourSec singleton should be initialized");
}

if (typeof Deno !== "undefined" && Deno.test) {
  Deno.test("AdaptiveAuth SDK client tests", () => {
    runSdkTests((cond, msg) => {
      if (!cond) throw new Error(msg || "Assertion failed");
    });
  });
}
