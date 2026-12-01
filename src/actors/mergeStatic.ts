import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Phone draw-call fix (2026-12-01 iPhone readout: 5 fps, 2204 draws against
// the 700 mobile cap). A pipeline building GLB arrives as ~36 separate
// primitives but only ~4-5 materials, and every primitive is its own draw
// call. For static, visual-only models this bakes each mesh's transform
// into a copy of its geometry and merges everything that shares a material
// into one mesh, so a building costs one draw per material instead of one
// per primitive. Anything that can't be merged safely (skinned, instanced,
// morphing, multi-material, mirrored, or attribute layouts that don't line
// up) is kept as its own mesh at its original placement.
export function mergeStaticByMaterial(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, { material: THREE.Material; geoms: THREE.BufferGeometry[]; sources: THREE.Mesh[] }>();
  const keep: THREE.Mesh[] = [];
  const out = new THREE.Group();
  out.name = `${root.name || "model"}_merged`;

  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry as THREE.BufferGeometry;
    const m = new THREE.Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld);
    const unsafe =
      (mesh as THREE.SkinnedMesh).isSkinnedMesh ||
      (mesh as THREE.InstancedMesh).isInstancedMesh ||
      Array.isArray(mesh.material) ||
      Object.keys(g.morphAttributes ?? {}).length > 0 ||
      m.determinant() < 0;
    if (unsafe) { keep.push(mesh); return; }
    const attrs = Object.keys(g.attributes)
      .sort()
      .map((k) => {
        const a = g.attributes[k] as THREE.BufferAttribute;
        return `${k}:${a.itemSize}:${a.normalized ? 1 : 0}:${a.array.constructor.name}`;
      })
      .join(",");
    const key = `${(mesh.material as THREE.Material).uuid}|${attrs}|${g.index ? "i" : "n"}`;
    const baked = g.clone();
    baked.applyMatrix4(m);
    baked.clearGroups();
    let b = buckets.get(key);
    if (!b) { b = { material: mesh.material as THREE.Material, geoms: [], sources: [] }; buckets.set(key, b); }
    b.geoms.push(baked);
    b.sources.push(mesh);
  });

  for (const b of buckets.values()) {
    const merged = b.geoms.length === 1 ? b.geoms[0] : mergeGeometries(b.geoms, false);
    if (!merged) {
      b.geoms.forEach((g) => g.dispose());
      keep.push(...b.sources);
      continue;
    }
    if (merged !== b.geoms[0] || b.geoms.length > 1) b.geoms.forEach((g) => g !== merged && g.dispose());
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, b.material);
    mesh.userData.merged = true;
    out.add(mesh);
  }

  for (const src of keep) {
    const copy = src.clone(false);
    copy.matrixAutoUpdate = false;
    copy.matrix.multiplyMatrices(toRoot, src.matrixWorld);
    out.add(copy);
  }
  return out;
}

/** Geometries this merge created (the kept meshes share the source GLB's). */
export function mergedGeometries(root: THREE.Object3D): THREE.BufferGeometry[] {
  const list: THREE.BufferGeometry[] = [];
  root.traverse((c) => {
    const mesh = c as THREE.Mesh;
    if (mesh.isMesh && mesh.userData.merged) list.push(mesh.geometry as THREE.BufferGeometry);
  });
  return list;
}
