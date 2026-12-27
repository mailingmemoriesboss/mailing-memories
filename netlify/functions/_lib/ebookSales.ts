import Stripe from "stripe";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { skus, master, singles, quote, accessFor } from "../../../shared/ebooks";
// R2 download assets are versioned separately; the existing r1 receipt/payment contract stays unchanged.
const checksums: Record<string,string> = {
  "the-long-friendship": "088e7bd559036f32797078281645a9b3c18f99c11612c472db9fe88ba0c82dd0",
  "growth-and-pride": "8ce0be42f6f5a7c26308b88f8665927e6d35023b1ed8d9e32833879e010e9aa5",
  "in-the-hard-season": "4a555d784ff18449645aae4a38527735b0f4fd3d8c85b4ca32869493136a12ac",
  "just-because": "e4b4a45d2896a266344aa3bd9bf7394152486e0ef20f406f1b41cc4fd9345591",
  "complete-collection": "b28945e01c4cbb16f06c93706df77caec793fc822e0df7ecddd52ddbec5aa662",
  "gratitude": "d9f609dcc32d1dfa65be2f7e5b919cbe02d05c992b8cadb1b36ad8d797af85f9"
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
async function entitled(stripe:Stripe, key:string) {
  const rows=await db("receipts?select=sku,payment_id,amount,credited&owner_hash=eq."+key);
  const eligible=await Promise.all(rows.map(async (r:any)=>{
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
  if(s.payment_status!=="paid")return;
  const meta=s.metadata || {}, sku=meta.sku, email=s.customer_details?.email || s.customer_email;
  const credited=meta.credited?meta.credited.split(","):[];
  if(!email || !skus.includes(sku) || meta.edition!=="r1" || s.mode!=="payment" ||
    s.currency!=="usd" || typeof s.payment_intent!=="string" || !s.livemode ||
    (meta.owner && owner(email)!==meta.owner) || (credited.length&&!meta.owner) ||
    s.amount_subtotal!==quote(sku,credited) || !s.amount_total ||
    !s.total_details || (meta.taxBehavior==="off"
      ? s.automatic_tax?.enabled!==false || s.total_details.amount_tax!==0
      : s.automatic_tax?.status!=="complete") ||
    s.total_details.amount_discount!==0 || (s.total_details.amount_shipping??0)!==0 ||
    s.amount_total!==s.amount_subtotal+(meta.taxBehavior==="exclusive"?s.total_details.amount_tax:0) ||
    !["off","inclusive","exclusive"].includes(meta.taxBehavior))throw Error("Invalid ebook payment");
  await db("receipts?on_conflict=session_id",{session_id:s.id,owner_hash:owner(email),sku,amount:s.amount_total,
    payment_id:s.payment_intent,credited});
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
    const {action,token,sku,email}=await req.json();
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
      const [file]=await db("files?select=payload&edition=eq."+sku+"-r2");
      const bytes=Buffer.from(file.payload,"base64");
      if(sha(bytes)!==checksums[sku])throw Error("File mismatch");
      return new Response(bytes,{headers:{...headers,"Content-Type":"application/zip","Content-Disposition":'attachment; filename="Mailing-Memories-'+sku+'.zip"'}});
    }
    if(action!=="checkout")return reply({},403);
    const amount=quote(sku,owned);
    if(!amount)return reply({owned,due:0});
    const [file]=await db("files?select=sha256&edition=eq."+sku+"-r2");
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
    const session=await stripe.checkout.sessions.create({mode:"payment",automatic_tax:{enabled:taxEnabled},line_items:[line],metadata,
      payment_intent_data:{metadata},customer_email:key?email.trim():undefined,
      success_url:origin+"/ebooks/thanks",cancel_url:origin+"/workbooks/"+sku});
    return reply({url:session.url});
  }catch{return reply({error:"Please try again or contact Mailing Memories."},503)}
}
