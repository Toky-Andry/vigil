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

function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color("#3f7fbe") },
      midColor: { value: new THREE.Color("#8fc4ea") },
      horizonColor: { value: new THREE.Color("#dbeaf3") },
      glowColor: { value: new THREE.Color("#ffe1b2") },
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
    const sun = new THREE.DirectionalLight("#ffdfb5", 2.45);
    const sky = new THREE.HemisphereLight("#e4f2ff", "#bcafac", 1.65);
    scene.background = new THREE.Color("#cfe2f0");
    const haze = new THREE.Fog("#cfe2f0", 480, 1540);
    scene.fog = haze;
    sun.position.set(-450, 620, 340);
    sun.castShadow = !compact;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {left:-760, right:760, top:760, bottom:-760, far:2200});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = .65;
    const skyDome = createSky();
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
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1 : 1.45));
      renderer.shadowMap.enabled = !compact;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      mesh = buildDistrict(data, city);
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
