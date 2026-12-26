import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { useStore } from "../app/store";
import type { CameraMode } from "../app/store";
import { getBuild } from "./buildRegistry";

const PROCEDURAL_CAMERA_MODES: Record<CameraMode, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  write: { pos: new THREE.Vector3(0, 25.5, 31.0), target: new THREE.Vector3(0, 14.0, 0.0) },
  paper: { pos: new THREE.Vector3(0, 19, 14), target: new THREE.Vector3(0, 15.2, -1.8) },
  mechanism: { pos: new THREE.Vector3(8.5, 14.0, 14.5), target: new THREE.Vector3(0, 11.8, -1.0) },
  inspect: { pos: new THREE.Vector3(30, 22, 34), target: new THREE.Vector3(0, 9.5, 1.2) },
};

const GLTF_CAMERA_MODES: Record<CameraMode, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  write: { pos: new THREE.Vector3(0, 20.0, 26.5), target: new THREE.Vector3(0, 8.5, -1.5) },
  paper: { pos: new THREE.Vector3(0, 15.0, 8.0), target: new THREE.Vector3(0, 9.8, -4.5) },
  mechanism: { pos: new THREE.Vector3(7.5, 11.0, 12.0), target: new THREE.Vector3(0, 7.0, -1.2) },
  inspect: { pos: new THREE.Vector3(26, 18, 28), target: new THREE.Vector3(0, 6.2, 0.8) },
};

export function CameraController() {
  const { camera, size } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const cameraMode = useStore((s) => s.cameraMode);
  const modelStyle = useStore((s) => s.modelStyle);
  const selectedPart = useStore((s) => s.selectedPart);

  const activeModes = modelStyle === "gltf" ? GLTF_CAMERA_MODES : PROCEDURAL_CAMERA_MODES;

  const destination = useRef({
    pos: (modelStyle === "gltf" ? GLTF_CAMERA_MODES : PROCEDURAL_CAMERA_MODES).write.pos.clone(),
    target: (modelStyle === "gltf" ? GLTF_CAMERA_MODES : PROCEDURAL_CAMERA_MODES).write.target.clone(),
  });
  const transitioning = useRef(false);

  // Mode changes: reframe, pulling back on narrow (mobile) viewports
  const lastCameraMode = useRef<CameraMode | null>(null);
  const lastModelStyle = useRef<string | null>(null);

  useEffect(() => {
    if (lastCameraMode.current === cameraMode && lastModelStyle.current === modelStyle) return;
    lastCameraMode.current = cameraMode;
    lastModelStyle.current = modelStyle;

    const mode = activeModes[cameraMode];
    destination.current.pos.copy(mode.pos);
    destination.current.target.copy(mode.target);
    const aspect = size.width / size.height;
    if (aspect < 1) {
      destination.current.pos
        .sub(mode.target)
        .multiplyScalar(1 / Math.max(0.55, aspect * 0.9))
        .add(mode.target);
    }
    transitioning.current = true;
  }, [cameraMode, modelStyle, size, activeModes]);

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
      maxDistance={85}
      minPolarAngle={0.12}
      maxPolarAngle={1.42}
      target={activeModes.write.target.toArray() as [number, number, number]}
      onStart={() => {
        transitioning.current = false;
      }}
    />
  );
}
