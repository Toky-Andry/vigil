import type { NextConfig } from "next";

const production = process.env.NODE_ENV === "production";
const portfolio = process.env.VIGIL_PORTFOLIO === "true";

function apiOrigin(): string {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").origin;
  } catch {
    return "http://localhost:4000";
  }
}

const origin = apiOrigin();
const websocketOrigin = origin.replace(/^http/, "ws");
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self'",
  "worker-src 'self' blob:",
  portfolio ? "connect-src 'self'" : `connect-src 'self' ${origin} ${websocketOrigin}`,
  "manifest-src 'self'",
  ...(origin.startsWith("https://") ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  ...(production
    ? [
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        // La CSP est active en production seulement : le mode développement de
        // Next.js utilise eval pour le rechargement à chaud.
        { key: "Content-Security-Policy", value: contentSecurityPolicy },
      ]
    : []),
];

const nextConfig: NextConfig = {
  async redirects() {
    if (!portfolio) return [];
    return [
      "login", "register", "forgot-password", "reset-password", "verify-email", "invite",
      "dashboard", "servers", "alerts", "incidents", "methods", "settings",
    ].map(route => ({ source: `/${route}/:path*`, destination: "/demo", permanent: false }));
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
