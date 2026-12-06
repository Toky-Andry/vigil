import type { Metadata } from "next";
import { AccountPage } from "@/components/auth/account-page";

export const metadata: Metadata = { title: "Inscription · Vigil" };

export default function RegisterPage() {
  return <AccountPage signup />;
}
