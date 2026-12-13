"use client";

import { useEffect, useState, type RefObject } from "react";

export function useSceneActive(target: RefObject<HTMLElement | null>) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const node = target.current;
    if (!node) return;
    let inView = false;
    const update = () => setActive(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    observer.observe(node);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [target]);

  return active;
}

export function needsLightRendering() {
  return navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4;
}
