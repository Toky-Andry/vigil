"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";

export function SceneClock() {
  const elapsed = useRef(0);
  useFrame(({ clock }, delta) => {
    elapsed.current += delta;
    clock.elapsedTime = elapsed.current;
  }, -1);
  return null;
}
