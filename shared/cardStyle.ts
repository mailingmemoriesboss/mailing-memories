export const CARD_ORIENTATIONS = ["landscape", "portrait"] as const;
export const CARD_INK_COLORS = ["blue", "black"] as const;
export type CardOrientation = typeof CARD_ORIENTATIONS[number];
export type CardInkColor = typeof CARD_INK_COLORS[number];
export const DEFAULT_ORIENTATION: CardOrientation = "landscape";
export const DEFAULT_INK_COLOR: CardInkColor = "blue";

export function isCardOrientation(value: unknown): value is CardOrientation {
  return value === "landscape" || value === "portrait";
}

export function isCardInkColor(value: unknown): value is CardInkColor {
  return value === "blue" || value === "black";
}

export function inkPreviewColor(inkColor: CardInkColor) {
  return inkColor === "black" ? "#201f1d" : "var(--mm-pen-blue)";
}

export function cardStyleLabel(orientation: CardOrientation, inkColor: CardInkColor) {
  return (orientation === "portrait" ? "Portrait" : "Landscape") +
    " · " + (inkColor === "black" ? "Black" : "Blue") + " ink";
}
