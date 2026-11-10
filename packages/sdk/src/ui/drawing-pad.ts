// Canvas-based Biometric Drawing Pad inside Shadow DOM

export interface Point {
  x: number;
  y: number;
  t: number;
}

export type Stroke = Point[];
export type RawDrawing = Stroke[];

export interface DrawingPadOptions {
  width?: number;
  height?: number;
  onSubmit: (drawing: RawDrawing) => Promise<void> | void;
  onClear?: () => void;
  isEnrollment?: boolean;
  sampleIndex?: number;
  totalSamples?: number;
}

export class DrawingPad {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private wrapper: HTMLDivElement;
  private strokes: RawDrawing = [];
  private currentStroke: Stroke | null = null;
  private isDrawing = false;
  private clearBtn: HTMLButtonElement;
  private submitBtn: HTMLButtonElement;
  private options: DrawingPadOptions;

  constructor(parent: HTMLElement | ShadowRoot, options: DrawingPadOptions) {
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

    // Styling of canvas lines
    this.ctx.lineCap = "round";
    this.ctx.lineJoin = "round";
    this.ctx.lineWidth = 3.5;
    this.ctx.strokeStyle = "#1e293b";

    this.wrapper.appendChild(this.canvas);
    parent.appendChild(this.wrapper);

    // Actions
    const actions = document.createElement("div");
    actions.className = "aa-actions";

    this.clearBtn = document.createElement("button");
    this.clearBtn.className = "aa-btn aa-btn-secondary";
    this.clearBtn.textContent = "Clear";
    this.clearBtn.type = "button";
    this.clearBtn.addEventListener("click", () => this.clear());

    this.submitBtn = document.createElement("button");
    this.submitBtn.className = "aa-btn aa-btn-primary";
    this.submitBtn.textContent = options.isEnrollment
      ? `Save Sample (${(options.sampleIndex || 0) + 1}/${options.totalSamples || 3})`
      : "Verify Drawing";
    this.submitBtn.type = "button";
    this.submitBtn.disabled = true;
    this.submitBtn.addEventListener("click", () => this.submit());

    actions.appendChild(this.clearBtn);
    actions.appendChild(this.submitBtn);
    parent.appendChild(actions);

    this.bindEvents();
  }

  private bindEvents() {
    this.canvas.addEventListener("pointerdown", (e) => this.onPointerDown(e));
    this.canvas.addEventListener("pointermove", (e) => this.onPointerMove(e));
    this.canvas.addEventListener("pointerup", (e) => this.onPointerUp(e));
    this.canvas.addEventListener("pointerleave", (e) => this.onPointerUp(e));
    this.canvas.addEventListener("pointercancel", (e) => this.onPointerUp(e));
  }

  private getCanvasPoint(e: PointerEvent): Point {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
      t: Date.now(),
    };
  }

  private onPointerDown(e: PointerEvent) {
    e.preventDefault();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Capture is best-effort (fails for some synthetic or already-released pointers)
    }
    this.isDrawing = true;
    this.wrapper.classList.add("active");

    const pt = this.getCanvasPoint(e);
    this.currentStroke = [pt];
    this.strokes.push(this.currentStroke);

    this.ctx.beginPath();
    this.ctx.moveTo(pt.x, pt.y);
  }

  private onPointerMove(e: PointerEvent) {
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

  private onPointerUp(e: PointerEvent) {
    if (!this.isDrawing) return;
    this.isDrawing = false;
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

  public clear() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.strokes = [];
    this.currentStroke = null;
    this.submitBtn.disabled = true;
    this.clearBtn.disabled = false;
    this.wrapper.classList.remove("active");
    if (this.options.onClear) this.options.onClear();
  }

  // Enrollment: move the pad on to the next sample
  public setSampleIndex(index: number) {
    this.options.sampleIndex = index;
    this.submitBtn.textContent = `Save Sample (${index + 1}/${this.options.totalSamples || 3})`;
  }

  public getStrokes(): RawDrawing {
    return JSON.parse(JSON.stringify(this.strokes));
  }

  public setDisabled(disabled: boolean) {
    this.clearBtn.disabled = disabled;
    this.submitBtn.disabled = disabled || this.strokes.length === 0;
  }

  private submit() {
    if (this.strokes.length === 0) return;
    this.setDisabled(true);
    this.options.onSubmit(this.getStrokes());
  }
}
