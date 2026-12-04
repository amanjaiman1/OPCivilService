/**
 * A small static file server for the heavy assets (footage frames, Blender
 * renders), so the Remotion bundle never copies gigabytes of images.
 *
 *     node scripts/render/serve.mjs            # serves .work/ on http://127.0.0.1:9123
 *
 * Imported by frames.mjs and stills.mjs, which start it for the render.
 */
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

export const ASSET_PORT = 9123;
const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", ".work");
const TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".json": "application/json", ".webp": "image/webp" };

export function serveAssets(port = ASSET_PORT) {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent((req.url || "/").split("?")[0])).replace(/^(\.\.[/\\])+/, "");
    const file = join(ROOT, path);
    if (!file.startsWith(ROOT)) {
      res.writeHead(403).end();
      return;
    }
    try {
      const st = statSync(file);
      if (!st.isFile()) throw new Error("not a file");
      res.writeHead(200, {
        "content-type": TYPES[extname(file).toLowerCase()] || "application/octet-stream",
        "content-length": st.size,
        "access-control-allow-origin": "*",
        "cache-control": "public, max-age=31536000, immutable",
      });
      createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404, { "access-control-allow-origin": "*" }).end();
    }
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await serveAssets();
  console.log(`assets on http://127.0.0.1:${ASSET_PORT}/ from ${ROOT}`);
}
