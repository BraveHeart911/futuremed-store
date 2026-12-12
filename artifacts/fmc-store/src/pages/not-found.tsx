import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Compass, Search, ShoppingBag, Wrench } from "lucide-react";
import { useL } from "@/lib/l";
import { Ticks } from "@/components/store/kit";

/** Customer-facing 404: bilingual, on-brand, with the routes most visitors were looking for. */
export default function NotFound() {
  const L = useL();
  const [, setLocation] = useLocation();
  const [q, setQ] = useState("");
  const routes = [
    { href: "/shop", icon: ShoppingBag, t: L("تصفح المتجر", "Browse the shop") },
    { href: "/categories", icon: Compass, t: L("كل الفئات", "All categories") },
    { href: "/maintenance", icon: Wrench, t: L("طلب صيانة", "Request maintenance") },
  ];
  return (
    <section className="fm-container flex min-h-[60vh] flex-col items-center justify-center py-16 text-center" data-testid="page-not-found">
      <p className="fm-num text-[4.5rem] font-semibold leading-none text-primary/20 md:text-[6rem]" dir="ltr">404</p>
      <Ticks className="mx-auto mt-2 w-40" />
      <h1 className="mt-6 font-display text-2xl font-bold md:text-3xl">{L("لم نعثر على هذه الصفحة", "We couldn't find this page")}</h1>
      <p className="mt-3 max-w-md text-[15px] leading-7 text-muted-foreground">
        {L("ربما نُقل الرابط أو لم يعد متاحًا. جرّب البحث عن القطعة، أو انتقل إلى إحدى الصفحات التالية.",
          "The link may have moved or is no longer available. Try searching for the part, or go to one of these pages.")}
      </p>
      <form onSubmit={(e) => { e.preventDefault(); const t = q.trim(); setLocation(t ? `/shop?search=${encodeURIComponent(t)}` : "/shop"); }} role="search" className="mt-6 flex w-full max-w-md gap-2">
        <label className="relative flex-1">
          <span className="sr-only">{L("بحث", "Search")}</span>
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} className="fm-input ps-10" placeholder={L("ابحث عن منتج…", "Search products…")} data-testid="input-404-search" />
        </label>
        <button className="fm-btn fm-btn-primary" type="submit">{L("بحث", "Search")}</button>
      </form>
      <ul className="mt-8 grid w-full max-w-lg grid-cols-3 gap-2.5">
        {routes.map((r) => (
          <li key={r.href}>
            <Link href={r.href} className="flex h-full flex-col items-center gap-2 rounded-2xl border bg-white p-4 text-[13px] font-semibold transition-colors hover:border-primary/40 hover:text-primary">
              <r.icon className="h-5 w-5 text-primary" />{r.t}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
