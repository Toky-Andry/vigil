import { z } from "zod";
import { loginCredentials } from "./auth.js";
import { config } from "./config.js";
import type { OAuthProvider } from "./oauth-identity.js";

const accessToken = z.object({ access_token: z.string().min(1) });
const profile = z.object({ id: z.number().int().positive() });
const emailAddresses = z.array(z.object({
  email: z.string(),
  verified: z.boolean(),
  primary: z.boolean(),
}));

export function configuredGithub(request: typeof fetch = fetch): OAuthProvider | undefined {
  const { VIGIL_GITHUB_CLIENT_ID: clientId, VIGIL_GITHUB_CLIENT_SECRET: clientSecret, VIGIL_GITHUB_REDIRECT_URI: redirectUri } = config;
  if (!clientId || !clientSecret || !redirectUri) return;

  async function requestJson(url: string, init: RequestInit): Promise<unknown> {
    const response = await request(url, { ...init, redirect: "error", signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error("GitHub OAuth request failed");
    return response.json();
  }

  return {
    authorize({ state, challenge }) {
      const url = new URL("https://github.com/login/oauth/authorize");
      url.search = new URLSearchParams({
        client_id: clientId, redirect_uri: redirectUri, scope: "user:email",
        state, code_challenge: challenge, code_challenge_method: "S256",
      }).toString();
      return url.href;
    },
    async exchange(code, verifier, _nonce, preferredEmail) {
      const token = accessToken.parse(await requestJson("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { accept: "application/json", "user-agent": "Vigil" },
        body: new URLSearchParams({
          client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri,
          code, code_verifier: verifier,
        }),
      }));
      const headers = {
        accept: "application/vnd.github+json",
        authorization: "Bearer " + token.access_token,
        "user-agent": "Vigil",
      };
      const [rawUser, rawEmails] = await Promise.all([
        requestJson("https://api.github.com/user", { headers }),
        requestJson("https://api.github.com/user/emails?per_page=100", { headers }),
      ]);
      const user = profile.parse(rawUser);
      const emails = emailAddresses.parse(rawEmails).flatMap(entry => {
        const email = loginCredentials.shape.email.safeParse(entry.email);
        if (!email.success || email.data.endsWith("@users.noreply.github.com")) return [];
        return [{ ...entry, email: email.data }];
      });
      const verified = emails.filter(entry => entry.verified);
      const chosen = verified.find(entry => entry.email === preferredEmail?.toLowerCase())
        ?? verified.find(entry => entry.primary) ?? verified[0]
        ?? emails.find(entry => entry.primary) ?? emails[0];
      return { subject: String(user.id), email: chosen?.email ?? null, authoritative: chosen?.verified ?? false };
    },
  };
}
