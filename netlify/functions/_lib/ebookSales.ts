import Stripe from "stripe";
import { promotionDiscount, InvalidPromotionCode } from "./promotionDiscount";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { skus, master, singles, quote, accessFor } from "../../../shared/ebooks";
// R4 download assets are versioned separately; the existing r1 receipt/payment contract stays unchanged.
const checksums: Record<string,string> = {
  "the-long-friendship": "d9de14f2f5465b339fb1bfbc6929828bf2ac2897aa2bdfa157dd17e296bc239d",
  "growth-and-pride": "bbb923e6900e3ac0859fe20e5f9f4114b2108c898641b690ca9e565f5c5aba3d",
  "in-the-hard-season": "934380e25e8546a59e86b3e09e061fe9fcec918fc8c18d787dc01b6094c6b801",
  "just-because": "b20e6d908ce8362694d8085e24d03e2d9d8355bc522082f2b7484556ba717e6b",
  "complete-collection": "ab99f4b41f74d3a1a85c498e2afbadd9cc4c253a40f700af88bdc470f42e986c",
  "gratitude": "ee9766e0f45c9804ab967240a20d6b6f996998cc9804f2c5984aab1153815bd6"
};
const env = (key:string) => Netlify.env.get(key) || "";
const sha = (v:string | Buffer) => createHash("sha256").update(v).digest("hex");
const owner = (email:string) => sha(email.trim().toLowerCase());
const origin = "https://mailingmemories.com";
const priceId = (id:string) => env("EBOOK_PRICE_"+id.toUpperCase().replaceAll("-","_"));
export const ready = () => env("EBOOK_SALES_ENABLED")==="true" &&
  ["STRIPE_SECRET_KEY","STRIPE_WEBHOOK_SECRET","SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY","RESEND_API_KEY","ORDER_EMAIL_FROM"].every(k=>!!env(k)) &&
  skus.every(id=>priceId(id).startsWith("price_"));
async function db(path:string, body?:object, method=body?"POST":"GET") {
  const key=env("SUPABASE_SERVICE_ROLE_KEY");
  const res=await fetch(env("SUPABASE_URL").replace(/\/$/,"")+"/rest/v1/mm_ebook_"+path,{
    method,headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"resolution=ignore-duplicates,return=minimal"},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(8000)
  });
  if(!res.ok) throw Error("Book storage unavailable");
  return method==="GET"?await res.json():null;
}
async function sendAccess(email:string,receipt?:string) {
  const key=owner(email);
  if (!receipt) {
    const since=encodeURIComponent(new Date(Date.now()-120000).toISOString());
    if ((await db("access?select=token_hash&owner_hash=eq."+key+"&requested_at=gt."+since+"&limit=1")).length) return;
    if (!(await db("receipts?select=sku&owner_hash=eq."+key+"&limit=1")).length) return;
  }
  const token=receipt?createHmac("sha256",env("SUPABASE_SERVICE_ROLE_KEY")).update("mm-ebook-access:"+receipt).digest("hex"):randomBytes(32).toString("hex");
  await db("access?on_conflict=token_hash",{owner_hash:key,token_hash:sha(token),expires_at:new Date(Date.now()+7*86400000).toISOString()});
  const res=await fetch("https://api.resend.com/emails",{method:"POST",
    headers:{...(receipt?{"Idempotency-Key":"ebook-"+receipt}:{}),Authorization:"Bearer "+env("RESEND_API_KEY"),"Content-Type":"application/json"},
    body:JSON.stringify({from:env("ORDER_EMAIL_FROM"),to:[email],subject:"Your Mailing Memories ebooks",
      text:"Open your private bookshelf to download your ebooks and printable pages.\n\n"+origin+"/ebooks/library#"+token+"\n\nThis private link expires in seven days. Keep it to yourself. You can request another at "+origin+"/ebooks/library.\n\nEach ZIP contains two PDFs for personal use. For help, email mailingmemoriesboss@gmail.com."}),
    signal:AbortSignal.timeout(6500)});
  if(!res.ok) throw Error("Book email unavailable");
}
// Stripe's authenticated, completed Checkout Session is the source of truth
// for both paid and complimentary orders. Free orders have no PaymentIntent.
export function validateBookReceipt(s:Stripe.Checkout.Session) {
  const meta=s.metadata || {}, sku=meta.sku, email=s.customer_details?.email || s.customer_email;
  const credited=meta.credited?meta.credited.split(","):[];
  const detail=s.total_details, subtotal=s.amount_subtotal, total=s.amount_total;
  // Stripe can mark a fully discounted Checkout as paid even without a PaymentIntent.
  // Only accept that shape for a zero total with a full discount and no intent below.
  const free=total===0 && (s.payment_status==="paid" || s.payment_status==="no_payment_required");
  if(!email || !skus.includes(sku) || meta.orderFlow!=="ebook-r1" || meta.edition!=="r1" ||
    s.mode!=="payment" || s.status!=="complete" || s.currency!=="usd" || !s.livemode ||
    (meta.owner && owner(email)!==meta.owner) || (credited.length&&!meta.owner) ||
    credited.some(id=>!singles.includes(id)) || new Set(credited).size!==credited.length ||
    (credited.length>0 && sku!==master) ||
    subtotal===null || total===null || subtotal<=0 || subtotal!==quote(sku,credited) ||
    !detail || !Number.isSafeInteger(detail.amount_discount) || detail.amount_discount<0 || detail.amount_discount>subtotal ||
    !Number.isSafeInteger(detail.amount_tax) || detail.amount_tax<0 || (detail.amount_shipping??0)!==0 ||
    !["off","inclusive","exclusive"].includes(meta.taxBehavior) ||
    (meta.taxBehavior==="off" ? s.automatic_tax?.enabled!==false || detail.amount_tax!==0 : s.automatic_tax?.status!=="complete") ||
    total!==subtotal-detail.amount_discount+(meta.taxBehavior==="exclusive"?detail.amount_tax:0) ||
    (free ? total!==0 || detail.amount_discount!==subtotal || s.payment_intent!==null
      : s.payment_status!=="paid" || total<=0 || typeof s.payment_intent!=="string" || !s.payment_intent.startsWith("pi_")))
    throw Error("Invalid ebook payment");
  return {session_id:s.id,owner_hash:owner(email),sku,amount:total,
    payment_id:free?s.id:s.payment_intent as string,credited,email};
}
async function entitled(stripe:Stripe, key:string) {
  const rows=await db("receipts?select=session_id,sku,payment_id,amount,credited&owner_hash=eq."+key);
  const eligible=await Promise.all(rows.map(async (r:any)=>{
    if(r.amount===0 && r.payment_id===r.session_id && r.session_id.startsWith("cs_live_")){
      const s=await stripe.checkout.sessions.retrieve(r.session_id);
      let receipt;
      try { receipt=validateBookReceipt(s); } catch { return null; }
      return receipt.amount===0 && receipt.session_id===r.session_id && receipt.owner_hash===key &&
        receipt.sku===r.sku && receipt.payment_id===r.payment_id &&
        JSON.stringify(receipt.credited)===JSON.stringify(r.credited) ? r : null;
    }
    if(r.amount<=0 || !r.payment_id.startsWith("pi_"))return null;
    const pi=await stripe.paymentIntents.retrieve(r.payment_id,{expand:["latest_charge"]});
    const c=pi.latest_charge as Stripe.Charge;
    return pi.status==="succeeded" && pi.currency==="usd" && pi.amount_received===r.amount &&
      c && c.paid && !c.disputed && !c.refunded && c.amount_refunded===0 ? r : null;
  }));
  const ids=eligible.filter(r=>r&&singles.includes(r.sku)).map(r=>r.sku);
  if(eligible.some(r=>r?.sku===master && r.credited.every((id:string)=>ids.includes(id))))ids.push(master);
  return accessFor(ids);
}
export async function fulfillBook(s:Stripe.Checkout.Session) {
  if(s.payment_status==="unpaid")return;
  const {email,...receipt}=validateBookReceipt(s);
  await db("receipts?on_conflict=session_id",receipt);
  const path="receipts?session_id=eq."+encodeURIComponent(s.id);
  const [row]=await db(path+"&select=delivered_at");
  if(!row)throw Error("Receipt unavailable");
  if(row.delivered_at)return;
  await sendAccess(email,s.id);
  await db(path,{delivered_at:new Date().toISOString()},"PATCH");
}
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const reply=(body:object,status=200)=>Response.json(body,{status,headers});
export async function handleBook(req:Request){
  if(req.method==="GET")return reply({enabled:new URL(req.url).origin===origin && ready()});
  if(req.method!=="POST" || !ready() || new URL(req.url).origin!==origin || req.headers.get("origin")!==origin ||
    !req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Unavailable"},403);
  try{
    const {action,token,sku,email,promotionCode}=await req.json();
    if(action==="recover"){
      if(typeof email==="string" && email.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))await sendAccess(email);
      return reply({ok:true});
    }
    const stripe=new Stripe(env("STRIPE_SECRET_KEY"));
    let owned:string[]=[],key="";
    if(token){
      if(typeof token!=="string" || !/^[a-f0-9]{64}$/.test(token))return reply({},401);
      const [row]=await db("access?select=owner_hash&token_hash=eq."+sha(token)+"&expires_at=gt."+encodeURIComponent(new Date().toISOString()));
      if(!row)return reply({},401);
      key=row.owner_hash;
      owned=await entitled(stripe,key);
    }
    if(action==="library"&&key)return reply({owned,due:quote(master,owned)});
    if(!skus.includes(sku))return reply({},400);
    if(action==="download" && owned.includes(sku)){
      const [file]=await db("files?select=payload&edition=eq."+sku+"-r4");
      const bytes=Buffer.from(file.payload,"base64");
      if(sha(bytes)!==checksums[sku])throw Error("File mismatch");
      return new Response(bytes,{headers:{...headers,"Content-Type":"application/zip","Content-Disposition":'attachment; filename="Mailing-Memories-'+sku+'.zip"'}});
    }
    if(action!=="checkout")return reply({},403);
    const amount=quote(sku,owned);
    if(!amount)return reply({owned,due:0});
    const [file]=await db("files?select=sha256&edition=eq."+sku+"-r4");
    if(file?.sha256!==checksums[sku])throw Error("Missing edition");
    const price=await stripe.prices.retrieve(priceId(sku));
    if(!price.active || price.currency!=="usd" || price.type!=="one_time" || price.unit_amount!==quote(sku,[]))throw Error("Price mismatch");
    const credited=sku===master?singles.filter(id=>owned.includes(id)):[];
    if(key && (typeof email!=="string" || owner(email)!==key))return reply({},422);
    const taxEnabled=env("EBOOK_AUTOMATIC_TAX")==="true";
    const behavior=taxEnabled?price.tax_behavior:"off";
    if(behavior!=="off" && behavior!=="exclusive" && behavior!=="inclusive")throw Error("Missing price tax behavior");
    const metadata={taxBehavior:behavior,orderFlow:"ebook-r1",edition:"r1",sku,owner:key,credited:credited.join(",")};
    const line=credited.length?{price_data:{...(behavior==="off"?{}:{tax_behavior:behavior}),currency:"usd",product:price.product as string,unit_amount:amount},quantity:1}:{price:price.id,quantity:1};
    const discount=await promotionDiscount(stripe,promotionCode);
    const session=await stripe.checkout.sessions.create({mode:"payment",...discount,automatic_tax:{enabled:taxEnabled},line_items:[line],metadata,
      payment_intent_data:{metadata},customer_email:key?email.trim():undefined,
      success_url:origin+"/ebooks/thanks",cancel_url:origin+"/workbooks/"+sku});
    return reply({url:session.url});
  }catch(error){if(error instanceof InvalidPromotionCode)return reply({error:error.message},400);return reply({error:"Please try again or contact Mailing Memories."},503)}
}
