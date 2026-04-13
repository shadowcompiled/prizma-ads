// lib/media/text-overlay.ts
// Burns Hebrew slide text onto an image buffer using Sharp's SVG composite.
//
// Design:
//   - Solid semi-transparent panel at the bottom (not a gradient) → maximum text contrast
//   - Bold white text with a heavy drop-shadow
//   - Orange brand accent line at the top of the panel (MailFlow identity)
//   - RTL Hebrew: xml:lang="he", direction="rtl", unicode-bidi="bidi-override"
//   - Font stack: Noto Sans Hebrew (Linux), Segoe UI (Windows), Arial (fallback)
//     Hebrew glyphs are present in all three.
//
// Why Noto Sans Hebrew first: it is the most reliable Hebrew font on Linux servers
// (ships with fonts-noto-core on Ubuntu/Debian). Segoe UI covers Windows dev machines.

import sharp from "sharp";

/**
 * Composite slide text onto an image buffer.
 * Text is centered horizontally inside a dark panel in the lower third.
 * Returns imageBuffer unchanged if text is blank.
 */
export async function applySlideText(
  imageBuffer: Buffer,
  text: string
): Promise<Buffer> {
  const trimmed = text?.trim();
  if (!trimmed) return imageBuffer;

  const meta = await sharp(imageBuffer).metadata();
  const w = meta.width ?? 1080;
  const h = meta.height ?? 1350;

  // ── Layout constants ────────────────────────────────────────────────────────
  const panelH    = Math.round(h * 0.30);   // panel height = 30% of image
  const panelY    = h - panelH;             // panel starts here
  const accentH   = Math.round(h * 0.004);  // 4px orange accent line
  const fontSize  = Math.round(w * 0.058);  // ~63px at 1080px
  const lineH     = Math.round(fontSize * 1.45);
  const paddingX  = Math.round(w * 0.07);   // horizontal padding inside panel

  // ── Word-wrap text ──────────────────────────────────────────────────────────
  // Hebrew characters are visually narrower — use 22 chars/line max
  // (9 typical Hebrew words fit comfortably at this font size)
  const lines = wrapText(trimmed, 22);

  // ── Vertical centering inside panel ────────────────────────────────────────
  const totalTextH  = lines.length * lineH;
  const textBlockY  = panelY + Math.round((panelH - totalTextH) / 2) + Math.round(fontSize * 0.8);

  // ── Build SVG text elements ─────────────────────────────────────────────────
  // text-anchor="middle" + x=w/2 centers each line.
  // direction="rtl" + unicode-bidi="bidi-override" forces strict RTL rendering
  // for Hebrew — critical when the text contains Latin characters or numbers mixed in.
  const textElements = lines
    .map((line, i) => {
      const y = textBlockY + i * lineH;
      return `<text
        x="${w / 2}"
        y="${y}"
        text-anchor="middle"
        font-family="&quot;Noto Sans Hebrew&quot;, &quot;Noto Sans&quot;, &quot;Segoe UI&quot;, Arial, &quot;Arial Unicode MS&quot;, sans-serif"
        font-size="${fontSize}"
        font-weight="800"
        fill="white"
        direction="rtl"
        unicode-bidi="bidi-override"
        xml:lang="he"
        letter-spacing="0.5"
        filter="url(#textShadow)"
      >${escapeXml(line)}</text>`;
    })
    .join("\n");

  // ── SVG overlay ─────────────────────────────────────────────────────────────
  // Panel: solid dark rectangle (more legible than a gradient for text)
  // Orange accent: 4px line at the top of the panel (MailFlow brand)
  const svgOverlay = `<svg
    width="${w}"
    height="${h}"
    xmlns="http://www.w3.org/2000/svg"
    xml:lang="he"
    direction="rtl"
  >
  <defs>
    <filter id="textShadow" x="-8%" y="-8%" width="116%" height="116%">
      <feDropShadow dx="0" dy="0"   stdDeviation="4" flood-color="#000" flood-opacity="0.9"/>
      <feDropShadow dx="0" dy="3"   stdDeviation="6" flood-color="#000" flood-opacity="0.5"/>
    </filter>
  </defs>

  <!-- Dark panel -->
  <rect
    x="0" y="${panelY}"
    width="${w}" height="${panelH}"
    fill="#000000" fill-opacity="0.72"
    rx="0" ry="0"
  />

  <!-- Orange accent line at top of panel -->
  <rect
    x="0" y="${panelY}"
    width="${w}" height="${accentH}"
    fill="#f97316"
  />

  <!-- Slide text -->
  ${textElements}
</svg>`;

  return sharp(imageBuffer)
    .composite([{ input: Buffer.from(svgOverlay), blend: "over" }])
    .png()
    .toBuffer();
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Word-wrap for Hebrew text.
 * Splits on spaces and groups into lines of maxChars.
 * Hebrew words are short (2-8 chars) so this produces natural breaks.
 * Cap at 3 lines to prevent overflow.
 */
function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);

  return lines.slice(0, 3);
}
