"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import styles from "./landing.module.css";
import { needsLightRendering, useSceneActive } from "./use-scene-active";

const GlobeScene = dynamic(
  () => import("./globe-scene").then((module) => module.GlobeScene),
  { ssr: false },
);

export function GlobeHero({ label }: { label: string }) {
  const [mode, setMode] = useState<"pending" | "full" | "light" | "reduced">("pending");
  const globeRef = useRef<HTMLDivElement>(null);
  const active = useSceneActive(globeRef);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compact = window.matchMedia("(max-width: 820px), (pointer: coarse)");
    const update = () => setMode(motion.matches || compact.matches ? "reduced" : needsLightRendering() ? "light" : "full");
    update();
    motion.addEventListener("change", update);
    compact.addEventListener("change", update);
    return () => {
      motion.removeEventListener("change", update);
      compact.removeEventListener("change", update);
    };
  }, []);

  return (
    <div ref={globeRef} className={styles.globe} aria-hidden="true">
      {mode === "full" || mode === "light" ? (
        <GlobeScene active={active} light={mode === "light"} />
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
