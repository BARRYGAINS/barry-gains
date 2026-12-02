import { useEffect, useRef, type MutableRefObject, type PointerEvent } from "react";
import { ArrowLeftRight, Crosshair, Footprints, Send, Shield, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { neutralInput, type Action, type Input } from "../sim/football";

export default function TouchControls({ input, disabled }: { input: MutableRefObject<Input>; disabled: boolean }) {
  const knob = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const keys = useRef(new Set<string>());
  useEffect(() => {
    if (disabled) { input.current = neutralInput(); return; }
    const update = () => {
      input.current.x = (keys.current.has("ArrowRight") || keys.current.has("KeyD") ? 1 : 0) - (keys.current.has("ArrowLeft") || keys.current.has("KeyA") ? 1 : 0);
      input.current.z = (keys.current.has("ArrowDown") || keys.current.has("KeyS") ? 1 : 0) - (keys.current.has("ArrowUp") || keys.current.has("KeyW") ? 1 : 0);
      input.current.sprint = keys.current.has("ShiftLeft") || keys.current.has("ShiftRight");
    };
    const mapped: Record<string, Action> = { KeyJ: "pass", Space: "shoot", KeyK: "dribble", KeyL: "tackle", KeyQ: "switch" };
    const down = (e: KeyboardEvent) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName)) return;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
      keys.current.add(e.code); update();
      const action = mapped[e.code]; if (action && !e.repeat) input.current.action = action;
    };
    const up = (e: KeyboardEvent) => { keys.current.delete(e.code); update(); };
    const reset = () => { keys.current.clear(); input.current = neutralInput(); if (knob.current) knob.current.style.transform = "translate(0,0)"; pointer.current = null; };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", reset);
    return () => { reset(); window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", reset); document.removeEventListener("visibilitychange", reset); };
  }, [disabled, input]);
  function move(e: PointerEvent<HTMLDivElement>) {
    if (pointer.current !== e.pointerId || disabled) return;
    const box = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - box.left - box.width / 2; const dy = e.clientY - box.top - box.height / 2;
    const max = box.width * .28; const scale = Math.max(1, Math.hypot(dx, dy) / max);
    const x = dx / scale; const z = dy / scale;
    input.current.x = x / max; input.current.z = z / max;
    if (knob.current) knob.current.style.transform = `translate(${x}px,${z}px)`;
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null; input.current.x = 0; input.current.z = 0;
    if (knob.current) knob.current.style.transform = "translate(0,0)";
  }
  const actions = [
    { name: "Passe", action: "pass", icon: Send }, { name: "Tir", action: "shoot", icon: Crosshair },
    { name: "Dribble", action: "dribble", icon: Footprints }, { name: "Tacle", action: "tackle", icon: Shield },
    { name: "Sprint", action: "sprint", icon: Zap }, { name: "Changer", action: "switch", icon: ArrowLeftRight },
  ] as const;
  return <div className="football-controls">
    <div role="application" aria-label="Joystick de déplacement" aria-disabled={disabled} className="football-joystick"
      onPointerDown={e => { if (disabled || pointer.current !== null) return; pointer.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
      onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      <div className="football-knob" ref={knob} />
    </div>
    <div className="football-actions">{actions.map(a => <Button key={a.name} variant={a.action === "shoot" ? "hero" : "glass"}
      aria-label={a.name} title={a.name} disabled={disabled}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); if (a.action === "sprint") input.current.sprint = true; else input.current.action = a.action; }}
      onPointerUp={() => { if (a.action === "sprint") input.current.sprint = false; }}
      onPointerCancel={() => { if (a.action === "sprint") input.current.sprint = false; }}
      onLostPointerCapture={() => { if (a.action === "sprint") input.current.sprint = false; }}
      onClick={e => { if (e.detail === 0 && a.action !== "sprint") input.current.action = a.action; }}>
      <a.icon /><span>{a.name}</span>
    </Button>)}</div>
  </div>;
}