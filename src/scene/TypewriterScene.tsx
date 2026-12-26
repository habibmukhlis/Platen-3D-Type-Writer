import { useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { Lighting, DeskSet } from "./Lighting";
import { Machine } from "./Machine";
import { CameraController } from "./CameraController";
import { PartPicker } from "./PartPicker";
import { DeskPlanet } from "./DeskPlanet";
import { EarthPlanet } from "./EarthPlanet";

function isCoarsePointer(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true;
}

/** Atmospheric warm-charcoal-to-obsidian studio backdrop dome so the scene never sits in a flat void. */
function StudioBackdrop() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d")!;

    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0.0, "#0a0c11");
    grad.addColorStop(0.30, "#14161c");
    grad.addColorStop(0.48, "#221b15");
    grad.addColorStop(0.62, "#191410");
    grad.addColorStop(1.0, "#0b0908");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Soft warm atelier glow centered behind the desk horizon
    const glow = ctx.createRadialGradient(
      canvas.width * 0.5,
      canvas.height * 0.48,
      10,
      canvas.width * 0.5,
      canvas.height * 0.48,
      canvas.width * 0.46,
    );
    glow.addColorStop(0, "rgba(162, 118, 72, 0.28)");
    glow.addColorStop(0.45, "rgba(92, 66, 44, 0.14)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  return (
    <mesh scale={[-1, 1, 1]} frustumCulled={false}>
      <sphereGeometry args={[185, 32, 24]} />
      <meshBasicMaterial map={texture} side={THREE.FrontSide} depthWrite={false} fog={false} />
    </mesh>
  );
}

export function TypewriterScene() {
  const coarse = isCoarsePointer();
  return (
    <Canvas
      shadows
      dpr={coarse ? [1, 1.5] : [1, 1.5]}
      camera={{ fov: 40, near: 0.5, far: 400, position: [0, 22.0, 24.0] }}
      gl={{ antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: true }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 0.9;
        gl.outputColorSpace = THREE.SRGBColorSpace;
      }}
    >
      <color attach="background" args={[0x14100d]} />
      <fog attach="fog" args={[0x18130f, 65, 195]} />
      <StudioBackdrop />
      <Lighting />
      <DeskSet />
      <Machine />
      <CameraController />
      <PartPicker />
      {/* Decorative Celestial Desk Globes (Equidistant from side panels) */}
      <DeskPlanet position={[38, 2.4, -4]} scale={2.4} />
      <EarthPlanet position={[-38, 2.4, -4]} scale={2.4} />
    </Canvas>
  );
}
