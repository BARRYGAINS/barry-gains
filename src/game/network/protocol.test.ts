import { expect, it } from "vitest";
import { createMatch } from "../sim/football";
import { friendlyResult, readSnapshot, validRoomCode } from "./protocol";

it("un résultat amical ne réclame aucun prix et n’est jamais officiel", () => {
  const s = createMatch(); s.score = [2, 1];
  expect(friendlyResult(s)).toEqual({ scope: "amical", score: [2, 1], official: false, rewardGnf: 0 });
});
it("filtre les données réseau invalides", () => {
  expect(readSnapshot(createMatch())?.players).toHaveLength(10);
  expect(readSnapshot({ ...createMatch(), score: [10000, 0] })).toBeNull();
});
it("exige un code de salon aléatoire complet", () => {
  expect(validRoomCode("00000000-0000-4000-8000-000000000000")).toBe(true);
  expect(validRoomCode("TEST")).toBe(false);
});