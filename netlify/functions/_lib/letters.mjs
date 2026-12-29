export const origin = "https://mailingmemories.com";
export const validStop = value => typeof value === "string" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
export const ready = context => (context?.deploy?.context ?? process.env.CONTEXT) === "production" &&
  ["SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY","RESEND_API_KEY","ORDER_EMAIL_FROM"].every(k => process.env[k]);
export async function db(path, method="GET", data) {
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const response=await fetch(process.env.SUPABASE_URL.replace(/\/$/,"")+"/rest/v1/"+path,{
    method, signal:AbortSignal.timeout(5000),
    headers:{apikey:key,...(key.startsWith("sb_secret_")?{}:{Authorization:"Bearer "+key}),"Content-Type":"application/json"},
    body:data===undefined?undefined:JSON.stringify(data)
  });
  if(!response.ok) throw new Error("Subscriber storage "+response.status);
  const result=await response.text();
  return result?JSON.parse(result):null;
}
const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
export async function deliver(email, key, subject, paragraphs, label, url, unsubscribe=false) {
  const address="Mailing Memories · PO Box 115, Davenport, ND 58021";
  const footer=unsubscribe?"You signed up for weekly letter ideas from Mailing Memories.":"If you didn’t ask for this, ignore this message. You won’t be added.";
  const link='<a href="'+escape(url)+'" style="'+(unsubscribe?'color:#26473c;text-decoration:underline':'display:inline-block;padding:14px 22px;background:#26473c;color:white;border-radius:8px;text-decoration:none')+'">'+escape(label)+'</a>';
  const html='<div style="margin:auto;max-width:520px;background:#fffaf0;padding:28px;color:#342f29;font:18px/1.55 Georgia,serif"><div style="font:600 12px Arial;letter-spacing:2px;color:#735131">MAILING MEMORIES</div>'+
    paragraphs.map(p=>'<p>'+escape(p)+'</p>').join("")+
    (unsubscribe?"":"<p>"+link+"</p>")+
    '<div style="border-top:1px solid #d4c9b6;padding-top:16px;font:14px/1.6 Arial;color:#615749">'+footer+'<br>'+(unsubscribe?link+'<br>':"")+address+'</div></div>';
  const headers=unsubscribe?{"List-Unsubscribe":"<"+url+">","List-Unsubscribe-Post":"List-Unsubscribe=One-Click"}:undefined;
  const response=await fetch("https://api.resend.com/emails",{
    method:"POST",signal:AbortSignal.timeout(6000),
    headers:{Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json","Idempotency-Key":key},
    body:JSON.stringify({from:process.env.ORDER_EMAIL_FROM,to:[email],reply_to:"mailingmemoriesboss@gmail.com",subject,
      text:[...paragraphs, label+"\n"+url, footer,address].join("\n\n"),html,headers})
  });
  if(!response.ok)throw new Error("Letter delivery "+response.status);
}
