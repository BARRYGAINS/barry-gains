export const PALETTE_KEYS = ["grass", "grass-light", "lines", "sky", "concrete", "seat", "violet", "coral", "mint", "gold", "skin", "ink", "sun", "net"] as const;
export type Palette = Record<typeof PALETTE_KEYS[number], string>;
export type Kit = "violet" | "coral" | "mint" | "gold";
export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  return Object.fromEntries(PALETTE_KEYS.map(key => [key, css.getPropertyValue(`--football-${key}`).trim()])) as Palette;
}