import type * as THREE from "three";
import type { MachineBuild } from "../machine/buildMachine";

/** Shared reference to the assembled machine (set once at scene creation). */
let current: MachineBuild | null = null;

export function setBuild(build: MachineBuild | null): void {
  current = build;
}

export function getBuild(): MachineBuild | null {
  return current;
}

export interface GLTFKeyTarget {
  code: string;
  worldCenter: THREE.Vector3;
}

let gltfScene: THREE.Object3D | null = null;
let gltfTargets: GLTFKeyTarget[] | null = null;

export function setGLTFData(scene: THREE.Object3D | null, targets: GLTFKeyTarget[] | null): void {
  gltfScene = scene;
  gltfTargets = targets;
}

export function getGLTFData(): { scene: THREE.Object3D | null; targets: GLTFKeyTarget[] | null } {
  return { scene: gltfScene, targets: gltfTargets };
}
