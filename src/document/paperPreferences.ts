import {
  PAPER,
  PAPER_LAYOUT_PRESETS,
  PAPER_LENGTH_PRESETS,
  PAPER_TEXTURE_PRESETS,
  PAPER_WIDTH_PRESETS,
  type PaperLayoutId,
  type PaperLengthId,
  type PaperTextureId,
  type PaperWidthId,
} from "../machine/constants";
import type { MachineTheme } from "../scene/Materials";

export const PREFERENCES_STORAGE_KEY = "platen_preferences_v1";

const VALID_THEMES: ReadonlyArray<MachineTheme> = [
  "midnight",
  "olive",
  "burgundy",
  "turquoise",
  "silver",
];

export interface PaperSettings {
  width: PaperWidthId;
  length: PaperLengthId;
  layout: PaperLayoutId;
  texture: PaperTextureId;
  fontFamily?: string;
  fontSize?: number;
  letterSpacing?: number;
  lineSpacing?: number;
  feedMode?: "sheet" | "scroll";
}

export interface StoredPreferences {
  paperWidth: PaperWidthId;
  paperLength: PaperLengthId;
  paperLayout: PaperLayoutId;
  paperTexture: PaperTextureId;
  machineTheme: MachineTheme;
  zenEnabled: boolean;
}

export const DEFAULT_PREFERENCES: StoredPreferences = {
  paperWidth: "standard",
  paperLength: "standard",
  paperLayout: "blank",
  paperTexture: "vintage",
  machineTheme: "midnight",
  zenEnabled: true,
};

function isValidWidth(v: unknown): v is PaperWidthId {
  return typeof v === "string" && v in PAPER_WIDTH_PRESETS;
}

function isValidLength(v: unknown): v is PaperLengthId {
  return typeof v === "string" && v in PAPER_LENGTH_PRESETS;
}

function isValidLayout(v: unknown): v is PaperLayoutId {
  return typeof v === "string" && v in PAPER_LAYOUT_PRESETS;
}

function isValidTexture(v: unknown): v is PaperTextureId {
  return typeof v === "string" && v in PAPER_TEXTURE_PRESETS;
}

function isValidTheme(v: unknown): v is MachineTheme {
  return typeof v === "string" && VALID_THEMES.includes(v as MachineTheme);
}

/** Sanitize partial or untrusted paper settings into valid typed values. */
export function sanitizePaperSettings(input: Partial<PaperSettings> | null | undefined): PaperSettings {
  return {
    width: isValidWidth(input?.width) ? input.width : "standard",
    length: isValidLength(input?.length) ? input.length : "standard",
    layout: isValidLayout(input?.layout) ? input.layout : "blank",
    texture: isValidTexture(input?.texture) ? input.texture : "vintage",
    ...(typeof input?.fontFamily === "string" && input.fontFamily.trim()
      ? { fontFamily: input.fontFamily }
      : {}),
    ...(typeof input?.fontSize === "number" && Number.isFinite(input.fontSize)
      ? { fontSize: Math.max(32, Math.min(80, input.fontSize)) }
      : {}),
    ...(typeof input?.letterSpacing === "number" && Number.isFinite(input.letterSpacing)
      ? { letterSpacing: Math.max(0.7, Math.min(1.6, input.letterSpacing)) }
      : {}),
    ...(typeof input?.lineSpacing === "number" && Number.isFinite(input.lineSpacing)
      ? { lineSpacing: Math.max(0.8, Math.min(2.0, input.lineSpacing)) }
      : {}),
    ...(input?.feedMode === "sheet" || input?.feedMode === "scroll"
      ? { feedMode: input.feedMode }
      : {}),
  };
}

/** Parse JSON preferences safely (pure, usable in both browser and Node tests). */
export function parsePreferences(raw: string | null | undefined): StoredPreferences {
  if (!raw) return { ...DEFAULT_PREFERENCES };
  try {
    const parsed = JSON.parse(raw) as Partial<StoredPreferences>;
    return {
      paperWidth: isValidWidth(parsed.paperWidth) ? parsed.paperWidth : DEFAULT_PREFERENCES.paperWidth,
      paperLength: isValidLength(parsed.paperLength) ? parsed.paperLength : DEFAULT_PREFERENCES.paperLength,
      paperLayout: isValidLayout(parsed.paperLayout) ? parsed.paperLayout : DEFAULT_PREFERENCES.paperLayout,
      paperTexture: isValidTexture(parsed.paperTexture) ? parsed.paperTexture : DEFAULT_PREFERENCES.paperTexture,
      machineTheme: isValidTheme(parsed.machineTheme) ? parsed.machineTheme : DEFAULT_PREFERENCES.machineTheme,
      zenEnabled: typeof parsed.zenEnabled === "boolean" ? parsed.zenEnabled : DEFAULT_PREFERENCES.zenEnabled,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

/** Load persisted paper & theme preferences from localStorage. */
export function loadPreferences(): StoredPreferences {
  try {
    if (typeof localStorage === "undefined") return { ...DEFAULT_PREFERENCES };
    return parsePreferences(localStorage.getItem(PREFERENCES_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

/** Save paper & theme preferences to localStorage. */
export function savePreferences(prefs: StoredPreferences): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}

/** Compute physical export sheet dimensions and calibrated margins in millimeters matching the 3D sheet. */
export function resolvePaperGeometryMm(
  widthId: PaperWidthId = "standard",
  lengthId: PaperLengthId = "standard",
): {
  widthMm: number;
  heightMm: number;
  marginXMm: number;
  marginTopMm: number;
  marginBottomMm: number;
  contentWidthMm: number;
  contentHeightMm: number;
} {
  const widthPreset = PAPER_WIDTH_PRESETS[widthId] ?? PAPER_WIDTH_PRESETS.standard;
  const lengthPreset = PAPER_LENGTH_PRESETS[lengthId] ?? PAPER_LENGTH_PRESETS.standard;
  const widthMm = widthPreset.widthCm * 10;
  const heightMm = lengthPreset.lengthCm * 10;

  // Match the 3D paper's margin ratio (PAPER.MARGIN_X / PAPER.W ≈ 9.68%) scaled nicely for print
  const marginRatioX = PAPER.MARGIN_X / PAPER.W;
  const marginRatioTop = PAPER.MARGIN_TOP / PAPER.H;
  const marginXMm = Math.round(widthMm * marginRatioX * 10) / 10;
  const marginTopMm = Math.round(heightMm * Math.min(0.088, marginRatioTop * 1.1) * 10) / 10;
  const marginBottomMm = Math.max(16, Math.round(heightMm * 0.068 * 10) / 10);

  return {
    widthMm,
    heightMm,
    marginXMm,
    marginTopMm,
    marginBottomMm,
    contentWidthMm: widthMm - marginXMm * 2,
    contentHeightMm: heightMm - marginTopMm - marginBottomMm,
  };
}

/** Convert hex color string (#rrggbb) to [r, g, b] integers. */
export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const num = parseInt(full, 16);
  if (!Number.isFinite(num)) return [244, 236, 224];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}
