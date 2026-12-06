import { z } from "zod";

function validOAuthConfig(id?: string, secret?: string, redirect?: string) {
  if (!id && !secret && !redirect) return true;
  return Boolean(id && secret && redirect && (process.env.NODE_ENV !== "production" || redirect.startsWith("https://")));
}

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().default(4000),
  HOST: z.string().default("0.0.0.0"),
  CORS_ORIGINS: z.string().default("http://localhost:3000,http://127.0.0.1:3000"),
  VIGIL_INTERNAL_TOKEN: z.string().min(32).optional(),
  VIGIL_VERIFICATION_TTL_S: z.coerce.number().int().positive().default(1800),
  VIGIL_METRICS_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
  VIGIL_WEB_ORIGIN: z.url({ protocol: /^https?$/ }).default("http://localhost:3000"),
  VIGIL_SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
  VIGIL_MAIL_FROM: z.string().optional(),
  VIGIL_GOOGLE_CLIENT_ID: z.string().trim().min(1).optional(),
  VIGIL_GOOGLE_CLIENT_SECRET: z.string().trim().min(1).optional(),
  VIGIL_GOOGLE_REDIRECT_URI: z.url({ protocol: /^https?$/ }).optional(),
  VIGIL_GITHUB_CLIENT_ID: z.string().trim().min(1).optional(),
  VIGIL_GITHUB_CLIENT_SECRET: z.string().trim().min(1).optional(),
  VIGIL_GITHUB_REDIRECT_URI: z.url({ protocol: /^https?$/ }).optional(),
})
  .refine(c => validOAuthConfig(c.VIGIL_GOOGLE_CLIENT_ID, c.VIGIL_GOOGLE_CLIENT_SECRET, c.VIGIL_GOOGLE_REDIRECT_URI),
    "Configurez les trois variables Google et une adresse de retour HTTPS en production")
  .refine(c => validOAuthConfig(c.VIGIL_GITHUB_CLIENT_ID, c.VIGIL_GITHUB_CLIENT_SECRET, c.VIGIL_GITHUB_REDIRECT_URI),
    "Configurez les trois variables GitHub et une adresse de retour HTTPS en production");

export const config = schema.parse(process.env);
export const corsOrigins = config.CORS_ORIGINS.split(",").map((o) => o.trim());
