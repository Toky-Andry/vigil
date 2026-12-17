"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { ArrowUp, ArrowDown, Minus, Plus, Scan } from "lucide-react";
import { buildDistrict, streetTrees, type District } from "./district";
import { needsLightRendering } from "../landing/use-scene-active";
import styles from "./visit.module.css";

type Props = {
  city: string;
  level: number;
  reset: number;
  en: boolean;
  enter: () => void;
  fallback: () => void;
};

type Mood = {
  top: string; mid: string; horizon: string; glow: string;
  fog: string; sun: string; sunIntensity: number;
  skyLight: string; groundLight: string; hemi: number;
  night: number; exposure: number;
};

// Ambiance propre à chaque ville : heure dorée, crépuscule ou plein jour.
const MOODS: Record<string, Mood> = {
  par: { top: "#16304f", mid: "#4d6f99", horizon: "#e8a97e", glow: "#ffd9a6", fog: "#e2b08e", sun: "#ffc98f", sunIntensity: 2.1, skyLight: "#dce9f7", groundLight: "#9b8a7e", hemi: 1.15, night: 0.8, exposure: 1.05 },
  lon: { top: "#2a3f57", mid: "#60788f", horizon: "#b6c4ce", glow: "#f1dfc4", fog: "#aebcc7", sun: "#e8eef5", sunIntensity: 1.7, skyLight: "#dfe9f2", groundLight: "#8b8f93", hemi: 1.3, night: 0.6, exposure: 1.0 },
  nyc: { top: "#1e4f86", mid: "#6ea3d4", horizon: "#f5d8b8", glow: "#fff1d6", fog: "#ecd9c2", sun: "#ffe3bd", sunIntensity: 2.6, skyLight: "#e8f2ff", groundLight: "#a59a8f", hemi: 1.5, night: 0.35, exposure: 1.08 },
  ber: { top: "#1f3d63", mid: "#5d82ad", horizon: "#dcb596", glow: "#ffe2b8", fog: "#d3b09a", sun: "#ffd4a4", sunIntensity: 2.2, skyLight: "#e2edf9", groundLight: "#8d8a85", hemi: 1.25, night: 0.55, exposure: 1.04 },
  tyo: { top: "#2a2a55", mid: "#8a5f8f", horizon: "#f09c8c", glow: "#ffd2be", fog: "#e39d95", sun: "#ffc2a2", sunIntensity: 2.1, skyLight: "#f0e4f4", groundLight: "#8d7f86", hemi: 1.2, night: 0.85, exposure: 1.02 },
  sin: { top: "#243b63", mid: "#6a7fa6", horizon: "#f2a878", glow: "#ffe1b0", fog: "#e6ad8b", sun: "#ffcf9c", sunIntensity: 2.2, skyLight: "#e6eef6", groundLight: "#8f8a7c", hemi: 1.25, night: 0.7, exposure: 1.03 },
  syd: { top: "#1c5b9e", mid: "#62a6dc", horizon: "#cfe7f5", glow: "#fff3d4", fog: "#cfe2ee", sun: "#fff0cf", sunIntensity: 2.7, skyLight: "#eaf4ff", groundLight: "#a89e8d", hemi: 1.6, night: 0.15, exposure: 1.08 },
  sao: { top: "#2b4e7d", mid: "#7796bb", horizon: "#edbf9e", glow: "#ffe3c2", fog: "#e2bfa6", sun: "#ffd8ad", sunIntensity: 2.4, skyLight: "#e9f0f8", groundLight: "#9a9082", hemi: 1.4, night: 0.4, exposure: 1.06 },
  fra: { top: "#1c457a", mid: "#6b98ca", horizon: "#e4cfbc", glow: "#fff0d8", fog: "#dcc9b9", sun: "#ffe6c6", sunIntensity: 2.5, skyLight: "#e6f1ff", groundLight: "#979189", hemi: 1.45, night: 0.45, exposure: 1.06 },
  bom: { top: "#2c4468", mid: "#7a8fa8", horizon: "#efbd92", glow: "#ffe0b6", fog: "#e3b99c", sun: "#ffd1a0", sunIntensity: 2.3, skyLight: "#edf0f4", groundLight: "#9c8f7e", hemi: 1.35, night: 0.5, exposure: 1.05 },
};
const DEFAULT_MOOD = MOODS.fra;

function createSky(mood: Mood) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(mood.top) },
      midColor: { value: new THREE.Color(mood.mid) },
      horizonColor: { value: new THREE.Color(mood.horizon) },
      glowColor: { value: new THREE.Color(mood.glow) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 glowColor;
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        float height = clamp(dir.y, -0.15, 1.0);
        vec3 color = mix(horizonColor, midColor, smoothstep(0.0, 0.34, height));
        color = mix(color, topColor, smoothstep(0.24, 0.9, height));
        vec3 sunDir = normalize(vec3(-0.55, 0.62, 0.42));
        float halo = pow(max(dot(dir, sunDir), 0.0), 8.0);
        float core = pow(max(dot(dir, sunDir), 0.0), 120.0);
        color += glowColor * (halo * 0.24 + core * 0.85);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(3200, 32, 20), material);
  mesh.frustumCulled = false;
  return mesh;
}

export default function CityModel({city, level, reset, en, enter, fallback}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [loadedCity, setLoadedCity] = useState("");
  const walk = useRef<((step: number) => void) | null>(null);
  const showFallback = useEffectEvent(fallback);
  const view = useRef<{ focus: (street: boolean) => void; zoom: (factor: number) => void } | null>(null);
  const initialView = useEffectEvent(() => view.current?.focus(level === 1));
  const start = useRef<THREE.Vector2 | null>(null);

  useEffect(() => {
    const element = canvas.current!;
    const request = new AbortController();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, 1, .5, 4000);
    const compact = matchMedia("(pointer: coarse)").matches || needsLightRendering();
    const mood = MOODS[city] ?? DEFAULT_MOOD;
    const sun = new THREE.DirectionalLight(mood.sun, mood.sunIntensity);
    const sky = new THREE.HemisphereLight(mood.skyLight, mood.groundLight, mood.hemi);
    scene.background = new THREE.Color(mood.fog);
    const haze = new THREE.Fog(mood.fog, 480, 1540);
    scene.fog = haze;
    sun.position.set(-450, 620, 340);
    sun.castShadow = !compact;
    sun.shadow.mapSize.set(1536, 1536);
    Object.assign(sun.shadow.camera, {left:-760, right:760, top:760, bottom:-760, far:2200});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = .65;
    const skyDome = createSky(mood);
    scene.add(sun, sky, skyDome);
    let renderer: THREE.WebGLRenderer | undefined;
    let mesh: ReturnType<typeof buildDistrict> | undefined;
    let trees: ReturnType<typeof streetTrees> | undefined;
    let controls: OrbitControls | undefined;
    let frame = 0;
    const render = () => {
      if (frame || !mesh || !renderer) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        renderer?.render(scene, camera);
      });
    };
    const observer = new ResizeObserver(() => {
      if (!renderer || !element.clientHeight) return;
      camera.aspect = element.clientWidth / element.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(element.clientWidth, element.clientHeight, false);
      render();
    });

    async function load() {
      const response = await fetch(`/districts/${city}.json`, {signal: request.signal});
      if (!response.ok) throw new Error("District unavailable");
      const data: District = await response.json();
      if (request.signal.aborted) return;
      renderer = new THREE.WebGLRenderer({canvas: element, antialias: !compact});
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = mood.exposure;
      renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1 : 1.35));
      renderer.shadowMap.enabled = !compact;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      mesh = buildDistrict(data, city, mood.night);
      scene.add(mesh);
      trees = streetTrees(data);
      scene.add(trees);
      const orbit = new OrbitControls(camera, element);
      controls = orbit;
      orbit.enablePan = false;
      orbit.addEventListener("change", render);
      let atStreet = false;
      function zoom(factor: number) {
        if (atStreet) {
          camera.fov = THREE.MathUtils.clamp(camera.fov / factor, 32, 85);
          camera.updateProjectionMatrix();
        } else {
          camera.position.sub(orbit.target).divideScalar(factor).add(orbit.target);
          orbit.update();
        }
        render();
      }
      const [x,z,u,v] = data.street;
      const direction = new THREE.Vector3(u-x, 0, v-z).normalize();
      let distance = 0;
      const length = Math.hypot(u-x, v-z);
      walk.current = step => {
        const next = THREE.MathUtils.clamp(distance + step, 0, length);
        orbit.target.addScaledVector(direction, next - distance);
        camera.position.addScaledVector(direction, next - distance);
        distance = next;
        render();
      };
      function focus(street: boolean) {
        atStreet = street;
        distance = 0;
        haze.near = street ? 45 : 480;
        haze.far = street ? 760 : 1540;
        orbit.enableZoom = !street;
        orbit.rotateSpeed = street ? -.48 : .58;
        orbit.minDistance = street ? .01 : 95;
        orbit.maxDistance = street ? .1 : 980;
        orbit.minPolarAngle = .12;
        orbit.maxPolarAngle = street ? 2.2 : 1.29;
        camera.fov = street ? 74 : 48;
        camera.updateProjectionMatrix();
        if (street) {
          orbit.target.set(x, 2.1, z);
          camera.position.copy(orbit.target).addScaledVector(direction, -.05);
          camera.position.y -= .009;
        } else {
          const height = city === "nyc" ? 175 : city === "par" ? 18 : 65;
          orbit.target.set(0, height, 0);
          const scale = city === "par" || city === "ber" ? .65 : 1;
          camera.position.set(290 * scale, height + 350 * scale, 446 * scale);
        }
        orbit.update();
        render();
      }
      element.onwheel = event => {
        if (atStreet) {
          event.preventDefault();
          zoom(Math.exp(-event.deltaY * .001));
        }
      };
      view.current = {focus, zoom};
      initialView();
      observer.observe(element);
      setLoadedCity(city);
    }
    load().catch(() => { if (!request.signal.aborted) showFallback(); });
    return () => {
      request.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
      element.onwheel = null;
      view.current = null;
      walk.current = null;
      trees?.geometry.dispose();
      trees?.material.dispose();
      trees?.dispose();
      controls?.dispose();
      mesh?.geometry.dispose();
      mesh?.material.dispose();
      sun.shadow.dispose();
      skyDome.geometry.dispose();
      (skyDome.material as THREE.Material).dispose();
      renderer?.resetState();
      renderer?.dispose();
    };
  }, [city]);

  useEffect(() => { view.current?.focus(level === 1); }, [level, reset]);

  return <>
    <div className={styles.photo}>
      <canvas ref={canvas} style={{ visibility: loadedCity === city ? "visible" : "hidden" }}
        aria-label={en ? "3D district" : "Quartier en 3D"}
        onPointerDown={e => { start.current = e.isPrimary ? new THREE.Vector2(e.clientX, e.clientY) : null; }}
        onPointerCancel={() => { start.current = null; }}
        onPointerUp={e => {
          if (start.current && start.current.distanceTo(new THREE.Vector2(e.clientX, e.clientY)) < 4) enter();
          start.current = null;
        }} />
      {loadedCity !== city && <span role="status">{en ? "Loading district…" : "Chargement du quartier…"}</span>}
    </div>
    {level === 1 && <div className={styles.walk}>
      <button onClick={() => walk.current?.(10)} aria-label={en ? "Walk forward" : "Avancer"}><ArrowUp size={18} /></button>
      <button onClick={() => walk.current?.(-10)} aria-label={en ? "Walk back" : "Reculer"}><ArrowDown size={18} /></button>
    </div>}
    <div className={styles.zoom}>
      <button onClick={() => view.current?.zoom(1.25)} aria-label="Zoom +"><Plus size={17} /></button>
      <button onClick={() => view.current?.focus(level === 1)} aria-label={en ? "Reset view" : "Recentrer"}><Scan size={17} /></button>
      <button onClick={() => view.current?.zoom(.8)} aria-label="Zoom −"><Minus size={17} /></button>
    </div>
  </>;
}
