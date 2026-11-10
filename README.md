# AdaptiveAuth: Adaptive Second-Factor Authentication Backend-as-a-Service

**AdaptiveAuth** is a security backend-as-a-service (BaaS) that allows applications to add frictionless, risk-based adaptive second-factor authentication to their logins. Built on Supabase (Postgres, Row Level Security, Edge Functions), it evaluates physical login distance via the Haversine formula, requesting biometric step-up authentication only when unusual location changes occur.

Supported second-factor methods:
1. **Face ID / Touch ID / Fingerprint**: FIDO2 / WebAuthn platform passkeys (`authenticatorAttachment: "platform"`, `userVerification: "required"`).
2. **Biometric Drawing Pad**: Personal geometric patterns matched via Dynamic Time Warping (DTW) and variance-derived dynamic thresholding inside an isolated Shadow DOM widget.

---

## 1. Architecture Flow

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant ClientApp as Host App Client
    participant SDK as AdaptiveAuth SDK (Shadow DOM)
    participant DevServer as Developer Backend
    participant Edge as AdaptiveAuth Edge Functions
    participant DB as Supabase DB (RLS)

    User->>ClientApp: Login with Password
    ClientApp->>DevServer: POST /login (username, password, location)
    DevServer->>Edge: POST /create-session (userId, location, ip) [Bearer secret_key]
    Edge->>DB: Query last login & calculate haversine_km()
    alt Location unchanged (within 50 km radius)
        Edge-->>DevServer: { decision: "allow" }
        DevServer-->>ClientApp: Login Successful (No UI)
    else Location shifted (> 50 km radius) or First Step-Up
        Edge-->>DevServer: { decision: "step_up", sessionId, method }
        DevServer-->>ClientApp: Step-Up Required (sessionId)
        ClientApp->>SDK: YourSec.verify({ sessionId, container, onSuccess, onFail })
        alt Factor: Face ID / Passkey
            SDK->>Edge: POST /verify/start { sessionId } [x-public-key]
            Edge-->>SDK: WebAuthn Challenge & RP Options
            SDK->>User: Biometric Prompt (Platform Authenticator)
            User-->>SDK: Signed WebAuthn Assertion
            SDK->>Edge: POST /verify/complete { sessionId, credential }
        else Factor: Personal Drawing
            SDK->>User: Renders 300x200 Canvas Pad (Shadow DOM)
            User-->>SDK: Draws Secret Pattern
            SDK->>Edge: POST /verify/complete { sessionId, drawing }
        end
        Edge->>DB: Verify Biometrics / DTW Stroke Distance & Threshold
        alt Verified Successfully
            Edge->>DB: Mark session verified, record new login location
            Edge-->>SDK: Return signed ES256 JWT (2-minute TTL)
            SDK-->>ClientApp: onSuccess(token)
            ClientApp->>DevServer: POST /login/step-up { token }
            DevServer->>Edge: POST /verify-token { token } [Bearer secret_key]
            Edge-->>DevServer: { ok: true, userId, method }
            DevServer-->>ClientApp: Full Access Granted!
        else Verification Failed (<= 3 attempts)
            Edge->>DB: Increment attempt counter (Lockout after 3 fails)
            Edge-->>SDK: { error, attemptsRemaining }
            SDK-->>ClientApp: onFail(reason)
        end
    end
```

---

## 2. Directory Structure

```
AdaptiveAuth/
├── supabase/
│   ├── config.toml                     # Supabase local environment config
│   ├── migrations/
│   │   ├── 20261021000000_init_adaptive_auth.sql  # RLS tables, Haversine, cleanup functions
│   │   └── 20261110000000_security_hardening.sql  # Persistent lockouts & IP rate limits
│   └── functions/
│       ├── _shared/
│       │   ├── auth.ts                 # SHA-256 API key hashing & timing-safe equality
│       │   ├── cors.ts                 # CORS origin enforcement vs app.allowed_origins
│       │   ├── crypto.ts               # Web Crypto ES256 JWT signing, verification, and JWKS
│       │   ├── drawing.ts              # Centroid normalization, 64-pt resampling, DTW similarity
│       │   ├── db.ts                   # Supabase service role data layer + in-memory mock
│       │   └── rate_limit.ts           # Rate limiting and 3-attempt lockout manager
│       ├── create-session/index.ts     # POST /create-session (server-to-server)
│       ├── verify-token/index.ts       # POST /verify-token (server-to-server)
│       ├── jwks/index.ts               # GET /jwks (public ES256 JWKS)
│       ├── enroll-start/index.ts       # POST /enroll/start (client)
│       ├── enroll-complete/index.ts    # POST /enroll/complete (client)
│       ├── verify-start/index.ts       # POST /verify/start (client)
│       ├── verify-complete/index.ts    # POST /verify/complete (client)
│       └── tests/                      # Deno automated test suite
│           ├── drawing_test.ts         # Stroke normalization, DTW distance, noise tolerance
│           ├── haversine_test.ts       # Haversine distance tests
│           ├── crypto_test.ts          # ES256 signing, tampering rejection, JWKS
│           └── integration_test.ts     # Complete multi-step integration flow
├── packages/
│   ├── sdk/                            # Client SDK (Shadow DOM widget, bundled to ESM/CJS/UMD)
│   │   ├── src/index.ts                # YourSec entry point
│   │   ├── src/ui/shadow-dom.ts        # Encapsulated Shadow DOM container and styles
│   │   ├── src/ui/drawing-pad.ts       # Canvas pointer tracking and stroke extraction
│   │   ├── src/ui/webauthn-ui.ts       # Biometric passkey trigger
│   │   └── tests/sdk.test.ts           # SDK unit tests
│   └── server/                         # Node.js Server SDK for developer backends
│       ├── src/index.ts                # AdaptiveAuthServer: createSession(), verifyToken()
│       └── tests/server.test.ts        # Server SDK unit tests
├── examples/
│   └── demo/                           # Interactive Demo Application
│       ├── server.js                   # Developer Express backend with AdaptiveAuth
│       └── public/
│           ├── index.html              # Demo UI with location simulation controls
│           └── app.js                  # Frontend integration logic
├── scripts/
│   ├── build-all.js                    # Bundler for SDK and Server packages
│   ├── run-demo.ps1                    # Launches the local demo
│   └── run-tests.ps1                   # Runs all Deno, unit, and E2E tests
├── tests/
│   └── e2e_demo_test.js                # Full definition of done verification test
├── .env.example
└── README.md
```

---

## 3. Local Setup & Supabase Deployment

### Development Mode (Direct BaaS Dev Server)

To run the complete AdaptiveAuth BaaS platform in dev phase:

```bash
# Start the BaaS Developer Server (Edge Runtime + Developer Dashboard on Port 54321)
npm run dev
# or
deno run --allow-all src/server.ts
```

Open **http://localhost:54321/** in your browser to access the **AdaptiveAuth Developer Console**:
- **Tenant Management**: Provision applications and auto-generate `pk_live_...` and `sk_live_...` API keys.
- **Live Audit Trail**: Stream incoming authentication decisions, location deltas, and risk evaluations.
- **Edge Functions**: Live endpoints at `http://localhost:54321/functions/v1/`.

Run the automated integration test against the running BaaS server:
```bash
npm run test:integration
# or
deno run --allow-all tests/dev_integration_test.ts
```

---

### Supabase CLI Setup (Postgres & Edge Runtime)

```bash
# 1. Link the project and apply migrations (tables, RLS, lockout/rate-limit functions)
supabase link --project-ref <your-project-ref>
supabase db push

# 2. Generate a persistent ES256 signing key (required — every function instance must share it)
deno run scripts/generate-jwk.ts

# 3. Set Edge Function secrets
supabase secrets set JWT_PRIVATE_KEY_JWK='<output of step 2>'
supabase secrets set ADAPTIVE_AUTH_ADMIN_TOKEN='<random string, 32+ chars>'

# 4. Deploy (config.toml disables the gateway JWT check: these functions authenticate callers themselves;
#    import_map.json pins the npm packages so the cloud bundler can resolve them)
supabase functions deploy apps create-session verify-token jwks enroll-start enroll-complete verify-start verify-complete   --import-map supabase/functions/import_map.json --use-api
```

#### Provisioning an app (admin only)

```bash
curl -X POST https://<project>.supabase.co/functions/v1/apps   -H "Authorization: Bearer $ADAPTIVE_AUTH_ADMIN_TOKEN"   -H "Content-Type: application/json"   -d '{ "name": "My App", "allowed_origins": ["https://app.example.com"] }'
```

`allowed_origins` must list every browser origin that hosts the SDK (wildcards are rejected).
Native mobile apps send no `Origin` header and are unaffected. The secret key is returned once.

On the local dev server, the `/v1/*` console API is reachable from localhost (and the Android
emulator via `10.0.2.2`) only; remote callers must send the admin token.

---

## Developer Console (self-service signup)

Live at **https://adaptiveauth.pages.dev** (Cloudflare Pages, static files in `dashboard/`).

- Developers sign up with email + password (Supabase Auth, email confirmation required).
- Each developer can create up to 5 apps, see the secret key once, rotate it, edit allowed origins / radius, view activity and delete apps.
- **Quicklook** previews the real end-user widget (drawing and Face ID) locally.
- Each app page has an **AI integration prompt** to paste into an AI coding assistant (never includes the secret key).
- Backed by the `developer` edge function; apps are linked to their owner via `apps.owner_id`.
- The browser SDK is served from the console at `/sdk/adaptiveauth.js` (copied by `npm run build`).

Deployment is automatic: Cloudflare Pages is connected to this GitHub repo and rebuilds on every
push to `main` (build command `npm run build`, output directory `dashboard`). Other branches get
their own preview URLs.

---

## 4. API Reference & `curl` Examples

### Server-to-Server Endpoints (`Authorization: Bearer <secret_key>`)

#### 1. Create Session (`POST /create-session`)
Assesses location risk and creates a 2-minute authentication session.

```bash
curl -X POST http://localhost:3000/functions/v1/create-session \
  -H "Authorization: Bearer sk_live_adaptive_secret_key_998877" \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "alice",
    "location": { "lat": 51.5074, "lng": -0.1278 }
  }'
```

**Response (Same Location):**
```json
{
  "decision": "allow",
  "distanceKm": 0
}
```

**Response (Location Changed > 50km):**
```json
{
  "sessionId": "b421a23c-99c1-4bfe-a28a-77c8e9b01234",
  "decision": "step_up",
  "method": "drawing",
  "distanceKm": 343.74
}
```

---

#### 2. Verify Result Token (`POST /verify-token`)
Validates token signature, expiration, app ownership, and enforces single-use.

```bash
curl -X POST http://localhost:3000/functions/v1/verify-token \
  -H "Authorization: Bearer sk_live_adaptive_secret_key_998877" \
  -H "Content-Type: application/json" \
  -d '{
    "token": "eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9..."
  }'
```

**Response:**
```json
{
  "ok": true,
  "userId": "alice",
  "method": "drawing",
  "sessionId": "b421a23c-99c1-4bfe-a28a-77c8e9b01234"
}
```

---

#### 3. Public JWKS (`GET /jwks`)
Exposes the public key for local verification by developer servers.

```bash
curl http://localhost:3000/functions/v1/jwks
```

**Response:**
```json
{
  "keys": [
    {
      "kty": "EC",
      "crv": "P-256",
      "x": "...",
      "y": "...",
      "kid": "adaptive-auth-key-1",
      "use": "sig",
      "alg": "ES256"
    }
  ]
}
```

---

### Client-Facing Endpoints (`x-public-key: <public_key>`)

#### 4. Enroll Start (`POST /enroll-start`)
```bash
curl -X POST http://localhost:3000/functions/v1/enroll-start \
  -H "x-public-key: pk_live_adaptive_demo_2026" \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId": "<SESSION_ID>",
    "factor": "drawing"
  }'
```

#### 5. Enroll Complete (`POST /enroll-complete`)
Accepts 3 drawing samples, computes normalized stroke features and variance threshold:
```bash
curl -X POST http://localhost:3000/functions/v1/enroll-complete \
  -H "x-public-key: pk_live_adaptive_demo_2026" \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId": "<SESSION_ID>",
    "factor": "drawing",
    "samples": [
      [[{"x": 100, "y": 100}, {"x": 120, "y": 150}, ...]],
      [[{"x": 100, "y": 100}, {"x": 121, "y": 149}, ...]],
      [[{"x": 100, "y": 100}, {"x": 119, "y": 151}, ...]]
    ]
  }'
```

#### 6. Verify Complete (`POST /verify-complete`)
```bash
curl -X POST http://localhost:3000/functions/v1/verify-complete \
  -H "x-public-key: pk_live_adaptive_demo_2026" \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId": "<SESSION_ID>",
    "drawing": [[{"x": 100, "y": 100}, {"x": 120, "y": 150}, ...]],
    "location": { "lat": 48.8566, "lng": 2.3522 }
  }'
```

---

## 5. Drawing Verification Algorithm

1. **Complexity Validation**: Rejects single taps/dots (<15 points or <50px cumulative length) and flat straight lines (aspect ratio > 7.0).
2. **Centroid Translation**: Points are shifted such that $(\bar{x}, \bar{y}) = (0, 0)$.
3. **Unit-Box Scaling**: Normalized to $[-1, 1] \times [-1, 1]$.
4. **Arc-Length Resampling**: Resampled to exactly $N = 64$ equidistant points along cumulative path length.
5. **Dynamic Time Warping (DTW)**: Compares stroke vectors using windowed DTW to handle speed variation while preserving stroke sequence and geometry.
6. **Dynamic Variance Threshold**: Derived from the 3 enrollment samples: $T = \operatorname{clamp}(\mu_{\text{dist}} + 2\sigma_{\text{dist}}, 0.20, 0.40)$.
7. **Zero Coordinate Storage**: Raw coordinates are discarded immediately after normalization; only normalized feature vectors are stored.

---

## 6. Threat Model & Security Controls

| Threat | Impact | Mitigation Strategy |
| :--- | :--- | :--- |
| **Token Replay** | Attacker intercepts a signed JWT and replays it to authenticate. | Single-use session enforcement. When `/verify-token` succeeds, `sessions.used` is updated to `true`. Replay attempts return `409 Conflict`. |
| **Stolen Session ID** | Attacker guesses or steals another user's `sessionId`. | Sessions have a strict 2-minute TTL (`expires_at < now()`). Session creation requires a server-side secret key. Client endpoints reject (403) browser `Origin`s not explicitly listed in `apps.allowed_origins`. Enrollment is only possible on a fresh enrollment session for a user with no factor, so a step-up session cannot be used to replace a user's factor. |
| **Brute Force & Guessing** | Attacker attempts to guess passkeys or drawings. | Maximum 3 attempts per session. Failed attempts increment a Postgres-backed counter shared by all function instances; the 3rd failure locks the user out for 5 minutes (`429 Too Many Requests` / `403 Forbidden`). IP rate limiting (also in Postgres) enforces max 120 req/min. Passkey assertions are verified cryptographically (challenge, origin, RP ID, user verification, signature, counter). |
| **Shoulder-Surfed Drawing** | Observer watches the user draw on screen. | Bounded threshold requiring fine stroke dynamics and curvature matching. Strokes are cleared immediately upon submission. Complex drawing checks prevent weak patterns. |
| **Client-Side Bypass** | Client modifies JS code to claim verification succeeded. | Zero trust for client flags. The developer backend **only** accepts logins that present a cryptographically valid ES256 JWT signed with AdaptiveAuth's private key. |
| **VPN & Geolocation False Positives** | User connects to VPN, triggering false step-up. | AdaptiveAuth treats location shifts as an adaptive risk trigger, not an outright block. Legitimate users seamlessly pass step-up via their platform passkey or drawing in seconds. |

---

## 7. Assumptions

1. **Default Tolerance Radius**: Set to 50 km (`location_radius_km` default 50.0). Configurable per application in `apps`.
2. **Missing GPS Coordinates**: If location is denied by the user's browser, AdaptiveAuth treats the request conservatively by requesting step-up.
3. **WebAuthn Platform Support**: Platform authenticators (Face ID, Touch ID, Windows Hello) are prioritized for biometric passkeys.
4. **Token Life**: All verification result tokens are strictly short-lived (2 minutes / 120 seconds) and intended for immediate consumption by the host backend.
