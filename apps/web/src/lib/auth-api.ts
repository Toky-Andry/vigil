import { API_URL } from "./api";

export type CurrentUser = { id: string; email: string };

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

export async function login(email: string, password: string): Promise<CurrentUser> {
  const response = await request("/api/v1/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (response.status === 401 || response.status === 400) throw new Error("E-mail ou mot de passe incorrect.");
  if (!response.ok) throw new Error(`API ${response.status}`);
  const body: { user: CurrentUser } = await response.json();
  return body.user;
}

export async function logout(): Promise<void> {
  const response = await request("/api/v1/auth/logout", { method: "POST" });
  if (!response.ok) throw new Error(`API ${response.status}`);
}
