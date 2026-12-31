import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createForestEnvironment } from '../src/scene/forest-environment.ts';
import { createMushrooms, mushroomPatches } from '../src/scene/mushrooms.ts';

function dispose(group) {
  const geometries=new Set(),materials=new Set();
  group.traverse(object=>{ if(object.isInstancedMesh)object.dispose(); if(object.geometry)geometries.add(object.geometry); if(object.material)materials.add(object.material); });
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
}

test('background trees share detailed tubular branches and folded leaves with the hero', () => {
  const forest=createForestEnvironment(()=>0);
  assert.equal(forest.children.length,3);
  assert.equal(forest.children.reduce((sum,mesh)=>sum+mesh.count,0),144);
  const transform=new THREE.Matrix4(), scale=new THREE.Vector3(), position=new THREE.Vector3(), rotation=new THREE.Quaternion();
  for(const mesh of forest.children){
    assert.ok(mesh.geometry.getAttribute('position').count>1000);
    assert.ok(mesh.geometry.getAttribute('color'));
    assert.ok(mesh.geometry.getAttribute('normal').array.every(Number.isFinite));
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,transform);transform.decompose(position,rotation,scale);
      assert.ok(Math.hypot(position.x,position.z)>=8);
      assert.ok(!(position.z> -3&&Math.abs(position.x)<7.5));
      assert.ok(scale.y<=1.45+1e-6);
      if(Math.hypot(position.x,position.z)<16)assert.ok(scale.y<=0.84+1e-6);
    }
  }
  const repeat=createForestEnvironment(()=>0);
  for(let i=0;i<3;i++)assert.deepEqual(forest.children[i].instanceMatrix.array,repeat.children[i].instanceMatrix.array);
  dispose(forest);dispose(repeat);
});

test('twelve small red and purple mushrooms stay on the terrain and outside the central shoot', () => {
  const ground=(x,z)=>Math.sin(x*.2)*.1+Math.cos(z*.1)*.1;
  const mushrooms=createMushrooms(ground);
  assert.deepEqual(mushrooms.children.map(mesh=>mesh.count),[12,6,6]);
  assert.equal(mushroomPatches.length,6);
  assert.ok(mushrooms.children[1].material.color.r>mushrooms.children[1].material.color.b);
  assert.ok(mushrooms.children[2].material.color.b>mushrooms.children[2].material.color.g);
  const transform=new THREE.Matrix4(), scale=new THREE.Vector3(), position=new THREE.Vector3(), rotation=new THREE.Quaternion();
  const stems=mushrooms.children[0];
  for(let i=0;i<stems.count;i++){
    stems.getMatrixAt(i,transform);transform.decompose(position,rotation,scale);
    assert.ok(Math.abs(position.y-scale.y/2-ground(position.x,position.z))<1e-6);
    assert.ok(Math.hypot(position.x,position.z)>2.4);
    assert.ok(scale.y<.3);
  }
  dispose(mushrooms);
});
