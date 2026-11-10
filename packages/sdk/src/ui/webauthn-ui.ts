// WebAuthn Passkey UI Component for Face ID / Fingerprint

export interface WebAuthnUiOptions {
  onAuthenticate: () => Promise<void> | void;
  statusText?: string;
}

export class WebAuthnUi {
  private button: HTMLButtonElement;
  private statusEl: HTMLDivElement;

  constructor(parent: HTMLElement | ShadowRoot, options: WebAuthnUiOptions) {
    const wrapper = document.createElement("div");
    wrapper.style.margin = "20px 0";

    // Passkey / Biometric SVG Icon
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

  public setStatus(text: string, type: "info" | "error" | "success" = "info") {
    this.statusEl.className = `aa-status ${type}`;
    this.statusEl.textContent = text;
  }

  public setDisabled(disabled: boolean) {
    this.button.disabled = disabled;
  }
}
