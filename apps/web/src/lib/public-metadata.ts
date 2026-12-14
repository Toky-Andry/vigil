import type { Metadata } from "next";
import type { Locale } from "./landing-copy";

export function publicMetadata(locale: Locale, demo: boolean, title: string, description: string): Metadata {
  const paths = demo ? { fr: "/demo", en: "/en/demo" } : { fr: "/", en: "/en" };
  const url = process.env.VIGIL_SITE_URL || (process.env.NETLIFY && process.env.URL) ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL && "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL);
  const canonical = paths[locale];
  const images = url ? [{ url: new URL("/share", url), width: 1200, height: 630, alt: "Vigil · CPU 94% · RAM 54%" }] : undefined;
  return {
    title, description,
    ...(url && {
      metadataBase: new URL(url),
      alternates: { canonical, languages: { ...paths, "x-default": paths.fr } },
    }),
    openGraph: {
      type: "website", title, description, images, siteName: "Vigil",
      locale: locale === "en" ? "en_GB" : "fr_FR",
      ...(url && { url: canonical }),
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
