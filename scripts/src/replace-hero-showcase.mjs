// Development-only, owner-authorized showcase replacement. Never edits previous assets.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const source = "attached_assets/Create_a_five_second_premium_product_showcase_video_that_remai_1795894330812.mp4";
const previous = "generated-artifacts/clarity-canister-20261128/FMC_Hero_Partial_Refinement.mp4";
const original = "artifacts/fmc-store/media-masters/hero/FMC_Hero_Final.mp4";
const out = "generated-artifacts/showcase-replacement-20261128";
const delivery = "artifacts/fmc-store/public/media/hero-showcase-20261128";
const mediaRoot = "artifacts/fmc-store/public/media";
mkdirSync(out, { recursive: true });
mkdirSync(delivery, { recursive: true });
const protectedFiles = [source, previous, original, ...readdirSync(mediaRoot)
  .filter(d => d.startsWith("hero") && path.join(mediaRoot, d) !== delivery)
  .flatMap(d => readdirSync(path.join(mediaRoot, d)).map(f => path.join(mediaRoot, d, f)))];
const sha = file => createHash("sha256").update(readFileSync(file)).digest("hex");
const protectedBefore = Object.fromEntries(protectedFiles.map(p => [p, sha(p)]));
const probe = file => JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], { encoding: "utf8" }));
const input = probe(source).streams;
const prior = probe(previous).streams;
if (input.length !== 1 || input[0].width !== 1916 || input[0].height !== 1080 ||
    input[0].r_frame_rate !== "24/1" || Number(input[0].nb_frames) !== 121 ||
    prior.length !== 1 || prior[0].width !== 1920 || prior[0].height !== 1080 ||
    prior[0].r_frame_rate !== "24/1" || Number(prior[0].nb_frames) !== 363)
  throw new Error("Unexpected input: recheck segment boundaries and geometry before proceeding");

const ff = args => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "warning", "-y", ...args], { stdio: "inherit" });
const combined = `${out}/FMC_Hero_Showcase_Updated.mp4`;
// Preserve every source pixel: extend just two edge pixels on either side to reach 16:9.
// Do not crop, stretch, overlay a second canister, add a transition, or retime the footage.
const filters = [
  "[0:v]setsar=1,pad=1920:1080:2:0,fillborders=left=2:right=2:mode=smear[showcase]",
  "[1:v]trim=start_frame=121:end_frame=363,setpts=PTS-STARTPTS,setsar=1[maintenance]",
  "[showcase][maintenance]concat=n=2:v=1:a=0[v]",
].join(";");
console.log("Assembling the supplied showcase and the unchanged maintenance scenes");
ff(["-i", source, "-i", previous, "-filter_complex_threads", "1", "-filter_complex", filters,
  "-map", "[v]", "-an", "-c:v", "libx264", "-threads", "4", "-crf", "0",
  "-preset", "fast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", combined]);

function frameHashes(file, filter) {
  return execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", filter, "-an", "-f", "framemd5", "-"],
    { encoding: "utf8", maxBuffer: 4e6 }).split("\n").filter(l => l && !l.startsWith("#"))
    .map(l => l.split(",").at(-1).trim());
}
const originalShowcase = frameHashes(source, "setsar=1");
const replacementShowcase = frameHashes(combined, "trim=end_frame=121,crop=1916:1080:2:0");
const oldMaintenance = frameHashes(previous, "trim=start_frame=121:end_frame=363");
const newMaintenance = frameHashes(combined, "trim=start_frame=121:end_frame=363");
if (originalShowcase.length !== 121 || JSON.stringify(originalShowcase) !== JSON.stringify(replacementShowcase))
  throw new Error("Uploaded showcase pixels did not survive lossless assembly");
if (oldMaintenance.length !== 242 || JSON.stringify(oldMaintenance) !== JSON.stringify(newMaintenance))
  throw new Error("Protected maintenance frames changed");

for (const [height, crf] of [[1080, "18"], [720, "20"]]) {
  console.log(`Encoding ${height}p MP4`);
  ff(["-i", combined, "-an", "-vf", `scale=-2:${height}:flags=lanczos`, "-c:v", "libx264",
    "-threads", "4", "-preset", "medium", "-crf", crf, "-pix_fmt", "yuv420p",
    "-movflags", "+faststart", `${delivery}/fmc-hero-refined-${height}.mp4`]);
}
console.log("Encoding WebM");
ff(["-i", combined, "-an", "-c:v", "libvpx-vp9", "-threads", "4", "-row-mt", "1",
  "-deadline", "good", "-cpu-used", "4", "-crf", "26", "-b:v", "0", `${delivery}/fmc-hero-refined-1080.webm`]);
ff(["-i", combined, "-frames:v", "1", "-update", "1", "-q:v", "2", `${delivery}/fmc-hero-refined-poster.jpg`]);
for (const [file, hash] of Object.entries(protectedBefore))
  if (sha(file) !== hash) throw new Error(`Protected file changed: ${file}`);
const outputs = [combined, ...readdirSync(delivery).map(f => `${delivery}/${f}`)];
for (const file of outputs.filter(f => /\.(mp4|webm)$/.test(f))) {
  const meta = probe(file);
  if (meta.streams.length !== 1 || meta.streams[0].codec_type !== "video" ||
      Number(meta.format.duration) !== 15.125) throw new Error(`Unexpected delivery metadata: ${file}`);
}
const verification = {
  scope: "Development only; replace first showcase segment only",
  source, sourceSha256: sha(source), sourceFramesPreserved: 121, maintenanceFramesPreserved: 242,
  width: 1920, height: 1080, fps: 24, frames: 363, seconds: 15.125, audio: false,
  geometry: "1916x1080 source centered without resampling; two repeated edge pixels per side produce 1920x1080",
  sequence: ["Owner-supplied showcase, 0–5.041667s", "Unchanged GentleLase scene", "Unchanged Spectra XT scene"],
  caveat: "Maintenance technicians remain unchanged. Hard-cut loop, not claimed visually seamless.",
  protectedBefore, outputs: Object.fromEntries(outputs.map(p => [p, sha(p)])),
};
writeFileSync(`${out}/verification.json`, JSON.stringify(verification, null, 2));
console.log("PASS: all 121 source frames and 242 maintenance frames match in the lossless master; originals unchanged");
