import { useRef, useEffect } from "react";
import * as THREE from "three";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { getCore } from "../app/core";

export interface VintageTypewriterModelProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  visible?: boolean;
}

/**
 * 1930s Vintage Mechanical Typewriter 3D Model
 * Model by Kuba Wojcik (CC-BY-4.0)
 * Optimized WebP single-binary GLB (3.13 MB)
 */
export function VintageTypewriterModel({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 100, // 1m -> 100cm to match Platen coordinate scale
  visible = true,
}: VintageTypewriterModelProps) {
  const groupRef = useRef<THREE.Group>(null);
  const carriageRef = useRef<THREE.Object3D | null>(null);
  const carriageOriginX = useRef<number>(0);

  // Load the optimized GLB asset from /models/typewriter_1930s.glb
  const { scene } = useGLTF("/models/typewriter_1930s.glb");

  useEffect(() => {
    if (!scene) return;

    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        if (mesh.material) {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          mat.transparent = false;
          mat.depthWrite = true;
          mat.needsUpdate = true;
        }
      }
    });

    // Locate the movable carriage assembly (Object_4)
    const carriage = scene.getObjectByName("Object_4");
    if (carriage) {
      carriageRef.current = carriage;
      carriageOriginX.current = carriage.position.x;
    }
  }, [scene]);

  // Synchronize carriage slide with Platen's real-time kinematic MachineState
  useFrame(() => {
    if (!carriageRef.current) return;
    try {
      const core = getCore();
      const col = core.machine.carriageCols ?? 0;
      // In local coordinates, carriage translates across the escapement rack
      const step = 0.0032; // meters per char
      const targetX = carriageOriginX.current - col * step;
      carriageRef.current.position.x += (targetX - carriageRef.current.position.x) * 0.25;
    } catch {
      // Core not yet initialized or passive mode
    }
  });

  return (
    <group ref={groupRef} position={position} rotation={rotation} scale={scale} visible={visible}>
      <primitive object={scene} />
    </group>
  );
}

// Preload the asset
useGLTF.preload("/models/typewriter_1930s.glb");
