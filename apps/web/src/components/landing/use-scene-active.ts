"use client";

import { useEffect, useState, type RefObject } from "react";

export function useSceneActive(target: RefObject<HTMLElement | null>) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const node = target.current;
    if (!node) return;
    let inView = false;
    const update = () => setActive(inView && !document.hidden && !document.querySelector("dialog[data-visit][open]"));
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    }, { threshold: 0.02 });
    observer.observe(node);
    document.addEventListener("visibilitychange", update);
    document.addEventListener("vigil-visit", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      document.removeEventListener("vigil-visit", update);
    };
  }, [target]);

  return active;
}

export function needsLightRendering() {
  const { deviceMemory } = navigator as Navigator & { deviceMemory?: number };
  return (deviceMemory !== undefined && deviceMemory <= 4) ||
    (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4);
}
