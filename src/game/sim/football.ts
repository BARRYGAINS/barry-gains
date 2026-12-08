import { Body, Plane, Sphere, Vec3, World } from "cannon-es";

export type Side = 0 | 1;
export type Mode = "amical" | "attaque" | "defense" | "gardien";
export type Action = "pass" | "shoot" | "dribble" | "tackle" | "switch";
export type Input = { x: number; z: number; sprint: boolean; action: Action | null };
export type Player = {
  id: number; side: Side; keeper: boolean; x: number; z: number;
  vx: number; vz: number; heading: number; stamina: number; cooldown: number;
  animation: number; protection: number;
};
export type GameEvent = "kick" | "goal" | "save" | "whistle" | "corner" | "throw" | "goalkick" | "kickoff";
export type MatchState = {
  mode: Mode; players: Player[]; selected: [number, number];
  ball: { x: number; z: number; height: number; vx: number; vz: number; vy: number };
  owner: number | null; lastKicker: number | null; lastTouch: Side; pickupDelay: number;
  score: [number, number]; elapsed: number; duration: number;
  phase: "playing" | "goal" | "finished"; restart: number; kickoff: Side;
  passes: number; tackles: number; saves: number; shots: number; goals: number;
  event: number; lastEvent: GameEvent | null;
};
/** Eleven a side: index 0 is the keeper, index 1 the striker who takes kick-off. */
export const TEAM_SIZE = 11;
export const FIELD = { length: 64, width: 42, goalWidth: 9, goalHeight: 2.8 };
export const FEEL = { run: 5.8, sprint: 9, shot: 25, pass: 15, tackleRange: 2.3, matchSeconds: 180, keeperDive: 2.4 };
/** 4-4-2 for the side attacking +x; the other side is mirrored. */
export const FORMATION: [number, number][] = [
  [-29, 0], [-1, 0], [-4, -6], [-11, -14], [-12, -5], [-12, 5], [-11, 14], [-20, -13], [-22, -5], [-22, 5], [-20, 13],
];
export const striker = (side: Side) => side * TEAM_SIZE + 1;
export const keeperId = (side: Side) => side * TEAM_SIZE;
export const neutralInput = (): Input => ({ x: 0, z: 0, sprint: false, action: null });
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const attackDirection = (side: Side) => side === 0 ? 1 : -1;
const emit = (s: MatchState, e: GameEvent) => { s.event++; s.lastEvent = e; };
const slot = (p: Player) => p.id % TEAM_SIZE;

export function createMatch(mode: Mode = "amical"): MatchState {
  const players: Player[] = [];
  for (const side of [0, 1] as const) {
    FORMATION.forEach((pos, index) => {
      // Training drills keep only the keepers and strikers so the exercise stays readable.
      if (mode !== "amical" && index > 1) return;
      players.push({ id: side * TEAM_SIZE + index, side, keeper: index === 0,
        x: pos[0] * attackDirection(side), z: pos[1] * attackDirection(side),
        vx: 0, vz: 0, heading: side === 0 ? Math.PI / 2 : -Math.PI / 2,
        stamina: 100, cooldown: 0, animation: 0, protection: 0 });
    });
  }
  const s: MatchState = { mode, players, selected: [striker(0), striker(1)], ball: { x: 0, z: 0, height: .35, vx: 0, vz: 0, vy: 0 },
    owner: striker(0), lastKicker: null, lastTouch: 0, pickupDelay: 0, score: [0, 0], elapsed: 0, duration: FEEL.matchSeconds,
    phase: "playing", restart: 0, kickoff: 0, passes: 0, tackles: 0, saves: 0, shots: 0, goals: 0, event: 0, lastEvent: mode === "amical" ? "kickoff" : null };
  resetDrill(s);
  return s;
}

const byId = (s: MatchState, id: number | null) => id === null ? undefined : s.players.find(p => p.id === id);

export function resetDrill(s: MatchState) {
  if (s.mode === "amical") return;
  s.phase = "playing"; s.restart = 0; s.pickupDelay = 0;
  const attacker = byId(s, striker(0)); const opponent = byId(s, striker(1));
  if (!attacker || !opponent) return;
  if (s.mode === "attaque") {
    attacker.x = 18; attacker.z = 0; s.owner = attacker.id; s.selected[0] = attacker.id;
  } else {
    opponent.x = -16; opponent.z = s.mode === "gardien" ? 0 : 7;
    attacker.x = -21; attacker.z = 3; s.owner = opponent.id;
    s.selected[0] = s.mode === "gardien" ? keeperId(0) : attacker.id;
  }
  s.ball.vx = 0; s.ball.vz = 0; s.ball.vy = 0;
}

export function recordGoal(s: MatchState, side: Side) {
  if (s.phase !== "playing") return;
  s.score[side]++; if (side === 0) s.goals++;
  s.phase = "goal"; s.restart = 2.5; s.kickoff = side === 0 ? 1 : 0;
  s.owner = null; emit(s, "goal");
}

export function finishMatch(s: MatchState) {
  if (s.mode !== "amical" || s.elapsed < s.duration || s.phase === "finished") return;
  s.phase = "finished"; s.owner = null; emit(s, "whistle");
}

export function controlledPlayer(s: MatchState, side: Side): Player | undefined {
  return byId(s, s.selected[side]);
}

export function movePlayer(p: Player, input: Input, dt: number) {
  const length = Math.max(1, Math.hypot(input.x, input.z));
  const sprinting = input.sprint && p.stamina > 5 && Math.hypot(input.x, input.z) > .1;
  const speed = sprinting ? FEEL.sprint : FEEL.run;
  p.vx = clamp(input.x, -1, 1) / length * speed;
  p.vz = clamp(input.z, -1, 1) / length * speed;
  p.x = clamp(p.x + p.vx * dt, -31.4, 31.4);
  p.z = clamp(p.z + p.vz * dt, -20.4, 20.4);
  p.stamina = clamp(p.stamina + (sprinting ? -22 : 13) * dt, 0, 100);
  if (Math.hypot(p.vx, p.vz) > .2) p.heading = Math.atan2(p.vx, p.vz);
}

/** Ball out of play: throw-in, corner or goal kick for the team that did not touch it last. */
export function restartOut(s: MatchState) {
  const b = s.ball; const receiving: Side = s.lastTouch === 0 ? 1 : 0;
  let kind: GameEvent = "throw"; let x = clamp(b.x, -31, 31); let z = clamp(b.z, -20.6, 20.6);
  if (Math.abs(b.x) > 32) {
    const defending: Side = b.x > 0 ? 1 : 0; // side whose goal is at this end
    if (receiving === defending) { kind = "goalkick"; x = Math.sign(b.x) * 27; z = 0; }
    else { kind = "corner"; x = Math.sign(b.x) * 31.6; z = Math.sign(b.z || 1) * 20.6; }
  }
  const taker = s.players.filter(p => p.side === receiving && (kind === "goalkick" ? p.keeper : !p.keeper))
    .sort((a, c) => distance(a, { x, z }) - distance(c, { x, z }))[0];
  if (!taker) return;
  taker.x = clamp(x, -31.4, 31.4); taker.z = clamp(z, -20.4, 20.4); taker.protection = 1.2; taker.cooldown = .3;
  taker.heading = kind === "throw" ? (z > 0 ? Math.PI : 0) : Math.atan2(-x, -z * .3);
  s.owner = taker.id; if (!taker.keeper) s.selected[receiving] = taker.id;
  b.x = x; b.z = z; b.vx = 0; b.vz = 0; b.vy = 0; b.height = .35;
  emit(s, kind);
}

export function applyAction(s: MatchState, side: Side, input: Input) {
  const p = controlledPlayer(s, side);
  if (!p || !input.action || s.phase !== "playing") return;
  if (input.action === "switch") {
    const next = s.players.filter(q => q.side === side && !q.keeper && q.id !== p.id)
      .sort((a, b) => distance(a, s.ball) - distance(b, s.ball))[0];
    if (next) s.selected[side] = next.id;
    return;
  }
  if (p.cooldown > 0) return;
  if (input.action === "tackle") {
    p.cooldown = .8; p.animation = .5;
    const carrier = byId(s, s.owner);
    if (carrier && carrier.side !== side && carrier.protection <= 0 && distance(p, carrier) <= FEEL.tackleRange) {
      s.owner = p.id; s.selected[side] = p.id; s.lastTouch = side; s.tackles += side === 0 ? 1 : 0; emit(s, "kick");
    }
    return;
  }
  if (s.owner !== p.id) return;
  if (input.action === "dribble") {
    if (p.stamina < 15) return;
    p.stamina -= 15; p.protection = .85; p.cooldown = .45; p.animation = .3;
    p.x = clamp(p.x + Math.sin(p.heading) * 1.5, -31, 31);
    p.z = clamp(p.z + Math.cos(p.heading) * 1.5, -20, 20); return;
  }
  let target: { x: number; z: number } = { x: 34 * attackDirection(side), z: clamp(p.z * .15 + input.z * 3, -3.5, 3.5) };
  let speed = FEEL.shot;
  let lift = 3.3;
  if (input.action === "pass") {
    const candidates = s.players.filter(q => q.side === side && q.id !== p.id);
    const hasAim = Math.hypot(input.x, input.z) > .2;
    candidates.sort((a, b) => {
      const cost = (q: Player) => distance(p, q) - (hasAim
        ? ((q.x - p.x) * input.x + (q.z - p.z) * input.z) * 1.3
        : (q.x - p.x) * attackDirection(side) * .5);
      return cost(a) - cost(b);
    });
    const teammate = candidates[0]; if (!teammate) return;
    target = teammate; if (!teammate.keeper) s.selected[side] = teammate.id;
    const far = distance(p, teammate);
    speed = clamp(FEEL.pass + (far - 12) * .25, 11, 21); lift = far > 18 ? 4 : .5;
    if (side === 0) s.passes++;
  } else if (side === 0) s.shots++;
  const dx = target.x - p.x; const dz = target.z - p.z; const len = Math.max(.1, Math.hypot(dx, dz));
  s.ball.x = p.x + dx / len * 1.1; s.ball.z = p.z + dz / len * 1.1; s.ball.height = .4;
  s.ball.vx = dx / len * speed; s.ball.vz = dz / len * speed; s.ball.vy = lift;
  s.owner = null; s.lastKicker = p.id; s.lastTouch = side; s.pickupDelay = .3;
  p.heading = Math.atan2(dx, dz); p.cooldown = .5; p.animation = .4; emit(s, "kick");
}

export class FootballSimulation {
  state: MatchState;
  private world: World;
  private body: Body;
  constructor(mode: Mode = "amical") {
    this.state = createMatch(mode);
    this.world = new World({ gravity: new Vec3(0, -9.82, 0) });
    const ground = new Body({ mass: 0, shape: new Plane() });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0); this.world.addBody(ground);
    this.body = new Body({ mass: .43, shape: new Sphere(.35), linearDamping: .18, angularDamping: .5 });
    this.world.addBody(this.body);
  }
  snapshot(): MatchState { return JSON.parse(JSON.stringify(this.state)) as MatchState; }
  private syncBody() {
    const b = this.state.ball;
    this.body.position.set(b.x, b.height, b.z); this.body.velocity.set(b.vx, b.vy, b.vz);
  }
  step(rawDt: number, home: Input = neutralInput(), away?: Input) {
    const dt = clamp(rawDt, 0, .05); const s = this.state;
    if (!dt || s.phase === "finished") return;
    if (s.mode === "amical") { s.elapsed = Math.min(s.duration, s.elapsed + dt); finishMatch(s); }
    // finishMatch mutates s.phase; re-read it so TypeScript does not keep the earlier narrowing.
    if ((s.phase as MatchState["phase"]) === "finished") return;
    if (s.phase === "goal") {
      s.restart -= dt;
      if (s.restart <= 0) {
        const fresh = createMatch(s.mode);
        s.players = fresh.players; s.selected = fresh.selected; s.ball = fresh.ball;
        s.owner = striker(s.kickoff); s.selected[s.kickoff] = striker(s.kickoff); s.lastTouch = s.kickoff;
        s.phase = "playing"; resetDrill(s); if (s.mode === "amical") emit(s, "kickoff");
      }
      return;
    }
    for (const p of s.players) {
      p.cooldown = Math.max(0, p.cooldown - dt); p.animation = Math.max(0, p.animation - dt);
      p.protection = Math.max(0, p.protection - dt);
    }
    if (s.mode !== "gardien") {
      for (const side of [0, 1] as const) {
        const owner = byId(s, s.owner);
        if (owner?.side === side && !owner.keeper) s.selected[side] = owner.id;
      }
    }
    applyAction(s, 0, home); if (away) applyAction(s, 1, away);
    const carrier = byId(s, s.owner);
    // One supporting chaser per side goes for a loose ball or presses the opposing carrier.
    const chaser: [number | null, number | null] = [null, null];
    for (const side of [0, 1] as const) {
      if (carrier?.side === side) continue;
      const c = s.players.filter(p => p.side === side && !p.keeper && p.id !== s.selected[side])
        .sort((a, b) => distance(a, s.ball) - distance(b, s.ball))[0];
      if (c && distance(c, s.ball) < (carrier ? 9 : 14)) chaser[side] = c.id;
    }
    for (const p of s.players) {
      if (p.id === s.selected[0]) { movePlayer(p, home, dt); continue; }
      if (away && p.id === s.selected[1]) { movePlayer(p, away, dt); continue; }
      const direction = attackDirection(p.side);
      let tx = p.x; let tz = p.z; let urgency = .8; let sprint = false;
      if (p.keeper) {
        const goalX = -32 * direction; const b = s.ball;
        tx = -29 * direction; tz = clamp(b.z * .6, -3.3, 3.3);
        if (s.owner === null && b.vx * direction < -4) {
          const t = (goalX - b.x) / b.vx;
          if (t > 0 && t < 1.6) {
            tz = clamp(b.z + b.vz * t, -4.4, 4.4); urgency = 1; sprint = true;
            if (Math.abs(tz - p.z) > 1.1 && p.animation <= 0 && t < .9) p.animation = .7; // dive
          }
        }
      } else if (p.id === s.selected[1] && !away) {
        if (s.owner === p.id) {
          tx = -32; tz = p.z * .8;
          const pressed = s.players.some(q => q.side === 0 && distance(q, p) < 2.6);
          if (p.x < -15 && p.cooldown <= 0) applyAction(s, 1, { ...neutralInput(), action: "shoot" });
          else if (pressed && p.cooldown <= 0 && p.protection <= 0) applyAction(s, 1, { ...neutralInput(), action: "pass" });
        } else { tx = s.ball.x; tz = s.ball.z; urgency = 1; }
        if (carrier && carrier.side !== p.side && distance(p, carrier) < 2.1 && p.cooldown <= 0) {
          applyAction(s, 1, { ...neutralInput(), action: "tackle" });
        }
      } else if (p.id === chaser[p.side]) {
        tx = s.ball.x; tz = s.ball.z; urgency = 1;
      } else {
        const home = FORMATION[slot(p)] ?? [0, 0];
        const attacking = carrier?.side === p.side ? 5 : 0;
        tx = clamp(home[0] * direction + s.ball.x * .45 + attacking * direction, -28, 28);
        tz = clamp(home[1] * direction * .9 + s.ball.z * .3, -20, 20);
      }
      const dx = tx - p.x; const dz = tz - p.z; const len = Math.hypot(dx, dz);
      movePlayer(p, { x: len > .3 ? dx / Math.max(1, len) * urgency : 0,
        z: len > .3 ? dz / Math.max(1, len) * urgency : 0, sprint, action: null }, dt);
      if (p.keeper) p.x = direction > 0 ? clamp(p.x, -31.4, -24) : clamp(p.x, 24, 31.4);
    }
    if (s.owner !== null) {
      const p = byId(s, s.owner);
      if (p) {
        s.ball.x = p.x + Math.sin(p.heading) * .8; s.ball.z = p.z + Math.cos(p.heading) * .8;
        s.ball.height = .35; s.ball.vx = 0; s.ball.vz = 0; s.ball.vy = 0;
        if (p.keeper && p.id !== s.selected[0] && p.cooldown === 0 && p.protection <= .6) {
          const old = s.selected[p.side]; s.selected[p.side] = p.id;
          applyAction(s, p.side, { ...neutralInput(), action: "pass" });
          s.selected[p.side] = old;
        }
      }
    } else {
      this.syncBody(); this.world.step(dt);
      const b = s.ball; b.x = this.body.position.x; b.z = this.body.position.z; b.height = Math.max(.35, this.body.position.y);
      b.vx = this.body.velocity.x; b.vz = this.body.velocity.z; b.vy = this.body.velocity.y;
      s.pickupDelay = Math.max(0, s.pickupDelay - dt);
      if (Math.abs(b.x) > 32 && Math.abs(b.z) < FIELD.goalWidth / 2 && b.height < FIELD.goalHeight) {
        recordGoal(s, b.x > 0 ? 0 : 1); return;
      }
      if (Math.abs(b.x) > 32 || Math.abs(b.z) > 21) {
        if (s.mode === "amical") { restartOut(s); return; }
        if (Math.abs(b.x) > 32) { b.x = clamp(b.x, -32, 32); b.vx *= -.5; }
        if (Math.abs(b.z) > 21) { b.z = clamp(b.z, -21, 21); b.vz *= -.5; }
      }
      const nearest = [...s.players].sort((a, c) => distance(a, b) - distance(c, b)).find(p =>
        !(p.id === s.lastKicker && s.pickupDelay > 0) &&
        distance(p, b) < (p.keeper ? (p.animation > 0 ? FEEL.keeperDive : 1.7) : .9) && b.height < (p.keeper ? 2.7 : .9));
      if (nearest) {
        s.owner = nearest.id; s.lastTouch = nearest.side;
        if (nearest.keeper) { if (nearest.side === 0) s.saves++; nearest.protection = 1; emit(s, "save"); }
        if (!nearest.keeper || s.mode === "gardien") s.selected[nearest.side] = nearest.id;
      }
      if (s.mode === "gardien" && s.owner === keeperId(0)) {
        s.restart += dt; if (s.restart > 1.5) resetDrill(s);
      }
    }
  }
}

export function safeInput(value: unknown): Input | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v['x'] !== "number" || !Number.isFinite(v['x']) || typeof v['z'] !== "number" || !Number.isFinite(v['z'])) return null;
  const actions: Action[] = ["pass", "shoot", "dribble", "tackle", "switch"];
  return { x: clamp(v['x'], -1, 1), z: clamp(v['z'], -1, 1), sprint: v['sprint'] === true,
    action: actions.includes(v['action'] as Action) ? v['action'] as Action : null };
}
