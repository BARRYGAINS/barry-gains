import { describe, expect, it } from "vitest";
import { DEPOSIT_METHODS, MIN_WITHDRAWAL_GNF, formatGNF, validateDeposit, validateWithdrawal } from "./wallet";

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

describe("règles de recharge Mobile Money", () => {
  it("accepte de 1 000 à 5 000 000 GNF", () => {
    expect(validateDeposit(999, "+224620000000")).not.toBeNull();
    expect(validateDeposit(1000, "+224620000000")).toBeNull();
    expect(validateDeposit(5_000_000, "+224620000000")).toBeNull();
    expect(validateDeposit(5_000_001, "+224620000000")).not.toBeNull();
  });

  it("exige un numéro de téléphone valide", () => {
    expect(validateDeposit(10000, "+224 620 00 00 00")).toBeNull();
    expect(validateDeposit(10000, "62000")).toBe("Numéro Mobile Money invalide.");
    expect(validateDeposit(10000, "abc12345678")).toBe("Numéro Mobile Money invalide.");
  });

  it("ne propose que Orange Money et MTN Mobile Money", () => {
    expect(DEPOSIT_METHODS.map((m) => m.value)).toEqual(["orange_money", "mtn_momo"]);
  });
});
