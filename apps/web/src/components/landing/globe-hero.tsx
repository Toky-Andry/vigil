"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import styles from "./landing.module.css";

const GlobeScene = dynamic(
  () => import("./globe-scene").then((module) => module.GlobeScene),
  { ssr: false },
);

export function GlobeHero({ label }: { label: string }) {
  const [mode, setMode] = useState<"pending" | "full" | "reduced">("pending");
  const globeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setMode(query.matches ? "reduced" : "full");
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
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
  }, [mode]);

  return (
    <div ref={globeRef} className={styles.globe} aria-hidden="true">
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
