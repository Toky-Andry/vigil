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

  // Le globe accompagne la sortie du hero : il grandit et s'efface doucement
  // pendant que la ville arrive dans le scroll, sans changer de page.
  useEffect(() => {
    const node = globeRef.current;
    if (!node) return;
    if (mode === "reduced") {
      node.style.setProperty("--globe-progress", "0");
      return;
    }

    if (!active || mode === "pending") return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const progress = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * 0.8)));
      node.style.setProperty("--globe-progress", progress.toFixed(3));
    };
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [active, mode]);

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
