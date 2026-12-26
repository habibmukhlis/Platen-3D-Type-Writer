import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ContactShadows, Environment } from "@react-three/drei";
import { useStore } from "../app/store";
import { applyReflectionSettings, buildMaterials } from "./Materials";

/** Museum & studio lighting: warm key spot, fill, and store-driven intensity/warmth. */
export function Lighting() {
  const keySpot = useRef<THREE.SpotLight>(null);

  const lightIntensity = useStore((s) => s.lightIntensity);
  const lightWarmth = useStore((s) => s.lightWarmth);
  const studioLightEnabled = useStore((s) => s.studioLightEnabled);

  const reflectionsEnabled = useStore((s) => s.reflectionsEnabled);
  const reflectionIntensity = useStore((s) => s.reflectionIntensity);

  const deskLampEnabled = useStore((s) => s.deskLampEnabled);
  const deskLampIntensity = useStore((s) => s.deskLampIntensity);
  const deskLampWarmth = useStore((s) => s.deskLampWarmth);

  const effectiveStudio = studioLightEnabled ? lightIntensity : 0;
  const effectiveDeskLamp = deskLampEnabled ? deskLampIntensity : 0;
  const effectiveReflection = reflectionsEnabled ? reflectionIntensity : 0;

  return (
    <group>
      {/* Environmental IBL: Studio preset provides clean photographic softbox reflections on glossy lacquer enamel and chrome */}
      <Environment
        preset="studio"
        environmentIntensity={reflectionsEnabled && effectiveReflection > 0 ? Math.max(0.65, effectiveReflection) : 0.42}
      />

      {/* Studio Ambient & Environmental Fill */}
      <ambientLight intensity={0.45 * effectiveStudio} color={lightWarmth} />

      {/* Desk Lamp Focused Key Spotlight */}
      <spotLight
        ref={keySpot}
        position={[-14.8, 24.9, 2.5]}
        angle={0.72}
        penumbra={0.55}
        intensity={380 * effectiveDeskLamp}
        color={deskLampWarmth}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0002}
        target-position={[0, 10, 0]}
      />
      <pointLight position={[-14.8, 24.9, 2.5]} intensity={35 * effectiveDeskLamp} color={deskLampWarmth} />

      {/* Studio Main Key Spotlight */}
      <spotLight
        position={[24, 26, 28]}
        angle={0.88}
        penumbra={0.75}
        intensity={980 * effectiveStudio}
        color={lightWarmth}
        target-position={[0, 8, 0]}
      />

      {/* Studio Key Directional Overhead with Crisp Soft Shadows */}
      <directionalLight
        position={[14, 28, 18]}
        intensity={2.4 * effectiveStudio}
        color={lightWarmth}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.00015}
        shadow-camera-near={1}
        shadow-camera-far={65}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
      />

      {/* Studio Soft Rim Light */}
      <directionalLight position={[-18, 18, -24]} intensity={1.3 * effectiveStudio} color={0xa9bed8} />

      {/* Studio Front Diffuse Point Fill */}
      <pointLight position={[0, 22, 20]} intensity={75 * effectiveStudio} color={lightWarmth} />
    </group>
  );
}

/** Desk plane and the warm banker's lamp on the left. */
export function DeskSet() {
  const materials = useMemo(() => buildMaterials(), []);
  const deskLampEnabled = useStore((s) => s.deskLampEnabled);
  const deskLampIntensity = useStore((s) => s.deskLampIntensity);
  const deskLampWarmth = useStore((s) => s.deskLampWarmth);
  const reflectionsEnabled = useStore((s) => s.reflectionsEnabled);
  const reflectionIntensity = useStore((s) => s.reflectionIntensity);

  useEffect(() => {
    applyReflectionSettings(materials, reflectionsEnabled, reflectionIntensity);
  }, [materials, reflectionsEnabled, reflectionIntensity]);

  const bulbEmissive = deskLampEnabled ? deskLampIntensity * 2.8 : 0.0;
  const lampMetalRoughness = reflectionsEnabled && reflectionIntensity > 0.001 ? 0.28 : 0.55;
  const lampMetalness = reflectionsEnabled && reflectionIntensity > 0.001 ? 0.9 : 0.5;

  return (
    <group>
      <mesh position={[0, 1.2, 0]} receiveShadow>
        <boxGeometry args={[110, 2.4, 64]} />
        <primitive object={materials.wood} attach="material" />
      </mesh>
      {/* Soft photographic contact shadow grounding under typewriter base */}
      <ContactShadows
        position={[0, 2.405, 2.8]}
        opacity={0.62}
        scale={44}
        blur={2.0}
        far={10}
        resolution={1024}
        color="#000000"
      />
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[300, 300]} />
        <meshStandardMaterial color={0x0a0908} roughness={0.95} envMapIntensity={0} />
      </mesh>
      <group position={[-24, 2.4, 8]}>
        <mesh position={[0, 1.2, 0]}>
          <cylinderGeometry args={[2.6, 3.2, 2.4, 20]} />
          <meshStandardMaterial
            color={0x151517}
            roughness={lampMetalRoughness}
            metalness={lampMetalness}
            envMapIntensity={reflectionsEnabled ? reflectionIntensity : 0}
          />
        </mesh>
        <mesh position={[3.5, 12, -2]} rotation={[0, 0, -0.5]}>
          <cylinderGeometry args={[0.35, 0.35, 22, 10]} />
          <meshStandardMaterial
            color={0x1a1a1d}
            roughness={lampMetalRoughness}
            metalness={lampMetalness}
            envMapIntensity={reflectionsEnabled ? reflectionIntensity : 0}
          />
        </mesh>
        <group position={[9.2, 22.5, -5.5]} rotation={[0.5, 0, -0.35]}>
          <mesh>
            <coneGeometry args={[4.6, 5.5, 24, 1, true]} />
            <meshStandardMaterial
              color={0x1d1d20}
              roughness={lampMetalRoughness}
              metalness={lampMetalness}
              side={THREE.DoubleSide}
              envMapIntensity={reflectionsEnabled ? reflectionIntensity : 0}
            />
          </mesh>
          <mesh position={[0, -2, 0]}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial
              color={deskLampWarmth}
              emissive={deskLampWarmth}
              emissiveIntensity={bulbEmissive}
              roughness={reflectionsEnabled ? 0.2 : 0.8}
              envMapIntensity={reflectionsEnabled ? reflectionIntensity : 0}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
}
