"use strict";
var YourSec = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // packages/sdk/src/index.ts
  var index_exports = {};
  __export(index_exports, {
    YourSec: () => YourSec,
    YourSecClient: () => YourSecClient,
    browserPasskeys: () => browserPasskeys,
    default: () => index_default
  });

  // packages/sdk/src/api.ts
  var ApiClient = class {
    apiUrl;
    publicKey;
    constructor(apiUrl, publicKey) {
      this.apiUrl = apiUrl.replace(/\/+$/, "");
      this.publicKey = publicKey;
    }
    async request(endpoint, body) {
      const response = await fetch(`${this.apiUrl}${endpoint}`, {
        method: "POST",
        headers: {
          "x-public-key": this.publicKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const errorMsg = data.error || `HTTP ${response.status}: Request failed`;
        const err = new Error(errorMsg);
        err.status = response.status;
        err.data = data;
        throw err;
      }
      return data;
    }
    async enrollStart(sessionId, factor) {
      return this.request("/enroll-start", { sessionId, factor });
    }
    async enrollComplete(sessionId, factor, payload) {
      return this.request("/enroll-complete", {
        sessionId,
        factor,
        ...payload
      });
    }
    async verifyStart(sessionId) {
      return this.request("/verify-start", { sessionId });
    }
    async verifyComplete(sessionId, payload) {
      return this.request("/verify-complete", {
        sessionId,
        ...payload
      });
    }
  };

  // packages/sdk/src/ui/shadow-dom.ts
  function createShadowHost(container) {
    const parent = typeof container === "string" ? document.querySelector(container) : container;
    if (!parent) {
      throw new Error(`AdaptiveAuth: container '${container}' not found in DOM`);
    }
    parent.innerHTML = "";
    const host = document.createElement("div");
    host.className = "adaptive-auth-root";
    parent.appendChild(host);
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
    :host {
      display: block;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #1e293b;
      box-sizing: border-box;
    }
    *, *::before, *::after {
      box-sizing: inherit;
    }
    .aa-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05);
      padding: 20px;
      max-width: 360px;
      margin: 0 auto;
      text-align: center;
    }
    .aa-header {
      margin-bottom: 16px;
    }
    .aa-title {
      font-size: 1.1rem;
      font-weight: 600;
      margin: 0 0 6px 0;
      color: #0f172a;
    }
    .aa-subtitle {
      font-size: 0.85rem;
      color: #64748b;
      margin: 0;
      line-height: 1.4;
    }
    .aa-canvas-wrapper {
      position: relative;
      margin: 12px auto;
      display: inline-block;
      border: 2px dashed #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
      overflow: hidden;
      touch-action: none;
      cursor: crosshair;
    }
    .aa-canvas-wrapper.active {
      border-color: #3b82f6;
      background: #ffffff;
    }
    canvas {
      display: block;
      touch-action: none;
    }
    .aa-actions {
      display: flex;
      gap: 10px;
      justify-content: center;
      margin-top: 14px;
    }
    .aa-btn {
      appearance: none;
      border: none;
      border-radius: 6px;
      padding: 9px 16px;
      font-size: 0.875rem;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.15s ease;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }
    .aa-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .aa-btn-primary {
      background: #2563eb;
      color: #ffffff;
    }
    .aa-btn-primary:hover:not(:disabled) {
      background: #1d4ed8;
    }
    .aa-btn-secondary {
      background: #f1f5f9;
      color: #475569;
    }
    .aa-btn-secondary:hover:not(:disabled) {
      background: #e2e8f0;
      color: #1e293b;
    }
    .aa-status {
      margin-top: 12px;
      font-size: 0.825rem;
      min-height: 20px;
    }
    .aa-status.error {
      color: #dc2626;
      font-weight: 500;
    }
    .aa-status.success {
      color: #16a34a;
      font-weight: 500;
    }
    .aa-status.info {
      color: #3b82f6;
    }
    .aa-indicator {
      display: flex;
      justify-content: center;
      gap: 6px;
      margin-bottom: 12px;
    }
    .aa-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #e2e8f0;
      transition: background 0.2s ease;
    }
    .aa-dot.completed {
      background: #16a34a;
    }
    .aa-dot.current {
      background: #2563eb;
      transform: scale(1.2);
    }
    .aa-badge {
      display: inline-block;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      padding: 3px 8px;
      border-radius: 9999px;
      background: #eff6ff;
      color: #1d4ed8;
      margin-bottom: 8px;
    }
    .aa-passkey-icon {
      width: 32px;
      height: 32px;
      margin: 0 auto 10px auto;
      color: #2563eb;
    }
  `;
    shadow.appendChild(style);
    return { host, shadow };
  }

  // packages/sdk/src/ui/drawing-pad.ts
  var DrawingPad = class {
    canvas;
    ctx;
    wrapper;
    strokes = [];
    currentStroke = null;
    isDrawing = false;
    clearBtn;
    submitBtn;
    options;
    constructor(parent, options) {
      this.options = options;
      const width = options.width || 300;
      const height = options.height || 200;
      this.wrapper = document.createElement("div");
      this.wrapper.className = "aa-canvas-wrapper";
      this.canvas = document.createElement("canvas");
      this.canvas.width = width;
      this.canvas.height = height;
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
      const ctx = this.canvas.getContext("2d");
      if (!ctx) throw new Error("Could not get 2D canvas context");
      this.ctx = ctx;
      this.ctx.lineCap = "round";
      this.ctx.lineJoin = "round";
      this.ctx.lineWidth = 3.5;
      this.ctx.strokeStyle = "#1e293b";
      this.wrapper.appendChild(this.canvas);
      parent.appendChild(this.wrapper);
      const actions = document.createElement("div");
      actions.className = "aa-actions";
      this.clearBtn = document.createElement("button");
      this.clearBtn.className = "aa-btn aa-btn-secondary";
      this.clearBtn.textContent = "Clear";
      this.clearBtn.type = "button";
      this.clearBtn.addEventListener("click", () => this.clear());
      this.submitBtn = document.createElement("button");
      this.submitBtn.className = "aa-btn aa-btn-primary";
      this.submitBtn.textContent = options.isEnrollment ? `Save Sample (${(options.sampleIndex || 0) + 1}/${options.totalSamples || 3})` : "Verify Drawing";
      this.submitBtn.type = "button";
      this.submitBtn.disabled = true;
      this.submitBtn.addEventListener("click", () => this.submit());
      actions.appendChild(this.clearBtn);
      actions.appendChild(this.submitBtn);
      parent.appendChild(actions);
      this.bindEvents();
    }
    bindEvents() {
      this.canvas.addEventListener("pointerdown", (e) => this.onPointerDown(e));
      this.canvas.addEventListener("pointermove", (e) => this.onPointerMove(e));
      this.canvas.addEventListener("pointerup", (e) => this.onPointerUp(e));
      this.canvas.addEventListener("pointerleave", (e) => this.onPointerUp(e));
      this.canvas.addEventListener("pointercancel", (e) => this.onPointerUp(e));
    }
    getCanvasPoint(e) {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
        t: Date.now()
      };
    }
    onPointerDown(e) {
      e.preventDefault();
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
      }
      this.isDrawing = true;
      this.wrapper.classList.add("active");
      const pt = this.getCanvasPoint(e);
      this.currentStroke = [pt];
      this.strokes.push(this.currentStroke);
      this.ctx.beginPath();
      this.ctx.moveTo(pt.x, pt.y);
    }
    onPointerMove(e) {
      if (!this.isDrawing || !this.currentStroke) return;
      e.preventDefault();
      const pt = this.getCanvasPoint(e);
      this.currentStroke.push(pt);
      this.ctx.lineTo(pt.x, pt.y);
      this.ctx.stroke();
      if (this.submitBtn.disabled && this.strokes.length > 0) {
        this.submitBtn.disabled = false;
      }
    }
    onPointerUp(e) {
      if (!this.isDrawing) return;
      this.isDrawing = false;
      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch {
      }
    }
    clear() {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.strokes = [];
      this.currentStroke = null;
      this.submitBtn.disabled = true;
      this.clearBtn.disabled = false;
      this.wrapper.classList.remove("active");
      if (this.options.onClear) this.options.onClear();
    }
    // Enrollment: move the pad on to the next sample
    setSampleIndex(index) {
      this.options.sampleIndex = index;
      this.submitBtn.textContent = `Save Sample (${index + 1}/${this.options.totalSamples || 3})`;
    }
    getStrokes() {
      return JSON.parse(JSON.stringify(this.strokes));
    }
    setDisabled(disabled) {
      this.clearBtn.disabled = disabled;
      this.submitBtn.disabled = disabled || this.strokes.length === 0;
    }
    submit() {
      if (this.strokes.length === 0) return;
      this.setDisabled(true);
      this.options.onSubmit(this.getStrokes());
    }
  };

  // packages/sdk/src/ui/webauthn-ui.ts
  var WebAuthnUi = class {
    button;
    statusEl;
    constructor(parent, options) {
      const wrapper = document.createElement("div");
      wrapper.style.margin = "20px 0";
      const iconContainer = document.createElement("div");
      iconContainer.className = "aa-passkey-icon";
      iconContainer.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M2 12C2 6.5 6.5 2 12 2a10 10 0 0 1 8 4"/>
        <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/>
        <path d="M8.65 22A8 8 0 0 1 9 12a3 3 0 0 1 3-3c2 0 4 1.5 4 4v3"/>
        <path d="M14 18a2 2 0 0 0 4 0v-4a6 6 0 0 0-4-5.66"/>
        <path d="M12 12v3"/>
      </svg>
    `;
      wrapper.appendChild(iconContainer);
      this.button = document.createElement("button");
      this.button.className = "aa-btn aa-btn-primary";
      this.button.style.width = "100%";
      this.button.textContent = "Use Face ID / Fingerprint";
      this.button.type = "button";
      this.button.addEventListener("click", () => {
        this.button.disabled = true;
        options.onAuthenticate();
      });
      wrapper.appendChild(this.button);
      this.statusEl = document.createElement("div");
      this.statusEl.className = "aa-status info";
      this.statusEl.textContent = options.statusText || "Click to verify with your device passkey";
      wrapper.appendChild(this.statusEl);
      parent.appendChild(wrapper);
    }
    setStatus(text, type = "info") {
      this.statusEl.className = `aa-status ${type}`;
      this.statusEl.textContent = text;
    }
    setDisabled(disabled) {
      this.button.disabled = disabled;
    }
  };

  // packages/sdk/src/index.ts
  function b64urlToBytes(value) {
    return Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  }
  var browserPasskeys = {
    async register(creationOptions) {
      const credential = await navigator.credentials.create({
        publicKey: {
          ...creationOptions,
          challenge: b64urlToBytes(creationOptions.challenge),
          user: { ...creationOptions.user, id: b64urlToBytes(creationOptions.user.id) }
        }
      });
      return serializeRegistration(credential);
    },
    async authenticate(requestOptions) {
      const assertion = await navigator.credentials.get({
        publicKey: {
          ...requestOptions,
          challenge: b64urlToBytes(requestOptions.challenge),
          allowCredentials: (requestOptions.allowCredentials || []).map((c) => ({ ...c, id: b64urlToBytes(c.id) }))
        }
      });
      return serializeAssertion(assertion);
    }
  };
  var YourSecClient = class {
    config = null;
    api = null;
    passkeys;
    constructor(deps = {}) {
      this.api = deps.api ?? null;
      this.passkeys = deps.passkeys ?? browserPasskeys;
    }
    init(config) {
      this.config = {
        apiUrl: config.apiUrl || "http://localhost:54321/functions/v1",
        publicKey: config.publicKey
      };
      this.api = new ApiClient(this.config.apiUrl, this.config.publicKey);
    }
    getApi() {
      if (!this.api) {
        throw new Error("YourSec has not been initialized. Please call YourSec.init({ publicKey, apiUrl }) first.");
      }
      return this.api;
    }
    /**
     * Enroll a second factor (Drawing or Face ID/Passkey)
     */
    async enroll(options) {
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
    async renderEnrollFace(_shadow, card, title, subtitle, statusEl, options) {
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
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            statusEl.className = "aa-status error";
            statusEl.textContent = `Enrollment failed: ${message}`;
            options.onDone({ success: false, error: message });
          }
        }
      });
    }
    async renderEnrollDrawing(shadow, card, title, subtitle, statusEl, options) {
      const api = this.getApi();
      title.textContent = "Personal Drawing Setup";
      subtitle.textContent = "Draw your unique secret pattern 3 times to establish your biometric template.";
      const samples = [];
      const totalSamples = 3;
      const indicator = document.createElement("div");
      indicator.className = "aa-indicator";
      const dots = [];
      for (let i = 0; i < totalSamples; i++) {
        const dot = document.createElement("div");
        dot.className = `aa-dot ${i === 0 ? "current" : ""}`;
        indicator.appendChild(dot);
        dots.push(dot);
      }
      card.appendChild(indicator);
      let drawingPad;
      const setupPad = (index) => {
        drawingPad = new DrawingPad(card, {
          isEnrollment: true,
          sampleIndex: index,
          totalSamples,
          onSubmit: async (drawing) => {
            samples.push(drawing);
            const done = samples.length;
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
              } catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                statusEl.className = "aa-status error";
                statusEl.textContent = `Enrollment failed: ${message}`;
                options.onDone({ success: false, error: message });
              }
            }
          }
        });
      };
      setupPad(0);
    }
    /**
     * Verify second factor challenge (Drawing or Face ID)
     */
    async verify(options) {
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
                  location: options.location
                });
                statusEl.className = "aa-status success";
                statusEl.textContent = "Verified!";
                setTimeout(() => options.onSuccess(res.token, res), 600);
              } catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                statusEl.className = "aa-status error";
                statusEl.textContent = message;
                options.onFail(message);
              }
            }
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
                  location: options.location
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
              } catch (err) {
                const error = err;
                const errorMsg = error.data?.error || error.message;
                statusEl.className = "aa-status error";
                statusEl.textContent = errorMsg;
                pad.clear();
                options.onFail(errorMsg, error.data);
              }
            }
          });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        statusEl.className = "aa-status error";
        statusEl.textContent = message;
        options.onFail(message);
      }
    }
  };
  var YourSec = new YourSecClient();
  var index_default = YourSec;
  function bufferToBase64Url(buffer) {
    if (!buffer) return void 0;
    const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function serializeRegistration(credential) {
    const response = credential.response;
    return {
      id: credential.id,
      rawId: bufferToBase64Url(credential.rawId),
      type: credential.type,
      authenticatorAttachment: credential.authenticatorAttachment ?? void 0,
      clientExtensionResults: credential.getClientExtensionResults(),
      response: {
        clientDataJSON: bufferToBase64Url(response.clientDataJSON),
        attestationObject: bufferToBase64Url(response.attestationObject),
        transports: typeof response.getTransports === "function" ? response.getTransports() : void 0
      }
    };
  }
  function serializeAssertion(credential) {
    const response = credential.response;
    return {
      id: credential.id,
      rawId: bufferToBase64Url(credential.rawId),
      type: credential.type,
      authenticatorAttachment: credential.authenticatorAttachment ?? void 0,
      clientExtensionResults: credential.getClientExtensionResults(),
      response: {
        clientDataJSON: bufferToBase64Url(response.clientDataJSON),
        authenticatorData: bufferToBase64Url(response.authenticatorData),
        signature: bufferToBase64Url(response.signature),
        userHandle: bufferToBase64Url(response.userHandle)
      }
    };
  }
  return __toCommonJS(index_exports);
})();
YourSec = YourSec.default;
//# sourceMappingURL=index.global.js.map
