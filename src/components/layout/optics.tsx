/**
 * The lens Crimson Liquid Glass bends the page through, where the browser
 * can: an SVG filter that toasts and menus use as their backdrop filter in
 * Chromium (crimson-liquid-glass.css, "Optics"; app/layout.tsx sets
 * `data-optics` before first paint). Nothing else refers to it, and in any
 * other theme or browser it does nothing.
 *
 * The displacement map is two gradients stretched over the element (its
 * bounding box is the unit of every primitive here): red moves what's
 * behind sideways, green up and down. Both hold still across the middle and
 * bend hardest at the rim, as the edge of a thick pane does, which also
 * magnifies a little there. The three colour channels are bent by very
 * slightly different amounts: at the very rim of a toast they part by under
 * a pixel, and nowhere else.
 */

const svg = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">${body}</svg>`,
  )}`;

/** Red: 255 draws from further right, 0 from further left, 128 holds still. */
const ACROSS = svg(
  '<linearGradient id="g"><stop offset="0" stop-color="#ff0000"/><stop offset=".12" stop-color="#800000"/><stop offset=".88" stop-color="#800000"/><stop offset="1" stop-color="#000000"/></linearGradient><rect width="100" height="100" fill="url(#g)"/>',
);

/** Green: the same from top to bottom, over a wider band since panes are short. */
const DOWN = svg(
  '<linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="#00ff00"/><stop offset=".3" stop-color="#008000"/><stop offset=".7" stop-color="#008000"/><stop offset="1" stop-color="#000000"/></linearGradient><rect width="100" height="100" fill="url(#g)"/>',
);

/** Keeps one channel (and the alpha) of an image. */
const ONLY = {
  r: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0",
  g: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0",
  b: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0",
};

/** How far the rim bends, as a share of the element's width (and height). */
const BEND = { r: 0.045, g: 0.0475, b: 0.05 };

export function OpticsFilter() {
  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}>
      <filter id="clg-refract" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
        <feImage href={ACROSS} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="across" />
        <feImage href={DOWN} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="down" />
        <feComposite in="across" in2="down" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="lens" />
        <feDisplacementMap in="SourceGraphic" in2="lens" scale={BEND.r} xChannelSelector="R" yChannelSelector="G" result="bentR" />
        <feDisplacementMap in="SourceGraphic" in2="lens" scale={BEND.g} xChannelSelector="R" yChannelSelector="G" result="bentG" />
        <feDisplacementMap in="SourceGraphic" in2="lens" scale={BEND.b} xChannelSelector="R" yChannelSelector="G" result="bentB" />
        <feColorMatrix in="bentR" type="matrix" values={ONLY.r} result="r" />
        <feColorMatrix in="bentG" type="matrix" values={ONLY.g} result="g" />
        <feColorMatrix in="bentB" type="matrix" values={ONLY.b} result="b" />
        <feBlend in="r" in2="g" mode="screen" result="rg" />
        <feBlend in="rg" in2="b" mode="screen" />
      </filter>
    </svg>
  );
}
