/**
 * DoOrDie's loaders (Project FLUID). Two designs, nothing else:
 *
 *   LiquidRipple  the wait before any workspace exists, full screen
 *                 (BootScreen in components/account/boot-screen.tsx)
 *   ThreeBody     every wait inside the app, at four sizes
 *   LoadingState  Three-Body as a page, section or inline wait, with words
 *
 * Their styles are `loaders.css`, loaded by the root layout so they are in
 * the first paint. A measurable task keeps its real progress bar instead.
 */
export { LiquidRipple, useContinuousTimeline } from "./liquid-ripple";
export { ThreeBody, type LoaderSize, type ThreeBodyProps } from "./three-body";
export { LoadingState, type LoadingStateProps } from "./loading-state";
