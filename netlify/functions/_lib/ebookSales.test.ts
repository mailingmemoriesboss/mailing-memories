import { describe, expect, it } from "vitest";
import type Stripe from "stripe";
import { validateBookReceipt } from "./ebookSales";
import { quote, skus } from "../../../shared/ebooks";
import { createHash } from "node:crypto";
const email="qa@example.test", owner=createHash("sha256").update(email).digest("hex");
function session(sku:string, percent=0, credited:string[]=[]): Stripe.Checkout.Session {
  const subtotal=quote(sku,credited), discount=Math.round(subtotal*percent/100);
  return { id:"cs_live_qa", livemode:true, mode:"payment", status:"complete", currency:"usd",
    payment_status:percent===100?"no_payment_required":"paid", payment_intent:percent===100?null:"pi_qa",
    amount_subtotal:subtotal, amount_total:subtotal-discount, automatic_tax:{enabled:false},
    total_details:{amount_discount:discount,amount_tax:0,amount_shipping:0}, customer_details:{email},
    metadata:{orderFlow:"ebook-r1",edition:"r1",taxBehavior:"off",sku,owner:credited.length?owner:"",credited:credited.join(",")}
  } as unknown as Stripe.Checkout.Session;
}
describe("ebook promotional checkout receipts",()=>{
  for(const sku of skus)for(const percent of [0,50,100])it(sku+" "+percent+" percent",()=>{
    const s=session(sku,percent), r=validateBookReceipt(s);
    expect(r.amount).toBe(s.amount_total);
    expect(r.payment_id).toBe(percent===100?s.id:s.payment_intent);
    expect(r.owner_hash).toBe(owner);
  });
  for(const sku of skus)it(sku+" accepts a paid zero-total session with no intent",()=>{
    const s=session(sku,100);
    s.payment_status="paid";
    expect(validateBookReceipt(s)).toMatchObject({amount:0,payment_id:s.id,owner_hash:owner,sku});
  });
  it("rejects paid zero totals without a full discount, unexpected intents and missing paid intents",()=>{
    const s=session("gratitude",100);
    s.payment_status="paid";
    for(const invalid of [
      {...s,payment_intent:"pi_wrong"},
      {...s,total_details:{...s.total_details!,amount_discount:0}},
      {...session("gratitude",50),payment_intent:null},
      {...session("gratitude",50),payment_status:"no_payment_required"},
    ])expect(()=>validateBookReceipt(invalid as Stripe.Checkout.Session)).toThrow();
  });
  it("preserves ownership credits before applying a discount",()=>{
    const r=validateBookReceipt(session("complete-collection",50,["gratitude"]));
    expect(r.amount).toBe(999); expect(r.credited).toEqual(["gratitude"]);
  });
  it("rejects unpaid, incomplete, test-mode, spoofed, and inconsistent sessions",()=>{
    const s=session("gratitude",100);
    for(const invalid of [
      {...s,status:"open"},{...s,livemode:false},{...s,payment_status:"unpaid"},
      {...s,payment_intent:"pi_wrong"},{...s,amount_total:1},
      {...s,total_details:{...s.total_details!,amount_discount:1}},
      {...s,metadata:{...s.metadata,owner:"wrong"}},
      {...s,metadata:{...s.metadata,orderFlow:"wrong"}},
      {...s,total_details:{...s.total_details!,amount_shipping:1}},
    ])expect(()=>validateBookReceipt(invalid as Stripe.Checkout.Session)).toThrow();
  });
});
