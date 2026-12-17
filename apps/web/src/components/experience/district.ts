import * as THREE from "three";

type Rings = number[][];
export type District = {
  buildings: [height: number, base: number, shape: Rings][];
  areas: [water: number, shape: Rings][];
  roads: [number, number, number, number, number][];
  street: [number, number, number, number];
};

// Each polygon uses local coordinates in metres, east along X and south along Z.
// Batch all static surfaces together. UVs on walls measure metres from each corner.
function seeded(seed: string) {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i++) state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let v = state;
    v = Math.imul(v ^ (v >>> 15), v | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildDistrict(data: District, city: string, night = 0) {
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const color = new THREE.Color();

  function vertex(x: number, y: number, z: number, u = 0, v = 0) {
    positions.push(x, y, z);
    uvs.push(u, v);
    colors.push(color.r, color.g, color.b);
  }

  function quad() {
    const n = positions.length / 3;
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }

  function polygon(rings: Rings, top: number, base: number, facade: string, roof: string) {
    const shape = rings.map(ring => {
      const points = [];
      for (let i = 0; i < ring.length; i += 2) {
        points.push(new THREE.Vector2(ring[i], ring[i + 1]));
      }
      return points;
    });
    const start = positions.length / 3;
    const triangles = THREE.ShapeUtils.triangulateShape(shape[0], shape.slice(1));
    for (const [a, b, c] of triangles) indices.push(start + c, start + b, start + a);
    color.set(roof);
    for (const ring of shape) for (const p of ring) vertex(p.x, top, p.y);
    if (top <= base) return;

    color.set(facade);
    for (const ring of shape) {
      let previous = ring[ring.length - 1];
      for (const p of ring) {
        const length = p.distanceTo(previous);
        if (length > 0) {
          quad();
          vertex(previous.x, base, previous.y, 0, base);
          vertex(previous.x, top, previous.y, 0, top);
          vertex(p.x, top, p.y, length, top);
          vertex(p.x, base, p.y, length, base);
        }
        previous = p;
      }
    }
  }

  polygon([[-3000,-3000,3000,-3000,3000,3000,-3000,3000]], 0, 0, "", "#afa99c");
  for (const [water, rings] of data.areas) {
    const y = water ? .08 : .04;
    polygon(rings, y, y, "", water ? "#40849b" : "#7c9564");
  }

  for (const [x, z, endX, endZ, width] of data.roads) {
    const dx = endX - x, dz = endZ - z;
    const length = Math.hypot(dx, dz);
    if (!length) continue;
    function strip(size: number, height: number, tint: string) {
      const a = dz * size / length, b = -dx * size / length;
      color.set(tint);
      quad();
      vertex(x-a, height, z-b);
      vertex(endX-a, height, endZ-b);
      vertex(endX+a, height, endZ+b);
      vertex(x+a, height, z+b);
    }
    strip(width / 2 + 1.4, .10, "#c9c4b9");
    strip(width / 2, .13, "#535966");
    if (width >= 10) strip(.085, .15, "#efe5c5");
  }

  const palettes: Record<string, { stone: string[]; glass: string[]; roofs: string[] }> = {
    par: {
      stone: ["#e4d7c4", "#d9cbb7", "#cdbca5", "#eadfce", "#c7b6a0"],
      glass: ["#7e9bb0", "#a7b8c4", "#5d768d", "#bac6cd"],
      roofs: ["#6d7782", "#5d6772", "#7b848e"],
    },
    nyc: {
      stone: ["#b9b2a6", "#958e86", "#c8beaf", "#7c746c", "#a79c8d"],
      glass: ["#607a90", "#8ea5b8", "#4c6378", "#a9b9c5"],
      roofs: ["#565f68", "#484f57", "#6a727a"],
    },
    lon: {
      stone: ["#c8bfb0", "#a9a59e", "#d8cfbe", "#938b80"],
      glass: ["#648097", "#92a8b8", "#4f687c", "#aabac4"],
      roofs: ["#58626c", "#4c545d", "#6d757d"],
    },
    ber: {
      stone: ["#c9c0b2", "#a8a59f", "#d9d0c0", "#928d85"],
      glass: ["#6b869b", "#9bb0be", "#557086", "#b3c1ca"],
      roofs: ["#59616a", "#4e555d", "#6c737b"],
    },
    fra: {
      stone: ["#c5c0b8", "#a5a5a3", "#d5d0c7", "#8e8e8c"],
      glass: ["#66859d", "#97afc1", "#4f6e88", "#afc0cb"],
      roofs: ["#555e67", "#474f57", "#687078"],
    },
    tyo: {
      stone: ["#d3d0ca", "#b7b5b1", "#e0ddd6", "#9d9b98"],
      glass: ["#648198", "#91acbf", "#4b677f", "#a9bcc9"],
      roofs: ["#5d656d", "#4f565d", "#70777e"],
    },
    sin: {
      stone: ["#d1cfc6", "#b8b6ad", "#dfdbd0", "#a4a29b"],
      glass: ["#5b8da0", "#88b8c4", "#447386", "#a7cbd2"],
      roofs: ["#4f5b62", "#424d54", "#647078"],
    },
    syd: {
      stone: ["#d8c8ad", "#c4b394", "#e6d8be", "#af9d7e"],
      glass: ["#5f8197", "#8da9ba", "#48697f", "#a6bac5"],
      roofs: ["#60666a", "#52585c", "#747a7e"],
    },
    sao: {
      stone: ["#d0c3b2", "#b9aa99", "#dfd2c0", "#a59685"],
      glass: ["#658299", "#93aebe", "#4e6a80", "#adbec7"],
      roofs: ["#5c6164", "#4e5356", "#707579"],
    },
    bom: {
      stone: ["#d6c2a7", "#bfa88a", "#e3d2b8", "#aa9276"],
      glass: ["#668095", "#91a8b8", "#4f687d", "#abbac4"],
      roofs: ["#625f58", "#544f48", "#756f66"],
    },
  };
  const fallback = {
    stone: ["#ddc7a9", "#b4b3ae", "#e7ddc9", "#b59078", "#cbbaa0"],
    glass: ["#7695ae", "#9eb0bc", "#53738f", "#8997a1", "#b1bdc3"],
    roofs: ["#aaa69e", "#848991", "#717b87"],
  };
  const paletteSet = palettes[city] ?? fallback;
  const dense = city === "par" || city === "nyc" || city === "lon" || city === "fra";

  for (const [height, base, rings] of data.buildings) {
    const outer = rings[0];
    const [x, z] = outer;
    const seed = Math.abs(x * 31 + z * 17);
    // OpenMapTiles defaults to five metres when the source has no height.
    const fallbackHeight = (dense ? 18 : 11) + (seed % 16);
    const top = height === 5 && !base ? fallbackHeight : height;
    if (top <= base) continue;
    const tall = top > 45;
    const facade = (tall ? paletteSet.glass : paletteSet.stone)[seed % 5];
    const roof = paletteSet.roofs[seed % paletteSet.roofs.length];
    polygon(rings, top, base, facade, roof);

    // Couronnes et antennes pour casser la ligne des toits plats.
    if (top > 24 && outer.length >= 8) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, sumX = 0, sumZ = 0;
      const vertices = outer.length / 2;
      for (let i = 0; i < outer.length; i += 2) {
        minX = Math.min(minX, outer[i]);
        maxX = Math.max(maxX, outer[i]);
        minZ = Math.min(minZ, outer[i + 1]);
        maxZ = Math.max(maxZ, outer[i + 1]);
        sumX += outer[i];
        sumZ += outer[i + 1];
      }
      const width = maxX - minX;
      const depth = maxZ - minZ;
      if (width > 9 && depth > 9) {
        const cx = sumX / vertices;
        const cz = sumZ / vertices;
        const w = Math.min(width, depth) * (0.34 + (seed % 4) * 0.04);
        const d = w * (0.7 + (seed % 3) * 0.12);
        const extra = 2.2 + (seed % 6) * 0.8;
        polygon(
          [[cx - w / 2, cz - d / 2, cx + w / 2, cz - d / 2, cx + w / 2, cz + d / 2, cx - w / 2, cz + d / 2]],
          top + extra,
          top,
          facade,
          roof,
        );
        if (top > 80) {
          const aw = 1.2;
          polygon(
            [[cx - aw / 2, cz - aw / 2, cx + aw / 2, cz - aw / 2, cx + aw / 2, cz + aw / 2, cx - aw / 2, cz + aw / 2]],
            top + extra + 10 + (seed % 8),
            top + extra,
            "#737b83",
            "#5c646c",
          );
        }
      }
    }
  }

  // Couronne urbaine procédurale autour de l'extrait OSM : elle prolonge la
  // ville jusqu'à la brume et masque la coupure des tuiles.
  const random = seeded(city);
  const half = 935;
  for (let gx = -1680; gx <= 1680; gx += 64) {
    for (let gz = -1680; gz <= 1680; gz += 64) {
      const edge = Math.max(Math.abs(gx), Math.abs(gz));
      if (edge < half + 34 || edge > 1680) continue;
      if (random() < 0.4) continue;
      const x = gx + (random() - 0.5) * 24;
      const z = gz + (random() - 0.5) * 24;
      const w = 22 + random() * 26;
      const d = 20 + random() * 24;
      const h = 9 + random() * (edge > 1240 ? 40 : 26) + (random() > 0.92 ? 24 : 0);
      const stone = paletteSet.stone[Math.floor(random() * paletteSet.stone.length)];
      const glass = paletteSet.glass[Math.floor(random() * paletteSet.glass.length)];
      const roof = paletteSet.roofs[Math.floor(random() * paletteSet.roofs.length)];
      polygon(
        [[x - w / 2, z - d / 2, x + w / 2, z - d / 2, x + w / 2, z + d / 2, x - w / 2, z + d / 2]],
        h,
        0,
        h > 42 ? glass : stone,
        roof,
      );
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.uNight = { value: night };
    shader.vertexShader = "varying vec2 facade;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\n facade = uv;"
    );
    shader.fragmentShader = "uniform float uNight;\nvarying vec2 facade;\n" + shader.fragmentShader.replace(
      "#include <color_fragment>", `
        #include <color_fragment>
        float vigGlow = 0.;
        if (facade.y > 0.) {
          bool tower = vColor.b > vColor.r;
          vec2 cells = facade / (tower ? vec2(1.65, 3.8) : vec2(3.3, 3.25));
          vec2 edge = abs(fract(cells) - .5);
          vec2 size = tower ? vec2(.46,.41) : vec2(.225,.32);
          vec2 aa = max(fwidth(cells), vec2(.01));
          vec2 pane = 1. - smoothstep(size-aa*.5, size+aa*.5, edge);
          float variation = fract(sin(dot(floor(cells),vec2(31.1,17.9))) * 7458.);
          vec3 reflection = mix(vec3(.028,.047,.073), vec3(.33,.53,.70), smoothstep(0.,145.,facade.y));
          vec3 windowColor = reflection * (.55 + variation*.72);
          float frame = smoothstep(.01,.035,abs(fract(cells.x)-.5));
          windowColor += .13 * (1. - frame);
          windowColor *= .68 + .32 * fract(cells.y);
          float litPick = step(1. - uNight * .55, variation);
          vec3 litWindow = mix(vec3(1.,.63,.32), vec3(1.,.88,.68), fract(variation * 17.));
          windowColor = mix(windowColor, litWindow * 1.12, litPick * uNight);
          if (variation > .946) windowColor = vec3(.97,.62,.29);
          float coverage = mix(pane.x*pane.y,tower ? .74 : .29,smoothstep(.25,.85,max(aa.x,aa.y)));
          diffuseColor.rgb = mix(diffuseColor.rgb,windowColor,coverage);
          vigGlow = litPick * coverage * uNight * (.34 + .5 * fract(variation * 7.));
          float detail = 1. - smoothstep(.04,.18,aa.y);
          if (!tower) {
            float sill = smoothstep(.29,.31,edge.y)*(1.-smoothstep(.32,.36,edge.y));
            diffuseColor.rgb += detail * .19 * sill * (1.-smoothstep(.25,.3,edge.x));
            diffuseColor.rgb *= 1. - detail * .22 * smoothstep(.458,.49,edge.y);
            if (facade.y < 3.15) {
              vec3 storefront = mix(vec3(.045,.085,.12),vec3(.25,.29,.31),fract(cells.y));
              diffuseColor.rgb = mix(storefront,diffuseColor.rgb,smoothstep(.39,.44,max(edge.x,edge.y)));
              vigGlow += fract(cells.y) * coverage * uNight * .35;
            }
          }
          diffuseColor.rgb *= .63 + .37 * smoothstep(0.,20.,facade.y);
        }
      `
    ).replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n        totalEmissiveRadiance += vec3(1., .72, .4) * vigGlow;"
    );
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// Decorative planting along the selected boulevard, rendered in one draw call.
export function streetTrees(data: District) {
  const [x,z,u,v] = data.street;
  const length = Math.hypot(u-x,v-z);
  const dx = (u-x)/length, dz = (v-z)/length;
  const width = data.roads.find(road => road[2] === u && road[3] === v)?.[4] ?? 12;
  const count = Math.floor(length / 14);
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshLambertMaterial(), count * 8);
  const transform = new THREE.Object3D();
  let index = 0;
  for (let i = 0; i < count; i++) {
    for (const side of [-1, 1]) {
      const offset = (width / 2 + .72) * side;
      const px = x + (i*14+6)*dx + dz*offset;
      const pz = z + (i*14+6)*dz - dx*offset;
      for (let k = 0; k < 4; k++) {
        const phase = i * 5 + k * 2 + side;
        const radius = 1.36 + Math.sin(phase)*.2;
        if (k === 0) {
          transform.position.set(px,2,pz);
          transform.scale.set(.19,2.6,.19);
        } else {
          transform.position.set(px+Math.cos(phase)*.85,3.7+k*.55,pz+Math.sin(phase)*.85);
          transform.scale.set(radius,1.85,radius);
        }
        transform.updateMatrix();
        trees.setMatrixAt(index,transform.matrix);
        trees.setColorAt(index++,new THREE.Color(["#70533b","#47683a","#698448","#799346"][k]));
      }
    }
  }
  trees.castShadow = trees.receiveShadow = true;
  return trees;
}
