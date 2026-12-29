import { randomBytes, createHash } from "node:crypto";
import sampler from "./_lib/sampler.mjs";
import { origin, ready, db, deliver } from "./_lib/letters.mjs";
const hash = value=>createHash("sha256").update(value).digest("hex");
const headers={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex","Referrer-Policy":"no-referrer"};
const status=code=>new Response(null,{status:code,headers});
export const config={rateLimit:{action:"rate_limit",aggregateBy:["ip","domain"],windowSize:60,windowLimit:8}};
export default async function handler(req,context) {
  if(req.method!=="POST")return status(405);
  if(!ready(context))return status(503);
  const source=req.headers.get("origin");
  if(![origin,"https://www.mailingmemories.com"].includes(source) || !req.headers.get("content-type")?.startsWith("application/json")) return status(403);
  const body=await req.text();
  if(body.length>1024)return status(413);
  let data;
  try {data=JSON.parse(body)} catch{return status(400)}
  try {
    if(data?.action==="confirm"){
      if(typeof data.token!=="string" || !/^[a-f0-9]{64}$/.test(data.token))return status(400);
      const file="Mailing-Memories-Free-Sample-Pack.pdf";
      const pdf=Buffer.from(sampler,"base64");
      if(pdf.subarray(0,5).toString()!=="%PDF-")return status(503);
      const digest=hash(data.token);
      if(!await db("rpc/mm_letter_confirm","POST",{digest}))return status(410);
      // Let readers opt out from the download page without waiting for Tuesday.
      const [row]=await db("mm_letter_list?select=stop_token&confirmation_hash=eq."+digest+"&stopped_at=is.null&limit=1").catch(()=>[]);
      const preference=row?.stop_token?{"X-Weekly-Stop":row.stop_token}:{};
      return new Response(pdf,{headers:{...headers,...preference,"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="'+file+'"'}});
    }
    if(data?.action!=="request"||data.consent!==true||typeof data.email!=="string")return status(400);
    if(data.company)return status(202);
    const email=data.email.trim().toLowerCase();
    if(email.length>254||!/^[-a-z0-9._+%']{1,64}@[a-z0-9.-]+\.[a-z]{2,63}$/.test(email)||email.includes(".."))return status(400);
    const token=randomBytes(32).toString("hex"),digest=hash(token);
    const origin_tag=["home","ebooks"].includes(data.source)?data.source:"weekly";
    const result=await db("rpc/mm_letter_request","POST",{addr:email,origin_tag,digest});
    if(result==="recent")return status(202);
    if(result==="capacity")return status(409);
    if(result==="full")return status(429);
    if(result!=="send")return status(503);
    try {
      await deliver(email,"confirm-"+digest,"Confirm your email to get your 10 free writing cards",[
        "Hi there,",
        "Your ten cards are ready. Open the link below, then tap “Confirm & get my cards” to join the weekly list and download your PDF.",
        "Every Tuesday I’ll send you one person to think of, something to write about and a first line you can borrow. You can unsubscribe anytime.",
        "The link works for seven days. If you’re already on the list, you’ll still get just one note a week.",
        "Mason"
      ],"Open my confirmation page",origin+"/weekly#confirm="+token);
    }catch(error){
      await db("mm_letter_list?confirmation_hash=eq."+digest,"PATCH",{confirmation_hash:null});
      throw error;
    }
    return status(202);
  }catch(error){
    console.error("Letter list request failed", data?.action==="confirm"?"confirm":"request", /^Subscriber storage [0-9]{3}$/.test(error.message)?error.message:"delivery or availability");
    return status(503);
  }
}
