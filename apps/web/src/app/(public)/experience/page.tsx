import type { Metadata } from "next";
import { ExperiencePage } from "@/components/experience/experience-page";

export const metadata: Metadata = {
  title: "Vigil — La ville des serveurs",
  description:
    "Explorez une ville 3D de serveurs : dérive CPU, détection EWMA, incident et triage, en direct.",
};

export default function Experience() {
  return <ExperiencePage locale="fr" />;
}
