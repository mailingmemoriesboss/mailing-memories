// From repo root: node --test tests/weekly-letters.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import list from "../netlify/functions/letter-list.mjs";
import stop from "../netlify/functions/stop-letters.mjs";
import send from "../netlify/functions/weekly-letters.mjs";
import {ideas} from "../netlify/functions/_lib/ideas.mjs";
import {origin} from "../netlify/functions/_lib/letters.mjs";
const signup={action:"request",email:" Reader@example.org ",consent:true,source:"home"};
const request=(data,base=origin)=>list(new Request(origin+"/letters",{method:"POST",headers:{"Content-Type":"application/json",Origin:base},body:JSON.stringify(data)}));
test("weekly flow without a live provider",async t=>{
  Object.assign(process.env,{SUPABASE_SERVICE_ROLE_KEY:"mock",SUPABASE_URL:"https://db.invalid",ORDER_EMAIL_FROM:"noreply@example.org",RESEND_API_KEY:"mock",CONTEXT:"deploy-preview"});
  let mail=[],hash,active=false,failure=false,issue=0,stopped=false;
  const token="abcdabcd-abcd-abcd-abcd-abcdabcdabcd";
  t.mock.method(globalThis,"fetch",async(url,{method,body,headers})=>{
    const data=body?JSON.parse(body):{};
    if(url==="https://api.resend.com/emails"){
      if(failure)return new Response(null,{status:500});
      mail.push({...data,key:headers["Idempotency-Key"]});
      return Response.json({id:"mock"});
    }
    assert.ok(url.startsWith("https://db.invalid/rest/v1/"));
    if(url.includes("mm_letter_request")){
      assert.equal(data.addr,"reader@example.org");
      if(hash)return Response.json("recent");
      hash=data.digest;return Response.json("send");
    }
    if(url.includes("mm_letter_confirm")){
      if(!hash||hash!==data.digest)return Response.json(false);
      active=true;return Response.json(true);
    }
    assert.ok(url.includes("mm_letter_list?"));
    if(method==="PATCH"){
      if(data.stopped_at){stopped=true;active=false;}
      if(data.confirmation_hash===null)hash=null;
      if(data.last_issue)issue=data.issue_count;
      return new Response(null,{status:204});
    }
    if(method==="DELETE")return new Response(null,{status:204});
    if(url.includes("select=stop_token&confirmation_hash=eq."))return Response.json([{stop_token:token}]);
    assert.match(url,/confirmed_at=lt.*stopped_at=is.null.*last_issue.lt/);
    return Response.json(active&&!issue?[{id:"abc",email:"reader@example.org",issue_count:issue,stop_token:token}]:[]);
  });
  assert.equal((await request(signup)).status,503);
  process.env.CONTEXT="production";
  for(const [data,code] of [[{...signup,consent:false},400],[{...signup,email:"bad"},400],[{...signup,company:"bot"},202]])assert.equal((await request(data)).status,code);
  assert.equal((await request(signup,"https://bad.invalid")).status,403);
  assert.equal(mail.length,0);
  failure=true;
  assert.equal((await request(signup)).status,503);assert.equal(hash,null);failure=false;
  for(let i=0;i<2;i++) assert.equal((await request(signup)).status,202);
  assert.equal(mail.length,1);assert.equal(active,false);
  const code=mail[0].text.match(/#confirm=([0-9a-f]{64})/)[1];
  assert.equal(createHash("sha256").update(code).digest("hex"),hash);
  assert.equal((await request({action:"confirm",token:"a".repeat(64)})).status,410);
  assert.equal((await list(new Request(origin+"/weekly#confirm="+code))).status,405);
  assert.equal(active,false);
  const result=await request({action:"confirm",token:code});
  assert.equal(result.headers.get("content-type"),"application/pdf");
  assert.equal(result.headers.get("X-Weekly-Stop"),token);
  const pdf=Buffer.from(await result.arrayBuffer());
  assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
  assert.equal(createHash("sha256").update(pdf).digest("hex"),"384f7f6e55f09b69d0cf5b5353e84d63655337a24305246e7dfba650e7337a6b");
  assert.ok(active);
  t.mock.timers.enable({apis:["Date"],now:Date.parse("2026-12-29T15:00:00Z")});
  await send();await send();
  assert.equal(mail.length,2);assert.equal(issue,1);assert.equal(mail[1].subject,ideas[0][0]);
  assert.match(mail[1].html,/PO Box 115/);
  assert.equal(mail[1].headers["List-Unsubscribe-Post"],"List-Unsubscribe=One-Click");
  const url=mail[1].headers["List-Unsubscribe"].slice(1,-1);
  assert.equal((await stop(new Request(url))).status,200);assert.equal(stopped,false);
  assert.equal((await stop(new Request(url,{method:"POST"}))).status,200);assert.equal(stopped,true);
  assert.equal((await request({action:"confirm",token:code})).status,410);
  issue=0;await send();assert.equal(mail.length,2);
});
test("a year of distinct ideas",()=>{
 assert.equal(ideas.length,52);
 for(let i=0;i<3;i++)assert.equal(new Set(ideas.map(a=>a[i])).size,52);
});
