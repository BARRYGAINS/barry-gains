import { describe, expect, it } from "vitest";
import { mtnOutcome, orangeOutcome, toMsisdn } from "./mobile-money.server";

describe("confirmation des recharges par l'opérateur", () => {
  it("MTN : crédite seulement un paiement réussi du montant exact", () => {
    expect(mtnOutcome({ status: "SUCCESSFUL", amount: "25000" }, 25000)).toBe("success");
    expect(mtnOutcome({ status: "SUCCESSFUL", amount: "1000" }, 25000)).toBe("failed");
  });

  it("MTN : un paiement refusé ou expiré n'est jamais crédité", () => {
    expect(mtnOutcome({ status: "FAILED" }, 25000)).toBe("failed");
    expect(mtnOutcome({ status: "TIMEOUT" }, 25000)).toBe("failed");
    expect(mtnOutcome({ status: "PENDING" }, 25000)).toBe("pending");
  });

  it("Orange : seul SUCCESS crédite le solde", () => {
    expect(orangeOutcome({ status: "SUCCESS" })).toBe("success");
    expect(orangeOutcome({ status: "EXPIRED" })).toBe("failed");
    expect(orangeOutcome({ status: "INITIATED" })).toBe("pending");
  });

  it("ajoute l'indicatif 224 aux numéros guinéens à 9 chiffres", () => {
    expect(toMsisdn("620 12 34 56")).toBe("224620123456");
    expect(toMsisdn("+224620123456")).toBe("224620123456");
  });
});
