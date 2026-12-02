import { describe, expect, it } from "vitest";
import { countCardWords, layoutCard, quoteCard } from "./cardLayout";
const message = (n: number) => Array.from({ length: n }, (_, i) => `word${i + 1}`).join(" ");

describe("folded card layout and quote", () => {
  it.each([
    [0, 1500, [[0, 0]]], [150, 1500, [[0, 150]]],
    [151, 1500, [[150, 1]]], [300, 1500, [[150, 150]]],
    [301, 2000, [[150, 150], [0, 1]]],
    [400, 2000, [[150, 150], [0, 100]]],
    [401, 2000, [[150, 150], [100, 1]]],
    [500, 2000, [[150, 150], [100, 100]]],
    [501, 2500, [[150, 150], [100, 100], [0, 1]]],
    [701, 3000, [[150, 150], [100, 100], [100, 100], [0, 1]]],
  ] as const)("quotes and lays out %i words", (n, subtotal, expected) => {
    const result = layoutCard(message(n));
    expect(result.wordCount).toBe(n);
    expect(result.subtotal).toBe(subtotal);
    expect(result.panels.map(({ top, bottom }) => [countCardWords(top), countCardWords(bottom)])).toEqual(expected);
    expect(result.panels.flatMap(({ top, bottom }) => [top, bottom]).filter(Boolean).join(" ")).toBe(message(n));
  });

  it("counts the signature and preserves contractions, punctuation, and paragraph breaks", () => {
    const text = `${message(149)}, “Hola”\n\nDon’t stop!`;
    const result = layoutCard(text, "José");
    expect(result.wordCount).toBe(153);
    expect(result.panels[0].top).toMatch(/, “Hola”$/);
    expect(result.panels[0].bottom).toBe("Don’t stop!\n\n— José");
    expect(quoteCard(message(300), "José").subtotal).toBe(2000);
  });
});
