import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useStore } from "../app/store";
import { getBuild, getGLTFData } from "./buildRegistry";
import { getCore } from "../app/core";

/**
 * Raycast part selection and direct 3D key click handling.
 * - In INSPECT / CUTAWAY / EXPLODED view: selects parts for inspection.
 * - In normal typing mode: allows clicking 3D keys directly to type and depress keys.
 * Ignores mouse drags beyond 6px.
 */
export function PartPicker() {
  const { camera, gl } = useThree();
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const pointer = useMemo(() => new THREE.Vector2(), []);
  const downAt = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const element = gl.domElement;

    const onPointerDown = (event: PointerEvent) => {
      downAt.current = { x: event.clientX, y: event.clientY };
    };

    const onPointerUp = (event: PointerEvent) => {
      const start = downAt.current;
      downAt.current = null;
      if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) return;
      const state = useStore.getState();
      const core = getCore();
      const rect = element.getBoundingClientRect();
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);

      // In inspect / cutaway / exploded view: part inspection mode
      if (state.explodeCurrent > 0.04 || state.cutaway || state.cameraMode === "inspect") {
        const build = getBuild();
        if (!build) return;
        const hits = raycaster.intersectObject(build.root, true);
        for (const hit of hits) {
          let object: THREE.Object3D | null = hit.object;
          while (object && !object.userData.partId) object = object.parent;
          if (object?.userData.partId) {
            const id = object.userData.partId as string;
            state.selectPart(state.selectedPart === id ? null : id);
            return;
          }
        }
        state.selectPart(null);
        return;
      }

      // In normal typing mode: direct interactive 3D key click typing
      if (state.modelStyle === "gltf") {
        const { scene, targets } = getGLTFData();
        if (scene && targets) {
          const hits = raycaster.intersectObject(scene, true);
          if (hits.length > 0) {
            const hitPoint = hits[0].point;
            let closestCode: string | null = null;
            let closestDist = 1.35; // Maximum key hit tolerance radius
            for (const target of targets) {
              const d = hitPoint.distanceTo(target.worldCenter);
              if (d < closestDist) {
                closestDist = d;
                closestCode = target.code;
              }
            }
            if (closestCode && closestCode !== "MarginLeft") {
              core.sound.unlock();
              core.machine.press(closestCode);
              window.setTimeout(() => core.machine.release(closestCode!), 90);
            }
          }
        }
      } else {
        const build = getBuild();
        if (build) {
          const hits = raycaster.intersectObject(build.root, true);
          for (const hit of hits) {
            let object: THREE.Object3D | null = hit.object;
            while (object && !object.userData.partId) object = object.parent;
            if (object?.userData.partId?.startsWith("key.")) {
              const code = object.userData.partId.slice(4);
              core.sound.unlock();
              core.machine.press(code);
              window.setTimeout(() => core.machine.release(code), 90);
              return;
            }
          }
        }
      }
    };

    element.addEventListener("pointerdown", onPointerDown);
    element.addEventListener("pointerup", onPointerUp);
    return () => {
      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("pointerup", onPointerUp);
    };
  }, [camera, gl, raycaster, pointer]);

  return null;
}
