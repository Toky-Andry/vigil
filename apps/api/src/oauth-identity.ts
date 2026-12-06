export type OAuthProviderName = "google" | "github";

export type OAuthIdentity = { subject: string; email: string | null; authoritative: boolean };

export type OAuthProvider = {
  authorize(options: { state: string; nonce: string; challenge: string }): string;
  exchange(code: string, verifier: string, nonce: string, preferredEmail?: string): Promise<OAuthIdentity>;
};
