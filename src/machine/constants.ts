/** Manuscript document rules. */
export const COLS = 72; // monospaced cells per line
export const LINES = 44; // lines per page
export const LEFT_COL = 0; // initial / home column
export const RIGHT_MARGIN = 72; // right margin column
export const BELL_COL = 66; // margin bell rings here (6 before margin)

/** Mechanical animation timing (ms). */
export const IMPACT_MS = 70; // visible & snappy type slug impact after keystroke
export const TYPEBAR_CYCLE_MS = 150; // full typebar rise + return
export const CARRIAGE_RETURN_MS = 620; // complete carriage return
export const CLASH_WINDOW_MS = 25; // typebar collision window
export const CLASH_DELAY_MS = 40; // stagger applied after a clash
export const LINKAGE_MS = 15; // link-rod pull event
export const ESCAPEMENT_MS = 75; // escapement release event
export const CARRIAGE_STEP_MS = 75; // one-cell carriage movement

/** Ribbon feed. */
export const RIBBON_STEP = 0.011; // ribbon advance per character (rad)
export const SPOOL_RATIO = 0.05 / 0.011; // spool angle per ribbon angle

/** Exploded view threshold above which typing is disabled. */
export const EXPLODE_LOCK = 0.08;

/** Typography. */
export const FONT_FAMILY = "Courier Prime";
export const FONT_FALLBACKS = ["Courier New", "Liberation Mono", "monospace"];

/** Paper CanvasTexture geometry (300 DPI A4 base: 2480 x 3508). */
export const PAPER = {
  W: 2480,
  H: 3508,
  MARGIN_X: 240,
  MARGIN_TOP: 260,
  FONT_PX: 50,
  get TEXT_W() {
    return this.W - this.MARGIN_X * 2;
  },
  get TEXT_H() {
    return this.H - this.MARGIN_TOP * 2;
  },
  get CELL_W() {
    return this.TEXT_W / COLS;
  },
  get LINE_H() {
    return this.TEXT_H / LINES;
  },
} as const;

export type PaperWidthId = "narrow" | "standard" | "wide";
export type PaperLengthId = "short" | "standard" | "legal" | "manuscript";
export type PaperLayoutId = "blank" | "ruled" | "legal" | "grid" | "manuscript";
export type PaperTextureId = "vintage" | "cotton" | "aged" | "ledger" | "pink" | "blueprint";

export interface PaperWidthPreset {
  id: PaperWidthId;
  label: string;
  shortLabel: string;
  widthCm: number;
  widthScale: number;
  desc: string;
}

export interface PaperLengthPreset {
  id: PaperLengthId;
  label: string;
  shortLabel: string;
  lengthCm: number;
  lengthScale: number;
  tableRunCm: number;
  desc: string;
}

export interface PaperLayoutPreset {
  id: PaperLayoutId;
  label: string;
  shortLabel: string;
  desc: string;
}

export interface PaperTexturePreset {
  id: PaperTextureId;
  label: string;
  shortLabel: string;
  stops: [string, string, string, string];
  fiberColor: string;
  vignetteColor: string;
  ruleColor: string;
  marginColor: string;
  swatchHex: string;
  desc: string;
  // PBR physical surface properties
  roughness: number;
  bumpScale: number;
  sheen: number;
  sheenColor: string;
  sheenRoughness: number;
  paperThickness: "light" | "medium" | "heavy";
  // Acoustic weight profile
  impactFreqScale: number;
  impactGainScale: number;
  keyDownFreqScale: number;
  paperNoiseFreq: number;
  paperNoiseGain: number;
}

export const PAPER_WIDTH_PRESETS: Record<PaperWidthId, PaperWidthPreset> = {
  narrow: {
    id: "narrow",
    label: "Narrow Monarch (16.5 cm)",
    shortLabel: "Narrow",
    widthCm: 16.5,
    widthScale: 16.5 / 21.0,
    desc: "Compact correspondence & memo width (56 cols)",
  },
  standard: {
    id: "standard",
    label: "Standard A4 / Letter (21.0 cm)",
    shortLabel: "Standard",
    widthCm: 21.0,
    widthScale: 1.0,
    desc: "Classic international manuscript sheet width (72 cols)",
  },
  wide: {
    id: "wide",
    label: "Wide Folio / Ledger (23.8 cm)",
    shortLabel: "Wide",
    widthCm: 23.8,
    widthScale: 23.8 / 21.0,
    desc: "Full platen-span wide carriage folio sheet (82 cols)",
  },
};

export const PAPER_LENGTH_PRESETS: Record<PaperLengthId, PaperLengthPreset> = {
  short: {
    id: "short",
    label: "Short Memo / Half-Sheet (19.5 cm)",
    shortLabel: "Short",
    lengthCm: 19.5,
    lengthScale: 19.5 / 29.7,
    tableRunCm: 4.5,
    desc: "Compact index & telegram half-sheet (~28 lines)",
  },
  standard: {
    id: "standard",
    label: "Standard A4 Sheet (29.7 cm)",
    shortLabel: "Standard",
    lengthCm: 29.7,
    lengthScale: 1.0,
    tableRunCm: 6.8,
    desc: "Standard 29.7 cm correspondence length (44 lines)",
  },
  legal: {
    id: "legal",
    label: "Legal / Foolscap (35.6 cm)",
    shortLabel: "Legal",
    lengthCm: 35.6,
    lengthScale: 35.6 / 29.7,
    tableRunCm: 8.1,
    desc: "Tall 14-inch legal brief & contract length (52 lines)",
  },
  manuscript: {
    id: "manuscript",
    label: "Extended Galley (42.0 cm)",
    shortLabel: "Galley",
    lengthCm: 42.0,
    lengthScale: 42.0 / 29.7,
    tableRunCm: 9.2,
    desc: "Extra-long press galley proof sheet (62 lines)",
  },
};

export const PAPER_LAYOUT_PRESETS: Record<PaperLayoutId, PaperLayoutPreset> = {
  blank: {
    id: "blank",
    label: "Blank Sheet",
    shortLabel: "Blank",
    desc: "Clean unruled typewriter stock",
  },
  ruled: {
    id: "ruled",
    label: "Ruled Lines",
    shortLabel: "Ruled",
    desc: "Horizontal writing rules calibrated to line pitch",
  },
  legal: {
    id: "legal",
    label: "Legal Pad Margin",
    shortLabel: "Legal",
    desc: "Horizontal rules with double vertical crimson margin lines",
  },
  grid: {
    id: "grid",
    label: "Engineering Grid",
    shortLabel: "Grid",
    desc: "Precision orthogonal draft grid with major & minor subdivisions",
  },
  manuscript: {
    id: "manuscript",
    label: "Editorial Frame",
    shortLabel: "Frame",
    desc: "Bordered manuscript frame with numbered line gutter",
  },
};

export const PAPER_TEXTURE_PRESETS: Record<PaperTextureId, PaperTexturePreset> = {
  vintage: {
    id: "vintage",
    label: "Warm Vintage Cream",
    shortLabel: "Vintage",
    stops: ["#f8f3e6", "#f4ece0", "#f2e8d8", "#eee2ce"],
    fiberColor: "rgba(105, 88, 65, 0.05)",
    vignetteColor: "70, 55, 38",
    ruleColor: "rgba(95, 118, 145, 0.24)",
    marginColor: "rgba(175, 62, 62, 0.36)",
    swatchHex: "#f3ead8",
    desc: "1930s warm ivory rag paper with organic fibers",
    roughness: 0.88,
    bumpScale: 0.018,
    sheen: 0.24,
    sheenColor: "#fff6e5",
    sheenRoughness: 0.78,
    paperThickness: "medium",
    impactFreqScale: 1.0,
    impactGainScale: 1.0,
    keyDownFreqScale: 1.0,
    paperNoiseFreq: 2400,
    paperNoiseGain: 1.0,
  },
  cotton: {
    id: "cotton",
    label: "Archival Cotton White",
    shortLabel: "Cotton",
    stops: ["#fdfdfb", "#faf9f5", "#f6f5f0", "#f0eee8"],
    fiberColor: "rgba(90, 95, 105, 0.032)",
    vignetteColor: "60, 60, 65",
    ruleColor: "rgba(80, 130, 185, 0.24)",
    marginColor: "rgba(195, 65, 65, 0.34)",
    swatchHex: "#faf9f5",
    desc: "Crisp bright 100% cotton bond correspondence stock",
    roughness: 0.82,
    bumpScale: 0.024,
    sheen: 0.42,
    sheenColor: "#ffffff",
    sheenRoughness: 0.62,
    paperThickness: "medium",
    impactFreqScale: 1.12,
    impactGainScale: 1.06,
    keyDownFreqScale: 1.05,
    paperNoiseFreq: 2900,
    paperNoiseGain: 1.12,
  },
  aged: {
    id: "aged",
    label: "Antique Parchment",
    shortLabel: "Aged",
    stops: ["#ead8b8", "#e2cca6", "#d9be93", "#cfb080"],
    fiberColor: "rgba(88, 62, 32, 0.085)",
    vignetteColor: "65, 42, 18",
    ruleColor: "rgba(102, 76, 46, 0.28)",
    marginColor: "rgba(148, 48, 38, 0.40)",
    swatchHex: "#dfc8a2",
    desc: "Weathered amber manila parchment with heavy grain",
    roughness: 0.96,
    bumpScale: 0.042,
    sheen: 0.14,
    sheenColor: "#e8cfa0",
    sheenRoughness: 0.92,
    paperThickness: "heavy",
    impactFreqScale: 0.82,
    impactGainScale: 0.92,
    keyDownFreqScale: 0.9,
    paperNoiseFreq: 1850,
    paperNoiseGain: 1.24,
  },
  ledger: {
    id: "ledger",
    label: "Eye-Ease Ledger Green",
    shortLabel: "Ledger",
    stops: ["#e9f2e6", "#e1ecdd", "#d9e6d4", "#cfe0ca"],
    fiberColor: "rgba(52, 85, 60, 0.045)",
    vignetteColor: "38, 65, 45",
    ruleColor: "rgba(58, 115, 78, 0.26)",
    marginColor: "rgba(170, 58, 58, 0.36)",
    swatchHex: "#dfeadb",
    desc: "Classic accounting & tabular green-tint ledger stock",
    roughness: 0.74,
    bumpScale: 0.012,
    sheen: 0.28,
    sheenColor: "#e8f5e5",
    sheenRoughness: 0.56,
    paperThickness: "heavy",
    impactFreqScale: 0.91,
    impactGainScale: 1.08,
    keyDownFreqScale: 0.96,
    paperNoiseFreq: 2150,
    paperNoiseGain: 0.95,
  },
  pink: {
    id: "pink",
    label: "Carbon Copy Rose",
    shortLabel: "Rose",
    stops: ["#f7e8e6", "#f2dfdc", "#ecd5d2", "#e4c9c5"],
    fiberColor: "rgba(115, 65, 65, 0.048)",
    vignetteColor: "78, 42, 42",
    ruleColor: "rgba(140, 82, 92, 0.24)",
    marginColor: "rgba(175, 48, 62, 0.38)",
    swatchHex: "#f0dcda",
    desc: "Vintage manifold rose duplicate & telegram stock",
    roughness: 0.78,
    bumpScale: 0.008,
    sheen: 0.32,
    sheenColor: "#ffecea",
    sheenRoughness: 0.68,
    paperThickness: "light",
    impactFreqScale: 1.24,
    impactGainScale: 0.94,
    keyDownFreqScale: 1.12,
    paperNoiseFreq: 3450,
    paperNoiseGain: 0.88,
  },
  blueprint: {
    id: "blueprint",
    label: "Technical Mist Blue",
    shortLabel: "Mist Blue",
    stops: ["#e4edf5", "#dce7f1", "#d3e0ec", "#c8d7e6"],
    fiberColor: "rgba(45, 72, 105, 0.048)",
    vignetteColor: "32, 52, 78",
    ruleColor: "rgba(48, 98, 155, 0.28)",
    marginColor: "rgba(175, 58, 68, 0.36)",
    swatchHex: "#dae5f0",
    desc: "Cool architectural & airmail blue-tint bond stock",
    roughness: 0.68,
    bumpScale: 0.011,
    sheen: 0.38,
    sheenColor: "#e6f2ff",
    sheenRoughness: 0.52,
    paperThickness: "light",
    impactFreqScale: 1.18,
    impactGainScale: 1.02,
    keyDownFreqScale: 1.08,
    paperNoiseFreq: 3150,
    paperNoiseGain: 0.98,
  },
};

/** Local storage key for the on-device draft. */
export const DRAFT_KEY = "impact-no-01-draft";

/** Deterministic hash for glyph variation (FNV-1a + murmur finalizer). */
export function hashSeed(...values: number[]): number {
  let h = 2166136261;
  for (const v of values) {
    h ^= v >>> 0 & 65535;
    h = Math.imul(h, 16777619);
    h ^= (v >>> 16) & 65535;
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 1540483477);
  h ^= h >>> 15;
  return h >>> 0;
}

/** Small deterministic PRNG (mulberry-ish) from a 32-bit seed. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 1831565813) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Per-glyph deterministic variation. */
export function glyphVariation(
  page: number,
  line: number,
  col: number,
  char: string,
  strike: number,
): { inkOpacity: number; xJitter: number; yJitter: number; variant: number } {
  const rand = seededRandom(hashSeed(page, line, col, char.charCodeAt(0), strike));
  return {
    inkOpacity: 0.88 + rand() * 0.12,
    xJitter: (rand() - 0.5) * 0.8,
    yJitter: (rand() - 0.5) * 0.8,
    variant: Math.floor(rand() * 6),
  };
}
