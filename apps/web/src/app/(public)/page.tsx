import { publicMetadata } from "@/lib/public-metadata";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata = publicMetadata("fr", false,
  "Vigil — Repérez les signes avant la panne",
  "Supervision de serveurs et détection d’anomalies avec seuils fixes, EWMA et Isolation Forest.",
);

export default function Home() {
  return <LandingPage locale="fr" />;
}
