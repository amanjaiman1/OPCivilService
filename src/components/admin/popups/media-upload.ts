"use client";

/* Images for a campaign, prepared in the browser before they're sent.
   Photos are redrawn at no more than 1600 px on the long side and saved
   as WebP (JPEG or PNG where the browser can't write WebP). Redrawing
   keeps the pixels only, so camera details and location (EXIF) never
   leave the device. GIFs go as they are, to keep their animation, so
   they must already be under 2 MB. The server checks type, size and the
   file's first bytes again (POST /api/admin/popups/media). */

import { adminApi } from "@/lib/platform/client";
import type { PopupMediaRef, UploadedMedia } from "@/lib/popups/types";

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_SIDE = 1600;
/** Larger than this isn't worth decoding in a browser tab. */
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
type ImageType = (typeof TYPES)[number];

/** For the file input's `accept`. */
export const IMAGE_ACCEPT = TYPES.join(",");

export class UploadProblem extends Error {}

type Decoded = { source: CanvasImageSource; width: number; height: number; close: () => void };

async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      // Some browsers refuse the options or the file; the image element may still read it.
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new UploadProblem("That file couldn't be read as an image."));
    };
    img.src = url;
  });
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

export interface PreparedImage {
  type: PopupMediaRef["mime"];
  blob: Blob;
  width: number;
  height: number;
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  const type = file.type as ImageType;
  if (!(TYPES as readonly string[]).includes(type)) throw new UploadProblem("Choose a PNG, JPEG, WebP or GIF image. SVG isn't accepted.");
  if (file.size > MAX_SOURCE_BYTES) throw new UploadProblem("That image is over 25 MB. Choose a smaller one.");
  const img = await decode(file);
  try {
    if (!img.width || !img.height) throw new UploadProblem("That image has no size.");
    if (type === "image/gif") {
      if (file.size > MAX_BYTES) throw new UploadProblem("GIFs are kept as they are, to keep the animation, so they can be up to 2 MB. Use a shorter or smaller one.");
      return { type, blob: file, width: img.width, height: img.height };
    }
    let scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    for (let attempt = 0; attempt < 5; attempt++) {
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new UploadProblem("This browser can't prepare images. Try another browser.");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img.source, 0, 0, width, height);
      const quality = attempt < 2 ? 0.86 : 0.78;
      let blob = await toBlob(canvas, "image/webp", quality);
      let out: PopupMediaRef["mime"] = "image/webp";
      if (!blob || blob.type !== "image/webp") {
        // No WebP encoder: PNG keeps transparency, JPEG is smaller for photos.
        out = type === "image/png" ? "image/png" : "image/jpeg";
        blob = await toBlob(canvas, out, quality);
      }
      if (blob && blob.type === out && blob.size <= MAX_BYTES) return { type: out, blob, width, height };
      scale *= 0.75;
    }
    throw new UploadProblem("That image is still over 2 MB after resizing. Choose a simpler one.");
  } finally {
    img.close();
  }
}

function base64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const s = String(reader.result ?? "");
      resolve(s.slice(s.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new UploadProblem("The image couldn't be read."));
    reader.readAsDataURL(blob);
  });
}

/** Prepares and uploads an image; resolves to the reference a campaign stores. */
export async function uploadPopupImage(file: File): Promise<PopupMediaRef> {
  const img = await prepareImage(file);
  const out = await adminApi.post<UploadedMedia>("popups/media", {
    type: img.type,
    data: await base64(img.blob),
    width: img.width,
    height: img.height,
  });
  return { id: out.id, path: out.path, mime: out.mime, width: out.width, height: out.height };
}
