import { createHash } from "node:crypto";

export const MEDIA_FILE_PREFIX = "/api/media-files/";
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_MODEL_BYTES = 20 * 1024 * 1024;

export type ValidatedFile = { kind: "image" | "model"; mime: string; sha256: string; size: number };
export class MediaFileError extends Error {
  constructor(message: string, public status = 415) { super(message); }
}

export const mediaFileUrl = (id: number) => `${MEDIA_FILE_PREFIX}${id}`;
export function mediaFileIdFromUrl(url: string | null | undefined): number | null {
  if (!url?.startsWith(MEDIA_FILE_PREFIX)) return null;
  const id = Number(url.slice(MEDIA_FILE_PREFIX.length));
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Content sniffing by magic bytes; the client-declared type and file name are never trusted. */
function sniffImage(b: Buffer): string | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length >= 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

/** Image dimensions from the file header, so a decompression-bomb sized image is refused. */
export function imageSize(b: Buffer, mime: string): { width: number; height: number } | null {
  try {
    if (mime === "image/png") return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    if (mime === "image/webp") {
      const chunk = b.toString("latin1", 12, 16);
      if (chunk === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
      if (chunk === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
      if (chunk === "VP8L") { const v = b.readUInt32LE(21); return { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 }; }
      return null;
    }
    if (mime === "image/jpeg") {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const marker = b[i + 1];
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
  } catch { /* fall through */ }
  return null;
}

// Extensions that need an external decoder (Draco, Meshopt, Basis) would make the viewer fetch code from a CDN.
const ALLOWED_REQUIRED_EXTENSIONS = new Set(["KHR_materials_unlit", "KHR_texture_transform", "KHR_mesh_quantization", "KHR_materials_emissive_strength"]);

/** A GLB is accepted only when it is a valid glTF 2.0 binary whose every buffer and image is embedded. */
export function validateGlb(b: Buffer): void {
  if (b.length < 20 || b.toString("latin1", 0, 4) !== "glTF") throw new MediaFileError("Not a GLB file (glTF binary header missing)");
  if (b.readUInt32LE(4) !== 2) throw new MediaFileError("Only glTF 2.0 GLB files are supported");
  if (b.readUInt32LE(8) !== b.length) throw new MediaFileError("GLB length header does not match the file size (truncated or padded file)");
  const jsonLength = b.readUInt32LE(12);
  if (b.toString("latin1", 16, 20) !== "JSON" || 20 + jsonLength > b.length) throw new MediaFileError("GLB JSON chunk is missing or invalid");
  let gltf: {
    asset?: { version?: string }; buffers?: { uri?: string }[]; images?: { uri?: string }[];
    meshes?: unknown[]; extensionsRequired?: string[];
  };
  try { gltf = JSON.parse(b.toString("utf8", 20, 20 + jsonLength)); } catch { throw new MediaFileError("GLB JSON chunk could not be parsed"); }
  if (gltf.asset?.version !== "2.0") throw new MediaFileError("GLB asset.version must be 2.0");
  if (!Array.isArray(gltf.meshes) || gltf.meshes.length === 0) throw new MediaFileError("GLB contains no meshes");
  const external = [...(gltf.buffers ?? []), ...(gltf.images ?? [])].some(x => typeof x.uri === "string" && !x.uri.startsWith("data:"));
  if (external) throw new MediaFileError("GLB references external files; only self-contained GLB files are accepted");
  const blocked = (gltf.extensionsRequired ?? []).filter(e => !ALLOWED_REQUIRED_EXTENSIONS.has(e));
  if (blocked.length) throw new MediaFileError(`GLB requires unsupported extensions: ${blocked.join(", ")}`);
}

export function validateUpload(b: Buffer): ValidatedFile {
  if (!b.length) throw new MediaFileError("Empty file", 400);
  const sha256 = createHash("sha256").update(b).digest("hex");
  const imageMime = sniffImage(b);
  if (imageMime) {
    if (b.length > MAX_IMAGE_BYTES) throw new MediaFileError("Image exceeds 8 MB", 413);
    const dims = imageSize(b, imageMime);
    if (!dims || dims.width < 1 || dims.height < 1) throw new MediaFileError("Image header could not be read");
    if (dims.width * dims.height > 40_000_000 || dims.width > 10000 || dims.height > 10000) throw new MediaFileError("Image dimensions are too large (max 10000 px per side, 40 MP)", 413);
    return { kind: "image", mime: imageMime, sha256, size: b.length };
  }
  if (b.toString("latin1", 0, 4) === "glTF") {
    if (b.length > MAX_MODEL_BYTES) throw new MediaFileError("3D model exceeds 20 MB", 413);
    validateGlb(b);
    return { kind: "model", mime: "model/gltf-binary", sha256, size: b.length };
  }
  throw new MediaFileError("Unsupported file. Upload JPG, PNG, WebP or a self-contained GLB.");
}
