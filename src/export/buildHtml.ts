import type { Manuscript } from "../document/Manuscript";
import {
  PAPER_LAYOUT_PRESETS,
  PAPER_TEXTURE_PRESETS,
  type PaperLayoutId,
  type PaperLengthId,
  type PaperTextureId,
  type PaperWidthId,
} from "../machine/constants";
import { resolvePaperGeometryMm } from "../document/paperPreferences";
import {
  createZeroWidthWatermarkString,
  stripZeroWidthCharacters,
} from "../steganography/SteganographyEncoder";
import { getKeystrokeLedger } from "../recorder/KeystrokeLedger";

export interface HtmlOptions {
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

export interface HtmlResult {
  html: string;
  blob: Blob;
  fileName: string;
  size: number;
  pageCount: number;
  wordCount: number;
  charCount: number;
}

export const HTML_MIME = "text/html;charset=utf-8";

/**
 * Builds a standalone vintage HTML archive matching the active paper stock,
 * layout ruling, margins, physical dimensions, and print styles.
 */
export async function buildHtml(
  manuscript: Manuscript,
  options: HtmlOptions,
): Promise<HtmlResult> {
  const widthId: PaperWidthId = options.paperWidth ?? "standard";
  const lengthId: PaperLengthId = options.paperLength ?? "standard";
  const layoutId: PaperLayoutId = options.paperLayout ?? "blank";
  const textureId: PaperTextureId = options.paperTexture ?? "vintage";
  const lineSpacing = options.lineSpacing ?? 1.0;

  const texturePreset = PAPER_TEXTURE_PRESETS[textureId] ?? PAPER_TEXTURE_PRESETS.vintage;
  const layoutPreset = PAPER_LAYOUT_PRESETS[layoutId] ?? PAPER_LAYOUT_PRESETS.blank;
  const geom = resolvePaperGeometryMm(widthId, lengthId);
  const pxPerMm = 3.78;
  const sheetWidthPx = Math.round(geom.widthMm * pxPerMm);
  const sheetHeightPx = Math.round(geom.heightMm * pxPerMm);
  const padX = Math.round(geom.marginXMm * pxPerMm);
  const padTop = Math.round(geom.marginTopMm * pxPerMm);
  const padBottom = Math.round(geom.marginBottomMm * pxPerMm);
  const linePx = Math.round(22 * Math.max(0.85, Math.min(1.65, lineSpacing)));

  const fullCleanText = stripZeroWidthCharacters(manuscript.getText());
  const ledgerMetrics = getKeystrokeLedger().getMetrics();
  const zwWatermark = await createZeroWidthWatermarkString(fullCleanText, {
    author: options.author || undefined,
    title: options.title || undefined,
    entropyScore: options.entropyScore ?? ledgerMetrics?.cadenceEntropyScore,
    keystrokeCount: options.keystrokeCount ?? ledgerMetrics?.totalKeystrokes,
  });

  const title = options.title || "Untitled Manuscript";
  const author = options.author || "Platen Typist";
  const dateStr = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const pages = manuscript.pages;
  let pagesHtml = "";
  let watermarkInjected = false;

  for (let pageIdx = 0; pageIdx < pages.length; pageIdx++) {
    const rows = pages[pageIdx] ?? [];
    let linesHtml = "";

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

      // Escape HTML
      const escaped = lineText
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      linesHtml += `<div class="typer-line">${escaped || "&nbsp;"}</div>\n`;
    }

    pagesHtml += `
    <article class="sheet-page layout-${layoutId}">
      <div class="sheet-inner">
        ${linesHtml}
      </div>
      <div class="sheet-footer">
        <span class="sheet-seal">PLATEN · ${texturePreset.shortLabel.toUpperCase()} · ${layoutPreset.shortLabel.toUpperCase()}</span>
        <span class="sheet-num">SHEET ${pageIdx + 1} OF ${pages.length}</span>
      </div>
    </article>
    `;
  }

  if (!watermarkInjected) {
    pagesHtml += `<!-- ${zwWatermark} -->`;
  }

  const ruleCss = texturePreset.ruleColor;
  const marginCss = texturePreset.marginColor;
  const paperBg = `linear-gradient(180deg, ${texturePreset.stops[0]} 0%, ${texturePreset.stops[1]} 32%, ${texturePreset.stops[2]} 70%, ${texturePreset.stops[3]} 100%)`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} · Platen</title>
  <meta name="author" content="${author}">
  <meta name="generator" content="Platen: 3D Typewriter">
  <meta name="platen-manifesto" content="Write to hold, own and carry.">
  <meta name="platen-sovereign-protocol" content="Platen-Sovereign-Text-1.0">
  <meta name="platen-paper-spec" content="${geom.widthMm / 10}x${geom.heightMm / 10}cm;${layoutId};${textureId}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Courier+Prime:ital,wght@0,400;0,700;1,400&family=Playfair+Display:ital,wght@0,600;1,400&display=swap" rel="stylesheet">
  <style>
    :root {
      --paper-bg: ${paperBg};
      --paper-shadow: rgba(0, 0, 0, 0.32);
      --ink: #221f1d;
      --ink-dim: #7a7368;
      --gold: #b08d57;
      --line: rgba(176, 141, 87, 0.25);
      --rule: ${ruleCss};
      --margin-red: ${marginCss};
      --pad-x: ${padX}px;
      --pad-top: ${padTop}px;
      --pad-bottom: ${padBottom}px;
      --line-h: ${linePx}px;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      background: #141210;
      color: var(--ink);
      font-family: 'Courier Prime', 'Courier New', Courier, monospace;
      padding: 40px 20px;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .archive-header {
      width: 100%;
      max-width: ${sheetWidthPx}px;
      margin-bottom: 28px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 1px solid var(--line);
      padding-bottom: 16px;
      color: #e8e0cc;
    }
    .archive-title-group h1 {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 26px;
      font-weight: 600;
      letter-spacing: 0.08em;
      color: #f7f2e7;
      margin-bottom: 4px;
    }
    .archive-meta {
      font-size: 11px;
      color: #a89f8c;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
    .archive-badge {
      font-size: 10px;
      letter-spacing: 0.16em;
      color: var(--gold);
      border: 1px solid rgba(176, 141, 87, 0.4);
      padding: 6px 12px;
      border-radius: 2px;
      text-align: right;
    }
    .sheet-page {
      background: var(--paper-bg);
      width: 100%;
      max-width: ${sheetWidthPx}px;
      min-height: ${sheetHeightPx}px;
      padding: var(--pad-top) var(--pad-x) var(--pad-bottom);
      margin-bottom: 40px;
      box-shadow: 0 12px 40px var(--paper-shadow);
      border-radius: 2px;
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
    }
    .sheet-page.layout-ruled .sheet-inner,
    .sheet-page.layout-legal .sheet-inner {
      background-image: repeating-linear-gradient(
        to bottom,
        transparent 0,
        transparent calc(var(--line-h) - 1px),
        var(--rule) calc(var(--line-h) - 1px),
        var(--rule) var(--line-h)
      );
    }
    .sheet-page.layout-legal::before,
    .sheet-page.layout-legal::after {
      content: "";
      position: absolute;
      top: 0;
      bottom: 0;
      width: 1px;
      background: var(--margin-red);
      pointer-events: none;
    }
    .sheet-page.layout-legal::before {
      left: calc(var(--pad-x) - 10px);
    }
    .sheet-page.layout-legal::after {
      left: calc(var(--pad-x) - 5px);
    }
    .sheet-page.layout-grid .sheet-inner {
      background-image:
        linear-gradient(to right, var(--rule) 1px, transparent 1px),
        linear-gradient(to bottom, var(--rule) 1px, transparent 1px);
      background-size: 22px 22px;
    }
    .sheet-page.layout-manuscript .sheet-inner {
      border: 1px solid var(--rule);
      padding: 12px 14px;
    }
    .sheet-inner {
      position: relative;
      z-index: 1;
      font-size: 14.5px;
      line-height: var(--line-h);
      white-space: pre-wrap;
      word-break: break-all;
      color: var(--ink);
    }
    .typer-line {
      height: var(--line-h);
      white-space: pre;
      overflow: hidden;
    }
    .sheet-footer {
      position: relative;
      z-index: 1;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px dashed rgba(122, 115, 104, 0.35);
      padding-top: 18px;
      font-size: 10px;
      color: var(--ink-dim);
      letter-spacing: 0.14em;
    }
    .archive-footer-bar {
      margin-top: 20px;
      text-align: center;
      font-size: 11px;
      color: #7a7368;
      letter-spacing: 0.12em;
    }
    @page {
      size: ${geom.widthMm}mm ${geom.heightMm}mm;
      margin: 0;
    }
    @media print {
      body {
        background: transparent;
        padding: 0;
      }
      .archive-header, .archive-footer-bar {
        display: none;
      }
      .sheet-page {
        box-shadow: none;
        margin-bottom: 0;
        page-break-after: always;
        max-width: none;
        width: ${geom.widthMm}mm;
        min-height: ${geom.heightMm}mm;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
    }
  </style>
</head>
<body>
  <header class="archive-header">
    <div class="archive-title-group">
      <h1>${title}</h1>
      <div class="archive-meta">${author} · ${dateStr} · ${geom.widthMm / 10} × ${geom.heightMm / 10} cm · ${texturePreset.shortLabel} · ${layoutPreset.shortLabel}</div>
    </div>
    <div class="archive-badge">
      PLATEN · SOVEREIGN WRITING<br>
      <small style="opacity: 0.8">WRITE TO HOLD, OWN AND CARRY.</small>
    </div>
  </header>

  ${pagesHtml}

  <footer class="archive-footer-bar">
    Platen: 3D Typewriter · Cryptographically Certified Sovereign Human Text
  </footer>
</body>
</html>`;

  const blob = new Blob([html], { type: HTML_MIME });
  const safeTitle = (options.title || "manuscript")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const fileName = `${safeTitle || "manuscript"}.html`;

  return {
    html,
    blob,
    fileName,
    size: blob.size,
    pageCount: pages.length,
    wordCount: manuscript.wordCount,
    charCount: manuscript.charCount,
  };
}
