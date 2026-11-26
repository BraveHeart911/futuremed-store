import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";

// Run from the workspace root. Originals and previous delivery assets are never overwritten.
const root = process.cwd();
const out = path.join(root, "generated-artifacts/hero-correction");
const delivery = path.join(root, "artifacts/fmc-store/public/media/hero-corrected-20261126");
const oldDir = path.join(root, "artifacts/fmc-store/public/media/hero");
const original = path.join(root, "artifacts/fmc-store/media-masters/hero/FMC_Hero_Final.mp4");
const inputs = [
  "attached_assets/FMC_Distance_Gauge_Corrected_1795699370184.mp4",
  original,
  "attached_assets/FMC_GentleLase_Pro_Maintenance_No_Wall_Logo_(1)_1795699370185.mp4",
  "attached_assets/FMC_Spectra_XT_Maintenance_No_Wall_Logo_1795699370184.mp4",
].map(p => path.resolve(root, p));
mkdirSync(out, { recursive: true });
mkdirSync(delivery, { recursive: true });
mkdirSync(path.join(out, "previous-hero"), { recursive: true });
const hash = p => createHash("sha256").update(readFileSync(p)).digest("hex");
const preserved = [original, ...readdirSync(oldDir).map(p => path.join(oldDir, p))];
const before = Object.fromEntries(preserved.map(p => [path.relative(root, p), hash(p)]));
for (const p of preserved) copyFileSync(p, path.join(out, "previous-hero", path.basename(p)));
const probes = inputs.map(p => JSON.parse(execFileSync("ffprobe", [
  "-v", "error", "-show_streams", "-show_format", "-of", "json", p,
], { encoding: "utf8" })));
for (const p of probes) {
  const v = p.streams.find(s => s.codec_type === "video");
  if (v.r_frame_rate !== "24/1" || v.pix_fmt !== "yuv420p") throw new Error("Unexpected input format");
}
const run = args => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "warning", "-y", ...args], { stdio: "inherit" });
const master = path.join(out, "FMC_Hero_Corrected_Final.mp4");
// All four original scenes contain 121 frames. Keep all frames; exact scene cuts
// are 5.041667, 10.083333 and 15.125 seconds, not rounded 5-second boundaries.
// fillborders replicates only the 2px side edges of the 1916px treatment clip.
const filter = [
  "[0:v]trim=end_frame=121,setpts=PTS-STARTPTS,pad=1920:1080:2:0,fillborders=left=2:right=2:mode=smear,setsar=1[v0]",
  "[1:v]trim=start_frame=121:end_frame=242,setpts=PTS-STARTPTS,setsar=1[v1]",
  "[2:v]trim=end_frame=121,setpts=PTS-STARTPTS,setsar=1[v2]",
  "[3:v]trim=end_frame=121,setpts=PTS-STARTPTS,setsar=1[v3]",
  "[v0][v1][v2][v3]concat=n=4:v=1:a=0[v]",
].join(";");
run([...inputs.flatMap(p => ["-i", p]), "-filter_complex_threads", "1", "-filter_complex", filter,
  "-map", "[v]", "-an", "-c:v", "libx264", "-threads", "4", "-preset", "fast",
  "-crf", "0", "-pix_fmt", "yuv420p", "-movflags", "+faststart", master]);
// Decoded pixel hashes prove the entire showcase is unchanged in the lossless master.
function frameHashes(file, filter) {
  return execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", filter,
    "-an", "-f", "framemd5", "-"], { encoding: "utf8", maxBuffer: 4e6 })
    .split("\n").filter(l => l && !l.startsWith("#")).map(l => l.split(",").at(-1).trim());
}
const showroomBefore = frameHashes(original, "trim=start_frame=121:end_frame=242");
const showroomAfter = frameHashes(master, "trim=start_frame=121:end_frame=242");
if (JSON.stringify(showroomBefore) !== JSON.stringify(showroomAfter) || showroomBefore.length !== 121)
  throw new Error("Product showcase pixel integrity failed");
// Browser playback encodes; source sequence/framing/colour are unchanged.
for (const [height, crf, level] of [[1080, "18", "4.0"], [720, "20", "3.1"]]) {
  run(["-i", master, "-an", "-vf", `scale=-2:${height}:flags=lanczos`,
    "-c:v", "libx264", "-threads", "4", "-preset", "medium", "-crf", crf,
    "-profile:v", "main", "-level:v", level, "-pix_fmt", "yuv420p",
    "-movflags", "+faststart", path.join(delivery, `fmc-hero-corrected-${height}.mp4`)]);
}
run(["-i", master, "-an", "-c:v", "libvpx-vp9", "-threads", "4", "-row-mt", "1",
  "-deadline", "good", "-cpu-used", "4", "-crf", "26", "-b:v", "0",
  path.join(delivery, "fmc-hero-corrected-1080.webm")]);
run(["-i", master, "-frames:v", "1", "-q:v", "2", path.join(delivery, "fmc-hero-corrected-poster.jpg")]);
for (const p of preserved) if (hash(p) !== before[path.relative(root, p)]) throw new Error(`Original changed: ${p}`);
const report = {
  sequence: ["Corrected treatment", "Original product showcase", "Corrected GentleLase maintenance", "Corrected Spectra XT maintenance"],
  width: 1920, height: 1080, fps: 24, frames: 484, seconds: 484 / 24,
  sceneBoundariesSeconds: [0, 121 / 24, 242 / 24, 363 / 24, 484 / 24],
  audio: false, productShowcase: { identicalDecodedFrames: 121, checkedIn: "lossless combined MP4" },
  note: "Browser MP4/WebM copies use lossy compression; mobile is 720p. No crops, overlays, transitions or colour effects. Treatment has 2px replicated edge padding per side.",
  preservedOriginalHashes: before,
  inputHashes: Object.fromEntries(inputs.map(p => [path.relative(root, p), hash(p)])),
  outputHashes: Object.fromEntries([master, ...readdirSync(delivery).map(p => path.join(delivery, p))].map(p => [path.relative(root, p), hash(p)])),
};
writeFileSync(path.join(out, "verification.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
