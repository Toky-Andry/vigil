import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = {
  title: "Vigil — Voyez la panne avant qu’elle n’arrive",
  description:
    "Supervision de serveurs et détection d’anomalies avec seuils fixes, EWMA et Isolation Forest.",
};

export default function Home() {
  return <LandingPage locale="fr" />;
}
