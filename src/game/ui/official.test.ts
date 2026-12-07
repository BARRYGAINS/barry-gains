import { expect, test } from "vitest";
import { matchWindow } from "./official";
const k = Date.parse("2026-12-10T03:00:00Z");
test("match window follows the schedule", () => {
  expect(matchWindow(null, k)).toBe("non_programme");
  expect(matchWindow("2026-12-10T03:00:00Z", k - 16 * 60000)).toBe("bientot");
  expect(matchWindow("2026-12-10T03:00:00Z", k - 14 * 60000)).toBe("ouvert");
  expect(matchWindow("2026-12-10T03:00:00Z", k + 121 * 60000)).toBe("passe");
});
