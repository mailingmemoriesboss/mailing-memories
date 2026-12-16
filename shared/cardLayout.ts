export const BASE_CARD_CENTS = 1500;
export const INSERT_CENTS = 500;
export const MAIN_CARD_WORDS = 300;
export const INSERT_WORDS = 200;
export const MAX_MESSAGE_LENGTH = 20_000;

const wordPattern = new RegExp(String.raw`[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’\-][\p{L}\p{M}\p{N}]+)*`, "gu");
const words = (text: string) => Array.from(text.matchAll(wordPattern));

export const countCardWords = (text: string) => words(text).length;

export function cardInsideText(message: string, signature = "") {
  return [message.trim(), signature.trim() && `— ${signature.trim()}`].filter(Boolean).join("\n\n");
}

export function quoteCard(message: string, signature = "") {
  const wordCount = countCardWords(cardInsideText(message, signature));
  const inserts = Math.ceil(Math.max(0, wordCount - MAIN_CARD_WORDS) / INSERT_WORDS);
  return { wordCount, inserts, subtotal: BASE_CARD_CENTS + INSERT_CENTS * inserts };
}

export function layoutCard(message: string, signature = "") {
  const inside = cardInsideText(message, signature);
  const tokens = words(inside);
  const quote = quoteCard(message, signature);
  // Split at whitespace immediately before the boundary word, retaining
  // punctuation and line breaks within a panel. Never cut a word in half.
  const at = (i: number) => {
    if (i === 0) return 0;
    if (i >= tokens.length) return inside.length;
    // Attach opening punctuation to the next word rather than the prior panel.
    const afterPrevious = tokens[i - 1].index! + tokens[i - 1][0].length;
    const beforeNext = inside.slice(afterPrevious, tokens[i].index!);
    const whitespace = beforeNext.match(/\s+(?=\S*$)/);
    return whitespace && whitespace.index != null
      ? afterPrevious + whitespace.index
      : tokens[i].index!;
  };

  const panels = Array.from({ length: quote.inserts + 1 }, (_, index) => {
    const cap = index === 0 ? MAIN_CARD_WORDS : INSERT_WORDS;
    const start = index === 0 ? 0 : MAIN_CARD_WORDS + (index - 1) * INSERT_WORDS;
    const end = Math.min(start + cap, tokens.length);
    const split = end - start > cap / 2 ? at(start + cap / 2) : at(start);
    return {
      top: inside.slice(at(start), split).trim(),
      bottom: inside.slice(split, end === 0 ? inside.length : at(end)).trim(),
    };
  });
  return { ...quote, panels };
}

export const cardDollars = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(cents / 100);
