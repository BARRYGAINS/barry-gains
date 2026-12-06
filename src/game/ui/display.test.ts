import { describe, expect, it } from "vitest";
import { needsLandscape } from "./display";

describe("Match paysage sur téléphone", () => {
  it("suspend le jeu sur un téléphone vertical", () => {
    expect(needsLandscape(390, 844, true)).toBe(true);
    expect(needsLandscape(844, 390, true)).toBe(false);
  });
  it("ne bloque pas un ordinateur vertical", () => {
    expect(needsLandscape(1280, 1800, false)).toBe(false);
  });
});