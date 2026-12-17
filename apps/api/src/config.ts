import { z } from "zod";
import { allowsOrigin, validDatabaseUrl } from "./guards.js";

const production = process.env.NODE_ENV === "production";

function parseOrigin(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (!["http:", "https:"].includes(url.protocol)) return null;
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function parseOrigins(value: string): string[] {
  const parts = value.split(",").map((part) => part.trim());
  const origins = parts.map(parseOrigin);
  if (origins.some((origin) => origin === null)) return [];
  return origins as string[];
}

function validOAuthConfig(id?: string, secret?: string, redirect?: string) {
  if (!id && !secret && !redirect) return true;
  return Boolean(id && secret && redirect && (!production || redirect.startsWith("https://")));
}

const schema = z.object({
  DATABASE_URL: z.string().min(1).refine(
    (value) => !production || validDatabaseUrl(value),
    "DATABASE_URL doit utiliser sslmode=require, verify-ca ou verify-full en production",
  ),
  PORT: z.coerce.number().int().default(4000),
  HOST: z.string().default("0.0.0.0"),
  CORS_ORIGINS: z.string().default("http://localhost:3000,http://127.0.0.1:3000").refine(
    (value) => {
      const origins = parseOrigins(value);
      return origins.length > 0 && origins.length === value.split(",").length
        && origins.every((origin) => !production || origin.startsWith("https://"));
    },
    "CORS_ORIGINS doit contenir une liste d'origines HTTP(S), sans chemin, et uniquement HTTPS en production",
  ),
  VIGIL_INTERNAL_TOKEN: z.string().min(32).optional(),
  VIGIL_VERIFICATION_TTL_S: z.coerce.number().int().positive().default(1800),
  VIGIL_METRICS_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
  VIGIL_WEB_ORIGIN: z.url({ protocol: /^https?$/ }).default("http://localhost:3000").refine(
    (value) => parseOrigin(value) !== null && (!production || value.startsWith("https://")),
    "VIGIL_WEB_ORIGIN doit être une origine HTTPS simple en production",
  ),
  VIGIL_SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
  VIGIL_BREVO_API_KEY: z.string().trim().min(1).optional(),
  VIGIL_MAIL_FROM: z.string().optional(),
  VIGIL_GOOGLE_CLIENT_ID: z.string().trim().min(1).optional(),
  VIGIL_GOOGLE_CLIENT_SECRET: z.string().trim().min(1).optional(),
  VIGIL_GOOGLE_REDIRECT_URI: z.url({ protocol: /^https?$/ }).optional(),
  VIGIL_GITHUB_CLIENT_ID: z.string().trim().min(1).optional(),
  VIGIL_GITHUB_CLIENT_SECRET: z.string().trim().min(1).optional(),
  VIGIL_GITHUB_REDIRECT_URI: z.url({ protocol: /^https?$/ }).optional(),
})
  .refine(c => !c.VIGIL_BREVO_API_KEY || (!c.VIGIL_SMTP_URL && z.email().safeParse(c.VIGIL_MAIL_FROM).success),
    "Pour Brevo, indiquez une adresse vérifiée seule dans VIGIL_MAIL_FROM et retirez VIGIL_SMTP_URL")
  .refine(c => validOAuthConfig(c.VIGIL_GOOGLE_CLIENT_ID, c.VIGIL_GOOGLE_CLIENT_SECRET, c.VIGIL_GOOGLE_REDIRECT_URI),
    "Configurez les trois variables Google et une adresse de retour HTTPS en production")
  .refine(c => validOAuthConfig(c.VIGIL_GITHUB_CLIENT_ID, c.VIGIL_GITHUB_CLIENT_SECRET, c.VIGIL_GITHUB_REDIRECT_URI),
    "Configurez les trois variables GitHub et une adresse de retour HTTPS en production");

export const config = schema.parse(process.env);
export const corsOrigins = parseOrigins(config.CORS_ORIGINS);
export const trustedOrigin = (origin: string | undefined) => allowsOrigin(origin, corsOrigins, production);
