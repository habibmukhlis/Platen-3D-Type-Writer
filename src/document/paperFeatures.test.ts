import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PAPER_TEXTURE_PRESETS,
  type PaperTextureId,
} from "../machine/constants";
import {
  DEFAULT_PREFERENCES,
  hexToRgb,
  parsePreferences,
  resolvePaperGeometryMm,
  sanitizePaperSettings,
} from "./paperPreferences";
import { Manuscript } from "./Manuscript";
import { buildHtml } from "../export/buildHtml";
import { buildPdf } from "../export/buildPdf";

describe("Paper PBR & acoustic stock profiles", () => {
  const ids = Object.keys(PAPER_TEXTURE_PRESETS) as PaperTextureId[];

  it("defines distinct roughness/bump/sheen and acoustic frequencies across all 6 stocks", () => {
    assert.equal(ids.length, 6);
    const roughnessSet = new Set(ids.map((id) => PAPER_TEXTURE_PRESETS[id].roughness));
    const bumpSet = new Set(ids.map((id) => PAPER_TEXTURE_PRESETS[id].bumpScale));
    const freqSet = new Set(ids.map((id) => PAPER_TEXTURE_PRESETS[id].paperNoiseFreq));

    assert.equal(roughnessSet.size, 6, "each stock should have unique roughness");
    assert.equal(bumpSet.size, 6, "each stock should have unique bumpScale");
    assert.equal(freqSet.size, 6, "each stock should have unique paperNoiseFreq");
    assert.ok(
      PAPER_TEXTURE_PRESETS.aged.impactFreqScale < PAPER_TEXTURE_PRESETS.pink.impactFreqScale,
      "heavy aged parchment should sound deeper than light rose copy paper",
    );
  });
});

describe("Preferences & paper settings persistence helpers", () => {
  it("parses valid preferences and preserves theme/zen/paper settings", () => {
    const raw = JSON.stringify({
      paperWidth: "wide",
      paperLength: "legal",
      paperLayout: "legal",
      paperTexture: "aged",
      machineTheme: "olive",
      zenEnabled: false,
    });
    const parsed = parsePreferences(raw);
    assert.equal(parsed.paperWidth, "wide");
    assert.equal(parsed.paperLength, "legal");
    assert.equal(parsed.paperLayout, "legal");
    assert.equal(parsed.paperTexture, "aged");
    assert.equal(parsed.machineTheme, "olive");
    assert.equal(parsed.zenEnabled, false);
  });

  it("falls back safely on invalid JSON or unknown preset values", () => {
    assert.deepEqual(parsePreferences("{bad json"), DEFAULT_PREFERENCES);
    const sanitized = sanitizePaperSettings({
      width: "huge" as never,
      length: "scroll" as never,
      layout: "ruled",
      texture: "blueprint",
      fontSize: 999,
      lineSpacing: 0.2,
    });
    assert.equal(sanitized.width, "standard");
    assert.equal(sanitized.length, "standard");
    assert.equal(sanitized.layout, "ruled");
    assert.equal(sanitized.texture, "blueprint");
    assert.equal(sanitized.fontSize, 80);
    assert.equal(sanitized.lineSpacing, 0.8);
  });

  it("computes custom physical export dimensions and margins", () => {
    const narrow = resolvePaperGeometryMm("narrow", "short");
    const wide = resolvePaperGeometryMm("wide", "legal");
    assert.equal(narrow.widthMm, 165);
    assert.equal(narrow.heightMm, 195);
    assert.equal(wide.widthMm, 238);
    assert.equal(wide.heightMm, 356);
    assert.ok(narrow.marginXMm < wide.marginXMm);
    assert.ok(wide.contentWidthMm > narrow.contentWidthMm);
    assert.deepEqual(hexToRgb("#e2cca6"), [226, 204, 166]);
    assert.deepEqual(hexToRgb("#fff"), [255, 255, 255]);
  });
});

describe("Paper-faithful HTML and PDF exports", () => {
  it("generates HTML matching stock gradient, layout class, and @page dimensions", async () => {
    const ms = new Manuscript();
    ms.setPaperDimensions("wide", "legal");
    ms.loadText("Sovereign draft line one.\nSecond line on parchment.", 0);

    const htmlRes = await buildHtml(ms, {
      title: "Parchment Brief",
      author: "Tester",
      paperWidth: "wide",
      paperLength: "legal",
      paperLayout: "legal",
      paperTexture: "aged",
      lineSpacing: 1.2,
    });

    assert.ok(htmlRes.html.includes("layout-legal"), "HTML should include layout-legal class");
    assert.ok(
      htmlRes.html.includes(PAPER_TEXTURE_PRESETS.aged.stops[0]),
      "HTML should embed aged parchment background color",
    );
    assert.ok(htmlRes.html.includes("size: 238mm 356mm;"), "HTML @page should match wide legal size");
    assert.ok(htmlRes.html.includes("23.8 × 35.6 cm"), "HTML header should display custom sheet size");
  });

  it("generates valid PDF bytes for custom wide legal aged paper", async () => {
    const ms = new Manuscript();
    ms.setPaperDimensions("wide", "legal");
    ms.loadText("Legal brief header.\nBody paragraph line.", 0);

    const pdfRes = await buildPdf(ms, {
      title: "Custom Legal PDF",
      author: "Tester",
      paperWidth: "wide",
      paperLength: "legal",
      paperLayout: "legal",
      paperTexture: "aged",
      lineSpacing: 1.1,
    });

    const header = new TextDecoder("ascii").decode(pdfRes.bytes.slice(0, 5));
    assert.equal(header, "%PDF-");
    assert.ok(pdfRes.size > 1500, "PDF should contain styled sheet backdrop and text");
  });
});
