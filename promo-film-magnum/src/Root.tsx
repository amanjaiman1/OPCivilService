import React from "react";
import { Composition, Still } from "remotion";
import { Film } from "./Film";
import { FilmFocus } from "./FilmFocus";
import { Thumbnail } from "./scenes/Thumbnail";
import { loadFonts } from "./lib/fonts";

loadFonts();

/**
 * THE UNSEEN JOURNEY: 120 s at 60 fps. Composed at 1920 × 1080 and rendered
 * at scale 2, so every frame is rasterised at a native 3840 × 2160.
 */
export const Root: React.FC = () => (
  <>
    <Composition id="Magnum" component={Film} width={1920} height={1080} fps={60} durationInFrames={7200} />
    {/* The Focus Edition: THE ART OF FOCUS in place of S08, the rest re-timed around it (FilmFocus.tsx). */}
    <Composition id="MagnumFocus" component={FilmFocus} width={1920} height={1080} fps={60} durationInFrames={7200} />
    <Still id="Thumbnail" component={Thumbnail} width={1920} height={1080} />
  </>
);
