import type { Metadata } from "next";
import { AccountPage } from "@/components/auth/account-page";

export const metadata: Metadata = { title: "Connexion · Vigil" };

export default function LoginPage() {
  return <AccountPage />;
}
