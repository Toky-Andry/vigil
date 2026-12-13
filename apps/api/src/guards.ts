export function allowsOrigin(origin: string | undefined, trusted: string[], production: boolean): boolean {
  return origin === undefined ? !production : trusted.includes(origin);
}

export function validDatabaseUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname) return false;
    const params = url.searchParams;
    if (params.has("host") || params.has("hostaddr") || params.has("ssl")) return false;
    const modes = params.getAll("sslmode");
    if (modes.length > 1) return false;
    return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      || ["require", "verify-ca", "verify-full"].includes(modes[0]);
  } catch {
    return false;
  }
}
