export type KeyKind = "char" | "space" | "backspace" | "tab" | "shift";

export interface KeyDef {
  code: string;
  kind: KeyKind;
  lower: string | null;
  upper: string | null;
  labelTop: string;
  labelBottom: string;
  /** Index into the typebar basket, -1 for non-character keys. */
  typebar: number;
  row: number;
  col: number;
  w: number;
}

type RawKey = [
  code: string,
  lower: string,
  upper: string,
  row: number,
  col: number,
  labelTop?: string,
  labelBottom?: string,
];

/** The historical Standart / Aurelia portable mechanical layout: four staggered rows of round keys + spacebar. */
const CHARACTER_ROWS: RawKey[] = [
  // Row 0: Left margin release + 2..0, *-, and BACK SPACE on far right
  ["Digit1", "1", "!", 0, 0.55, "", ""],
  ["Digit2", "2", '"', 0, 1.65, '"', "2"],
  ["Digit3", "3", "#", 0, 2.65, "#", "3"],
  ["Digit4", "4", "$", 0, 3.65, "$", "4"],
  ["Digit5", "5", "%", 0, 4.65, "%", "5"],
  ["Digit6", "6", "_", 0, 5.65, "_", "6"],
  ["Digit7", "7", "&", 0, 6.65, "&", "7"],
  ["Digit8", "8", "'", 0, 7.65, "'", "8"],
  ["Digit9", "9", "(", 0, 8.65, "(", "9"],
  ["Digit0", "0", ")", 0, 9.65, ")", "0"],
  ["Minus", "-", "*", 0, 10.65, "*", "-"],

  // Row 1: QWERTYUIOP + 1/4 1/2
  ["KeyQ", "q", "Q", 1, 1.05, "Q", ""],
  ["KeyW", "w", "W", 1, 2.05, "W", ""],
  ["KeyE", "e", "E", 1, 3.05, "E", ""],
  ["KeyR", "r", "R", 1, 4.05, "R", ""],
  ["KeyT", "t", "T", 1, 5.05, "T", ""],
  ["KeyY", "y", "Y", 1, 6.05, "Y", ""],
  ["KeyU", "u", "U", 1, 7.05, "U", ""],
  ["KeyI", "i", "I", 1, 8.05, "I", ""],
  ["KeyO", "o", "O", 1, 9.05, "O", ""],
  ["KeyP", "p", "P", 1, 10.05, "P", ""],
  ["Equal", "=", "+", 1, 11.05, "¼", "½"],

  // Row 2: (SHIFT LOCK at 0.45) ASDFGHJKL :; @
  ["KeyA", "a", "A", 2, 1.45, "A", ""],
  ["KeyS", "s", "S", 2, 2.45, "S", ""],
  ["KeyD", "d", "D", 2, 3.45, "D", ""],
  ["KeyF", "f", "F", 2, 4.45, "F", ""],
  ["KeyG", "g", "G", 2, 5.45, "G", ""],
  ["KeyH", "h", "H", 2, 6.45, "H", ""],
  ["KeyJ", "j", "J", 2, 7.45, "J", ""],
  ["KeyK", "k", "K", 2, 8.45, "K", ""],
  ["KeyL", "l", "L", 2, 9.45, "L", ""],
  ["Semicolon", ";", ":", 2, 10.45, ":", ";"],
  ["Quote", "'", "@", 2, 11.55, "@", ""],

  // Row 3: (SHIFT KEY at 0.25) ZXCVBNM ?, . ¾/ (SHIFT KEY at 11.75)
  ["KeyZ", "z", "Z", 3, 1.35, "Z", ""],
  ["KeyX", "x", "X", 3, 2.35, "X", ""],
  ["KeyC", "c", "C", 3, 3.35, "C", ""],
  ["KeyV", "v", "V", 3, 4.35, "V", ""],
  ["KeyB", "b", "B", 3, 5.35, "B", ""],
  ["KeyN", "n", "N", 3, 6.35, "N", ""],
  ["KeyM", "m", "M", 3, 7.35, "M", ""],
  ["Comma", ",", "?", 3, 8.35, "?", ","],
  ["Period", ".", ".", 3, 9.35, ".", ""],
  ["Slash", "/", "¾", 3, 10.45, "¾", "/"],
];

export const KEYS: KeyDef[] = [];
export const KEY_BY_CODE: Record<string, KeyDef> = {};

let typebarCount = 0;
for (const [code, lower, upper, row, col, customTop, customBottom] of CHARACTER_ROWS) {
  const def: KeyDef = {
    code,
    kind: "char",
    lower,
    upper,
    labelTop: customTop !== undefined ? customTop : upper,
    labelBottom: customBottom !== undefined ? customBottom : lower,
    typebar: typebarCount++,
    row,
    col,
    w: 1,
  };
  KEYS.push(def);
  KEY_BY_CODE[code] = def;
}

function addSpecial(
  code: string,
  kind: KeyKind,
  labelTop: string,
  labelBottom: string,
  row: number,
  col: number,
  w: number,
): KeyDef {
  const def: KeyDef = {
    code,
    kind,
    lower: null,
    upper: null,
    labelTop,
    labelBottom,
    typebar: -1,
    row,
    col,
    w,
  };
  KEYS.push(def);
  KEY_BY_CODE[code] = def;
  return def;
}

addSpecial("Backspace", "backspace", "BACK", "SPACE", 0, 11.75, 1.0);
addSpecial("Tab", "tab", "SHIFT", "LOCK", 2, 0.42, 1.0);
addSpecial("ShiftLeft", "shift", "SHIFT", "KEY", 3, 0.22, 1.05);
addSpecial("ShiftRight", "shift", "SHIFT", "KEY", 3, 11.78, 1.05);
addSpecial("Space", "space", "", "", 4, 6.0, 7.6);

/** Number of mechanical typebars (one per character key). */
export const TYPEBAR_COUNT = typebarCount;
/** The extra fictional typebar reserved for the Unicode adapter. */
export const IME_TYPEBAR = TYPEBAR_COUNT;

/** Resolves the printable character for a key press. */
export function resolveChar(def: KeyDef, shiftDown: boolean, capsLock: boolean): string | null {
  if (def.kind !== "char" || def.lower === null) return null;
  const isLetter = def.lower >= "a" && def.lower <= "z";
  const shifted = isLetter ? shiftDown !== capsLock : shiftDown;
  return shifted ? def.upper : def.lower;
}

/** Adjacent typebars (for clash detection). */
export function adjacentTypebars(index: number): number[] {
  const result: number[] = [];
  if (index > 0) result.push(index - 1);
  if (index < TYPEBAR_COUNT - 1) result.push(index + 1);
  return result;
}

/** The highlight chain for FOLLOW THE KEYSTROKE. */
export function traceChainFor(code: string): string[] {
  const def = KEY_BY_CODE[code];
  if (!def) return [];
  switch (def.kind) {
    case "char":
      return [
        `key.${code}`,
        `lever.${code}`,
        `link.${code}`,
        `typebar.${def.typebar}`,
        "vibrator",
        "platen",
        "escapement.starWheel",
        "carriage.body",
      ];
    case "space":
      return [`key.${code}`, `lever.${code}`, "universalBar", "escapement.starWheel", "carriage.body"];
    case "backspace":
      return [
        `key.${code}`,
        `lever.${code}`,
        "escapement.backspacePawl",
        "escapement.starWheel",
        "carriage.body",
      ];
    case "shift":
      return [
        `key.${code}`,
        `lever.${code}`,
        code === "ShiftLeft" ? "shift.rodL" : "shift.rodR",
        "basket.segment",
      ];
    case "tab":
      return [`key.${code}`, `lever.${code}`, "escapement.starWheel", "carriage.body"];
  }
}
