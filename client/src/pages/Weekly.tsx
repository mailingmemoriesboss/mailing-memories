import { useEffect, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { PageShell } from "@/components/Layout";
import "./weekly.css";

const track = (event:string, placement:string) => {
  (window as Window & {gtag?:(...args:unknown[])=>void}).gtag?.("event",event,{placement});
};

export function WeeklyOffer({source}:{source:"home"|"ebooks"|"weekly"}) {
  const [token,setToken]=useState(()=>source==="weekly" ? new URLSearchParams(window.location.hash.slice(1)).get("confirm") : null);
  const [stop,setStop]=useState("");
  useEffect(()=>{
    if(source!=="weekly")return;
    const update=()=>{
      setToken(new URLSearchParams(window.location.hash.slice(1)).get("confirm"));
      setState("idle");setPdf("");setError("");setStop("");
    };
    window.addEventListener("hashchange",update);
    return ()=>window.removeEventListener("hashchange",update);
  },[source]);
  const [pdf,setPdf]=useState("");
  const [state,setState]=useState<"idle"|"busy"|"sent"|"ready">("idle");
  const [error,setError]=useState("");
  useEffect(()=>()=>{if(pdf) URL.revokeObjectURL(pdf)},[pdf]);

  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(state==="busy")return;
    const form=new FormData(e.currentTarget);
    setError("");setState("busy");
    try {
      const data=token ? {action:"confirm",token} : {action:"request",source,email:form.get("email"),company:form.get("company"),consent:true};
      const res=await fetch("/.netlify/functions/letter-list",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
      if(!res.ok){
        setState("idle");
        if(token&&(res.status===410||res.status===400)){
          window.history.replaceState(null,"","/weekly");setToken(null);
          setError("That link is no longer valid. Enter your email for a fresh link.");
        }else setError(res.status===409?"Our weekly list is full right now. Please check back soon.":res.status===429?"We’ve reached our sending limit. Please try again later.":res.status===400?"Please check your email address.":"We couldn’t finish that request. Please try again, or email mailingmemoriesboss@gmail.com.");
        return;
      }
      if(token){
        if(!res.headers.get("content-type")?.includes("application/pdf"))throw new Error();
        setStop(res.headers.get("X-Weekly-Stop")??"");
        setPdf(URL.createObjectURL(await res.blob()));setState("ready");
        window.history.replaceState(null,"","/weekly");
        track("weekly_sample_ready",source);
      }else{
        if(res.status!==202)throw new Error();
        setState("sent");track("weekly_link_requested",source);
      }
    }catch{setError("We lost the connection. Please try again.");setState("idle")}
  }
  const Heading=source==="weekly"?"h1":"h2";
  return <section className="mm-weekly" id="weekly" aria-labelledby="weekly-title">
    <div className="mw-wrap">
      <div className="mw-copy">
        <div className="mw-eyebrow">A little letter inspiration</div>
        <Heading id="weekly-title">{state==="ready"?"Your cards are ready.":state==="sent"?"Check your inbox.":token?"One more step.":"Who could you write to this week?"}</Heading>
        <div aria-live="polite">
        {state==="ready"?<>
          <p>You’re on the Tuesday list. Save your PDF now, or use the link in your email again within seven days.</p>
          <a className="mw-btn" href={pdf} download="Mailing-Memories-Free-Sample-Pack.pdf" onClick={()=>track("weekly_sample_download",source)}>Download my 10 cards</a>
          <p className="mw-small">On a phone, turn it sideways to see both sides of the card. <a href={pdf} target="_blank" rel="noreferrer">Open PDF</a></p>
          {stop&&<p className="mw-small"><a href={"/.netlify/functions/stop-letters?t="+encodeURIComponent(stop)}>Unsubscribe from weekly ideas</a></p>}
        </>:state==="sent"?<>
          <p>Look for “Confirm your email to get your 10 free writing cards” from Mailing Memories. Follow the link and confirm to download your PDF.</p>
          <p className="mw-small">Check spam or Promotions, too. Already requested a link? Use the most recent one or wait ten minutes to try again.</p>
          <button type="button" className="mw-again" onClick={()=>setState("idle")}>Try another address</button>
        </>:<>
          <p>{token?"Confirm to get your free PDF and one short email every Tuesday with a person to write to, a memory to share and a first line to try.":"Every Tuesday, I’ll send you one idea for who to write to, what to say and a first line you can borrow."}</p>
          {!token&&<p><strong>Get 10 free writing cards</strong> when you join. Your printable PDF includes two cards from each of the five collections and a page to start your letter.</p>}
          <form onSubmit={submit}>
            {!token&&<>
              <label htmlFor="mw-email">Email address</label>
              <input type="email" name="email" id="mw-email" autoComplete="email" maxLength={254} required />
              <div hidden><input name="company" tabIndex={-1} autoComplete="off" /></div>
            </>}
            <button className="mw-btn" disabled={state==="busy"}>{state==="busy"?"One moment…":token?"Confirm & get my cards":"Join weekly emails & get my cards"}</button>
          </form>
          {error&&<p role="alert">{error}</p>}
          <p className="mw-small">{!token&&"Confirm by email to download. "}Unsubscribe anytime. <Link href="/policies">Privacy</Link></p>
        </>}
        </div>
      </div>
      <aside>
        <div className="mw-eyebrow">A sample Tuesday note</div>
        <h3>Who made room for you?</h3>
        <p>Write to the person who saved you a seat when you didn’t know anyone. Tell them what you were doing in those few seconds before they waved you over.</p>
        <p>You could start with…</p>
        <blockquote>“I was halfway through pretending to look for somebody when you scooted your chair over.”</blockquote>
        <p>— Mason</p>
      </aside>
    </div>
  </section>;
}
export default function Weekly(){
  useEffect(()=>{const original=document.title;document.title="Free writing cards & weekly letter ideas | Mailing Memories";return ()=>{document.title=original}},[]);
  return <PageShell><WeeklyOffer source="weekly"/></PageShell>;
}
