import { resolve4 } from "node:dns/promises";
import { request } from "node:https";
import { isIP } from "node:net";
import { isImageUrl } from "./product-publication";
import { eq } from "drizzle-orm";
import { db, mediaFilesTable } from "@workspace/db";
import { mediaFileIdFromUrl } from "./media-files";
import { bundledProductImages } from "./bundled-product-images";

function publicIPv4(address: string) {
  const [a, b] = address.split(".").map(Number);
  return isIP(address) === 4 && a !== 0 && a !== 10 && a !== 127 &&
    a < 224 && !(a === 169 && b === 254) && !(a === 172 && b >= 16 && b <= 31) &&
    !(a === 192 && (b === 168 || b === 0)) && !(a === 100 && b >= 64 && b <= 127) &&
    !(a === 198 && (b === 18 || b === 19));
}

// Pin the resolved public address to prevent SSRF and DNS rebinding.
export async function verifyProductImage(raw: string, redirects = 0): Promise<void> {
  if (redirects === 0 && bundledProductImages.has(raw)) return;
  const uploadedId = redirects === 0 ? mediaFileIdFromUrl(raw) : null;
  if (uploadedId != null) {
    // Admin-uploaded file: already content-validated at upload; it only has to exist and be an image.
    const [row] = await db.select({ kind: mediaFilesTable.kind }).from(mediaFilesTable).where(eq(mediaFilesTable.id, uploadedId));
    if (row?.kind !== "image") throw new Error("Uploaded image not found");
    return;
  }
  if (!isImageUrl(raw) || redirects > 3) throw new Error("A valid public HTTPS product image is required");
  const url = new URL(raw);
  const addresses = isIP(url.hostname) ? [url.hostname] : await resolve4(url.hostname);
  if (!addresses.length || addresses.some(ip => !publicIPv4(ip))) throw new Error("Image address is not public");
  const redirect = await new Promise<string | null>((resolve, reject) => {
    const req = request(url, {
      method: "GET",
      family: 4,
      headers: { Range: "bytes=0-1023", Accept: "image/png,image/jpeg,image/webp,image/gif", "User-Agent": "Futuremed-Image-Validation/1.0" },
      lookup: (_host, _options, callback) => callback(null, addresses[0], 4),
    }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode ?? 0) && res.headers.location) {
        res.destroy();
        resolve(new URL(res.headers.location, url).href);
        return;
      }
      if (![200, 206].includes(res.statusCode ?? 0) ||
          !/^image\/(jpeg|png|webp|gif)(;|$)/i.test(String(res.headers["content-type"]))) {
        res.destroy(); reject(new Error("Image URL must return a supported image")); return;
      }
      let buffer = Buffer.alloc(0);
      res.on("data", (chunk: Buffer) => {
        buffer = Buffer.concat([buffer, chunk.subarray(0, 1024 - buffer.length)]);
        if (buffer.length < 12) return;
        const valid = buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ||
          buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
          /^GIF8[79]a/.test(buffer.toString("ascii", 0, 6)) ||
          (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP");
        res.destroy();
        if (valid) resolve(null);
        else reject(new Error("Image URL did not return valid image data"));
      });
      res.on("end", () => { if (buffer.length < 12) reject(new Error("Empty or invalid image")); });
      res.on("error", reject);
    });
    req.setTimeout(6000, () => req.destroy(new Error("Image verification timed out")));
    req.on("error", reject);
    req.end();
  });
  if (redirect) await verifyProductImage(redirect, redirects + 1);
}
