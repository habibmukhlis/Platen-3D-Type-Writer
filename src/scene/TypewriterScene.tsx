import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Lighting, DeskSet } from "./Lighting";
import { Machine } from "./Machine";
import { VintageTypewriterModel } from "./VintageTypewriterModel";
import { CameraController } from "./CameraController";
import { PartPicker } from "./PartPicker";
import { DeskPlanet } from "./DeskPlanet";
import { EarthPlanet } from "./EarthPlanet";
import { getCore } from "../app/core";
import { useStore } from "../app/store";

function isCoarsePointer(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true;
}

/** Ensures real-time mechanical simulation loop updates continuously when in GLTF model mode. */
function MachineFrameDriver() {
  const modelStyle = useStore((s) => s.modelStyle);

  useFrame((_, delta) => {
    if (modelStyle === "gltf") {
      const core = getCore();
      const state = useStore.getState();
      const deltaMs = Math.min(delta * 1e3, 100);
      core.machine.timeScale = state.slowMotion ? 0.15 : 1;
      core.machine.update(deltaMs);
    }
  });

  return null;
}

export function TypewriterScene() {
  const coarse = isCoarsePointer();
  const modelStyle = useStore((s) => s.modelStyle);

  return (
    <Canvas
      shadows="percentage"
      dpr={coarse ? [1, 1.5] : [1, 2]}
      camera={{ fov: 38, near: 0.5, far: 400, position: [17, 25, 38] }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        gl.outputColorSpace = THREE.SRGBColorSpace;
      }}
    >
      <color attach="background" args={[0x050505]} />
      <fog attach="fog" args={[0x050505, 90, 220]} />
      <MachineFrameDriver />
      <Lighting />
      <DeskSet />
      {modelStyle === "gltf" ? (
        <VintageTypewriterModel position={[0, 2.4, 3.2]} scale={64} />
      ) : (
        <Machine />
      )}
      <CameraController />
      <PartPicker />
      {/* Decorative Celestial Desk Globes (Equidistant from side panels) */}
      <DeskPlanet position={[28, 2.4, 2]} scale={2.4} />
      <EarthPlanet position={[-28, 2.4, 2]} scale={2.4} />
    </Canvas>
  );
}
