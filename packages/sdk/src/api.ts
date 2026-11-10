// Client API client for AdaptiveAuth Edge Functions

export class ApiClient {
  private apiUrl: string;
  private publicKey: string;

  constructor(apiUrl: string, publicKey: string) {
    this.apiUrl = apiUrl.replace(/\/+$/, "");
    this.publicKey = publicKey;
  }

  private async request<T>(endpoint: string, body: Record<string, unknown>): Promise<T> {
    const response = await fetch(`${this.apiUrl}${endpoint}`, {
      method: "POST",
      headers: {
        "x-public-key": this.publicKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMsg = data.error || `HTTP ${response.status}: Request failed`;
      const err = new Error(errorMsg) as Error & { status: number; data: any };
      err.status = response.status;
      err.data = data;
      throw err;
    }

    return data as T;
  }

  async enrollStart(sessionId: string, factor: "face" | "drawing") {
    return this.request<any>("/enroll-start", { sessionId, factor });
  }

  async enrollComplete(sessionId: string, factor: "face" | "drawing", payload: { credential?: any; samples?: any[] }) {
    return this.request<any>("/enroll-complete", {
      sessionId,
      factor,
      ...payload,
    });
  }

  async verifyStart(sessionId: string) {
    return this.request<any>("/verify-start", { sessionId });
  }

  async verifyComplete(sessionId: string, payload: { credential?: any; drawing?: any[]; location?: { lat: number; lng: number } }) {
    return this.request<any>("/verify-complete", {
      sessionId,
      ...payload,
    });
  }
}
