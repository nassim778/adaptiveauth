// WebAuthn (passkey / Face ID / fingerprint) registration and assertion verification.
// Uses @simplewebauthn/server to validate attestation and signatures cryptographically:
// challenge, origin, RP ID hash, user-verification flag, signature and sign counter.

import {
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import type {
  AuthenticationResponseJSON,
  AuthenticatorTransportFuture,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { base64UrlDecode, base64UrlEncode } from "./crypto.ts";
import type { WebAuthnCredentialRecord } from "./db.ts";

// Derives the Relying Party ID from the browser Origin (e.g. https://app.example.com -> app.example.com).
export function rpIdFromOrigin(origin: string | null): string | null {
  if (!origin) return null;
  try {
    return new URL(origin).hostname || null;
  } catch {
    return null;
  }
}

export interface VerifiedRegistration {
  credentialId: string;
  publicKey: string; // base64url-encoded COSE public key
  counter: number;
  transports: string[];
}

export async function verifyPasskeyRegistration(
  credential: unknown,
  expectedChallenge: string,
  origin: string,
  rpId: string
): Promise<{ ok: true; value: VerifiedRegistration } | { ok: false; error: string }> {
  try {
    const result = await verifyRegistrationResponse({
      response: credential as RegistrationResponseJSON,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpId,
      requireUserVerification: true,
    });
    if (!result.verified || !result.registrationInfo) {
      return { ok: false, error: "Passkey registration could not be verified" };
    }
    const cred = result.registrationInfo.credential;
    return {
      ok: true,
      value: {
        credentialId: cred.id,
        publicKey: base64UrlEncode(cred.publicKey),
        counter: cred.counter,
        transports: (cred.transports as string[] | undefined) ??
          ((credential as RegistrationResponseJSON)?.response?.transports as string[] | undefined) ??
          [],
      },
    };
  } catch (e) {
    return { ok: false, error: `Passkey registration rejected: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export async function verifyPasskeyAssertion(
  credential: unknown,
  stored: WebAuthnCredentialRecord,
  expectedChallenge: string,
  origin: string,
  rpId: string
): Promise<{ ok: true; newCounter: number } | { ok: false; error: string }> {
  let publicKey: Uint8Array;
  try {
    publicKey = base64UrlDecode(stored.public_key);
  } catch {
    return { ok: false, error: "Stored passkey is invalid; the user must re-enroll" };
  }

  try {
    const result = await verifyAuthenticationResponse({
      response: credential as AuthenticationResponseJSON,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpId,
      requireUserVerification: true,
      credential: {
        id: stored.credential_id,
        publicKey: publicKey as Uint8Array<ArrayBuffer>,
        counter: Number(stored.counter) || 0,
        transports: stored.transports as AuthenticatorTransportFuture[],
      },
    });
    if (!result.verified) {
      return { ok: false, error: "Passkey signature verification failed" };
    }
    return { ok: true, newCounter: result.authenticationInfo.newCounter };
  } catch (e) {
    return { ok: false, error: `Passkey assertion rejected: ${e instanceof Error ? e.message : String(e)}` };
  }
}
