import { z } from "zod";
import type { MatchState } from "../sim/football";

const finite = z.number().finite();
const player = z.object({ id: z.number().int().min(0).max(9), side: z.union([z.literal(0), z.literal(1)]),
  keeper: z.boolean(), x: finite.min(-34).max(34), z: finite.min(-23).max(23), vx: finite, vz: finite,
  heading: finite, stamina: finite.min(0).max(100), cooldown: finite, animation: finite, protection: finite });
export const snapshotSchema = z.object({
  mode: z.literal("amical"), players: z.array(player).length(10), selected: z.tuple([z.number().int().min(0).max(9), z.number().int().min(0).max(9)]),
  ball: z.object({ x: finite.min(-35).max(35), z: finite.min(-24).max(24), height: finite.min(0).max(25), vx: finite, vz: finite, vy: finite }),
  owner: z.number().int().min(0).max(9).nullable(), lastKicker: z.number().int().min(0).max(9).nullable(), pickupDelay: finite,
  score: z.tuple([z.number().int().min(0).max(99), z.number().int().min(0).max(99)]), elapsed: finite.min(0).max(180), duration: z.literal(180),
  phase: z.enum(["playing", "goal", "finished"]), restart: finite, kickoff: z.union([z.literal(0), z.literal(1)]),
  passes: finite, tackles: finite, saves: finite, shots: finite, goals: finite, event: z.number().int().min(0),
  lastEvent: z.enum(["kick", "goal", "save", "whistle"]).nullable(),
});
export function readSnapshot(raw: unknown): MatchState | null {
  const parsed = snapshotSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
export const validRoomCode = (code: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(code);
// Casual snapshots deliberately have no tournament/match IDs or persistence API.
export function friendlyResult(s: MatchState) {
  return { scope: "amical" as const, score: [...s.score], official: false as const, rewardGnf: 0 as const };
}