import test from 'node:test';
import assert from 'node:assert/strict';
import { generateColonizedTree, growthState, visualGrowthProgress, MAX_NODES, MAX_ITERATIONS } from '../src/scene/space-colonization.ts';
import { defaultTreeSettings, readTreeSettings, structuralKeys, treeSettingRanges, TREE_SEED } from '../src/scene/tree-settings.ts';
import { createColonizedTree } from '../src/scene/colonized-tree.ts';

const base = generateColonizedTree(defaultTreeSettings);

test('the fixed seed reproduces the entire skeleton and attraction cloud', () => {
  assert.equal(base.seed, TREE_SEED);
  assert.deepEqual(generateColonizedTree(defaultTreeSettings), base);
  assert.notDeepEqual(generateColonizedTree(defaultTreeSettings, TREE_SEED + 1).attractors, base.attractors);
});

test('every segment has a previously developed parent, with finite nonzero length', () => {
  assert.ok(base.nodes.length > 100);
  assert.ok(base.nodes.some(node => node.children.length > 1));
  for (let i = 1; i < base.nodes.length; i++) {
    const node = base.nodes[i], parent = base.nodes[node.parent];
    assert.ok(node.parent >= 0 && node.parent < i);
    assert.ok(parent.born < node.born);
    assert.ok(parent.children.includes(i));
    assert.ok(node.position.every(Number.isFinite));
    const length = Math.hypot(...node.position.map((v, axis) => v - parent.position[axis]));
    assert.ok(length > 1e-8 && length <= defaultTreeSettings.segmentLength + 1e-7);
  }
});

test('attractors stay inside the requested crown', () => {
  const totalHeight = 6.6 * defaultTreeSettings.height;
  const bottom = totalHeight * defaultTreeSettings.trunkHeight;
  const ry = (totalHeight - bottom) / 2, cy = bottom + ry;
  assert.equal(base.attractors.length, defaultTreeSettings.attractionPoints);
  for (const [x, y, z] of base.attractors) {
    assert.ok((x / 2.8) ** 2 + ((y - cy) / ry) ** 2 + (z / 2.35) ** 2 <= 1 + 1e-10);
  }
});

test('the timeline is monotone, connected, complete and reversible', () => {
  assert.equal(growthState(base, 0).visibleNodes, 1);
  assert.equal(growthState(base, 1).visibleNodes, base.nodes.length - 1);
  let previous = 0;
  for (let step = 0; step <= 100; step++) {
    const state = growthState(base, step / 100);
    assert.ok(state.visibleNodes >= previous);
    previous = state.visibleNodes;
    for (let i = 1; i < base.nodes.length; i++) {
      if (state.amounts[i] > 0 && base.nodes[i].parent > 0) assert.equal(state.amounts[base.nodes[i].parent], 1);
    }
  }
  const before = growthState(base, 0.53);
  growthState(base, 0.9); growthState(base, 0.12);
  assert.deepEqual(growthState(base, 0.53), before);
  assert.deepEqual(growthState(base, -1), growthState(base, 0));
  assert.deepEqual(growthState(base, Infinity), growthState(base, 1));
});

for (const key of structuralKeys) {
  test(`the ${key} control changes the generated geometry`, () => {
    const altered = generateColonizedTree({ ...defaultTreeSettings, [key]: treeSettingRanges[key][0] });
    assert.notDeepEqual(altered.nodes, base.nodes);
    assert.ok(altered.nodes.length <= MAX_NODES);
    assert.ok(altered.iterations <= MAX_ITERATIONS);
  });
}

test('extreme settings remain bounded and connected', () => {
  const cases = [
    { attractionPoints: 1000, segmentLength: 0.14, clearance: 1.2, influenceRadius: 3.2, spread: 1.5 },
    { attractionPoints: 200, segmentLength: 0.4, clearance: 2.8, influenceRadius: 1.2, spread: 0.5, upwardBias: 0.6, height: 1.3, trunkHeight: 0.48 },
    { attractionPoints: 1000, segmentLength: 0.4, height: 0.65, trunkHeight: 0.16, upwardBias: 0 },
  ];
  for (const parameters of cases) {
    const tree = generateColonizedTree({ ...defaultTreeSettings, ...parameters });
    assert.ok(tree.nodes.length > 1 && tree.nodes.length <= MAX_NODES);
    assert.ok(tree.iterations <= MAX_ITERATIONS);
    assert.ok(tree.remainingAttractors >= 0 && tree.remainingAttractors <= tree.attractors.length);
    for (let i = 1; i < tree.nodes.length; i++) {
      assert.ok(tree.nodes[i].parent < i);
      assert.ok(tree.nodes[i].position.every(Number.isFinite));
    }
  }
});

test('saved appearance settings migrate, validate and round-trip', () => {
  assert.deepEqual(readTreeSettings(null), defaultTreeSettings);
  const migrated = readTreeSettings({ height: 1.2, leafColor: '#a07845' });
  assert.equal(migrated.height, 1.2);
  assert.equal(migrated.attractionPoints, defaultTreeSettings.attractionPoints);
  assert.deepEqual(readTreeSettings(JSON.parse(JSON.stringify(migrated))), migrated);
  const invalid = readTreeSettings({ height: NaN, spread: 10, attractionPoints: 505.5, leafColor: 'invalid', upwardBias: -4 });
  assert.equal(invalid.height, 1);
  assert.equal(invalid.spread, 1.5);
  assert.equal(invalid.attractionPoints, 506);
  assert.equal(invalid.leafColor, defaultTreeSettings.leafColor);
  assert.equal(invalid.upwardBias, 0);
});

test('render buffers replay exactly and appearance changes do not rebuild the skeleton', () => {
  const rendered = createColonizedTree(defaultTreeSettings);
  const wood = rendered.group.children[0];
  const leaves = rendered.group.children[1];
  const maturePositions = wood.geometry.getAttribute('position').array.slice();
  const matureLeaves = leaves.instanceMatrix.array.slice();
  rendered.setGrowth(0.42);
  assert.ok(rendered.getStats().visibleSegments < rendered.getStats().segments);
  assert.ok(wood.geometry.getAttribute('position').array.every(Number.isFinite));
  rendered.setGrowth(0.05); rendered.setGrowth(1);
  assert.deepEqual(wood.geometry.getAttribute('position').array, maturePositions);
  assert.deepEqual(leaves.instanceMatrix.array, matureLeaves);
  rendered.setSettings({ ...defaultTreeSettings, foliage: 0, leafColor: '#b78842', thickness: 1.3 });
  assert.equal(rendered.group.children[0], wood);
  assert.equal(rendered.group.children[1], leaves);
  for (let i = 0; i < leaves.count; i++) assert.ok(leaves.instanceMatrix.array[i * 16] === 0);
  rendered.setSettings({ ...defaultTreeSettings, spread: 1.4 });
  assert.notEqual(rendered.group.children[0], wood);
  assert.equal(rendered.getStats().seed, TREE_SEED);
  rendered.dispose();
  assert.equal(rendered.group.children.length, 0);
});


test('growth is faster at the beginning and decelerates without changing the final tree', () => {
  assert.equal(visualGrowthProgress(0), 0);
  assert.equal(visualGrowthProgress(1), 1);
  assert.ok(visualGrowthProgress(0.05) > 0.1);
  assert.ok(visualGrowthProgress(0.2) > 0.4);
  assert.ok(visualGrowthProgress(0.1) - visualGrowthProgress(0) > visualGrowthProgress(0.9) - visualGrowthProgress(0.8));
  assert.equal(growthState(base, 0).amounts[1], 1);
});

test('the shoot starts green with two leaves and matures reversibly into brown wood', () => {
  const rendered = createColonizedTree(defaultTreeSettings);
  rendered.setGrowth(0);
  const wood = rendered.group.children[0];
  const shoot = rendered.group.getObjectByName('shoot-leaves');
  const green = wood.material.color.clone();
  const initialLeaves = shoot.instanceMatrix.array.slice();
  assert.equal(shoot.count, 2);
  assert.ok(shoot.instanceMatrix.array[4] * shoot.instanceMatrix.array[20] < 0, 'the two leaves lean to opposite sides');
  assert.ok(green.g > green.r && green.g > green.b);
  assert.ok(rendered.getStats().visibleHeight > 0.24);
  for (let i = 0; i < 2; i++) {
    const a = shoot.instanceMatrix.array;
    assert.ok(Math.hypot(a[i * 16], a[i * 16 + 1], a[i * 16 + 2]) > 0);
  }
  rendered.setGrowth(0.5);
  assert.ok(wood.material.color.r > wood.material.color.g);
  rendered.setGrowth(1);
  for (let i = 0; i < 2; i++) assert.ok(shoot.instanceMatrix.array[i * 16] === 0);
  rendered.setGrowth(0);
  assert.deepEqual(wood.material.color, green);
  assert.deepEqual(shoot.instanceMatrix.array, initialLeaves);
  rendered.setSettings({ ...defaultTreeSettings, foliage: 0 });
  for (let i = 0; i < 2; i++) assert.ok(shoot.instanceMatrix.array[i * 16] === 0);
  rendered.dispose();
});
