// AdaptiveAuth SDK Entry Point - YourSec

import { ApiClient } from "./api.ts";
import { createShadowHost } from "./ui/shadow-dom.ts";
import { DrawingPad, type RawDrawing } from "./ui/drawing-pad.ts";
import { WebAuthnUi } from "./ui/webauthn-ui.ts";

export interface YourSecConfig {
  publicKey: string;
  apiUrl?: string;
}

export interface EnrollOptions {
  sessionId: string;
  container: HTMLElement | string;
  factor?: "face" | "drawing";
  onDone: (result: { success: boolean; token?: string; error?: string }) => void;
}

export interface VerifyOptions {
  sessionId: string;
  container: HTMLElement | string;
  location?: { lat: number; lng: number };
  onSuccess: (token: string, details?: any) => void;
  onFail: (reason: string, details?: any) => void;
}

// The subset of ApiClient the widget uses (lets the console preview swap in a local stand-in)
export type ApiLike = Pick<ApiClient, "enrollStart" | "enrollComplete" | "verifyStart" | "verifyComplete">;

// Performs the device passkey ceremony and returns the JSON-serialized credential
export interface PasskeyProvider {
  register(creationOptions: any): Promise<unknown>;
  authenticate(requestOptions: any): Promise<unknown>;
}

function b64urlToBytes(value: string): Uint8Array {
  return Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}

export const browserPasskeys: PasskeyProvider = {
  async register(creationOptions: any) {
    const credential = await navigator.credentials.create({
      publicKey: {
        ...creationOptions,
        challenge: b64urlToBytes(creationOptions.challenge),
        user: { ...creationOptions.user, id: b64urlToBytes(creationOptions.user.id) },
      },
    }) as PublicKeyCredential;
    return serializeRegistration(credential);
  },
  async authenticate(requestOptions: any) {
    const assertion = await navigator.credentials.get({
      publicKey: {
        ...requestOptions,
        challenge: b64urlToBytes(requestOptions.challenge),
        allowCredentials: (requestOptions.allowCredentials || []).map((c: any) => ({ ...c, id: b64urlToBytes(c.id) })),
      },
    }) as PublicKeyCredential;
    return serializeAssertion(assertion);
  },
};

export class YourSecClient {
  private config: { apiUrl: string; publicKey: string } | null = null;
  private api: ApiLike | null = null;
  private passkeys: PasskeyProvider;

  constructor(deps: { api?: ApiLike; passkeys?: PasskeyProvider } = {}) {
    this.api = deps.api ?? null;
    this.passkeys = deps.passkeys ?? browserPasskeys;
  }

  public init(config: YourSecConfig) {
    this.config = {
      apiUrl: config.apiUrl || "http://localhost:54321/functions/v1",
      publicKey: config.publicKey,
    };
    this.api = new ApiClient(this.config.apiUrl, this.config.publicKey);
  }

  private getApi(): ApiLike {
    if (!this.api) {
      throw new Error("YourSec has not been initialized. Please call YourSec.init({ publicKey, apiUrl }) first.");
    }
    return this.api;
  }

  /**
   * Enroll a second factor (Drawing or Face ID/Passkey)
   */
  public async enroll(options: EnrollOptions) {
    const api = this.getApi();
    const { shadow } = createShadowHost(options.container);

    const card = document.createElement("div");
    card.className = "aa-card";
    shadow.appendChild(card);

    const badge = document.createElement("span");
    badge.className = "aa-badge";
    badge.textContent = "Security Setup";
    card.appendChild(badge);

    const title = document.createElement("h3");
    title.className = "aa-title";
    title.textContent = "Enroll Second Factor";
    card.appendChild(title);

    const subtitle = document.createElement("p");
    subtitle.className = "aa-subtitle";
    subtitle.textContent = "Choose your preferred second factor authentication method.";
    card.appendChild(subtitle);

    const statusEl = document.createElement("div");
    statusEl.className = "aa-status";
    card.appendChild(statusEl);

    // If factor is not specified, let the user pick between Face ID and Personal Drawing
    if (!options.factor) {
      const choiceContainer = document.createElement("div");
      choiceContainer.className = "aa-actions";
      choiceContainer.style.flexDirection = "column";

      const faceBtn = document.createElement("button");
      faceBtn.className = "aa-btn aa-btn-primary";
      faceBtn.textContent = "Use Face ID / Passkey";
      faceBtn.type = "button";
      faceBtn.addEventListener("click", () => {
        choiceContainer.remove();
        this.renderEnrollFace(shadow, card, title, subtitle, statusEl, options);
      });

      const drawBtn = document.createElement("button");
      drawBtn.className = "aa-btn aa-btn-secondary";
      drawBtn.textContent = "Use Personal Drawing";
      drawBtn.type = "button";
      drawBtn.addEventListener("click", () => {
        choiceContainer.remove();
        this.renderEnrollDrawing(shadow, card, title, subtitle, statusEl, options);
      });

      choiceContainer.appendChild(faceBtn);
      choiceContainer.appendChild(drawBtn);
      card.appendChild(choiceContainer);
    } else if (options.factor === "face") {
      this.renderEnrollFace(shadow, card, title, subtitle, statusEl, options);
    } else {
      this.renderEnrollDrawing(shadow, card, title, subtitle, statusEl, options);
    }
  }

  private async renderEnrollFace(
    _shadow: ShadowRoot,
    card: HTMLDivElement,
    title: HTMLElement,
    subtitle: HTMLElement,
    statusEl: HTMLElement,
    options: EnrollOptions
  ) {
    const api = this.getApi();
    title.textContent = "Passkey Enrollment";
    subtitle.textContent = "Register your device biometrics (Face ID / Fingerprint / Windows Hello).";

    new WebAuthnUi(card, {
      statusText: "Click below to register your device authenticator",
      onAuthenticate: async () => {
        try {
          statusEl.className = "aa-status info";
          statusEl.textContent = "Requesting device registration...";

          const creationOptions = await api.enrollStart(options.sessionId, "face");

          const credential = await this.passkeys.register(creationOptions);

          statusEl.textContent = "Finalizing enrollment...";
          const response = await api.enrollComplete(options.sessionId, "face", { credential });

          statusEl.className = "aa-status success";
          statusEl.textContent = "Face ID registered successfully!";
          setTimeout(() => options.onDone({ success: true, token: response.token }), 800);
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          statusEl.className = "aa-status error";
          statusEl.textContent = `Enrollment failed: ${message}`;
          options.onDone({ success: false, error: message });
        }
      },
    });
  }

  private async renderEnrollDrawing(
    shadow: ShadowRoot,
    card: HTMLDivElement,
    title: HTMLElement,
    subtitle: HTMLElement,
    statusEl: HTMLElement,
    options: EnrollOptions
  ) {
    const api = this.getApi();
    title.textContent = "Personal Drawing Setup";
    subtitle.textContent = "Draw your unique secret pattern 3 times to establish your biometric template.";

    const samples: RawDrawing[] = [];
    const totalSamples = 3;

    // Indicator dots
    const indicator = document.createElement("div");
    indicator.className = "aa-indicator";
    const dots: HTMLDivElement[] = [];
    for (let i = 0; i < totalSamples; i++) {
      const dot = document.createElement("div");
      dot.className = `aa-dot ${i === 0 ? "current" : ""}`;
      indicator.appendChild(dot);
      dots.push(dot);
    }
    card.appendChild(indicator);

    let drawingPad: DrawingPad;

    const setupPad = (index: number) => {
      drawingPad = new DrawingPad(card, {
        isEnrollment: true,
        sampleIndex: index,
        totalSamples,
        onSubmit: async (drawing) => {
          samples.push(drawing);
          const done = samples.length; // samples captured so far
          dots[done - 1].className = "aa-dot completed";

          if (done < totalSamples) {
            dots[done].className = "aa-dot current";
            statusEl.className = "aa-status success";
            statusEl.textContent = `Sample ${done} captured! Draw it once more.`;
            drawingPad.clear();
            drawingPad.setSampleIndex(done);
            setTimeout(() => {
              statusEl.className = "aa-status info";
              statusEl.textContent = `Drawing sample ${done + 1} of ${totalSamples}`;
            }, 600);
          } else {
            statusEl.className = "aa-status info";
            statusEl.textContent = "Analyzing stroke dynamics and building template...";

            try {
              const res = await api.enrollComplete(options.sessionId, "drawing", { samples });
              statusEl.className = "aa-status success";
              statusEl.textContent = "Pattern enrolled successfully!";
              setTimeout(() => options.onDone({ success: true, token: res.token }), 800);
            } catch (err: unknown) {
              const message = err instanceof Error ? err.message : String(err);
              statusEl.className = "aa-status error";
              statusEl.textContent = `Enrollment failed: ${message}`;
              options.onDone({ success: false, error: message });
            }
          }
        },
      });
    };

    setupPad(0);
  }

  /**
   * Verify second factor challenge (Drawing or Face ID)
   */
  public async verify(options: VerifyOptions) {
    const api = this.getApi();
    const { shadow } = createShadowHost(options.container);

    const card = document.createElement("div");
    card.className = "aa-card";
    shadow.appendChild(card);

    const badge = document.createElement("span");
    badge.className = "aa-badge";
    badge.textContent = "Adaptive Challenge";
    card.appendChild(badge);

    const title = document.createElement("h3");
    title.className = "aa-title";
    title.textContent = "Security Verification";
    card.appendChild(title);

    const subtitle = document.createElement("p");
    subtitle.className = "aa-subtitle";
    subtitle.textContent = "Unfamiliar login location detected. Please verify your second factor.";
    card.appendChild(subtitle);

    const statusEl = document.createElement("div");
    statusEl.className = "aa-status info";
    statusEl.textContent = "Initializing step-up verification...";
    card.appendChild(statusEl);

    try {
      const challengeInfo = await api.verifyStart(options.sessionId);
      statusEl.textContent = "";

      if (challengeInfo.method === "face") {
        title.textContent = "Verify with Face ID / Fingerprint";
        subtitle.textContent = "Touch your sensor or look at your camera to confirm login.";

        new WebAuthnUi(card, {
          onAuthenticate: async () => {
            try {
              statusEl.className = "aa-status info";
              statusEl.textContent = "Authenticating...";

              const credential = await this.passkeys.authenticate(challengeInfo.options);

              const res = await api.verifyComplete(options.sessionId, {
                credential,
                location: options.location,
              });

              statusEl.className = "aa-status success";
              statusEl.textContent = "Verified!";
              setTimeout(() => options.onSuccess(res.token, res), 600);
            } catch (err: unknown) {
              const message = err instanceof Error ? err.message : String(err);
              statusEl.className = "aa-status error";
              statusEl.textContent = message;
              options.onFail(message);
            }
          },
        });
      } else {
        title.textContent = "Draw Your Secret Pattern";
        subtitle.textContent = "Please draw the personal pattern you registered at setup.";

        const pad = new DrawingPad(card, {
          onSubmit: async (drawing) => {
            statusEl.className = "aa-status info";
            statusEl.textContent = "Verifying drawing...";

            try {
              const res = await api.verifyComplete(options.sessionId, {
                drawing,
                location: options.location,
              });

              if (res.success) {
                statusEl.className = "aa-status success";
                statusEl.textContent = `Pattern verified! (Score: ${(res.score * 100).toFixed(0)}%)`;
                setTimeout(() => options.onSuccess(res.token, res), 600);
              } else {
                statusEl.className = "aa-status error";
                statusEl.textContent = res.error || "Verification failed";
                pad.clear();
                options.onFail(res.error || "Verification failed", res);
              }
            } catch (err: unknown) {
              const error = err as Error & { data?: any };
              const errorMsg = error.data?.error || error.message;
              statusEl.className = "aa-status error";
              statusEl.textContent = errorMsg;
              pad.clear();
              options.onFail(errorMsg, error.data);
            }
          },
        });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      statusEl.className = "aa-status error";
      statusEl.textContent = message;
      options.onFail(message);
    }
  }
}

export const YourSec = new YourSecClient();
export default YourSec;

// --- WebAuthn serialization (W3C JSON format expected by the AdaptiveAuth server) ---

function bufferToBase64Url(buffer: ArrayBuffer | ArrayBufferView | null | undefined): string | undefined {
  if (!buffer) return undefined;
  const bytes = buffer instanceof ArrayBuffer
    ? new Uint8Array(buffer)
    : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function serializeRegistration(credential: PublicKeyCredential) {
  const response = credential.response as AuthenticatorAttestationResponse;
  return {
    id: credential.id,
    rawId: bufferToBase64Url(credential.rawId),
    type: credential.type,
    authenticatorAttachment: (credential as any).authenticatorAttachment ?? undefined,
    clientExtensionResults: credential.getClientExtensionResults(),
    response: {
      clientDataJSON: bufferToBase64Url(response.clientDataJSON),
      attestationObject: bufferToBase64Url(response.attestationObject),
      transports: typeof response.getTransports === "function" ? response.getTransports() : undefined,
    },
  };
}

function serializeAssertion(credential: PublicKeyCredential) {
  const response = credential.response as AuthenticatorAssertionResponse;
  return {
    id: credential.id,
    rawId: bufferToBase64Url(credential.rawId),
    type: credential.type,
    authenticatorAttachment: (credential as any).authenticatorAttachment ?? undefined,
    clientExtensionResults: credential.getClientExtensionResults(),
    response: {
      clientDataJSON: bufferToBase64Url(response.clientDataJSON),
      authenticatorData: bufferToBase64Url(response.authenticatorData),
      signature: bufferToBase64Url(response.signature),
      userHandle: bufferToBase64Url(response.userHandle),
    },
  };
}
