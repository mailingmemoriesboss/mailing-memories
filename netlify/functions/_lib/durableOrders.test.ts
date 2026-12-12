import { afterEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { confirmOrder, pendingOrder } from "./durableOrders";

const id = "12345678-1234-4123-8123-123456789abc";
const order = {
  message_text: "A message", sender_name: "Example Sender", sender_email: "sender@example.com",
  recipient_name: "Example Recipient", address_line1: "123 Example St", city: "Fargo",
  state_region: "nd", postal_code: "58102", return_name: "Example Sender",
  return_address_line1: "456 Example St", return_city: "Fargo", return_state: "nd",
  return_postal_code: "58102", country: "US",
};
const session = {
  id: "cs_test_example", mode: "payment", status: "complete", amount_subtotal: 1500,
  amount_total: 1500, currency: "usd", payment_status: "paid", payment_intent: "pi_example",
  client_reference_id: id, metadata: { orderId: id, orderFlow: "durable-v1" },
} as unknown as Stripe.Checkout.Session;

afterEach(() => vi.unstubAllGlobals());

function mockDb(rows: object[][]) {
  vi.stubGlobal("Netlify", { env: { get: (name: string) => name === "SUPABASE_URL" ? "https://example.invalid" : "fake-key" } });
  const mock = vi.fn();
  for (const row of rows) mock.mockResolvedValueOnce(new Response(JSON.stringify(row), { status: 200 }));
  vi.stubGlobal("fetch", mock);
  return mock;
}

describe("durable checkout", () => {
  it("stores valid details as pending and ignores untrusted status, amount and id", () => {
    expect(pendingOrder({ ...order, status: "paid", amount_cents: 1, id: "wrong" }, order.sender_email, id))
      .toMatchObject({ id, status: "pending_payment", amount_cents: 0, state_region: "ND" });
  });
  it.each([["portrait", "black"], ["landscape", "blue"]])(
    "stores %s and %s without changing the price", (orientation, ink) => {
      expect(pendingOrder({ ...order, card_orientation: orientation, card_ink_color: ink }, order.sender_email, id))
        .toMatchObject({ card_orientation: orientation, card_ink_color: ink, amount_cents: 0 });
    },
  );
  it("keeps older callers compatible and rejects unsupported or partial preferences", () => {
    const saved = pendingOrder(order, order.sender_email, id);
    expect(saved).not.toHaveProperty("card_orientation");
    expect(saved).not.toHaveProperty("card_ink_color");
    expect(() => pendingOrder({ ...order, card_orientation: "square", card_ink_color: "blue" }, order.sender_email, id)).toThrow();
    expect(() => pendingOrder({ ...order, card_orientation: "portrait", card_ink_color: "red" }, order.sender_email, id)).toThrow();
    expect(() => pendingOrder({ ...order, card_orientation: "portrait" }, order.sender_email, id)).toThrow();
  });
  it("rejects incomplete and mismatched contact data", () => {
    expect(() => pendingOrder({ ...order, message_text: "" }, order.sender_email, id)).toThrow();
    expect(() => pendingOrder(order, "other@example.com", id)).toThrow();
  });
  it("reconciles a saved Certified Mail card, keeping promotions and replay behavior", async () => {
    const configured = { ...session, amount_subtotal: 2000, amount_total: 1700, metadata: { orderId: id, orderFlow: "durable-v3" } };
    const row = { id, status: "pending_payment", stripe_checkout_session_id: session.id, message_text: "A card", certified_mail: true };
    mockDb([[row], [{ id }]]);
    await expect(confirmOrder(configured)).resolves.toEqual({ id, amountPaidCents: 1700 });
    const f = mockDb([[{ ...row, status: "mailed", paid_at: "2026-12-12", amount_cents: 1700 }]]);
    await expect(confirmOrder(configured)).resolves.toEqual({ id, amountPaidCents: 1700 });
    expect(f).toHaveBeenCalledTimes(1);
    mockDb([[{ ...row, certified_mail: false }]]);
    await expect(confirmOrder(configured)).rejects.toThrow("Payment is not verified");
    mockDb([[row]]);
    await expect(confirmOrder({ ...configured, amount_subtotal: 2500 })).rejects.toThrow("Payment is not verified");
  });
  it("rejects an invalid date", () => {
    expect(() => pendingOrder({ ...order, requested_ship_date: "2026-02-30" }, order.sender_email, id)).toThrow();
  });
  it("marks a linked pending order paid", async () => {
    const fetch = mockDb([[{ id, status: "pending_payment", stripe_checkout_session_id: session.id }], [{ id }]]);
    expect(await confirmOrder(session)).toEqual({ id, amountPaidCents: 1500 });
    const update = fetch.mock.calls[1];
    expect(update[0]).toContain("status=eq.pending_payment");
    expect(JSON.parse(update[1].body)).toMatchObject({ status: "paid", amount_cents: 1500 });
  });
  it("does not repeat updates or revert fulfilled orders on webhook replay", async () => {
    const fetch = mockDb([[{ id, status: "mailed", stripe_checkout_session_id: session.id, paid_at: "2026-11-25", amount_cents: 1500 }]]);
    await confirmOrder(session);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("handles concurrent confirmations without inserting another record", async () => {
    const pending = { id, status: "pending_payment", stripe_checkout_session_id: session.id };
    mockDb([[pending], [], [{ ...pending, paid_at: "2026-11-25", amount_cents: 1500 }]]);
    expect(await confirmOrder(session)).toEqual({ id, amountPaidCents: 1500 });
  });
  it("rejects an unpaid session or an unrelated payment", async () => {
    const fetch = mockDb([]);
    await expect(confirmOrder({ ...session, payment_status: "unpaid" })).rejects.toThrow();
    await expect(confirmOrder({ ...session, client_reference_id: "wrong" })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects a stored order linked to another session", async () => {
    mockDb([[{ id, status: "pending_payment", stripe_checkout_session_id: "cs_test_other" }]]);
    await expect(confirmOrder(session)).rejects.toThrow();
  });
  it("accepts a valid 100 percent discount", async () => {
    mockDb([[{ id, status: "pending_payment", stripe_checkout_session_id: session.id }], [{ id }]]);
    expect(await confirmOrder({ ...session, amount_total: 0, payment_status: "no_payment_required" })).toEqual({ id, amountPaidCents: 0 });
  });
});

describe("word-priced payment verification", () => {
  const pricedSession = { ...session, metadata: { ...session.metadata, orderFlow: "durable-v2" } };
  const row = { id, status: "pending_payment", stripe_checkout_session_id: session.id,
    message_text: Array(300).fill("word").join(" "), signature_name: "Sender" };

  it("verifies one $5 insert, including an eligible promotion", async () => {
    const fetch = mockDb([[row], [{ id }]]);
    await expect(confirmOrder({ ...pricedSession, amount_subtotal: 2000, amount_total: 1800 }))
      .resolves.toEqual({ id, amountPaidCents: 1800 });
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({ amount_cents: 1800 });
  });

  it("does not accept a $15 session for a $20 saved order", async () => {
    const fetch = mockDb([[row]]);
    await expect(confirmOrder(pricedSession)).rejects.toMatchObject({ status: 402 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
