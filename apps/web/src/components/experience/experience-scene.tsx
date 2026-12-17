"use client";

import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { FrameGate, SceneClock } from "./scene-clock";
import { Line, OrbitControls, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import {
  DEMO_SERVERS,
  metricFor,
  scenePosition,
  statusFor,
  towerHeight,
  type DemoServer,
  type Phase,
  type SceneView,
  type ServerStatus,
} from "@/lib/experience-data";
import type { Locale } from "@/lib/landing-copy";
import { CityEnvironment } from "./city-environment";
import styles from "./experience.module.css";

const STATUS_COLORS: Record<ServerStatus, string> = {
  healthy: "#67e8f9",
  warning: "#fbbf24",
  critical: "#fb7185",
};

const MESH_LINKS: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 0],
];

type SceneProps = {
  locale: Locale;
  phase: Phase;
  view: SceneView;
  overview: boolean;
  overviewNonce: number;
  selectedId: string;
  focusNonce: number;
  reduced: boolean;
  visible?: boolean;
  compact?: boolean;
  onSelect: (id: string) => void;
};

type SceneLabels = RefObject<Record<string, HTMLDivElement | null>>;

export function ExperienceScene(props: SceneProps) {
  const labels = useRef<Record<string, HTMLDivElement | null>>({});
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const activeServers = DEMO_SERVERS.filter((server) => server.id === props.selectedId || server.id === hoveredId);

  return (
    <>
      <Canvas
        dpr={props.compact ? 1 : [1, 1.2]}
        shadows={!props.compact}
        // Rendu à la demande : 30 images/s à l'écran, aucune hors écran.
        frameloop="demand"
        camera={{ position: [9.8, 6.9, 12.4], fov: 35, near: 0.1, far: 120 }}
        gl={{ antialias: !props.compact, alpha: false, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
          // Les lumières sont fixes : une seule carte d'ombre suffit.
          gl.shadowMap.autoUpdate = false;
          gl.shadowMap.needsUpdate = true;
        }}
      >
        <SceneClock />
        <FrameGate active={props.visible !== false} fps={30} />
        <color attach="background" args={["#07111f"]} />
        <fog attach="fog" args={["#0c2136", 18, 48]} />
        <ambientLight intensity={0.38} color="#a8c5e8" />
        <hemisphereLight args={["#8eb8e8", "#1a1410", 0.55]} />
        <directionalLight
          position={[-8, 10, 5]}
          intensity={2.1}
          color="#ffd0a0"
          castShadow={!props.compact}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-left={-14}
          shadow-camera-right={14}
          shadow-camera-top={14}
          shadow-camera-bottom={-14}
          shadow-camera-far={50}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[7, 5, -6]} intensity={0.55} color="#5f9bff" />
        <pointLight position={[0, 2.3, 0]} intensity={22} distance={10} decay={2} color="#38cfff" />
        <CameraFit />
        <Suspense fallback={null}>
          <City {...props} labels={labels} hoveredId={hoveredId} onHover={setHoveredId} />
        </Suspense>
      </Canvas>
      <div className={styles.sceneLabelLayer} aria-hidden="true">
        <div ref={(element) => { labels.current.core = element; }} className={`${styles.labelAnchor} ${styles.coreLabel}`}>
          <span /> VIGIL CORE
        </div>
        {activeServers.map((server) => (
          <div
            key={server.id}
            ref={(element) => { labels.current[server.id] = element; }}
            className={`${styles.labelAnchor} ${styles.sceneLabel}`}
            data-status={statusFor(server, props.phase)}
          >
            <span>{server.name}</span>
            <small>{server.city[props.locale]}</small>
            <b>{Math.round(metricFor(server, props.phase).cpu)}%</b>
          </div>
        ))}
      </div>
    </>
  );
}

function useSceneLabel(labels: SceneLabels, id: string, anchor: RefObject<THREE.Group | null>, distanceFactor: number) {
  const position = useMemo(() => new THREE.Vector3(), []);
  const cameraPosition = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera, size }) => {
    const element = labels.current[id];
    if (!element || !anchor.current || !(camera instanceof THREE.PerspectiveCamera)) return;

    // La scène projette uniquement la position. Le DOM appartient à la page React.
    camera.updateMatrixWorld();
    anchor.current.getWorldPosition(position);
    const distance = position.distanceTo(camera.getWorldPosition(cameraPosition));
    position.project(camera);
    const visible = position.z >= -1 && position.z <= 1 && distance > 0;
    element.style.visibility = visible ? "visible" : "hidden";
    if (!visible) return;

    const x = (1 + position.x) * size.width / 2;
    const y = (1 - position.y) * size.height / 2;
    const scale = distanceFactor * camera.projectionMatrix.elements[5] / (2 * distance);
    // Laisser le coin supérieur droit libre pour le panneau de télémétrie.
    const alignLeftOfTower = id !== "core" && x > size.width * 0.6 && y < size.height * 0.4;
    element.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale}) translate(${alignLeftOfTower ? "-100%" : "-50%"}, -50%)`;
    element.style.zIndex = String(Math.round(4 * (camera.far - distance) / (camera.far - camera.near)));
  });
}

function City({
  phase,
  view,
  selectedId,
  focusNonce,
  overview,
  overviewNonce,
  reduced,
  compact = false,
  onSelect,
  labels,
  hoveredId,
  onHover,
}: SceneProps & { labels: SceneLabels; hoveredId: string | null; onHover: (id: string | null) => void }) {
  const windows = useWindowTexture();
  const glow = useGlowTexture();
  const gl = useThree((state) => state.gl);
  const selected = DEMO_SERVERS.find((server) => server.id === selectedId) ?? DEMO_SERVERS[0];

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
  }, [gl, view]);
  const [focusX, focusZ] = scenePosition(selected);
  const focusTarget: [number, number, number] = overview
    ? [0, 1.6, 0]
    : [focusX, 1.35, focusZ];
  const cameraNonce = overview ? overviewNonce : focusNonce;

  return (
    <>
      <CameraRig target={focusTarget} nonce={cameraNonce} reduced={reduced} />
      <CityEnvironment compact={compact} reduced={reduced} />

      <Core reduced={reduced} labels={labels} />

      {DEMO_SERVERS.map((server) => {
        const props = {
          server, phase, selected: server.id === selectedId, hovered: server.id === hoveredId,
          reduced, glow, labels, onSelect, onHover,
        };
        return view === "city"
          ? <ServerTower key={server.id} {...props} windows={windows} />
          : <GraphNode key={server.id} {...props} />;
      })}

      {DEMO_SERVERS.map((server) => (
        <CoreLink
          key={`link-${server.id}`}
          server={server}
          phase={phase}
          selected={server.id === selectedId}
          reduced={reduced}
          glow={glow}
          graph={view === "graph"}
        />
      ))}

      {MESH_LINKS.map(([from, to]) => (
        <MeshLink
          key={`mesh-${from}-${to}`}
          from={DEMO_SERVERS[from]}
          to={DEMO_SERVERS[to]}
          graph={view === "graph"}
          phase={phase}
        />
      ))}
    </>
  );
}

function useWindowTexture() {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) return null;

    context.fillStyle = "#03070d";
    context.fillRect(0, 0, canvas.width, canvas.height);

    for (let y = 5; y < 250; y += 12) {
      for (let x = 5; x < 122; x += 10) {
        const lit = hash(x, y);
        if (lit > 0.48) {
          const warm = lit > 0.76;
          const alpha = 0.42 + (lit % 0.45);
          context.fillStyle = warm
            ? `rgba(255,211,150,${alpha})`
            : `rgba(168,226,255,${alpha})`;
          context.fillRect(x, y, 6, 7);
        } else {
          context.fillStyle = "rgba(15,29,43,0.92)";
          context.fillRect(x, y, 6, 7);
        }
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  }, []);
}

function hash(x: number, y: number) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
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
    gradient.addColorStop(0.28, "rgba(255,255,255,0.55)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, []);
}

function CameraFit() {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);

  useEffect(() => {
    const portrait = size.width / size.height < 0.9;
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = portrait ? 42 : 35;
      camera.position.set(
        portrait ? 17 : 9.8,
        portrait ? 11.5 : 6.9,
        portrait ? 20 : 12.4,
      );
      camera.lookAt(0, 1.6, 0);
      camera.updateProjectionMatrix();
    }
  }, [camera, size.width, size.height]);

  return null;
}

function Core({ reduced, labels }: { reduced: boolean; labels: SceneLabels }) {
  const gem = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const ringTwo = useRef<THREE.Mesh>(null);
  const label = useRef<THREE.Group>(null);
  useSceneLabel(labels, "core", label, 10);

  useFrame(({ clock }) => {
    if (reduced) return;
    const time = clock.elapsedTime;
    if (gem.current) {
      gem.current.rotation.y = time * 0.35;
      gem.current.rotation.x = Math.sin(time * 0.2) * 0.22;
    }
    if (ring.current) ring.current.rotation.z = time * 0.25;
    if (ringTwo.current) ringTwo.current.rotation.z = -time * 0.18;
  });

  return (
    <group>
      <mesh position={[0, 0.11, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.28, 1.46, 0.22, 48]} />
        <meshStandardMaterial
          color="#0b1522"
          metalness={0.82}
          roughness={0.28}
          emissive="#0b2b42"
          emissiveIntensity={0.35}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.235, 0]}>
        <ringGeometry args={[1.02, 1.12, 64]} />
        <meshBasicMaterial color="#38d6ff" transparent opacity={0.72} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 1.38, 0]} castShadow>
        <cylinderGeometry args={[0.24, 0.48, 2.35, 8]} />
        <meshStandardMaterial
          color="#111e2f"
          metalness={0.74}
          roughness={0.26}
          emissive="#0a3850"
          emissiveIntensity={0.45}
        />
      </mesh>
      <mesh position={[0, 1.38, 0]} scale={1.02}>
        <cylinderGeometry args={[0.28, 0.53, 2.35, 8, 5, true]} />
        <meshBasicMaterial color="#3ad7ff" wireframe transparent opacity={0.24} />
      </mesh>
      <mesh ref={gem} position={[0, 2.82, 0]}>
        <icosahedronGeometry args={[0.3, 1]} />
        <meshStandardMaterial
          color="#0b2740"
          emissive="#22d3ee"
          emissiveIntensity={2.2}
          wireframe
        />
      </mesh>
      <mesh position={[0, 2.82, 0]}>
        <sphereGeometry args={[0.13, 16, 16]} />
        <meshBasicMaterial color="#b7f6ff" toneMapped={false} />
      </mesh>
      <mesh ref={ring} rotation={[Math.PI / 2, 0, 0]} position={[0, 1.55, 0]}>
        <torusGeometry args={[0.72, 0.011, 8, 80]} />
        <meshBasicMaterial color="#67e8f9" transparent opacity={0.72} />
      </mesh>
      <mesh ref={ringTwo} rotation={[Math.PI / 2, 0, 0.8]} position={[0, 2.12, 0]}>
        <torusGeometry args={[0.88, 0.008, 8, 80]} />
        <meshBasicMaterial color="#818cf8" transparent opacity={0.44} />
      </mesh>
      <group ref={label} position={[0, 3.35, 0]} />
    </group>
  );
}

type ServerProps = {
  server: DemoServer;
  phase: Phase;
  selected: boolean;
  hovered: boolean;
  reduced: boolean;
  glow: THREE.Texture | null;
  labels: SceneLabels;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
};

function ServerTower({
  server,
  phase,
  selected,
  hovered,
  reduced,
  windows,
  glow,
  labels,
  onSelect,
  onHover,
}: ServerProps & { windows: THREE.Texture | null }) {
  const [x, z] = scenePosition(server);
  const status = statusFor(server, phase);
  const metrics = metricFor(server, phase);
  const targetHeight = towerHeight(metrics.cpu);
  const color = STATUS_COLORS[status];
  const tower = useRef<THREE.Group>(null);
  const beacon = useRef<THREE.Group>(null);
  const label = useRef<THREE.Group>(null);
  const currentHeight = useRef(targetHeight);

  useFrame((_, delta) => {
    const height = reduced
      ? targetHeight
      : THREE.MathUtils.damp(currentHeight.current, targetHeight, 3.2, delta);
    currentHeight.current = height;
    const top = height * 1.38;
    if (tower.current) {
      tower.current.position.y = 0;
      tower.current.scale.y = height;
    }
    if (beacon.current) beacon.current.position.y = top;
    if (label.current) label.current.position.y = top + 0.38;
  });
  useSceneLabel(labels, server.id, label, 9);

  return (
    <group
      position={[x, 0, z]}
      onPointerOver={(event) => {
        event.stopPropagation();
        onHover(server.id);
      }}
      onPointerOut={() => onHover(null)}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(server.id);
      }}
    >
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.62, 0.72, 0.1, 32]} />
        <meshStandardMaterial
          color="#0b1522"
          metalness={0.68}
          roughness={0.36}
          emissive={color}
          emissiveIntensity={0.1}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.105, 0]}>
        <ringGeometry args={[0.47, 0.54, 48]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={selected ? 0.95 : hovered ? 0.75 : 0.42}
          side={THREE.DoubleSide}
        />
      </mesh>
      {glow && (
        <sprite position={[0, 0.17, 0]} scale={selected ? 1.5 : 1.1}>
          <spriteMaterial
            map={glow}
            color={color}
            transparent
            opacity={selected ? 0.45 : 0.22}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
      )}

      <group ref={tower}>
        <RoundedBox args={[0.58, 1, 0.58]} radius={0.04} smoothness={2} position={[0, 0.5, 0]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#111b29"
            metalness={0.72}
            roughness={0.3}
            emissive="#ffffff"
            emissiveMap={windows}
            emissiveIntensity={selected ? 1.85 : status === "healthy" ? 1.05 : 1.5}
          />
        </RoundedBox>
        <RoundedBox args={[0.46, 0.06, 0.46]} radius={0.02} smoothness={2} position={[0, 1.03, 0]}>
          <meshStandardMaterial
            color="#1b2635"
            metalness={0.7}
            roughness={0.3}
            emissive={color}
            emissiveIntensity={0.85}
          />
        </RoundedBox>
        <mesh position={[0, 1.12, 0]}>
          <cylinderGeometry args={[0.035, 0.065, 0.16, 8]} />
          <meshStandardMaterial color="#273444" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.29, 0]}>
          <cylinderGeometry args={[0.012, 0.02, 0.18, 6]} />
          <meshBasicMaterial color={color} />
        </mesh>
        {status === "critical" && (
          <mesh position={[0, 0.67, 0]}>
            <cylinderGeometry args={[0.16, 0.16, 1.34, 16, 1, true]} />
            <meshBasicMaterial
              color={color}
              transparent
              opacity={0.12}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>

      <group ref={beacon}>
        <mesh>
          <sphereGeometry args={[0.045, 12, 12]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
        {selected && (
          <mesh rotation-x={-Math.PI / 2} position-y={-0.02}>
            <ringGeometry args={[0.12, 0.14, 32]} />
            <meshBasicMaterial color={color} transparent opacity={0.8} side={THREE.DoubleSide} />
          </mesh>
        )}
        {status === "critical" && (
          <>
            <pointLight color={color} intensity={6} distance={4} decay={2} />
            {glow && (
              <sprite scale={0.85}>
                <spriteMaterial
                  map={glow}
                  color={color}
                  transparent
                  opacity={0.6}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </sprite>
            )}
          </>
        )}
      </group>

      {status === "critical" && <AlertPulse color={color} reduced={reduced} />}

      <group ref={label} />
    </group>
  );
}

function GraphNode({
  server,
  phase,
  selected,
  hovered,
  reduced,
  glow,
  labels,
  onSelect,
  onHover,
}: ServerProps) {
  const [x, z] = scenePosition(server);
  const status = statusFor(server, phase);
  const metrics = metricFor(server, phase);
  const color = STATUS_COLORS[status];
  const nodeY = 0.72 + (metrics.cpu / 100) * 2.1;
  const ring = useRef<THREE.Mesh>(null);
  const label = useRef<THREE.Group>(null);
  useSceneLabel(labels, server.id, label, 9);

  // L'anneau ouvert tourne autour du nœud : le graphe reste vivant sans
  // ajouter de bâtiments ni de particules supplémentaires.
  useFrame(({ clock }) => {
    if (!ring.current || reduced) return;
    ring.current.rotation.z = clock.elapsedTime * (selected ? 0.55 : 0.25);
  });

  return (
    <group
      position={[x, 0, z]}
      onPointerOver={(event) => {
        event.stopPropagation();
        onHover(server.id);
      }}
      onPointerOut={() => onHover(null)}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(server.id);
      }}
    >
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.34, 0.38, 0.06, 24]} />
        <meshStandardMaterial
          color="#08111f"
          metalness={0.6}
          roughness={0.4}
          emissive={color}
          emissiveIntensity={0.08}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.085, 0]}>
        <ringGeometry args={[0.27, 0.31, 48]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={selected ? 0.95 : hovered ? 0.7 : 0.35}
          side={THREE.DoubleSide}
        />
      </mesh>

      <Line
        points={[new THREE.Vector3(0, 0.1, 0), new THREE.Vector3(0, nodeY, 0)]}
        color={color}
        lineWidth={selected ? 1.6 : 1}
        transparent
        opacity={selected ? 0.8 : 0.32}
        depthWrite={false}
      />

      {glow && (
        <sprite position={[0, nodeY, 0]} scale={selected ? 0.5 : hovered ? 0.42 : 0.32}>
          <spriteMaterial
            map={glow}
            color={color}
            transparent
            opacity={status === "critical" ? 0.8 : 0.55}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
      )}

      <mesh position={[0, nodeY, 0]}>
        <icosahedronGeometry args={[selected ? 0.2 : 0.16, 1]} />
        <meshStandardMaterial
          color="#0b1c2b"
          emissive={color}
          emissiveIntensity={selected ? 2 : 1.3}
          metalness={0.7}
          roughness={0.3}
        />
      </mesh>

      <mesh ref={ring} rotation-x={Math.PI / 2} position={[0, nodeY, 0]}>
        <torusGeometry args={[0.28, 0.009, 8, 40, Math.PI * 1.35]} />
        <meshBasicMaterial color={color} transparent opacity={selected ? 0.7 : 0.4} />
      </mesh>

      {status === "critical" && (
        <group>
          <pointLight position={[0, nodeY, 0]} color={color} intensity={4} distance={3} decay={2} />
          <AlertPulse color={color} reduced={reduced} />
        </group>
      )}

      <group ref={label} position={[0, nodeY + 0.42, 0]} />

      {/* Zone de clic large, invisible mais raycastable. */}
      <mesh position={[0, 1.25, 0]}>
        <cylinderGeometry args={[0.5, 0.5, 2.5, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

function AlertPulse({ color, reduced }: { color: string; reduced: boolean }) {
  const first = useRef<THREE.Mesh>(null);
  const second = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (reduced) return;
    [first.current, second.current].forEach((mesh, index) => {
      if (!mesh) return;
      const material = mesh.material as THREE.MeshBasicMaterial;
      const progress = (clock.elapsedTime * 0.5 + index * 0.5) % 1;
      mesh.scale.setScalar(0.9 + progress * 1.6);
      material.opacity = 0.5 * (1 - progress);
    });
  });

  return (
    <group position={[0, 0.09, 0]}>
      {[first, second].map((ref, index) => (
        <mesh key={index} ref={ref} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.55, 0.58, 48]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={0.45}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

function CoreLink({
  server,
  phase,
  selected,
  reduced,
  glow,
  graph,
}: {
  server: DemoServer;
  phase: Phase;
  selected: boolean;
  reduced: boolean;
  glow: THREE.Texture | null;
  graph: boolean;
}) {
  const [x, z] = scenePosition(server);
  const status = statusFor(server, phase);
  const active = status === "critical";
  const color = active ? STATUS_COLORS.critical : status === "warning" ? STATUS_COLORS.warning : "#38bdf8";

  const curve = useMemo(() => {
    const start = new THREE.Vector3(0, 0.65, 0);
    const end = new THREE.Vector3(x, 0.52, z);
    const middle = start.clone().add(end).multiplyScalar(0.5);
    middle.y = 1.35;
    return new THREE.QuadraticBezierCurve3(start, middle, end);
  }, [x, z]);

  const points = useMemo(() => curve.getPoints(36), [curve]);
  const dot = useRef<THREE.Sprite>(null);

  useFrame(({ clock }) => {
    if (!dot.current) return;
    const speed = active ? 0.3 : 0.13;
    const progress = reduced ? 0.55 : (clock.elapsedTime * speed + server.seed * 0.09) % 1;
    dot.current.position.copy(curve.getPoint(progress));
  });

  return (
    <>
      <Line
        points={points}
        color={color}
        lineWidth={graph ? 1.25 : 1}
        transparent
        opacity={active ? 0.62 : selected ? 0.4 : graph ? 0.36 : 0.23}
        depthWrite={false}
      />
      {glow && (
        <sprite ref={dot} scale={active ? 0.15 : 0.1}>
          <spriteMaterial
            map={glow}
            color={color}
            transparent
            opacity={active ? 0.95 : 0.62}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
      )}
    </>
  );
}

function MeshLink({
  from,
  to,
  graph,
  phase,
}: {
  from: DemoServer;
  to: DemoServer;
  graph: boolean;
  phase: Phase;
}) {
  const curve = useMemo(() => {
    const [x1, z1] = scenePosition(from);
    const [x2, z2] = scenePosition(to);
    const start = new THREE.Vector3(x1, 0.45, z1);
    const end = new THREE.Vector3(x2, 0.45, z2);
    const middle = start.clone().add(end).multiplyScalar(0.5);
    const outward = new THREE.Vector3(middle.x, 0, middle.z).normalize().multiplyScalar(0.8);
    middle.add(outward);
    middle.y = 0.85;
    return new THREE.QuadraticBezierCurve3(start, middle, end);
  }, [from, to]);

  const points = useMemo(() => curve.getPoints(28), [curve]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lineRef = useRef<any>(null);

  useFrame(({ clock }) => {
    const line = lineRef.current;
    if (!line?.material) return;
    const base = phase === "alert" ? 0.42 : graph ? 0.3 : 0.17;
    const pulse =
      phase === "alert" ? 0.18 * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 5 + from.seed * 2)) : 0;
    line.material.opacity = Math.min(1, base + pulse);
  });

  return (
    <Line
      ref={lineRef}
      points={points}
      color="#2a7a9e"
      lineWidth={graph ? 1.15 : 1}
      transparent
      opacity={graph ? 0.3 : 0.17}
      depthWrite={false}
    />
  );
}

function CameraRig({
  target,
  nonce,
  reduced,
}: {
  target: [number, number, number];
  nonce: number;
  reduced: boolean;
}) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const controls = useRef<OrbitControlsImpl | null>(null);
  const remaining = useRef(0);

  const focus = useMemo(
    () => new THREE.Vector3(target[0], target[1], target[2]),
    [target],
  );
  const desired = useMemo(() => {
    const [x, , z] = target;
    const portrait = size.width / size.height < 0.9;
    // Vue globale : on garde la position de caméra initiale au-dessus de la ville.
    if (Math.hypot(x, z) < 0.5) {
      return new THREE.Vector3(
        portrait ? 17 : 9.8,
        portrait ? 11.5 : 6.9,
        portrait ? 20 : 12.4,
      );
    }
    const length = Math.hypot(x, z) || 1;
    const dx = x / length;
    const dz = z / length;
    const offset = portrait ? 1.7 : 1;
    return new THREE.Vector3(
      x + (dx * 3.1 - dz * 2.0) * offset,
      5.8 + target[1] * 0.22 + (portrait ? 2.8 : 0),
      z + (dz * 3.1 + dx * 2.0) * offset,
    );
  }, [target, size.width, size.height]);

  useEffect(() => {
    if (reduced || nonce === 0) return;
    remaining.current = 1.5;
  }, [nonce, reduced]);

  useFrame((_, delta) => {
    const instance = controls.current;
    if (!instance || remaining.current <= 0) return;
    remaining.current -= delta;
    const factor = 1 - Math.exp(-delta * 3.2);
    camera.position.lerp(desired, factor);
    instance.target.lerp(focus, factor);
    instance.update();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={[0, 1.6, 0]}
      enablePan={false}
      enableZoom={false}
      enableDamping
      dampingFactor={0.08}
      minDistance={8}
      maxDistance={24}
      minPolarAngle={0.34}
      maxPolarAngle={1.42}
    />
  );
}
