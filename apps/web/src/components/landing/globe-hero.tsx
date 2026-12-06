"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import styles from "./landing.module.css";

const GlobeScene = dynamic(
  () => import("./globe-scene").then((module) => module.GlobeScene),
  { ssr: false },
);

export function GlobeHero({ label }: { label: string }) {
  const [mode, setMode] = useState<"pending" | "full" | "reduced">("pending");

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setMode(query.matches ? "reduced" : "full");
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return (
    <div className={styles.globe} aria-hidden="true">
      {mode === "full" ? (
        <GlobeScene />
      ) : (
        <div className={styles.globeFallback}>
          <span />
          <span />
          <span />
          <i />
          <i />
          <i />
        </div>
      )}
      <p className={styles.globeCaption}>
        <span />
        {label}
      </p>
    </div>
  );
}
