import * as THREE from 'three';
import { seededRandom } from './space-colonization.ts';
import { createColonizedTree } from './colonized-tree.ts';
import { defaultTreeSettings } from './tree-settings.ts';

/** Bake the same tubular branches and folded leaves into reusable forest prototypes. */
function makeForestPrototype(index: number): THREE.BufferGeometry {
  const tree = createColonizedTree({ ...defaultTreeSettings,
    attractionPoints: 250 + index * 50, segmentLength: 0.32,
    clearance: 2.1, spread: 0.9 + index * 0.08, foliage: 0.88, leafSize: 1.2,
  }, { seed: 481516 + index * 541, leafDetail: 0.7 });
  const wood = tree.group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  const leaves = tree.group.children[1] as THREE.InstancedMesh;
  const woodPositions = wood.geometry.getAttribute('position'), woodNormals = wood.geometry.getAttribute('normal');
  const woodIndices = wood.geometry.getIndex()!;
  const leafPositions = leaves.geometry.getAttribute('position'), leafNormals = leaves.geometry.getAttribute('normal');
  const leafIndices = leaves.geometry.getIndex()!;
  const positions: number[] = [], normals: number[] = [], colours: number[] = [];
  const vertex = new THREE.Vector3(), normal = new THREE.Vector3(), matrix = new THREE.Matrix4(), normalMatrix = new THREE.Matrix3();
  const shade = new THREE.Color(), leafBase = (leaves.material as THREE.MeshStandardMaterial).color;
  for (let i = 0; i < woodIndices.count; i++) {
    const source = woodIndices.getX(i);
    positions.push(woodPositions.getX(source), woodPositions.getY(source), woodPositions.getZ(source));
    normals.push(woodNormals.getX(source), woodNormals.getY(source), woodNormals.getZ(source));
    colours.push(wood.material.color.r, wood.material.color.g, wood.material.color.b);
  }
  for (let i = 0; i < leaves.count; i++) {
    leaves.getMatrixAt(i, matrix);
    if (matrix.elements[0] === 0 && matrix.elements[1] === 0 && matrix.elements[2] === 0) continue;
    normalMatrix.getNormalMatrix(matrix);
    leaves.getColorAt(i, shade); shade.multiply(leafBase);
    for (let k = 0; k < leafIndices.count; k++) {
      const source = leafIndices.getX(k);
      vertex.fromBufferAttribute(leafPositions, source).applyMatrix4(matrix);
      normal.fromBufferAttribute(leafNormals, source).applyMatrix3(normalMatrix).normalize();
      positions.push(vertex.x, vertex.y, vertex.z); normals.push(normal.x, normal.y, normal.z);
      colours.push(shade.r, shade.g, shade.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  tree.dispose();
  return geometry;
}

/** Smaller Space Colonization trees preserve the clearing and the hero tree's prominence. */
export function createForestEnvironment(groundHeight: (x: number, z: number) => number): THREE.Group {
  const forest = new THREE.Group(); forest.name = 'forest';
  const random = seededRandom(481516);
  const between = (a: number, b: number) => a + random() * (b - a);
  const perVariant = 48;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const variants = Array.from({ length: 3 }, (_, i) => {
    const mesh = new THREE.InstancedMesh(makeForestPrototype(i), material, perVariant);
    mesh.name = `colonized-forest-${i}`; mesh.count = 0; forest.add(mesh); return mesh;
  });
  const dummy = new THREE.Object3D();
  let planted = 0;
  for (let attempt = 0; attempt < 1000 && planted < perVariant * variants.length; attempt++) {
    const x = between(-29, 29), z = between(-32, 12);
    const radius = Math.hypot(x, z);
    if (radius < 8 || (z > -3 && Math.abs(x) < 7.5)) continue;
    const scale = radius < 16 ? between(0.64, 0.84) : between(1.1, 1.45);
    dummy.position.set(x, groundHeight(x, z), z);
    dummy.rotation.set(0, between(0, Math.PI * 2), between(-0.025, 0.025));
    dummy.scale.set(scale * between(0.9, 1.07), scale, scale * between(0.9, 1.07));
    dummy.updateMatrix();
    const mesh = variants[planted % variants.length];
    mesh.setMatrixAt(mesh.count++, dummy.matrix);
    planted++;
  }
  return forest;
}
