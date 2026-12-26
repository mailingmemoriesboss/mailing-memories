import { useState, type CSSProperties } from "react";
import { Link, useLocation } from "wouter";
import { CardDivider, PageShell } from "@/components/Layout";
import { DECKS, type Deck, type PromptCard } from "./promptCardSamples";
import "./find-your-words.css";

const palette = (deck: Deck): CSSProperties => ({
  "--deck-ink": deck.ink, "--deck-accent": deck.accent, "--deck-paper": deck.paper,
} as CSSProperties);
const workbookPath = (deck: Deck) => "/workbooks/" + deck.id;

function Ornament() {
  return <div className="fyw-ornament" aria-hidden="true"><span /></div>;
}

function SampleCard({ card, deck }: { card: PromptCard; deck: Deck }) {
  const [back, setBack] = useState(false);
  const [, navigate] = useLocation();
  const usePhrase = (phrase: string) => navigate("/send?message=" + encodeURIComponent(phrase));
  return (
    <article className="fyw-card" style={palette(deck)} aria-label={card.title}>
      <div className="fyw-card-paper">
        {!back ? (
          <div className="fyw-front">
            <p className="fyw-deck-name">{deck.name}</p>
            <div className="fyw-front-message">
              <Ornament />
              <h3>{card.opening}</h3>
              <Ornament />
            </div>
            <p className="fyw-brand">Mailing Memories</p>
          </div>
        ) : (
          <div className="fyw-back">
            <p className="fyw-deck-name">{deck.name}</p>
            <h3>{card.title}</h3>
            <Ornament />
            <div className="fyw-reflect-explore">
              <section><h4>Reflect</h4><p>{card.reflect}</p></section>
              <section><h4>Explore</h4><ul>{card.explore.map((item) => <li key={item}>{item}</li>)}</ul></section>
            </div>
            <section className="fyw-phrases">
              <h4>Find Your Words</h4>
              <p className="fyw-helper">Tap a phrase to start your handwritten card.</p>
              <ul>{card.phrases.map((phrase) => <li key={phrase}><button type="button" onClick={() => usePhrase(phrase)}>{phrase}</button></li>)}</ul>
            </section>
            <section className="fyw-write"><h4>Write It Today</h4><p>{card.write}</p></section>
            {card.closing ? <p className="fyw-closing">{card.closing}</p> : <Ornament />}
          </div>
        )}
      </div>
      <div className="fyw-card-controls">
        <button type="button" className="fyw-secondary" onClick={() => setBack(v => !v)} aria-expanded={back}>
          {back ? "View front" : "Turn card over"}
        </button>
        {!back && <button type="button" className="fyw-text-button" onClick={() => usePhrase(card.opening)}>Use opening line</button>}
      </div>
    </article>
  );
}

export default function Messages() {
  const [activeId, setActiveId] = useState(() => {
    const id = new URLSearchParams(window.location.search).get("deck");
    return DECKS.some(d => d.id === id) ? id : DECKS[0].id;
  });
  const deck = DECKS.find(d => d.id === activeId) ?? DECKS[0];
  return (
    <PageShell>
      <div className="fyw-page">
        <header className="fyw-intro">
          <h1>Find Your Words</h1>
          <CardDivider className="mm-page-title-rule" />
          <p>Sometimes a letter starts with a single thought. Choose a collection that fits the person on your mind, then turn over a sample card for ideas and words you can make your own.</p>
        </header>
        <nav className="fyw-deck-nav" aria-label="Writing collections">
          {DECKS.map(d => <button key={d.id} type="button" style={palette(d)} aria-pressed={d.id === deck.id} onClick={() => setActiveId(d.id)}>
            <span className="fyw-swatch" aria-hidden="true" />{d.name}
          </button>)}
        </nav>
        <section className="fyw-collection" style={palette(deck)} aria-label={deck.name}>
          <header className="fyw-collection-head">
            <h2>{deck.name}</h2>
            <Ornament />
            <p>{deck.description}</p>
            <p className="fyw-helper">2 of 20 prompt cards to explore</p>
          </header>
          <div className="fyw-grid" key={deck.id}>
            {deck.cards.map(c => <SampleCard key={c.id} card={c} deck={deck} />)}
          </div>
          <section className="fyw-workbook">
            <div>
              <h2>Continue with the digital workbook</h2>
              <p>Explore all 20 cards in {deck.name}, with guided reflection, adaptable phrases and space to plan your own letters.</p>
            </div>
            <Link href={workbookPath(deck)} className="fyw-primary">View full digital workbook</Link>
          </section>
        </section>
        <footer className="fyw-next">
          <CardDivider />
          <h2>Already know what you want to say?</h2>
          <p>Write your message, and I'll handwrite and mail it for you.</p>
          <Link href="/send" className="fyw-primary">Start your card — $15</Link>
        </footer>
      </div>
    </PageShell>
  );
}

export function WorkbookPreview() {
  const [location] = useLocation();
  const selected = DECKS.find(d => workbookPath(d) === location);
  return (
    <PageShell>
      <div className="fyw-page fyw-workbook-page">
        {selected ? (
          <section className="fyw-workbook-detail" style={palette(selected)}>
            <p className="fyw-deck-name">Digital workbook</p>
            <h1>{selected.name}</h1>
            <Ornament />
            <p>{selected.description}</p>
            <h2>Inside the full workbook</h2>
            <ul>
              <li>All 20 guided prompt cards from the collection</li>
              <li>Reflection questions, letter ideas and ready-to-use phrases</li>
              <li>Sample letters and space to work on your own messages</li>
            </ul>
            <div className="fyw-release">
              <h2>Coming soon</h2>
              <p>The full digital workbook is being prepared for release. Purchase and download access will be available here.</p>
            </div>
            <Link href={"/messages?deck=" + selected.id} className="fyw-secondary">Back to sample cards</Link>
          </section>
        ) : <section className="fyw-intro"><h1>Digital workbooks</h1><p>Choose a collection to explore its two free sample cards.</p><Link href="/messages" className="fyw-primary">Browse collections</Link></section>}
      </div>
    </PageShell>
  );
}
