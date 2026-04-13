// remotion/fonts.ts
// Load Heebo — a Hebrew-first Google Font that also covers Latin.
// Heebo was designed for Hebrew UI, has full RTL support, and renders
// cleanly at all weights (400–900) in Remotion's Chromium renderer.

import { loadFont } from "@remotion/google-fonts/Heebo";

export const { fontFamily: heeboFamily, waitUntilDone: waitForHeebo } =
  loadFont("normal", {
    weights: ["400", "700", "800", "900"],
    // Subsets: latin is bundled by default; hebrew must be explicit
    subsets: ["hebrew", "latin"],
  });

// Re-export as a single CSS font-family value to use in React inline styles
export const HEBREW_FONT = heeboFamily;
