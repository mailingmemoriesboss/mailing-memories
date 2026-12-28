import type Stripe from "stripe";

// Only the owner's two current promotions are accepted on the website.
// IDs are not customer-facing codes; Stripe validates the customer-entered code.
const allowed = new Set(["promo_1UrU3eCNWxRiI3jgGF3eqKIQ","promo_1UrU3fCNWxRiI3jgGzCbJBid"]);
export class InvalidPromotionCode extends Error {
  constructor(){super("That promotion code is not available. Check the code or remove it to continue.");}
}
export async function promotionDiscount(stripe:Stripe, input:unknown) {
  if(input===undefined || input===null || (typeof input==="string" && !input.trim()))return {};
  if(typeof input!=="string" || !/^[A-Za-z0-9-]{1,64}$/.test(input.trim()))throw new InvalidPromotionCode();
  const result=await stripe.promotionCodes.list({code:input.trim(),active:true,limit:10});
  const match=result.data.find(p=>allowed.has(p.id) && p.active && p.code.toLowerCase()===input.trim().toLowerCase());
  if(!match)throw new InvalidPromotionCode();
  return {discounts:[{promotion_code:match.id}]};
}
