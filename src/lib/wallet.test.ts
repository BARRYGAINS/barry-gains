import { describe, expect, it } from "vitest";
import { MIN_WITHDRAWAL_GNF, formatGNF, validateWithdrawal } from "./wallet";

describe("règles de retrait", () => {
  it("refuse un retrait sous le minimum de 10 000 GNF", () => {
    expect(MIN_WITHDRAWAL_GNF).toBe(10000);
    expect(validateWithdrawal(9999, 50000)).not.toBeNull();
    expect(validateWithdrawal(10000, 50000)).toBeNull();
  });

  it("refuse un retrait supérieur au solde disponible", () => {
    expect(validateWithdrawal(20000, 15000)).toBe("Solde disponible insuffisant.");
    expect(validateWithdrawal(15000, 15000)).toBeNull();
  });

  it("refuse les montants non entiers ou négatifs", () => {
    expect(validateWithdrawal(10500.5, 50000)).not.toBeNull();
    expect(validateWithdrawal(-10000, 50000)).not.toBeNull();
  });

  it("affiche les montants en francs guinéens", () => {
    expect(formatGNF(1250000)).toBe("1 250 000 GNF");
  });
});
