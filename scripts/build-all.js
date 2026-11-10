// Build script for AdaptiveAuth SDK and Server packages

import * as esbuild from "esbuild";
import * as path from "node:path";
import * as fs from "node:fs";

const __dirname = path.resolve();

async function build() {
  console.log("🔨 Building @adaptiveauth/sdk...");
  const sdkOutDir = path.join(__dirname, "packages", "sdk", "dist");
  fs.mkdirSync(sdkOutDir, { recursive: true });

  // 1. SDK ESM
  await esbuild.build({
    entryPoints: [path.join(__dirname, "packages", "sdk", "src", "index.ts")],
    bundle: true,
    format: "esm",
    outfile: path.join(sdkOutDir, "index.js"),
    sourcemap: true,
    target: "es2022",
  });

  // 2. SDK CommonJS
  await esbuild.build({
    entryPoints: [path.join(__dirname, "packages", "sdk", "src", "index.ts")],
    bundle: true,
    format: "cjs",
    outfile: path.join(sdkOutDir, "index.cjs"),
    sourcemap: true,
    target: "es2022",
  });

  // 3. SDK IIFE / UMD (Global: YourSec)
  await esbuild.build({
    entryPoints: [path.join(__dirname, "packages", "sdk", "src", "index.ts")],
    bundle: true,
    format: "iife",
    globalName: "YourSec",
    // Expose the client itself as window.YourSec (not the module namespace)
    footer: { js: "YourSec = YourSec.default;" },
    outfile: path.join(sdkOutDir, "index.global.js"),
    sourcemap: true,
    target: "es2022",
  });
  console.log("✅ @adaptiveauth/sdk built successfully (ESM, CJS, IIFE)");

  // Publish the browser bundle with the developer dashboard (served at /sdk/adaptiveauth.js)
  const dashboardSdkDir = path.join(__dirname, "dashboard", "sdk");
  fs.mkdirSync(dashboardSdkDir, { recursive: true });
  fs.copyFileSync(path.join(sdkOutDir, "index.global.js"), path.join(dashboardSdkDir, "adaptiveauth.js"));
  console.log("✅ Copied browser SDK to dashboard/sdk/adaptiveauth.js");

  // Console Quicklook bundle (real widget + local stand-in API; not part of the public SDK)
  await esbuild.build({
    entryPoints: [path.join(__dirname, "packages", "sdk", "src", "preview.ts")],
    bundle: true,
    format: "esm",
    outfile: path.join(dashboardSdkDir, "preview.js"),
    target: "es2022",
    minify: true,
  });
  console.log("✅ Built console Quicklook bundle at dashboard/sdk/preview.js");

  console.log("🔨 Building @adaptiveauth/server...");
  const serverOutDir = path.join(__dirname, "packages", "server", "dist");
  fs.mkdirSync(serverOutDir, { recursive: true });

  // Server ESM
  await esbuild.build({
    entryPoints: [path.join(__dirname, "packages", "server", "src", "index.ts")],
    bundle: true,
    format: "esm",
    outfile: path.join(serverOutDir, "index.js"),
    sourcemap: true,
    platform: "node",
    target: "node18",
  });

  // Server CommonJS
  await esbuild.build({
    entryPoints: [path.join(__dirname, "packages", "server", "src", "index.ts")],
    bundle: true,
    format: "cjs",
    outfile: path.join(serverOutDir, "index.cjs"),
    sourcemap: true,
    platform: "node",
    target: "node18",
  });
  console.log("✅ @adaptiveauth/server built successfully (ESM, CJS)");
}

build().catch((err) => {
  console.error("Build failed:", err);
  process.exit(1);
});
