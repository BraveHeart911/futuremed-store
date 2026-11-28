// Only explicit owner-authorized edits: remove treatment; add the original Clarity canister.
// Human removal is BLOCKED, not approximated. Original and previous delivery assets stay unchanged.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import path from "node:path";
const out = process.argv[3] ?? "generated-artifacts/strict-maintenance-video";
const delivery = process.argv[4] ?? "artifacts/fmc-store/public/media/hero-refined-20261128";
mkdirSync(out, { recursive: true }); mkdirSync(delivery, { recursive: true });
const master = "artifacts/fmc-store/media-masters/hero/FMC_Hero_Final.mp4";
const originalPhoto = "artifacts/fmc-store/public/product-images/rebuild/assets/clarity-ii-cryogen-780gm/01-primary.webp";
const photo = process.argv[2] ?? originalPhoto;
const candela = "attached_assets/FMC_GentleLase_Pro_Maintenance_No_Wall_Logo_(1)_1795699370185.mp4";
const spectra = "attached_assets/FMC_Spectra_XT_Maintenance_No_Wall_Logo_1795699370184.mp4";
const oldDirs = ["artifacts/fmc-store/public/media/hero", "artifacts/fmc-store/public/media/hero-corrected-20261126"];
if (delivery !== "artifacts/fmc-store/public/media/hero-refined-20261128")
  oldDirs.push("artifacts/fmc-store/public/media/hero-refined-20261128");
const protectedFiles = [...new Set([master, originalPhoto, photo, candela, spectra, ...oldDirs.flatMap(d => readdirSync(d).map(f => path.join(d, f)))])];
const sha = p => createHash("sha256").update(readFileSync(p)).digest("hex");
const before = Object.fromEntries(protectedFiles.map(p => [p, sha(p)]));
// A hand-traced silhouette masks only the white background in a COPY.
// Never colour-key white: that would erase the real white label and metallic highlights.
execFileSync("python", ["-c", `
from PIL import Image,ImageDraw
im=Image.open('${photo}').convert('RGBA')
assert im.size in [(1024,1536),(579,868)], 'Unexpected original photo dimensions'
mask=Image.new('L',im.size,0)
outline=[(302,17),(308,11),(327,8),(353,8),(372,12),(379,18),(379,66),
 (398,69),(410,76),(415,83),(414,94),(405,101),(397,108),(402,116),(427,126),(440,141),
 (445,156),(445,957),(447,972),(446,986),(438,997),(421,1005),(391,1012),(352,1016),
 (310,1015),(272,1010),(249,1003),(235,994),(230,982),(232,966),(233,156),(239,140),
 (253,127),(278,117),(284,108),(273,103),(264,94),(263,84),(271,76),(285,71),(301,67)]
if im.size==(579,868):
 outline=[(254,14),(260,9),(275,6),(304,6),(318,10),(322,16),(322,53),
  (339,56),(352,64),(356,72),(355,84),(347,90),(341,97),(361,102),(373,111),
  (378,119),(380,132),(382,800),(382,818),(378,828),(365,835),(343,840),
  (313,843),(279,843),(247,841),(222,837),(207,831),(198,823),(196,813),
  (198,802),(195,131),(199,119),(207,110),(224,102),(241,98),(244,91),
  (232,87),(222,79),(220,71),(225,63),(238,57),(254,53)]
else:
 outline=[(round(x*1024/683),round(y*1.5)) for x,y in outline]
ImageDraw.Draw(mask).polygon(outline,fill=255)
im.putalpha(mask)
im=im.crop(im.getbbox())
im.save('${out}/clarity-canister-cutout.png')
`]);
const ff = args => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "warning", "-y", ...args], { stdio: "inherit" });
const combined = `${out}/FMC_Hero_Partial_Refinement.mp4`;
const filters = [
  "[0:v]trim=start_frame=121:end_frame=242,setpts=PTS-STARTPTS,setsar=1[showcase]",
  "[3:v]scale=-1:650:flags=lanczos,format=yuva420p[canister]",
  "[showcase][canister]overlay=x=1490:y=183:format=yuv420:shortest=1[s0]",
  "[1:v]trim=end_frame=121,setpts=PTS-STARTPTS,setsar=1[s1]",
  "[2:v]trim=end_frame=121,setpts=PTS-STARTPTS,setsar=1[s2]",
  "[s0][s1][s2]concat=n=3:v=1:a=0[v]",
].join(";");
ff(["-i", master, "-i", candela, "-i", spectra, "-loop", "1", "-framerate", "24", "-i", `${out}/clarity-canister-cutout.png`,
  "-filter_complex_threads", "1", "-filter_complex", filters, "-map", "[v]", "-an", "-c:v", "libx264",
  "-threads", "4", "-crf", "0", "-preset", "fast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", combined]);
for (const [height, crf] of [[1080, "18"], [720, "20"]]) ff(["-i", combined, "-an", "-vf", `scale=-2:${height}:flags=lanczos`,
  "-c:v", "libx264", "-threads", "4", "-preset", "medium", "-crf", crf, "-pix_fmt", "yuv420p",
  "-movflags", "+faststart", `${delivery}/fmc-hero-refined-${height}.mp4`]);
ff(["-i", combined, "-an", "-c:v", "libvpx-vp9", "-threads", "4", "-row-mt", "1", "-deadline", "good", "-cpu-used", "4",
  "-crf", "26", "-b:v", "0", `${delivery}/fmc-hero-refined-1080.webm`]);
ff(["-i", combined, "-frames:v", "1", "-q:v", "2", `${delivery}/fmc-hero-refined-poster.jpg`]);
for (const p of protectedFiles) if (sha(p) !== before[p]) throw new Error(`Protected asset changed: ${p}`);
function frameHashes(file, filter) {
  return execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", filter, "-an", "-f", "framemd5", "-"],
    { encoding: "utf8", maxBuffer: 4e6 }).split("\n").filter(l => l && !l.startsWith("#")).map(l => l.split(",").at(-1).trim());
}
const leftBefore = frameHashes(master, "trim=start_frame=121:end_frame=242,crop=1488:1080:0:0");
const leftAfter = frameHashes(combined, "trim=end_frame=121,crop=1488:1080:0:0");
if (JSON.stringify(leftBefore) !== JSON.stringify(leftAfter)) throw new Error("Existing showcase products changed");
const report = {
  status: "PARTIAL — human removal blocked by missing unobstructed references / clean workshop footage",
  sequence: ["Original product showcase + actual Clarity II canister", "Existing GentleLase scene (human remains)", "Existing Spectra XT scene (human remains)"],
  width: 1920, height: 1080, fps: 24, frames: 363, duration: 363 / 24, audio: false,
  sourcePhoto: photo, sourcePhotoSha256: sha(photo),
  overlayBounds: { x: 1490, y: 183, height: 650 }, preservedHashes: before,
  existingShowcaseProducts: "121 lossless frames pixel-identical in original left 1488px containing all existing products",
  outputs: Object.fromEntries([combined, ...readdirSync(delivery).map(f => `${delivery}/${f}`)].map(p => [p, sha(p)])),
};
writeFileSync(`${out}/video-verification.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
