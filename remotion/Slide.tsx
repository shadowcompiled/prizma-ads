// remotion/Slide.tsx
// A single animated carousel slide.
//
// Animation timeline (at 30fps):
//   Frame 0-20  : Background image fades in + Ken Burns zoom starts
//   Frame 0-∞   : Ken Burns: slow 1.0→1.08 scale over full slide duration
//   Frame 8-28  : Text panel slides up from bottom (spring)
//   Frame 18-38 : Slide text fades in (spring opacity)

import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { HEBREW_FONT } from "./fonts";

export interface SlideProps {
  imageUrl: string;   // Cloudinary URL of the slide image
  text: string;       // Hebrew slide text (already generated)
  slideIndex: number; // 0-based — used only for stagger calculations
}

export const Slide: React.FC<SlideProps> = ({ imageUrl, text }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // ── Background fade-in ──────────────────────────────────────────────────
  const bgOpacity = interpolate(frame, [0, 12], [0, 1], {
    extrapolateRight: "clamp",
  });

  // ── Ken Burns: slow zoom (scale 1.0 → 1.08 over 90 frames) ─────────────
  const scale = interpolate(frame, [0, 90], [1.0, 1.08], {
    extrapolateRight: "clamp",
  });

  // ── Text panel: spring slide-up ─────────────────────────────────────────
  const panelProgress = spring({
    frame: frame - 8,
    fps,
    config: { damping: 18, stiffness: 120, mass: 0.8 },
  });
  const panelTranslateY = interpolate(panelProgress, [0, 1], [60, 0]);

  // ── Text: spring fade-in ────────────────────────────────────────────────
  const textOpacity = spring({
    frame: frame - 18,
    fps,
    config: { damping: 20, stiffness: 100 },
  });

  // ── Panel height: 30% of 1350px = 405px ────────────────────────────────
  const PANEL_H = 405;
  const ACCENT_H = 5;

  return (
    <AbsoluteFill style={{ backgroundColor: "#000", overflow: "hidden" }}>
      {/* Background image with Ken Burns */}
      <AbsoluteFill style={{ opacity: bgOpacity }}>
        <Img
          src={imageUrl}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: `scale(${scale})`,
            transformOrigin: "center center",
          }}
        />
      </AbsoluteFill>

      {/* Text panel — dark translucent band at bottom */}
      <AbsoluteFill
        style={{
          justifyContent: "flex-end",
          alignItems: "stretch",
        }}
      >
        <div
          style={{
            height: PANEL_H,
            backgroundColor: "rgba(0,0,0,0.72)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            padding: "0 72px",
            transform: `translateY(${panelTranslateY}px)`,
            position: "relative",
          }}
        >
          {/* Orange accent line at top of panel */}
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: ACCENT_H,
              backgroundColor: "#f97316",
            }}
          />

          {/* Hebrew text — RTL, Heebo */}
          <p
            style={{
              fontFamily: `${HEBREW_FONT}, "Noto Sans Hebrew", Arial, sans-serif`,
              fontSize: 68,
              fontWeight: 800,
              color: "#ffffff",
              textAlign: "center",
              direction: "rtl",
              unicodeBidi: "bidi-override",
              lineHeight: 1.35,
              margin: 0,
              padding: 0,
              opacity: textOpacity,
              textShadow: "0 2px 12px rgba(0,0,0,0.9), 0 0 4px rgba(0,0,0,0.7)",
              // Prevent text from overflowing the panel
              maxWidth: "100%",
              wordBreak: "keep-all",
              overflowWrap: "break-word",
            }}
          >
            {text}
          </p>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
