import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { KEYS, KEY_BY_CODE, resolveChar, IME_TYPEBAR } from "./keyboardLayout";
import {
  getBasketSlot,
  BASKET_CONFIG,
  PRINT_POINT,
  samplePaperGuidePath,
  createUnderBasketCowlGeometry,
  type PaperPathParams,
} from "./buildMachine";

describe("Aurelia (Rossi Scrivano) Keyboard Layout & Legends", () => {
  it("contains all 43 Aurelia character keys and 5 special mechanical keys", () => {
    const charKeys = KEYS.filter((k) => k.kind === "char");
    const specialKeys = KEYS.filter((k) => k.kind !== "char");
    assert.equal(charKeys.length, 43);
    assert.equal(specialKeys.length, 5);
    assert.equal(IME_TYPEBAR, 43);
    assert.equal(BASKET_CONFIG.total, 44);
  });

  it("uses single uppercase legends for A-Z and authentic Standart Portable Typewriter fraction/symbol legends", () => {
    const keyQ = KEY_BY_CODE["KeyQ"];
    assert.ok(keyQ);
    assert.equal(keyQ.labelTop, "Q");
    assert.equal(keyQ.labelBottom, "");

    const keyMinus = KEY_BY_CODE["Minus"];
    assert.ok(keyMinus);
    assert.equal(keyMinus.labelTop, "*");
    assert.equal(keyMinus.labelBottom, "-");

    const keyEqual = KEY_BY_CODE["Equal"];
    assert.ok(keyEqual);
    assert.equal(keyEqual.labelTop, "¼");
    assert.equal(keyEqual.labelBottom, "½");

    const keySlash = KEY_BY_CODE["Slash"];
    assert.ok(keySlash);
    assert.equal(keySlash.labelTop, "¾");
    assert.equal(keySlash.labelBottom, "/");

    const keyShiftL = KEY_BY_CODE["ShiftLeft"];
    assert.ok(keyShiftL);
    assert.equal(keyShiftL.labelTop, "SHIFT");
    assert.equal(keyShiftL.labelBottom, "KEY");

    const keyShiftLock = KEY_BY_CODE["Tab"];
    assert.ok(keyShiftLock);
    assert.equal(keyShiftLock.labelTop, "SHIFT");
    assert.equal(keyShiftLock.labelBottom, "LOCK");

    const keyBackspace = KEY_BY_CODE["Backspace"];
    assert.ok(keyBackspace);
    assert.equal(keyBackspace.labelTop, "BACK");
    assert.equal(keyBackspace.labelBottom, "SPACE");
  });

  it("resolves lower and upper characters cleanly with shift and capsLock", () => {
    const keyA = KEY_BY_CODE["KeyA"];
    assert.equal(resolveChar(keyA, false, false), "a");
    assert.equal(resolveChar(keyA, true, false), "A");
    assert.equal(resolveChar(keyA, false, true), "A");
    assert.equal(resolveChar(KEY_BY_CODE["Space"], false, false), null);
  });
});

describe("Aurelia Basket Kinematics & Paper Path", () => {
  it("keeps all 44 typebar pivots and resting tips within basket cowl bounds and aims at PRINT_POINT", () => {
    for (let i = 0; i < BASKET_CONFIG.total; i++) {
      const slot = getBasketSlot(i);
      assert.ok(Math.abs(slot.position.x) < 7.2, `Slot ${i} pivot X out of bounds: ${slot.position.x}`);
      assert.ok(slot.position.y >= 6.5 && slot.position.y <= 11.5, `Slot ${i} pivot Y out of bounds: ${slot.position.y}`);

      const restTip = slot.position.clone().addScaledVector(slot.restDir, slot.barLength);
      assert.ok(Math.abs(restTip.x) < 7.5, `Slot ${i} rest tip X out of bounds: ${restTip.x}`);
      assert.ok(restTip.z < 5.8, `Slot ${i} rest tip Z out of bounds: ${restTip.z}`);

      const strikeVec = slot.position.clone().addScaledVector(slot.strikeDir, slot.barLength);
      const distToTarget = strikeVec.distanceTo(PRINT_POINT);
      assert.ok(distToTarget < 1e-6, `Slot ${i} strike tip misses target by ${distToTarget}`);
    }
  });

  it("keeps basket cradle cowl (createUnderBasketCowlGeometry) strictly below and outside the typebar fan without blocking typebars or link rods", () => {
    const geo = createUnderBasketCowlGeometry(14.4, 0.22);
    const pos = geo.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // Any vertex above the horizontal shelf (y > 6.9) must lie on the outer U-wall outside the typebar fan
      if (y > 6.9) {
        const rXZ = Math.hypot(x, z - 1.65);
        assert.ok(rXZ >= 3.2, `Basket cowl vertex ${i} intruded inside typebar fan: (${x}, ${y}, ${z})`);
      }
      if (Math.abs(x) < 4.5) {
        assert.ok(y <= 8.5, `Basket cowl vertex ${i} rose into central typebar fan: x=${x}, y=${y}`);
      }
    }
  });

  it("places the back of the paper OVER the paper table, rolls around the platen and paper bail, and is visible at line 0", () => {
    const tilt = Math.PI / 5.2;
    const params: PaperPathParams = {
      platenCenter: new THREE.Vector3(0, 14.6, -3.4),
      platenRadius: 1.9,
      feedAngle: tilt,
      trayLength: 10.0,
      uprightLength: 35.0,
    };
    const rWrap = params.platenRadius + 0.06;
    // Normal vector pointing OVER (in front of / above) the angled paper table
    const normY = Math.sin(tilt);
    const normZ = Math.cos(tilt);
    // Paper table front surface sits at normal coordinate -(rWrap + 0.06) relative to platenCenter
    const tableFrontNormalCoord = -(rWrap + 0.06);

    // 1. Back of the paper (s <= trayLength) must sit strictly OVER the paper table (normalCoord > tableFrontNormalCoord)
    // and rise upward along the paper table
    for (const s of [-10, -5, 0, 5, 10]) {
      const [y, z] = samplePaperGuidePath(s, params);
      const normalCoord =
        (y - params.platenCenter.y) * normY + (z - params.platenCenter.z) * normZ;
      assert.ok(
        normalCoord > tableFrontNormalCoord + 0.04,
        `Back of paper at s=${s} was under/behind the paper table: normalCoord=${normalCoord} <= ${tableFrontNormalCoord}`,
      );
    }
    const [yBackFar] = samplePaperGuidePath(-10, params);
    const [yBackEntry] = samplePaperGuidePath(10, params);
    assert.ok(yBackFar > yBackEntry + 4.0, "Back of paper must extend upward over the paper table");

    // 2. Print point station sPrint must sit on the front horizon of the platen (y = 14.6, z = -1.44)
    const sPrint = params.trayLength + (Math.PI - tilt) * rWrap;
    const [yPrint, zPrint] = samplePaperGuidePath(sPrint, params);
    assert.ok(Math.abs(yPrint - params.platenCenter.y) < 1e-4, `Print point Y mismatch: ${yPrint}`);
    assert.ok(Math.abs(zPrint - (params.platenCenter.z + rWrap)) < 1e-4, `Print point Z mismatch: ${zPrint}`);

    // 3. Above sPrint, the paper must roll around the upper-front curvature of the platen under the paper bail rollers
    const sUnderBail = sPrint + 0.72 * rWrap;
    const [yBail, zBail] = samplePaperGuidePath(sUnderBail, params);
    const distFromPlatenCenter = Math.hypot(yBail - params.platenCenter.y, zBail - params.platenCenter.z);
    assert.ok(
      Math.abs(distFromPlatenCenter - rWrap) < 1e-4,
      `Paper must hug the platen cylinder under the paper bail: r=${distFromPlatenCenter}`,
    );
    assert.ok(yBail > params.platenCenter.y + 1.2 && zBail < zPrint - 0.4, "Paper must curve back around the upper platen");

    // 4. At line 0 (sTop = sPrint + ~2.64), the top of the sheet is already above the platen and paper bail rollers
    const [yTopLine0, zTopLine0] = samplePaperGuidePath(sPrint + 2.64, params);
    assert.ok(yTopLine0 > yBail + 0.6, `Paper top at line 0 must emerge above paper bail: y=${yTopLine0}`);
    assert.ok(zTopLine0 < zBail, `Paper top at line 0 must angle back parallel to paper table: z=${zTopLine0}`);

    // 5. Back edge of the paper on the paper table (sBottom = sTop - 29.7) must visibly slide down on every line from Line 0
    const sBottomLine0 = sPrint + 2.64 - 29.7;
    const sBottomLine1 = sBottomLine0 + 0.575;
    const sBottomLine10 = sBottomLine0 + 10 * 0.575;
    const [yBack0, zBack0] = samplePaperGuidePath(sBottomLine0, params);
    const [yBack1, zBack1] = samplePaperGuidePath(sBottomLine1, params);
    const [yBack10, zBack10] = samplePaperGuidePath(sBottomLine10, params);
    const slideStep1 = Math.hypot(yBack0 - yBack1, zBack0 - zBack1);
    const slideStep10 = Math.hypot(yBack0 - yBack10, zBack0 - zBack10);
    assert.ok(slideStep1 > 0.25, `Back of paper must visibly slide down on Line 0 -> 1: ${slideStep1}`);
    assert.ok(slideStep10 > 2.4, `Back of paper must slide down significantly over 10 lines: ${slideStep10}`);
    assert.ok(yBack1 < yBack0 && yBack10 < yBack1, "Back edge Y must decrease as paper slides down the paper table");
  });
});

import {
  PAPER_LAYOUT_PRESETS,
  PAPER_LENGTH_PRESETS,
  PAPER_TEXTURE_PRESETS,
  PAPER_WIDTH_PRESETS,
} from "./constants";
import { Manuscript } from "../document/Manuscript";
import { useStore } from "../app/store";

describe("Paper Widths, Lengths, Layouts, Textures & Default Camera Mode", () => {
  it("defaults cameraMode to 'paper' and initializes paper width, length, layout, and texture presets", () => {
    const state = useStore.getState();
    assert.equal(state.cameraMode, "paper");
    assert.equal(state.paperWidth, "standard");
    assert.equal(state.paperLength, "standard");
    assert.equal(state.paperLayout, "blank");
    assert.equal(state.paperTexture, "vintage");

    assert.equal(Object.keys(PAPER_WIDTH_PRESETS).length, 3);
    assert.equal(Object.keys(PAPER_LENGTH_PRESETS).length, 4);
    assert.equal(Object.keys(PAPER_LAYOUT_PRESETS).length, 5);
    assert.equal(Object.keys(PAPER_TEXTURE_PRESETS).length, 6);
  });

  it("scales Manuscript rightMargin and maxLines across paper widths and lengths", () => {
    const doc = new Manuscript();
    const stdCols = doc.rightMargin;
    const stdLines = doc.maxLines;

    doc.setPaperDimensions("narrow", "short");
    const narrowCols = doc.rightMargin;
    const shortLines = doc.maxLines;
    assert.ok(narrowCols < stdCols, `Narrow paper (${narrowCols}) should have fewer cols than standard (${stdCols})`);
    assert.ok(shortLines < stdLines, `Short paper (${shortLines}) should have fewer lines than standard (${stdLines})`);

    doc.setPaperDimensions("wide", "manuscript");
    const wideCols = doc.rightMargin;
    const galleyLines = doc.maxLines;
    assert.ok(wideCols > stdCols, `Wide paper (${wideCols}) should have more cols than standard (${stdCols})`);
    assert.ok(galleyLines > stdLines, `Galley paper (${galleyLines}) should have more lines than standard (${stdLines})`);
  });
});

