import { Config } from "@remotion/cli/config";

// Studio and CLI settings. The master is rendered by scripts/render/frames.mjs.
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(95);
Config.setConcurrency(4);
Config.setChromiumOpenGlRenderer("swangle");
Config.setDelayRenderTimeoutInMilliseconds(180000);
