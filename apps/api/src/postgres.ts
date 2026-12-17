import { fileURLToPath } from "node:url";

// Supabase uses a private CA. Limit its trust to the shared pooler.
export function postgresUrl(value: string): string {
  const url = new URL(value);
  if (!url.hostname.endsWith(".pooler.supabase.com")) return value;
  url.searchParams.set("sslmode", "verify-full");
  if (!url.searchParams.get("sslrootcert")) {
    url.searchParams.set("sslrootcert", fileURLToPath(new URL("../supabase-ca.crt", import.meta.url)));
  }
  return url.href;
}
