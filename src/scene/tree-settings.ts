/** Shape parameters for Space Colonization and rendering parameters for its geometry. */
export interface TreeSettings {
  height: number;
  spread: number;
  trunkHeight: number;
  attractionPoints: number;
  influenceRadius: number;
  segmentLength: number;
  clearance: number;
  upwardBias: number;
  thickness: number;
  foliage: number;
  leafSize: number;
  leafColor: string;
}

export const TREE_SEED = 24681357;
export const defaultTreeSettings: Readonly<TreeSettings> = {
  height: 1, spread: 1, trunkHeight: 0.3, attractionPoints: 600,
  influenceRadius: 2, segmentLength: 0.24, clearance: 1.8, upwardBias: 0.15,
  thickness: 1, foliage: 0.8, leafSize: 1, leafColor: '#788253',
};

export const treeSettingRanges = {
  height: [0.65, 1.3], spread: [0.5, 1.5], trunkHeight: [0.16, 0.48],
  attractionPoints: [200, 1000], influenceRadius: [1.2, 3.2], segmentLength: [0.14, 0.4],
  clearance: [1.2, 2.8], upwardBias: [0, 0.6], thickness: [0.5, 1.8],
  foliage: [0, 1], leafSize: [0.5, 1.8],
} as const;

export const structuralKeys = ['height', 'spread', 'trunkHeight', 'attractionPoints', 'influenceRadius', 'segmentLength', 'clearance', 'upwardBias'] as const;
export function structuralSignature(settings: TreeSettings): string {
  return JSON.stringify(structuralKeys.map(key => settings[key]));
}

export function readTreeSettings(value: unknown): TreeSettings {
  const result = { ...defaultTreeSettings };
  if (!value || typeof value !== 'object') return result;
  const source = value as Record<string, unknown>;
  for (const key of Object.keys(treeSettingRanges) as (keyof typeof treeSettingRanges)[]) {
    const n = source[key];
    if (typeof n === 'number' && Number.isFinite(n)) {
      const [min, max] = treeSettingRanges[key];
      result[key] = Math.max(min, Math.min(max, n));
    }
  }
  result.attractionPoints = Math.round(result.attractionPoints);
  if (typeof source.leafColor === 'string' && /^#[0-9a-f]{6}$/i.test(source.leafColor)) result.leafColor = source.leafColor;
  return result;
}
