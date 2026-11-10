// AdaptiveAuth Quicklook: renders the real end-user widget for the developer console,
// backed by a local stand-in instead of the live API. Drawings are matched with the
// same algorithm the server uses. The device Face ID / fingerprint prompt is simulated:
// running a real WebAuthn ceremony here would create a real passkey on the viewer's device.

import { YourSecClient, type ApiLike, type PasskeyProvider } from "./index.ts";
import {
  createEnrollmentTemplate,
  verifyDrawing,
  type DrawingTemplate,
} from "../../../supabase/functions/_shared/drawing.ts";

export type PreviewFactor = "face" | "drawing";
export type PreviewFlow = "enroll" | "verify";

export interface PreviewOptions {
  container: HTMLElement;
  flow: PreviewFlow;
  factor: PreviewFactor;
  /** Called when the widget reports a result, with a short human-readable outcome */
  onResult?: (outcome: { ok: boolean; message: string }) => void;
}

const MAX_ATTEMPTS = 3;
const DUMMY_B64 = "cHJldmlldw"; // "preview"

function failure(message: string): Error {
  const err = new Error(message) as Error & { data: { error: string } };
  err.data = { error: message };
  return err;
}

// Shared across renders so "Enroll" then "Verify" behaves like a real user's journey
const state: { template: DrawingTemplate | null; faceEnrolled: boolean; attempts: number } = {
  template: null,
  faceEnrolled: false,
  attempts: 0,
};

export function resetPreview() {
  state.template = null;
  state.faceEnrolled = false;
  state.attempts = 0;
}

export function previewStatus() {
  return { drawingEnrolled: Boolean(state.template), faceEnrolled: state.faceEnrolled };
}

function createPreviewApi(factor: PreviewFactor): ApiLike {
  return {
    async enrollStart(_sessionId: string, f: "face" | "drawing") {
      if (f === "face") {
        return {
          challenge: DUMMY_B64,
          rp: { name: "Your app", id: "preview" },
          user: { id: DUMMY_B64, name: "user@example.com", displayName: "user@example.com" },
          pubKeyCredParams: [{ alg: -7, type: "public-key" }],
        };
      }
      return { factor: "drawing", requiredSamples: 3 };
    },

    async enrollComplete(_sessionId: string, f: "face" | "drawing", payload: { samples?: any[] }) {
      if (f === "face") {
        state.faceEnrolled = true;
        state.attempts = 0;
        return { success: true, factor: "face", token: "preview-token" };
      }
      const { template, error } = createEnrollmentTemplate(payload.samples || []);
      if (!template) throw failure(error || "Could not build a template from these drawings");
      state.template = template;
      state.attempts = 0;
      return { success: true, factor: "drawing", threshold: template.threshold, token: "preview-token" };
    },

    async verifyStart(_sessionId: string) {
      if (factor === "face") {
        return { method: "face", options: { challenge: DUMMY_B64, rpId: "preview", allowCredentials: [] } };
      }
      return { method: "drawing", canvasDimensions: { width: 300, height: 200 } };
    },

    async verifyComplete(_sessionId: string, payload: { drawing?: any[] }) {
      if (factor === "face") {
        return { success: true, method: "face", token: "preview-token", score: 1 };
      }
      if (!state.template) throw failure("No pattern enrolled yet: run the Enrollment preview first.");
      if (state.attempts >= MAX_ATTEMPTS) {
        throw failure("Maximum verification attempts exceeded. Account temporarily locked.");
      }
      const result = verifyDrawing(payload.drawing || [], state.template);
      if (result.matched) {
        state.attempts = 0;
        return { success: true, method: "drawing", token: "preview-token", score: result.score };
      }
      state.attempts++;
      const left = MAX_ATTEMPTS - state.attempts;
      const reason = result.reason || "Drawing does not match the enrolled pattern";
      throw failure(left > 0 ? `${reason}. ${left} attempt${left === 1 ? "" : "s"} left.` :
        "Maximum verification attempts exceeded. Account temporarily locked.");
    },
  } as unknown as ApiLike;
}

// Simulated OS biometric sheet, drawn over the preview area
function simulatedPasskeys(container: HTMLElement): PasskeyProvider {
  const prompt = (title: string) =>
    new Promise<unknown>((resolve) => {
      const overlay = document.createElement("div");
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-label", "Simulated device prompt");
      overlay.style.cssText =
        "position:absolute;inset:0;display:flex;align-items:center;justify-content:center;" +
        "background:rgba(15,23,42,.45);border-radius:12px;z-index:5;";
      const sheet = document.createElement("div");
      sheet.style.cssText =
        "background:#fff;color:#0f172a;border-radius:16px;padding:22px 26px;width:230px;text-align:center;" +
        "box-shadow:0 12px 40px rgba(0,0,0,.25);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;";
      sheet.innerHTML =
        '<svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" style="display:block;margin:0 auto 10px">' +
        '<g fill="none" stroke="#0f766e" stroke-width="3" stroke-linecap="round">' +
        '<path d="M8 20V12a4 4 0 0 1 4-4h8M44 8h8a4 4 0 0 1 4 4v8M56 44v8a4 4 0 0 1-4 4h-8M20 56h-8a4 4 0 0 1-4-4v-8"/>' +
        '<path d="M22 24v4M42 24v4M32 26v10h-3M24 44c4 3 12 3 16 0"/></g></svg>' +
        '<div style="font-weight:600;font-size:15px" data-role="title"></div>' +
        '<div style="font-size:12px;color:#64748b;margin-top:4px" data-role="sub">Simulated device prompt</div>';
      (sheet.querySelector('[data-role="title"]') as HTMLElement).textContent = title;
      overlay.appendChild(sheet);
      container.appendChild(overlay);
      setTimeout(() => {
        (sheet.querySelector('[data-role="title"]') as HTMLElement).textContent = "✓ Recognized";
        (sheet.querySelector('[data-role="sub"]') as HTMLElement).textContent = "Face ID / fingerprint";
      }, 1100);
      setTimeout(() => {
        overlay.remove();
        resolve({ id: "preview-credential", type: "public-key", response: {} });
      }, 1700);
    });
  return {
    register: () => prompt("Set up Face ID"),
    authenticate: () => prompt("Face ID"),
  };
}

export function mountPreview(options: PreviewOptions) {
  const { container, flow, factor, onResult } = options;
  container.style.position = container.style.position || "relative";
  const widgetHost = document.createElement("div");
  container.replaceChildren(widgetHost);

  const client = new YourSecClient({ api: createPreviewApi(factor), passkeys: simulatedPasskeys(container) });

  if (flow === "enroll") {
    client.enroll({
      sessionId: "preview",
      container: widgetHost,
      factor,
      onDone: (r) =>
        onResult?.(r.success
          ? { ok: true, message: factor === "drawing" ? "Pattern enrolled. Now try the Verification preview." : "Face ID set up." }
          : { ok: false, message: r.error || "Enrollment failed" }),
    });
  } else {
    client.verify({
      sessionId: "preview",
      container: widgetHost,
      onSuccess: () => onResult?.({ ok: true, message: "Verified: your backend would now receive a one-time token." }),
      onFail: (reason) => onResult?.({ ok: false, message: reason }),
    });
  }
}
