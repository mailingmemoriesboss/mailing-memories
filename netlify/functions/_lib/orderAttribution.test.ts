import { describe, expect, it } from "vitest";
import { attributionMetadata } from "./orderAttribution";

describe("Stripe order source metadata", () => {
  it("keeps only the five expected, bounded fields", () => {
    const data = attributionMetadata({ source: "Facebook", medium: "Social", campaign: "Winter", referrerHost: "l.facebook.com", landingPath: "/", customerEmail: "private@example.com" });
    expect(data).toEqual({ acqSource: "facebook", acqMedium: "social", acqCampaign: "winter", acqReferrer: "l.facebook.com", acqLanding: "/" });
    expect(JSON.stringify(data)).not.toContain("private@example.com");
  });
  it("ignores absent or malformed optional metadata", () => {
    expect(attributionMetadata(null)).toEqual({});
    expect(attributionMetadata("not an object")).toEqual({});
    expect(attributionMetadata({ source: 13, medium: {} })).toEqual({});
  });
  it("strips private URL and punctuation and limits lengths", () => {
    const data = attributionMetadata({ source: "a".repeat(999), referrerHost: "https://site.com/path?email=x@y.com" });
    expect(data.acqSource.length).toBe(80);
    expect(data.acqReferrer).toBe("none");
    expect(data.acqReferrer).not.toContain("@");
    expect(data.acqReferrer).not.toContain("?");
  });
});
