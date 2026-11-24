// Owner-supplied PNGs, decoded and checked when imported into the web build.
// Only these exact repository-owned URLs bypass remote image fetching.
import { rebuildImageUrls } from "./catalog-assets";
export const bundledProductImages = new Set([
  "01-dual-di-filter-candela-pro-series.png",
  "02-sapphire-windows-755-1064nm-candela-pro-series.png",
  "03-window-holder-candela-gentlelase-pro-series.png",
  "04-idcd-cryogen-coolant-canister-1000gm.png",
  "05-distance-gauges-20-22-24mm-gentle-pro.png",
  "06-candela-handpiece-cover-dcd.png",
  "07-noir-lasershield-laser-safety-glasses.png",
].map(name => `/product-images/batch-1/${name}`).concat(rebuildImageUrls));
