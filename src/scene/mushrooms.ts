import * as THREE from 'three';
import { seededRandom } from './space-colonization.ts';

export const mushroomPatches = [[-2.6, 1.6], [-4.3, 5.2], [5.7, 5.4], [6.5, -3], [-6.4, -4.5], [3.3, -5.2]] as const;
export const nearMushroomPatch = (x: number, z: number, radius: number) => mushroomPatches.some(([px, pz]) => Math.hypot(x - px, z - pz) < radius);

/** Twelve small mushrooms, in six quiet pairs, away from the central shoot. */
export function createMushrooms(groundHeight: (x: number, z: number) => number): THREE.Group {
  const group = new THREE.Group(); group.name = 'mushrooms';
  const random = seededRandom(73019);
  const stemGeometry = new THREE.CylinderGeometry(0.7, 1, 1, 7);
  const capGeometry = new THREE.LatheGeometry([
    new THREE.Vector2(0, 0), new THREE.Vector2(0.35, 0), new THREE.Vector2(0.95, 0.02),
    new THREE.Vector2(1, 0.1), new THREE.Vector2(0.88, 0.36), new THREE.Vector2(0.55, 0.63), new THREE.Vector2(0, 0.75),
  ], 14);
  const stems = new THREE.InstancedMesh(stemGeometry, new THREE.MeshStandardMaterial({ color: '#8b8c67', roughness: 1 }), 12);
  stems.name = 'mushroom-stems';
  const red = new THREE.InstancedMesh(capGeometry, new THREE.MeshStandardMaterial({ color: '#a23e49', emissive: '#542027', emissiveIntensity: 0.04, roughness: 1, side: THREE.DoubleSide }), 6);
  const purple = new THREE.InstancedMesh(capGeometry, new THREE.MeshStandardMaterial({ color: '#80579b', emissive: '#372047', emissiveIntensity: 0.04, roughness: 1, side: THREE.DoubleSide }), 6);
  red.name = 'red-mushroom-caps'; purple.name = 'purple-mushroom-caps';
  const dummy = new THREE.Object3D();
  for (let pair = 0; pair < mushroomPatches.length; pair++) {
    for (let j = 0; j < 2; j++) {
      const x = mushroomPatches[pair][0] + (j ? 0.28 : -0.13) + (random() - 0.5) * 0.15;
      const z = mushroomPatches[pair][1] + (random() - 0.5) * 0.4;
      const ground = groundHeight(x, z), stem = 0.17 + random() * 0.11, cap = 0.14 + random() * 0.09;
      dummy.position.set(x, ground + stem / 2, z); dummy.rotation.set(0, random() * Math.PI * 2, 0);
      dummy.scale.set(cap * 0.21, stem, cap * 0.21); dummy.updateMatrix(); stems.setMatrixAt(pair * 2 + j, dummy.matrix);
      dummy.position.set(x, ground + stem, z); dummy.rotation.z = (random() - 0.5) * 0.13;
      dummy.scale.set(cap, cap * 0.85, cap); dummy.updateMatrix();
      (j ? purple : red).setMatrixAt(pair, dummy.matrix);
    }
  }
  group.add(stems, red, purple);
  return group;
}
