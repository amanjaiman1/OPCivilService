import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MOTION } from "../src/lib/design/motion";

// Each motion value the native app copies, with the web source it came
// from and the text that must still be there. When a web animation
// changes, this fails: update lib/design/motion.ts and the native app.
const root = join(__dirname, "..");
const src = (path: string) => readFileSync(join(root, path), "utf8").replace(/\s+/g, " ");

const SOURCES: [name: string, file: string, snippet: string][] = [
  ["shell.drawer", "src/components/layout/app-shell.tsx", `transition={{ type: "spring", damping: ${MOTION.shell.drawer.damping}, stiffness: ${MOTION.shell.drawer.stiffness} }}`],
  ["shell.pageEnter", "src/app/globals.css", "animation: page-in 0.12s ease-out both;"],
  ["shell.routeProgress.start", "src/app/globals.css", "route-progress 8s cubic-bezier(0.08, 0.7, 0.2, 1) both"],
  ["shell.routeProgress.tail", "src/app/globals.css", "route-progress-tail 40s cubic-bezier(0.2, 0.6, 0.4, 1) 8s forwards"],
  ["shell.routeProgress.finish", "src/app/globals.css", "transform 0.16s ease-out, opacity 0.22s ease-out 0.12s;"],
  ["dock.lensGlideNarrow", "src/components/layout/bottom-nav.module.css", `--dock-glide: ${MOTION.dock.lensGlideNarrow.duration}ms;`],
  ["dock.lensGlideWide", "src/components/layout/bottom-nav.module.css", `--dock-glide: ${MOTION.dock.lensGlideWide.duration}ms;`],
  ["dock.lensGlide curve", "src/components/layout/bottom-nav.module.css", `transition: transform var(--dock-glide) cubic-bezier(${MOTION.dock.lensGlideNarrow.ease.toString().replaceAll(",", ", ")});`],
  ["dock.tapPreviewMs", "src/components/layout/bottom-nav.tsx", `const TAP_PREVIEW_MS = ${MOTION.dock.tapPreviewMs};`],
  ["dock.press (lens)", "src/components/layout/bottom-nav.module.css", `.lens { transition: transform ${MOTION.dock.press.duration}ms ease-out; }`],
  ["dock.press (button)", "src/components/capture/capture-trigger.module.css", `.trigger { transition: transform ${MOTION.dock.press.duration}ms ease-out; }`],
  ["dock.pressScale", "src/components/capture/capture-trigger.module.css", `.trigger:active { transform: scale(${MOTION.dock.pressScale}); }`],
  ["dock.outlineSweep", "src/components/layout/bottom-nav.module.css", `animation: dock-outline-sweep ${MOTION.dock.outlineSweep.duration / 1000}s linear infinite;`],
  ["overlay.scrim", "src/components/ui/modal.tsx", `transition={{ duration: ${MOTION.overlay.scrim.duration / 1000} }}`],
  ["overlay.modal", "src/components/ui/modal.tsx", `transition={{ duration: ${MOTION.overlay.modal.duration / 1000}, ease: [0.22, 1, 0.36, 1] }}`],
  ["overlay.modalFrom", "src/components/ui/modal.tsx", `scale: placement === "corner" ? ${MOTION.overlay.modalFrom.cornerScale} : ${MOTION.overlay.modalFrom.scale}, y: ${MOTION.overlay.modalFrom.y}`],
  ["overlay.menuFrom", "src/components/account/account-menu.tsx", `initial={{ opacity: 0, y: ${MOTION.overlay.menuFrom.y}, scale: ${MOTION.overlay.menuFrom.scale} }}`],
  ["overlay.paletteFrom", "src/components/layout/command-palette.tsx", `initial={{ opacity: 0, scale: ${MOTION.overlay.paletteFrom.scale}, y: ${MOTION.overlay.paletteFrom.y} }}`],
  ["overlay.palette", "src/components/layout/command-palette.tsx", `transition={{ duration: ${MOTION.overlay.palette.duration / 1000}, ease: [0.22, 1, 0.36, 1] }}`],
  ["overlay.toastEnter", "src/components/ui/toast.tsx", `transition={{ type: "spring", stiffness: ${MOTION.overlay.toastEnter.stiffness}, damping: ${MOTION.overlay.toastEnter.damping} }}`],
  ["overlay.toastFrom", "src/components/ui/toast.tsx", `initial={{ opacity: 0, y: ${MOTION.overlay.toastFrom.y}, scale: ${MOTION.overlay.toastFrom.scale} }}`],
  ["overlay.toastExit", "src/components/ui/toast.tsx", `exit={{ opacity: 0, y: ${MOTION.overlay.toastTo.y}, scale: ${MOTION.overlay.toastTo.scale}, transition: { duration: ${MOTION.overlay.toastExit.duration / 1000} } }}`],
  ["overlay.tooltip", "src/components/ui/tooltip.tsx", `transition={{ duration: ${MOTION.overlay.tooltip.duration / 1000}, ease: [0.22, 1, 0.36, 1] }}`],
  ["overlay.collapse", "src/components/ui/misc.tsx", `transition={{ duration: ${MOTION.overlay.collapse.duration / 1000}, ease: [0.22, 1, 0.36, 1] }}`],
  ["capture.sectionSwitch", "src/components/capture/capture-workspace.tsx", `initial={{ opacity: 0, y: ${MOTION.capture.sectionFromY} }}`],
  ["capture.sectionSwitch timing", "src/components/capture/capture-workspace.tsx", `transition={{ duration: ${MOTION.capture.sectionSwitch.duration / 1000}, ease: [0.22, 1, 0.36, 1] }}`],
  ["capture.goalPanel", "src/components/capture/goals-tab.tsx", `transition={{ duration: ${MOTION.capture.goalPanel.duration / 1000}, ease: [0.22, 1, 0.36, 1] }}`],
  ["capture.feelingEmoji", "src/components/journal/feeling-sliders.module.css", `animation: feeling-arrive ${MOTION.capture.feelingEmoji.duration}ms ease-out both;`],
  ["capture.editOutline", "src/components/ui/entry-edit-outline.module.css", `animation: entry-outline-orbit ${MOTION.capture.editOutline.duration / 1000}s linear infinite;`],
  ["feedback.celebrateBadge", "src/components/celebrate/accomplished-modal.tsx", `type: "spring", stiffness: ${MOTION.feedback.celebrateBadge.stiffness}, damping: ${MOTION.feedback.celebrateBadge.damping}, delay: 0.05`],
  ["feedback.celebrateTick", "src/components/celebrate/accomplished-modal.tsx", `duration: ${MOTION.feedback.celebrateTick.duration / 1000}, ease: [0.22, 1, 0.36, 1], delay: 0.15`],
  ["feedback.habitCheck", "src/components/habits/habit-ui.tsx", `transition={{ duration: ${MOTION.feedback.habitCheck.duration / 1000}, ease: [0.22, 1, 0.36, 1] }}`],
  ["feedback.loadingDots", "src/app/globals.css", `animation: loading-dot ${MOTION.feedback.loadingDots.duration / 1000}s ease-in-out infinite both;`],
  ["feedback.control", "src/app/globals.css", `transition: all ${MOTION.feedback.control.duration / 1000}s cubic-bezier(0.22, 1, 0.36, 1);`],
  ["feedback.themeSwitch", "src/app/globals.css", `transition-duration: ${MOTION.feedback.themeSwitch.duration / 1000}s;`],
  ["feedback.themeSwitchWindowMs", "src/lib/theme.ts", `removeAttribute("data-appearance-switching"), ${MOTION.feedback.themeSwitchWindowMs});`],
  ["home.flapReel", "src/app/globals.css", `transition: transform ${MOTION.home.flapReel.duration / 1000}s cubic-bezier(0.16, 1, 0.3, 1);`],
  ["home.flapFirstRoll", "src/app/globals.css", `animation: flap-roll ${MOTION.home.flapFirstRoll.duration / 1000}s cubic-bezier(0.16, 1, 0.3, 1) both;`],
  ["controls.segmentedGlide", "src/components/ui/misc.tsx", `transition-[transform,width] duration-${MOTION.controls.segmentedGlide.duration} ease-[cubic-bezier(0.22,1,0.36,1)]`],
  ["controls.progressFill", "src/components/ui/progress.tsx", `transition: \`width ${MOTION.controls.progressFill.duration / 1000}s \${EASE}\``],
  ["controls.progressFill curve", "src/components/ui/progress.tsx", `const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";`],
  ["controls.progressSheen", "src/app/globals.css", `animation: progress-sheen ${MOTION.controls.progressSheen.duration / 1000}s cubic-bezier(0.22, 1, 0.36, 1) ${(MOTION.controls.progressSheen.delay ?? 0) / 1000}s 1 both;`],
];

test("every motion value the native app copies is still the web's", () => {
  const missing = SOURCES.filter(([, file, snippet]) => !src(file).includes(snippet.replace(/\s+/g, " ")));
  assert.deepEqual(
    missing.map(([name, file, snippet]) => `${name}: "${snippet}" not found in ${file}`),
    [],
    "A web animation changed. Update src/lib/design/motion.ts and the native app to match.",
  );
});
