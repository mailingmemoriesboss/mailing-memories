/**
 * First-touch acquisition details for this browser tab. No IP address, message,
 * customer identity, full referrer URL or query string is retained.
 */
export type OrderAttribution = {
  source: string;
  medium: string;
  campaign: string;
  referrerHost: string;
  landingPath: string;
};
const KEY = "mailingMemoriesAcquisitionV1";
const clean = (s: string | null, max = 70) =>
  (s || "").toLowerCase().trim().replace(/[^a-z0-9._-]/g, "_").slice(0, max);

function classify(host: string): { source: string; medium: string } {
  if (!host) return { source: "direct_or_unknown", medium: "none" };
  if (/(^|\.)(google|bing|yahoo|duckduckgo|ecosia)\./.test(host))
    return { source: host.includes("google") ? "google" : host.split(".").slice(-2)[0], medium: "organic" };
  if (/(^|\.)(facebook|instagram|tiktok|pinterest|reddit|threads|youtube)\./.test(host) || host === "t.co")
    return { source: host === "t.co" ? "twitter" : host.split(".").slice(-2)[0], medium: "social" };
  return { source: host, medium: "referral" };
}

export function captureOrderAttribution(): OrderAttribution {
  const params = new URLSearchParams(window.location.search);
  let stored: OrderAttribution | undefined;
  try { stored = JSON.parse(sessionStorage.getItem(KEY) || "null") || undefined; } catch { /* storage disabled */ }
  if (stored && !params.has("utm_source")) return stored;

  let referrerHost = "";
  try {
    const host = new URL(document.referrer).hostname.toLowerCase().replace(/^www\./, "");
    if (host !== location.hostname.toLowerCase().replace(/^www\./, "")) referrerHost = host;
  } catch { /* direct traffic */ }

  const inferred = classify(referrerHost);
  const value: OrderAttribution = {
    source: clean(params.get("utm_source")) || inferred.source,
    medium: clean(params.get("utm_medium")) || inferred.medium,
    campaign: clean(params.get("utm_campaign")) || "none",
    referrerHost: clean(referrerHost) || "none",
    landingPath: window.location.pathname.slice(0, 120).replace(/[^a-zA-Z0-9/_-]/g, "") || "/",
  };
  try { sessionStorage.setItem(KEY, JSON.stringify(value)); } catch { /* optional */ }
  return value;
}

export function getOrderAttribution(): OrderAttribution {
  return captureOrderAttribution();
}
