import { API_URL } from "./api";

export type CurrentUser = {
  id: string;
  email: string;
  emailVerified: boolean;
  verification?: { expiresInSeconds: number; inboxUrl?: string };
};
type Registration = { user: CurrentUser; verificationDelivery: "sent" | "unavailable" | "rate_limited" };
export type OAuthProvider = "google" | "github";
export type OAuthStatus = { enabled: boolean; linked: boolean };
export type AccountDeletionPreview = {
  email: string;
  expiresInMinutes: number;
  inboxUrl?: string;
  impact: { servers: number; incidents: number; experiments: number; rules: number; members: number; sharedWorkspaces: number };
};

const deletionPath = "/api/v1/auth/account/deletion";

async function request(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${API_URL}${path}`, { credentials: "include", cache: "no-store", ...init });
}

export async function fetchCurrentUser(signal?: AbortSignal): Promise<CurrentUser | null> {
  const response = await request("/api/v1/auth/me", { signal });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`API ${response.status}`);
  const body: { user: CurrentUser } = await response.json();
  return body.user;
}

export class InvalidCredentialsError extends Error {}

export async function login(email: string, password: string): Promise<CurrentUser> {
  const response = await request("/api/v1/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (response.status === 401 || response.status === 400) throw new InvalidCredentialsError("Vérifiez votre adresse e-mail et votre mot de passe, puis réessayez.");
  if (!response.ok) throw new Error(`API ${response.status}`);
  const body: { user: CurrentUser } = await response.json();
  return body.user;
}

export async function register(email: string, password: string): Promise<Registration> {
  const response = await request("/api/v1/auth/register", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }),
  });
  if (response.status === 409) throw new InvalidCredentialsError("Cette adresse est déjà utilisée. Connectez-vous avec votre compte.");
  if (response.status === 400) throw new InvalidCredentialsError("Vérifiez l’adresse e-mail et choisissez un mot de passe de 12 à 256 caractères.");
  if (!response.ok) throw new Error(`API ${response.status}`);
  return response.json();
}

export function resendVerification() {
  return request("/api/v1/auth/verification/resend", { method: "POST" });
}

export function confirmEmail(token: string) {
  return request("/api/v1/auth/verification/confirm", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token }),
  });
}

function requestWithDeletionToken(action: "preview" | "confirm", token: string, signal?: AbortSignal) {
  return request(`${deletionPath}/${action}`, {
    method: "POST", signal,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token }),
  });
}

export function fetchAccountDeletionPreview(signal: AbortSignal, token?: string) {
  return token ? requestWithDeletionToken("preview", token, signal) : request(deletionPath, { signal });
}

export function sendAccountDeletionLink() {
  return request(deletionPath, { method: "POST" });
}

export function confirmAccountDeletion(token: string) {
  return requestWithDeletionToken("confirm", token);
}

export async function fetchOAuthStatus(provider: OAuthProvider, signal: AbortSignal): Promise<OAuthStatus> {
  const response = await request(`/api/v1/auth/${provider}/status`, { signal });
  if (!response.ok) throw new Error(`API ${response.status}`);
  return response.json();
}

export async function startOAuth(provider: OAuthProvider, mode: "signin" | "link", invitation?: string): Promise<string> {
  const response = await request(`/api/v1/auth/${provider}/start`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ mode, invitation }),
  });
  if (!response.ok) throw new Error(`API ${response.status}`);
  return (await response.json()).url;
}

export async function logout(): Promise<void> {
  const response = await request("/api/v1/auth/logout", { method: "POST" });
  if (!response.ok) throw new Error(`API ${response.status}`);
}
