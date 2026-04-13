// remotion/Subtitle.tsx
// Karaoke-style Hebrew subtitle strip for reel videos.
//
// Renders a sliding window of words centered on the currently spoken word.
// Active word highlighted in MailFlow orange (#f97316).
// Positioned just above the dark slide-text panel.
//
// NOTE: This file runs in the Remotion Chromium bundle — do NOT import
// server-side modules (axios, cloudinary, etc.).

import React from "react";
import {
  AbsoluteFill,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { HEBREW_FONT } from "./fonts";

// ── Types (local copy — same shape as voice-generator.ts WordTiming) ─────────

export interface WordTiming {
  word: string;
  start: number;   // seconds
  end: number;     // seconds
}

// ── Constants ─────────────────────────────────────────────────────────────────

// How many words to show on each side of the active word
const WINDOW = 4;

// The dark panel height in Slide.tsx is 405px. Add 25px gap.
const PANEL_CLEARANCE = 430;

// ── Component ─────────────────────────────────────────────────────────────────

export interface SubtitleProps {
  wordTimings: WordTiming[];
}

export const Subtitle: React.FC<SubtitleProps> = ({ wordTimings }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  if (!wordTimings.length) return null;

  const firstWordStart = wordTimings[0].start;
  const lastWordEnd = wordTimings[wordTimings.length - 1].end;

  // Don't render before TTS starts or well after it ends
  if (t < firstWordStart - 0.1 || t > lastWordEnd + 0.6) return null;

  // ── Find active word index ────────────────────────────────────────────────
  const activeIdx = wordTimings.findIndex(w => t >= w.start && t <= w.end);

  // Anchor: use active word, or last completed word if between words
  const anchorIdx =
    activeIdx >= 0
      ? activeIdx
      : wordTimings.filter(w => t > w.end).length - 1;

  // Visible window
  const startIdx = Math.max(0, anchorIdx - WINDOW);
  const endIdx = Math.min(wordTimings.length - 1, anchorIdx + WINDOW);
  const visible = wordTimings.slice(startIdx, endIdx + 1);

  // ── Fade out after last word ──────────────────────────────────────────────
  const opacity = interpolate(
    t,
    [lastWordEnd, lastWordEnd + 0.5],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-end",
        alignItems: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          width: "100%",
          paddingBottom: PANEL_CLEARANCE,
          paddingLeft: 48,
          paddingRight: 48,
          display: "flex",
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "center",
          direction: "rtl",
          gap: 10,
          opacity,
        }}
      >
        {visible.map((w, i) => {
          const wordIdx = startIdx + i;
          const isActive = wordIdx === activeIdx;
          const isPast = wordIdx < anchorIdx && activeIdx >= 0;

          return (
            <span
              key={wordIdx}
              style={{
                fontFamily: `${HEBREW_FONT}, "Noto Sans Hebrew", Arial, sans-serif`,
                fontSize: isActive ? 56 : 46,
                fontWeight: isActive ? 900 : 700,
                color: isActive
                  ? "#f97316"
                  : isPast
                  ? "rgba(255,255,255,0.4)"
                  : "rgba(255,255,255,0.82)",
                textShadow:
                  "0 2px 10px rgba(0,0,0,0.95), 0 0 4px rgba(0,0,0,0.8)",
                lineHeight: 1.2,
                display: "inline-block",
              }}
            >
              {w.word}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
