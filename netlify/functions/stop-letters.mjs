import { ready, validStop, db } from "./_lib/letters.mjs";
const page=(title,content,status=200)=>new Response(
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' | Mailing Memories</title><body style="max-width:32rem;margin:12vh auto;padding:24px;font:18px/1.5 Georgia;color:#26473c;background:#fffaf0">Mailing Memories<h1>'+title+'</h1>'+content+'</body></html>',
  {status,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none';style-src 'unsafe-inline';form-action 'self'"}});
export default async function handler(req,context){
  const token=new URL(req.url).searchParams.get("t");
  if(!validStop(token))return page("Invalid link","Use the unsubscribe link in your most recent weekly email.",400);
  if(req.method==="GET") return page("Stop weekly letter ideas?",'<form method="post"><button style="font:inherit;padding:12px 20px;border:0;border-radius:8px;background:#26473c;color:white">Unsubscribe</button></form><p>This won’t affect your purchases.</p>');
  if(req.method!=="POST")return new Response(null,{status:405});
  try {
    if(!ready(context))throw new Error();
    await db("mm_letter_list?stop_token=eq."+token+"&stopped_at=is.null","PATCH",{stopped_at:new Date().toISOString(),confirmation_hash:null});
    return page("You’re unsubscribed","Weekly letter ideas have stopped for this subscription. Your purchases are unchanged.");
  }catch{return page("Please try again","We couldn’t save your request. Try again or email mailingmemoriesboss@gmail.com for help.",503)}
}
