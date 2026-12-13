"use client";

import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { SceneClock } from "../experience/scene-clock";
import { Line } from "@react-three/drei";
import * as THREE from "three";

type Tone = "cyan" | "amber";

type City = {
  name: string;
  lat: number;
  lon: number;
  tone: Tone;
};

// Quelques points de présence : la position est la seule donnée "géographique"
// de la scène, le reste (arcs, étoiles) est décoratif.
const CITIES: City[] = [
  { name: "Paris", lat: 48.86, lon: 2.35, tone: "cyan" },
  { name: "Francfort", lat: 50.11, lon: 8.68, tone: "cyan" },
  { name: "New York", lat: 40.71, lon: -74.0, tone: "cyan" },
  { name: "São Paulo", lat: -23.55, lon: -46.63, tone: "amber" },
  { name: "Tokyo", lat: 35.68, lon: 139.69, tone: "cyan" },
  { name: "Singapour", lat: 1.35, lon: 103.82, tone: "cyan" },
  { name: "Sydney", lat: -33.87, lon: 151.21, tone: "cyan" },
  { name: "Mumbai", lat: 19.08, lon: 72.88, tone: "cyan" },
];

const LINKS: [number, number][] = [
  [0, 2],
  [0, 1],
  [0, 3],
  [1, 4],
  [4, 5],
  [5, 6],
  [5, 7],
  [2, 3],
];

const CYAN = "#67e8f9";
const AMBER = "#fbbf24";
const ARC = "#7dd3fc";

const TEXTURES = [
  "/textures/earth_atmos_2048.jpg",
  "/textures/earth_normal_2048.jpg",
  "/textures/earth_specular_2048.jpg",
  "/textures/earth_clouds_1024.png",
  "/textures/earth_lights_2048.png",
];

function latLonToVector3(lat: number, lon: number, radius = 1) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

function useEarthTextures() {
  const loaded = useLoader(THREE.TextureLoader, TEXTURES) as THREE.Texture[];

  return useMemo(() => {
    const [day, normal, specular, clouds, lights] = loaded;

    // Les cartes de couleur doivent être décodées en sRGB ; les cartes de
    // relief et de spéculaire restent linéaires.
    day.colorSpace = THREE.SRGBColorSpace;
    clouds.colorSpace = THREE.SRGBColorSpace;
    lights.colorSpace = THREE.SRGBColorSpace;
    for (const texture of loaded) {
      texture.anisotropy = 8;
      texture.needsUpdate = true;
    }

    return { day, normal, specular, clouds, lights };
  }, [loaded]);
}

function useStarField(count = 900) {
  return useMemo(() => {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const radius = 2.6 + Math.random() * 4.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi);
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    return positions;
  }, [count]);
}

function useGlowTexture() {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext("2d");
    if (!context) return null;
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.22, "rgba(255,255,255,0.62)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
  }, []);
}

function Atmosphere() {
  return (
    <mesh scale={1.055}>
      <sphereGeometry args={[1, 64, 64]} />
      <shaderMaterial
        uniforms={{ glowColor: { value: new THREE.Color("#4aa8ff") } }}
        vertexShader={`
          varying vec3 vNormal;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          uniform vec3 glowColor;
          varying vec3 vNormal;
          void main() {
            float intensity = pow(0.7 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.8);
            gl_FragColor = vec4(glowColor, 1.0) * intensity;
          }
        `}
        transparent
        blending={THREE.AdditiveBlending}
        side={THREE.BackSide}
        depthWrite={false}
      />
    </mesh>
  );
}

function CityMarker({ city, glow }: { city: City; glow: THREE.Texture | null }) {
  const halo = useRef<THREE.Sprite>(null);
  const position = useMemo(
    () => latLonToVector3(city.lat, city.lon, 1.012),
    [city.lat, city.lon],
  );
  const color = city.tone === "amber" ? AMBER : CYAN;

  useFrame(({ clock }) => {
    if (!halo.current || city.tone !== "amber") return;
    const pulse = 1 + Math.sin(clock.elapsedTime * 2.6) * 0.35;
    halo.current.scale.setScalar(0.11 * pulse);
  });

  return (
    <group position={position}>
      <mesh>
        <sphereGeometry args={[0.013, 12, 12]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {glow && (
        <sprite ref={halo} scale={city.tone === "amber" ? 0.11 : 0.07}>
          <spriteMaterial
            map={glow}
            color={color}
            transparent
            opacity={city.tone === "amber" ? 0.75 : 0.42}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
      )}
    </group>
  );
}

function Arc({
  from,
  to,
  offset,
  glow,
}: {
  from: City;
  to: City;
  offset: number;
  glow: THREE.Texture | null;
}) {
  const curve = useMemo(() => {
    const start = latLonToVector3(from.lat, from.lon, 1.01);
    const end = latLonToVector3(to.lat, to.lon, 1.01);
    const middle = start
      .clone()
      .add(end)
      .multiplyScalar(0.5)
      .normalize()
      .multiplyScalar(1.24);
    return new THREE.QuadraticBezierCurve3(start, middle, end);
  }, [from, to]);

  const points = useMemo(() => curve.getPoints(48), [curve]);
  const dot = useRef<THREE.Sprite>(null);

  useFrame(({ clock }) => {
    if (!dot.current) return;
    const t = (clock.elapsedTime * 0.14 + offset) % 1;
    dot.current.position.copy(curve.getPoint(t));
  });

  return (
    <>
      <Line
        points={points}
        color={ARC}
        lineWidth={1}
        transparent
        opacity={0.22}
        depthWrite={false}
      />
      {glow && (
        <sprite ref={dot} scale={0.055}>
          <spriteMaterial
            map={glow}
            color="#bae6fd"
            transparent
            opacity={0.8}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
      )}
    </>
  );
}

function Earth() {
  const globe = useRef<THREE.Group>(null);
  const cloudLayer = useRef<THREE.Mesh>(null);
  const { day, normal, specular, clouds, lights } = useEarthTextures();
  const glow = useGlowTexture();

  useFrame((_, delta) => {
    if (globe.current) globe.current.rotation.y += delta * 0.03;
    if (cloudLayer.current) cloudLayer.current.rotation.y += delta * 0.006;
  });

  return (
    <group rotation={[0.14, 0, -0.18]}>
      {/* Départ centré sur l’Europe et l’Afrique, côté éclairé. */}
      <group ref={globe} rotation={[0, -1.9, 0]}>
        <mesh>
          <sphereGeometry args={[1, 96, 96]} />
          <meshPhongMaterial
            map={day}
            normalMap={normal}
            normalScale={[0.85, 0.85]}
            specularMap={specular}
            specular={new THREE.Color("#3b5670")}
            shininess={18}
            emissiveMap={lights}
            emissive={new THREE.Color("#ffb36b")}
            emissiveIntensity={0.9}
          />
        </mesh>

        <mesh ref={cloudLayer} scale={1.004}>
          <sphereGeometry args={[1, 96, 96]} />
          <meshPhongMaterial
            map={clouds}
            transparent
            opacity={0.38}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {CITIES.map((city) => (
          <CityMarker key={city.name} city={city} glow={glow} />
        ))}

        {LINKS.map(([from, to], index) => (
          <Arc
            key={`${from}-${to}`}
            from={CITIES[from]}
            to={CITIES[to]}
            offset={index * 0.12}
            glow={glow}
          />
        ))}
      </group>
    </group>
  );
}

function EarthPlaceholder() {
  return (
    <mesh>
      <sphereGeometry args={[1, 64, 64]} />
      <meshBasicMaterial color="#0a1c2e" />
    </mesh>
  );
}

function Stars() {
  const stars = useStarField();
  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[stars, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.013}
        color="#93c5fd"
        transparent
        opacity={0.38}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  );
}

export function GlobeScene({ active, light }: { active: boolean; light: boolean }) {
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={light ? 1 : [1, 1.3]}
      camera={{ position: [0, 0, 3.1], fov: 38 }}
      gl={{ antialias: !light, alpha: true, powerPreference: "default" }}
      style={{ pointerEvents: "none" }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
    >
      <SceneClock />
      <ambientLight intensity={0.95} />
      <directionalLight position={[4, 2.2, 2.8]} intensity={2} color="#fff4e6" />
      <directionalLight position={[-4, -1.5, -2]} intensity={0.4} color="#1e40af" />
      <Stars />
      <Suspense fallback={<EarthPlaceholder />}>
        <Earth />
      </Suspense>
      <Atmosphere />
    </Canvas>
  );
}
