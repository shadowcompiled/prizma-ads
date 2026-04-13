// remotion/CarouselVideo.tsx
// 9-slide Hebrew carousel video composition.
//
// Layout:
//   - 1080 × 1350px portrait (Instagram 4:5)
//   - 30fps
//   - Each slide: SLIDE_FRAMES frames (default 90 = 3s)
//   - Crossfade between slides: TRANSITION_FRAMES (default 20 = 0.67s)
//   - Total: slides * SLIDE_FRAMES - (slides-1) * TRANSITION_FRAMES
//
// Audio: if audioUrl is provided, it is rendered under all slides,
//   trimmed to the total video duration.

import React from "react";
import { AbsoluteFill, Audio, Sequence, useVideoConfig } from "remotion";
import { Slide } from "./Slide";
import { Subtitle, type WordTiming } from "./Subtitle";

export { type WordTiming };

export const SLIDE_FRAMES   = 90;  // 3s per slide at 30fps
export const TRANSITION_FRAMES = 20; // 0.67s crossfade overlap

export interface CarouselVideoProps {
  slides: Array<{
    imageUrl: string;
    text: string;
  }>;
  audioUrl?: string;        // Optional Cloudinary TTS audio URL
  wordTimings?: WordTiming[]; // Word-level timing for karaoke subtitles
}

export const CarouselVideo: React.FC<CarouselVideoProps> = ({
  slides,
  audioUrl,
  wordTimings,
}) => {
  const { durationInFrames } = useVideoConfig();

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {/* Audio track (full duration, trimmed to video length) */}
      {audioUrl && (
        <Audio
          src={audioUrl}
          volume={1}
          startFrom={0}
          endAt={durationInFrames}
        />
      )}

      {/* Slides — each starts at (i * (SLIDE_FRAMES - TRANSITION_FRAMES)) */}
      {slides.map((slide, i) => {
        const startFrame = i * (SLIDE_FRAMES - TRANSITION_FRAMES);
        return (
          <Sequence
            key={i}
            from={startFrame}
            durationInFrames={SLIDE_FRAMES}
            layout="none"
          >
            <Slide
              imageUrl={slide.imageUrl}
              text={slide.text}
              slideIndex={i}
            />
          </Sequence>
        );
      })}

      {/* Karaoke subtitle strip — overlaid above the text panel */}
      {wordTimings && wordTimings.length > 0 && (
        <Subtitle wordTimings={wordTimings} />
      )}
    </AbsoluteFill>
  );
};

/**
 * Calculate total frames for N slides with overlapping transitions.
 */
export function totalFrames(slideCount: number): number {
  if (slideCount <= 0) return 0;
  return slideCount * SLIDE_FRAMES - (slideCount - 1) * TRANSITION_FRAMES;
}
