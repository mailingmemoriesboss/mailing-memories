import { afterEach, describe, expect, it, vi } from "vitest";
import track from "../certified-tracking";
import { createAdminSessionToken } from "./adminAuth";

const id = "12345678-1234-4123-8123-123456789abc";
const formatted = "9407 3000 0000 0000 0000 00";
const digits = "9407300000000000000000";
const secret = "local-test-secret";
const request = (trackingNumber: unknown, auth = true, host = "mailingmemories.com") =>
  new Request("https://" + host + "/api/certified-tracking", {
    method: "POST",
    headers: auth ? { cookie: "mm_admin_session=" + createAdminSessionToken(secret) } : {},
    body: JSON.stringify({ id, trackingNumber }),
  });
afterEach(() => vi.unstubAllGlobals());

function stubEnv() {
  vi.stubGlobal("Netlify", { env: { get: (key: string) => key === "SUPABASE_URL" ? "https://example.invalid" : secret } });
}

describe("Certified Mail fulfillment", () => {
  it("cleans the article number and saves it only to a selected, paid order", async () => {
    stubEnv();
    const fetch = vi.fn().mockResolvedValue(Response.json([{ certified_tracking_number: digits }]));
    vi.stubGlobal("fetch", fetch);
    expect(await (await track(request(formatted))).json()).toEqual({ trackingNumber: digits });
    expect(fetch.mock.calls[0][0]).toContain("certified_mail=eq.true&paid_at=not.is.null");
    expect(fetch.mock.calls[0][0]).toContain("status=not.in.(pending_payment,draft,cancelled)");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ certified_tracking_number: digits });
  });
  it("blocks unauthorized, preview, malformed or ineligible updates", async () => {
    stubEnv();
    const fetch = vi.fn().mockResolvedValue(Response.json([]));
    vi.stubGlobal("fetch", fetch);
    expect((await track(request(formatted, false))).status).toBe(401);
    expect((await track(request(formatted, true, "preview.example.invalid"))).status).toBe(403);
    expect((await track(request("not-a-number"))).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
    expect((await track(request(formatted))).status).toBe(409);
  });
});
