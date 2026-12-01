import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { mergeStaticByMaterial, mergedGeometries } from "../actors/mergeStatic";

function building() {
  const root = new THREE.Group();
  const brick = new THREE.MeshStandardMaterial({ color: "#a33" });
  const glass = new THREE.MeshStandardMaterial({ color: "#9cf" });
  for (let i = 0; i < 6; i++) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.2), brick);
    wall.position.set(i * 1.1, 1, 0);
    root.add(wall);
  }
  const sub = new THREE.Group();
  sub.position.set(0, 3, 0);
  sub.rotation.y = Math.PI / 2;
  root.add(sub);
  for (let i = 0; i < 3; i++) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), glass);
    win.position.set(i, 0, 0.11);
    sub.add(win);
  }
  return { root, brick, glass };
}

describe("mergeStaticByMaterial", () => {
  it("leaves one mesh per material", () => {
    const { root } = building();
    const out = mergeStaticByMaterial(root);
    const meshes: THREE.Mesh[] = [];
    out.traverse((c) => { if ((c as THREE.Mesh).isMesh) meshes.push(c as THREE.Mesh); });
    expect(meshes).toHaveLength(2);
    expect(mergedGeometries(out)).toHaveLength(2);
  });

  it("keeps world-space bounds identical", () => {
    const { root } = building();
    const before = new THREE.Box3().setFromObject(root);
    const out = mergeStaticByMaterial(root);
    const after = new THREE.Box3().setFromObject(out);
    expect(after.min.distanceTo(before.min)).toBeLessThan(1e-5);
    expect(after.max.distanceTo(before.max)).toBeLessThan(1e-5);
  });

  it("keeps mirrored meshes as their own draw at the same place", () => {
    const { root, brick } = building();
    const mirrored = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), brick);
    mirrored.scale.set(-1, 1, 1);
    mirrored.position.set(10, 0, 0);
    root.add(mirrored);
    const out = mergeStaticByMaterial(root);
    const meshes: THREE.Mesh[] = [];
    out.traverse((c) => { if ((c as THREE.Mesh).isMesh) meshes.push(c as THREE.Mesh); });
    expect(meshes).toHaveLength(3);
    const kept = meshes.find((m) => !m.userData.merged)!;
    kept.updateMatrixWorld(true);
    expect(new THREE.Vector3().setFromMatrixPosition(kept.matrixWorld).x).toBeCloseTo(10);
  });
});
