import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { useThree } from "@react-three/fiber";
import { useStore } from "../app/store";
import { PAPER_TEXTURE_PRESETS } from "../machine/constants";
import { applyReflectionSettings, buildMaterials } from "./Materials";

/** Procedural dark saddle leather blotter texture with fine grain and stitched border. */
function buildLeatherBlotterMaps() {
  const w = 1024;
  const h = 768;
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = w;
  mapCanvas.height = h;
  const ctx = mapCanvas.getContext("2d")!;

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 60, w * 0.5, h * 0.5, w * 0.62);
  grad.addColorStop(0, "#241d18");
  grad.addColorStop(0.65, "#1b1512");
  grad.addColorStop(1, "#130f0c");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  let seed = 313;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // Pebble leather micro-grain
  for (let i = 0; i < 6500; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 0.8 + rand() * 1.8;
    const a = 0.02 + rand() * 0.04;
    ctx.fillStyle = rand() > 0.5 ? `rgba(110, 86, 62, ${a})` : `rgba(8, 6, 5, ${a * 1.3})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle debossed border line
  ctx.strokeStyle = "rgba(182, 146, 94, 0.22)";
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  // Saddle stitching around perimeter
  ctx.strokeStyle = "rgba(196, 158, 102, 0.48)";
  ctx.lineWidth = 2.2;
  ctx.setLineDash([9, 8]);
  ctx.strokeRect(30, 30, w - 60, h - 60);
  ctx.setLineDash([]);

  const colorMap = new THREE.CanvasTexture(mapCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 4;
  return colorMap;
}

/** Soft radial glow texture for the banker's lamp bulb halo and warm desk pool. */
function buildRadialGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, "rgba(255, 240, 200, 0.95)");
  grad.addColorStop(0.22, "rgba(255, 198, 120, 0.58)");
  grad.addColorStop(0.55, "rgba(255, 162, 82, 0.16)");
  grad.addColorStop(1.0, "rgba(255, 140, 60, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Museum & studio lighting: offline PMREM studio environment + warm key spot, fill, and rim lights. */
export function Lighting() {
  const keySpot = useRef<THREE.SpotLight>(null);
  const { gl, scene } = useThree();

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

  const envTexture = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const target = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();
    return target.texture;
  }, [gl]);

  useEffect(() => {
    if (reflectionsEnabled && effectiveReflection > 0) {
      scene.environment = envTexture;
      scene.environmentIntensity = effectiveReflection * 0.92;
    } else {
      scene.environment = null;
      scene.environmentIntensity = 0;
    }
  }, [reflectionsEnabled, effectiveReflection, envTexture, scene]);

  return (
    <group>
      {/* Studio Ambient & Hemisphere Fill */}
      <ambientLight intensity={0.42 * effectiveStudio} color={lightWarmth} />
      <hemisphereLight args={[0xdce4f0, 0x241a13, 0.44 * effectiveStudio]} />

      {/* Desk Lamp Focused Key Spotlight */}
      <spotLight
        ref={keySpot}
        position={[-23.5, 20.5, -9.5]}
        angle={0.78}
        penumbra={0.68}
        intensity={240 * effectiveDeskLamp}
        color={deskLampWarmth}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.00018}
        shadow-normalBias={0.03}
        target-position={[-1, 9, 0]}
      />
      {/* Warm localized bulb bounce near lamp shade */}
      <pointLight position={[-23.5, 19.0, -9.8]} intensity={32 * effectiveDeskLamp} distance={56} decay={1.7} color={deskLampWarmth} />

      {/* Studio Main Key Spotlight */}
      <spotLight
        position={[24, 28, 28]}
        angle={0.88}
        penumbra={0.8}
        intensity={520 * effectiveStudio}
        color={lightWarmth}
        target-position={[0, 8, 0]}
      />

      {/* Studio Key Directional Overhead */}
      <directionalLight position={[14, 28, 18]} intensity={1.15 * effectiveStudio} color={lightWarmth} />

      {/* Studio Cool Left Rim & Shoulder Highlight */}
      <directionalLight position={[-22, 22, 14]} intensity={1.15 * effectiveStudio} color={0xd0ddf0} />

      {/* Studio Soft Rear Rim Light */}
      <directionalLight position={[-12, 20, -26]} intensity={1.25 * effectiveStudio} color={0xb8c9e0} />

      {/* Studio Front Diffuse Point Fill */}
      <pointLight position={[0, 22, 24]} intensity={42 * effectiveStudio} color={lightWarmth} />
    </group>
  );
}

/** Walnut desk, stitched leather blotter, emerald brass banker's lamp with glow halo, and atelier side props. */
export function DeskSet() {
  const materials = useMemo(() => buildMaterials(), []);
  const blotterMap = useMemo(() => buildLeatherBlotterMaps(), []);
  const glowTexture = useMemo(() => buildRadialGlowTexture(), []);

  const deskLampEnabled = useStore((s) => s.deskLampEnabled);
  const deskLampIntensity = useStore((s) => s.deskLampIntensity);
  const deskLampWarmth = useStore((s) => s.deskLampWarmth);
  const reflectionsEnabled = useStore((s) => s.reflectionsEnabled);
  const reflectionIntensity = useStore((s) => s.reflectionIntensity);
  const paperTexture = useStore((s) => s.paperTexture);

  const paperPreset = PAPER_TEXTURE_PRESETS[paperTexture] ?? PAPER_TEXTURE_PRESETS.vintage;

  const lampArmGeometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.2, 0),
      new THREE.Vector3(0.4, 11.4, 0.2),
      new THREE.Vector3(3.4, 18.2, 2.4),
      new THREE.Vector3(9.4, 19.0, 6.8),
    ]);
    return new THREE.TubeGeometry(curve, 28, 0.34, 12, false);
  }, []);

  useEffect(() => {
    applyReflectionSettings(materials, reflectionsEnabled, reflectionIntensity);
  }, [materials, reflectionsEnabled, reflectionIntensity]);

  const effectiveLamp = deskLampEnabled ? deskLampIntensity : 0;
  const bulbEmissive = effectiveLamp * 3.1;
  const envI = reflectionsEnabled ? reflectionIntensity : 0;
  const brassRough = reflectionsEnabled && reflectionIntensity > 0.001 ? 0.24 : 0.6;
  const brassMetal = reflectionsEnabled && reflectionIntensity > 0.001 ? 0.92 : 0.45;

  const brassCorners: Array<[number, number]> = [
    [-22.2, -16.2],
    [22.2, -16.2],
    [-22.2, 16.2],
    [22.2, 16.2],
  ];

  return (
    <group>
      {/* Main Walnut Desk Slab */}
      <mesh position={[0, 1.2, 0]} receiveShadow>
        <boxGeometry args={[112, 2.4, 66]} />
        <primitive object={materials.wood} attach="material" />
      </mesh>
      {/* Subtle Brass Edge Trim Rail */}
      <mesh position={[0, 2.34, 33.04]} receiveShadow>
        <boxGeometry args={[112.1, 0.16, 0.12]} />
        <meshStandardMaterial color={0xb89658} roughness={brassRough} metalness={brassMetal} envMapIntensity={envI} />
      </mesh>
      {/* Dark Studio Floor */}
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[340, 340]} />
        <meshStandardMaterial color={0x0c0a09} roughness={0.96} envMapIntensity={0} />
      </mesh>

      {/* Stitched Saddle-Leather Desk Blotter beneath the typewriter */}
      <group position={[0, 2.4, 1.5]}>
        <mesh position={[0, 0.045, 0]} receiveShadow castShadow>
          <boxGeometry args={[46, 0.09, 34]} />
          <meshStandardMaterial
            map={blotterMap}
            roughness={0.82}
            metalness={0.04}
            envMapIntensity={envI * 0.25}
          />
        </mesh>
        {brassCorners.map(([cx, cz], idx) => (
          <mesh key={idx} position={[cx, 0.095, cz]} receiveShadow>
            <boxGeometry args={[1.6, 0.04, 1.6]} />
            <meshStandardMaterial
              color={0xb89658}
              roughness={brassRough}
              metalness={brassMetal}
              envMapIntensity={envI * 0.9}
            />
          </mesh>
        ))}
      </group>

      {/* Refined Vintage Emerald & Brass Banker's Lamp */}
      <group position={[-34.5, 2.4, -18.5]}>
        {/* Stepped Antique Brass Base */}
        <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[3.4, 3.85, 0.7, 32]} />
          <meshStandardMaterial color={0xa68344} roughness={brassRough} metalness={brassMetal} envMapIntensity={envI} />
        </mesh>
        <mesh position={[0, 0.95, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.55, 3.1, 0.55, 28]} />
          <meshStandardMaterial color={0xb89556} roughness={brassRough} metalness={brassMetal} envMapIntensity={envI} />
        </mesh>
        <mesh position={[0, 1.65, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.95, 1.65, 1.0, 24]} />
          <meshStandardMaterial color={0x9c7b3f} roughness={brassRough} metalness={brassMetal} envMapIntensity={envI} />
        </mesh>
        {/* Curved Brass Neck */}
        <mesh geometry={lampArmGeometry} castShadow>
          <meshStandardMaterial color={0xb49152} roughness={brassRough} metalness={brassMetal} envMapIntensity={envI} />
        </mesh>
        {/* Brass Collar Ring */}
        <mesh position={[0.42, 11.4, 0.25]} rotation={[0.08, 0, -0.1]}>
          <cylinderGeometry args={[0.58, 0.58, 0.7, 16]} />
          <meshStandardMaterial color={0xc5a261} roughness={brassRough} metalness={brassMetal} envMapIntensity={envI} />
        </mesh>
        {/* Lamp Shade Assembly aimed inward toward typewriter platen */}
        <group position={[9.8, 18.7, 7.2]} rotation={[0.42, -0.62, -0.18]}>
          {/* Classic Emerald Green Cased-Glass Banker Shade */}
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[2.45, 2.45, 9.2, 24, 1, true, Math.PI * 0.12, Math.PI * 0.76]} />
            <meshPhysicalMaterial
              color={0x125b38}
              emissive={deskLampEnabled ? 0x165e32 : 0x000000}
              emissiveIntensity={effectiveLamp * 0.48}
              roughness={0.14}
              metalness={0.05}
              clearcoat={1.0}
              clearcoatRoughness={0.08}
              envMapIntensity={envI}
              side={THREE.FrontSide}
            />
          </mesh>
          {/* Warm White Glass Inner Lining */}
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[2.36, 2.36, 9.0, 24, 1, true, Math.PI * 0.12, Math.PI * 0.76]} />
            <meshStandardMaterial
              color={0xfff3d4}
              emissive={deskLampWarmth}
              emissiveIntensity={effectiveLamp * 1.45}
              roughness={0.35}
              side={THREE.BackSide}
            />
          </mesh>
          {/* Brass End Finials */}
          <mesh position={[-4.65, 0.4, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[2.52, 2.52, 0.28, 24, 1, false, Math.PI * 0.12, Math.PI * 0.76]} />
            <meshStandardMaterial color={0xc5a261} roughness={brassRough} metalness={brassMetal} envMapIntensity={envI} />
          </mesh>
          <mesh position={[4.65, 0.4, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[2.52, 2.52, 0.28, 24, 1, false, Math.PI * 0.12, Math.PI * 0.76]} />
            <meshStandardMaterial color={0xc5a261} roughness={brassRough} metalness={brassMetal} envMapIntensity={envI} />
          </mesh>
          {/* Brass Pull-Chain Drop */}
          <mesh position={[1.8, -1.6, 0.8]}>
            <cylinderGeometry args={[0.04, 0.04, 2.4, 8]} />
            <meshStandardMaterial color={0xc5a261} roughness={brassRough} metalness={brassMetal} />
          </mesh>
          <mesh position={[1.8, -2.9, 0.8]}>
            <sphereGeometry args={[0.2, 12, 10]} />
            <meshStandardMaterial color={0xd4b06b} roughness={0.22} metalness={0.92} />
          </mesh>
          {/* Warm Glowing Filament Bulb */}
          <mesh position={[0, -0.35, 0]}>
            <sphereGeometry args={[1.05, 16, 12]} />
            <meshStandardMaterial
              color={deskLampWarmth}
              emissive={deskLampWarmth}
              emissiveIntensity={bulbEmissive}
              roughness={0.18}
              envMapIntensity={envI * 0.5}
            />
          </mesh>
          {/* Soft Additive Glow Halo Sprite */}
          {effectiveLamp > 0.02 && (
            <sprite position={[0, -0.5, 0.6]} scale={[12.5, 10.5, 1]}>
              <spriteMaterial
                map={glowTexture}
                color={deskLampWarmth}
                transparent
                opacity={Math.min(0.65, effectiveLamp * 0.48)}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </sprite>
          )}
        </group>

        {/* Warm Soft Pool Cast on Desk Beneath Shade */}
        {effectiveLamp > 0.02 && (
          <mesh position={[10.2, 0.03, 9.0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[32, 26]} />
            <meshBasicMaterial
              map={glowTexture}
              color={deskLampWarmth}
              transparent
              opacity={Math.min(0.32, effectiveLamp * 0.24)}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>

      {/* Spare Paper Stack (left-rear, tinted to active paper stock) + Brass Paperweight */}
      <group position={[-28.8, 2.4, -7.5]} rotation={[0, 0.14, 0]}>
        <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
          <boxGeometry args={[9.4, 0.7, 13.0]} />
          <meshStandardMaterial color={paperPreset.swatchHex} roughness={paperPreset.roughness} envMapIntensity={envI * 0.12} />
        </mesh>
        <mesh position={[0.18, 0.74, -0.1]} rotation={[0, -0.04, 0]} castShadow receiveShadow>
          <boxGeometry args={[9.4, 0.08, 13.0]} />
          <meshStandardMaterial color={paperPreset.stops[0]} roughness={paperPreset.roughness} envMapIntensity={envI * 0.15} />
        </mesh>
        {/* Solid Brass Paperweight Bar */}
        <mesh position={[0.2, 1.05, 1.8]} rotation={[0, 0.08, 0]} castShadow receiveShadow>
          <boxGeometry args={[5.8, 0.56, 1.15]} />
          <meshStandardMaterial color={0xb8934f} roughness={0.28} metalness={0.9} envMapIntensity={envI} />
        </mesh>
      </group>

      {/* Smoked-Glass Inkwell & Walnut Pen Tray with Fountain Pen (right-side, clear of blotter) */}
      <group position={[29.2, 2.4, -5.5]} rotation={[0, -0.22, 0]}>
        {/* Glass Inkwell Base */}
        <mesh position={[0, 0.95, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.35, 1.75, 1.9, 8]} />
          <meshPhysicalMaterial
            color={0x1b2329}
            roughness={0.12}
            metalness={0.1}
            clearcoat={1.0}
            clearcoatRoughness={0.08}
            envMapIntensity={envI}
          />
        </mesh>
        {/* Knurled Brass Inkwell Cap */}
        <mesh position={[0, 2.15, 0]} castShadow>
          <cylinderGeometry args={[0.88, 0.92, 0.55, 20]} />
          <meshStandardMaterial color={0xc09c5a} roughness={brassRough} metalness={brassMetal} envMapIntensity={envI} />
        </mesh>
        {/* Shallow Pen Tray */}
        <mesh position={[2.8, 0.22, 2.4]} rotation={[0, 0.35, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.2, 0.44, 8.6]} />
          <meshStandardMaterial color={0x2a1d14} roughness={0.55} metalness={0.05} envMapIntensity={envI * 0.3} />
        </mesh>
        {/* Fountain Pen Barrel + Gold Nib */}
        <group position={[2.8, 0.62, 2.4]} rotation={[Math.PI / 2, 0, -0.35]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.24, 0.22, 7.2, 16]} />
            <meshPhysicalMaterial color={0x181314} roughness={0.18} clearcoat={0.9} envMapIntensity={envI} />
          </mesh>
          <mesh position={[0, -1.6, 0]}>
            <cylinderGeometry args={[0.255, 0.255, 0.35, 16]} />
            <meshStandardMaterial color={0xd4af63} roughness={0.22} metalness={0.94} envMapIntensity={envI} />
          </mesh>
          <mesh position={[0, 4.0, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.21, 0.95, 12]} />
            <meshStandardMaterial color={0xd4af63} roughness={0.2} metalness={0.95} envMapIntensity={envI} />
          </mesh>
        </group>
      </group>

      {/* Slim Brushed-Brass Drafting Ruler (right-front) */}
      <group position={[29.4, 2.46, 11.2]} rotation={[0, -0.28, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[12.8, 0.12, 1.55]} />
          <meshStandardMaterial color={0xbca068} roughness={0.34} metalness={0.86} envMapIntensity={envI * 0.9} />
        </mesh>
      </group>
    </group>
  );
}
