import * as THREE from "three";

export interface RearMarginRulerMaterials {
  steel: THREE.Material;
  steelDark: THREE.Material;
  nickel: THREE.Material;
}

export interface RearMarginRulerOptions {
  /** Total span of the ruler bar in cm (default 23.6 matching carriage rails). */
  width?: number;
  /** Bar height in cm (default 1.15). */
  height?: number;
  /** Bar thickness in cm (default 0.22). */
  thickness?: number;
  /** Number of bottom rack notches/teeth (default 80 for 80-column scale). */
  teethCount?: number;
  /** Optional canvas texture for the `80 60 50 40 30 20 10 0` graduated scale. */
  scaleTexture?: THREE.Texture;
}

/**
 * Builds the modular 1930s-style rear margin stop ruler bar matching the
 * reference photos:
 * - Graduated `80 60 50 40 30 20 10 0` stamped steel face plate
 * - Physical notched bottom rack teeth along the full span
 * - Rounded end caps with domed rivets on both ends
 * - Lower horizontal cylindrical guide rod spanning between the end caps
 */
export function buildRearMarginRuler(
  mats: RearMarginRulerMaterials,
  opts: RearMarginRulerOptions = {},
): THREE.Group {
  const width = opts.width ?? 23.6;
  const height = opts.height ?? 1.15;
  const thickness = opts.thickness ?? 0.22;
  const teethCount = opts.teethCount ?? 80;

  const group = new THREE.Group();
  group.name = "carriage.marginRuler";
  group.userData.partId = "carriage.marginRuler";

  // 1. Main upper ruler bar spine
  const spineHeight = height * 0.78;
  const spineGeo = new THREE.BoxGeometry(width, spineHeight, thickness);
  const spine = new THREE.Mesh(spineGeo, mats.steel);
  spine.position.set(0, height * 0.11, 0);
  spine.castShadow = true;
  spine.receiveShadow = true;
  group.add(spine);

  // 2. Graduated scale face (rear-facing, -Z)
  if (opts.scaleTexture) {
    const faceGeo = new THREE.PlaneGeometry(width - 0.6, spineHeight * 0.92);
    const faceMat = new THREE.MeshStandardMaterial({
      map: opts.scaleTexture,
      roughness: 0.42,
      metalness: 0.35,
    });
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.set(0, height * 0.11, -(thickness / 2 + 0.008));
    face.rotation.y = Math.PI;
    group.add(face);
  }

  // 3. Physical bottom rack teeth (instanced for minimal draw calls)
  const toothHeight = height * 0.24;
  const toothPitch = (width - 1.2) / teethCount;
  const toothWidth = toothPitch * 0.56;
  const toothGeo = new THREE.BoxGeometry(toothWidth, toothHeight, thickness * 0.92);
  const teethMesh = new THREE.InstancedMesh(toothGeo, mats.steelDark, teethCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < teethCount; i++) {
    const x = -((width - 1.2) / 2) + (i + 0.5) * toothPitch;
    dummy.position.set(x, -(height * 0.38), 0);
    dummy.updateMatrix();
    teethMesh.setMatrixAt(i, dummy.matrix);
  }
  teethMesh.instanceMatrix.needsUpdate = true;
  teethMesh.castShadow = true;
  teethMesh.receiveShadow = true;
  group.add(teethMesh);

  // 4. Rounded riveted end caps
  const capRadius = height * 0.5;
  const capGeo = new THREE.CylinderGeometry(capRadius, capRadius, thickness * 1.15, 20);
  capGeo.rotateX(Math.PI / 2);

  const rivetGeo = new THREE.SphereGeometry(0.14, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);

  for (const side of [-1, 1] as const) {
    const capX = side * (width / 2);
    const cap = new THREE.Mesh(capGeo, mats.steel);
    cap.position.set(capX, 0, 0);
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);

    // Domed rear-facing nickel rivet
    const rivet = new THREE.Mesh(rivetGeo, mats.nickel);
    rivet.position.set(capX, 0, -(thickness * 0.58));
    rivet.rotation.x = -Math.PI / 2;
    group.add(rivet);
  }

  // 5. Lower horizontal cylindrical guide rod below the rack teeth
  const rodRadius = 0.085;
  const rodGeo = new THREE.CylinderGeometry(rodRadius, rodRadius, width + 0.2, 16);
  rodGeo.rotateZ(Math.PI / 2);
  const rod = new THREE.Mesh(rodGeo, mats.nickel);
  rod.position.set(0, -(height * 0.58), -0.02);
  rod.castShadow = true;
  group.add(rod);

  return group;
}
