import { jsPDF } from "jspdf";
import type { Manuscript } from "../document/Manuscript";
import {
  PAPER_TEXTURE_PRESETS,
  type PaperLayoutId,
  type PaperLengthId,
  type PaperTextureId,
  type PaperWidthId,
} from "../machine/constants";
import { hexToRgb, resolvePaperGeometryMm } from "../document/paperPreferences";
import {
  createZeroWidthWatermarkString,
  stripZeroWidthCharacters,
} from "../steganography/SteganographyEncoder";
import { getKeystrokeLedger } from "../recorder/KeystrokeLedger";

export interface PdfOptions {
  title: string;
  author: string;
  overstrikeMode?: "final" | "annotated";
  entropyScore?: number;
  keystrokeCount?: number;
  paperWidth?: PaperWidthId;
  paperLength?: PaperLengthId;
  paperLayout?: PaperLayoutId;
  paperTexture?: PaperTextureId;
  lineSpacing?: number;
}

export interface PdfResult {
  bytes: Uint8Array;
  blob: Blob;
  fileName: string;
  size: number;
  pageCount: number;
  wordCount: number;
  charCount: number;
}

export const PDF_MIME = "application/pdf";

/** Draw paper stock background tint and layout markings onto the current jsPDF page. */
function drawPaperBackdrop(
  doc: jsPDF,
  geom: ReturnType<typeof resolvePaperGeometryMm>,
  layout: PaperLayoutId,
  textureId: PaperTextureId,
  lineHeightMm: number,
  maxLines: number,
): void {
  const preset = PAPER_TEXTURE_PRESETS[textureId] ?? PAPER_TEXTURE_PRESETS.vintage;
  const [bgR, bgG, bgB] = hexToRgb(preset.stops[1]);

  // Paint physical sheet background stock color
  doc.setFillColor(bgR, bgG, bgB);
  doc.rect(0, 0, geom.widthMm, geom.heightMm, "F");

  // Soft rule/margin color blended softly toward the stock tint
  const blendWithBg = (r: number, g: number, b: number, alpha: number): [number, number, number] => [
    Math.round(bgR * (1 - alpha) + r * alpha),
    Math.round(bgG * (1 - alpha) + g * alpha),
    Math.round(bgB * (1 - alpha) + b * alpha),
  ];

  const [ruleR, ruleG, ruleB] =
    textureId === "aged"
      ? blendWithBg(102, 76, 46, 0.28)
      : textureId === "ledger"
        ? blendWithBg(58, 115, 78, 0.26)
        : textureId === "blueprint"
          ? blendWithBg(48, 98, 155, 0.28)
          : textureId === "pink"
            ? blendWithBg(140, 82, 92, 0.24)
            : blendWithBg(95, 118, 145, 0.24);

  const [marginR, marginG, marginB] = blendWithBg(175, 62, 62, 0.38);

  if (layout === "ruled" || layout === "legal") {
    doc.setDrawColor(ruleR, ruleG, ruleB);
    doc.setLineWidth(0.18);
    const xStart = layout === "legal" ? geom.marginXMm - 2 : geom.marginXMm - 1;
    const xEnd = geom.widthMm - geom.marginXMm + 1;
    for (let i = 0; i < maxLines; i++) {
      const yLine = geom.marginTopMm + i * lineHeightMm + 1.1;
      if (yLine <= geom.heightMm - geom.marginBottomMm) {
        doc.line(xStart, yLine, xEnd, yLine);
      }
    }
    if (layout === "legal") {
      doc.setDrawColor(marginR, marginG, marginB);
      doc.setLineWidth(0.28);
      const m1 = Math.max(8, geom.marginXMm - 2.6);
      const m2 = Math.max(9.2, geom.marginXMm - 1.4);
      doc.line(m1, 0, m1, geom.heightMm);
      doc.line(m2, 0, m2, geom.heightMm);
    }
  } else if (layout === "grid") {
    const minorStep = 5;
    const [minorR, minorG, minorB] = blendWithBg(ruleR, ruleG, ruleB, 0.45);
    doc.setDrawColor(minorR, minorG, minorB);
    doc.setLineWidth(0.1);
    for (let x = geom.marginXMm; x <= geom.widthMm - geom.marginXMm + 0.1; x += minorStep) {
      doc.line(x, geom.marginTopMm - 4, x, geom.heightMm - geom.marginBottomMm);
    }
    for (let y = geom.marginTopMm - 4; y <= geom.heightMm - geom.marginBottomMm + 0.1; y += minorStep) {
      doc.line(geom.marginXMm, y, geom.widthMm - geom.marginXMm, y);
    }
    doc.setDrawColor(ruleR, ruleG, ruleB);
    doc.setLineWidth(0.2);
    for (let x = geom.marginXMm; x <= geom.widthMm - geom.marginXMm + 0.1; x += minorStep * 4) {
      doc.line(x, geom.marginTopMm - 4, x, geom.heightMm - geom.marginBottomMm);
    }
    for (let y = geom.marginTopMm - 4; y <= geom.heightMm - geom.marginBottomMm + 0.1; y += minorStep * 4) {
      doc.line(geom.marginXMm, y, geom.widthMm - geom.marginXMm, y);
    }
  } else if (layout === "manuscript") {
    doc.setDrawColor(ruleR, ruleG, ruleB);
    doc.setLineWidth(0.28);
    const frameX = Math.max(6, geom.marginXMm - 4);
    const frameY = Math.max(8, geom.marginTopMm - 6);
    const frameW = geom.widthMm - frameX * 2;
    const frameH = geom.heightMm - frameY - Math.max(10, geom.marginBottomMm - 4);
    doc.rect(frameX, frameY, frameW, frameH);
    doc.setFont("courier", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(ruleR, ruleG, ruleB);
    for (let i = 4; i < maxLines; i += 5) {
      const yLine = geom.marginTopMm + i * lineHeightMm;
      if (yLine <= geom.heightMm - geom.marginBottomMm) {
        doc.text(String(i + 1).padStart(2, "0"), Math.max(2, frameX - 4.5), yLine);
      }
    }
  }
}

/**
 * Builds an authentic typewriter PDF document matching the chosen paper stock,
 * layout ruling, margins, and physical dimensions with an embedded zero-width seal.
 */
export async function buildPdf(
  manuscript: Manuscript,
  options: PdfOptions,
): Promise<PdfResult> {
  const widthId: PaperWidthId = options.paperWidth ?? "standard";
  const lengthId: PaperLengthId = options.paperLength ?? "standard";
  const layoutId: PaperLayoutId = options.paperLayout ?? "blank";
  const textureId: PaperTextureId = options.paperTexture ?? "vintage";
  const lineSpacing = options.lineSpacing ?? 1.0;

  const geom = resolvePaperGeometryMm(widthId, lengthId);
  const fullCleanText = stripZeroWidthCharacters(manuscript.getText());
  const ledgerMetrics = getKeystrokeLedger().getMetrics();
  const zwWatermark = await createZeroWidthWatermarkString(fullCleanText, {
    author: options.author || undefined,
    title: options.title || undefined,
    entropyScore: options.entropyScore ?? ledgerMetrics?.cadenceEntropyScore,
    keystrokeCount: options.keystrokeCount ?? ledgerMetrics?.totalKeystrokes,
  });

  const doc = new jsPDF({
    orientation: geom.widthMm > geom.heightMm ? "landscape" : "portrait",
    unit: "mm",
    format: [geom.widthMm, geom.heightMm],
  });

  // Metadata properties
  doc.setProperties({
    title: options.title || "Platen Manuscript",
    author: options.author || "Platen Typist",
    subject: `Platen Sovereign Manuscript · ${widthId}/${lengthId} · ${textureId} · ${layoutId}`,
    keywords: "Platen, Typewriter, Sovereign Authorship, Steganography, Mechanical Typer",
    creator: "Platen: 3D Typewriter (Write to hold, own and carry)",
  });

  const marginLeft = geom.marginXMm;
  const marginTop = geom.marginTopMm;
  const fontSize = widthId === "narrow" ? 9.2 : widthId === "wide" ? 10 : 9.8;
  const lineHeightMm = 5.45 * Math.max(0.85, Math.min(1.65, lineSpacing));
  const maxLines = Math.max(12, Math.floor(geom.contentHeightMm / lineHeightMm));

  const setupPage = (pageIdx: number) => {
    if (pageIdx > 0) {
      doc.addPage([geom.widthMm, geom.heightMm], geom.widthMm > geom.heightMm ? "landscape" : "portrait");
    }
    drawPaperBackdrop(doc, geom, layoutId, textureId, lineHeightMm, maxLines);
    doc.setFont("courier", "normal");
    doc.setFontSize(fontSize);
    doc.setTextColor(30, 27, 24);
  };

  const pages = manuscript.pages;
  let watermarkInjected = false;

  for (let pageIdx = 0; pageIdx < pages.length; pageIdx++) {
    setupPage(pageIdx);
    const rows = pages[pageIdx] ?? [];

    for (let lineIdx = 0; lineIdx < rows.length; lineIdx++) {
      const glyphs = rows[lineIdx] ?? [];
      let lineText = "";
      let col = 0;

      for (const glyph of glyphs) {
        if (glyph.col > col) {
          lineText += " ".repeat(glyph.col - col);
        }
        lineText += glyph.char;
        col = glyph.col + 1;
      }

      if (!watermarkInjected && lineText.trim().length > 0) {
        lineText = lineText + zwWatermark;
        watermarkInjected = true;
      }

      const yPos = marginTop + lineIdx * lineHeightMm;
      if (yPos <= geom.heightMm - geom.marginBottomMm && lineText.length > 0) {
        doc.text(lineText, marginLeft, yPos, { maxWidth: geom.contentWidthMm });
      }
    }

    // Sheet page numbering in subtle typewriter style at bottom center
    if (pages.length > 1) {
      doc.setFontSize(7.5);
      doc.setTextColor(112, 104, 92);
      doc.text(`— ${pageIdx + 1} —`, geom.widthMm / 2, geom.heightMm - 9, { align: "center" });
      doc.setFontSize(fontSize);
      doc.setTextColor(30, 27, 24);
    }
  }

  // If entire manuscript was blank, inject watermark
  if (!watermarkInjected) {
    doc.text(zwWatermark, marginLeft, marginTop);
  }

  const arrayBuffer = doc.output("arraybuffer");
  const bytes = new Uint8Array(arrayBuffer);
  const blob = new Blob([bytes], { type: PDF_MIME });

  const safeTitle = (options.title || "manuscript")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const fileName = `${safeTitle || "manuscript"}.pdf`;

  return {
    bytes,
    blob,
    fileName,
    size: bytes.byteLength,
    pageCount: pages.length,
    wordCount: manuscript.wordCount,
    charCount: manuscript.charCount,
  };
}
