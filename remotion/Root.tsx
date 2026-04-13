// remotion/Root.tsx
// Remotion root — registers all compositions.
// This file is the entry point for `@remotion/bundler`.

import React from "react";
import { Composition } from "remotion";
import { CarouselVideo, totalFrames, type CarouselVideoProps } from "./CarouselVideo";
import { waitForHeebo } from "./fonts";

// Default 9 slides — overridden at render time via inputProps
const DEFAULT_SLIDE_COUNT = 9;

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="CarouselVideo"
        component={CarouselVideo as unknown as React.ComponentType<Record<string, unknown>>}
        durationInFrames={totalFrames(DEFAULT_SLIDE_COUNT)}
        fps={30}
        width={1080}
        height={1350}
        defaultProps={{
          slides: Array.from({ length: DEFAULT_SLIDE_COUNT }, (_, i) => ({
            imageUrl: "https://via.placeholder.com/1080x1350",
            text: `שקופית ${i + 1}`,
          })),
          audioUrl: undefined,
          wordTimings: [],
        } satisfies CarouselVideoProps}
        // Recalculate duration when slideCount changes
        calculateMetadata={async ({ props }) => {
          await waitForHeebo();
          const count = (props as unknown as CarouselVideoProps).slides?.length ?? DEFAULT_SLIDE_COUNT;
          return { durationInFrames: totalFrames(count) };
        }}
      />
    </>
  );
};
