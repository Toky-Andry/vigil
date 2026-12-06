import type { Metadata } from "next";
import { ExperiencePage } from "@/components/experience/experience-page";

export const metadata: Metadata = {
  title: "Vigil — The server city",
  description:
    "Explore a 3D city of servers: CPU drift, EWMA detection, incident and triage, live.",
};

export default function EnglishExperience() {
  return <ExperiencePage locale="en" />;
}
