import { layoutCard } from "@shared/cardLayout";

import { type CardOrientation, type CardInkColor, inkPreviewColor } from "@shared/cardStyle";

export default function FoldedCardLayout({ message, signature, orientation, inkColor }: {
  message: string;
  signature: string;
  orientation: CardOrientation;
  inkColor: CardInkColor;
}) {
  const { panels } = layoutCard(message, signature);
  const portrait = orientation === "portrait";
  return (
    <div className="grid gap-4" aria-label="Approximate card layout" data-orientation={orientation}>
      {panels.map(({ top, bottom }, index) => (
        <section key={index} aria-label={index ? `Folded insert ${index}` : "Main folded card"}
          style={{ width: index ? (portrait ? "min(73%, 310px)" : "min(87%, 380px)") : (portrait ? "min(85%, 395px)" : "min(100%, 520px)"), margin: "0 auto" }}>
          <p className="mb-2 text-xs font-semibold text-stone-600">{index ? `Folded insert ${index}` : "Inside of main card"}</p>
          <div className="grid overflow-hidden rounded border border-stone-300 bg-[#fffdf8] shadow-sm"
            style={{ gridTemplateRows: "repeat(2, minmax(0, 1fr))", minHeight: index ? (portrait ? 240 : 180) : (portrait ? 310 : 225) }}>
            {[top, bottom].map((part, panel) => (
              <div key={panel} aria-label={panel ? "Bottom half" : "Top half"}
                className={`min-w-0 px-4 py-3 ${panel ? "border-t border-stone-300" : ""}`}>
                <span className="sr-only">{panel ? "Bottom half" : "Top half"}</span>
                <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontFamily: "var(--font-handwriting)", color: inkPreviewColor(inkColor), fontSize: "clamp(0.95rem, 2.3vw, 1.1rem)", lineHeight: 1.35 }}>
                  {part || (panel === 1 && index === 0 && !top ? "Your message goes here." : "")}
                </p>
              </div>
            ))}
          </div>
        </section>
      ))}
      <p className="text-xs text-stone-600">Approximate layout. The spacing of the real handwriting will vary.</p>
    </div>
  );
}
