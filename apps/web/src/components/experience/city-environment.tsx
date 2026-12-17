"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const SECTOR = Math.PI / 4;
const SERVER_PHASE = 0.55;
const RING_ROADS = [2.95, 7.45, 10.65];
const AVENUES = Array.from(
  { length: 8 },
  (_, index) => SERVER_PHASE + Math.PI / 8 + index * SECTOR,
);

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

type Builder = {
  positions: number[];
  colors: number[];
  uvs: number[];
  indices: number[];
};

function pushVertex(
  builder: Builder,
  x: number,
  y: number,
  z: number,
  color: THREE.Color,
  u = 0,
  v = 0,
) {
  builder.positions.push(x, y, z);
  builder.colors.push(color.r, color.g, color.b);
  builder.uvs.push(u, v);
}

function pushQuad(builder: Builder, color: THREE.Color, points: number[][]) {
  const start = builder.positions.length / 3;
  for (const [x, y, z, u = 0, v = 0] of points) {
    pushVertex(builder, x, y, z, color, u, v);
  }
  builder.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
}

function addSolidBox(
  builder: Builder,
  cx: number,
  y0: number,
  cz: number,
  width: number,
  height: number,
  depth: number,
  yaw: number,
  color: THREE.Color,
) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const local = [
    [-width / 2, -depth / 2],
    [width / 2, -depth / 2],
    [width / 2, depth / 2],
    [-width / 2, depth / 2],
  ];
  const corners = local.map(([x, z]) => [
    cx + x * cos + z * sin,
    cz - x * sin + z * cos,
  ]);
  const y1 = y0 + height;

  pushQuad(builder, color, [
    [corners[0][0], y1, corners[0][1]],
    [corners[1][0], y1, corners[1][1]],
    [corners[2][0], y1, corners[2][1]],
    [corners[3][0], y1, corners[3][1]],
  ]);

  for (let i = 0; i < 4; i += 1) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    pushQuad(builder, color, [
      [a[0], y0, a[1]],
      [b[0], y0, b[1]],
      [b[0], y1, b[1]],
      [a[0], y1, a[1]],
    ]);
  }
}

function addBuilding(
  builder: Builder,
  cx: number,
  cz: number,
  width: number,
  depth: number,
  height: number,
  yaw: number,
  facade: THREE.Color,
  roof: THREE.Color,
) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const local = [
    [-width / 2, -depth / 2],
    [width / 2, -depth / 2],
    [width / 2, depth / 2],
    [-width / 2, depth / 2],
  ];
  const corners = local.map(([x, z]) => [
    cx + x * cos + z * sin,
    cz - x * sin + z * cos,
  ]);

  // Toiture : UV à zéro pour ne pas dessiner de fenêtres.
  pushQuad(builder, roof, [
    [corners[0][0], height, corners[0][1]],
    [corners[1][0], height, corners[1][1]],
    [corners[2][0], height, corners[2][1]],
    [corners[3][0], height, corners[3][1]],
  ]);

  for (let i = 0; i < 4; i += 1) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    pushQuad(builder, facade, [
      [a[0], 0, a[1], 0, 0],
      [b[0], 0, b[1], length, 0],
      [b[0], height, b[1], length, height],
      [a[0], height, a[1], 0, height],
    ]);
  }
}

function createCityBuildings(compact: boolean) {
  const builder: Builder = { positions: [], colors: [], uvs: [], indices: [] };
  const beacons: number[] = [];
  const random = mulberry32(20261217);
  const facadePalette = ["#7e8791", "#8a8176", "#6d7785", "#8f7b6a", "#778392", "#84817b"].map(
    (value) => new THREE.Color(value),
  );
  const roofPalette = ["#303842", "#363b42", "#2b333e"].map((value) => new THREE.Color(value));

  const rows: [radius: number, count: number, minHeight: number, maxHeight: number][] = compact
    ? [
        [5.25, 2, 0.65, 1.25],
        [6.3, 2, 0.8, 1.7],
        [8.2, 2, 0.8, 1.8],
        [9.6, 2, 1.0, 2.2],
      ]
    : [
        [3.3, 2, 0.42, 0.72],
        [5.25, 2, 0.65, 1.25],
        [6.3, 2, 0.8, 1.7],
        [8.2, 3, 0.8, 1.8],
        [9.6, 3, 1.0, 2.4],
        [11.6, 2, 1.5, 3.0],
        [13.1, 2, 2.0, 4.2],
      ];

  for (let sector = 0; sector < 8; sector += 1) {
    const center = SERVER_PHASE + sector * SECTOR;
    for (const [radius, count, minHeight, maxHeight] of rows) {
      for (let index = 0; index < count; index += 1) {
        const spread = count === 2 ? 0.2 : 0.245;
        const ratio = count === 1 ? 0 : (index / (count - 1)) * 2 - 1;
        const angle = center + ratio * spread + (random() - 0.5) * 0.018;
        const distance = radius + (random() - 0.5) * 0.08;
        const width = 0.6 + random() * 0.26;
        const depth = 0.5 + random() * 0.2;
        const height = minHeight + random() * (maxHeight - minHeight);
        const x = Math.cos(angle) * distance;
        const z = Math.sin(angle) * distance;
        const yaw = Math.PI / 2 - angle + (random() - 0.5) * 0.08;
        const facade = facadePalette[Math.floor(random() * facadePalette.length)];
        const roof = roofPalette[Math.floor(random() * roofPalette.length)];

        addBuilding(builder, x, z, width, depth, height, yaw, facade, roof);

        if (!compact && height > 1.4 && random() > 0.5) {
          addSolidBox(
            builder,
            x,
            height,
            z,
            width * 0.3,
            0.12 + random() * 0.16,
            depth * 0.3,
            yaw,
            roof,
          );
        }
        if (!compact && height > 2.6) {
          beacons.push(x, height + 0.26, z);
        }
      }
    }
  }

  if (!compact) {
    // Deuxième couronne lointaine : elle donne une profondeur de métropole.
    for (let sector = 0; sector < 8; sector += 1) {
      const center = SERVER_PHASE + sector * SECTOR;
      for (let index = 0; index < 3; index += 1) {
        const angle = center + (index - 1) * 0.24 + (random() - 0.2) * 0.06;
        const distance = 15.2 + random() * 2.6;
        const width = 0.8 + random() * 0.55;
        const depth = 0.75 + random() * 0.5;
        const height = 2.4 + random() * 3.8;
        const x = Math.cos(angle) * distance;
        const z = Math.sin(angle) * distance;
        const yaw = Math.PI / 2 - angle;
        addBuilding(
          builder,
          x,
          z,
          width,
          depth,
          height,
          yaw,
          new THREE.Color("#273241"),
          new THREE.Color("#1c2430"),
        );
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(builder.positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(builder.colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(builder.uvs, 2));
  geometry.setIndex(builder.indices);
  geometry.computeVertexNormals();

  return { geometry, beacons: new Float32Array(beacons) };
}

function useBuildingMaterial() {
  return useMemo(() => {
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.14,
      side: THREE.DoubleSide,
    });

    material.onBeforeCompile = (shader) => {
      shader.vertexShader = "varying vec2 facade;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n  facade = uv;",
      );
      shader.fragmentShader = "varying vec2 facade;\n" + shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 windowGlow = vec3(0.0);
        if (facade.y > 0.01) {
          vec2 cells = facade / vec2(0.058, 0.076);
          vec2 edge = abs(fract(cells) - 0.5);
          vec2 aa = max(fwidth(cells), vec2(0.012));
          vec2 pane = 1.0 - smoothstep(vec2(0.29, 0.27) - aa, vec2(0.29, 0.27) + aa, edge);
          float id = fract(sin(dot(floor(cells), vec2(127.1, 311.7))) * 43758.5453);
          vec3 glass = mix(vec3(0.018, 0.032, 0.052), vec3(0.12, 0.19, 0.27), smoothstep(0.0, 1.8, facade.y));
          float lit = step(0.57, id);
          vec3 warm = mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.86, 0.64), fract(id * 17.0));
          vec3 cool = vec3(0.58, 0.78, 1.0);
          vec3 lamp = mix(warm, cool, step(0.84, fract(id * 29.0)));
          float brightness = 0.55 + 0.45 * fract(id * 7.0);
          vec3 window = mix(glass, lamp * brightness, lit);
          float coverage = pane.x * pane.y;
          diffuseColor.rgb = mix(diffuseColor.rgb, window, coverage);
          windowGlow = lamp * brightness * lit * coverage * 0.62;
          if (facade.y < 0.12) {
            float shop = 1.0 - smoothstep(0.07, 0.13, facade.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.66, 0.36) * (0.45 + 0.4 * id), shop * coverage * 0.78);
            windowGlow += vec3(0.9, 0.6, 0.3) * shop * coverage * 0.36;
          }
        }
        totalEmissiveRadiance += windowGlow;`,
      );
    };

    return material;
  }, []);
}

function Sky() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          topColor: { value: new THREE.Color("#050d19") },
          midColor: { value: new THREE.Color("#0d2741") },
          horizonColor: { value: new THREE.Color("#254d68") },
          glowColor: { value: new THREE.Color("#ffb27a") },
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
            float height = clamp(dir.y, -0.2, 1.0);
            vec3 color = mix(horizonColor, midColor, smoothstep(0.0, 0.3, height));
            color = mix(color, topColor, smoothstep(0.2, 0.85, height));
            vec3 glowDir = normalize(vec3(-0.55, 0.08, -0.62));
            float halo = pow(max(dot(dir, glowDir), 0.0), 6.0);
            float core = pow(max(dot(dir, glowDir), 0.0), 80.0);
            color += glowColor * (halo * 0.2 + core * 0.62);
            gl_FragColor = vec4(color, 1.0);
          }
        `,
      }),
    [],
  );

  useEffect(() => () => material.dispose(), [material]);

  return (
    <mesh material={material} scale={48} frustumCulled={false}>
      <sphereGeometry args={[1, 32, 24]} />
    </mesh>
  );
}

function SkyStars() {
  const positions = useMemo(() => {
    const random = mulberry32(4242);
    const points = new Float32Array(480 * 3);
    for (let index = 0; index < 480; index += 1) {
      const angle = random() * Math.PI * 2;
      const height = 0.08 + random() * 0.88;
      const radius = Math.sqrt(Math.max(0, 1 - height * height));
      points[index * 3] = Math.cos(angle) * radius * 32;
      points[index * 3 + 1] = height * 32;
      points[index * 3 + 2] = Math.sin(angle) * radius * 32;
    }
    return points;
  }, []);

  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.085}
        color="#bcd7ff"
        transparent
        opacity={0.62}
        sizeAttenuation
        depthWrite={false}
        fog={false}
      />
    </points>
  );
}

function RoadDashes() {
  const rings = useRef<THREE.InstancedMesh>(null);
  const avenues = useRef<THREE.InstancedMesh>(null);

  const data = useMemo(() => {
    const ringDashes: { x: number; z: number; rotation: number }[] = [];
    for (const radius of RING_ROADS) {
      const count = Math.round((Math.PI * 2 * radius) / 0.58);
      for (let index = 0; index < count; index += 1) {
        const angle = (index / count) * Math.PI * 2;
        ringDashes.push({
          x: Math.cos(angle) * radius,
          z: Math.sin(angle) * radius,
          rotation: -angle,
        });
      }
    }
    const avenueDashes: { x: number; z: number; rotation: number }[] = [];
    for (const angle of AVENUES) {
      for (let radius = 2.35; radius < 19.5; radius += 0.58) {
        avenueDashes.push({
          x: Math.cos(angle) * radius,
          z: Math.sin(angle) * radius,
          rotation: Math.PI / 2 - angle,
        });
      }
    }
    return { ringDashes, avenueDashes };
  }, []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    data.ringDashes.forEach((dash, index) => {
      dummy.position.set(dash.x, 0.016, dash.z);
      dummy.rotation.set(0, dash.rotation, 0);
      dummy.updateMatrix();
      rings.current?.setMatrixAt(index, dummy.matrix);
    });
    data.avenueDashes.forEach((dash, index) => {
      dummy.position.set(dash.x, 0.016, dash.z);
      dummy.rotation.set(0, dash.rotation, 0);
      dummy.updateMatrix();
      avenues.current?.setMatrixAt(index, dummy.matrix);
    });
    if (rings.current) rings.current.instanceMatrix.needsUpdate = true;
    if (avenues.current) avenues.current.instanceMatrix.needsUpdate = true;
  }, [data]);

  return (
    <>
      <instancedMesh ref={rings} args={[undefined, undefined, data.ringDashes.length]}>
        <boxGeometry args={[0.028, 0.005, 0.15]} />
        <meshBasicMaterial color="#e0d2a8" transparent opacity={0.42} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={avenues} args={[undefined, undefined, data.avenueDashes.length]}>
        <boxGeometry args={[0.03, 0.005, 0.16]} />
        <meshBasicMaterial color="#e0d2a8" transparent opacity={0.36} toneMapped={false} />
      </instancedMesh>
    </>
  );
}

function CityGround() {
  const ringWidths = [0.62, 0.72, 0.72];
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.045} receiveShadow>
        <circleGeometry args={[24, 96]} />
        <meshStandardMaterial color="#0a111a" roughness={0.96} metalness={0.02} />
      </mesh>

      {RING_ROADS.map((radius, index) => {
        const width = ringWidths[index];
        return (
          <group key={radius}>
            <mesh rotation-x={-Math.PI / 2} position-y={-0.006} receiveShadow>
              <ringGeometry args={[radius - width / 2 - 0.18, radius + width / 2 + 0.18, 128]} />
              <meshStandardMaterial color="#252d37" roughness={0.9} metalness={0.04} />
            </mesh>
            <mesh rotation-x={-Math.PI / 2} position-y={0.004} receiveShadow>
              <ringGeometry args={[radius - width / 2, radius + width / 2, 128]} />
              <meshStandardMaterial color="#141b24" roughness={0.96} metalness={0.06} />
            </mesh>
          </group>
        );
      })}

      {AVENUES.map((angle) => (
        <group key={angle} rotation-y={Math.PI / 2 - angle}>
          <mesh position={[0, -0.002, 10.8]} receiveShadow>
            <boxGeometry args={[0.9, 0.006, 18.8]} />
            <meshStandardMaterial color="#242c36" roughness={0.9} metalness={0.04} />
          </mesh>
          <mesh position={[0, 0.004, 10.8]} receiveShadow>
            <boxGeometry args={[0.62, 0.006, 18.8]} />
            <meshStandardMaterial color="#141b24" roughness={0.96} metalness={0.06} />
          </mesh>
        </group>
      ))}

      <RoadDashes />
    </group>
  );
}

function CityBuildings({ compact }: { compact: boolean }) {
  const { geometry, beacons } = useMemo(() => createCityBuildings(compact), [compact]);
  const material = useBuildingMaterial();
  const glowTexture = useGlowTexture();

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  return (
    <>
      <mesh geometry={geometry} material={material} castShadow={!compact} receiveShadow />
      {beacons.length > 0 && glowTexture && (
        <points frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[beacons, 3]} />
          </bufferGeometry>
          <pointsMaterial
            map={glowTexture}
            color="#ffb37a"
            size={0.17}
            transparent
            opacity={0.75}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            sizeAttenuation
          />
        </points>
      )}
    </>
  );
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
    gradient.addColorStop(0.3, "rgba(255,255,255,0.55)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
  }, []);
}

function StreetLights() {
  const poles = useRef<THREE.InstancedMesh>(null);
  const glowTexture = useGlowTexture();

  const bulbs = useMemo(() => {
    const points: number[] = [];
    const add = (x: number, z: number) => points.push(x, 0.73, z);
    for (const radius of RING_ROADS) {
      const count = Math.round((Math.PI * 2 * (radius + 0.46)) / 0.95);
      for (let index = 0; index < count; index += 1) {
        const angle = (index / count) * Math.PI * 2;
        add(Math.cos(angle) * (radius + 0.46), Math.sin(angle) * (radius + 0.46));
      }
    }
    for (const angle of AVENUES) {
      for (let radius = 2.4; radius < 19.4; radius += 1.35) {
        for (const side of [-1, 1]) {
          const offset = side * 0.48;
          add(
            Math.cos(angle) * radius - Math.sin(angle) * offset,
            Math.sin(angle) * radius + Math.cos(angle) * offset,
          );
        }
      }
    }
    return new Float32Array(points);
  }, []);

  const count = bulbs.length / 3;

  useLayoutEffect(() => {
    if (!poles.current) return;
    const dummy = new THREE.Object3D();
    for (let index = 0; index < count; index += 1) {
      dummy.position.set(bulbs[index * 3], 0.36, bulbs[index * 3 + 2]);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      poles.current.setMatrixAt(index, dummy.matrix);
    }
    poles.current.instanceMatrix.needsUpdate = true;
  }, [bulbs, count]);

  return (
    <>
      <instancedMesh ref={poles} args={[undefined, undefined, count]}>
        <boxGeometry args={[0.024, 0.72, 0.024]} />
        <meshBasicMaterial color="#0b131d" />
      </instancedMesh>
      {glowTexture && (
        <points frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[bulbs, 3]} />
          </bufferGeometry>
          <pointsMaterial
            map={glowTexture}
            color="#ffd9a2"
            size={0.2}
            transparent
            opacity={0.85}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            sizeAttenuation
          />
        </points>
      )}
    </>
  );
}

type Car = {
  kind: "ring" | "avenue";
  road: number;
  direction: 1 | -1;
  lane: number;
  phase: number;
  speed: number;
  color: THREE.Color;
};

function Traffic({ compact, reduced }: { compact: boolean; reduced: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);

  const cars = useMemo(() => {
    const random = mulberry32(771);
    const colors = ["#ffe1a8", "#fff0cf", "#ff6b61", "#ffb066"].map(
      (value) => new THREE.Color(value),
    );
    const list: Car[] = [];

    RING_ROADS.forEach((_, road) => {
      const count = compact ? 5 : 9;
      for (let index = 0; index < count; index += 1) {
        const direction: 1 | -1 = random() > 0.5 ? 1 : -1;
        list.push({
          kind: "ring",
          road,
          direction,
          lane: direction * 0.16,
          phase: random() * Math.PI * 2,
          speed: 0.1 + random() * 0.16,
          color: colors[Math.floor(random() * colors.length)],
        });
      }
    });

    AVENUES.forEach((_, road) => {
      const count = compact ? 2 : 4;
      for (let index = 0; index < count; index += 1) {
        const direction: 1 | -1 = index % 2 === 0 ? 1 : -1;
        list.push({
          kind: "avenue",
          road,
          direction,
          lane: direction * 0.15,
          phase: random() * 17,
          speed: 0.28 + random() * 0.36,
          color: colors[Math.floor(random() * colors.length)],
        });
      }
    });

    return list;
  }, [compact]);

  useLayoutEffect(() => {
    if (!mesh.current) return;
    cars.forEach((car, index) => mesh.current!.setColorAt(index, car.color));
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [cars]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(({ clock }) => {
    if (!mesh.current) return;
    const time = reduced ? 0 : clock.elapsedTime;

    cars.forEach((car, index) => {
      if (car.kind === "ring") {
        const angle = car.direction * (car.phase + time * car.speed);
        const radius = RING_ROADS[car.road] + car.lane;
        dummy.position.set(Math.cos(angle) * radius, 0.06, Math.sin(angle) * radius);
        dummy.rotation.set(0, -angle + (car.direction < 0 ? Math.PI : 0), 0);
      } else {
        const angle = AVENUES[car.road];
        const travel = (car.phase + time * car.speed) % 17;
        const radius = car.direction > 0 ? 2.3 + travel : 19.3 - travel;
        dummy.position.set(
          Math.cos(angle) * radius - Math.sin(angle) * car.lane,
          0.06,
          Math.sin(angle) * radius + Math.cos(angle) * car.lane,
        );
        dummy.rotation.set(0, Math.PI / 2 - angle + (car.direction < 0 ? Math.PI : 0), 0);
      }
      dummy.updateMatrix();
      mesh.current!.setMatrixAt(index, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, cars.length]} frustumCulled={false}>
      <boxGeometry args={[0.075, 0.055, 0.26]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

export function CityEnvironment({
  compact = false,
  reduced = false,
}: {
  compact?: boolean;
  reduced?: boolean;
}) {
  return (
    <>
      <Sky />
      <SkyStars />
      <CityGround />
      <CityBuildings compact={compact} />
      <StreetLights />
      <Traffic compact={compact} reduced={reduced} />
    </>
  );
}
