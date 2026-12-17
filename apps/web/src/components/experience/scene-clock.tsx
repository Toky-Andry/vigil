"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";

export function SceneClock() {
  const elapsed = useRef(0);
  useFrame(({ clock }, delta) => {
    elapsed.current += delta;
    clock.elapsedTime = elapsed.current;
  }, -1);
  return null;
}

// Avec frameloop="demand", la scène ne se dessine que sur demande. Ce portail
// limite les scènes décoratives à `fps` images par seconde et les arrête
// complètement quand elles quittent l'écran.
export function FrameGate({ active, fps = 30 }: { active: boolean; fps?: number }) {
  const invalidate = useThree(state => state.invalidate);

  useEffect(() => {
    if (!active) return;
    const interval = 1000 / fps;
    let frame = 0;
    let last = 0;
    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      if (time - last >= interval - 1) {
        last = time;
        invalidate();
      }
    };
    frame = requestAnimationFrame(tick);
    invalidate();
    return () => cancelAnimationFrame(frame);
  }, [active, fps, invalidate]);

  return null;
}
