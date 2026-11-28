export type Maker = "candela" | "lutronic";
export type ModelDef = { name: string; slug: string; soon?: boolean };

export const MAKERS: { id: Maker; label: string; logo: string; models: ModelDef[] }[] = [
  {
    id: "candela", label: "Candela", logo: "media/maintenance/candela-official.jpeg",
    models: [
      { name: "GentleLase Pro", slug: "gentlelase-pro" },
      { name: "GentleYAG Pro", slug: "gentleyag-pro" },
      { name: "GentleMax Pro", slug: "gentlemax-pro" },
      { name: "GentleMAX Pro Pluse", slug: "gentlemax-pro-pluse" },
      { name: "GentleLase Pro U", slug: "gentlelase-pro-u" },
    ],
  },
  {
    id: "lutronic", label: "Lutronic", logo: "media/maintenance/lutronic-official.jpeg",
    models: [
      { name: "Spectra", slug: "spectra" },
      { name: "Spectra XT", slug: "spectra-xt" },
      { name: "Spectra Hollywood", slug: "spectra-hollywood" },
      { name: "Clarity II", slug: "clarity-ii", soon: true },
    ],
  },
];

export const DEEP_LINK: Record<string, Maker> = { "candela-gentle": "candela", "lutronic-spectra": "lutronic" };
