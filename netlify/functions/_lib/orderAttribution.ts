/** Only allow short, non-identifying attribution tags into Stripe metadata. */
const clean = (input: unknown, maxLength: number) =>
  typeof input === "string"
    ? input.toLowerCase().trim().replace(/[^a-z0-9._/-]/g, "_").slice(0, maxLength)
    : "";

export function attributionMetadata(input: unknown): Record<string, string> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const a = input as Record<string, unknown>;
  if (![a.source, a.medium, a.campaign, a.landingPath].some((v) => typeof v === "string" && v.trim())) return {};
  const fields: [string, unknown, number][] = [
    ["acqSource", a.source, 80],
    ["acqMedium", a.medium, 60],
    ["acqCampaign", a.campaign, 80],
    ["acqReferrer", typeof a.referrerHost === "string" && /^[a-z0-9.-]{1,100}$/i.test(a.referrerHost) ? a.referrerHost : "none", 100],
    ["acqLanding", a.landingPath, 120],
  ];
  return Object.fromEntries(fields.map(([key, value, max]) => [key, clean(value, max)]).filter(([, value]) => value));
}
