import * as THREE from 'three';

export type PreviewStage = 'young' | 'growing' | 'mature';
export interface GardenScene {
  dispose(): void;
  setPreviewStage(stage: PreviewStage): void;
  setReducedMotion(value: boolean): void;
  resetView(): void;
}

/** Visual study only. The three silhouettes are art-direction previews, not a growth model. */
export function createGardenScene(
  canvas: HTMLCanvasElement,
  options: { onReady?: () => void } = {},
): GardenScene {
  let seed = 24681357;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const between = (a: number, b: number) => a + random() * (b - a);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#cdd8be', 0.018);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
  renderer.setClearColor('#e5e7c9');
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 180);
  scene.add(new THREE.HemisphereLight('#e5ecd1', '#536d5a', 1.7));
  const sun = new THREE.DirectionalLight('#fff0cf', 1.65);
  sun.position.set(-7, 12, 6);
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#b8c7d2', 0.5);
  fill.position.set(9, 5, -10);
  scene.add(fill);

  const textures: THREE.Texture[] = [];
  const makeTexture = (size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void) => {
    const source = document.createElement('canvas');
    source.width = source.height = size;
    const context = source.getContext('2d');
    if (!context) throw new Error('No se pudo preparar la textura del jardín.');
    draw(context, size);
    const texture = new THREE.CanvasTexture(source);
    texture.colorSpace = THREE.SRGBColorSpace;
    textures.push(texture);
    return texture;
  };

  // The sky is a quiet painted wash, with broad clouds rather than a photorealistic dome.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(110, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { zenith: { value: new THREE.Color('#a9c2b5') }, horizon: { value: new THREE.Color('#f1e6bf') } },
    vertexShader: 'varying vec3 vDirection; void main(){vDirection=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vDirection; uniform vec3 zenith; uniform vec3 horizon;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
      void main(){vec3 d=normalize(vDirection);float h=smoothstep(-.03,.68,d.y);vec3 col=mix(horizon,zenith,h);
      float n=noise(d.xz*7.+d.y*9.)*.65+noise(d.xz*15.)*.35;
      float cloud=smoothstep(.46,.76,n)*smoothstep(.02,.35,d.y);
      col=mix(col,vec3(.96,.945,.84),cloud*.43);gl_FragColor=vec4(col,1.);}`,
  }));
  scene.add(sky);

  const groundHeight = (x: number, z: number) => Math.sin(x * 0.16 + z * 0.09) * 0.17 + Math.sin(z * 0.17) * 0.12;
  const groundGeometry = new THREE.PlaneGeometry(150, 150, 90, 90);
  groundGeometry.rotateX(-Math.PI / 2);
  const groundPositions = groundGeometry.attributes.position;
  const groundColors = new Float32Array(groundPositions.count * 3);
  const shade = new THREE.Color();
  for (let i = 0; i < groundPositions.count; i++) {
    const x = groundPositions.getX(i), z = groundPositions.getZ(i);
    groundPositions.setY(i, groundHeight(x, z) - 0.025);
    shade.setHSL(0.25 + between(-0.025, 0.025), 0.25 + random() * 0.1, 0.22 + random() * 0.1);
    shade.toArray(groundColors, i * 3);
  }
  groundGeometry.setAttribute('color', new THREE.BufferAttribute(groundColors, 3));
  groundGeometry.computeVertexNormals();
  scene.add(new THREE.Mesh(groundGeometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));

  // Layered irregular ridges, each lighter with distance.
  const hillColors = ['#91a79a', '#9db3a6', '#b7c7b6', '#cbd1b7'];
  for (let layer = 3; layer >= 0; layer--) {
    const points: number[] = [];
    const indices: number[] = [];
    const z = -28 - layer * 12;
    for (let i = 0; i <= 80; i++) {
      const x = -100 + i * 2.5;
      const y = 3.8 + layer * 0.7 + Math.sin(x * 0.052 + layer * 2.1) * 2.1 + Math.sin(x * 0.13 + layer) * 0.65;
      points.push(x, -3, z, x, y, z);
      if (i < 80) { const k = i * 2; indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: hillColors[layer], side: THREE.DoubleSide, fog: true })));
  }

  const washTexture = makeTexture(128, (ctx, size) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, 5, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.6, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  });
  const patchGeometry = new THREE.PlaneGeometry(1, 1);
  patchGeometry.rotateX(-Math.PI / 2);
  const patches = new THREE.InstancedMesh(patchGeometry, new THREE.MeshBasicMaterial({ map: washTexture, transparent: true, depthWrite: false, opacity: 0.35, polygonOffset: true, polygonOffsetFactor: -1 }), 100);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 100; i++) {
    const x = between(-35, 35), z = between(-35, 20);
    dummy.position.set(x, groundHeight(x, z) + 0.025, z);
    dummy.scale.set(between(3, 8), 1, between(2, 6)); dummy.rotation.y = random() * Math.PI;
    dummy.updateMatrix(); patches.setMatrixAt(i, dummy.matrix);
    patches.setColorAt(i, new THREE.Color(['#c6c17d', '#94a56a', '#b4b58c', '#748b78'][i % 4]));
  }
  scene.add(patches);

  // A meandering sandy footpath disappears into the open garden.
  const pathCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(4.5, 0, 15), new THREE.Vector3(4.1, 0, 6), new THREE.Vector3(3.8, 0, 0),
    new THREE.Vector3(6.2, 0, -7), new THREE.Vector3(1.5, 0, -15), new THREE.Vector3(-1, 0, -32),
  ]);
  const pathVertices: number[] = [], pathIndices: number[] = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90, p = pathCurve.getPoint(t), tangent = pathCurve.getTangent(t);
    const width = THREE.MathUtils.lerp(1.1, 0.32, t);
    for (const direction of [-1, 1]) {
      const x = p.x + tangent.z * width * direction, z = p.z - tangent.x * width * direction;
      pathVertices.push(x, groundHeight(x, z) + 0.045, z);
    }
    if (i < 90) { const k = i * 2; pathIndices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const pathGeometry = new THREE.BufferGeometry();
  pathGeometry.setAttribute('position', new THREE.Float32BufferAttribute(pathVertices, 3)); pathGeometry.setIndex(pathIndices); pathGeometry.computeVertexNormals();
  scene.add(new THREE.Mesh(pathGeometry, new THREE.MeshStandardMaterial({ color: '#c6b99a', roughness: 1, side: THREE.DoubleSide })));
  const distanceFromPath = (x: number, z: number) => {
    let d = 100;
    for (let k = 0; k < 30; k++) { const p = pathCurve.getPoint(k / 29); d = Math.min(d, Math.hypot(p.x - x, p.z - z)); }
    return d;
  };

  const windTime = { value: 0 };
  const grassGeometry = new THREE.BufferGeometry();
  grassGeometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.045, 0, 0, 0.045, 0, 0, -0.022, 0.26, 0.015, 0.022, 0.26, 0.015, 0.055, 0.52, 0.045], 3));
  grassGeometry.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]); grassGeometry.computeVertexNormals();
  const grassMaterial = new THREE.MeshStandardMaterial({ color: '#9ba971', roughness: 1, side: THREE.DoubleSide });
  grassMaterial.onBeforeCompile = shader => {
    shader.uniforms.uWindTime = windTime;
    shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.x += sin(uWindTime * .75 + instanceMatrix[3].x * .7 + instanceMatrix[3].z * .4) * position.y * position.y * .26;`);
  };
  const grass = new THREE.InstancedMesh(grassGeometry, grassMaterial, 7800);
  let bladeCount = 0;
  for (let i = 0; i < 10000 && bladeCount < 7800; i++) {
    const x = between(-27, 27), z = between(-28, 14);
    if (distanceFromPath(x, z) < 1.02 || Math.hypot(x, z) < 0.85) continue;
    dummy.position.set(x, groundHeight(x, z), z); dummy.rotation.set(0, random() * Math.PI * 2, between(-0.15, 0.15));
    const h = between(0.45, 1.45); dummy.scale.set(between(0.7, 1.6), h, 1);
    dummy.updateMatrix(); grass.setMatrixAt(bladeCount, dummy.matrix);
    shade.setHSL(between(0.22, 0.3), between(0.23, 0.4), between(0.24, 0.43)); grass.setColorAt(bladeCount++, shade);
  }
  grass.count = bladeCount; grass.instanceMatrix.needsUpdate = true; scene.add(grass);

  const flowerTexture = makeTexture(64, (ctx, s) => {
    ctx.translate(s / 2, s / 2); ctx.fillStyle = '#fff';
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 2 / 5;
      ctx.beginPath(); ctx.ellipse(Math.cos(angle) * 10, Math.sin(angle) * 10, 11, 7, angle, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#c7a55a'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
  });
  const flowerGeometry = new THREE.PlaneGeometry(0.26, 0.26);
  const flowerMaterial = new THREE.MeshBasicMaterial({ map: flowerTexture, transparent: true, alphaTest: 0.15, side: THREE.DoubleSide, fog: true });
  const flowers = new THREE.InstancedMesh(flowerGeometry, flowerMaterial, 1250);
  const flowerColors = ['#e6d9a0', '#f0d8b4', '#b8bfd1', '#bac6dd', '#dab8b6', '#e8e4c5'];
  let flowerCount = 0;
  for (let i = 0; i < 2000 && flowerCount < 1250; i++) {
    const x = between(-18, 18), z = between(-16, 12);
    const patch = Math.sin(x * 0.7) * Math.cos(z * 0.55);
    if (patch < -0.05 || distanceFromPath(x, z) < 1.1 || Math.hypot(x, z) < 1.25) continue;
    dummy.position.set(x, groundHeight(x, z) + between(0.16, 0.48), z); dummy.rotation.set(-0.2, random() * Math.PI * 2, between(-0.4, 0.4));
    dummy.scale.setScalar(between(0.5, 1.25)); dummy.updateMatrix(); flowers.setMatrixAt(flowerCount, dummy.matrix);
    flowers.setColorAt(flowerCount++, new THREE.Color(flowerColors[Math.floor(random() * flowerColors.length)]));
  }
  flowers.count = flowerCount; scene.add(flowers);

  const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
  const rockMaterial = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
  const rocks = new THREE.InstancedMesh(rockGeometry, rockMaterial, 65);
  for (let i = 0; i < 65; i++) {
    const p = pathCurve.getPoint(between(0.01, 0.95)); const side = random() > 0.5 ? 1 : -1;
    const x = p.x + side * between(1.2, 1.6), z = p.z + between(-0.5, 0.5);
    dummy.position.set(x, groundHeight(x, z) + 0.03, z); dummy.rotation.set(random(), random(), random());
    dummy.scale.set(between(0.13, 0.32), between(0.1, 0.2), between(0.1, 0.28)); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
    rocks.setColorAt(i, new THREE.Color(['#a69e88', '#bbb49d', '#8d9683'][i % 3]));
  }
  scene.add(rocks);

  // Soft translucent pools ground the tree without costly real-time shadow maps.
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: washTexture, color: '#435b48', transparent: true, opacity: 0.34, depthWrite: false });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), shadowMaterial);
  shadow.rotation.x = -Math.PI / 2; shadow.rotation.z = -0.4; shadow.position.set(0.5, 0.055, 0.2); scene.add(shadow);

  const tree = new THREE.Group();
  tree.position.y = groundHeight(0, 0); scene.add(tree);
  const bark = new THREE.MeshStandardMaterial({ color: '#8f7654', roughness: 1 });
  const barkLight = new THREE.MeshStandardMaterial({ color: '#a38a62', roughness: 1 });
  const branch = (coordinates: number[][], radius: number, endRadius: number, material = bark) => {
    const curve = new THREE.CatmullRomCurve3(coordinates.map(p => new THREE.Vector3(p[0], p[1], p[2])));
    const geometry = new THREE.TubeGeometry(curve, Math.max(10, coordinates.length * 5), radius, 7, false);
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const segment = Math.floor(i / 8), t = segment / (geometry.parameters.tubularSegments);
      const center = curve.getPointAt(t), r = THREE.MathUtils.lerp(1, endRadius / radius, t);
      positions.setXYZ(i, center.x + (positions.getX(i) - center.x) * r, center.y + (positions.getY(i) - center.y) * r, center.z + (positions.getZ(i) - center.z) * r);
    }
    geometry.computeVertexNormals(); tree.add(new THREE.Mesh(geometry, material));
  };
  branch([[0, 0, 0], [-0.15, 0.8, 0.06], [0.05, 1.8, -0.05], [-0.15, 2.6, 0.05], [0.15, 3.4, 0], [0.36, 4.5, -0.1], [0.12, 5.5, 0.05]], 0.24, 0.045);
  const tips: THREE.Vector3[] = [];
  const limbs = [
    [[0, 1.8, 0], [-0.65, 2.5, 0.1], [-1.5, 3.1, 0.2], [-2.5, 3.5, 0.35]],
    [[-0.1, 2.3, 0], [0.7, 2.8, 0.15], [1.5, 3.1, 0.3], [2.6, 3.6, 0.15]],
    [[0, 2.7, 0], [-0.6, 3.3, 0.6], [-1, 4, 1.2], [-1.7, 4.35, 1.6]],
    [[0.05, 2.7, 0], [0.4, 3.2, -0.6], [1, 3.7, -1.25], [1.8, 4.1, -1.65]],
    [[0.12, 3.3, 0], [-0.5, 4, -0.3], [-1.05, 4.8, -0.7], [-1.6, 5.1, -0.85]],
    [[0.3, 4, 0], [1, 4.4, 0.25], [1.65, 4.8, 0.8], [2, 5.15, 1]],
    [[0.2, 4.5, -0.1], [-0.2, 5, 0.2], [-0.5, 5.7, 0.3], [-0.7, 6, 0.35]],
    [[0.3, 4.5, 0], [0.75, 5, -0.4], [1, 5.7, -0.65]],
  ];
  limbs.forEach((limb, i) => {
    branch(limb, i < 4 ? 0.13 : 0.085, 0.025, i % 3 === 0 ? barkLight : bark);
    const tip = limb[limb.length - 1]; tips.push(new THREE.Vector3(...tip as [number, number, number]));
    for (let j = 0; j < 3; j++) {
      const start = limb[Math.min(2, limb.length - 2)];
      const end = [tip[0] + between(-0.7, 0.7), tip[1] + between(0.3, 1), tip[2] + between(-0.65, 0.65)];
      branch([start, [(start[0] + end[0]) / 2, end[1] - 0.25, (start[2] + end[2]) / 2], end], 0.045, 0.008);
      tips.push(new THREE.Vector3(...end as [number, number, number]));
    }
  });
  // Root flares are visible where the tree meets the clearing.
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4;
    branch([[0, 0.38, 0], [Math.cos(a) * 0.27, 0.08, Math.sin(a) * 0.27], [Math.cos(a) * 0.7, 0.02, Math.sin(a) * 0.7]], 0.09, 0.015);
  }

  const leafTexture = makeTexture(128, (ctx, s) => {
    for (let i = 0; i < 90; i++) {
      const a = random() * Math.PI * 2, r = Math.sqrt(random()) * s * 0.37;
      ctx.fillStyle = `rgba(255,255,255,${between(0.25, 0.7)})`;
      ctx.beginPath(); ctx.ellipse(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r, between(5, 13), between(2, 6), random() * Math.PI, 0, Math.PI * 2); ctx.fill();
    }
  });
  const foliagePaint = makeTexture(256, (ctx, s) => {
    ctx.fillStyle = '#b8c49e'; ctx.fillRect(0, 0, s, s);
    // Broad overlapping daubs break up the solid crowns, followed by short leaf-shaped strokes.
    for (let i = 0; i < 210; i++) {
      ctx.globalAlpha = between(0.08, 0.24);
      ctx.fillStyle = ['#607c61', '#d5ce9c', '#839c74', '#d8d7b0', '#9caf8b'][i % 5];
      ctx.beginPath(); ctx.ellipse(random() * s, random() * s, between(8, 38), between(3, 18), between(-0.8, 0.8), 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 480; i++) {
      ctx.globalAlpha = between(0.1, 0.32);
      ctx.fillStyle = i % 3 ? '#d1d4ac' : '#56725a';
      ctx.beginPath(); ctx.ellipse(random() * s, random() * s, between(2, 8), between(1, 3), random() * Math.PI, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
  const foliageGeometry = new THREE.IcosahedronGeometry(1, 2);
  const crownVertices = foliageGeometry.attributes.position;
  for (let i = 0; i < crownVertices.count; i++) {
    const x = crownVertices.getX(i), y = crownVertices.getY(i), z = crownVertices.getZ(i);
    const r = 1 + Math.sin(x * 11 + y * 7) * Math.cos(z * 9 + y * 6) * 0.065;
    crownVertices.setXYZ(i, x * r, y * r, z * r);
  }
  foliageGeometry.computeVertexNormals();
  const foliageMaterial = new THREE.MeshStandardMaterial({ map: foliagePaint, roughness: 1, flatShading: false });
  const foliage = new THREE.InstancedMesh(foliageGeometry, foliageMaterial, tips.length * 5);
  const leafyPlanes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 0.75), new THREE.MeshStandardMaterial({ map: leafTexture, alphaTest: 0.2, transparent: false, side: THREE.DoubleSide, roughness: 1 }), tips.length * 9);
  let leafIndex = 0, planeIndex = 0;
  for (const tip of tips) {
    for (let i = 0; i < 5; i++) {
      dummy.position.copy(tip).add(new THREE.Vector3(between(-0.55, 0.55), between(-0.1, 0.5), between(-0.5, 0.5)));
      dummy.rotation.set(random(), random(), random());
      dummy.scale.set(between(0.45, 0.85), between(0.3, 0.6), between(0.45, 0.8));
      dummy.updateMatrix(); foliage.setMatrixAt(leafIndex, dummy.matrix);
      shade.setHSL(between(0.22, 0.29), between(0.31, 0.46), between(0.22, 0.36)); foliage.setColorAt(leafIndex++, shade);
    }
    for (let i = 0; i < 9; i++) {
      dummy.position.copy(tip).add(new THREE.Vector3(between(-0.95, 0.95), between(-0.35, 0.8), between(-0.85, 0.85)));
      dummy.rotation.set(between(-0.6, 0.6), random() * Math.PI * 2, between(-0.9, 0.9)); dummy.scale.setScalar(between(0.6, 1.1));
      dummy.updateMatrix(); leafyPlanes.setMatrixAt(planeIndex, dummy.matrix);
      shade.setHSL(between(0.21, 0.29), between(0.3, 0.45), between(0.28, 0.43)); leafyPlanes.setColorAt(planeIndex++, shade);
    }
  }
  tree.add(foliage, leafyPlanes);

  // A few distant trees give the clearing a botanical-garden scale without enclosing it.
  const distantTrunkGeometry = new THREE.CylinderGeometry(0.09, 0.16, 2.5, 5);
  const distantTrunkMaterial = new THREE.MeshStandardMaterial({ color: '#8e8a6d', roughness: 1 });
  const distantFoliageMaterial = new THREE.MeshStandardMaterial({ color: '#899b7f', roughness: 1 });
  for (const [x, z, size] of [[-12, -16, 1.1], [11, -22, 1.4], [-20, -26, 1.7], [20, -29, 1.3], [-7, -31, 1.1]]) {
    const g = new THREE.Group(); g.position.set(x, groundHeight(x, z), z); g.scale.setScalar(size);
    const trunk = new THREE.Mesh(distantTrunkGeometry, distantTrunkMaterial); trunk.position.y = 1.2; g.add(trunk);
    for (let i = 0; i < 5; i++) {
      const crown = new THREE.Mesh(foliageGeometry, distantFoliageMaterial);
      crown.position.set(between(-1.2, 1.2), between(2.3, 3.5), between(-0.7, 0.7)); crown.scale.set(between(1, 1.6), between(0.7, 1.2), between(0.8, 1.4)); g.add(crown);
    }
    scene.add(g);
  }

  const motesCount = 45;
  const motePositions = new Float32Array(motesCount * 3);
  for (let i = 0; i < motesCount; i++) { motePositions[i * 3] = between(-8, 8); motePositions[i * 3 + 1] = between(0.5, 7); motePositions[i * 3 + 2] = between(-7, 8); }
  const moteGeometry = new THREE.BufferGeometry(); moteGeometry.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const motes = new THREE.Points(moteGeometry, new THREE.PointsMaterial({ color: '#fff3bf', size: 0.035, transparent: true, opacity: 0.65, depthWrite: false })); scene.add(motes);

  let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let disposed = false, frame = 0, width = 0, height = 0;
  let angle = 0.1, targetAngle = 0.1, elevation = 0, targetElevation = 0;
  let distance = 16.5, targetDistance = 16.5;
  let pointer: { id: number; x: number; y: number } | null = null;
  let stageScale = 0.88, currentScale = 0.88;
  tree.scale.setScalar(currentScale);
  const resize = () => {
    const rect = canvas.getBoundingClientRect(); width = Math.max(1, rect.width); height = Math.max(1, rect.height);
    const mobile = width < 700;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.7));
    renderer.setSize(width, height, false); camera.aspect = width / height;
    camera.fov = mobile ? 47 : 41; camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize); observer.observe(canvas); resize();
  const pointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY }; canvas.setPointerCapture(event.pointerId);
  };
  const pointerMove = (event: PointerEvent) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    targetAngle = THREE.MathUtils.clamp(targetAngle - (event.clientX - pointer.x) * 0.003, -0.48, 0.6);
    targetElevation = THREE.MathUtils.clamp(targetElevation + (event.clientY - pointer.y) * 0.003, -0.2, 0.3);
    pointer.x = event.clientX; pointer.y = event.clientY;
  };
  const pointerUp = (event: PointerEvent) => {
    if (pointer?.id !== event.pointerId) return;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    pointer = null;
  };
  const wheel = (event: WheelEvent) => { event.preventDefault(); targetDistance = THREE.MathUtils.clamp(targetDistance + event.deltaY * 0.008, 13, 21); };
  canvas.addEventListener('pointerdown', pointerDown); canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp); canvas.addEventListener('pointercancel', pointerUp); canvas.addEventListener('wheel', wheel, { passive: false });
  const started = performance.now(); let last = started;
  let frameSample = 0, sampleFrames = 0, resolutionAdjusted = false;
  const render = (now: number) => {
    if (disposed) return;
    frame = requestAnimationFrame(render);
    if (document.hidden) { last = now; return; }
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (dt < 0.002) return;
    const blend = reducedMotion ? 1 : 1 - Math.exp(-dt * 6);
    angle = THREE.MathUtils.lerp(angle, targetAngle, blend); elevation = THREE.MathUtils.lerp(elevation, targetElevation, blend);
    distance = THREE.MathUtils.lerp(distance, targetDistance, blend); currentScale = THREE.MathUtils.lerp(currentScale, stageScale, blend);
    tree.scale.setScalar(currentScale);
    const mobile = width < 700;
    const targetX = 0.1;
    const targetY = mobile ? 2.9 : 2.6;
    const framingDistance = distance * (mobile ? 1.28 : 1);
    camera.position.set(targetX + Math.sin(angle) * framingDistance, 5.4 + elevation * 8, Math.cos(angle) * framingDistance);
    camera.lookAt(targetX, targetY, 0);
    if (!reducedMotion) { windTime.value += dt; motes.rotation.y = Math.sin((now - started) / 20000) * 0.12; tree.rotation.z = Math.sin((now - started) / 3500) * 0.0025; }
    else tree.rotation.z = 0;
    renderer.render(scene, camera);
    if (sampleFrames < 120 && now - started > 1500) { frameSample += dt; sampleFrames++; }
    if (sampleFrames === 120 && !resolutionAdjusted) {
      resolutionAdjusted = true;
      if (frameSample / sampleFrames > 0.028) { renderer.setPixelRatio(1); renderer.setSize(width, height, false); }
    }
  };
  frame = requestAnimationFrame(render);
  options.onReady?.();

  return {
    setPreviewStage(stage) { stageScale = { young: 0.48, growing: 0.75, mature: 1 }[stage]; },
    setReducedMotion(value) { reducedMotion = value; },
    resetView() { targetAngle = 0.1; targetElevation = 0; targetDistance = 16.5; },
    dispose() {
      disposed = true; cancelAnimationFrame(frame); observer.disconnect();
      canvas.removeEventListener('pointerdown', pointerDown); canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerUp); canvas.removeEventListener('pointercancel', pointerUp); canvas.removeEventListener('wheel', wheel);
      const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
      scene.traverse(object => {
        if (object instanceof THREE.InstancedMesh) object.dispose();
        if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
          geometries.add(object.geometry);
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
        }
      });
      geometries.forEach(geometry => geometry.dispose()); materials.forEach(material => material.dispose()); textures.forEach(texture => texture.dispose()); renderer.dispose();
    },
  };
}
