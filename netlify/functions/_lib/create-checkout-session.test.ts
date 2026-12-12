import { afterEach, describe, expect, it, vi } from "vitest";
import createCheckout from "../create-checkout-session";

const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("stripe", () => ({
  default: class { checkout = { sessions: { create: mocks.create } }; },
}));

const email = "example@example.com";
const order = {
  sender_name: "Sender", sender_email: email, recipient_name: "Recipient", address_line1: "1 Example Street",
  city: "Fargo", state_region: "ND", postal_code: "58102", return_name: "Sender",
  return_address_line1: "2 Example Street", return_city: "Fargo", return_state: "ND",
  return_postal_code: "58102", signature_name: "Sender", card_orientation: "portrait", card_ink_color: "black",
};
const request = (count: number, quotedSubtotal: number, host = "mailingmemories.com", certified?: unknown) =>
  new Request(`https://${host}/api/create-checkout-session`, {
    method: "POST", body: JSON.stringify({
      contactEmail: email, quotedSubtotal,
      order: { ...order, message_text: Array(count - 1).fill("word").join(" "), amount_cents: 1, certified_mail: certified },
    }),
  });

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("checkout entry point", () => {
  it.each([[300, 1500, 0], [301, 2000, 1], [500, 2000, 1], [501, 2500, 2]])(
    "charges the expected Stripe line items for %i words", async (words, subtotal, inserts) => {
      vi.stubGlobal("Netlify", { env: { get: (name: string) => name === "SUPABASE_URL" ? "https://example.invalid" : "test-config" } });
      const dbFetch = vi.fn(async (_url, init) => {
        const row = JSON.parse(init.body);
        return Response.json(init.method === "POST" ? [{ id: row.id }] : [row]);
      });
      vi.stubGlobal("fetch", dbFetch);
      mocks.create.mockResolvedValue({ id: "cs_test_example", url: "https://example.invalid/checkout" });
      expect((await createCheckout(request(words, subtotal))).status).toBe(200);
      const persisted = JSON.parse(dbFetch.mock.calls[0][1].body);
      expect(persisted).toMatchObject({ card_orientation: "portrait", card_ink_color: "black" });
      const params = mocks.create.mock.calls[0][0];
      expect(params.metadata).not.toHaveProperty("card_ink_color");
      expect(params.metadata).not.toHaveProperty("card_orientation");
      expect(params.line_items).toHaveLength(inserts ? 2 : 1);
      expect(params.line_items[0]).toMatchObject({ quantity: 1 });
      if (inserts) expect(params.line_items[1]).toMatchObject({ quantity: inserts, price_data: { unit_amount: 500 } });
      expect(params.metadata).toMatchObject({ orderFlow: "durable-v2" });
    },
  );

  it.each([[300, 2000, 0], [301, 2500, 1], [501, 3000, 2]])(
    "adds one $5 Certified Mail charge to a %i word card", async (words, subtotal, inserts) => {
      vi.stubGlobal("Netlify", { env: { get: (key: string) => key === "SUPABASE_URL" ? "https://example.invalid" : "test" } });
      const dbFetch = vi.fn(async (_url, init) => {
        const row = JSON.parse(init.body);
        return Response.json([row]);
      });
      vi.stubGlobal("fetch", dbFetch);
      mocks.create.mockResolvedValue({ id: "cs_test_example", url: "https://example.invalid/checkout" });
      expect((await createCheckout(request(words, subtotal, "mailingmemories.com", true))).status).toBe(200);
      expect(JSON.parse(dbFetch.mock.calls[0][1].body)).toMatchObject({ certified_mail: true });
      const params = mocks.create.mock.calls[0][0];
      const extras = params.line_items.slice(1);
      expect(extras.find((x: any) => x.price_data.product_data.name === "Handwritten folded insert")?.quantity ?? 0).toBe(inserts);
      expect(extras.filter((x: any) => x.price_data.product_data.name === "USPS Certified Mail"))
        .toEqual([{ quantity: 1, price_data: { currency: "usd", unit_amount: 500, product_data: { name: "USPS Certified Mail" } } }]);
      expect(params.metadata.orderFlow).toBe("durable-v3");
    },
  );
  it("rejects a second charge or an invalid multi-value option before saving", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect((await createCheckout(request(300, 2500, "mailingmemories.com", true))).status).toBe(409);
    expect((await createCheckout(request(300, 2500, "mailingmemories.com", [true,true]))).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("blocks a stale price or preview host before touching Stripe or order storage", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect((await createCheckout(request(301, 1500))).status).toBe(409);
    expect((await createCheckout(request(301, 2000, "preview.example.invalid"))).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
