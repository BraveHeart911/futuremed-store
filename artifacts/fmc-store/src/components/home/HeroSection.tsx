import { useState } from "react";
import { Link, useLocation } from "wouter";
import { ArrowLeft, ArrowRight, ReceiptText, Search, ShieldCheck, ShoppingCart, Truck, Wrench } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { FilmPlayer, correctedHeroFilm } from "@/components/store/FilmPlayer";
import { SearchSuggest } from "@/components/store/SearchSuggest";

/**
 * Complete approved 16:9 film, without a crop or text overlay (owner rule), framed as the hero's stage.
 * Desktop: logical-start copy (right in Arabic, left in English), 60% media column.
 * Phones: edge-to-edge film first, then the headline, part search, actions and trust facts.
 *
 * The search box is the fastest route for clinic buyers, who usually know the device or part they need.
 * Trust facts state only what the store actually does today (see HowWeWork on the homepage).
 */
export function HeroSection() {
  const { t, lang, dir } = useI18n();
  const L = useL();
  const [, setLocation] = useLocation();
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState(false);
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    setLocation(term ? `/shop?search=${encodeURIComponent(term)}` : "/shop");
  };
  const quick = ["Candela", "Lutronic", "NOIR", "Cryogen"];
  const facts = [
    { icon: ReceiptText, t: L("أسعار واضحة مع الضريبة", "Clear prices with VAT") },
    { icon: ShieldCheck, t: L("طلب كضيف دون حساب", "Guest ordering, no account") },
    { icon: Truck, t: L("توريد للعيادات في المملكة", "Supplying clinics across KSA") },
  ];

  return (
    <section className="fm-hero relative isolate z-20 w-full overflow-x-clip" aria-label={L("مقدمة", "Introduction")} data-testid="section-hero">
      <div className="fm-hero-glow" aria-hidden="true" />
      <div className="relative mx-auto grid w-full max-w-[80rem] items-center lg:min-h-[480px] lg:grid-cols-[minmax(0,40fr)_minmax(0,60fr)] lg:gap-10 lg:px-6 lg:py-12 xl:gap-14 xl:px-8">
        <div className="min-w-0 lg:order-2" data-testid="hero-media-frame">
          <div className="fm-hero-stage fm-corners-md" style={{ ["--corner" as string]: "hsl(var(--brand-mint) / .7)" }}>
            <FilmPlayer sources={correctedHeroFilm} eager videoTestId="video-hero" controlTestId="button-hero-motion" className="lg:rounded-[14px]"
              label={L("فيلم تعريفي لشركة مستقبل الطب", "Future Med Company introduction film")}
              alt={lang === "ar" ? "أخصائي يستخدم جهاز ليزر في عيادة، ومستلزمات ليزر، وفني صيانة شركة مستقبل الطب" : "Clinician using a laser device, laser supplies, and a Future Med Company service engineer"} />
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4 px-4 pb-6 pt-5 sm:px-6 sm:pb-8 lg:order-1 lg:gap-6 lg:p-0" data-testid="hero-copy">
          <div className="min-w-0">
            <p className="fm-hero-badge">
              <span className="fm-hero-dot" aria-hidden="true" />
              <span>{t("hero.title")}</span>
              <span className="text-white/35" aria-hidden="true">·</span>
              <span className="text-white/70">{L("الرياض", "Riyadh")}</span>
            </p>
            <h1 className="mt-3 font-display text-[1.7rem] font-bold leading-[1.25] text-white min-[400px]:text-[1.85rem] sm:text-[2.25rem] lg:mt-4 lg:text-[2.6rem] xl:text-[2.9rem]">
              {L("مستهلكات وصيانة", "Medical laser")}{" "}
              <span className="fm-hero-accent">{L("أجهزة الليزر الطبية", "consumables & maintenance")}</span>
            </h1>
            <p className="mt-3 max-w-xl text-[14.5px] leading-7 text-white/72 sm:text-[15.5px]">{t("hero.introduction")}</p>
          </div>

          <div className="relative z-20" onFocus={() => setFocus(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setTimeout(() => setFocus(false), 120); }}
            onKeyDown={(e) => { if (e.key === "Escape") setFocus(false); }}>
          <form onSubmit={submit} role="search" className="fm-hero-search" data-testid="form-hero-search">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">{L("ابحث عن منتج", "Search products")}</span>
              <Search className="pointer-events-none absolute start-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[hsl(var(--brand-deep))]/45" />
              <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setFocus(true); }} enterKeyHint="search" data-testid="input-hero-search" autoComplete="off" aria-autocomplete="list"
                placeholder={L("ابحث باسم القطعة أو الجهاز…", "Search a part or device…")}
                className="h-[52px] w-full rounded-[12px] bg-white pe-3 ps-11 text-[15px] text-[hsl(var(--brand-deep))] outline-none placeholder:text-[hsl(var(--brand-deep))]/45" />
            </label>
            <button type="submit" className="fm-btn fm-btn-primary h-[52px] shrink-0 rounded-[12px] px-5" data-testid="button-hero-search">
              <span className="hidden sm:inline">{L("بحث", "Search")}</span>
              <Arrow className="h-[18px] w-[18px] sm:hidden" aria-hidden="true" />
              <span className="sr-only sm:hidden">{L("بحث", "Search")}</span>
            </button>
          </form>
          {focus && q.trim().length >= 2 && <SearchSuggest q={q} onPick={() => setFocus(false)} className="absolute inset-x-0 top-[calc(100%+8px)]" />}
          </div>
          <div className="-mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px] text-white/60">
            <span>{L("الأكثر بحثًا:", "Popular:")}</span>
            {quick.map((k) => (
              <Link key={k} href={`/shop?search=${encodeURIComponent(k)}`} dir="ltr" data-testid={`link-hero-quick-${k.toLowerCase()}`}
                className="rounded-full border border-white/15 px-2.5 py-1 font-medium text-white/80 transition-colors hover:border-[hsl(var(--brand-mint))]/60 hover:text-white">{k}</Link>
            ))}
          </div>

          <div className="fm-hero-actions grid grid-cols-2 gap-2.5">
            <Link href="/shop" data-testid="link-hero-shop" className="fm-btn fm-btn-light min-h-12 min-w-0">
              <ShoppingCart className="h-[18px] w-[18px] shrink-0" />{t("hero.cta.shop")}
            </Link>
            <Link href="/maintenance" data-testid="link-hero-maintenance" className="fm-btn fm-btn-ghost-light min-h-12 min-w-0">
              <Wrench className="h-[18px] w-[18px] shrink-0" />{L("طلب صيانة", "Request maintenance")}
            </Link>
          </div>

          <ul className="flex gap-4 overflow-x-auto border-t border-white/10 pt-4 hide-scrollbar lg:flex-wrap" aria-label={L("لماذا مستقبل الطب", "Why Future Med")}>
            {facts.map((f) => (
              <li key={f.t} className="flex shrink-0 items-center gap-2 text-[12.5px] font-medium text-white/80">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-white/[.07] text-[hsl(var(--brand-mint))]"><f.icon className="h-[15px] w-[15px]" /></span>
                {f.t}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="fm-ticks fm-ticks-light absolute inset-x-0 bottom-0 opacity-40" aria-hidden="true" />
    </section>
  );
}
