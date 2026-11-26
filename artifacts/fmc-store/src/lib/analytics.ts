import { apiBase } from "@/lib/l";

const CONSENT_KEY = "fmc_analytics_consent"; // "granted" | "denied"
const VISITOR_KEY = "fmc_vid";
const SESSION_KEY = "fmc_sid";
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, "0")).join("");

export const consentState = () => localStorage.getItem(CONSENT_KEY);
export function setConsent(granted: boolean) {
  localStorage.setItem(CONSENT_KEY, granted ? "granted" : "denied");
  if (!granted) { localStorage.removeItem(VISITOR_KEY); sessionStorage.removeItem(SESSION_KEY); }
}
function ids() {
  let v = localStorage.getItem(VISITOR_KEY);
  if (!v) { v = randomId(); localStorage.setItem(VISITOR_KEY, v); }
  let s = sessionStorage.getItem(SESSION_KEY);
  if (!s) { s = randomId(); sessionStorage.setItem(SESSION_KEY, s); track("session_start"); }
  return { visitorId: v, sessionId: s };
}
const device = () => (window.innerWidth < 768 ? "mobile" : window.innerWidth < 1100 ? "tablet" : "desktop");

/** Sends nothing unless the visitor granted consent. Only whitelisted, non-personal fields are sent. */
export function track(name: string, extra: { productId?: number; categoryId?: number; searchText?: string } = {}) {
  if(window.location.pathname.includes("/admin/store-preview"))return;
  if (consentState() !== "granted") return;
  const { visitorId, sessionId } = ids();
  const url = new URL(window.location.href);
  const body = {
    consent: true, name, visitorId, sessionId, deviceCategory: device(),
    path: url.pathname.replace(apiBase, "") || "/",
    utmSource: url.searchParams.get("utm_source") ?? undefined,
    utmMedium: url.searchParams.get("utm_medium") ?? undefined,
    utmCampaign: url.searchParams.get("utm_campaign") ?? undefined,
    referrer: document.referrer && !document.referrer.startsWith(window.location.origin) ? document.referrer : undefined,
    ...extra,
  };
  void fetch(`${apiBase}/api/analytics/events`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(() => {});
}
