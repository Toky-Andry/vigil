import type { ReactNode } from "react";

// Les pages publiques (landing, connexion, invitation) n'utilisent pas la
// coque authentifiée : elles n'ont donc aucune frontière Suspense à révéler.
export default function PublicLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
