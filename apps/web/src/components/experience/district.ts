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
export function buildDistrict(data: District, city: string) {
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

  const stone = ["#ddc7a9", "#b4b3ae", "#e7ddc9", "#b59078", "#cbbaa0"];
  const glass = ["#7695ae", "#9eb0bc", "#53738f", "#8997a1", "#b1bdc3"];
  for (const [height, base, rings] of data.buildings) {
    const [x, z] = rings[0];
    const seed = Math.abs(x * 31 + z * 17);
    // OpenMapTiles defaults to five metres when the source has no height.
    const top = height === 5 && !base ? (city === "par" ? 16 : 7) + seed % 12 : height;
    if (top <= base) continue;
    const tall = top > 45;
    const palette = tall ? glass : stone;
    const roof = city === "par" ? "#717b87" : seed % 2 ? "#aaa69e" : "#848991";
    polygon(rings, top, base, palette[seed % palette.length], roof);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec2 facade;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\n facade = uv;"
    );
    shader.fragmentShader = "varying vec2 facade;\n" + shader.fragmentShader.replace(
      "#include <color_fragment>", `
        #include <color_fragment>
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
          if (variation > .946) windowColor = vec3(.97,.62,.29);
          float coverage = mix(pane.x*pane.y,tower ? .74 : .29,smoothstep(.25,.85,max(aa.x,aa.y)));
          diffuseColor.rgb = mix(diffuseColor.rgb,windowColor,coverage);
          float detail = 1. - smoothstep(.04,.18,aa.y);
          if (!tower) {
            float sill = smoothstep(.29,.31,edge.y)*(1.-smoothstep(.32,.36,edge.y));
            diffuseColor.rgb += detail * .19 * sill * (1.-smoothstep(.25,.3,edge.x));
            diffuseColor.rgb *= 1. - detail * .22 * smoothstep(.458,.49,edge.y);
            if (facade.y < 3.15) {
              vec3 storefront = mix(vec3(.045,.085,.12),vec3(.25,.29,.31),fract(cells.y));
              diffuseColor.rgb = mix(storefront,diffuseColor.rgb,smoothstep(.39,.44,max(edge.x,edge.y)));
            }
          }
          diffuseColor.rgb *= .63 + .37 * smoothstep(0.,20.,facade.y);
        }
      `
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
