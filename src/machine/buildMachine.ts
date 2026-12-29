import * as THREE from "three";
import { buildRearMarginRuler } from "./parts/rearMarginRuler";
import type { MachineMaterials } from "../scene/Materials";
import type { PaperTexture } from "../document/PaperTexture";
import { IME_TYPEBAR, KEYS, TYPEBAR_COUNT, type KeyDef } from "./keyboardLayout";
import { PAPER, PAPER_LENGTH_PRESETS, PAPER_TEXTURE_PRESETS } from "./constants";

/* ------------------------------------------------------------------ */
/* Layout constants                                                    */
/* ------------------------------------------------------------------ */

const KEY_SPACING = 2.02;
const ROW_POS = [
  { z: 7.05, y: 8.25 },
  { z: 9.0, y: 7.55 },
  { z: 10.95, y: 6.85 },
  { z: 12.9, y: 6.15 },
  { z: 14.75, y: 5.55 },
];
const KEY_CENTER_COL = 6.05;
export const PRINT_POINT = new THREE.Vector3(0, 14.6, -1.46);
const PLATEN = { y: 14.6, z: -3.4, r: 1.9, len: 24.4 };
const PAPER_WRAP_R = PLATEN.r + 0.06;
const TILT_ANGLE = Math.PI / 5.2; // ~34.6 degrees tilt backward matching paper table
const REAR_TAN_Y = PLATEN.y - PAPER_WRAP_R * Math.sin(TILT_ANGLE);
const REAR_TAN_Z = PLATEN.z - PAPER_WRAP_R * Math.cos(TILT_ANGLE);
const TABLE_START_D = 0.85;
const LIP_Y = REAR_TAN_Y + TABLE_START_D * Math.cos(TILT_ANGLE);
const LIP_Z = REAR_TAN_Z - TABLE_START_D * Math.sin(TILT_ANGLE);
const TABLE_LENGTH = 9.4;
const TABLE_WIDTH = 25.6;
export const BASKET_CONFIG = {
  cx: 0,
  cy: 12.8,        // Center of rear upright segment arc
  cz: -1.15,       // Standing upright flat against platen / ribbon vibrator
  radius: 5.2,     // Segment fulcrum wire radius
  arcSpan: THREE.MathUtils.degToRad(140), // 140° fan (-70° to +70°)
  total: TYPEBAR_COUNT + 1,
};

// Computes exact pivot coordinates, rest target, and kinematic orientation for slot index:
export function getBasketSlot(index: number) {
  const total = BASKET_CONFIG.total;
  const u = (index - (total - 1) / 2) / ((total - 1) / 2); // -1.0 (far left) to +1.0 (far right)
  const angle = u * (BASKET_CONFIG.arcSpan / 2);

  // 1. Pivot point P_i on the upright segment arc against the platen / vibrator:
  const px = Math.sin(angle) * BASKET_CONFIG.radius;
  const py = BASKET_CONFIG.cy - Math.cos(angle) * BASKET_CONFIG.radius;
  const pz = BASKET_CONFIG.cz + (1.0 - Math.cos(angle)) * 0.35;
  const pivot = new THREE.Vector3(px, py, pz);

  // 2. Strike target (PRINT_POINT) and strike vector:
  const strikeVector = PRINT_POINT.clone().sub(pivot);
  const barLength = strikeVector.length();
  const strikeDir = strikeVector.clone().normalize();

  // 3. Resting target R_i forming the authentic U-shaped cradle fan:
  const fanAngle = u * THREE.MathUtils.degToRad(62);
  const rx = Math.sin(fanAngle) * 7.2;
  const ry = 8.9 + (u * u) * 3.4;
  const rz = 4.9 - (u * u) * 2.6;
  const restTarget = new THREE.Vector3(rx, ry, rz);

  // Rest direction from pivot:
  const restVector = restTarget.clone().sub(pivot);
  const restDir = restVector.clone().normalize();

  // 4. Hinge axis H = restDir x strikeDir
  const hingeAxis = new THREE.Vector3().crossVectors(restDir, strikeDir).normalize();

  // Swing angle between rest and strike
  const dot = THREE.MathUtils.clamp(restDir.dot(strikeDir), -1, 1);
  const swingAngle = Math.acos(dot);

  // 5. Orthonormal Basis: Local X = HingeAxis, Local Y = RestDir, Local Z = HingeAxis x RestDir
  const zLocal = new THREE.Vector3().crossVectors(hingeAxis, restDir).normalize();
  const xLocal = hingeAxis.clone();
  const yLocal = restDir.clone();

  const basisMatrix = new THREE.Matrix4().makeBasis(xLocal, yLocal, zLocal);
  const orientation = new THREE.Quaternion().setFromRotationMatrix(basisMatrix);

  return {
    position: pivot,
    pivot,
    strikeDir,
    restDir,
    hingeAxis,
    swingAngle,
    orientation,
    basisMatrix,
    barLength,
    u,
    angle,
  };
}
const LEVER_PIVOT = { y: 5, z: -2.8 };
export const CARRIAGE_STEP = 0.2211;
export const LINE_FEED = 24.62 / 44;
export const CARRIAGE_HOME_X = 7.96;

function keyPosition(def: KeyDef): THREE.Vector3 {
  const row = ROW_POS[def.row];
  return new THREE.Vector3((def.col - KEY_CENTER_COL) * KEY_SPACING, row.y, row.z);
}

/* ------------------------------------------------------------------ */
/* Shared geometry helpers                                             */
/* ------------------------------------------------------------------ */

const textureCache = new Map<string, THREE.CanvasTexture>();

/** Keycap legend texture — crisp vintage slab-serif and sans-serif white legends on dark obsidian keycaps (matching j2xnq3rw.jpg & tfw3z7o6.jpg). */
function keycapTexture(top: string, bottom: string): THREE.CanvasTexture {
  const key = `standart|${top}|${bottom}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  // Deep obsidian concave dish shading + subtle dark inner rim ring
  const dishGrad = ctx.createRadialGradient(cx - 18, cy - 18, 12, cx, cy, 108);
  dishGrad.addColorStop(0, "rgba(26, 28, 32, 0.55)");
  dishGrad.addColorStop(0.75, "rgba(10, 11, 14, 0.75)");
  dishGrad.addColorStop(1, "rgba(6, 7, 9, 0.0)");
  ctx.fillStyle = dishGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(160, 164, 174, 0.14)";
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(cx, cy, 102, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp vintage ivory-white legend ink
  ctx.fillStyle = "#e8e4da";
  ctx.strokeStyle = "#e8e4da";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if ((top === "BACK" && bottom === "SPACE") || (top === "SHIFT" && (bottom === "LOCK" || bottom === "KEY"))) {
    ctx.font = '700 34px "Inter", "Geist", sans-serif';
    ctx.fillText(top, cx, cy - 22);
    ctx.fillText(bottom, cx, cy + 24);
  } else if (bottom && top !== bottom) {
    ctx.font = '700 54px "Courier Prime", Georgia, serif';
    ctx.fillText(top, cx, cy - 36);
    ctx.font = '700 58px "Courier Prime", Georgia, serif';
    ctx.fillText(bottom, cx, cy + 38);
  } else {
    const label = top || bottom;
    ctx.font = label.length > 2 ? '700 44px "Inter", sans-serif' : '700 92px "Courier Prime", Georgia, serif';
    ctx.fillText(label, cx, cy + 4);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  textureCache.set(key, texture);
  return texture;
}

/** Type-slug face texture (both symbols on the slug). */
function slugTexture(lower: string, upper: string): THREE.CanvasTexture {
  const key = `slug|${lower}|${upper}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 96;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#20201f";
  ctx.fillRect(0, 0, 64, 96);
  ctx.fillStyle = "#b8b2a4";
  ctx.textAlign = "center";
  ctx.font = '600 30px "Courier Prime", monospace';
  ctx.fillText(upper, 32, 36);
  ctx.fillText(lower, 32, 76);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, texture);
  return texture;
}

/** Cylinder between two points. */
function rodBetween(
  from: THREE.Vector3,
  to: THREE.Vector3,
  radius: number,
  material: THREE.Material,
  segments = 8,
): THREE.Mesh {
  const direction = to.clone().sub(from);
  const length = direction.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, segments), material);
  mesh.position.copy(from).addScaledVector(direction, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}

/** Contoured box geometry with smoothed rounded corner pillars and filleted bevels. */
function createRoundedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius = 0.4,
  bevelRadius = 0.15,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -depth / 2;
  const w = width;
  const d = depth;
  const r = Math.min(radius, w / 4, d / 4);

  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + d - r);
  shape.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  shape.lineTo(x + r, y + d);
  shape.quadraticCurveTo(x, y + d, x, y + d - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: Math.max(0.01, height - bevelRadius * 2),
    bevelEnabled: bevelRadius > 0.001,
    bevelSegments: 4,
    steps: 1,
    bevelSize: bevelRadius,
    bevelThickness: bevelRadius,
    curveSegments: 12,
  };

  const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geo.center();
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Stadium / pill-shaped geometry for the contoured black Aurelia spacebar. */
function createSpacebarGeometry(width = 13.2, height = 0.62, depth = 1.65): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const r = depth / 2;
  const straightHalf = Math.max(0.1, width / 2 - r);
  shape.absarc(straightHalf, 0, r, -Math.PI / 2, Math.PI / 2, false);
  shape.absarc(-straightHalf, 0, r, Math.PI / 2, (Math.PI * 3) / 2, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.05, height - 0.16),
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.08,
    bevelThickness: 0.08,
    curveSegments: 24,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function roundedBoxMesh(
  w: number,
  h: number,
  d: number,
  radius: number,
  bevel: number,
  material: THREE.Material,
): THREE.Mesh {
  return new THREE.Mesh(createRoundedBoxGeometry(w, h, d, radius, bevel), material);
}

function boxMesh(w: number, h: number, d: number, material: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}

/** Authentic side fender profile matching Chassis.mp4, 67ozsgeb.jpg, and fljn27vb.jpg: rear step, flat spool shoulder, sloped keyboard cheek wall, and wrap-around front corner. */
function createSideFenderGeometry(thickness = 0.92): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Coordinates in (Z, Y) where 2D x = Z in typewriter space, 2D y = Y:
  // 1. Rear lower step corner (Z = -7.0, Y = 8.4):
  shape.moveTo(-7.0, 8.4);
  // 2. Rear vertical back edge down to base (Z = -7.0, Y = 2.5):
  shape.lineTo(-7.0, 2.5);
  // 3. Bottom base line forward to front corner (Z = 16.4, Y = 2.5):
  shape.lineTo(16.4, 2.5);
  // 4. Front corner vertical rise (Z = 16.4, Y = 4.55):
  shape.lineTo(16.4, 4.55);
  // 5. Rounded front top nose transition onto sloped keyboard side wall:
  shape.quadraticCurveTo(16.4, 4.85, 15.6, 5.05);
  // 6. Smoothly sloped keyboard side cheek wall rising up to front shoulder corner (Z = 5.25, Y = 10.85):
  shape.lineTo(5.25, 10.85);
  // 7. Crisp beveled front shoulder top corner onto flat spool deck (Z = 4.65, Y = 11.25):
  shape.quadraticCurveTo(5.15, 11.25, 4.65, 11.25);
  // 8. Flat horizontal top shoulder deck under ribbon spool cup (Z = -1.6, Y = 11.25):
  shape.lineTo(-1.6, 11.25);
  // 9. Angled rear shoulder slope down to carriage rail clearance step (Z = -3.8, Y = 8.4):
  shape.lineTo(-3.8, 8.4);
  // 10. Flat rear step back to rear wall (Z = -7.0, Y = 8.4):
  shape.lineTo(-7.0, 8.4);

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.14,
    bevelThickness: 0.14,
    curveSegments: 32,
  };
  const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geo.translate(0, 0, -thickness / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Glossy black cylindrical ribbon spool cup / shroud sitting on top of the left and right shoulders
 * (exact match to 67ozsgeb.jpg, fljn27vb.jpg, ipvusne0.jpg, tfw3z7o6.jpg).
 * Features a thick beveled cylindrical outer wall, flat bottom floor, and an inner ribbon exit slot facing the basket.
 */
function createSpoolCoverLidGeometry(side: number): THREE.BufferGeometry {
  void side;
  const outerR = 2.98;
  const innerR = 2.66;
  const height = 1.62;
  const points: THREE.Vector2[] = [
    new THREE.Vector2(innerR, 0.0),
    new THREE.Vector2(outerR, 0.0),
    new THREE.Vector2(outerR, height - 0.14),
    new THREE.Vector2(outerR - 0.06, height - 0.04),
    new THREE.Vector2((outerR + innerR) * 0.5, height),
    new THREE.Vector2(innerR + 0.04, height - 0.04),
    new THREE.Vector2(innerR, height - 0.14),
    new THREE.Vector2(innerR, 0.0),
  ];
  const geo = new THREE.LatheGeometry(points, 48);
  geo.computeVertexNormals();
  return geo;
}

/** Top deck plate cover with circular cutout hole for recessed ribbon spool basin underneath the spool cup. */
function createDeckPlateCoverGeometry(basinX: number, w = 12.0, d = 6.8): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const x0 = -w / 2;
  const z0 = -d / 2;
  const r = 0.35;

  shape.moveTo(x0 + r, z0);
  shape.lineTo(x0 + w - r, z0);
  shape.quadraticCurveTo(x0 + w, z0, x0 + w, z0 + r);
  shape.lineTo(x0 + w, z0 + d - r);
  shape.quadraticCurveTo(x0 + w, z0 + d, x0 + w - r, z0 + d);
  shape.lineTo(x0 + r, z0 + d);
  shape.quadraticCurveTo(x0, z0 + d, x0, z0 + d - r);
  shape.lineTo(x0, z0 + r);
  shape.quadraticCurveTo(x0, z0, x0 + r, z0);

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: 0.20,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    curveSegments: 28,
  };
  void basinX;
  const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geo.translate(0, 0, -0.10);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Crisp shoulder hood cowl with vertical front brow wall, stepped lower keyboard ledge, and flat top spool deck
 * (matching ohf3lpe6.jpg, 67ozsgeb.jpg, fljn27vb.jpg, tfw3z7o6.jpg).
 */
function createContouredDeckCowlGeometry(width = 12.0): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Coordinates in (Z, Y) where x = Z in typewriter space, y = Y:
  // 1. Rear lower corner behind spool deck:
  shape.moveTo(-3.8, 8.4);
  // 2. Drop to internal chassis floor clearance above key levers:
  shape.lineTo(-3.8, 6.2);
  // 3. Forward along stepped brow ledge behind Row 0 keys (Z = 5.95, Y = 6.2):
  shape.lineTo(5.95, 6.2);
  // 4. Stepped horizontal ledge riser behind top row of keys (Z = 5.95, Y = 6.85):
  shape.lineTo(5.95, 6.85);
  shape.lineTo(5.25, 6.85);
  // 5. Crisp vertical front brow wall rising behind top row of keys (Z = 5.25, Y = 10.85):
  shape.lineTo(5.25, 10.85);
  // 6. Tight beveled top brow corner onto flat horizontal shoulder deck (Z = 4.75, Y = 11.25):
  shape.quadraticCurveTo(5.25, 11.25, 4.75, 11.25);
  // 7. Flat horizontal shoulder deck back to rear slope (Z = -1.6, Y = 11.25):
  shape.lineTo(-1.6, 11.25);
  // 8. Angled rear slope down to -3.8, 8.4:
  shape.lineTo(-3.8, 8.4);
  shape.closePath();

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: width,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.12,
    bevelThickness: 0.12,
    curveSegments: 28,
  };
  const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth U-shaped typebar basket recess wall and stepped lower brow ledge bridging between the left and right shoulder cowls
 * (exact match to ohf3lpe6.jpg, 67ozsgeb.jpg, ipvusne0.jpg).
 */
export function createUnderBasketCowlGeometry(width = 14.4, thickness = 0.28): THREE.BufferGeometry {
  const nu = 48;
  const nv = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const halfW = width / 2; // 7.2

  // Profile across v in [0..1] at each horizontal station u in [-1..1]:
  // 1. Vertical U-shaped recess wall hugging the outside of the typebar fan from (xRim, yRim, zRim) straight down to y = 6.85
  // 2. Flat horizontal shelf at y = 6.85 extending forward from zRim to z = 5.95 (completely below all typebars)
  // 3. Short vertical front riser at z = 5.95 from y = 6.85 down to y = 6.20 behind Row 0 keys (matching ohf3lpe6.jpg).
  function evalPoint(u: number, v: number, layer: number): THREE.Vector3 {
    const u2 = u * u;
    const xRim = Math.sin(u * (Math.PI * 0.5)) * halfW;
    const zRim = (1 - u2) * 5.15 + u2 * 1.65;
    const yRim = (1 - u2) * 7.15 + u2 * 11.25;

    let y: number;
    let z: number;

    if (v <= 0.45) {
      // 1. Vertical U-shaped recess wall dropping straight down from yRim to 6.85 at (xRim, zRim)
      const t = v / 0.45;
      y = (1 - t) * yRim + t * 6.85;
      z = zRim;
    } else if (v <= 0.78) {
      // 2. Flat horizontal stepped brow shelf at y = 6.85 from z = zRim forward to z = 5.95
      const t = (v - 0.45) / 0.33;
      y = 6.85;
      z = (1 - t) * zRim + t * 5.95;
    } else {
      // 3. Short vertical front riser behind Row 0 keys (z = 5.95, y = 6.85 -> 6.20)
      const t = (v - 0.78) / 0.22;
      y = 6.85 - t * (6.85 - 6.20);
      z = 5.95;
    }

    return new THREE.Vector3(xRim, y - layer * (thickness * 0.5), z - layer * thickness);
  }

  for (let iv = 0; iv <= nv; iv++) {
    const v = iv / nv;
    for (let iu = 0; iu <= nu; iu++) {
      const u = (iu / nu) * 2 - 1;
      const p = evalPoint(u, v, 0);
      positions.push(p.x, p.y, p.z);
      uvs.push(u * 0.5 + 0.5, v);
    }
  }

  const offset = (nu + 1) * (nv + 1);
  for (let iv = 0; iv <= nv; iv++) {
    const v = iv / nv;
    for (let iu = 0; iu <= nu; iu++) {
      const u = (iu / nu) * 2 - 1;
      const p = evalPoint(u, v, 1);
      positions.push(p.x, p.y, p.z);
      uvs.push(u * 0.5 + 0.5, v);
    }
  }

  const rowStride = nu + 1;
  for (let iv = 0; iv < nv; iv++) {
    for (let iu = 0; iu < nu; iu++) {
      const a = iv * rowStride + iu;
      const b = (iv + 1) * rowStride + iu;
      const c = (iv + 1) * rowStride + (iu + 1);
      const d = iv * rowStride + (iu + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  for (let iv = 0; iv < nv; iv++) {
    for (let iu = 0; iu < nu; iu++) {
      const a = offset + iv * rowStride + iu;
      const b = offset + (iv + 1) * rowStride + iu;
      const c = offset + (iv + 1) * rowStride + (iu + 1);
      const d = offset + iv * rowStride + (iu + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const frontTopStart = nv * rowStride;
  const frontBotStart = offset + nv * rowStride;
  for (let iu = 0; iu < nu; iu++) {
    const t0 = frontTopStart + iu;
    const t1 = frontTopStart + iu + 1;
    const b0 = frontBotStart + iu;
    const b1 = frontBotStart + iu + 1;
    indices.push(t0, t1, b0);
    indices.push(t1, b1, b0);
  }

  for (let iu = 0; iu < nu; iu++) {
    const t0 = iu;
    const t1 = iu + 1;
    const b0 = offset + iu;
    const b1 = offset + iu + 1;
    indices.push(t0, b0, t1);
    indices.push(t1, b0, b1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Authentic stamped sheet-metal straight planar typebar. */
function createStraightTypebarGeometry(barLength = 7.4): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const rPivot = 0.22;
  shape.absarc(0, 0, rPivot, -Math.PI / 2, Math.PI / 2, false);
  shape.lineTo(0.048, barLength * 0.35);
  shape.lineTo(0.038, barLength);
  shape.lineTo(-0.038, barLength);
  shape.lineTo(-0.048, barLength * 0.35);
  shape.lineTo(-rPivot, 0);
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.08, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: 0.08,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.012,
    bevelThickness: 0.012,
  };

  const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geo.translate(0, 0, -0.04);
  geo.computeVertexNormals();
  return geo;
}

/** Authentic stamped sheet-steel key lever with horizontal beam and 90-degree curved elbow riser. */
function createKeyLeverGeometry(dy: number, dz: number, thickness = 0.055): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const beamH = 0.38;
  const riserW = 0.28;

  shape.moveTo(-1.9, 0.22);
  shape.lineTo(0.0, 0.20);
  shape.lineTo(dz - riserW - 0.7, 0.18);
  shape.quadraticCurveTo(dz - riserW, 0.22, dz - riserW, Math.max(0.3, dy * 0.45));
  shape.lineTo(dz - riserW, dy - 0.05);
  shape.lineTo(dz, dy - 0.05);
  shape.lineTo(dz, Math.max(0.3, dy * 0.45));
  shape.quadraticCurveTo(dz, -beamH, dz - riserW - 0.7, -beamH);
  shape.lineTo(0.0, -beamH);
  shape.lineTo(-1.9, -0.06);
  shape.closePath();

  const fulcrumHole = new THREE.Path();
  fulcrumHole.absarc(0, 0, 0.09, 0, Math.PI * 2, true);
  shape.holes.push(fulcrumHole);

  const tailHole = new THREE.Path();
  tailHole.absarc(-1.6, 0.08, 0.05, 0, Math.PI * 2, true);
  shape.holes.push(tailHole);

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.012,
    bevelThickness: 0.012,
  };
  const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geo.translate(0, 0, -thickness / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Authentic vintage stamped sheet-metal ribbon spool flange disc with 4 curved window cutouts and drive pin holes. */
function createRibbonSpoolFlangeGeometry(radius = 2.45, thickness = 0.065): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, radius, 0, Math.PI * 2, false);

  const centerHole = new THREE.Path();
  centerHole.absarc(0, 0, 0.36, 0, Math.PI * 2, true);
  shape.holes.push(centerHole);

  const numPorts = 4;
  const innerR = 0.92;
  const outerR = 1.98;
  const portAngle = (Math.PI * 2) / numPorts;
  const gap = 0.32;

  for (let i = 0; i < numPorts; i++) {
    const aStart = i * portAngle + gap / 2;
    const aEnd = (i + 1) * portAngle - gap / 2;
    const port = new THREE.Path();
    port.absarc(0, 0, innerR, aStart, aEnd, false);
    port.absarc(0, 0, outerR, aEnd, aStart, true);
    port.closePath();
    shape.holes.push(port);
  }

  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const pinHole = new THREE.Path();
    pinHole.absarc(Math.cos(a) * 0.64, Math.sin(a) * 0.64, 0.085, 0, Math.PI * 2, true);
    shape.holes.push(pinHole);
  }

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.012,
    bevelThickness: 0.012,
    curveSegments: 36,
  };
  const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geo.translate(0, 0, -thickness / 2);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Lathed knurled brass/nickel thumb nut for spool retention. */
function createKnurledNutGeometry(radius = 0.52, height = 0.32): THREE.BufferGeometry {
  const points: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(radius * 0.72, 0.0),
    new THREE.Vector2(radius * 0.96, 0.04),
    new THREE.Vector2(radius, 0.08),
    new THREE.Vector2(radius, height - 0.08),
    new THREE.Vector2(radius * 0.92, height - 0.02),
    new THREE.Vector2(radius * 0.62, height),
    new THREE.Vector2(0.0, height),
  ];
  const geo = new THREE.LatheGeometry(points, 32);
  geo.computeVertexNormals();
  return geo;
}

let _woundRibbonTexture: THREE.CanvasTexture | null = null;
/** Concentric wound woven cloth typewriter ribbon texture with fibrous grain and inking saturation. */
function getWoundRibbonTexture(size = 512): THREE.CanvasTexture {
  if (_woundRibbonTexture) return _woundRibbonTexture;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#121316";
  ctx.fillRect(0, 0, size, size);

  let s = 171;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let y = 0; y < size; y++) {
    const val = 18 + Math.floor((rand() - 0.5) * 10);
    ctx.fillStyle = `rgb(${val},${val + 1},${val + 3})`;
    ctx.fillRect(0, y, size, 1);
  }

  for (let x = 0; x < size; x += 3) {
    ctx.fillStyle = `rgba(255,255,255,0.04)`;
    ctx.fillRect(x, 0, 1, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  _woundRibbonTexture = texture;
  return texture;
}

/** Knurled vintage Bakelite platen hand wheel with recessed flat center cup matching Aurelia reference. */
function createKnurledPlatenKnobGeometry(r = 1.42, len = 1.05): THREE.BufferGeometry {
  const points: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(r * 0.65, 0.0),
    new THREE.Vector2(r * 0.94, 0.08),
    new THREE.Vector2(r, 0.18),
    new THREE.Vector2(r, len - 0.20),
    new THREE.Vector2(r * 0.92, len - 0.06),
    new THREE.Vector2(r * 0.72, len),
    new THREE.Vector2(r * 0.64, len - 0.16),
    new THREE.Vector2(0.0, len - 0.16),
  ];
  const geo = new THREE.LatheGeometry(points, 36);
  geo.computeVertexNormals();
  return geo;
}

let _paperTableScaleTexture: THREE.CanvasTexture | null = null;
/**
 * Aurelia paper rest table texture:
 * Weathered satin-black metal backing with the iconic gold cursive "Aurelia" script logo centered across the front!
 */
function getPaperTableScaleTexture(): THREE.CanvasTexture {
  if (_paperTableScaleTexture) return _paperTableScaleTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext("2d")!;

  // Dark weathered satin-black lacquered metal backing
  const bgGrad = ctx.createLinearGradient(0, 0, 0, 384);
  bgGrad.addColorStop(0, "#24262b");
  bgGrad.addColorStop(0.35, "#191a1e");
  bgGrad.addColorStop(1, "#131417");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1024, 384);

  // Subtle metallic edge wear & micro-scratches along top lip
  ctx.strokeStyle = "rgba(210, 214, 224, 0.14)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, 8);
  ctx.lineTo(1004, 8);
  ctx.stroke();

  let s = 409;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < 160; i++) {
    const x = rand() * 1024;
    const y = rand() * 384;
    ctx.strokeStyle = `rgba(220,224,232,${0.02 + rand() * 0.05})`;
    ctx.lineWidth = 0.6 + rand() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 38, y + (rand() - 0.5) * 14);
    ctx.stroke();
  }

  // Iconic vintage gold cursive "Platen 3D" script on the upper section of the paper table above the resting paper sheet
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const goldGrad = ctx.createLinearGradient(260, 40, 764, 180);
  goldGrad.addColorStop(0, "#f3d58d");
  goldGrad.addColorStop(0.5, "#dfb564");
  goldGrad.addColorStop(1, "#c89b48");

  // Slight italic shear for authentic vintage brush script look
  ctx.translate(512, 86);
  ctx.transform(1, -0.04, -0.18, 1, 0, 0);

  // Subtle dark drop shadow for gold leaf depth
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.font = "italic 700 112px 'Cormorant Garamond', 'Playfair Display', Georgia, serif";
  ctx.fillText("Platen 3D", 3, 4);

  // Rich gold leaf fill + stroke to give bold vintage script weight
  ctx.fillStyle = goldGrad;
  ctx.strokeStyle = "#e8c274";
  ctx.lineWidth = 3.0;
  ctx.fillText("Platen 3D", 0, 0);
  ctx.strokeText("Platen 3D", 0, 0);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  _paperTableScaleTexture = texture;
  return texture;
}

let _frontBailScaleTexture: THREE.CanvasTexture | null = null;
/** Crisp silver/white graduated column ruler scale (10..80) for the front paper bail bar. */
function getFrontBailScaleTexture(): THREE.CanvasTexture {
  if (_frontBailScaleTexture) return _frontBailScaleTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#b8bcc4";
  ctx.fillRect(0, 0, 1024, 64);

  ctx.fillStyle = "#18191c";
  ctx.font = '700 22px "Courier Prime", monospace';
  ctx.textAlign = "center";

  const totalCols = 85;
  const startX = 36;
  const endX = 988;
  const colStep = (endX - startX) / totalCols;

  for (let c = 0; c <= totalCols; c++) {
    const x = startX + c * colStep;
    const isMajor = c % 10 === 0;
    const isMid = c % 5 === 0;
    const tickH = isMajor ? 28 : isMid ? 20 : 12;

    ctx.strokeStyle = "#141518";
    ctx.lineWidth = isMajor ? 2.5 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x, 64 - tickH);
    ctx.stroke();

    if (isMajor && c >= 10 && c <= 80) {
      ctx.fillText(String(c), x + 14, 24);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  _frontBailScaleTexture = texture;
  return texture;
}

let _rearMarginScaleTexture: THREE.CanvasTexture | null = null;
/** Rear graduated margin stop ruler bar texture (`80 60 50 40 30 20 10 0`) matching Image 8 & Image 1. */
function getRearMarginScaleTexture(): THREE.CanvasTexture {
  if (_rearMarginScaleTexture) return _rearMarginScaleTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;

  // Weathered dark steel bar background
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "#4a4d54");
  grad.addColorStop(0.5, "#34363b");
  grad.addColorStop(1, "#26282c");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 128);

  // Top and bottom graduation ticks + reverse-order numbers 80..0
  const totalCols = 90;
  const startX = 64;
  const endX = 960;
  const colStep = (endX - startX) / totalCols;

  ctx.font = '600 26px "Inter", "Courier Prime", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let i = 0; i <= totalCols; i++) {
    const colVal = 90 - i; // 90 on left down to 0 on right (seen from rear)
    const x = startX + i * colStep;
    const isMajor = colVal % 10 === 0;
    const isMid = colVal % 5 === 0;
    const topTick = isMajor ? 28 : isMid ? 20 : 14;
    const botTick = isMajor ? 24 : 14;

    ctx.strokeStyle = "#151619";
    ctx.lineWidth = isMajor ? 3 : 1.8;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, topTick);
    ctx.moveTo(x, 128);
    ctx.lineTo(x, 128 - botTick);
    ctx.stroke();

    // Crisp engraved highlight next to each groove
    ctx.strokeStyle = "rgba(210, 214, 222, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 1.5, 0);
    ctx.lineTo(x + 1.5, topTick);
    ctx.stroke();

    if (isMajor && colVal <= 80 && colVal >= 0 && colVal !== 70) {
      ctx.fillStyle = "#111214";
      ctx.fillText(String(colVal), x + 1, 67);
      ctx.fillStyle = "#adb1ba";
      ctx.fillText(String(colVal), x, 65);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  _rearMarginScaleTexture = texture;
  return texture;
}

let _rossiMedallionTexture: THREE.CanvasTexture | null = null;
/**
 * Circular gold fountain-pen emblem decal ("ROSSI SCRIVANO") on the right front shoulder slope of the Aurelia hood.
 */
function getRossiScrivanoMedallionTexture(): THREE.CanvasTexture {
  if (_rossiMedallionTexture) return _rossiMedallionTexture;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2 - 18;
  const rOuter = 168;
  const rInner = 152;
  const gold = "#e5c168";

  ctx.strokeStyle = gold;
  ctx.fillStyle = gold;

  // Double concentric gold circles
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
  ctx.stroke();

  // Diagonal vintage fountain pen illustration (pointing bottom-left, nib & barrel)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-Math.PI / 5.5); // ~-33 deg diagonal

  // Pen barrel & cap extending right-upward
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-40, -18);
  ctx.lineTo(130, -24);
  ctx.quadraticCurveTo(168, -24, 174, 0);
  ctx.quadraticCurveTo(168, 24, 130, 24);
  ctx.lineTo(-40, 18);
  ctx.closePath();
  ctx.fillStyle = "rgba(20, 20, 24, 0.85)";
  ctx.fill();
  ctx.stroke();

  // Cap clip & decorative cap band rings
  ctx.beginPath();
  ctx.moveTo(22, -22);
  ctx.lineTo(22, 22);
  ctx.moveTo(34, -22);
  ctx.lineTo(34, 22);
  ctx.moveTo(50, -10);
  ctx.lineTo(136, -10);
  ctx.stroke();

  // Grip section collar
  ctx.beginPath();
  ctx.moveTo(-40, -15);
  ctx.lineTo(-76, -11);
  ctx.lineTo(-76, 11);
  ctx.lineTo(-40, 15);
  ctx.stroke();

  // Fountain pen nib (pointing left)
  ctx.beginPath();
  ctx.moveTo(-76, -11);
  ctx.lineTo(-115, -19);
  ctx.lineTo(-168, 0);
  ctx.lineTo(-115, 19);
  ctx.lineTo(-76, 11);
  ctx.closePath();
  ctx.fillStyle = "rgba(20, 20, 24, 0.85)";
  ctx.fill();
  ctx.stroke();

  // Nib breather hole & slit
  ctx.beginPath();
  ctx.moveTo(-168, 0);
  ctx.lineTo(-112, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-108, 0, 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Curved text "ROSSI SCRIVANO" along bottom arc outside the circle
  const text = "ROSSI SCRIVANO";
  ctx.font = "700 34px 'Cormorant Garamond', Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const textRadius = rOuter + 28;
  const totalAngle = 1.28; // radians span along bottom
  const startAngle = Math.PI / 2 + totalAngle / 2;
  for (let i = 0; i < text.length; i++) {
    const frac = i / (text.length - 1);
    const theta = startAngle - frac * totalAngle;
    const tx = cx + Math.cos(theta) * textRadius;
    const ty = cy + Math.sin(theta) * textRadius;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(theta - Math.PI / 2);
    ctx.fillText(text[i], 0, 0);
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  _rossiMedallionTexture = texture;
  return texture;
}

/** Dynamic multi-segment ribbon strip mesh that supports real-time spline deformation and realistic cloth waviness. */
export function createDynamicRibbonMesh(material: THREE.Material, segments = 32): THREE.Mesh {
  const geom = new THREE.BufferGeometry();
  const vertexCount = (segments + 1) * 2;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices = new Uint16Array(segments * 6);

  let idx = 0;
  for (let i = 0; i < segments; i++) {
    const v0 = i * 2;
    const v1 = i * 2 + 1;
    const v2 = (i + 1) * 2;
    const v3 = (i + 1) * 2 + 1;

    indices[idx++] = v0;
    indices[idx++] = v1;
    indices[idx++] = v2;

    indices[idx++] = v2;
    indices[idx++] = v1;
    indices[idx++] = v3;
  }

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    uvs[i * 4] = u;
    uvs[i * 4 + 1] = 1;
    uvs[i * 4 + 2] = u;
    uvs[i * 4 + 3] = 0;
  }

  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geom.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(new THREE.BufferAttribute(indices, 1));

  const mesh = new THREE.Mesh(geom, material);
  mesh.frustumCulled = false;
  return mesh;
}

/* ------------------------------------------------------------------ */
/* Part registry types                                                 */
/* ------------------------------------------------------------------ */

export interface Pose {
  px: number;
  py: number;
  pz: number;
  rx: number;
  ry: number;
  rz: number;
}

interface PartMeta {
  id: string;
  label: string;
  fn: string;
  system: string;
  stagger: number;
  offset: Partial<Pose>;
  parentId?: string | null;
  cutawayFade?: boolean;
  upstream?: string[];
  downstream?: string[];
}

export interface Part {
  id: string;
  label: string;
  fn: string;
  system: string;
  partGroup: THREE.Group;
  action: THREE.Object3D | null;
  assembled: Pose;
  exploded: Pose;
  stagger: number;
  parentId: string | null;
  cutawayFade: boolean;
  upstream: string[];
  downstream: string[];
}

export interface MachineRefs {
  basketGroup: THREE.Group;
  carriageGroup: THREE.Group;
  keyActions: Map<string, { cap: THREE.Object3D; lever: THREE.Object3D | null }>;
  typebarActions: THREE.Object3D[];
  typebarRestAngles: number[];
  typebarStrikeAngles: number[];
  universalBarAction: THREE.Object3D;
  vibratorAction: THREE.Object3D;
  spoolL: THREE.Object3D;
  spoolR: THREE.Object3D;
  escapeWheelAction: THREE.Object3D;
  platenAction: THREE.Object3D;
  platenKnobLAction?: THREE.Object3D;
  platenKnobRAction?: THREE.Object3D;
  ratchetAction: THREE.Object3D;
  returnLeverAction: THREE.Object3D;
  bellAction: THREE.Object3D;
  ribbonSideL: THREE.Mesh;
  ribbonSideR: THREE.Mesh;
  ribbonTipL: THREE.Vector3;
  ribbonTipR: THREE.Vector3;
  paperMesh: THREE.Mesh;
  topGuide: THREE.Group;
  ribbonAdvanceGear?: THREE.Object3D;
  ribbonAdvanceSpindle?: THREE.Object3D;
  ribbonAdvanceRocker?: THREE.Object3D;
  ribbonReverseSpindle?: THREE.Object3D;
  ribbonReverseGear?: THREE.Object3D;
  updatePaper: (line: number, mode?: "sheet" | "scroll") => void;
}

export interface MachineBuild {
  root: THREE.Group;
  parts: Part[];
  byId: Map<string, Part>;
  refs: MachineRefs;
}

function poseOf(object: THREE.Object3D): Pose {
  return {
    px: object.position.x,
    py: object.position.y,
    pz: object.position.z,
    rx: object.rotation.x,
    ry: object.rotation.y,
    rz: object.rotation.z,
  };
}

/* ------------------------------------------------------------------ */
/* Paper sheet & Over-the-Top Conveyor Loop                            */
/* ------------------------------------------------------------------ */

export const SCROLL_LOOP_LINES = 48; // Total lines around complete 3D ribbon circuit

export interface PaperPathParams {
  platenCenter: THREE.Vector3;
  platenRadius: number;
  feedAngle: number;     // e.g. TILT_ANGLE (~34.6 deg)
  trayLength: number;    // e.g. 10.0 units
  uprightLength: number; // e.g. 35.0 units
  maxRawDist?: number;   // Trailing edge rawDist at Line 0
  maxTableRun?: number;  // Initial reach up the paper table at Line 0
}

export interface LoopPathParams {
  platenCenter: THREE.Vector3;
  platenRadius: number;
  topCenter: THREE.Vector3;
  topRadius: number;
}

const BAIL_WRAP_ANGLE = 0.90; // ~51.6 deg upper-front wrap around platen under the paper bail rollers
const BAIL_UNCURL_RADIUS = 4.5;

/**
 * Returns [y, z] for a given cumulative arc-distance `s` along the open A4 paper guide path.
 *  - SEGMENT 1: Rear Paper Table Rest (s <= sTrayEnd) — lies OVER the front face of the angled paper table
 *  - SEGMENT 2: Platen & Paper Bail Wrap (sTrayEnd < s <= sArcEnd) — rolls under platen, past print point (theta=0), and over upper-front platen under the paper bail rollers
 *  - SEGMENT 3: Emerging Upright Sheet (s > sArcEnd) — uncurls from under the paper bail to rise parallel to the paper table
 */
export function samplePaperGuidePath(s: number, p: PaperPathParams): [number, number] {
  const { platenCenter, platenRadius: r, trayLength } = p;
  const cy = platenCenter.y;
  const cz = platenCenter.z;
  const tilt = p.feedAngle;
  const rWrap = r + 0.06;

  const thetaStart = -Math.PI + tilt; // Lower-rear tangent point on platen
  const thetaEnd = BAIL_WRAP_ANGLE;   // Upper-front exit past paper bail rollers
  const wrapSpan = thetaEnd - thetaStart;
  const arcLength = wrapSpan * rWrap;
  const sTrayEnd = trayLength;
  const sArcEnd = sTrayEnd + arcLength;

  // SEGMENT 1: Rear Paper Table Rest (lies OVER the angled paper table and visibly slides down into the platen on every line feed)
  if (s <= sTrayEnd) {
    const rawDist = Math.max(0, sTrayEnd - s);
    // True 1:1 physical arc length along the rear paper table into the platen U-wrap
    const d = rawDist;
    const y0 = cy - rWrap * Math.sin(tilt);
    const z0 = cz - rWrap * Math.cos(tilt);
    const y = y0 + d * Math.cos(tilt);
    const z = z0 - d * Math.sin(tilt);
    return [y, z];
  }

  // SEGMENT 2: Platen & Paper Bail Wrap (rolls around bottom, front print point, and upper-front under paper bail)
  if (s <= sArcEnd) {
    const theta = thetaStart + (s - sTrayEnd) / rWrap;
    const y = cy + rWrap * Math.sin(theta);
    const z = cz + rWrap * Math.cos(theta);
    return [y, z];
  }

  // SEGMENT 3: Emerging Upright Sheet (uncurls smoothly from under paper bail to rise parallel to the paper table)
  const u = s - sArcEnd;
  const yArcEnd = cy + rWrap * Math.sin(thetaEnd);
  const zArcEnd = cz + rWrap * Math.cos(thetaEnd);
  const uncurlSpan = Math.max(0, thetaEnd - tilt);
  const uncurlLen = uncurlSpan * BAIL_UNCURL_RADIUS;

  if (u <= uncurlLen && uncurlLen > 1e-5) {
    const alpha = thetaEnd - u / BAIL_UNCURL_RADIUS;
    const y = yArcEnd + BAIL_UNCURL_RADIUS * (Math.sin(thetaEnd) - Math.sin(alpha));
    const z = zArcEnd + BAIL_UNCURL_RADIUS * (Math.cos(thetaEnd) - Math.cos(alpha));
    return [y, z];
  }

  const yUncurlEnd = yArcEnd + BAIL_UNCURL_RADIUS * (Math.sin(thetaEnd) - Math.sin(tilt));
  const zUncurlEnd = zArcEnd + BAIL_UNCURL_RADIUS * (Math.cos(thetaEnd) - Math.cos(tilt));
  const rem = u - uncurlLen;
  const y = yUncurlEnd + rem * Math.cos(tilt);
  const z = zUncurlEnd - rem * Math.sin(tilt);
  return [y, z];
}

/**
 * Returns [y, z] for a given cumulative distance `s` along the closed-loop conveyor circuit.
 *  - SEGMENT 1 (Front Rise): Straight tangent rising from Platen Front Horizon to Top Roller Front.
 *  - SEGMENT 2 (Top Over-Wrap): 180° cylindrical arc wrapping over the TOP of the upper roller.
 *  - SEGMENT 3 (Rear Descent): Straight return run descending from Top Roller Rear to Platen Rear.
 *  - SEGMENT 4 (Platen Under-Wrap): 180° cylindrical arc wrapping UNDER the platen roller.
 */
export function sampleLoopPath(s: number, p: LoopPathParams): [number, number] {
  const { platenCenter, platenRadius: r1, topCenter, topRadius: r2 } = p;
  const cy = platenCenter.y;
  const cz = platenCenter.z;
  const topY = topCenter.y;
  const topZ = topCenter.z;

  // Segment 1 (Front Rise): from P0 (front horizon of platen) to P1 (front horizon of top roller)
  const p0y = cy;
  const p0z = cz + r1;
  const p1y = topY;
  const p1z = topZ + r2;
  const dy1 = p1y - p0y;
  const dz1 = p1z - p0z;
  const L1 = Math.sqrt(dy1 * dy1 + dz1 * dz1);

  // Segment 2 (Top Over-Wrap): 180 deg arc over top roller
  const L2 = Math.PI * r2;

  // Segment 3 (Rear Descent): from P2 (rear horizon of top roller) to P3 (rear horizon of platen)
  const p2y = topY;
  const p2z = topZ - r2;
  const p3y = cy;
  const p3z = cz - r1;
  const dy3 = p3y - p2y;
  const dz3 = p3z - p2z;
  const L3 = Math.sqrt(dy3 * dy3 + dz3 * dz3);

  // Segment 4 (Platen Under-Wrap): 180 deg arc under platen
  const L4 = Math.PI * r1;

  const L_loop = L1 + L2 + L3 + L4;
  const sMod = ((s % L_loop) + L_loop) % L_loop;

  if (sMod <= L1) {
    const t = sMod / L1;
    return [p0y + t * dy1, p0z + t * dz1];
  } else if (sMod <= L1 + L2) {
    const t = (sMod - L1) / L2;
    const phi = t * Math.PI; // 0 to PI
    return [topY + r2 * Math.sin(phi), topZ + r2 * Math.cos(phi)];
  } else if (sMod <= L1 + L2 + L3) {
    const t = (sMod - (L1 + L2)) / L3;
    return [p2y + t * dy3, p2z + t * dz3];
  } else {
    const t = (sMod - (L1 + L2 + L3)) / L4;
    const psi = -Math.PI + t * Math.PI; // -PI to 0
    return [cy + r1 * Math.sin(psi), cz + r1 * Math.cos(psi)];
  }
}

const paperPbrCache = new Map<
  string,
  { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }
>();

/** Generates cached procedural fiber bump and roughness maps distinct to each paper stock. */
function getPaperPbrMaps(textureId: string): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const cached = paperPbrCache.get(textureId);
  if (cached) return cached;

  const size = 256;
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d")!;

  bCtx.fillStyle = "rgb(128,128,128)";
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "rgb(208,208,208)";
  rCtx.fillRect(0, 0, size, size);

  let seed = 101 + textureId.charCodeAt(0) * 97 + textureId.charCodeAt(textureId.length - 1) * 41;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  // Laid / linen weave for cotton, ledger, blueprint
  if (textureId === "cotton" || textureId === "ledger" || textureId === "blueprint") {
    const step = textureId === "cotton" ? 4 : 6;
    bCtx.strokeStyle = textureId === "cotton" ? "rgba(210,210,210,0.34)" : "rgba(185,185,185,0.22)";
    bCtx.lineWidth = 1;
    for (let y = 0; y < size; y += step) {
      bCtx.beginPath();
      bCtx.moveTo(0, y + 0.5);
      bCtx.lineTo(size, y + 0.5);
      bCtx.stroke();
    }
    if (textureId === "cotton") {
      bCtx.strokeStyle = "rgba(85,85,85,0.20)";
      for (let x = 0; x < size; x += 6) {
        bCtx.beginPath();
        bCtx.moveTo(x + 0.5, 0);
        bCtx.lineTo(x + 0.5, size);
        bCtx.stroke();
      }
    }
    // Slight directional sheen variation in roughness map
    rCtx.strokeStyle = "rgba(175,175,175,0.28)";
    for (let y = 0; y < size; y += step * 2) {
      rCtx.beginPath();
      rCtx.moveTo(0, y + 0.5);
      rCtx.lineTo(size, y + 0.5);
      rCtx.stroke();
    }
  }

  // Organic rag fibers & micro grain
  const fiberCount = textureId === "aged" ? 2600 : textureId === "pink" ? 700 : 1500;
  for (let i = 0; i < fiberCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const ang = rand() * Math.PI;
    const len = 2 + rand() * (textureId === "aged" ? 11 : 6);
    const bright = rand() > 0.5 ? 180 + Math.floor(rand() * 65) : 65 + Math.floor(rand() * 55);
    bCtx.strokeStyle = `rgba(${bright},${bright},${bright},${textureId === "aged" ? 0.36 : 0.18})`;
    bCtx.lineWidth = textureId === "aged" ? 1.3 : 0.8;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bCtx.stroke();

    const rv = 150 + Math.floor(rand() * 95);
    rCtx.strokeStyle = `rgba(${rv},${rv},${rv},0.22)`;
    rCtx.lineWidth = 1.0;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    rCtx.stroke();
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(5, 7);
  bumpMap.colorSpace = THREE.NoColorSpace;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(5, 7);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  const entry = { bumpMap, roughnessMap };
  paperPbrCache.set(textureId, entry);
  return entry;
}

/**
 * Dynamic paper conveyor mesh with dual modes:
 *  - 'scroll': Closed-loop over-the-top conveyor ribbon with continuous dynamic scrolling.
 *  - 'sheet': Standard single A4 sheet with fixed length and visible trailing edge drain into roller.
 */
function buildPaperMesh(paper: PaperTexture): {
  mesh: THREE.Mesh;
  update: (line: number, mode?: "sheet" | "scroll") => void;
} {
  const paperWidth = 21.0;
  const sheetLength = 29.7;
  const cols = 32;
  const rows = 128; // 128 rows for ultra-smooth loop curvature

  const positions = new Float32Array((rows + 1) * (cols + 1) * 3);
  const uvs = new Float32Array((rows + 1) * (cols + 1) * 2);
  const indices: number[] = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const a = row * (cols + 1) + col;
      const b = row * (cols + 1) + (col + 1);
      const c = (row + 1) * (cols + 1) + col;
      const d = (row + 1) * (cols + 1) + (col + 1);

      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));

  paper.onRepaint = () => {
    paper.texture.needsUpdate = true;
  };

  const initialPreset = PAPER_TEXTURE_PRESETS[paper.paperTextureId] ?? PAPER_TEXTURE_PRESETS.vintage;
  const initialMaps = getPaperPbrMaps(initialPreset.id);

  const material = new THREE.MeshPhysicalMaterial({
    map: paper.texture,
    bumpMap: initialMaps.bumpMap,
    bumpScale: initialPreset.bumpScale,
    roughnessMap: initialMaps.roughnessMap,
    roughness: initialPreset.roughness,
    metalness: 0.0,
    sheen: initialPreset.sheen,
    sheenColor: new THREE.Color(initialPreset.sheenColor),
    sheenRoughness: initialPreset.sheenRoughness,
    envMapIntensity: 0.08 + initialPreset.sheen * 0.14,
    side: THREE.DoubleSide,
  });
  let appliedTextureId = initialPreset.id;

  const syncPaperMaterial = () => {
    const preset = PAPER_TEXTURE_PRESETS[paper.paperTextureId] ?? PAPER_TEXTURE_PRESETS.vintage;
    if (preset.id === appliedTextureId) return;
    appliedTextureId = preset.id;
    const maps = getPaperPbrMaps(preset.id);
    material.bumpMap = maps.bumpMap;
    material.roughnessMap = maps.roughnessMap;
    material.bumpScale = preset.bumpScale;
    material.roughness = preset.roughness;
    material.sheen = preset.sheen;
    material.sheenColor.set(preset.sheenColor);
    material.sheenRoughness = preset.sheenRoughness;
    material.envMapIntensity = 0.06 + preset.sheen * 0.16;
    material.needsUpdate = true;
  };

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const pathParams: PaperPathParams = {
    platenCenter: new THREE.Vector3(0, PLATEN.y, PLATEN.z),
    platenRadius: PLATEN.r,
    feedAngle: TILT_ANGLE,
    trayLength: 15.0,
    uprightLength: 35.0,
  };

  const loopParams: LoopPathParams = {
    platenCenter: new THREE.Vector3(0, PLATEN.y, PLATEN.z),
    platenRadius: PLATEN.r + 0.08,
    topCenter: new THREE.Vector3(0, PLATEN.y + 10.5, PLATEN.z - 1.4),
    topRadius: 0.45 + 0.04,
  };

  // Arc-length station of the front print line (theta = 0.08 rad on the platen cylinder, cleanly above the resting vibrator)
  const rWrap = pathParams.platenRadius + 0.04;
  const printTheta = 0.08;
  const sPrint = pathParams.trayLength + (Math.PI - pathParams.feedAngle + printTheta) * rWrap;

  const dy1 = loopParams.topCenter.y - loopParams.platenCenter.y;
  const dz1 = (loopParams.topCenter.z + loopParams.topRadius) - (loopParams.platenCenter.z + loopParams.platenRadius);
  const L1 = Math.sqrt(dy1 * dy1 + dz1 * dz1);
  const L2 = Math.PI * loopParams.topRadius;
  const dy3 = loopParams.platenCenter.y - loopParams.topCenter.y;
  const dz3 = (loopParams.platenCenter.z - loopParams.platenRadius) - (loopParams.topCenter.z - loopParams.topRadius);
  const L3 = Math.sqrt(dy3 * dy3 + dz3 * dz3);
  const L4 = Math.PI * loopParams.platenRadius;
  const loopTotalLength = L1 + L2 + L3 + L4;

  let currentMode: "sheet" | "scroll" = "sheet";
  let currentLine = 0;

  const update = (line: number, mode?: "sheet" | "scroll") => {
    if (mode !== undefined) currentMode = mode;
    currentLine = line;
    syncPaperMaterial();

    const positionAttr = geometry.getAttribute("position") as THREE.BufferAttribute;
    const uvAttr = geometry.getAttribute("uv") as THREE.BufferAttribute;
    let ptr = 0;

    const activeWidthCm = paper.widthCm ?? paperWidth;
    const activeLengthCm = paper.lengthCm ?? sheetLength;
    const lengthPreset = PAPER_LENGTH_PRESETS[paper.paperLength] ?? PAPER_LENGTH_PRESETS.standard;
    pathParams.maxTableRun = Math.max(12.0, lengthPreset.tableRunCm);
    pathParams.maxRawDist = Math.max(12.0, pathParams.trayLength - (sPrint + 2.64 - activeLengthCm));

    if (currentMode === "sheet") {
      const lineHeightPx = paper.lineHeight;
      // Keep the sheet fed around the platen and under the paper bail right from line 0
      const clampedLine = Math.max(0, currentLine);
      const lineOffset =
        ((PAPER.MARGIN_TOP + clampedLine * lineHeightPx + lineHeightPx * 0.76) / PAPER.H) * sheetLength;
      const sTop = sPrint + lineOffset;

      for (let row = 0; row <= rows; row++) {
        const v = row / rows;
        const s = sTop - v * activeLengthCm;
        const [y, z] = samplePaperGuidePath(s, pathParams);
        const uvV = 1.0 - v;

        for (let col = 0; col <= cols; col++) {
          const u = col / cols;
          const x = (u - 0.5) * activeWidthCm;
          positionAttr.setXYZ(ptr, x, y, z);
          uvAttr.setXY(ptr, u, uvV);
          ptr++;
        }
      }
    } else {
      const scrollLoopLines = Math.max(20, Math.round((PAPER.H * (paper.lengthScale ?? 1)) / paper.lineHeight));
      const BASE_TEXT_PHASE = 0.72;
      const scrollPhase = (currentLine + BASE_TEXT_PHASE) / scrollLoopLines;

      for (let row = 0; row <= rows; row++) {
        const v = row / rows;
        const sStation = v * loopTotalLength;
        const [y, z] = sampleLoopPath(sStation, loopParams);
        const uvV = 1.0 - scrollPhase + (sStation / loopTotalLength);

        for (let col = 0; col <= cols; col++) {
          const u = col / cols;
          const x = (u - 0.5) * activeWidthCm;
          positionAttr.setXYZ(ptr, x, y, z);
          uvAttr.setXY(ptr, u, uvV);
          ptr++;
        }
      }
    }

    positionAttr.needsUpdate = true;
    uvAttr.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  };

  update(0, "sheet");
  return { mesh, update };
}

/* ------------------------------------------------------------------ */
/* The procedural machine                                              */
/* ------------------------------------------------------------------ */

export function buildMachine(mats: MachineMaterials, paper: PaperTexture): MachineBuild {
  const root = new THREE.Group();
  const parts: Part[] = [];
  const byId = new Map<string, Part>();

  function addPart(
    parent: THREE.Group,
    meta: PartMeta,
    build: (group: THREE.Group) => THREE.Object3D | null,
  ): { partGroup: THREE.Group; action: THREE.Object3D | null } {
    const partGroup = new THREE.Group();
    parent.add(partGroup);
    const action = build(partGroup);
    const assembled = poseOf(partGroup);
    const offset = meta.offset;
    const exploded: Pose = {
      px: assembled.px + (offset.px ?? 0),
      py: assembled.py + (offset.py ?? 0),
      pz: assembled.pz + (offset.pz ?? 0),
      rx: assembled.rx + (offset.rx ?? 0),
      ry: assembled.ry + (offset.ry ?? 0),
      rz: assembled.rz + (offset.rz ?? 0),
    };
    const part: Part = {
      id: meta.id,
      label: meta.label,
      fn: meta.fn,
      system: meta.system,
      partGroup,
      action,
      assembled,
      exploded,
      stagger: meta.stagger,
      parentId: meta.parentId ?? null,
      cutawayFade: meta.cutawayFade === true,
      upstream: meta.upstream ?? [],
      downstream: meta.downstream ?? [],
    };
    partGroup.traverse((child) => {
      child.userData.partId = meta.id;
    });
    parts.push(part);
    byId.set(meta.id, part);
    return { partGroup, action };
  }

  const basketGroup = new THREE.Group();
  root.add(basketGroup);
  const carriageGroup = new THREE.Group();
  root.add(carriageGroup);

  const refs: MachineRefs = {
    basketGroup,
    carriageGroup,
    keyActions: new Map(),
    typebarActions: [],
    typebarRestAngles: [],
    typebarStrikeAngles: [],
    universalBarAction: new THREE.Group(),
    vibratorAction: new THREE.Group(),
    spoolL: new THREE.Group(),
    spoolR: new THREE.Group(),
    escapeWheelAction: new THREE.Group(),
    platenAction: new THREE.Group(),
    ratchetAction: new THREE.Group(),
    returnLeverAction: new THREE.Group(),
    bellAction: new THREE.Group(),
    ribbonSideL: new THREE.Mesh(),
    ribbonSideR: new THREE.Mesh(),
    ribbonTipL: new THREE.Vector3(),
    ribbonTipR: new THREE.Vector3(),
    paperMesh: new THREE.Mesh(),
    topGuide: new THREE.Group(),
    updatePaper: () => { },
  };

  /* ------------------------------ Keyboard ------------------------------ */

  const rimGeometry = new THREE.CylinderGeometry(0.88, 0.90, 0.52, 28);
  const topGeometry = new THREE.CylinderGeometry(0.75, 0.78, 0.12, 28);
  const labelGeometry = new THREE.PlaneGeometry(1.42, 1.42);
  const spaceRimGeometry = createSpacebarGeometry(19.6, 0.56, 1.68);
  const spaceTopGeometry = createSpacebarGeometry(19.2, 0.16, 1.44);

  for (const def of KEYS) {
    const position = keyPosition(def);
    const { action } = addPart(
      root,
      {
        id: `key.${def.code}`,
        label: `${def.labelTop || def.code} keycap`,
        fn:
          def.kind === "char"
            ? "Finger key: starts the strike chain"
            : def.kind === "space"
              ? "Spacebar: escapement only, no typebar"
              : def.kind === "backspace"
                ? "Backspace key: drives the pawl back"
                : def.kind === "shift"
                  ? "Shift key: lifts the whole type basket"
                  : "Shift Lock key: latches the basket for capitals",
        system: "keyboard",
        stagger: 0 + def.row * 0.012,
        offset: { pz: 5.5 + def.row * 1.4, py: -2.2 - def.row * 0.9 },
        downstream: [`lever.${def.code}`],
      },
      (group) => {
        group.position.copy(position);
        const inner = new THREE.Group();
        group.add(inner);

        if (def.kind === "space") {
          const sRim = new THREE.Mesh(spaceRimGeometry, mats.enamel);
          sRim.position.y = 0.05;
          sRim.castShadow = true;
          inner.add(sRim);

          const sTop = new THREE.Mesh(spaceTopGeometry, mats.keyTop);
          sTop.position.y = 0.48;
          sTop.castShadow = true;
          inner.add(sTop);

          for (const sOffset of [-8.2, 8.2]) {
            const spaceStem = boxMesh(0.14, 1.45, 0.36, mats.steelDark);
            spaceStem.position.set(sOffset, -0.55, 0);
            inner.add(spaceStem);
          }
        } else {
          const rScale = def.w > 1.05 ? 1.12 : 1.0;
          const rim = new THREE.Mesh(rimGeometry, mats.enamel);
          rim.scale.set(rScale, 1, rScale);
          rim.position.y = 0.26;
          rim.castShadow = true;
          inner.add(rim);

          const top = new THREE.Mesh(topGeometry, mats.keyTop);
          top.scale.set(rScale, 1, rScale);
          top.position.y = 0.53;
          inner.add(top);

          if (def.labelTop || def.labelBottom) {
            const label = new THREE.Mesh(
              labelGeometry,
              new THREE.MeshBasicMaterial({ map: keycapTexture(def.labelTop, def.labelBottom), transparent: true }),
            );
            label.scale.set(rScale, rScale, 1);
            label.rotation.x = -Math.PI / 2;
            label.position.y = 0.60;
            inner.add(label);
          }

          // Vertical flat rectangular stamped-steel key stem descending straight to the parallel key lever (ohf3lpe6.jpg)
          const flatStem = boxMesh(0.11, 1.85, 0.38, mats.steelDark);
          flatStem.position.y = -0.68;
          flatStem.castShadow = true;
          inner.add(flatStem);
        }

        return inner;
      },
    );
    refs.keyActions.set(def.code, { cap: action!, lever: null });
  }

  /* ------------------------------- Levers ------------------------------- */

  for (const def of KEYS) {
    const position = keyPosition(def);
    const isChar = def.kind === "char";
    const { action } = addPart(
      root,
      {
        id: `lever.${def.code}`,
        label: `${def.labelTop || def.code} key lever`,
        fn: "Key lever: turns finger force around the pivot rod",
        system: "levers",
        stagger: 0.14 + def.row * 0.012,
        offset: { py: -4.2, pz: 1.6 },
        upstream: [`key.${def.code}`],
        downstream: isChar ? [`link.${def.code}`] : def.kind === "space" ? ["universalBar"] : [],
      },
      (group) => {
        group.position.set(position.x, LEVER_PIVOT.y, LEVER_PIVOT.z);
        const inner = new THREE.Group();
        group.add(inner);

        const dy = position.y - LEVER_PIVOT.y;
        const dz = position.z - LEVER_PIVOT.z;

        // Stamped sheet-steel keylever blade with 90-degree curved elbow riser
        const leverMesh = new THREE.Mesh(createKeyLeverGeometry(dy, dz), mats.steelDark);
        leverMesh.castShadow = true;
        leverMesh.receiveShadow = true;
        inner.add(leverMesh);

        // Fulcrum pivot collar & brass bearing sleeve
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.45, 12), mats.nickel);
        collar.rotation.z = Math.PI / 2;
        inner.add(collar);

        const bushing = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.52, 10), mats.brass);
        bushing.rotation.z = Math.PI / 2;
        inner.add(bushing);

        return inner;
      },
    );
    refs.keyActions.get(def.code)!.lever = action;
  }

  addPart(
    root,
    {
      id: "frame.pivotRod",
      label: "Key lever pivot rod & guide comb",
      fn: "Common axle and front slotted guide comb keeping all 44 parallel key levers aligned",
      system: "frame",
      stagger: 0.86,
      offset: { py: -2.5, pz: -1.5 },
    },
    (group) => {
      group.position.set(0, LEVER_PIVOT.y, LEVER_PIVOT.z);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 36.5, 12), mats.nickel);
      rod.rotation.z = Math.PI / 2;
      group.add(rod);

      // Transverse slotted key-lever comb bar at the front of the keybed (visible in j2xnq3rw.jpg & tfw3z7o6.jpg)
      const combBar = boxMesh(36.8, 0.75, 0.32, mats.steelDark);
      combBar.position.set(0, 0.1, 16.4);
      group.add(combBar);
      return null;
    },
  );

  /* ------------------------------ Typebars ------------------------------ */

  const buildTypebar = (
    index: number,
    labelTop: string,
    lower: string,
    upper: string,
    isIme: boolean,
  ): { pivot: THREE.Vector3; restAngle: number; yaw: number } => {
    const slot = getBasketSlot(index);
    const pivot = slot.position;
    const barLength = slot.barLength;
    const restPitch = 0;
    const strikePitch = slot.swingAngle;
    const keyCode = isIme ? "IME" : KEYS.find((k) => k.typebar === index)!.code;

    const { action } = addPart(
      basketGroup,
      {
        id: `typebar.${index}`,
        label: isIme ? "Unicode adapter typebar" : `${labelTop} typebar`,
        fn: isIme ? "Contemporary adapter — not original machinery" : "Typebar: hurls its slug to the print point",
        system: "typebars",
        stagger: 0.44 + index * 0.0018,
        offset: {
          px: pivot.x * 0.35,
          py: 1.8,
          pz: pivot.z * 0.35,
          ry: slot.angle * 0.35,
        },
        parentId: null,
        upstream: isIme ? [] : [`link.${keyCode}`],
        downstream: ["vibrator", "escapement.starWheel"],
      },
      (group) => {
        group.position.copy(pivot);
        group.quaternion.copy(slot.orientation);
        const inner = new THREE.Group();
        group.add(inner);

        // 1. Authentic Stamped Sheet-Metal Straight Planar Typebar
        const barGeo = createStraightTypebarGeometry(barLength);
        const barMesh = new THREE.Mesh(barGeo, isIme ? mats.brass : mats.steelDark);
        barMesh.castShadow = true;
        inner.add(barMesh);

        // Actuation tail extending beneath pivot
        const tail = boxMesh(0.08, 0.85, 0.22, mats.steelDark);
        tail.position.set(0, -0.42, 0);
        inner.add(tail);

        // 2. Soldered Dual-Character Slug Die Head (Directly on straight tip)
        const slugGroup = new THREE.Group();
        slugGroup.position.set(0, barLength, 0.04);

        // Target orientation at impact so slug die face meets rubber platen flush:
        const strikeRot = new THREE.Matrix4().multiplyMatrices(
          slot.basisMatrix,
          new THREE.Matrix4().makeRotationX(slot.swingAngle),
        );
        const invStrikeRot = strikeRot.clone().invert();
        const targetWorldMat = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(1, 0, 0),
          new THREE.Vector3(0, 0.97, 0.24),
          new THREE.Vector3(0, -0.24, 0.97),
        );
        const localSlugMat = new THREE.Matrix4().multiplyMatrices(invStrikeRot, targetWorldMat);
        slugGroup.quaternion.setFromRotationMatrix(localSlugMat);

        // Die block body (dark machined gunmetal steel matching reference renders)
        const slugBox = boxMesh(0.24, 0.42, 0.18, mats.steelDark);
        slugGroup.add(slugBox);

        // Embossed character die face with dividing groove
        const slugFace = new THREE.Mesh(
          new THREE.PlaneGeometry(0.20, 0.36),
          new THREE.MeshBasicMaterial({ map: slugTexture(lower, upper) }),
        );
        slugFace.position.set(0, 0, 0.095);
        slugGroup.add(slugFace);

        const groove = boxMesh(0.22, 0.02, 0.02, mats.steelDark);
        groove.position.set(0, 0, 0.10);
        slugGroup.add(groove);

        inner.add(slugGroup);
        return inner;
      },
    );

    refs.typebarActions[index] = action!;
    refs.typebarRestAngles[index] = restPitch;
    refs.typebarStrikeAngles[index] = strikePitch;
    return { pivot, restAngle: restPitch, yaw: slot.angle };
  };

  const typebarInfo: Array<{ pivot: THREE.Vector3; restAngle: number; yaw: number } | undefined> = [];
  for (const def of KEYS) {
    if (def.kind !== "char") continue;
    typebarInfo[def.typebar] = buildTypebar(def.typebar, def.labelTop, def.lower!, def.upper!, false);
  }
  typebarInfo[IME_TYPEBAR] = buildTypebar(IME_TYPEBAR, "U", "u●", "U●", true);

  /* ------------------------------- Link rods ---------------------------- */

  for (const def of KEYS) {
    if (def.kind !== "char") continue;
    const slot = getBasketSlot(def.typebar);
    const tailPoint = slot.position.clone().addScaledVector(slot.restDir, -0.45);
    const keyPos = keyPosition(def);
    const leverEnd = new THREE.Vector3(keyPos.x, LEVER_PIVOT.y + 0.2, LEVER_PIVOT.z - 1.9);
    addPart(
      root,
      {
        id: `link.${def.code}`,
        label: `${def.labelTop} link rod`,
        fn: "Link rod: pulls the typebar tail upward",
        system: "links",
        stagger: 0.3 + def.row * 0.012,
        offset: { py: -3, pz: 3 },
        upstream: [`lever.${def.code}`],
        downstream: [`typebar.${def.typebar}`],
      },
      (group) => {
        const rod = rodBetween(leverEnd, tailPoint, 0.038, mats.nickel, 6);
        group.add(rod);
        const joint = rodBetween(tailPoint.clone().add(new THREE.Vector3(0, -0.35, 0)), tailPoint, 0.065, mats.brass, 6);
        group.add(joint);
        return null;
      },
    );
  }

  /* -------------------------------- Basket ------------------------------ */

  addPart(
    basketGroup,
    {
      id: "basket.segment",
      label: "Typebar segment",
      fn: "Rear upright slotted cast-iron segment deck anchoring and guiding all 44 typebar pivots",
      system: "basket",
      stagger: 0.56,
      offset: { py: -2.0 },
      downstream: ["typebars"],
    },
    (group) => {
      // 1. Upright Flat Cast-Iron Segment Mantle Plate standing flat against the platen / ribbon vibrator
      const segmentShape = new THREE.Shape();
      const total = BASKET_CONFIG.total;
      const cy = BASKET_CONFIG.cy;
      const rInner = BASKET_CONFIG.radius - 3.65;
      const rOuter = BASKET_CONFIG.radius + 1.05;
      const maxPhi = (72 * Math.PI) / 180;

      // Outer boundary arc from right ear to left ear
      const segSteps = 32;
      for (let s = 0; s <= segSteps; s++) {
        const u = s / segSteps;
        const phi = maxPhi * (1 - 2 * u); // from +maxPhi to -maxPhi
        const x = rOuter * Math.sin(phi);
        const y = cy - rOuter * Math.cos(phi);
        if (s === 0) segmentShape.moveTo(x, y);
        else segmentShape.lineTo(x, y);
      }

      // Left ear top horizontal tab
      const leftEarPhi = -maxPhi;
      const leftEarX = rOuter * Math.sin(leftEarPhi);
      const leftEarY = cy - rOuter * Math.cos(leftEarPhi);
      segmentShape.lineTo(leftEarX - 0.35, leftEarY + 0.45);
      segmentShape.lineTo(rInner * Math.sin(leftEarPhi) - 0.15, cy - rInner * Math.cos(leftEarPhi) + 0.15);

      // Inner boundary arc from left ear to right ear
      for (let s = 0; s <= segSteps; s++) {
        const u = s / segSteps;
        const phi = -maxPhi + 2 * maxPhi * u; // from -maxPhi to +maxPhi
        const x = rInner * Math.sin(phi);
        const y = cy - rInner * Math.cos(phi);
        segmentShape.lineTo(x, y);
      }

      // Right ear top horizontal tab
      const rightEarPhi = maxPhi;
      segmentShape.lineTo(rInner * Math.sin(rightEarPhi) + 0.15, cy - rInner * Math.cos(rightEarPhi) + 0.15);
      segmentShape.lineTo(leftEarX * -1 + 0.35, leftEarY + 0.45);
      segmentShape.closePath();

      const segmentPlateGeo = new THREE.ExtrudeGeometry(segmentShape, {
        depth: 0.34,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.04,
        bevelThickness: 0.04,
      });
      const segmentFaceMat = new THREE.MeshStandardMaterial({
        color: 0x525760,
        roughness: 0.46,
        metalness: 0.68,
        bumpMap: mats.castIron.bumpMap,
        bumpScale: 0.018,
      });
      const segmentPlate = new THREE.Mesh(segmentPlateGeo, segmentFaceMat);
      segmentPlate.position.set(0, 0, BASKET_CONFIG.cz - 0.14);
      segmentPlate.castShadow = true;
      segmentPlate.receiveShadow = true;
      group.add(segmentPlate);

      // Raised curved rim bordering the inner U-arc of the segment plate (tfw3z7o6.jpg & fljn27vb.jpg)
      const innerArcPoints: THREE.Vector3[] = [];
      for (let s = 0; s <= 28; s++) {
        const u = s / 28;
        const phi = -maxPhi * 0.92 + 2 * maxPhi * 0.92 * u;
        const rRib = BASKET_CONFIG.radius - 0.25;
        innerArcPoints.push(
          new THREE.Vector3(rRib * Math.sin(phi), cy - rRib * Math.cos(phi), BASKET_CONFIG.cz + 0.22),
        );
      }
      const innerArcCurve = new THREE.CatmullRomCurve3(innerArcPoints);
      const innerArcRib = new THREE.Mesh(
        new THREE.TubeGeometry(innerArcCurve, 28, 0.09, 8, false),
        segmentFaceMat,
      );
      group.add(innerArcRib);

      // Two prominent central slotted screws & two circular dark recessed bosses on the upper segment plate
      // right below the ribbon vibrator (exact match to tfw3z7o6.jpg & fljn27vb.jpg)
      for (const side of [-1, 1]) {
        // Central pair of slotted machine screws
        const centerScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.14, 16), mats.nickel);
        centerScrew.rotation.x = Math.PI / 2;
        centerScrew.position.set(side * 0.58, cy - 1.72, BASKET_CONFIG.cz + 0.24);
        group.add(centerScrew);

        const screwSlot = boxMesh(0.48, 0.07, 0.06, mats.enamel);
        screwSlot.position.set(side * 0.58, cy - 1.72, BASKET_CONFIG.cz + 0.30);
        screwSlot.rotation.z = side * 0.45;
        group.add(screwSlot);

        // Flanking dark circular recessed boss holes
        const sideBossRing = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 16), segmentFaceMat);
        sideBossRing.rotation.x = Math.PI / 2;
        sideBossRing.position.set(side * 1.78, cy - 1.85, BASKET_CONFIG.cz + 0.22);
        group.add(sideBossRing);

        const sideBossHole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 14), mats.enamel);
        sideBossHole.rotation.x = Math.PI / 2;
        sideBossHole.position.set(side * 1.78, cy - 1.85, BASKET_CONFIG.cz + 0.24);
        group.add(sideBossHole);
      }

      // 2. 44 Machined Radial Comb Guide Slots & Flanking Teeth
      for (let i = 0; i < total; i++) {
        const slot = getBasketSlot(i);
        
        // Left and Right milled comb tooth flanking each typebar pivot
        for (const sideOffset of [-0.038, 0.038]) {
          const tooth = boxMesh(0.024, 0.56, 0.32, mats.steelDark);
          tooth.position.copy(slot.position);
          tooth.quaternion.copy(slot.orientation);
          tooth.translateX(sideOffset);
          tooth.translateY(-0.06);
          tooth.castShadow = true;
          group.add(tooth);
        }

        // Slotted base trough backing block
        const toothBack = boxMesh(0.08, 0.18, 0.28, mats.castIron);
        toothBack.position.copy(slot.position);
        toothBack.quaternion.copy(slot.orientation);
        toothBack.translateY(-0.24);
        group.add(toothBack);
      }

      // 4. Continuous Nickel Fulcrum Hinge Wire threading all 44 typebar pivot eyelets
      const wirePoints: THREE.Vector3[] = [];
      for (let i = 0; i < total; i++) {
        wirePoints.push(getBasketSlot(i).position);
      }
      const wireCurve = new THREE.CatmullRomCurve3(wirePoints);
      const wireGeo = new THREE.TubeGeometry(wireCurve, 44, 0.045, 8, false);
      const wireMesh = new THREE.Mesh(wireGeo, mats.nickel);
      group.add(wireMesh);

      // 5. Polished Nickel Fulcrum Wire Clamp Plates and Fastener Screws on Left and Right Ears
      for (const side of [-1, 1]) {
        const earSlot = getBasketSlot(side < 0 ? 0 : total - 1);
        const clampPlate = boxMesh(0.55, 0.95, 0.16, mats.nickel);
        clampPlate.position.set(earSlot.position.x + side * 0.28, earSlot.position.y + 0.15, earSlot.position.z + 0.08);
        clampPlate.quaternion.copy(earSlot.orientation);
        group.add(clampPlate);

        const clampScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 14), mats.nickel);
        clampScrew.position.set(earSlot.position.x + side * 0.28, earSlot.position.y + 0.15, earSlot.position.z + 0.16);
        clampScrew.rotation.x = Math.PI / 2;
        group.add(clampScrew);
      }

      // 6. Central Mounting Boss & Lower Segment Bracket
      const lowerMountingPlate = boxMesh(3.8, 1.4, 0.45, mats.castIron);
      lowerMountingPlate.position.set(0, 6.4, -1.22);
      group.add(lowerMountingPlate);

      for (const side of [-1, 1]) {
        const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 14), mats.nickel);
        screw.position.set(side * 1.1, 6.4, -0.96);
        screw.rotation.x = Math.PI / 2;
        group.add(screw);
      }

      return null;
    },
  );

  addPart(
    basketGroup,
    {
      id: "basket.centerGuide",
      label: "Center type guide",
      fn: "Fixed mirror-nickel V-guide centering each typebar at impact",
      system: "basket",
      stagger: 0.59,
      offset: { pz: -1.0 },
    },
    (group) => {
      group.position.set(0, 14.3, -1.48);

      // Central mounting bracket stem
      const stem = boxMesh(0.35, 1.2, 0.24, mats.nickel);
      stem.position.set(0, -0.5, 0);
      group.add(stem);

      // Twin polished nickel funneling wings forming the V-notch
      for (const side of [-1, 1]) {
        const wing = boxMesh(0.12, 0.95, 0.28, mats.nickel);
        wing.position.set(side * 0.28, 0.2, 0);
        wing.rotation.z = side * -0.26;
        group.add(wing);
      }
      return null;
    },
  );

  addPart(
    basketGroup,
    {
      id: "basket.rest",
      label: "Typebar rest",
      fn: "U-shaped wool felt rail and notched guide comb where idle typebars sleep",
      system: "basket",
      stagger: 0.57,
      offset: { py: -2.4 },
    },
    (group) => {
      const restPoints: THREE.Vector3[] = [];
      const combPoints: THREE.Vector3[] = [];
      const total = BASKET_CONFIG.total;
      for (let i = 0; i < total; i++) {
        const slot = getBasketSlot(i);
        const restPoint = slot.position.clone().addScaledVector(slot.restDir, slot.barLength * 0.94);
        restPoints.push(restPoint);
        combPoints.push(restPoint.clone().add(new THREE.Vector3(0, 0.16, 0.14)));
      }
      const restCurve = new THREE.CatmullRomCurve3(restPoints);
      const restMesh = new THREE.Mesh(new THREE.TubeGeometry(restCurve, 44, 0.12, 8, false), mats.felt);
      group.add(restMesh);

      // Machined steel notched lower arc rim strip bordering the U-shaped throat
      const combCurve = new THREE.CatmullRomCurve3(combPoints);
      const combArc = new THREE.Mesh(new THREE.TubeGeometry(combCurve, 44, 0.085, 8, false), mats.steelDark);
      group.add(combArc);

      // Steel end mounting brackets
      for (const side of [-1, 1]) {
        const endP = restPoints[side < 0 ? 0 : total - 1];
        const bracket = boxMesh(0.35, 0.65, 0.4, mats.steelDark);
        bracket.position.set(endP.x + side * 0.12, endP.y - 0.2, endP.z);
        group.add(bracket);
      }
      return null;
    },
  );

  {
    const { action } = addPart(
      root,
      {
        id: "universalBar",
        label: "Universal bar",
        fn: "Transverse bail tripped by every key lever to fire the escapement",
        system: "basket",
        stagger: 0.58,
        offset: { pz: 3.2, py: -1.2 },
        upstream: ["levers"],
        downstream: ["escapement.starWheel"],
      },
      (group) => {
        for (const side of [-1, 1]) {
          const pivotPost = boxMesh(0.45, 1.6, 0.6, mats.steelDark);
          pivotPost.position.set(side * 8.8, 3.8, 1.0);
          group.add(pivotPost);

          const pivotScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.55, 12), mats.brass);
          pivotScrew.rotation.z = Math.PI / 2;
          pivotScrew.position.set(side * 8.8, 3.8, 1.0);
          group.add(pivotScrew);
        }

        const inner = new THREE.Group();
        group.add(inner);

        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 17.6, 16), mats.nickel);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, 4.0, 1.0);
        bar.castShadow = true;
        inner.add(bar);

        const comb = boxMesh(16.8, 0.14, 0.65, mats.steelDark);
        comb.position.set(0, 4.1, 1.0);
        inner.add(comb);

        const tripPushrod = rodBetween(
          new THREE.Vector3(0, 4.0, 1.0),
          new THREE.Vector3(0, 5.2, -2.4),
          0.1,
          mats.nickel,
        );
        inner.add(tripPushrod);

        return inner;
      },
    );
    refs.universalBarAction = action!;
  }

  /* ----------------------------- Escapement ----------------------------- */

  {
    const { action } = addPart(
      root,
      {
        id: "escapement.starWheel",
        label: "Escapement wheel",
        fn: "Releases exactly one tooth per character",
        system: "escapement",
        stagger: 0.8,
        offset: { py: -1.6, pz: 2.6 },
        upstream: ["universalBar"],
        downstream: ["carriage.body"],
      },
      (group) => {
        const housingBridge = boxMesh(3.2, 4.2, 2.8, mats.steelDark);
        housingBridge.position.set(0, 9.9, -3.6);
        group.add(housingBridge);

        for (const zBearing of [-3.8, -2.2]) {
          const bearing = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.5, 16), mats.brass);
          bearing.rotation.x = Math.PI / 2;
          bearing.position.set(0, 11.1, zBearing - 0.2);
          group.add(bearing);
        }

        const inner = new THREE.Group();
        inner.position.set(0, 11.1, 0);
        group.add(inner);

        const arbor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.2, 16), mats.steelDark);
        arbor.rotation.x = Math.PI / 2;
        arbor.position.set(0, 0, -3.4);
        inner.add(arbor);

        const pinionHub = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.38, 16), mats.steelDark);
        pinionHub.rotation.x = Math.PI / 2;
        pinionHub.position.set(0, 0, -3.05);
        inner.add(pinionHub);
        for (let i = 0; i < 10; i++) {
          const tooth = boxMesh(0.14, 0.28, 0.36, mats.steelDark);
          const angle = (i / 10) * Math.PI * 2;
          tooth.position.set(Math.cos(angle) * 0.52, Math.sin(angle) * 0.52, 0);
          tooth.rotation.z = angle;
          pinionHub.add(tooth);
        }

        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.22, 14), mats.brass);
        collar.rotation.x = Math.PI / 2;
        collar.position.set(0, 0, -3.35);
        inner.add(collar);

        const starWheelBody = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.24, 24), mats.brass);
        starWheelBody.rotation.x = Math.PI / 2;
        starWheelBody.position.set(0, 0, -3.5);
        inner.add(starWheelBody);

        for (let i = 0; i < 15; i++) {
          const tooth = boxMesh(0.15, 0.38, 0.24, mats.brass);
          const angle = (i / 15) * Math.PI * 2;
          tooth.position.set(Math.cos(angle) * 1.05, Math.sin(angle) * 1.05, 0);
          tooth.rotation.z = angle + 0.22;
          starWheelBody.add(tooth);
        }

        return inner;
      },
    );
    refs.escapeWheelAction = action!;
  }

  addPart(
    root,
    {
      id: "escapement.pawls",
      label: "Escapement pawls",
      fn: "Loose and rigid dog rocking on each keystroke",
      system: "escapement",
      stagger: 0.81,
      offset: { pz: 2.2, py: -1.2 },
      upstream: ["universalBar"],
      downstream: ["escapement.starWheel"],
    },
    (group) => {
      const pivotTrunnion = boxMesh(2.2, 0.45, 0.5, mats.steelDark);
      pivotTrunnion.position.set(0, 10.4, -2.5);
      group.add(pivotTrunnion);

      for (const side of [-1, 1]) {
        const trunnionScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.4, 12), mats.brass);
        trunnionScrew.rotation.z = Math.PI / 2;
        trunnionScrew.position.set(side * 1.1, 10.4, -2.5);
        group.add(trunnionScrew);
      }

      const rockerCarrier = boxMesh(0.5, 1.8, 0.25, mats.steelDark);
      rockerCarrier.position.set(0, 11.1, -2.5);
      group.add(rockerCarrier);

      const rigidDog = boxMesh(0.24, 0.9, 1.4, mats.steelDark);
      rigidDog.position.set(0.42, 12.15, -3.2);
      rigidDog.rotation.z = -0.28;
      group.add(rigidDog);

      const looseDog = boxMesh(0.22, 0.95, 1.4, mats.nickel);
      looseDog.position.set(-0.42, 12.2, -3.2);
      looseDog.rotation.z = 0.28;
      group.add(looseDog);

      const leafSpring = boxMesh(0.06, 0.55, 0.12, mats.brass);
      leafSpring.position.set(-0.62, 11.9, -3.0);
      group.add(leafSpring);

      const lowerTripHorn = boxMesh(0.4, 0.4, 0.3, mats.steelDark);
      lowerTripHorn.position.set(0, 10.9, -2.45);
      group.add(lowerTripHorn);

      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.45, 10), mats.brass);
      pin.rotation.z = Math.PI / 2;
      pin.position.set(0, 10.5, -2.45);
      group.add(pin);

      return null;
    },
  );

  addPart(
    root,
    {
      id: "escapement.backspacePawl",
      label: "Backspace pawl",
      fn: "Backspacer: pushes the rack one tooth back",
      system: "escapement",
      stagger: 0.82,
      offset: { pz: 2, py: -1.4 },
      upstream: ["lever.Backspace"],
      downstream: ["escapement.starWheel"],
    },
    (group) => {
      const mountBracket = boxMesh(0.45, 1.8, 1.2, mats.steelDark);
      mountBracket.position.set(2.4, 11.5, -3.1);
      group.add(mountBracket);

      const pivotScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.5, 12), mats.brass);
      pivotScrew.rotation.z = Math.PI / 2;
      pivotScrew.position.set(2.4, 11.4, -3.1);
      group.add(pivotScrew);

      const bellcrank = boxMesh(0.24, 1.2, 0.6, mats.steelDark);
      bellcrank.position.set(2.2, 11.4, -3.0);
      bellcrank.rotation.x = -0.2;
      group.add(bellcrank);

      const pawl = boxMesh(0.22, 1.3, 0.26, mats.steelDark);
      pawl.position.set(1.6, 12.15, -3.1);
      pawl.rotation.z = 0.48;
      group.add(pawl);

      const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.8, 10), mats.brass);
      spring.position.set(2.1, 10.9, -3.1);
      group.add(spring);

      const pullRod = rodBetween(
        new THREE.Vector3(12.5, 6.2, 4.0),
        new THREE.Vector3(2.3, 11.0, -3.0),
        0.1,
        mats.steelDark,
      );
      group.add(pullRod);

      return null;
    },
  );

  /* ------------------------------ Carriage ------------------------------ */

  addPart(
    carriageGroup,
    {
      id: "carriage.body",
      label: "Carriage",
      fn: "Carries platen, front paper bail scale, and rear margin stop ruler bar",
      system: "carriage",
      stagger: 0.7,
      offset: { py: 7.5, pz: -3.5 },
      upstream: ["escapement.starWheel"],
      downstream: ["platen"],
    },
    (group) => {
      // Primary longitudinal hardened carriage rail
      const rail = boxMesh(34.5, 0.55, 0.75, mats.steelDark);
      rail.position.set(0, 12.15, -3.4);
      rail.castShadow = true;
      group.add(rail);

      // Heavy cast carriage bed
      const bed = boxMesh(26.2, 1.15, 3.8, mats.enamel);
      bed.position.set(0, 12.85, -3.7);
      bed.castShadow = true;
      group.add(bed);

      // Sculpted carriage end-housing brackets (left & right)
      for (const side of [-1, 1]) {
        const plate = roundedBoxMesh(0.85, 4.1, 4.8, 0.22, 0.06, mats.enamel);
        plate.position.set(side * 12.4, 14.05, -3.55);
        plate.castShadow = true;
        group.add(plate);

        // Curved nickel carriage release / line-space arc bracket on top of end plate
        const topEar = boxMesh(0.45, 0.9, 2.4, mats.nickel);
        topEar.position.set(side * 12.15, 16.0, -3.5);
        topEar.rotation.x = 0.22;
        group.add(topEar);

        // Ball-tipped carriage release lever rising behind each platen knob (visible in Images 2, 5, 6, 8)
        const leverArm = rodBetween(
          new THREE.Vector3(side * 12.6, 15.1, -3.8),
          new THREE.Vector3(side * 12.75, 17.75, -2.55),
          0.13,
          mats.steelDark,
        );
        group.add(leverArm);

        const leverBall = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14), mats.enamel);
        leverBall.position.set(side * 12.75, 17.85, -2.5);
        leverBall.castShadow = true;
        group.add(leverBall);

        // Platen axle journal bearing collar
        const bushing = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.9, 16), mats.steelDark);
        bushing.rotation.z = Math.PI / 2;
        bushing.position.set(side * 12.7, PLATEN.y, PLATEN.z);
        group.add(bushing);
      }

      // UNIFIED FRONT PAPER BAIL (Graduated 10..80 scale bar + wire rod + twin pinch rollers at theta = 0.64 on upper-front platen)
      const bailMat = new THREE.MeshStandardMaterial({
        map: getFrontBailScaleTexture(),
        roughness: 0.32,
        metalness: 0.78,
      });
      const thetaBailAssy = 0.64;
      const rollerRadius = 0.20;
      const rRollerCenter = PAPER_WRAP_R + rollerRadius;
      const rollerY = PLATEN.y + rRollerCenter * Math.sin(thetaBailAssy);
      const rollerZ = PLATEN.z + rRollerCenter * Math.cos(thetaBailAssy);

      const rBar = PAPER_WRAP_R + 0.07;
      const bailBar = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.34, 0.08), bailMat);
      bailBar.position.set(
        0,
        PLATEN.y + rBar * Math.sin(thetaBailAssy - 0.06),
        PLATEN.z + rBar * Math.cos(thetaBailAssy - 0.06),
      );
      bailBar.rotation.x = -(thetaBailAssy - 0.06);
      bailBar.castShadow = true;
      group.add(bailBar);

      const bailRod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 25.0, 14), mats.nickel);
      bailRod.rotation.z = Math.PI / 2;
      bailRod.position.set(0, rollerY, rollerZ);
      group.add(bailRod);

      for (const rx of [-7.6, 7.6]) {
        const bailRoller = new THREE.Mesh(new THREE.CylinderGeometry(rollerRadius, rollerRadius, 1.15, 16), mats.nickel);
        bailRoller.rotation.z = Math.PI / 2;
        bailRoller.position.set(rx, rollerY, rollerZ);
        group.add(bailRoller);
      }

      for (const side of [-1, 1]) {
        const bailArm = rodBetween(
          new THREE.Vector3(side * 12.35, rollerY, rollerZ),
          new THREE.Vector3(side * 12.35, 15.15, -3.35),
          0.11,
          mats.nickel,
        );
        group.add(bailArm);
      }

      // REAR GRADUATED MARGIN STOP RULER BAR (80..0) — modular part from src/machine/parts/rearMarginRuler.ts
      const rearBar = buildRearMarginRuler(
        { steel: mats.steelDark, steelDark: mats.steelDark, nickel: mats.nickel },
        {
          width: 27.6,
          height: 1.35,
          thickness: 0.28,
          teethCount: 80,
          scaleTexture: getRearMarginScaleTexture(),
        },
      );
      rearBar.position.set(0, 13.75, -6.55);
      rearBar.castShadow = true;
      group.add(rearBar);

      // Rounded riveted ends & mounting brackets of the rear margin bar
      for (const side of [-1, 1]) {
        const endCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.675, 0.675, 0.28, 18), mats.steelDark);
        endCyl.rotation.x = Math.PI / 2;
        endCyl.position.set(side * 13.8, 13.75, -6.55);
        group.add(endCyl);

        const endRivet = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.36, 14), mats.nickel);
        endRivet.rotation.x = Math.PI / 2;
        endRivet.position.set(side * 13.5, 13.75, -6.55);
        group.add(endRivet);

        const standOff = boxMesh(0.65, 1.1, 1.4, mats.steelDark);
        standOff.position.set(side * 12.4, 13.75, -5.85);
        group.add(standOff);
      }

      // Precision steel escapement gear rack
      const rackBase = boxMesh(22, 0.45, 0.55, mats.steelDark);
      rackBase.position.set(0, 11.35, -3.05);
      group.add(rackBase);

      for (let i = 0; i < 44; i++) {
        const tooth = boxMesh(0.12, 0.24, 0.32, mats.steelDark);
        tooth.position.set(-10.75 + i * 0.5, 11.18, -3.05);
        group.add(tooth);
      }
      return null;
    },
  );

  {
    const { action } = addPart(
      carriageGroup,
      {
        id: "platen",
        label: "Platen",
        fn: "Rubber cylinder taking every single impact",
        system: "carriage",
        stagger: 0.74,
        offset: { py: 3.6 },
        parentId: "carriage.body",
        upstream: ["carriage.body"],
        downstream: ["paper.sheet"],
      },
      (group) => {
        group.position.set(0, PLATEN.y, PLATEN.z);
        const inner = new THREE.Group();
        group.add(inner);

        const rubber = new THREE.Mesh(new THREE.CylinderGeometry(PLATEN.r, PLATEN.r, PLATEN.len, 40), mats.rubber);
        rubber.rotation.z = Math.PI / 2;
        rubber.castShadow = true;
        inner.add(rubber);

        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, PLATEN.len + 4.4, 16), mats.nickel);
        axle.rotation.z = Math.PI / 2;
        inner.add(axle);
        return inner;
      },
    );
    refs.platenAction = action!;
  }

  for (const side of [-1, 1]) {
    const { action } = addPart(
      carriageGroup,
      {
        id: `platen.knob${side < 0 ? "L" : "R"}`,
        label: side < 0 ? "Left platen knob" : "Right platen knob",
        fn: "Fluted hand wheel for feeding paper by hand",
        system: "carriage",
        stagger: 0.76,
        offset: { px: side * 2.6 },
        parentId: "carriage.body",
        upstream: [],
        downstream: ["platen"],
      },
      (group) => {
        group.position.set(side * (PLATEN.len / 2 + 1.55), PLATEN.y, PLATEN.z);
        const inner = new THREE.Group();
        group.add(inner);

        // Dark fluted platen knob with recessed smooth dark center disc
        const knob = new THREE.Mesh(createKnurledPlatenKnobGeometry(1.48, 0.96), mats.keyRim);
        knob.rotation.z = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        knob.castShadow = true;
        inner.add(knob);

        // Dense fluted perimeter grip ridges (32 flutes matching Images 2, 5, 7, 8)
        for (let i = 0; i < 32; i++) {
          const a = (i / 32) * Math.PI * 2;
          const ridge = boxMesh(0.58, 0.08, 0.11, mats.enamel);
          ridge.position.set(side * 0.18, Math.cos(a) * 1.44, Math.sin(a) * 1.44);
          ridge.rotation.x = a;
          inner.add(ridge);
        }

        // Smooth recessed dark center cap inside the outer bevel ring
        const innerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.88, 24), mats.enamel);
        innerCap.rotation.z = Math.PI / 2;
        innerCap.position.x = side * 0.06;
        inner.add(innerCap);

        return inner;
      },
    );
    if (side < 0) refs.platenKnobLAction = action!;
    else refs.platenKnobRAction = action!;
  }

  {
    const { action } = addPart(
      carriageGroup,
      {
        id: "platen.ratchet",
        label: "Line-spacing ratchet",
        fn: "Turns the platen exactly one line per return",
        system: "carriage",
        stagger: 0.77,
        offset: { px: -2.2 },
        parentId: "carriage.body",
        upstream: ["carriage.returnLever"],
        downstream: ["platen"],
      },
      (group) => {
        group.position.set(-(PLATEN.len / 2 + 0.75), PLATEN.y, PLATEN.z);
        const inner = new THREE.Group();
        group.add(inner);
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.38, 24), mats.steelDark);
        wheel.rotation.z = Math.PI / 2;
        inner.add(wheel);
        for (let i = 0; i < 18; i++) {
          const tooth = boxMesh(0.4, 0.18, 0.32, mats.steelDark);
          const angle = (i / 18) * Math.PI * 2;
          tooth.position.set(0, Math.cos(angle) * 1.4, Math.sin(angle) * 1.4);
          tooth.rotation.x = angle;
          inner.add(tooth);
        }
        return inner;
      },
    );
    refs.ratchetAction = action!;
  }

  {
    const { action } = addPart(
      carriageGroup,
      {
        id: "carriage.returnLever",
        label: "Carriage return lever",
        fn: "Throws the carriage home and feeds a line",
        system: "carriage",
        stagger: 0.78,
        offset: { px: -2.8, py: 1.4 },
        parentId: "carriage.body",
        upstream: [],
        downstream: ["platen.ratchet", "carriage.body"],
      },
      (group) => {
        group.position.set(-11.8, 15.65, -2.8);
        const inner = new THREE.Group();
        group.add(inner);

        // Pivoting boss on left carriage housing
        const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 16), mats.nickel);
        inner.add(boss);

        // Flat stamped chrome/steel return arm sweeping forward and outward over the left shoulder (Images 3, 5, 6)
        const arm1 = boxMesh(0.42, 0.18, 3.6, mats.nickel);
        arm1.position.set(-1.1, 0.35, 1.55);
        arm1.rotation.y = -0.45;
        arm1.rotation.x = -0.14;
        arm1.castShadow = true;
        inner.add(arm1);

        // Angled flat paddle tip at the front end of the return lever
        const paddle = boxMesh(0.22, 0.68, 1.55, mats.nickel);
        paddle.position.set(-2.15, 0.58, 3.45);
        paddle.rotation.y = -0.55;
        paddle.rotation.z = 0.25;
        paddle.castShadow = true;
        inner.add(paddle);

        return inner;
      },
    );
    refs.returnLeverAction = action!;
  }

  for (const x of [-7, 7]) {
    addPart(
      carriageGroup,
      {
        id: `carriage.feedRoller${x < 0 ? "L" : "R"}`,
        label: "Feed roller",
        fn: "Pinch roller feeding the sheet through",
        system: "carriage",
        stagger: 0.8,
        offset: { py: -1.4 },
        parentId: "carriage.body",
        upstream: [],
        downstream: ["paper.sheet"],
      },
      (group) => {
        group.position.set(x, 12.08, -3.4);
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.4, 14), mats.rubber);
        roller.rotation.z = Math.PI / 2;
        group.add(roller);
        return null;
      },
    );
  }

  // Sliding sheet-metal margin stops on the rear graduated margin bar (visible in Images 5, 6, 8)
  for (const x of [-6.8, 9.6]) {
    addPart(
      carriageGroup,
      {
        id: `carriage.marginStop${x < 0 ? "L" : "R"}`,
        label: x < 0 ? "Left margin stop" : "Right margin stop",
        fn: x < 0 ? "Sliding rear margin clip setting left carriage stop" : "Sliding rear margin clip setting right line-end stop",
        system: "carriage",
        stagger: 0.81,
        offset: { py: 1.4, pz: -1.8 },
        parentId: "carriage.body",
        upstream: [],
        downstream: ["carriage.body"],
      },
      (group) => {
        group.position.set(x, 13.75, -6.55);

        // Main sliding clip body wrapping the rear graduated ruler bar
        const clipBody = boxMesh(1.35, 1.85, 0.62, mats.steelDark);
        clipBody.castShadow = true;
        group.add(clipBody);

        // Lower tapered pointer skirt hanging below the bar
        const lowerSkirt = boxMesh(0.95, 1.15, 0.45, mats.steelDark);
        lowerSkirt.position.set(0, -1.25, 0);
        group.add(lowerSkirt);

        // Serrated pinch thumb tab on top of the margin stop clip
        const thumbTab = boxMesh(1.55, 0.24, 0.92, mats.nickel);
        thumbTab.position.set(0, 1.05, -0.08);
        thumbTab.rotation.x = -0.18;
        group.add(thumbTab);

        return null;
      },
    );
  }

  {
    const { action } = addPart(
      root,
      {
        id: "carriage.bell",
        label: "Margin warning bell",
        fn: "Rings six characters before the right margin",
        system: "frame",
        stagger: 0.82,
        offset: { px: -2.0, py: -1.2 },
        upstream: ["carriage.marginStopR"],
        downstream: [],
      },
      (group) => {
        group.position.set(-9.6, 5.8, -5.6);
        const inner = new THREE.Group();
        group.add(inner);

        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(1.25, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.48),
          mats.bellMetal,
        );
        dome.rotation.x = Math.PI;
        dome.castShadow = true;
        inner.add(dome);

        const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.65, 14), mats.steelDark);
        stud.position.y = 0.2;
        inner.add(stud);

        const screwCap = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 14), mats.nickel);
        screwCap.position.y = 0.52;
        inner.add(screwCap);

        const bracket = rodBetween(new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(1.4, 0.2, -0.9), 0.14, mats.steelDark);
        group.add(bracket);

        const clapperArm = rodBetween(new THREE.Vector3(0.6, 0.2, 0), new THREE.Vector3(1.2, 0.5, 0.4), 0.06, mats.nickel);
        group.add(clapperArm);

        const clapperBall = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), mats.nickel);
        clapperBall.position.set(1.2, 0.5, 0.4);
        group.add(clapperBall);

        return inner;
      },
    );
    refs.bellAction = action!;
  }

  addPart(
    carriageGroup,
    {
      id: "carriage.paperTable",
      label: "Paper table",
      fn: "Tall angled black metal backrest emblazoned with gold 'Platen 3D' script",
      system: "carriage",
      stagger: 0.75,
      offset: { pz: -2.4, py: 1.2 },
      parentId: "carriage.body",
      upstream: [],
      downstream: ["paper.sheet"],
    },
    (group) => {
      // Positioned so its front face (+0.08 local Z) sits 0.06 units behind/under the paper sheet (n = -rWrap - 0.06)
      const normalClearance = 0.14;
      const centerY = LIP_Y + (TABLE_LENGTH / 2) * Math.cos(TILT_ANGLE) - normalClearance * Math.sin(TILT_ANGLE);
      const centerZ = LIP_Z - (TABLE_LENGTH / 2) * Math.sin(TILT_ANGLE) - normalClearance * Math.cos(TILT_ANGLE);

      group.position.set(0, centerY, centerZ);

      const tilted = new THREE.Group();
      tilted.rotation.x = -TILT_ANGLE;
      group.add(tilted);

      // Front face with gold "Platen 3D" calligraphy, dark enamel on remaining 5 faces
      const frontMat = new THREE.MeshPhysicalMaterial({
        map: getPaperTableScaleTexture(),
        roughness: 0.32,
        metalness: 0.35,
        clearcoat: 0.65,
        clearcoatRoughness: 0.24,
      });
      const tableMats = [
        mats.enamel, // +X
        mats.enamel, // -X
        mats.enamel, // +Y
        mats.enamel, // -Y
        frontMat,    // +Z (Front face with "Platen 3D" gold script)
        mats.enamel, // -Z (Rear face)
      ];
      const tableGeo = new THREE.BoxGeometry(TABLE_WIDTH, TABLE_LENGTH, 0.16);
      const table = new THREE.Mesh(tableGeo, tableMats);
      table.castShadow = true;
      table.receiveShadow = true;
      tilted.add(table);

      // Rolled cylindrical top bead curled backward (-Z) so the front paper-bearing surface is completely flush
      const topRoll = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, TABLE_WIDTH + 0.15, 20),
        mats.enamel,
      );
      topRoll.rotation.z = Math.PI / 2;
      topRoll.position.set(0, TABLE_LENGTH / 2, -0.06);
      topRoll.castShadow = true;
      tilted.add(topRoll);

      // Side support ears flanking the paper table
      for (const side of [-1, 1]) {
        const ear = boxMesh(0.24, TABLE_LENGTH * 0.72, 0.55, mats.enamel);
        ear.position.set(side * (TABLE_WIDTH / 2 + 0.08), -TABLE_LENGTH * 0.1, -0.18);
        tilted.add(ear);
      }

      return null;
    },
  );

  /* ---------------------- Upper Return Guide --------------------------- */

  const topGuidePart = addPart(
    carriageGroup,
    {
      id: "carriage.topGuide",
      label: "Upper return guide",
      fn: "Upper loop return roller and twin support stanchions for continuous loop feed",
      system: "carriage",
      stagger: 0.76,
      offset: { py: 2.5, pz: -1.5 },
      parentId: "carriage.body",
      upstream: ["carriage.body"],
      downstream: ["paper.sheet"],
    },
    (group) => {
      const paperWidth = 21.0;
      const topCenter = new THREE.Vector3(0, PLATEN.y + 10.5, PLATEN.z - 1.4);

      // Upper Return Roller: Cylinder rotated along X-axis (rotation.z = Math.PI / 2)
      const rollerGeom = new THREE.CylinderGeometry(0.45, 0.45, paperWidth + 0.8, 24);
      const roller = new THREE.Mesh(rollerGeom, mats.nickel);
      roller.position.copy(topCenter);
      roller.rotation.z = Math.PI / 2;
      roller.castShadow = true;
      group.add(roller);

      // Knurled decorative end-caps on both ends of the upper roller
      for (const side of [-1, 1]) {
        const capX = side * (paperWidth + 0.8) / 2;

        // Brass collar ring
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.25, 24), mats.brass);
        collar.position.set(capX, topCenter.y, topCenter.z);
        collar.rotation.z = Math.PI / 2;
        group.add(collar);

        // Dark steel knurled thumb knob
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.35, 24), mats.steelDark);
        knob.position.set(capX + side * 0.28, topCenter.y, topCenter.z);
        knob.rotation.z = Math.PI / 2;
        group.add(knob);

        // Polished nickel axle pin
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.3, 16), mats.nickel);
        axle.position.set(capX + side * 0.55, topCenter.y, topCenter.z);
        axle.rotation.z = Math.PI / 2;
        group.add(axle);
      }

      // Twin nickel support stanchion rods rising from carriage end-plates
      for (const side of [-1, 1]) {
        const stanchionX = side * (paperWidth / 2 + 0.6); // ±11.1
        const basePos = new THREE.Vector3(stanchionX, 14.1, -3.5);
        const topPos = new THREE.Vector3(stanchionX, topCenter.y, topCenter.z);

        // Main stanchion rod
        const rod = rodBetween(basePos, topPos, 0.16, mats.nickel, 12);
        rod.castShadow = true;
        group.add(rod);

        // Base mounting bracket boss
        const baseBracket = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.45, 0.6, 16), mats.nickel);
        baseBracket.position.copy(basePos);
        group.add(baseBracket);

        // Upper axle sleeve bearing
        const topBearing = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 16), mats.brass);
        topBearing.position.copy(topPos);
        topBearing.rotation.z = Math.PI / 2;
        group.add(topBearing);
      }

      return null;
    },
  );
  refs.topGuide = topGuidePart.partGroup;

  const paperMesh = buildPaperMesh(paper);
  addPart(
    carriageGroup,
    {
      id: "paper.sheet",
      label: "Paper sheet",
      fn: "A4 sheet — where impacts become a document",
      system: "paper",
      stagger: 0.72,
      offset: { py: 4.5, pz: 2.5 },
      parentId: "carriage.body",
      upstream: ["platen"],
      downstream: [],
    },
    (group) => {
      group.add(paperMesh.mesh);
      return null;
    },
  );
  refs.paperMesh = paperMesh.mesh;
  refs.updatePaper = paperMesh.update;

  /* ------------------------------- Ribbon ------------------------------- */

  const SPOOL_Y = 12.05;
  const SPOOL_X = 10.2;
  const SPOOL_Z = 1.35;
  for (const side of [-1, 1]) {
    const { action } = addPart(
      root,
      {
        id: `ribbon.spool${side < 0 ? "L" : "R"}`,
        label: side < 0 ? "Left ribbon spool" : "Right ribbon spool",
        fn: side < 0 ? "Takes up the spent ribbon" : "Feeds fresh ribbon per character",
        system: "ribbon",
        stagger: 0.62,
        offset: { px: side * 5.5, py: 1.2 },
        upstream: ["escapement.starWheel"],
        downstream: ["ribbon.strip"],
      },
      (group) => {
        group.position.set(side * SPOOL_X, SPOOL_Y, SPOOL_Z);
        const inner = new THREE.Group();
        group.add(inner);

        // 1. Top stamped sheet-metal flange disc with 4 curved window cutouts sitting flush inside the glossy black spool cup
        const topFlange = new THREE.Mesh(createRibbonSpoolFlangeGeometry(2.62, 0.08), mats.enamel);
        topFlange.position.y = 0.62;
        topFlange.castShadow = true;
        inner.add(topFlange);

        // Top flange rolled outer rim ring
        const topRim = new THREE.Mesh(new THREE.TorusGeometry(2.60, 0.05, 8, 36), mats.steelDark);
        topRim.rotation.x = Math.PI / 2;
        topRim.position.y = 0.62;
        inner.add(topRim);

        // 2. Bottom stamped sheet-metal flange disc
        const bottomFlange = new THREE.Mesh(createRibbonSpoolFlangeGeometry(2.62, 0.08), mats.enamel);
        bottomFlange.position.y = -0.58;
        bottomFlange.castShadow = true;
        inner.add(bottomFlange);

        // 3. Central wound inked cloth ribbon core (visible through the 4 top flange windows)
        const woundRibbonMat = new THREE.MeshStandardMaterial({
          map: getWoundRibbonTexture(),
          normalMap: mats.ribbon.normalMap,
          normalScale: new THREE.Vector2(0.8, 0.8),
          roughness: 0.88,
          metalness: 0.05,
        });
        const ribbonCore = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 1.12, 36), woundRibbonMat);
        ribbonCore.castShadow = true;
        inner.add(ribbonCore);

        // Inner cylindrical steel core drum
        const coreDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.18, 24), mats.steelDark);
        inner.add(coreDrum);

        // 4. Center drive spindle arbor & brushed steel top cap (matching 67ozsgeb.jpg & fljn27vb.jpg)
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.50, 16), mats.steelDark);
        inner.add(hub);

        const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.18, 24), mats.nickel);
        topCap.position.y = 0.72;
        inner.add(topCap);

        // 5. Under-spool driving ratchet plate with 3 drive pins
        const ratchetDriver = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.14, 12), mats.steelDark);
        ratchetDriver.position.y = -0.68;
        inner.add(ratchetDriver);

        // 6. Angled chrome ribbon guide roller bracket & tension arm at the inner front edge of each spool cup
        // (exact match to j2xnq3rw.jpg, tfw3z7o6.jpg, fljn27vb.jpg)
        const guideBracket = boxMesh(1.45, 0.14, 0.65, mats.nickel);
        guideBracket.position.set(side * -2.65, 0.42, -1.65);
        guideBracket.rotation.y = side * -0.42;
        group.add(guideBracket);

        const guideScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.12, 14), mats.nickel);
        guideScrew.position.set(side * -2.35, 0.50, -1.85);
        group.add(guideScrew);

        const guideRoller = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.85, 14), mats.nickel);
        guideRoller.position.set(side * -3.15, 0.15, -1.35);
        group.add(guideRoller);

        return inner;
      },
    );
    if (side < 0) refs.spoolL = action!;
    else refs.spoolR = action!;
  }

  {
    const { action } = addPart(
      root,
      {
        id: "vibrator",
        label: "Ribbon vibrator",
        fn: "Winged stamped-steel ribbon vibrator carrier lifting the ribbon into the strike path",
        system: "ribbon",
        stagger: 0.63,
        offset: { pz: 4.2, py: 0.8 },
        upstream: ["typebars"],
        downstream: ["paper.sheet"],
      },
      (group) => {
        group.position.set(0, 12.82, -1.34);
        const inner = new THREE.Group();
        group.add(inner);

        // Winged trapezoidal stamped-steel ribbon vibrator carrier with two triangular side cutout windows
        // and central U-strike notch (exact match to tfw3z7o6.jpg & fljn27vb.jpg)
        const shape = new THREE.Shape();
        const sw = 0.68;
        const stemB = -0.82;
        const stemT = -0.10;

        shape.moveTo(-sw, stemB);
        shape.lineTo(sw, stemB);
        shape.lineTo(sw, stemT);

        // Flare out to wide trapezoidal right wing
        shape.lineTo(1.75, 0.08);
        shape.lineTo(1.22, 1.38);
        shape.lineTo(0.42, 1.38);

        // Central strike U-notch
        shape.lineTo(0.36, 0.52);
        shape.lineTo(-0.36, 0.52);
        shape.lineTo(-0.42, 1.38);

        // Left wing top & outer slope
        shape.lineTo(-1.22, 1.38);
        shape.lineTo(-1.75, 0.08);
        shape.lineTo(-sw, stemT);
        shape.closePath();

        // Left and right triangular wing cutout windows (visible in tfw3z7o6.jpg & fljn27vb.jpg)
        for (const side of [-1, 1]) {
          const wingHole = new THREE.Path();
          wingHole.moveTo(side * 0.72, 0.25);
          wingHole.lineTo(side * 1.38, 0.25);
          wingHole.lineTo(side * 1.02, 1.06);
          wingHole.closePath();
          shape.holes.push(wingHole);
        }

        // Lower rectangular window in stem base
        const baseHole = new THREE.Path();
        baseHole.moveTo(-0.42, -0.62);
        baseHole.lineTo(0.42, -0.62);
        baseHole.lineTo(0.42, -0.18);
        baseHole.lineTo(-0.42, -0.18);
        baseHole.closePath();
        shape.holes.push(baseHole);

        const extrudeSettings: THREE.ExtrudeGeometryOptions = {
          steps: 1,
          depth: 0.08,
          bevelEnabled: true,
          bevelThickness: 0.02,
          bevelSize: 0.02,
          bevelSegments: 2,
        };

        const vibratorCarrierGeo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
        const vibratorCarrier = new THREE.Mesh(vibratorCarrierGeo, mats.nickel);
        vibratorCarrier.position.set(0, 0.32, -0.04);
        inner.add(vibratorCarrier);

        // Center ribbon section resting behind the vibrator wings
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.54), mats.ribbon);
        strip.position.set(0, 0.88, -0.06);
        inner.add(strip);

        // Rear actuator link rod positioned cleanly behind the segment frame
        const rearActuatorRod = rodBetween(
          new THREE.Vector3(0, -0.45, 0),
          new THREE.Vector3(0, -1.2, -1.0),
          0.12,
          mats.steelDark,
        );
        inner.add(rearActuatorRod);

        const verticalGuideRod = rodBetween(
          new THREE.Vector3(0, -1.2, -1.0),
          new THREE.Vector3(0, -7.9, -1.0),
          0.1,
          mats.steelDark,
        );
        inner.add(verticalGuideRod);

        return inner;
      },
    );
    refs.vibratorAction = action!;
  }

  refs.ribbonSideL = createDynamicRibbonMesh(mats.ribbon, 36);
  refs.ribbonSideL.name = "ribbon.strip.left";
  refs.ribbonSideL.userData.partId = "ribbon.strip";
  root.add(refs.ribbonSideL);

  refs.ribbonSideR = createDynamicRibbonMesh(mats.ribbon, 36);
  refs.ribbonSideR.name = "ribbon.strip.right";
  refs.ribbonSideR.userData.partId = "ribbon.strip";
  root.add(refs.ribbonSideR);

  addPart(
    root,
    {
      id: "ribbon.strip",
      label: "Ink ribbon",
      fn: "Woven inked fabric between slug and sheet",
      system: "ribbon",
      stagger: 0.64,
      offset: { py: 2.2 },
      upstream: ["ribbon.spoolL", "ribbon.spoolR", "vibrator"],
      downstream: ["paper.sheet"],
    },
    () => null,
  );

  refs.ribbonTipL = new THREE.Vector3(-1.15, 13.62, -1.38);
  refs.ribbonTipR = new THREE.Vector3(1.15, 13.62, -1.38);

  addPart(
    root,
    {
      id: "ribbon.advance",
      label: "Ribbon advance gear",
      fn: "Steps the ribbon on every escapement release",
      system: "ribbon",
      stagger: 0.65,
      offset: { py: -1.8 },
      upstream: ["escapement.starWheel"],
      downstream: ["ribbon.spoolR"],
    },
    (group) => {
      // Group for rotating cross-shaft components lowered safely under the basket
      const gearGroup = new THREE.Group();
      gearGroup.position.set(0, 5.2, -3.6);

      const driveShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 20.0, 16), mats.steelDark);
      driveShaft.rotation.z = Math.PI / 2;
      gearGroup.add(driveShaft);

      const miterGearH = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.2, 0.28, 14), mats.brass);
      miterGearH.rotation.z = Math.PI / 2;
      miterGearH.position.set(9.5, 0, 0);
      gearGroup.add(miterGearH);

      const ratchetWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.3, 18), mats.brass);
      ratchetWheel.rotation.z = Math.PI / 2;
      ratchetWheel.position.set(4.8, 0, 0);
      gearGroup.add(ratchetWheel);

      for (let i = 0; i < 12; i++) {
        const tooth = boxMesh(0.28, 0.15, 0.24, mats.brass);
        const angle = (i / 12) * Math.PI * 2;
        tooth.position.set(4.8, Math.cos(angle) * 0.92, Math.sin(angle) * 0.92);
        tooth.rotation.x = angle + 0.25;
        gearGroup.add(tooth);
      }
      group.add(gearGroup);
      refs.ribbonAdvanceGear = gearGroup;

      // Group for right vertical spindle components extending from Y = 5.2 up to spool height
      const spindleGroup = new THREE.Group();
      spindleGroup.position.set(SPOOL_X, 5.2, -1.2);

      const rightSpoolSpindle = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 7.0, 14), mats.steelDark);
      rightSpoolSpindle.position.set(0, 3.5, 0);
      spindleGroup.add(rightSpoolSpindle);

      const miterGearV = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.38, 0.28, 14), mats.brass);
      spindleGroup.add(miterGearV);

      group.add(spindleGroup);
      refs.ribbonAdvanceSpindle = spindleGroup;

      // Group for the rocker actuated by universal bar
      const rockerGroup = new THREE.Group();
      rockerGroup.position.set(5.15, 5.7, -3.6);

      const pawlRocker = boxMesh(0.24, 1.3, 0.38, mats.steelDark);
      pawlRocker.rotation.x = 0.32;
      rockerGroup.add(pawlRocker);

      const drivePawl = boxMesh(0.16, 0.8, 0.18, mats.steelDark);
      drivePawl.position.set(0, 0.4, 0.22);
      drivePawl.rotation.x = -0.42;
      rockerGroup.add(drivePawl);

      const actRod = rodBetween(
        new THREE.Vector3(-0.65, -0.6, 1.7),
        new THREE.Vector3(0, -0.4, 0),
        0.1,
        mats.steelDark,
      );
      rockerGroup.add(actRod);

      group.add(rockerGroup);
      refs.ribbonAdvanceRocker = rockerGroup;

      // Bearing pillow block brackets anchoring the cross-shaft to the chassis frame
      for (const xBracket of [-9.4, 0, 9.4]) {
        const pillowBlock = boxMesh(0.55, 1.2, 0.7, mats.steelDark);
        pillowBlock.position.set(xBracket, 4.8, -3.6);
        group.add(pillowBlock);

        const brassBushing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.6, 12), mats.brass);
        brassBushing.rotation.z = Math.PI / 2;
        brassBushing.position.set(xBracket, 5.2, -3.6);
        group.add(brassBushing);
      }

      // Anti-reverse retention click pawl (static housing)
      const holdPawl = boxMesh(0.16, 0.65, 0.16, mats.steelDark);
      holdPawl.position.set(4.8, 4.45, -3.18);
      holdPawl.rotation.x = 0.48;
      group.add(holdPawl);

      return null;
    },
  );

  addPart(
    root,
    {
      id: "ribbon.reverse",
      label: "Ribbon reverse pawl",
      fn: "Flips the feed direction at spool end",
      system: "ribbon",
      stagger: 0.66,
      offset: { py: -1.8, px: -1.5 },
      upstream: ["ribbon.spoolL"],
      downstream: ["ribbon.advance"],
    },
    (group) => {
      // Left vertical spool spindle shaft connecting left spool to cross-shaft
      const spindleGroup = new THREE.Group();
      spindleGroup.position.set(-SPOOL_X, 5.2, -1.2);

      const leftSpoolSpindle = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 7.0, 14), mats.steelDark);
      leftSpoolSpindle.position.set(0, 3.5, 0);
      spindleGroup.add(leftSpoolSpindle);

      const miterGearV = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.38, 0.28, 14), mats.brass);
      spindleGroup.add(miterGearV);

      group.add(spindleGroup);
      refs.ribbonReverseSpindle = spindleGroup;

      // Left miter bevel gear pair transferring rotation to vertical spindle
      const gearGroup = new THREE.Group();
      gearGroup.position.set(-9.5, 5.2, -3.6);

      const miterGearH = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.38, 0.28, 14), mats.brass);
      miterGearH.rotation.z = Math.PI / 2;
      gearGroup.add(miterGearH);

      group.add(gearGroup);
      refs.ribbonReverseGear = gearGroup;

      // Left and Right Ribbon Reverse Sensing Arms (Pawls) extending through deck slots
      for (const side of [-1, 1]) {
        const mount = boxMesh(0.35, 0.85, 0.45, mats.steelDark);
        mount.position.set(side * 8.2, 11.4, 0.5);
        group.add(mount);

        const fork = boxMesh(0.16, 0.9, 0.35, mats.nickel);
        fork.position.set(side * 8.0, 12.0, 0.5);
        group.add(fork);

        const dropperRod = rodBetween(
          new THREE.Vector3(side * 8.2, 11.2, 0.5),
          new THREE.Vector3(side * 8.2, 5.4, -3.6),
          0.08,
          mats.steelDark,
        );
        group.add(dropperRod);
      }

      // Low-level transverse shifter rod parallel to the ribbon advance drive shaft
      const shiftLink = boxMesh(17.6, 0.16, 0.16, mats.steelDark);
      shiftLink.position.set(0, 5.4, -3.6);
      group.add(shiftLink);

      // Clutch toggle block down on the chassis floor
      const toggle = boxMesh(0.42, 0.6, 0.32, mats.brass);
      toggle.position.set(0, 5.4, -3.6);
      group.add(toggle);

      return null;
    },
  );

  /* -------------------------------- Frame ------------------------------- */

  addPart(
    root,
    {
      id: "frame.chassis",
      label: "Main chassis",
      fn: "Die-cast hollow perimeter frame with stepped bottom flange housing internal linkages",
      system: "frame",
      stagger: 0.94,
      offset: {},
    },
    (group) => {
      group.position.set(0, 2.4, 4.4); // Desk base level

      // 1. 4 Molded Rubber Feet under the base corners
      const feetCoords = [
        [-17.2, 10.2],
        [17.2, 10.2],
        [17.2, -10.2],
        [-17.2, -10.2],
      ];
      for (const [fx, fz] of feetCoords) {
        const foot = new THREE.Mesh(
          new THREE.CylinderGeometry(1.5, 1.8, 0.55, 24),
          mats.rubber,
        );
        foot.position.set(fx, -0.28, fz);
        foot.receiveShadow = true;
        group.add(foot);
      }

      // 2. Stepped Outer Base Rim Moulding running around the rear and side perimeter
      const baseFlange = roundedBoxMesh(40.6, 0.48, 23.0, 1.15, 0.12, mats.enamel);
      baseFlange.position.set(0, 0.18, -0.35);
      baseFlange.castShadow = true;
      baseFlange.receiveShadow = true;
      group.add(baseFlange);

      // Ultra-matte deep black shadow well floor above baseFlange under the key levers so parallel steel levers and vertical key stems pop cleanly
      const shadowWellMat = new THREE.MeshStandardMaterial({
        color: 0x040405,
        roughness: 1.0,
        metalness: 0.0,
        envMapIntensity: 0.0,
      });
      const bottomPan = new THREE.Mesh(
        new THREE.BoxGeometry(37.6, 0.16, 22.0),
        shadowWellMat,
      );
      bottomPan.position.set(0, 0.44, 0.20);
      bottomPan.receiveShadow = true;
      group.add(bottomPan);

      // 3. Side Base Ledges & Inner Linkage Clearances
      for (const side of [-1, 1]) {
        const sx = side * 18.8;
        const innerLedge = boxMesh(1.0, 0.8, 21.5, mats.steelDark);
        innerLedge.position.set(sx, 0.8, 0.2);
        group.add(innerLedge);
      }

      // 4. Rear Transverse Bridge Cross-Member & Escapement Cradle
      const crossBridge = roundedBoxMesh(37.6, 1.3, 1.5, 0.2, 0.05, mats.enamel);
      crossBridge.position.set(0, 6.1, -6.8);
      crossBridge.castShadow = true;
      group.add(crossBridge);

      const centerBracket = boxMesh(3.4, 2.2, 1.8, mats.steelDark);
      centerBracket.position.set(0, 5.4, -6.8);
      group.add(centerBracket);

      const lowerMount = boxMesh(8.0, 1.2, 2.0, mats.steelDark);
      lowerMount.position.set(0, 0.8, -5.8);
      group.add(lowerMount);

      return null;
    },
  );

  for (const side of [-1, 1]) {
    addPart(
      root,
      {
        id: `frame.sidePanel${side < 0 ? "L" : "R"}`,
        label: side < 0 ? "Left side fender" : "Right side fender",
        fn: "Continuous swept side cheek panel — opens in cutaway view",
        system: "frame",
        stagger: 0.86,
        offset: { px: side * 6.5, ry: side * 0.35 },
        cutawayFade: true,
      },
      (group) => {
        group.position.set(side * 19.6, 0, 0);

        // Continuous swept fender cheek with authentic S-curve silhouette (Chassis.mp4 & 67ozsgeb.jpg)
        const fender = new THREE.Mesh(createSideFenderGeometry(0.82), mats.enamelPanel);
        fender.castShadow = true;
        fender.receiveShadow = true;
        group.add(fender);

        return null;
      },
    );
  }

  addPart(
    root,
    {
      id: "frame.rearPanel",
      label: "Rear panel",
      fn: "Stamped enamel back panel with recessed rectangular emboss and 4 corner rivets",
      system: "frame",
      stagger: 0.87,
      offset: { pz: -5.5 },
      cutawayFade: true,
    },
    (group) => {
      group.position.set(0, 7.1, -7.1);

      // Main rear body wall
      const back = roundedBoxMesh(39.6, 9.2, 0.62, 0.32, 0.08, mats.enamelPanel);
      back.castShadow = true;
      back.receiveShadow = true;
      group.add(back);

      // Stamped rectangular recessed inner panel frame on rear wall (ipvusne0.jpg)
      const recessBorder = roundedBoxMesh(33.4, 5.8, 0.18, 0.55, 0.05, mats.steelDark);
      recessBorder.position.set(0, -0.1, -0.26);
      group.add(recessBorder);

      const recessCenter = roundedBoxMesh(32.8, 5.2, 0.22, 0.45, 0.05, mats.enamelPanel);
      recessCenter.position.set(0, -0.1, -0.29);
      group.add(recessCenter);

      // 4 Domed corner rivets on the rear panel (exact match to ipvusne0.jpg)
      for (const rx of [-18.2, 18.2]) {
        for (const ry of [-3.4, 3.3]) {
          const rivet = new THREE.Mesh(
            new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
            mats.steelDark,
          );
          rivet.rotation.x = -Math.PI / 2;
          rivet.position.set(rx, ry, -0.30);
          group.add(rivet);
        }
      }

      return null;
    },
  );

  addPart(
    root,
    {
      id: "frame.apron",
      label: "Front apron & open keybed guard bar",
      fn: "Wrap-around open front chassis guard bar with stepped center lip in front of the spacebar",
      system: "frame",
      stagger: 0.88,
      offset: { pz: 5, py: -1.2 },
      cutawayFade: true,
    },
    (group) => {
      group.position.set(0, 4.1, 16.0);

      // Open wrap-around U-shaped front guard bar with stepped center drop in front of the spacebar
      // (Exact match to tfw3z7o6.jpg, fljn27vb.jpg, j2xnq3rw.jpg, and Chassis.mp4 — no solid plate above the key levers!)
      const centerBar = roundedBoxMesh(30.4, 1.78, 1.32, 0.35, 0.10, mats.enamelPanel);
      centerBar.position.set(0, -0.68, 0.24);
      centerBar.castShadow = true;
      centerBar.receiveShadow = true;
      group.add(centerBar);

      // Left and right raised corner shoulders of the front guard bar curving into the side fenders
      for (const side of [-1, 1]) {
        const cornerBlock = roundedBoxMesh(5.4, 2.55, 1.36, 0.55, 0.10, mats.enamelPanel);
        cornerBlock.position.set(side * 17.1, -0.28, 0.22);
        cornerBlock.castShadow = true;
        cornerBlock.receiveShadow = true;
        group.add(cornerBlock);

        // Left and right inner keyboard perimeter side rails
        const trayWall = roundedBoxMesh(1.35, 2.85, 10.8, 0.32, 0.08, mats.enamelPanel);
        trayWall.position.set(side * 19.1, -0.05, -4.9);
        trayWall.castShadow = true;
        group.add(trayWall);
      }

      // Gold serif "Standart Portable Typewriter" decal across the front apron bar (exact match to tfw3z7o6.jpg & fljn27vb.jpg)
      const apronDecalCanvas = document.createElement("canvas");
      apronDecalCanvas.width = 1024;
      apronDecalCanvas.height = 128;
      const dCtx = apronDecalCanvas.getContext("2d")!;
      dCtx.clearRect(0, 0, 1024, 128);
      dCtx.textAlign = "center";
      dCtx.textBaseline = "middle";
      const goldGrad = dCtx.createLinearGradient(200, 24, 824, 104);
      goldGrad.addColorStop(0, "#f3d58d");
      goldGrad.addColorStop(0.5, "#dfb564");
      goldGrad.addColorStop(1, "#c89b48");
      dCtx.fillStyle = "rgba(0,0,0,0.85)";
      dCtx.font = "700 56px 'Courier Prime', Georgia, serif";
      dCtx.fillText("Standart Portable Typewriter", 514, 68);
      dCtx.fillStyle = goldGrad;
      dCtx.fillText("Standart Portable Typewriter", 512, 64);

      const apronDecalTex = new THREE.CanvasTexture(apronDecalCanvas);
      apronDecalTex.colorSpace = THREE.SRGBColorSpace;
      apronDecalTex.anisotropy = 8;

      const decalPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(17.5, 1.55),
        new THREE.MeshBasicMaterial({
          map: apronDecalTex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
      );
      decalPlane.position.set(0, -0.62, 1.03);
      group.add(decalPlane);

      return null;
    },
  );

  for (const side of [-1, 1]) {
    addPart(
      root,
      {
        id: `frame.deckPlate${side < 0 ? "L" : "R"}`,
        label: side < 0 ? "Left deck shoulder & spool shroud" : "Right deck shoulder & ribbon selector",
        fn: "Stepped enamel shoulder hood with glossy cylindrical ribbon spool cup and front brow controls",
        system: "frame",
        stagger: 0.89,
        offset: { py: 3.2, px: side * 2.5 },
        cutawayFade: true,
      },
      (group) => {
        const deckX = side * 13.2;
        group.position.set(deckX, 0, 0);

        const basinX = side * (10.2 - 13.2);
        const basinZ = 1.35;

        // 1. Stepped enamel deck cowl with flat top shoulder (y = 11.25) and vertical front brow wall (z = 5.25)
        const cowlMesh = new THREE.Mesh(createContouredDeckCowlGeometry(12.0), mats.enamelPanel);
        cowlMesh.castShadow = true;
        cowlMesh.receiveShadow = true;
        group.add(cowlMesh);

        // Top deck plate cover with circular spool well cutout
        const coverMesh = new THREE.Mesh(createDeckPlateCoverGeometry(basinX, 12.0, 7.5), mats.enamelPanel);
        coverMesh.position.set(0, 11.26, -3.25);
        coverMesh.castShadow = true;
        coverMesh.receiveShadow = true;
        group.add(coverMesh);

        // 2. Glossy black cylindrical ribbon spool cup / shroud rising above the flat top deck
        // (Exact match to 67ozsgeb.jpg, fljn27vb.jpg, ipvusne0.jpg, tfw3z7o6.jpg)
        const lidGeo = createSpoolCoverLidGeometry(side);
        const lidMesh = new THREE.Mesh(lidGeo, mats.enamelPanel);
        lidMesh.position.set(basinX, 11.25, basinZ);
        lidMesh.castShadow = true;
        lidMesh.receiveShadow = true;
        group.add(lidMesh);

        // 3. Front vertical brow wall controls (Exact match to 67ozsgeb.jpg, fljn27vb.jpg, tfw3z7o6.jpg):
        if (side > 0) {
          // Right brow wall: arched selector slot + small chrome toggle lever + 2 flanking screws
          const slotArc = new THREE.Mesh(
            new THREE.RingGeometry(0.95, 1.22, 20, 1, Math.PI * 0.18, Math.PI * 0.64),
            mats.steelDark,
          );
          slotArc.position.set(-1.8, 8.35, 5.28);
          group.add(slotArc);

          // Small vertical chrome selector lever with round tip knob
          const leverArm = boxMesh(0.16, 1.35, 0.18, mats.nickel);
          leverArm.position.set(-1.8, 9.25, 5.38);
          group.add(leverArm);

          const leverTip = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), mats.nickel);
          leverTip.position.set(-1.8, 9.95, 5.44);
          group.add(leverTip);

          // Two small machine screws flanking the arched slot
          for (const sx of [-3.25, -0.35]) {
            const browScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 14), mats.nickel);
            browScrew.rotation.x = Math.PI / 2;
            browScrew.position.set(sx, 8.85, 5.30);
            group.add(browScrew);
          }

          // Subtle gold Rossi Scrivano emblem on the right brow wall
          const emblemGeo = new THREE.PlaneGeometry(2.45, 2.45);
          const emblemMat = new THREE.MeshBasicMaterial({
            map: getRossiScrivanoMedallionTexture(),
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
          });
          const emblem = new THREE.Mesh(emblemGeo, emblemMat);
          emblem.position.set(2.45, 9.15, 5.29);
          group.add(emblem);
        } else {
          // Left brow wall: small knurled chrome plunger knob + machine screw above the left margin release key
          const plungerStem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.48, 12), mats.nickel);
          plungerStem.rotation.x = Math.PI / 2;
          plungerStem.position.set(-3.2, 8.95, 5.42);
          group.add(plungerStem);

          const plungerKnob = new THREE.Mesh(createKnurledNutGeometry(0.32, 0.24), mats.nickel);
          plungerKnob.rotation.x = Math.PI / 2;
          plungerKnob.position.set(-3.2, 8.95, 5.54);
          group.add(plungerKnob);

          const leftScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 14), mats.nickel);
          leftScrew.rotation.x = Math.PI / 2;
          leftScrew.position.set(-2.35, 9.55, 5.30);
          group.add(leftScrew);
        }

        return null;
      },
    );
  }

  addPart(
    root,
    {
      id: "frame.basketCowl",
      label: "Basket cradle cowl",
      fn: "Sculpted U-shaped enamel recess wall framing the typebar basket and stepped keyboard brow",
      system: "frame",
      stagger: 0.895,
      offset: { py: -2.0, pz: 1.5 },
      cutawayFade: true,
    },
    (group) => {
      // Sculpted U-shaped basket recess wall & stepped lower keyboard ledge (ohf3lpe6.jpg & tfw3z7o6.jpg)
      const cowlGeo = createUnderBasketCowlGeometry(14.4, 0.22);
      const cowlMesh = new THREE.Mesh(cowlGeo, mats.enamelPanel);
      cowlMesh.castShadow = true;
      cowlMesh.receiveShadow = true;
      group.add(cowlMesh);

      return null;
    },
  );

  addPart(
    root,
    {
      id: "frame.rearDeck",
      label: "Rear deck",
      fn: "Cover over the escapement bay",
      system: "frame",
      stagger: 0.9,
      offset: { py: 3, pz: -2.5 },
      cutawayFade: true,
    },
    (group) => {
      group.position.set(0, 11.75, -5.4);
      const rear = roundedBoxMesh(26.4, 0.45, 2.5, 0.25, 0.08, mats.enamelPanel);
      rear.castShadow = true;
      group.add(rear);
      return null;
    },
  );

  for (const side of [-1, 1]) {
    addPart(
      basketGroup,
      {
        id: `shift.rod${side < 0 ? "L" : "R"}`,
        label: side < 0 ? "Left shift rod" : "Right shift rod",
        fn: "Shift linkage: raises the basket for capitals",
        system: "shift",
        stagger: 0.6,
        offset: { px: side * 2, py: -1.6 },
        upstream: [`lever.Shift${side < 0 ? "Left" : "Right"}`],
        downstream: ["basket.segment"],
      },
      (group) => {
        group.position.set(side * 11.8, 7.6, 2.2);
        const rod = rodBetween(new THREE.Vector3(0, -2.4, 2.4), new THREE.Vector3(0, 2, -0.2), 0.1, mats.steelDark);
        group.add(rod);
        return null;
      },
    );
  }

  /* ------------------------------ Hardware ------------------------------ */

  /** Lathed pan-head machine screw geometry with flange washer and planar UVs. */
  function buildScrewGeometry(): THREE.BufferGeometry {
    const points: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.16),
      new THREE.Vector2(0.22, 0.14),
      new THREE.Vector2(0.36, 0.11),
      new THREE.Vector2(0.44, 0.06),
      new THREE.Vector2(0.46, 0.0),
      new THREE.Vector2(0.52, -0.01),
      new THREE.Vector2(0.54, -0.07),
      new THREE.Vector2(0.24, -0.08),
      new THREE.Vector2(0.22, -0.42),
      new THREE.Vector2(0.0, -0.45),
    ];
    const geo = new THREE.LatheGeometry(points, 24);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y >= -0.04) {
        uv.setXY(i, 0.5 + x / 1.1, 0.5 + z / 1.1);
      }
    }
    uv.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  const screwData: Array<{ p: THREE.Vector3; n: THREE.Vector3; rotZ: number }> = [];

  // 4 Rear panel corner fasteners (matching Image 8)
  for (const sx of [-18.2, 18.2]) {
    for (const sy of [3.7, 10.4]) {
      screwData.push({
        p: new THREE.Vector3(sx, sy, -7.42),
        n: new THREE.Vector3(0, 0, -1),
        rotZ: (sx + sy) % Math.PI,
      });
    }
  }

  addPart(
    root,
    {
      id: "hardware.screws",
      label: "Assembly screws",
      fn: "Machine screws — exit along their own axes",
      system: "hardware",
      stagger: 0.92,
      offset: {},
    },
    (group) => {
      const screwGeometry = buildScrewGeometry();
      const instanced = new THREE.InstancedMesh(screwGeometry, mats.screw ?? mats.nickel, screwData.length);
      const matrix = new THREE.Matrix4();
      const quaternion = new THREE.Quaternion();
      const upAxis = new THREE.Vector3(0, 1, 0);
      const rollQuat = new THREE.Quaternion();

      screwData.forEach((screw, index) => {
        quaternion.setFromUnitVectors(upAxis, screw.n);
        rollQuat.setFromAxisAngle(screw.n, screw.rotZ);
        quaternion.premultiply(rollQuat);
        matrix.compose(screw.p, quaternion, new THREE.Vector3(1, 1, 1));
        instanced.setMatrixAt(index, matrix);
      });
      instanced.instanceMatrix.needsUpdate = true;
      group.add(instanced);
      group.userData.screwData = screwData;
      group.userData.instanced = instanced;
      return null;
    },
  );

  addPart(
    root,
    {
      id: "carriage.spring",
      label: "Mainspring drum",
      fn: "Spring motor pulling the carriage leftward",
      system: "carriage",
      stagger: 0.83,
      offset: { py: -2, pz: 2 },
      upstream: [],
      downstream: ["carriage.body"],
    },
    (group) => {
      group.position.set(10.5, 10.6, -3.2);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 1.2, 20), mats.steelDark);
      group.add(drum);
      const strap = boxMesh(0.5, 0.08, 8, mats.brass);
      strap.position.set(-1.2, 0.8, 2.5);
      group.add(strap);
      return null;
    },
  );

  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = object.castShadow || false;
      object.receiveShadow = true;
    }
  });

  return { root, parts, byId, refs };
}
