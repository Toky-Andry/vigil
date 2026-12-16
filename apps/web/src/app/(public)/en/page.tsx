import { publicMetadata } from "@/lib/public-metadata";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata = publicMetadata("en", false,
  "Vigil — Spot the signs before an outage",
  "Server monitoring and anomaly detection with static thresholds, EWMA and Isolation Forest.",
);

export default function EnglishHome() {
  return <LandingPage locale="en" />;
}
