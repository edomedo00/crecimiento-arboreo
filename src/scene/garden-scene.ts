import * as THREE from 'three';
import { defaultTreeSettings, readTreeSettings, type TreeSettings } from './tree-settings';
import { createColonizedTree, type TreeStats } from './colonized-tree';
import { DEFAULT_CAMERA_DISTANCE, wheelZoomDistance } from './camera-controls';
import { forestPalette } from './forest-palette';
import { createForestEnvironment } from './forest-environment';
import { createMushrooms, nearMushroomPatch } from './mushrooms';

export interface GardenScene {
  dispose(): void;
  setGrowth(progress: number): void;
  getTreeStats(): TreeStats;
  setTreeSettings(settings: TreeSettings): void;
  setReducedMotion(value: boolean): void;
  resetView(): void;
}

/** Seeded Space Colonization with a replayable growth history and a separate landscape. */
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
  scene.fog = new THREE.FogExp2(forestPalette.mist, 0.025);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
  renderer.setClearColor(forestPalette.sky);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 180);
  scene.add(new THREE.HemisphereLight('#b7c4a0', '#293b20', 2.2));
  const sun = new THREE.DirectionalLight('#deddb3', 2.25);
  sun.position.set(-7, 12, 6);
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#91ab87', 0.85);
  fill.position.set(9, 5, -10);
  scene.add(fill);
  // A soft pool of canopy light keeps the edited tree readable without lighting the whole forest.
  const clearingLight = new THREE.SpotLight('#d7d9aa', 260, 19, 0.62, 1, 2);
  clearingLight.position.set(2, 9, 6);
  clearingLight.target.position.set(0, 2.2, 0);
  scene.add(clearingLight, clearingLight.target);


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
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { zenith: { value: new THREE.Color(forestPalette.sky) }, horizon: { value: new THREE.Color(forestPalette.mist) } },
    vertexShader: 'varying vec3 vDirection; void main(){vDirection=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vDirection; uniform vec3 zenith; uniform vec3 horizon;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
      void main(){vec3 d=normalize(vDirection);float h=smoothstep(-.03,.68,d.y);vec3 col=mix(horizon,zenith,h);
      float n=noise(d.xz*7.+d.y*9.)*.65+noise(d.xz*15.)*.35;
      float cloud=smoothstep(.46,.76,n)*smoothstep(.02,.35,d.y);
      col=mix(col,vec3(.023,.048,.032),cloud*.24);gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
      }`,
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
    shade.set(forestPalette.ground).offsetHSL(between(-0.015, 0.015), between(-0.025, 0.025), between(-0.018, 0.018));
    shade.toArray(groundColors, i * 3);
  }
  groundGeometry.setAttribute('color', new THREE.BufferAttribute(groundColors, 3));
  groundGeometry.computeVertexNormals();
  scene.add(new THREE.Mesh(groundGeometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));

  // Layered irregular ridges, each lighter with distance.
  const hillColors = ['#16291e', '#1a3024', '#1e3429', '#20372c'];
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
    patches.setColorAt(i, new THREE.Color(['#293a26', '#263820', '#323b28', '#223325'][i % 4]));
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
  scene.add(new THREE.Mesh(pathGeometry, new THREE.MeshStandardMaterial({ color: '#3b3929', roughness: 1, side: THREE.DoubleSide })));
  const distanceFromPath = (x: number, z: number) => {
    let d = 100;
    for (let k = 0; k < 30; k++) { const p = pathCurve.getPoint(k / 29); d = Math.min(d, Math.hypot(p.x - x, p.z - z)); }
    return d;
  };

  const windTime = { value: 0 };
  const grassGeometry = new THREE.BufferGeometry();
  grassGeometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.045, 0, 0, 0.045, 0, 0, -0.022, 0.26, 0.015, 0.022, 0.26, 0.015, 0.055, 0.52, 0.045], 3));
  grassGeometry.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]); grassGeometry.computeVertexNormals();
  const grassMaterial = new THREE.MeshStandardMaterial({ color: '#485b37', roughness: 1, side: THREE.DoubleSide });
  grassMaterial.onBeforeCompile = shader => {
    shader.uniforms.uWindTime = windTime;
    shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.x += sin(uWindTime * .75 + instanceMatrix[3].x * .7 + instanceMatrix[3].z * .4) * position.y * position.y * .26;`);
  };
  const grass = new THREE.InstancedMesh(grassGeometry, grassMaterial, 4200);
  let bladeCount = 0;
  for (let i = 0; i < 10000 && bladeCount < 4200; i++) {
    const x = between(-27, 27), z = between(-28, 14);
    if (distanceFromPath(x, z) < 1.02 || Math.hypot(x, z) < 2.1 || nearMushroomPatch(x, z, 0.65)) continue;
    dummy.position.set(x, groundHeight(x, z), z); dummy.rotation.set(0, random() * Math.PI * 2, between(-0.15, 0.15));
    const h = between(0.25, 0.65); dummy.scale.set(between(0.7, 1.6), h, 1);
    dummy.updateMatrix(); grass.setMatrixAt(bladeCount, dummy.matrix);
    shade.setHSL(between(0.24, 0.31), between(0.15, 0.28), between(0.2, 0.32)); grass.setColorAt(bladeCount++, shade);
  }
  grass.count = bladeCount; grass.instanceMatrix.needsUpdate = true; scene.add(grass);

  // Low ferns replace the bright meadow flowers beneath the forest canopy.
  const fernPositions: number[] = [];
  for (let f = 0; f < 3; f++) {
    const angle = f * Math.PI * 2 / 3, dx = Math.cos(angle), dz = Math.sin(angle);
    for (let k = 1; k <= 6; k++) {
      const t = k / 7, y = Math.sin(t * Math.PI * 0.7) * 0.55, reach = t * 0.45;
      const width = Math.sin(t * Math.PI) * 0.16;
      for (const side of [-1, 1]) {
        fernPositions.push(dx * reach, y, dz * reach,
          dx * (reach - 0.075) - dz * width * side, y + 0.035, dz * (reach - 0.075) + dx * width * side,
          dx * (reach + 0.07), y + 0.025, dz * (reach + 0.07));
      }
    }
  }
  const fernGeometry = new THREE.BufferGeometry();
  fernGeometry.setAttribute('position', new THREE.Float32BufferAttribute(fernPositions, 3)); fernGeometry.computeVertexNormals();
  const ferns = new THREE.InstancedMesh(fernGeometry, new THREE.MeshStandardMaterial({ color: forestPalette.foliage, side: THREE.DoubleSide, roughness: 1 }), 550);
  let fernCount = 0;
  for (let attempt = 0; attempt < 2000 && fernCount < 550; attempt++) {
    const x = between(-22, 22), z = between(-25, 12);
    if (Math.hypot(x, z) < 2.4 || distanceFromPath(x, z) < 1.15 || nearMushroomPatch(x, z, 0.9)) continue;
    dummy.position.set(x, groundHeight(x, z), z); dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.setScalar(between(0.6, 1.2)); dummy.updateMatrix(); ferns.setMatrixAt(fernCount++, dummy.matrix);
  }
  ferns.count = fernCount; scene.add(ferns);

  const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
  const rockMaterial = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
  const rocks = new THREE.InstancedMesh(rockGeometry, rockMaterial, 65);
  for (let i = 0; i < 65; i++) {
    const p = pathCurve.getPoint(between(0.01, 0.95)); const side = random() > 0.5 ? 1 : -1;
    const x = p.x + side * between(1.2, 1.6), z = p.z + between(-0.5, 0.5);
    dummy.position.set(x, groundHeight(x, z) + 0.03, z); dummy.rotation.set(random(), random(), random());
    dummy.scale.set(between(0.13, 0.32), between(0.1, 0.2), between(0.1, 0.28)); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
    rocks.setColorAt(i, new THREE.Color(['#454936', '#4d503e', '#3d4735'][i % 3]));
  }
  scene.add(rocks);

  // Soft translucent pools ground the tree without costly real-time shadow maps.
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: washTexture, color: '#081410', transparent: true, opacity: 0.34, depthWrite: false });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), shadowMaterial);
  shadow.rotation.x = -Math.PI / 2; shadow.rotation.z = -0.4; shadow.position.set(0.5, 0.055, 0.2); scene.add(shadow);

  let treeSettings: TreeSettings = { ...defaultTreeSettings };
  let growth = 1;
  const colonized = createColonizedTree(treeSettings);
  const tree = colonized.group;
  tree.position.y = groundHeight(0, 0); scene.add(tree);
  scene.add(createForestEnvironment(groundHeight));
  scene.add(createMushrooms(groundHeight));

  // Daylit canopy halos: broad, warm and translucent rather than nocturnal lamps.
  const haloTexture = makeTexture(128, (ctx, size) => {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,252,213,.8)');
    gradient.addColorStop(.18, 'rgba(243,244,183,.48)');
    gradient.addColorStop(.5, 'rgba(224,237,166,.15)');
    gradient.addColorStop(1, 'rgba(224,237,166,0)');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, size, size);
  });
  const halos: THREE.Sprite[] = [];
  const haloPositions = [[-5, 3.6, -4], [5.8, 4.6, -7], [-9, 5.2, -12], [10, 3, -13],
    [-3, 6.5, -10], [1.8, 4.4, -17], [-6, 1.6, -2], [7, 2, -4]];
  for (const [i, position] of haloPositions.entries()) {
    const material = new THREE.SpriteMaterial({ map: haloTexture, color: '#e5edbb', transparent: true,
      opacity: .32, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const halo = new THREE.Sprite(material); halo.name = `daylight-halo-${i}`;
    halo.position.set(position[0], position[1], position[2]);
    halo.scale.setScalar(1.3 + (i % 3) * .45); scene.add(halo); halos.push(halo);
  }

  const motesCount = 30;
  const motePositions = new Float32Array(motesCount * 3);
  for (let i = 0; i < motesCount; i++) { motePositions[i * 3] = between(-8, 8); motePositions[i * 3 + 1] = between(0.5, 7); motePositions[i * 3 + 2] = between(-7, 8); }
  const moteGeometry = new THREE.BufferGeometry(); moteGeometry.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const motes = new THREE.Points(moteGeometry, new THREE.PointsMaterial({ color: '#95a563', size: 0.025, transparent: true, opacity: 0.4, depthWrite: false })); scene.add(motes);

  let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let disposed = false, frame = 0, width = 0, height = 0;
  let angle = 0.1, targetAngle = 0.1, elevation = 0, targetElevation = 0;
  let distance = DEFAULT_CAMERA_DISTANCE, targetDistance = DEFAULT_CAMERA_DISTANCE;
  let focusY = 3.1;
  let pointer: { id: number; x: number; y: number } | null = null;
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
  const wheel = (event: WheelEvent) => { event.preventDefault(); targetDistance = wheelZoomDistance(targetDistance, event.deltaY, event.deltaMode, height); };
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
    distance = THREE.MathUtils.lerp(distance, targetDistance, blend);
    const mobile = width < 700;
    const targetX = 0.1;
    const compactPreview = height < 450;
    const visibleHeight = colonized.getStats().visibleHeight;
    focusY = THREE.MathUtils.lerp(focusY, Math.max(0.3, visibleHeight * 0.48), blend);
    const targetY = focusY;
    const previewHeight = 6.6 * treeSettings.height + treeSettings.leafSize * 0.6;
    const previewWidth = 5.6 * treeSettings.spread + treeSettings.leafSize * 0.6;
    const fittedDistance = Math.max(previewHeight, previewWidth / camera.aspect) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.16;
    const framingDistance = compactPreview ? fittedDistance * distance / DEFAULT_CAMERA_DISTANCE
      : distance * (mobile ? 1.28 : 1) * Math.max(1, treeSettings.height, treeSettings.spread * 0.9);
    const cameraHeight = targetY + framingDistance * 0.17;
    camera.position.set(targetX + Math.sin(angle) * framingDistance, cameraHeight + elevation * 8, Math.cos(angle) * framingDistance);
    camera.lookAt(targetX, targetY, 0);
    if (!reducedMotion) { windTime.value += dt; motes.rotation.y = Math.sin((now - started) / 20000) * 0.12; tree.rotation.z = Math.sin((now - started) / 3500) * 0.0025; }
    else tree.rotation.z = 0;
    for (const [i, halo] of halos.entries()) halo.material.opacity = reducedMotion ? .32 : .29 + Math.sin(windTime.value * .45 + i * 1.7) * .045;
    const shadowScale = THREE.MathUtils.clamp(visibleHeight / (6.6 * treeSettings.height), 0.08, 1);
    shadow.scale.set(shadowScale * treeSettings.spread, shadowScale * treeSettings.spread, 1);
    shadowMaterial.opacity = 0.1 + shadowScale * 0.24;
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
    setGrowth(progress) { growth = Number.isFinite(progress) ? THREE.MathUtils.clamp(progress, 0, 1) : 1; colonized.setGrowth(growth); },
    getTreeStats() { return colonized.getStats(); },
    setTreeSettings(settings) { treeSettings = readTreeSettings(settings); colonized.setSettings(treeSettings); },
    setReducedMotion(value) { reducedMotion = value; },
    resetView() { targetAngle = 0.1; targetElevation = 0; targetDistance = DEFAULT_CAMERA_DISTANCE; },
    dispose() {
      disposed = true; cancelAnimationFrame(frame); observer.disconnect();
      scene.remove(tree); colonized.dispose();
      canvas.removeEventListener('pointerdown', pointerDown); canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerUp); canvas.removeEventListener('pointercancel', pointerUp); canvas.removeEventListener('wheel', wheel);
      const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
      scene.traverse(object => {
        if (object instanceof THREE.InstancedMesh) object.dispose();
        if (object instanceof THREE.Sprite) materials.add(object.material);
        if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
          geometries.add(object.geometry);
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
        }
      });
      geometries.forEach(geometry => geometry.dispose()); materials.forEach(material => material.dispose()); textures.forEach(texture => texture.dispose()); renderer.dispose();
    },
  };
}
