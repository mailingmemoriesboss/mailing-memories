import {ready, origin, db, deliver} from "./_lib/letters.mjs";
import {ideas} from "./_lib/ideas.mjs";
// Tuesday 15 UTC, six small batches. A bounded job leaves headroom for receipts.
export const config={schedule:"*/10 15 * * 2"};
export default async function handler(req,context){
  const now=new Date();
  if(!ready(context)||now.getUTCDay()!==2||now.getUTCHours()!==15)return;
  const day=now.toISOString().slice(0,10);
  const eligible="confirmed_at=lt."+day+"T15:00:00Z&stopped_at=is.null&or=(last_issue.is.null,last_issue.lt."+day+")";
  await db("mm_letter_list?confirmed_at=is.null&requested_at=lt."+new Date(+now-8*86400000).toISOString(),"DELETE");
  await db("mm_letter_list?stopped_at=lt."+new Date(+now-31*86400000).toISOString(),"DELETE");
  const rows=await db("mm_letter_list?"+eligible+"&select=id&order=last_issue.asc.nullsfirst,confirmed_at.asc&limit=8");
  for(const row of rows){
    const path="mm_letter_list?id=eq."+row.id+"&"+eligible;
    const [sub]=await db(path+"&select=email,stop_token,issue_count");
    if(!sub) continue;
    const [subject,idea,line]=ideas[sub.issue_count%ideas.length];
    try {
      await deliver(sub.email,"weekly-"+day+"-"+row.id,subject,
        [idea,"You could start with…","“"+line+"”","Mason"],"Unsubscribe from weekly ideas",
        origin+"/.netlify/functions/stop-letters?t="+sub.stop_token,true);
      await db(path,"PATCH",{last_issue:day,issue_count:sub.issue_count+1});
    }catch{
      console.error("Weekly letter not recorded. Check provider and retry with the same idempotency key.");
    }
    await new Promise(resolve=>setTimeout(resolve,620));
  }
}
