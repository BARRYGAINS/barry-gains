import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FootballSimulation, neutralInput, safeInput, type Input, type MatchState } from "../sim/football";
import { readSnapshot } from "./protocol";

export type Room = { code: string; host: boolean; playerId: string; official?: { label: string } };
export type Connection = "connecting" | "waiting" | "playing" | "interrupted" | "full" | "closed";

/** One public, code-shared casual room. No account names, tokens, prizes or official scores are broadcast. */
export function useFriendlyRoom(room: Room | null, sim: FootballSimulation, input: MutableRefObject<Input>, paused: MutableRefObject<boolean>) {
  const [connection, setConnection] = useState<Connection>("connecting");
  const target = useRef<MatchState | null>(null);
  const remoteInput = useRef<Input>(neutralInput());
  const live = useRef(false);
  const error = useRef<string | null>(null);

  useEffect(() => {
    if (!room) return;
    let active = true; let guestId: string | null = null; let hostPresent = false;
    let receivedAt = performance.now(); let interruptedAt = 0; let lastSend = 0; let lastAction: string | null = null;
    let status: Connection = "connecting"; let sentSeq = 0; let receivedSeq = -1; let epoch = ""; let subscribed = false;
    const session = crypto.randomUUID();
    const change = (next: Connection) => {
      if (!active || next === status) return;
      status = next; live.current = next === "playing"; setConnection(next);
    };
    const channel = supabase.channel(`barry-friendly-v1:${room.code}`, {
      config: { broadcast: { self: false }, presence: { key: room.playerId } },
    });
    channel.on("presence", { event: "sync" }, () => {
      const roster = Object.entries(channel.presenceState<{ host: boolean; joined: number }>()).map(([id, metas]) => ({ id, ...metas[0] }));
      hostPresent = roster.some(p => p.id === room.code && p.host === true);
      const guests = roster.filter(p => p.id !== room.code && p.host === false).sort((a, b) => (a.joined ?? 0) - (b.joined ?? 0) || a.id.localeCompare(b.id));
      guestId = guests[0]?.id ?? null;
      if (!room.host && guestId !== null && guestId !== room.playerId) { change("full"); return; }
      if (hostPresent && guestId) { receivedAt = performance.now(); change("playing"); }
      else if (status === "playing" || status === "interrupted") {
        interruptedAt ||= performance.now(); change("interrupted");
      } else change("waiting");
    });
    channel.on("broadcast", { event: "input" }, ({ payload }) => {
      if (!room.host || !guestId || payload?.id !== guestId) return;
      const parsed = safeInput(payload?.input); if (!parsed) return;
      receivedAt = performance.now();
      const actionId = typeof payload?.actionId === "string" ? payload.actionId : null;
      if (actionId === lastAction) parsed.action = null;
      else lastAction = actionId;
      remoteInput.current = parsed;
      if (hostPresent && guestId && status !== "closed") { interruptedAt = 0; change("playing"); }
    });
    channel.on("broadcast", { event: "state" }, ({ payload }) => {
      if (room.host || payload?.id !== room.code || payload?.guest !== room.playerId || status === "closed") return;
      const parsed = readSnapshot(payload?.state); if (!parsed) return;
      const seq = typeof payload?.seq === "number" ? payload.seq : -1;
      if (payload?.epoch !== epoch) { epoch = String(payload?.epoch ?? ""); receivedSeq = -1; }
      if (seq <= receivedSeq) return;
      receivedSeq = seq; target.current = parsed; sim.state = parsed;
      receivedAt = performance.now(); interruptedAt = 0;
      change(payload?.paused === true ? "interrupted" : "playing");
    });
    channel.subscribe((state) => {
      console.info("[football-net]", state);
      if (state === "SUBSCRIBED") {
        subscribed = true;
        void channel.track({ host: room.host, joined: Date.now() }); change("waiting");
      } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") {
        subscribed = false; error.current = "Connexion au salon interrompue.";
        interruptedAt ||= performance.now(); change("interrupted");
      }
    });
    // One simulation driver online, capped at 20Hz; state and inputs travel at 8Hz, not per frame.
    const timer = setInterval(() => {
      if (!active || !subscribed || document.hidden || status === "full" || status === "closed") return;
      const now = performance.now();
      if (status === "playing" && now - receivedAt > 4000) {
        interruptedAt ||= now; change("interrupted"); remoteInput.current = neutralInput();
      }
      if (interruptedAt && now - interruptedAt > 30000) { change("closed"); return; }
      if (room.host && status === "playing" && !paused.current) {
        sim.step(.05, input.current, remoteInput.current);
        input.current.action = null; remoteInput.current.action = null;
      }
      if (now - lastSend < 125) return;
      lastSend = now;
      if (room.host && guestId) {
        void channel.send({ type: "broadcast", event: "state", payload: {
          id: room.code, guest: guestId, epoch: session, seq: ++sentSeq, paused: paused.current || status !== "playing", state: sim.snapshot(),
        } });
      } else if (!room.host && hostPresent && guestId === room.playerId) {
        const outgoing = paused.current ? neutralInput() : { ...input.current };
        const actionId = outgoing.action ? crypto.randomUUID() : null;
        void channel.send({ type: "broadcast", event: "input", payload: { id: room.playerId, input: outgoing, actionId } });
        input.current.action = null;
      }
    }, 50);
    return () => {
      active = false; live.current = false; target.current = null; clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [room, sim, input, paused]);
  return { connection, target, live, error };
}