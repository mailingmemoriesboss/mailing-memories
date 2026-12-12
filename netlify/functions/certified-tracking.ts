import { normalizeCertifiedTracking } from "../../shared/certifiedMail";
import { readAdminSessionCookie, verifyAdminSessionToken } from "./_lib/adminAuth";
import { db, json } from "./_lib/durableOrders";

export default async (req: Request) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed." });
  const host = new URL(req.url).hostname;
  if (host !== "mailingmemories.com" && host !== "www.mailingmemories.com") {
    return json(403, { error: "Tracking writes are disabled on this preview." });
  }
  try {
    const secret = Netlify.env.get("ADMIN_SESSION_SECRET");
    if (!secret || !verifyAdminSessionToken(readAdminSessionCookie(req), secret)) {
      return json(401, { error: "Admin authentication required." });
    }
    const body = await req.json().catch(() => null);
    const id = body?.id;
    const input = body?.trackingNumber;
    const tracking = typeof input === "string" && input.length <= 64 ? normalizeCertifiedTracking(input) : null;
    if (typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) || !tracking) {
      return json(400, { error: "Enter the USPS article number from the mailing receipt." });
    }
    const rows = await db("?id=eq." + id +
      "&certified_mail=eq.true&paid_at=not.is.null&status=not.in.(pending_payment,draft,cancelled)&select=certified_tracking_number",
      "PATCH", { certified_tracking_number: tracking });
    if (rows[0]?.certified_tracking_number !== tracking) {
      return json(409, { error: "Tracking can only be saved for a paid Certified Mail order." });
    }
    return json(200, { trackingNumber: tracking });
  } catch {
    return json(503, { error: "Unable to save tracking right now." });
  }
};

export const config = { path: "/api/certified-tracking" };
