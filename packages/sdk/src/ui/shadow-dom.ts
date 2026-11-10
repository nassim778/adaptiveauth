// Shadow DOM Isolation & Base Styles for AdaptiveAuth Widget

export function createShadowHost(container: HTMLElement | string): { host: HTMLElement; shadow: ShadowRoot } {
  const parent = typeof container === "string" ? document.querySelector(container) : container;
  if (!parent) {
    throw new Error(`AdaptiveAuth: container '${container}' not found in DOM`);
  }

  // Clear existing content inside container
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
