"use strict";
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

// packages/server/src/index.ts
var index_exports = {};
__export(index_exports, {
  AdaptiveAuthServer: () => AdaptiveAuthServer
});
module.exports = __toCommonJS(index_exports);
var AdaptiveAuthServer = class {
  apiUrl;
  secretKey;
  publicKey;
  constructor(config) {
    if (!config.apiUrl) {
      throw new Error("AdaptiveAuth: apiUrl is required");
    }
    if (!config.secretKey) {
      throw new Error("AdaptiveAuth: secretKey is required");
    }
    this.apiUrl = config.apiUrl.replace(/\/+$/, "");
    this.secretKey = config.secretKey;
    this.publicKey = config.publicKey;
  }
  /**
   * Evaluates login risk by comparing current location with last known user location.
   */
  async createSession(params) {
    try {
      const response = await fetch(`${this.apiUrl}/create-session`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${this.secretKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          userId: params.userId,
          location: params.location,
          ip: params.ip
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return {
          decision: "step_up",
          error: data.error || `HTTP ${response.status}: Failed to create session`
        };
      }
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        decision: "step_up",
        error: `Network error: ${message}`
      };
    }
  }
  /**
   * Cryptographically verifies the short-lived signed JWT returned after step-up.
   */
  async verifyToken(token) {
    try {
      const response = await fetch(`${this.apiUrl}/verify-token`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${this.secretKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ token })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return {
          ok: false,
          error: data.error || `HTTP ${response.status}: Failed to verify token`
        };
      }
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        error: `Network error: ${message}`
      };
    }
  }
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  AdaptiveAuthServer
});
//# sourceMappingURL=index.cjs.map
