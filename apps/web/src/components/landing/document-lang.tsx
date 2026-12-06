"use client";

import { useEffect } from "react";

// Le layout racine est partagé par les deux langues : on ajuste la langue du
// document quand la page anglaise est montée, puis on restaure au démontage.
export function DocumentLang({ lang }: { lang: string }) {
  useEffect(() => {
    const previous = document.documentElement.lang;
    document.documentElement.lang = lang;
    return () => {
      document.documentElement.lang = previous;
    };
  }, [lang]);

  return null;
}
