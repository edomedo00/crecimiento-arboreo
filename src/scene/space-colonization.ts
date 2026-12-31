import { readTreeSettings, TREE_SEED, type TreeSettings } from './tree-settings.ts';

export type Point3 = readonly [number, number, number];
export interface TreeNode {
  position: Point3;
  direction: Point3;
  parent: number;
  /** Iteration at which this node is reached. Parents always precede children. */
  born: number;
  children: number[];
}
export interface ColonizedTree {
  seed: number;
  nodes: TreeNode[];
  attractors: Point3[];
  iterations: number;
  remainingAttractors: number;
  stopReason: 'occupied' | 'out-of-range' | 'stalled' | 'limit';
}
export const MAX_NODES = 2200;
export const MAX_ITERATIONS = 150;
export const LEAF_DEVELOPMENT_STEPS = 5;

/** Non-cryptographic, deterministic random stream used only for geometry. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
const squaredDistance = (a: Point3, b: Point3) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const normalize = (x: number, y: number, z: number): Point3 => {
  const length = Math.hypot(x, y, z);
  return length > 1e-10 ? [x / length, y / length, z / length] : [0, 1, 0];
};

/** Nearest-node queries are local, instead of scanning the whole skeleton for every attractor. */
class NodeGrid {
  private readonly buckets = new Map<string, number[]>();
  private readonly size: number;
  private readonly nodes: TreeNode[];
  constructor(size: number, nodes: TreeNode[]) { this.size = size; this.nodes = nodes; }
  private cell(p: Point3): [number, number, number] { return p.map(value => Math.floor(value / this.size)) as [number, number, number]; }
  add(index: number): void {
    const key = this.cell(this.nodes[index].position).join(',');
    const bucket = this.buckets.get(key);
    if (bucket) bucket.push(index); else this.buckets.set(key, [index]);
  }
  nearest(point: Point3, radius: number): { index: number; distance: number } {
    const [cx, cy, cz] = this.cell(point);
    const cells = Math.ceil(radius / this.size);
    let index = -1, distance = radius * radius;
    for (let x = cx - cells; x <= cx + cells; x++) {
      for (let y = cy - cells; y <= cy + cells; y++) {
        for (let z = cz - cells; z <= cz + cells; z++) {
          for (const candidate of this.buckets.get(`${x},${y},${z}`) ?? []) {
            const d = squaredDistance(point, this.nodes[candidate].position);
            if (d < distance || (d === distance && (index < 0 || candidate < index))) { index = candidate; distance = d; }
          }
        }
      }
    }
    return { index, distance };
  }
}

/**
 * Space Colonization, following Runions, Lane & Prusinkiewicz (2007).
 * Our additions are a seeded ellipsoidal crown, an initial stem, directional
 * persistence, upward tropism, duplicate suppression, and explicit work limits.
 */
export function generateColonizedTree(input: TreeSettings, seed = TREE_SEED): ColonizedTree {
  const settings = readTreeSettings(input);
  const random = seededRandom(seed);
  const treeHeight = 6.6 * settings.height;
  const crownBase = treeHeight * settings.trunkHeight;
  const crownRadiusY = (treeHeight - crownBase) / 2;
  const crownCenterY = crownBase + crownRadiusY;
  const attractors: Point3[] = [];
  for (let i = 0; i < settings.attractionPoints; i++) {
    // Uniform samples inside an ellipsoid, using a cube-root radial distribution.
    const azimuth = random() * Math.PI * 2, vertical = random() * 2 - 1;
    const radial = Math.cbrt(random()), horizontal = Math.sqrt(1 - vertical * vertical);
    attractors.push([
      Math.cos(azimuth) * horizontal * radial * 2.8 * settings.spread,
      crownCenterY + vertical * radial * crownRadiusY,
      Math.sin(azimuth) * horizontal * radial * 2.35 * settings.spread,
    ]);
  }
  const nodes: TreeNode[] = [{ position: [0, 0, 0], direction: [0, 1, 0], parent: -1, born: 0, children: [] }];
  const append = (parent: number, direction: Point3, born: number, length = settings.segmentLength) => {
    const origin = nodes[parent].position;
    const index = nodes.length;
    nodes.push({ position: [origin[0] + direction[0] * length, origin[1] + direction[1] * length, origin[2] + direction[2] * length], direction, parent, born, children: [] });
    nodes[parent].children.push(index);
    return index;
  };
  let iteration = 0;
  // An initial stem defines the bare-trunk portion. Only its tip starts colonizing.
  const stemHeight = Math.max(settings.segmentLength, crownBase);
  while (nodes[nodes.length - 1].position[1] < stemHeight - 1e-8) {
    const tip = nodes.length - 1;
    const direction = normalize((random() - 0.5) * 0.12, 1, (random() - 0.5) * 0.12);
    append(tip, direction, ++iteration, Math.min(settings.segmentLength, (stemHeight - nodes[tip].position[1]) / direction[1]));
  }
  const grid = new NodeGrid(settings.influenceRadius, nodes);
  grid.add(nodes.length - 1);
  const clearanceSquared = (settings.segmentLength * settings.clearance) ** 2;
  let active = attractors.slice();
  let stopReason: ColonizedTree['stopReason'] = 'limit';
  while (iteration < MAX_ITERATIONS && nodes.length < MAX_NODES) {
    const sums = new Map<number, { x: number; y: number; z: number; count: number }>();
    const remaining: Point3[] = [];
    for (const point of active) {
      const closest = grid.nearest(point, settings.influenceRadius);
      if (closest.index >= 0 && closest.distance <= clearanceSquared) continue;
      remaining.push(point);
      if (closest.index < 0) continue;
      const position = nodes[closest.index].position;
      const length = Math.sqrt(closest.distance);
      const sum = sums.get(closest.index) ?? { x: 0, y: 0, z: 0, count: 0 };
      sum.x += (point[0] - position[0]) / length;
      sum.y += (point[1] - position[1]) / length;
      sum.z += (point[2] - position[2]) / length;
      sum.count++;
      sums.set(closest.index, sum);
    }
    active = remaining;
    if (!active.length) { stopReason = 'occupied'; break; }
    if (!sums.size) { stopReason = 'out-of-range'; break; }
    iteration++;
    let added = 0;
    // Stable parent order and frozen attraction assignments make each iteration reproducible.
    for (const [parent, sum] of [...sums.entries()].sort((a, b) => a[0] - b[0])) {
      const previous = nodes[parent].direction;
      const direction = normalize(sum.x / sum.count + previous[0] * 0.12,
        sum.y / sum.count + previous[1] * 0.12 + settings.upwardBias,
        sum.z / sum.count + previous[2] * 0.12);
      const origin = nodes[parent].position;
      const candidate: Point3 = [origin[0] + direction[0] * settings.segmentLength, origin[1] + direction[1] * settings.segmentLength, origin[2] + direction[2] * settings.segmentLength];
      // Do not keep extending an existing segment into almost the same position.
      if (grid.nearest(candidate, settings.segmentLength * 0.55).index >= 0) continue;
      grid.add(append(parent, direction, iteration));
      added++;
      if (nodes.length === MAX_NODES) break;
    }
    if (!added) { stopReason = 'stalled'; break; }
  }
  // Classify the remaining points against the final nodes, including the last iteration.
  const remainingAttractors = active.filter(point => grid.nearest(point, settings.influenceRadius).distance > clearanceSquared).length;
  if (!remainingAttractors) stopReason = 'occupied';
  return { seed: seed >>> 0, nodes, attractors, iterations: Math.max(...nodes.map(node => node.born)), remainingAttractors, stopReason };
}

/** Ease-out timing starts quickly and leaves more slider travel for fine mature detail. */
export function visualGrowthProgress(progress: number): number {
  const clamped = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 1;
  return 1 - Math.pow(1 - clamped, 2.5);
}

/** A pure timeline mapping from a germinated shoot. Rewinding preserves the skeleton. */
export function growthState(model: ColonizedTree, progress: number): { stage: number; amounts: Float32Array; visibleNodes: number } {
  const initialStage = model.nodes[1]?.born ?? 0;
  const stage = initialStage + visualGrowthProgress(progress) * (model.iterations + LEAF_DEVELOPMENT_STEPS - initialStage);
  const amounts = new Float32Array(model.nodes.length);
  let visibleNodes = 0;
  for (let i = 1; i < model.nodes.length; i++) {
    amounts[i] = Math.max(0, Math.min(1, stage - (model.nodes[i].born - 1)));
    if (amounts[i] > 0) visibleNodes++;
  }
  return { stage, amounts, visibleNodes };
}
