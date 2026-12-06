import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { loginCredentials } from "./auth.js";
import { config } from "./config.js";

export type GoogleIdentity = { subject: string; email: string; authoritative: boolean };
export type GoogleProvider = {
  authorize(options: { state: string; nonce: string; challenge: string }): string;
  exchange(code: string, verifier: string, nonce: string): Promise<GoogleIdentity>;
};

const claims = z.object({
  sub: z.string().min(1).max(255),
  email: loginCredentials.shape.email,
  email_verified: z.boolean(),
  hd: z.string().min(1).optional(),
  nonce: z.string(),
});

export function configuredGoogle(): GoogleProvider | undefined {
  const { VIGIL_GOOGLE_CLIENT_ID: clientId, VIGIL_GOOGLE_CLIENT_SECRET: clientSecret, VIGIL_GOOGLE_REDIRECT_URI: redirectUri } = config;
  if (!clientId || !clientSecret || !redirectUri) return;
  const client = new OAuth2Client({ clientId, clientSecret, redirectUri, transporterOptions: { timeout: 10_000 } });
  return {
    authorize({ state, nonce, challenge }) {
      const url = new URL(client.generateAuthUrl({
        scope: ["openid", "email"],
        state,
        prompt: "select_account",
        code_challenge: challenge,
        code_challenge_method: CodeChallengeMethod.S256,
      }));
      url.searchParams.set("nonce", nonce);
      return url.href;
    },
    async exchange(code, verifier, nonce) {
      const { tokens } = await client.getToken({ code, codeVerifier: verifier });
      if (!tokens.id_token) throw new Error("Google ID token missing");
      const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
      const identity = claims.parse(ticket.getPayload());
      if (identity.nonce !== nonce) throw new Error("Google nonce mismatch");
      return {
        subject: identity.sub,
        email: identity.email,
        authoritative: identity.email_verified && (identity.email.endsWith("@gmail.com") || Boolean(identity.hd)),
      };
    },
  };
}
