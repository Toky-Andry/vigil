import { DemoPage } from "@/components/demo-page";
import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata("en", true,
  "Interactive demo · Vigil",
  "Simulate CPU, memory and disk incidents on three servers and follow their recovery.",
);

export default function Demo() {
  return <DemoPage locale="en" />;
}
