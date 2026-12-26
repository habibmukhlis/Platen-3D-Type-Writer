import { useRef, useEffect, useMemo } from "react";
import * as THREE from "three";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { getCore } from "../app/core";
import { useStore } from "../app/store";
import { buildPaperMesh } from "../machine/buildMachine";

import { setGLTFData, type GLTFKeyTarget } from "./buildRegistry";

export interface VintageTypewriterModelProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  visible?: boolean;
}

interface GLTFKeyBinding {
  primaryCode: string;
  aliasCodes: string[];
  verts: Int32Array;
  wx: number;
  wy: number;
  wz: number;
}

/**
 * Analyzes the Standart Portable 3D model geometry (Object_3) to identify the
 * independent vertex groups corresponding to each physical keycap and spacebar.
 */
function buildGLTFKeyMap(
  positionAttr: THREE.BufferAttribute,
  indexAttr: THREE.BufferAttribute,
): GLTFKeyBinding[] {
  const count = positionAttr.count;
  const parent = Array.from({ length: count }, (_, i) => i);
  function find(i: number): number {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }
  function union(i: number, j: number) {
    const r1 = find(i);
    const r2 = find(j);
    if (r1 !== r2) parent[r1] = r2;
  }

  const indices = indexAttr.array;
  for (let t = 0; t < indices.length; t += 3) {
    union(indices[t], indices[t + 1]);
    union(indices[t + 1], indices[t + 2]);
  }

  const comps = new Map<number, number[]>();
  for (let i = 0; i < count; i++) {
    const r = find(i);
    let list = comps.get(r);
    if (!list) {
      list = [];
      comps.set(r, list);
    }
    list.push(i);
  }

  const pos = positionAttr.array;
  const allComps: Array<{
    verts: Int32Array;
    cx: number;
    cy: number;
    cz: number;
    wx: number;
    wy: number;
    wz: number;
    sx: number;
  }> = [];

  for (const verts of comps.values()) {
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    for (const v of verts) {
      const idx = v * 3;
      const x = pos[idx];
      const y = pos[idx + 1];
      const z = pos[idx + 2];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const cz = (minZ + maxZ) / 2;
    allComps.push({
      verts: new Int32Array(verts),
      cx,
      cy,
      cz,
      wx: cx * 2.905,
      wy: cz * 2.905,
      wz: -cy * 2.905,
      sx: (maxX - minX) * 2.905,
    });
  }

  // Filter components located in the keyboard bed area
  const kbComps = allComps.filter(
    (c) => c.wy > 1.5 && c.wy < 5.0 && c.wz > 2.0 && c.wz < 9.5 && c.sx < 15,
  );

  // Group concentric components that share the same key center (rim bezel + face insert)
  const keyGroups: Array<{ wx: number; wz: number; wy: number; verts: Int32Array }> = [];
  for (const c of kbComps) {
    let matched = false;
    for (const g of keyGroups) {
      if (Math.hypot(c.wx - g.wx, c.wz - g.wz) < 0.25) {
        const combined = new Int32Array(g.verts.length + c.verts.length);
        combined.set(g.verts);
        combined.set(c.verts, g.verts.length);
        g.verts = combined;
        matched = true;
        break;
      }
    }
    if (!matched) {
      keyGroups.push({ wx: c.wx, wz: c.wz, wy: c.wy, verts: c.verts });
    }
  }

  // Partition into horizontal rows by depth (wz)
  keyGroups.sort((a, b) => (Math.abs(a.wz - b.wz) > 0.4 ? a.wz - b.wz : a.wx - b.wx));
  const rows: Array<Array<{ wx: number; wz: number; wy: number; verts: Int32Array }>> = [];
  let cur: Array<{ wx: number; wz: number; wy: number; verts: Int32Array }> = [];
  let lz = -999;
  for (const k of keyGroups) {
    if (Math.abs(k.wz - lz) > 0.4) {
      if (cur.length) rows.push(cur);
      cur = [];
      lz = k.wz;
    }
    cur.push(k);
  }
  if (cur.length) rows.push(cur);
  rows.forEach((r) => r.sort((a, b) => a.wx - b.wx));

  const bindings: GLTFKeyBinding[] = [];

  // Row 0: Number row (Digit1..Digit0, Backspace)
  const row0Codes = [
    "Digit1", "Digit2", "Digit3", "Digit4", "Digit5",
    "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Backspace",
  ];
  rows[0]?.forEach((k, i) => {
    if (row0Codes[i]) {
      bindings.push({
        primaryCode: row0Codes[i],
        aliasCodes: row0Codes[i] === "Digit0" ? ["Minus", "Equal"] : [],
        verts: k.verts,
        wx: k.wx,
        wy: k.wy,
        wz: k.wz,
      });
    }
  });

  // Row 1: QWERTY row (Tab, Q..P)
  const row1Codes = [
    "Tab", "KeyQ", "KeyW", "KeyE", "KeyR",
    "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP",
  ];
  rows[1]?.forEach((k, i) => {
    if (row1Codes[i]) {
      bindings.push({
        primaryCode: row1Codes[i],
        aliasCodes: [],
        verts: k.verts,
        wx: k.wx,
        wy: k.wy,
        wz: k.wz,
      });
    }
  });

  // Row 2: Home row (MarginLeft, CapsLock, A..L, ;, ', Enter)
  const row2Codes = [
    "MarginLeft", "CapsLock", "KeyA", "KeyS", "KeyD",
    "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL",
    "Semicolon", "Quote", "Enter",
  ];
  rows[2]?.forEach((k, i) => {
    if (row2Codes[i]) {
      bindings.push({
        primaryCode: row2Codes[i],
        aliasCodes: row2Codes[i] === "Enter" ? ["NumpadEnter"] : [],
        verts: k.verts,
        wx: k.wx,
        wy: k.wy,
        wz: k.wz,
      });
    }
  });

  // Row 3: Bottom row (Z..Slash)
  const row3Codes = [
    "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB",
    "KeyN", "KeyM", "Comma", "Period", "Slash",
  ];
  rows[3]?.forEach((k, i) => {
    if (row3Codes[i]) {
      bindings.push({
        primaryCode: row3Codes[i],
        aliasCodes: [],
        verts: k.verts,
        wx: k.wx,
        wy: k.wy,
        wz: k.wz,
      });
    }
  });

  // Row 4: Shift keys (ShiftLeft, ShiftRight)
  if (rows[4]?.[0]) {
    bindings.push({
      primaryCode: "ShiftLeft",
      aliasCodes: [],
      verts: rows[4][0].verts,
      wx: rows[4][0].wx,
      wy: rows[4][0].wy,
      wz: rows[4][0].wz,
    });
  }
  if (rows[4]?.[1]) {
    bindings.push({
      primaryCode: "ShiftRight",
      aliasCodes: [],
      verts: rows[4][1].verts,
      wx: rows[4][1].wx,
      wy: rows[4][1].wy,
      wz: rows[4][1].wz,
    });
  }

  // Row 5: Spacebar
  if (rows[5]?.[0]) {
    bindings.push({
      primaryCode: "Space",
      aliasCodes: [],
      verts: rows[5][0].verts,
      wx: rows[5][0].wx,
      wy: rows[5][0].wy,
      wz: rows[5][0].wz,
    });
  }

  return bindings;
}

/**
 * 1930s Vintage Mechanical Typewriter 3D Model
 * Model by Kuba Wojcik (CC-BY-4.0)
 * Optimized WebP single-binary GLB (3.13 MB)
 * Integrated with Platen real-time carriage escapement and interactive paper feed.
 */
// Canvas texture cache for Standart Portable gold decal
let cachedDecalTexture: THREE.CanvasTexture | null = null;

function getStandartDecalTexture(): THREE.CanvasTexture {
  if (cachedDecalTexture) return cachedDecalTexture;

  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, 1024, 128);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const text = "Standart Portable Typewriter";

  // Deep letterpress drop shadow
  ctx.font = "bold 58px 'Cinzel', 'Playfair Display', 'Baskerville', 'Georgia', serif";
  ctx.fillStyle = "rgba(0, 0, 0, 0.9)";
  ctx.fillText(text, 512, 67);

  // Gilded metallic gold gradient fill
  const grad = ctx.createLinearGradient(0, 28, 0, 96);
  grad.addColorStop(0.0, "#fff0b3");
  grad.addColorStop(0.3, "#e6c25e");
  grad.addColorStop(0.7, "#c99a32");
  grad.addColorStop(1.0, "#8a6114");

  ctx.fillStyle = grad;
  ctx.fillText(text, 512, 64);

  // Fine specular line
  ctx.lineWidth = 1.0;
  ctx.strokeStyle = "rgba(255, 245, 200, 0.55)";
  ctx.strokeText(text, 512, 64);

  cachedDecalTexture = new THREE.CanvasTexture(canvas);
  cachedDecalTexture.colorSpace = THREE.SRGBColorSpace;
  return cachedDecalTexture;
}

export function VintageTypewriterModel({
  position = [0, 2.4, 3.2],
  rotation = [0, 0, 0],
  scale = 64,
  visible = true,
}: VintageTypewriterModelProps) {
  const groupRef = useRef<THREE.Group>(null);
  const carriageRef = useRef<THREE.Object3D | null>(null);
  const typebarsRef = useRef<THREE.Object3D | null>(null);
  const carriageOriginX = useRef<number>(0);
  const typebarsOriginY = useRef<number>(0);
  const typebarsOriginZ = useRef<number>(0);
  const paperLineRef = useRef<number>(0);

  const bodyMeshRef = useRef<THREE.Mesh | null>(null);
  const keyBindingsRef = useRef<GLTFKeyBinding[] | null>(null);
  const basePositionsRef = useRef<Float32Array | null>(null);
  const prevDipsRef = useRef<Float32Array | null>(null);

  const core = useMemo(() => getCore(), []);
  const reflectionsEnabled = useStore((s) => s.reflectionsEnabled);
  const reflectionIntensity = useStore((s) => s.reflectionIntensity);
  const feedMode = useStore((s) => s.feedMode);

  const decalTexture = useMemo(() => getStandartDecalTexture(), []);

  // Load the optimized GLB asset from /models/typewriter_1930s.glb
  const { scene } = useGLTF("/models/typewriter_1930s.glb");

  // Build live interactive paper mesh matching the Standart platen curvature in both sheet and scroll modes
  const paperMesh = useMemo(() => {
    return buildPaperMesh(
      core.paper,
      {
        platenCenter: new THREE.Vector3(0, 6.35, -7.90),
        platenRadius: 2.15,
        feedAngle: Math.PI / 3.6,
        trayLength: 8.5,
        uprightLength: 32.0,
      },
      {
        platenCenter: new THREE.Vector3(0, 6.35, -7.90),
        platenRadius: 2.15 + 0.08,
        topCenter: new THREE.Vector3(0, 6.35 + 9.5, -7.90 - 1.2),
        topRadius: 0.45,
      },
    );
  }, [core.paper]);

  useEffect(() => {
    core.paper.setFeedMode(feedMode);
  }, [core.paper, feedMode]);

  useEffect(() => {
    if (!scene) return;

    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        if (mesh.material) {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          // Upgrade to MeshPhysicalMaterial for authentic high-gloss automotive lacquer and chrome
          if (!(mat instanceof THREE.MeshPhysicalMaterial)) {
            const physicalMat = new THREE.MeshPhysicalMaterial({
              map: mat.map,
              normalMap: mat.normalMap,
              normalScale: mat.normalScale ? mat.normalScale.clone().multiplyScalar(1.2) : new THREE.Vector2(1.2, 1.2),
              metalnessMap: mat.metalnessMap,
              roughnessMap: mat.roughnessMap,
              roughness: 1.0,
              metalness: 1.0,
              clearcoat: 0.95,
              clearcoatRoughness: 0.08,
              reflectivity: 0.92,
              envMapIntensity: reflectionsEnabled ? Math.max(1.15, reflectionIntensity * 1.5) : 0.85,
              transparent: false,
              depthWrite: true,
            });
            if (physicalMat.map) {
              physicalMat.map.colorSpace = THREE.SRGBColorSpace;
            }
            mesh.material = physicalMat;
          } else {
            mat.envMapIntensity = reflectionsEnabled ? Math.max(1.15, reflectionIntensity * 1.5) : 0.85;
            mat.needsUpdate = true;
          }
        }
      }
    });

    // Locate the movable carriage assembly (Object_4)
    const carriage = scene.getObjectByName("Object_4");
    if (carriage) {
      carriageRef.current = carriage;
      carriageOriginX.current = carriage.position.x;
    }

    // Locate the typebar basket (Object_5) for kinetic strike pulses
    const typebars = scene.getObjectByName("Object_5");
    if (typebars) {
      typebarsRef.current = typebars;
      typebarsOriginY.current = typebars.position.y;
      typebarsOriginZ.current = typebars.position.z;
    }

    // Locate the typewriter keyboard chassis (Object_3) and build key geometry bindings
    const bodyMesh = scene.getObjectByName("Object_3") as THREE.Mesh | null;
    if (bodyMesh && bodyMesh.geometry) {
      bodyMeshRef.current = bodyMesh;
      const geom = bodyMesh.geometry;
      if (geom.attributes.position && geom.index) {
        basePositionsRef.current = new Float32Array(geom.attributes.position.array);
        const bindings = buildGLTFKeyMap(
          geom.attributes.position as THREE.BufferAttribute,
          geom.index as THREE.BufferAttribute,
        );
        keyBindingsRef.current = bindings;
        prevDipsRef.current = new Float32Array(bindings.length);

        const targets: GLTFKeyTarget[] = bindings.map((b) => ({
          code: b.primaryCode,
          worldCenter: new THREE.Vector3(b.wx, b.wy + 2.4, b.wz + 3.2),
        }));
        setGLTFData(scene, targets);
      }
    }

    return () => {
      setGLTFData(null, null);
      if (bodyMeshRef.current && basePositionsRef.current) {
        const geom = bodyMeshRef.current.geometry;
        const posAttr = geom.attributes.position as THREE.BufferAttribute;
        (posAttr.array as Float32Array).set(basePositionsRef.current);
        posAttr.needsUpdate = true;
      }
    };
  }, [scene, reflectionsEnabled, reflectionIntensity]);

  // Synchronize carriage slide, paper scroll, and kinetic typebar strikes
  useFrame((_, delta) => {
    try {
      const { machine, manuscript } = core;
      const state = useStore.getState();
      const deltaMs = Math.min(delta * 1e3, 100);

      const col = machine.carriageCols ?? 0;
      // In local coordinates of Object_4, step matches ~0.28cm character pitch
      const step = 0.0964;
      const targetLocalX = carriageOriginX.current - col * step;
      if (carriageRef.current) {
        carriageRef.current.position.x += (targetLocalX - carriageRef.current.position.x) * 0.35;

        // Paper travels horizontally with the carriage
        const carriageWorldX = (carriageRef.current.position.x - carriageOriginX.current) * 2.905;
        paperMesh.mesh.position.x = carriageWorldX;
      }

      // Paper scroll easing
      const activeGlobalLine =
        state.feedMode === "scroll"
          ? manuscript.cursor.page * manuscript.maxLines + manuscript.cursor.line
          : manuscript.cursor.line;
      paperLineRef.current += (activeGlobalLine - paperLineRef.current) * Math.min(1, deltaMs / 90);
      if (Math.abs(paperLineRef.current - activeGlobalLine) < 0.002) paperLineRef.current = activeGlobalLine;
      paperMesh.update(paperLineRef.current, state.feedMode);

      // Kinetic typebar basket impulse on active keystrokes (lifting upward and towards platen)
      if (typebarsRef.current && machine.actors && machine.actors.length > 0) {
        const actor = machine.actors[0];
        const progress = Math.min(1, Math.max(0, (machine.now - actor.start) / 120));
        const strike = Math.sin(progress * Math.PI) * 0.035;
        typebarsRef.current.position.y = typebarsOriginY.current + strike * 0.5;
        typebarsRef.current.position.z = typebarsOriginZ.current + strike * 0.7;
      } else if (typebarsRef.current) {
        typebarsRef.current.position.y += (typebarsOriginY.current - typebarsRef.current.position.y) * 0.3;
        typebarsRef.current.position.z += (typebarsOriginZ.current - typebarsRef.current.position.z) * 0.3;
      }

      // Kinetic key depression and spring return animation for GLTF model keys
      if (bodyMeshRef.current && keyBindingsRef.current && basePositionsRef.current && prevDipsRef.current) {
        const geom = bodyMeshRef.current.geometry;
        const posAttr = geom.attributes.position as THREE.BufferAttribute;
        const posArray = posAttr.array as Float32Array;
        const basePos = basePositionsRef.current;
        const bindings = keyBindingsRef.current;
        const prevDips = prevDipsRef.current;
        let anyMoved = false;

        for (let b = 0; b < bindings.length; b++) {
          const binding = bindings[b];
          let dip = machine.keyDip(binding.primaryCode);
          if (binding.aliasCodes.length > 0) {
            for (let a = 0; a < binding.aliasCodes.length; a++) {
              const aDip = machine.keyDip(binding.aliasCodes[a]);
              if (aDip > dip) dip = aDip;
            }
          }

          const prevDip = prevDips[b];
          if (dip > 0.0001 || prevDip > 0.0001) {
            anyMoved = true;
            prevDips[b] = dip;
            // In Object_3 local coordinates, downward travel is along -Z
            const travelLocal = dip * 0.065;
            const verts = binding.verts;
            for (let i = 0; i < verts.length; i++) {
              const vIdx = verts[i] * 3 + 2;
              posArray[vIdx] = basePos[vIdx] - travelLocal;
            }
          }
        }

        if (anyMoved) {
          posAttr.needsUpdate = true;
        }
      }
    } catch {
      // Core not yet initialized or passive mode
    }
  });

  return (
    <group ref={groupRef} position={position} rotation={rotation} visible={visible}>
      <primitive object={scene} scale={scale} />
      <primitive object={paperMesh.mesh} />

      {/* Authentic Gilded Gold Decal on Front Apron Lip matching Reference Photos */}
      <mesh position={[0, 1.20, 10.12]} rotation={[0, 0, 0]}>
        <planeGeometry args={[5.4, 0.72]} />
        <meshStandardMaterial
          map={decalTexture}
          roughness={0.22}
          metalness={0.94}
          transparent
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

// Preload the asset
useGLTF.preload("/models/typewriter_1930s.glb");
