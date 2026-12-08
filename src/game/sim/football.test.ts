import { describe, expect, it } from "vitest";
import { applyAction, createMatch, FEEL, finishMatch, FootballSimulation, movePlayer, neutralInput, recordGoal, safeInput } from "./football";

describe("Football jouable", () => {
  it("aligne deux équipes de onze avec un gardien chacune", () => {
    const s = createMatch(); expect(s.players).toHaveLength(22);
    expect(s.players.filter(p => p.side === 0 && p.keeper)).toHaveLength(1);
    expect(s.players.filter(p => p.side === 1 && p.keeper)).toHaveLength(1);
  });
  it("déplace dans les mêmes axes pour joystick et clavier", () => {
    const s = createMatch(); const p = s.players[1]; if (!p) throw new Error("Joueur absent");
    const x = p.x; const z = p.z; movePlayer(p, { ...neutralInput(), x: 1, z: -1 }, 1);
    expect(p.x).toBeGreaterThan(x); expect(p.z).toBeLessThan(z);
    expect(Math.hypot(p.x - x, p.z - z)).toBeCloseTo(FEEL.run);
  });
  it("le sprint accélère et consomme de l’endurance", () => {
    const p = createMatch().players[1]; if (!p) throw new Error("Joueur absent");
    movePlayer(p, { ...neutralInput(), x: 1, sprint: true }, 1);
    expect(p.vx).toBe(FEEL.sprint); expect(p.stamina).toBe(78);
  });
  it("passe à un coéquipier et libère le ballon", () => {
    const s = createMatch(); applyAction(s, 0, { ...neutralInput(), action: "pass" });
    expect(s.owner).toBeNull(); expect(s.passes).toBe(1); expect(s.selected[0]).not.toBe(1);
    expect(Math.hypot(s.ball.vx, s.ball.vz)).toBeCloseTo(FEEL.pass);
  });
  it("tire vers le but adverse", () => {
    const s = createMatch(); applyAction(s, 0, { ...neutralInput(), action: "shoot" });
    expect(s.shots).toBe(1); expect(s.ball.vx).toBeGreaterThan(20); expect(s.owner).toBeNull();
  });
  it("dribble avec protection et coût d’endurance", () => {
    const s = createMatch(); applyAction(s, 0, { ...neutralInput(), action: "dribble" });
    expect(s.players[1]?.stamina).toBe(85); expect(s.players[1]?.protection).toBe(.85); expect(s.owner).toBe(1);
  });
  it("le tacle à portée récupère le ballon", () => {
    const s = createMatch(); const p = s.players.find(q => q.id === 12); if (!p) throw new Error("Joueur absent");
    p.x = -1; p.z = 1; s.owner = 12;
    applyAction(s, 0, { ...neutralInput(), action: "tackle" }); expect(s.owner).toBe(1); expect(s.tackles).toBe(1);
  });
  it("un but n’est compté qu’une fois avant la remise en jeu", () => {
    const s = createMatch(); recordGoal(s, 0); recordGoal(s, 0);
    expect(s.score).toEqual([1, 0]); expect(s.phase).toBe("goal");
  });
  it("détecte physiquement le franchissement du but", () => {
    const sim = new FootballSimulation(); sim.state.owner = null;
    sim.state.ball = { x: 31.9, z: 0, height: .4, vx: 20, vz: 0, vy: 0 };
    sim.step(.02); expect(sim.state.score[0]).toBe(1);
  });
  it("termine l’amical au chronomètre", () => {
    const s = createMatch(); s.elapsed = s.duration; finishMatch(s); expect(s.phase).toBe("finished");
  });
  it("ne termine pas l’entraînement au chronomètre", () => {
    const s = createMatch("gardien"); s.elapsed = 1000; finishMatch(s); expect(s.phase).toBe("playing");
    expect(s.selected[0]).toBe(0);
  });
  it("rejette les commandes non numériques et borne les déplacements", () => {
    expect(safeInput({ x: NaN, z: 0 })).toBeNull();
    expect(safeInput({ x: 15, z: -8, sprint: true, action: "forged" })).toEqual({ x: 1, z: -1, sprint: true, action: null });
  });
  it("garde une simulation longue dans les limites sans valeurs invalides", () => {
    const sim = new FootballSimulation();
    for (let i = 0; i < 12000; i++) sim.step(1 / 60);
    expect(sim.state.phase).toBe("finished");
    expect(sim.state.elapsed).toBe(180);
    expect(sim.state.players.every(p => Number.isFinite(p.x) && Math.abs(p.x) <= 31.4 && Math.abs(p.z) <= 20.4)).toBe(true);
  });
});