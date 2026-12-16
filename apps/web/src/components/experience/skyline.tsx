"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import * as THREE from "three";
import { Minus, Plus, Scan } from "lucide-react";
import type views from "@/lib/views.json";
import styles from "./visit.module.css";

type Props = {
  photo: typeof views.room;
  level: number;
  en: boolean;
  reset: number;
  enter: () => void;
};

// Project the photo onto a distant facade and a ground plane that approaches
// the camera. Projective texture coordinates keep straight lines straight.
function projection(aspect: number, level: number) {
  const geometry = new THREE.PlaneGeometry(2 * aspect, 2, 1, 32);
  const vertices = geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const y = vertices.getY(i);
    const depth = 1 / (1 + Math.max(0, -y - (level === 1 ? .46 : .08)) * .8);
    vertices.setXYZ(i, vertices.getX(i) * depth, y * depth, -depth);
  }
  return geometry;
}

export default function Skyline({ photo, level, en, reset, enter }: Props) {
  const surface = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const zoom = useRef(1);
  const [failed, setFailed] = useState("");
  const advance = useEffectEvent(enter);
  const redraw = useRef<(() => void) | null>(null);

  useEffect(() => {
    const host = surface.current!;
    const element = canvas.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const aspect = photo.width / photo.height;
    const camera = new THREE.PerspectiveCamera(80, 1, .01, 5);
    const scene = new THREE.Scene();
    element.style.opacity = "0";
    const context = element.getContext("webgl2", { alpha: true, antialias: true });
    if (!context) return;

    const renderer = new THREE.WebGLRenderer({ canvas: element, context, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    const geometry = projection(aspect, level);
    let active = true;
    let ready = false;
    let frame = 0;
    const texture = new THREE.TextureLoader().load(photo.file, () => {
      if (!active) return;
      ready = true;
      element.style.opacity = "1";
      draw();
    }, undefined, () => { if (active) setFailed(photo.file); });
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const material = new THREE.ShaderMaterial({
      uniforms: { image: { value: texture }, ratio: { value: aspect } },
      vertexShader: `
        varying vec3 point;
        void main() {
          point = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec3 point;
        uniform sampler2D image;
        uniform float ratio;
        void main() {
          vec2 coords = .5 + .5 * point.xy / (-point.z * vec2(ratio,1.));
          gl_FragColor = texture2D(image,coords);
          #include <colorspace_fragment>
        }`,
    });
    scene.add(new THREE.Mesh(geometry, material));
    let x = 0, y = 0;
    let pointer: { x: number; y: number; horizontal: number; vertical: number } | null = null;
    let scale = reduced ? 1 : .92;
    zoom.current = 1;

    function draw() {
      cancelAnimationFrame(frame);
      if (!ready || !active || !host.clientHeight) return;
      scale = reduced ? zoom.current : THREE.MathUtils.lerp(scale, zoom.current, .12);
      const half = Math.min(1, aspect / camera.aspect) * .91 / scale;
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(half));
      // Limit travel to the photographed area, including the near edge of the ground.
      const dx = Math.max(0, aspect - half * camera.aspect);
      const dy = Math.max(0, 1 - half);
      camera.position.set(x * dx * .55, y * dy * .55, 0);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      if (Math.abs(scale - zoom.current) > .001) frame = requestAnimationFrame(draw);
    }
    const observer = new ResizeObserver(() => {
      if (!host.clientHeight) return;
      renderer.setSize(host.clientWidth, host.clientHeight, false);
      camera.aspect = host.clientWidth / host.clientHeight;
      draw();
    });
    observer.observe(host);
    element.onpointerdown = e => {
      element.setPointerCapture(e.pointerId);
      pointer = { x: e.clientX, y: e.clientY, horizontal: x, vertical: y };
    };
    element.onpointermove = e => {
      if (!pointer) return;
      x = THREE.MathUtils.clamp(pointer.horizontal - (e.clientX - pointer.x) * 2 / host.clientWidth, -1, 1);
      y = THREE.MathUtils.clamp(pointer.vertical + (e.clientY - pointer.y) * 2 / host.clientHeight, -1, 1);
      draw();
    };
    element.onpointercancel = () => { pointer = null; };
    element.onpointerup = e => {
      if (pointer && Math.hypot(pointer.x - e.clientX, pointer.y - e.clientY) < 5) advance();
      pointer = null;
    };
    element.onwheel = e => {
      e.preventDefault();
      zoom.current = THREE.MathUtils.clamp(zoom.current * Math.exp(-e.deltaY * .001), 1, 2.6);
      draw();
    };
    redraw.current = () => {
      if (zoom.current === 1) x = y = 0;
      draw();
    };
    return () => {
      active = false;
      observer.disconnect();
      cancelAnimationFrame(frame);
      element.onpointerdown = element.onpointermove = element.onpointerup = element.onpointercancel = null;
      element.onwheel = redraw.current = null;
      geometry.dispose();
      material.dispose();
      texture.dispose();
      renderer.dispose();
    };
  }, [photo, level, reset]);

  function magnify(factor: number) {
    zoom.current = factor ? THREE.MathUtils.clamp(zoom.current * factor, 1, 2.6) : 1;
    redraw.current?.();
  }

  return <>
    <div className={styles.photo} style={{backgroundImage: `url("${photo.file}")`}}
      ref={surface}>
      <canvas ref={canvas} aria-hidden="true" />
      {failed === photo.file && <span role="status">{en ? "Image unavailable" : "Image indisponible"}</span>}
    </div>
    <div className={styles.zoom}>
      <button onClick={() => magnify(1.25)} aria-label="Zoom +"><Plus size={17} /></button>
      <button onClick={() => magnify(0)} aria-label={en ? "Reset view" : "Recentrer"}><Scan size={17} /></button>
      <button onClick={() => magnify(.8)} aria-label="Zoom −"><Minus size={17} /></button>
    </div>
  </>;
}
