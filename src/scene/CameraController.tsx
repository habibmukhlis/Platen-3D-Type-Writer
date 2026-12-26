import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { useStore } from "../app/store";
import type { CameraMode } from "../app/store";
import { getBuild } from "./buildRegistry";

const CAMERA_MODES: Record<CameraMode, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  write: { pos: new THREE.Vector3(0, 26.0, 35.0), target: new THREE.Vector3(0, 10.5, 1.0) },
  paper: { pos: new THREE.Vector3(0, 20.5, 22.0), target: new THREE.Vector3(0, 14.5, -1.8) },
  mechanism: { pos: new THREE.Vector3(11.5, 21.0, 22.5), target: new THREE.Vector3(0, 11.2, -0.5) },
  inspect: { pos: new THREE.Vector3(-31.0, 31.0, 48.0), target: new THREE.Vector3(0, 8.2, 0.0) },
};

export function CameraController() {
  const { camera, size } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const cameraMode = useStore((s) => s.cameraMode);
  const selectedPart = useStore((s) => s.selectedPart);
  const destination = useRef({
    pos: CAMERA_MODES.paper.pos.clone(),
    target: CAMERA_MODES.paper.target.clone(),
  });
  const transitioning = useRef(false);
  const initializedRef = useRef(false);

  // Mode changes: reframe, pulling back on narrow (mobile) viewports
  const lastCameraMode = useRef<CameraMode | null>(null);

  useEffect(() => {
    if (lastCameraMode.current === cameraMode) return;
    lastCameraMode.current = cameraMode;

    const mode = CAMERA_MODES[cameraMode];
    destination.current.pos.copy(mode.pos);
    destination.current.target.copy(mode.target);
    const aspect = size.width / size.height;
    if (aspect < 1) {
      // Keep the camera snug and readable on portrait mobile screens
      destination.current.pos
        .sub(mode.target)
        .multiplyScalar(cameraMode === "paper" ? 0.85 : 0.92)
        .add(mode.target);
    }
    if (!initializedRef.current) {
      initializedRef.current = true;
      camera.position.copy(destination.current.pos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(destination.current.target);
        controlsRef.current.update();
      }
      transitioning.current = false;
    } else {
      transitioning.current = true;
    }
  }, [cameraMode, size, camera]);

  // Part selection: glide the camera to the part (outside WRITE mode)
  useEffect(() => {
    if (!selectedPart || cameraMode === "write") return;
    const build = getBuild();
    const part = build?.byId.get(selectedPart);
    if (!part) return;
    const box = new THREE.Box3().setFromObject(part.partGroup);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    destination.current.target.copy(center);
    const direction = camera.position.clone().sub(center).normalize();
    const distance = Math.max(14, box.getSize(new THREE.Vector3()).length() * 2.2);
    destination.current.pos.copy(center).addScaledVector(direction, distance);
    transitioning.current = true;
  }, [selectedPart, cameraMode, camera]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const motionReduced = useStore.getState().motionReduced;
    controls.enableRotate = cameraMode === "inspect";
    controls.enablePan = cameraMode === "inspect";
    controls.enableZoom = true;
    if (transitioning.current) {
      const factor = motionReduced ? 1 : Math.min(1, delta * 3.2);
      camera.position.lerp(destination.current.pos, factor);
      controls.target.lerp(destination.current.target, factor);
      if (
        camera.position.distanceTo(destination.current.pos) < 0.08 &&
        controls.target.distanceTo(destination.current.target) < 0.08
      ) {
        transitioning.current = false;
      }
    }
    controls.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={12}
      maxDistance={95}
      minPolarAngle={0.12}
      maxPolarAngle={1.45}
      onStart={() => {
        transitioning.current = false;
      }}
    />
  );
}
