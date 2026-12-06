import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = {
  title: "Vigil — See the failure before it lands",
  description:
    "Server monitoring and anomaly detection with static thresholds, EWMA and Isolation Forest.",
};

export default function EnglishHome() {
  return <LandingPage locale="en" />;
}
