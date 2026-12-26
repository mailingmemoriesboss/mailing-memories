import { useEffect, useState, type CSSProperties } from "react";
import { Link, useLocation } from "wouter";
import { PageShell, CardDivider } from "@/components/Layout";
import { DECKS } from "./promptCardSamples";
import { master, masterCents, singleCents } from "../../../shared/ebooks";
import "./books.css";

const full = {id:master,name:"The Complete Collection",paper:"#fff9ec",ink:"#263344",accent:"#735131",
  description:"Five collections in one book, with a 30-day connection challenge and a year of letters to plan."};
const books=[full,...DECKS];
type Book=typeof books[number];
const dollars=(c:number)=>"$"+(c/100).toFixed(2);
const price=(b:Book)=>dollars(b.id===master?masterCents:singleCents);
const theme=(b:Book)=>({"--book-paper":b.paper,"--book-ink":b.ink,"--book-accent":b.accent} as CSSProperties);
const path=(b:Book)=>"/workbooks/"+b.id;
function Cover({book}:{book:Book}){
  return <img className="book-cover" src={"/ebooks/"+book.id+".jpg"} alt={book.name+" ebook cover"} width="629" height="880" />;
}
function Shelf(){
  return <>
    <header className="book-heading"><h1>Letter-writing ebooks</h1><CardDivider/>
      <p>Who’s on your mind? Start with one collection or keep all five close for the next time you want to write.</p></header>
    <section className="book-feature" style={theme(full)}>
      <Link href={path(full)}><Cover book={full}/></Link>
      <div><h2>{full.name}</h2><p>{full.description}</p>
        <p>100 guided cards · 20 sample letters · 54 printable pages</p>
        <Link className="book-btn" href={path(full)}>Explore all five · {price(full)}</Link>
        <p className="book-fine">Already own an ebook? <Link href="/ebooks/library">Check your $5 credit per title</Link></p></div>
    </section>
    <h2 className="book-label">Individual ebooks</h2>
    <div className="book-grid">{DECKS.map(b=><Link key={b.id} href={path(b)} className="book-item" style={theme(b)}>
      <Cover book={b}/><h3>{b.name}</h3><p>{b.description}</p><span>View ebook · {price(b)}</span></Link>)}</div>
    <p className="book-foot">Each ebook includes a separate printable pack. All downloads are for personal use. No physical item ships.</p>
  </>;
}
async function call(action:string,fields:Record<string,string>={}){
  const res=await fetch("/api/ebooks",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...fields})});
  if(!res.ok)throw Error(res.status===401?"This link has expired. Request a fresh link below.":res.status===422?"Use the email address that received your bookshelf link.":"We couldn’t complete that request. Please try again or email Mailing Memories.");
  return res;
}
async function checkout(sku:string,token="",email=""){
  const data=await (await call("checkout",{sku,token,email})).json();
  if(!data.url || new URL(data.url).hostname!=="checkout.stripe.com")throw Error("Check your bookshelf for this title.");
  window.location.assign(data.url);
}
function Details({book:b,enabled}:{book:Book;enabled:boolean}){
  const all=b.id===master;
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  return <>
    <Link href="/ebooks" className="book-back">← All ebooks</Link>
    <section className="book-feature book-detail" style={theme(b)}>
      <Cover book={b}/><div>
        <p className="book-kicker">Digital edition · {all?325:68} pages</p>
        <h1>{b.name}</h1><p>{b.description}</p>
        <ul>{all?<><li>All 100 guided cards and 20 sample letters in one PDF</li>
          <li>Five themed workbooks, a connection journal and an annual planner</li>
          <li>A separate 54-page printable pack</li></>:<>
          <li>20 guided cards with opening lines and phrases to make your own</li>
          <li>Four sample letters and a writing workbook</li>
          <li>A separate six-page printable pack</li></>}</ul>
        <strong className="book-price">{price(b)} USD</strong>
        {enabled?<button disabled={busy} className="book-btn" onClick={async()=>{setBusy(true);try{await checkout(b.id)}catch(e){setError((e as Error).message);setBusy(false)}}}>{busy?"Opening checkout…":"Buy with Stripe"}</button>:<p className="book-status">Available soon</p>}
        {error&&<p role="alert">{error}</p>}
        <p className="book-fine">Personal use · ZIP download with two PDFs · No physical delivery</p>
        {all?<p>Already own a title? <Link href="/ebooks/library">Open your bookshelf</Link> before checkout for $5 off each eligible ebook you own.</p>:
          <p><Link href={"/messages?deck="+b.id}>Try two free prompt cards</Link> · <Link href={path(full)}>See the complete collection</Link></p>}
      </div>
    </section>
    {all&&<><h2 className="book-label">Inside the collection</h2><div className="book-titles">{DECKS.map(d=><Link key={d.id} style={theme(d)} href={path(d)}>{d.name}</Link>)}</div></>}
    <div className="book-foot"><h2>Reading and printing</h2><p>Open the ZIP to find your ebook and printable companion. Read on a phone, tablet or computer. Print the pages you want to write on, or use a PDF annotation app.</p></div>
  </>;
}
function Library({enabled}:{enabled:boolean}){
  const [token]=useState(()=>window.location.hash.slice(1));
  const [email,setEmail]=useState("");
  const [info,setInfo]=useState<{owned:string[];due:number}|null>(null);
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  async function run(action:()=>Promise<void>){
    setBusy(true);setNotice("");
    try{await action()}catch(e){setNotice((e as Error).message)}finally{setBusy(false)}
  }
  useEffect(()=>{if(enabled&&token)void run(async()=>setInfo(await (await call("library",{token})).json()))},[enabled,token]);
  return <div className="book-heading"><h1>My bookshelf</h1><CardDivider/>
    {!enabled?<p>When sales open, your private download link will arrive by email. Each different ebook you own earns $5 toward the complete collection, up to its full price.</p>:<>
      {info?.owned.map(sku=><p key={sku}><button className="book-btn" disabled={busy} onClick={()=>run(async()=>{
        const response=await call("download",{token,sku});
        const url=URL.createObjectURL(await response.blob());const el=document.createElement("a");
        el.href=url;el.download="Mailing-Memories-"+sku+".zip";el.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
      })}>Download {books.find(b=>b.id===sku)?.name}</button></p>)}
      {(!info||info.due>0)&&<form onSubmit={e=>{e.preventDefault();void run(async()=>{
        if(info)await checkout(master,token,email);
        else{await call("recover",{email});setNotice("If this email matches a purchase, a private link will arrive shortly.")}
      })}}>
        <p>{info?"Complete your collection for "+dollars(info.due)+". Confirm your purchase email to continue.":"Enter the email you used at checkout to request your private download link and see any credits."}</p>
        <label>Purchase email<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <button className="book-btn" disabled={busy}>{busy?"Please wait…":info?"Complete my collection":"Email my link"}</button>
      </form>}
      <p role="status">{notice}</p></>}
    <Link href="/ebooks">Browse all ebooks</Link></div>;
}
export default function Books(){
  const [loc]=useLocation();
  const [enabled,setEnabled]=useState(false);
  useEffect(()=>{fetch("/api/ebooks",{cache:"no-store"}).then(r=>r.json()).then(v=>setEnabled(v.enabled===true)).catch(()=>setEnabled(false))},[]);
  const book=books.find(b=>path(b)===loc);
  return <PageShell><div className="book-shop">
    {book?<Details key={book.id} book={book} enabled={enabled}/>:loc==="/ebooks/library"?<Library enabled={enabled}/>:loc==="/ebooks/thanks"?
      <div className="book-heading"><h1>Check your inbox</h1><p>Once Stripe confirms payment, we’ll email your private bookshelf link. If you need a fresh link, <Link href="/ebooks/library">request one here</Link>.</p></div>:<Shelf/>}
    <p className="book-help"><Link href="/ebooks/library">My bookshelf</Link> · <a href="mailto:mailingmemoriesboss@gmail.com">Get help with a download</a></p>
  </div></PageShell>;
}
