import { DemoPage } from "@/components/demo-page";
import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata("fr", true,
  "Démo interactive · Vigil",
  "Simulez des incidents CPU, mémoire et disque sur trois serveurs et suivez leur résolution.",
);

export default function Demo() {
  return <DemoPage locale="fr" />;
}
