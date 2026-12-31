import * as THREE from 'three';
import { generateColonizedTree, growthState, seededRandom, LEAF_DEVELOPMENT_STEPS, type ColonizedTree } from './space-colonization.ts';
import { readTreeSettings, structuralSignature, TREE_SEED, type TreeSettings } from './tree-settings.ts';

export interface TreeStats {
  seed: number;
  segments: number;
  visibleSegments: number;
  iteration: number;
  iterations: number;
  remainingAttractors: number;
  visibleHeight: number;
}

/** Rendering is independent of the solver. Scrubbing time reuses the saved skeleton. */
export function createColonizedTree(initial: TreeSettings, options: { seed?: number; leafDetail?: number } = {}) {
  const group = new THREE.Group();
  const shootColour = new THREE.Color('#689841');
  const matureColour = new THREE.Color('#7c6142');
  const bark = new THREE.MeshStandardMaterial({ color: matureColour, roughness: 1 });
  const leafMaterial = new THREE.MeshStandardMaterial({ color: initial.leafColor, side: THREE.DoubleSide, roughness: 1 });
  const leafGeometry = new THREE.BufferGeometry();
  leafGeometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, -0.075, 0.12, 0.018, 0, 0.14, 0.042, 0.075, 0.12, 0.018, 0, 0.28, 0,
  ], 3));
  leafGeometry.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]);
  leafGeometry.computeVertexNormals();
  // Two young leaves are present on the shoot before the terminal canopy develops.
  const shootLeafMaterial = new THREE.MeshStandardMaterial({ color: '#79a749', roughness: 1, side: THREE.DoubleSide });
  const shootLeaves = new THREE.InstancedMesh(leafGeometry, shootLeafMaterial, 2);
  shootLeaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shootLeaves.frustumCulled = false;
  shootLeaves.name = 'shoot-leaves';
  let settings = readTreeSettings(initial);
  let signature = '';
  let model: ColonizedTree;
  let progress = 1;
  let wood: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  let leaves: THREE.InstancedMesh;
  let frames: { a: THREE.Vector3; b: THREE.Vector3; direction: THREE.Vector3 }[] = [];
  let leafRecords: { node: number; offset: THREE.Vector3; rotation: THREE.Euler; scale: number; rank: number }[] = [];
  let stats: TreeStats;
  let firstCanopyBirth = 1;
  let initialStemTip = 1;
  const dummy = new THREE.Object3D();
  const radialSegments = 8, ringSize = radialSegments + 1;
  const zero = new THREE.Vector3();
  const colour = new THREE.Color();

  function rebuild(): void {
    model = generateColonizedTree(settings, options.seed ?? TREE_SEED);
    signature = structuralSignature(settings);
    if (wood) { group.remove(wood); wood.geometry.dispose(); }
    if (leaves) { group.remove(leaves); leaves.dispose(); }
    const geometry = new THREE.BufferGeometry();
    const vertices = (model.nodes.length - 1) * ringSize * 2;
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const indices: number[] = [];
    frames = [];
    for (let i = 1; i < model.nodes.length; i++) {
      const node = model.nodes[i], parent = model.nodes[node.parent];
      const direction = new THREE.Vector3(...node.position).sub(new THREE.Vector3(...parent.position)).normalize();
      const reference = Math.abs(direction.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const a = new THREE.Vector3().crossVectors(direction, reference).normalize();
      const b = new THREE.Vector3().crossVectors(direction, a).normalize();
      frames.push({ a, b, direction });
      const offset = (i - 1) * ringSize * 2;
      for (let j = 0; j < radialSegments; j++) {
        const base = offset + j, tip = base + ringSize;
        indices.push(base, base + 1, tip, base + 1, tip + 1, tip);
      }
    }
    geometry.setIndex(indices);
    wood = new THREE.Mesh(geometry, bark);
    wood.frustumCulled = false;
    group.add(wood);

    const descendants = new Uint32Array(model.nodes.length).fill(1);
    for (let i = model.nodes.length - 1; i > 0; i--) descendants[model.nodes[i].parent] += descendants[i];
    initialStemTip = 1;
    while (model.nodes[initialStemTip].children.length === 1 && model.nodes[initialStemTip].children[0] === initialStemTip + 1) initialStemTip++;
    leafRecords = [];
    for (let i = 1; i < model.nodes.length; i++) {
      // Foliage follows terminal twigs. Appearance changes never re-sample these positions.
      if (descendants[i] > 3) continue;
      const random = seededRandom(model.seed ^ Math.imul(i + 1, 2654435761));
      const count = Math.max(3, Math.round((model.nodes[i].children.length ? 8 : 24) * Math.max(0.15, Math.min(1, options.leafDetail ?? 1))));
      for (let j = 0; j < count; j++) {
        const azimuth = random() * Math.PI * 2, vertical = random() * 2 - 1;
        const radius = Math.cbrt(random()), horizontal = Math.sqrt(1 - vertical * vertical);
        leafRecords.push({ node: i,
          offset: new THREE.Vector3(Math.cos(azimuth) * horizontal * radius * 0.32, vertical * radius * 0.26, Math.sin(azimuth) * horizontal * radius * 0.32),
          rotation: new THREE.Euler(random() * 2.4 - 1.2, random() * Math.PI * 2, random() * 3 - 1.5),
          scale: 0.75 + random() * 0.65, rank: random() });
      }
    }
    firstCanopyBirth = Math.min(...leafRecords.map(leaf => model.nodes[leaf.node].born));
    leaves = new THREE.InstancedMesh(leafGeometry, leafMaterial, leafRecords.length);
    leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const shades = seededRandom(model.seed ^ 0x51af);
    for (let i = 0; i < leafRecords.length; i++) {
      colour.setHSL(0.1 + shades() * 0.1, 0.05 + shades() * 0.1, 0.62 + shades() * 0.24);
      leaves.setColorAt(i, colour);
    }
    leaves.frustumCulled = false;
    group.add(leaves);
    group.add(shootLeaves);
  }

  function update(): void {
    const { stage, amounts, visibleNodes } = growthState(model, progress);
    bark.color.copy(shootColour).lerp(matureColour, THREE.MathUtils.smoothstep(progress, 0.08, 0.42));
    let visibleHeight = 0;
    const shootTip = new THREE.Vector3();
    // A pipe-model approximation sums downstream cross-sectional weights.
    // Only currently visible branches contribute, so young trunks stay slender.
    const weights = new Float32Array(model.nodes.length);
    for (let i = model.nodes.length - 1; i > 0; i--) {
      if (amounts[i] <= 0) continue;
      weights[i] = weights[i] > 0 ? weights[i] + 0.04 : 1;
      weights[model.nodes[i].parent] += weights[i] * amounts[i];
    }
    const radius = (i: number) => 0.027 * settings.thickness * Math.pow(Math.max(0, weights[i]), 1 / 2.3);
    const positions = wood.geometry.getAttribute('position') as THREE.BufferAttribute;
    const normals = wood.geometry.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 1; i < model.nodes.length; i++) {
      const node = model.nodes[i], parent = model.nodes[node.parent];
      const amount = amounts[i], frame = frames[i - 1];
      if (amount > 0) {
        visibleHeight = Math.max(visibleHeight, parent.position[1] + (node.position[1] - parent.position[1]) * amount);
        if (i <= initialStemTip) shootTip.set(...parent.position).lerp(new THREE.Vector3(...node.position), amount);
      }
      const length = Math.hypot(node.position[0] - parent.position[0], node.position[1] - parent.position[1], node.position[2] - parent.position[2]);
      const r0 = amount > 0 ? radius(node.parent) : 0;
      const r1 = amount > 0 ? radius(i) * (0.55 + amount * 0.45) : 0;
      const slope = (r0 - r1) / Math.max(0.001, length * amount);
      for (let ring = 0; ring < 2; ring++) {
        for (let j = 0; j <= radialSegments; j++) {
          const angle = j * Math.PI * 2 / radialSegments;
          const x = frame.a.x * Math.cos(angle) + frame.b.x * Math.sin(angle);
          const y = frame.a.y * Math.cos(angle) + frame.b.y * Math.sin(angle);
          const z = frame.a.z * Math.cos(angle) + frame.b.z * Math.sin(angle);
          const r = ring ? r1 : r0;
          const index = (i - 1) * ringSize * 2 + ring * ringSize + j;
          positions.setXYZ(index,
            parent.position[0] + (node.position[0] - parent.position[0]) * amount * ring + x * r,
            parent.position[1] + (node.position[1] - parent.position[1]) * amount * ring + y * r,
            parent.position[2] + (node.position[2] - parent.position[2]) * amount * ring + z * r);
          zero.set(x + frame.direction.x * slope, y + frame.direction.y * slope, z + frame.direction.z * slope).normalize();
          normals.setXYZ(index, zero.x, zero.y, zero.z);
        }
      }
    }
    positions.needsUpdate = true;
    normals.needsUpdate = true;
    for (let i = 0; i < leafRecords.length; i++) {
      const leaf = leafRecords[i], node = model.nodes[leaf.node];
      const development = THREE.MathUtils.smoothstep(stage, node.born, node.born + LEAF_DEVELOPMENT_STEPS);
      dummy.position.set(...node.position).add(leaf.offset);
      dummy.rotation.copy(leaf.rotation);
      dummy.scale.setScalar(leaf.rank < settings.foliage ? development * leaf.scale * settings.leafSize : 0);
      if (dummy.scale.x > 0) visibleHeight = Math.max(visibleHeight, dummy.position.y + dummy.scale.x * 0.28);
      dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix);
    }
    leaves.instanceMatrix.needsUpdate = true;
    leafMaterial.color.set(settings.leafColor);
    const handoff = 1 - THREE.MathUtils.smoothstep(stage, firstCanopyBirth, firstCanopyBirth + LEAF_DEVELOPMENT_STEPS);
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      dummy.position.copy(shootTip);
      dummy.rotation.set(0.12, side * 0.2, side * -0.85);
      dummy.scale.setScalar(settings.foliage > 0 ? 0.7 * settings.leafSize * handoff : 0);
      dummy.updateMatrix(); shootLeaves.setMatrixAt(i, dummy.matrix);
    }
    shootLeaves.instanceMatrix.needsUpdate = true;
    visibleHeight = Math.max(visibleHeight, shootTip.y + 0.2 * settings.leafSize * handoff);
    stats = { seed: model.seed, segments: model.nodes.length - 1, visibleSegments: visibleNodes,
      iteration: Math.min(model.iterations, Math.floor(stage)), iterations: model.iterations,
      remainingAttractors: model.remainingAttractors, visibleHeight };
  }
  rebuild(); update();
  return {
    group,
    setSettings(value: TreeSettings): void {
      const next = readTreeSettings(value);
      if (JSON.stringify(settings) === JSON.stringify(next)) return;
      settings = next;
      if (structuralSignature(settings) !== signature) rebuild();
      update();
    },
    setGrowth(value: number): void { progress = Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, 1) : 1; update(); },
    getStats(): TreeStats { return { ...stats }; },
    dispose(): void {
      wood.geometry.dispose(); leaves.dispose(); shootLeaves.dispose(); leafGeometry.dispose(); bark.dispose(); leafMaterial.dispose(); shootLeafMaterial.dispose();
      group.clear();
    },
  };
}
