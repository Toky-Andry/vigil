"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { FrameGate, SceneClock } from "../experience/scene-clock";
import { Line } from "@react-three/drei";
import * as THREE from "three";
import { regions, type Region } from "@/lib/regions";
import type { Locale } from "@/lib/landing-copy";

type Tone = "cyan" | "amber";

type City = {
  name: string;
  city: Record<Locale, string>;
  lat: number;
  lon: number;
  tone: Tone;
};

const CITIES: City[] = regions.map(region => ({
  ...region, tone: region.name === "Francfort" ? "amber" : "cyan",
}));

type Navigation = {
  target: Region;
  diving: boolean;
  reduced: boolean;
  locale: Locale;
  onEnter: (region: Region) => void;
};

const LINKS: [number, number][] = [
  [0, 2],
  [0, 1],
  [0, 3],
  [1, 4],
  [4, 5],
  [5, 6],
  [5, 7], [8, 1], [9, 4],
  [2, 3],
];

const CYAN = "#67e8f9";
const AMBER = "#fbbf24";
const ARC = "#7dd3fc";

// Reduced 1024 px maps : the globe is shown at about 600 px, so the 2048 px
// sources added 1.5 MB and extra GPU memory without a visible gain.
const LIGHT_TEXTURES = [
  "/textures/earth_atmos_1024.webp",
  "/textures/earth_lights_1024.webp",
];

const TEXTURES = [
  "/textures/earth_atmos_1024.webp",
  "/textures/earth_lights_1024.webp",
  "/textures/earth_clouds_1024.png",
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

function useEarthTextures(light: boolean) {
  const loaded = useLoader(THREE.TextureLoader, light ? LIGHT_TEXTURES : TEXTURES) as THREE.Texture[];

  return useMemo(() => {
    const [day, lights, clouds = null] = loaded;

    // Les cartes de couleur doivent être décodées en sRGB.
    day.colorSpace = THREE.SRGBColorSpace;
    lights.colorSpace = THREE.SRGBColorSpace;
    if (clouds) clouds.colorSpace = THREE.SRGBColorSpace;
    for (const texture of loaded) {
      texture.anisotropy = light ? 1 : 4;
      texture.needsUpdate = true;
    }

    return { day, lights, clouds };
  }, [loaded, light]);
}

function useStarField(count = 500) {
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

function useLabelTexture(text: string, active: boolean) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 112;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.font = '600 56px ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.shadowColor = "rgba(0, 6, 14, 0.95)";
    context.shadowBlur = 14;
    context.fillStyle = active ? "#ffffff" : "#a8ecff";
    context.fillText(text.toUpperCase(), 256, 58);
    const created = new THREE.CanvasTexture(canvas);
    created.colorSpace = THREE.SRGBColorSpace;
    return created;
  }, [text, active]);

  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

function Atmosphere() {
  return (
    <mesh scale={1.055}>
      <sphereGeometry args={[1, 48, 48]} />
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

function CityMarker({
  city,
  glow,
  selected,
  onHover,
  onEnter,
}: {
  city: City;
  glow: THREE.Texture | null;
  selected: boolean;
  onHover: (city: City | null) => void;
  onEnter: (region: Region) => void;
}) {
  const halo = useRef<THREE.Sprite>(null);
  const position = useMemo(
    () => latLonToVector3(city.lat, city.lon, 1.014),
    [city.lat, city.lon],
  );
  const color = city.tone === "amber" ? AMBER : CYAN;

  useFrame(({ clock }) => {
    if (!halo.current || (!selected && city.tone !== "amber")) return;
    const pulse = 1 + Math.sin(clock.elapsedTime * 2.6) * 0.3;
    halo.current.scale.setScalar((selected ? 0.15 : 0.11) * pulse);
  });

  return (
    <group position={position}>
      <mesh>
        <sphereGeometry args={[selected ? 0.018 : 0.013, 10, 10]} />
        <meshBasicMaterial color={selected ? "#ffffff" : color} toneMapped={false} />
      </mesh>
      {glow && (
        <sprite ref={halo} scale={selected ? 0.15 : city.tone === "amber" ? 0.11 : 0.07}>
          <spriteMaterial
            map={glow}
            color={color}
            transparent
            opacity={selected ? 0.95 : city.tone === "amber" ? 0.75 : 0.42}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
      )}
      {/* Zone de clic large pour ouvrir directement la ville réelle. */}
      <mesh
        onPointerOver={(event) => {
          event.stopPropagation();
          onHover(city);
        }}
        onPointerOut={(event) => {
          event.stopPropagation();
          onHover(null);
        }}
        onClick={(event) => {
          event.stopPropagation();
          onEnter(regions.find(region => region.name === city.name)!);
        }}
      >
        <sphereGeometry args={[0.06, 8, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

function CityLabel({ city, active, locale }: { city: City; active: boolean; locale: Locale }) {
  const texture = useLabelTexture(city.city[locale], active);
  const position = useMemo(
    () => latLonToVector3(city.lat, city.lon, 1.07),
    [city.lat, city.lon],
  );
  if (!texture) return null;
  return (
    <sprite position={position} scale={active ? [0.33, 0.072, 1] : [0.26, 0.057, 1]}>
      <spriteMaterial map={texture} transparent opacity={active ? 1 : 0.9} depthWrite={false} />
    </sprite>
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

  const points = useMemo(() => curve.getPoints(32), [curve]);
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

function Earth({ target, diving, reduced, locale, onEnter, light }: Navigation & { light: boolean }) {
  const frame = useRef<THREE.Group>(null);
  const globe = useRef<THREE.Group>(null);
  const cloudLayer = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState<City | null>(null);
  const { day, lights, clouds } = useEarthTextures(light);
  const segments = light ? 40 : 64;
  const glow = useGlowTexture();

  useFrame((_, delta) => {
    if (!globe.current || !frame.current) return;
    const factor = reduced ? 1 : 1 - Math.exp(-Math.min(.06, delta) * 5);
    const yaw = -Math.PI/2 - THREE.MathUtils.degToRad(target.lon);
    const diff = yaw - globe.current.rotation.y;
    globe.current.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * factor;
    frame.current.rotation.x += (THREE.MathUtils.degToRad(target.lat) - frame.current.rotation.x) * factor;
    frame.current.position.z += ((diving ? 2.04 : 0) - frame.current.position.z) * factor;
    if (cloudLayer.current && !reduced) cloudLayer.current.rotation.y += delta * 0.006;
  });

  const labels = CITIES.filter(city => city.name === target.name || city === hovered);

  return (
    <group ref={frame} rotation={[0.22, 0, 0]}>
      {/* Départ centré sur l’Europe et l’Afrique, côté éclairé. */}
      <group ref={globe} rotation={[0, -1.9, 0]}>
        <mesh onClick={(event) => {
          if(event.delta > 6) return;
          const local = event.object.worldToLocal(event.point.clone()).normalize();
          const distance = (r: Region) => local.distanceToSquared(latLonToVector3(r.lat,r.lon,1));
          const nearest = regions.reduce((a,b) => distance(a)<distance(b) ? a : b);
          onEnter(distance(nearest)<.014 ? nearest : target);
        }}>
          <sphereGeometry args={[1, segments, segments]} />
          <meshPhongMaterial
            map={day}
            specular={new THREE.Color("#2b4257")}
            shininess={12}
            emissiveMap={lights}
            emissive={new THREE.Color("#ffb36b")}
            emissiveIntensity={0.95}
          />
        </mesh>

        {clouds && <mesh ref={cloudLayer} scale={1.004}>
          <sphereGeometry args={[1, light ? 32 : 48, light ? 32 : 48]} />
          <meshPhongMaterial
            map={clouds}
            transparent
            opacity={0.34}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>}

        <group position={latLonToVector3(target.lat,target.lon,1.02)}>
          <mesh>
            <sphereGeometry args={[.028,16,12]} />
            <meshBasicMaterial color="#f8feff" />
          </mesh>
          <sprite scale={.23}><spriteMaterial map={glow} color="#24dfff" transparent depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>
        </group>
        {CITIES.map((city) => (
          <CityMarker
            key={city.name}
            city={city}
            glow={glow}
            selected={city.name === target.name}
            onHover={setHovered}
            onEnter={onEnter}
          />
        ))}
        {labels.map(city => (
          <CityLabel
            key={`label-${city.name}`}
            city={city}
            active={city.name === target.name}
            locale={locale}
          />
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
      <sphereGeometry args={[1, 48, 48]} />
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

export function GlobeScene({ active, light, ...navigation }: Navigation & { active: boolean; light: boolean }) {
  return (
    <Canvas
      frameloop="demand"
      dpr={light ? 1 : [1, 1.2]}
      camera={{ position: [0, 0, 3.1], fov: 38 }}
      gl={{ antialias: !light, alpha: true, powerPreference: "default" }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
    >
      <SceneClock />
      <FrameGate active={active} fps={30} />
      <ambientLight intensity={1} />
      <directionalLight position={[4, 2.2, 2.8]} intensity={2.1} color="#fff4e6" />
      <directionalLight position={[-4, -1.5, -2]} intensity={0.4} color="#1e40af" />
      <Stars />
      <Suspense fallback={<EarthPlaceholder />}>
        <Earth {...navigation} light={light} />
      </Suspense>
      {!navigation.diving && <Atmosphere />}
    </Canvas>
  );
}
