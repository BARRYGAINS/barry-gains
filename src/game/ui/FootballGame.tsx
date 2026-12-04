import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Copy, Pause, Play, Video, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input as TextInput } from "@/components/ui/input";
import FootballScene from "../scene/FootballScene";
import TouchControls from "./TouchControls";
import { FootballAudio } from "../audio/mixer";
import { readPalette, type Kit, type Palette } from "../scene/palette";
import { FootballSimulation, neutralInput, type MatchState, type Mode } from "../sim/football";
import { useFriendlyRoom, type Room } from "../network/useFriendlyRoom";
import { validRoomCode } from "../network/protocol";

const KITS: { kit: Kit; name: string }[] = [
  { kit: "violet", name: "Barry Violet" }, { kit: "coral", name: "Conakry Rouge" },
  { kit: "mint", name: "Kaloum Vert" }, { kit: "gold", name: "Fouta Or" },
];
const MODES: { mode: Mode; label: string; text: string }[] = [
  { mode: "attaque", label: "Attaque", text: "Tirs et dribbles face au but" },
  { mode: "defense", label: "Défense", text: "Tacles pour récupérer le ballon" },
  { mode: "gardien", label: "Gardien", text: "Arrêter les tirs adverses" },
];
type Screen = "menu" | "equipes" | "salon" | "match";
type Kind = "ia" | "ligne" | "entrainement";
const clock = (s: MatchState) => { const r = Math.max(0, Math.ceil(s.duration - s.elapsed)); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`; };
const kitName = (k: Kit) => KITS.find(x => x.kit === k)?.name ?? k;

export default function FootballGame() {
  const [screen, setScreen] = useState<Screen>("menu");
  const [kind, setKind] = useState<Kind>("ia");
  const [mode, setMode] = useState<Mode>("amical");
  const [kits, setKits] = useState<[Kit, Kit]>(["violet", "coral"]);
  const [room, setRoom] = useState<Room | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [session, setSession] = useState(0);
  const [palette, setPalette] = useState<Palette | null>(null);
  useEffect(() => setPalette(readPalette()), []);
  const audio = useMemo(() => new FootballAudio(), []);

  const start = (k: Kind, m: Mode = "amical") => { setKind(k); setMode(m); void audio.start(); setScreen(k === "entrainement" ? "match" : "equipes"); setSession(n => n + 1); };

  if (!palette) return null;
  if (screen === "match" || (screen === "salon" && room)) {
    return <Match key={session} kind={kind} mode={mode} kits={kits} palette={palette} audio={audio} room={kind === "ligne" ? room : null}
      onQuit={() => { setRoom(null); setScreen("menu"); }} onReplay={() => setSession(n => n + 1)} />;
  }
  return <div className="football-shell grid-glow overflow-y-auto">
    <div className="mx-auto flex min-h-full max-w-lg flex-col gap-5 p-5 pt-[max(20px,env(safe-area-inset-top))]">
      <div className="flex items-center gap-3">
        {screen === "menu"
          ? <Button asChild variant="ghost" size="icon" aria-label="Retour aux tournois"><Link to="/tournois"><ArrowLeft /></Link></Button>
          : <Button variant="ghost" size="icon" aria-label="Retour au menu" onClick={() => setScreen("menu")}><ArrowLeft /></Button>}
        <div><p className="text-xs uppercase tracking-widest text-primary-glow">Barry Gains</p><h1 className="text-2xl font-bold">Football 3D</h1></div>
      </div>

      {screen === "menu" && <>
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">MATCH AMICAL</h2>
          <Button variant="hero" className="h-14 w-full justify-start text-base" onClick={() => start("ia")}>Contre l’ordinateur</Button>
          <Button variant="glass" className="h-14 w-full justify-start text-base" onClick={() => { setKind("ligne"); setScreen("equipes"); }}>Contre un ami en ligne</Button>
        </section>
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">ENTRAÎNEMENT</h2>
          <div className="grid gap-2">{MODES.map(m => <button key={m.mode} type="button" onClick={() => start("entrainement", m.mode)}
            className="rounded-lg border border-border bg-card p-3 text-left hover:border-primary">
            <span className="font-semibold">{m.label}</span><span className="block text-xs text-muted-foreground">{m.text}</span></button>)}</div>
        </section>
        <section className="rounded-lg border border-border bg-card p-3 text-xs text-muted-foreground">
          <h2 className="mb-1 font-semibold text-foreground">TOURNOIS</h2>
          Les compétitions officielles sont organisées uniquement par l’administrateur dans la rubrique Tournois. Les amicaux et l’entraînement ne changent aucun résultat ni aucun gain.
        </section>
      </>}

      {screen === "equipes" && <>
        <h2 className="text-lg font-semibold">Choisissez les équipes et maillots</h2>
        {([0, 1] as const).map(side => <div key={side} className="space-y-2">
          <p className="text-sm text-muted-foreground">{side === 0 ? "Votre équipe" : kind === "ligne" ? "Équipe de votre ami" : "Adversaire"}</p>
          <div className="grid grid-cols-2 gap-2">{KITS.map(k => <button key={k.kit} type="button" aria-pressed={kits[side] === k.kit}
            disabled={kits[side === 0 ? 1 : 0] === k.kit}
            onClick={() => setKits(prev => side === 0 ? [k.kit, prev[1]] : [prev[0], k.kit])}
            className="flex items-center gap-2 rounded-lg border border-border bg-card p-3 text-sm disabled:opacity-40 aria-pressed:border-primary aria-pressed:bg-primary/15">
            <span className="football-team-dot" data-kit={k.kit} />{k.name}</button>)}</div>
        </div>)}
        {kind === "ia"
          ? <Button variant="hero" className="h-12" onClick={() => start("ia")}>Coup d’envoi</Button>
          : <div className="space-y-3 rounded-lg border border-border bg-card p-4">
            <Button variant="hero" className="h-12 w-full" onClick={() => { const code = crypto.randomUUID(); void audio.start(); setRoom({ code, host: true, playerId: code }); setKind("ligne"); setSession(n => n + 1); setScreen("salon"); }}>Créer un salon</Button>
            <p className="text-center text-xs text-muted-foreground">ou rejoindre avec le code reçu</p>
            <form className="flex gap-2" onSubmit={e => { e.preventDefault(); const code = joinCode.trim(); if (!validRoomCode(code)) return;
              void audio.start(); setRoom({ code, host: false, playerId: crypto.randomUUID() }); setKind("ligne"); setSession(n => n + 1); setScreen("salon"); }}>
              <TextInput aria-label="Code du salon" placeholder="Code du salon" value={joinCode} onChange={e => setJoinCode(e.target.value)} />
              <Button type="submit" disabled={!validRoomCode(joinCode.trim())}>Rejoindre</Button>
            </form>
          </div>}
      </>}
    </div>
  </div>;
}

function Match({ kind, mode, kits, palette, audio, room, onQuit, onReplay }: { kind: Kind; mode: Mode; kits: [Kit, Kit]; palette: Palette; audio: FootballAudio; room: Room | null; onQuit: () => void; onReplay: () => void }) {
  const sim = useMemo(() => new FootballSimulation(kind === "entrainement" ? mode : "amical"), [kind, mode]);
  const input = useRef(neutralInput()); const paused = useRef(false);
  const [hud, setHud] = useState<MatchState>(() => sim.snapshot());
  const [isPaused, setPaused] = useState(false); const [ready, setReady] = useState(false);
  const [muted, setMuted] = useState(false); const [view, setView] = useState<"large" | "proche">("large");
  const online = useFriendlyRoom(room, sim, input, paused);
  const side = room && !room.host ? 1 : 0;
  const isOnline = room !== null;
  const waiting = isOnline && online.connection !== "playing";
  const togglePause = (v: boolean) => { paused.current = v; setPaused(v); };
  const finished = hud.phase === "finished";
  const mine = hud.score[side]; const theirs = hud.score[side === 0 ? 1 : 0];
  return <div className="football-shell" data-scene-ready={ready ? "true" : undefined}>
    <div className="football-scene"><FootballScene sim={sim} input={input} paused={paused} online={isOnline} side={side} palette={palette} kits={kits} audio={audio}
      view={view} onHud={s => setHud({ ...s, score: [...s.score] as [number, number] })} onReady={() => setReady(true)} /></div>
    <div className="football-hud">
      <div className="flex items-start justify-between gap-2">
        <Button variant="glass" size="icon" aria-label="Pause" onClick={() => togglePause(true)}><Pause /></Button>
        <div className="football-score" aria-label="Tableau de score">
          <div className="flex items-center gap-2 font-bold"><span className="football-team-dot" data-kit={kits[0]} />
            <span data-testid="score">{hud.score[0]} - {hud.score[1]}</span><span className="football-team-dot" data-kit={kits[1]} /></div>
          <div className="text-xs text-muted-foreground" data-testid="chrono">{hud.mode === "amical" ? clock(hud) : `Entraînement · ${MODES.find(m => m.mode === hud.mode)?.label ?? ""}`}</div>
        </div>
        <Button variant="glass" size="icon" aria-label={view === "large" ? "Caméra proche" : "Caméra large"} onClick={() => setView(v => v === "large" ? "proche" : "large")}><Video /></Button>
      </div>
      {hud.phase === "goal" && <p className="mt-16 text-center text-5xl font-black text-primary-glow drop-shadow-lg">BUT !</p>}
      <TouchControls input={input} disabled={isPaused || finished || waiting || !ready} />
      {!ready && <div className="football-overlay"><p>Chargement du stade…</p></div>}
      {waiting && ready && !finished && room && <div className="football-overlay"><div className="football-dialog space-y-3" role="dialog" aria-label="Salon en ligne">
        <h2 className="text-lg font-bold">{online.connection === "full" ? "Salon complet" : online.connection === "closed" ? "Match interrompu" : online.connection === "interrupted" ? "Connexion perdue, reconnexion…" : room.host ? "En attente de votre ami" : "Connexion au salon…"}</h2>
        {room.host && online.connection !== "closed" && <><p className="text-sm text-muted-foreground">Envoyez ce code à votre ami. Il ouvre « Jouer au football » → « Contre un ami en ligne » → Rejoindre.</p>
          <code className="block break-all rounded bg-muted p-2 text-xs" data-testid="room-code">{room.code}</code>
          <Button variant="glass" className="w-full" onClick={() => void navigator.clipboard?.writeText(room.code)}><Copy /> Copier le code</Button></>}
        <Button variant="ghost" className="w-full" onClick={onQuit}>Quitter</Button>
      </div></div>}
      {isPaused && !finished && <div className="football-overlay"><div className="football-dialog space-y-3" role="dialog" aria-label="Pause">
        <h2 className="text-xl font-bold">Pause</h2>
        {isOnline && <p className="text-xs text-muted-foreground">En ligne, le match continue pour votre ami tant que vous êtes en pause.</p>}
        <Button variant="hero" className="w-full" onClick={() => togglePause(false)}><Play /> Reprendre</Button>
        <Button variant="glass" className="w-full" onClick={() => { const m = !muted; setMuted(m); audio.mute(m); }}>{muted ? <><Volume2 /> Activer le son</> : <><VolumeX /> Couper le son</>}</Button>
        {!isOnline && <Button variant="glass" className="w-full" onClick={onReplay}>Recommencer</Button>}
        <Button variant="ghost" className="w-full" onClick={onQuit}>Quitter le match</Button>
      </div></div>}
      {finished && <div className="football-overlay"><div className="football-dialog space-y-3 text-center" role="dialog" aria-label="Résultat">
        <p className="text-sm text-muted-foreground">Fin du match amical</p>
        <h2 className="text-3xl font-black">{mine > theirs ? "Victoire !" : mine < theirs ? "Défaite" : "Match nul"}</h2>
        <p className="text-2xl font-bold">{kitName(kits[0])} {hud.score[0]} - {hud.score[1]} {kitName(kits[1])}</p>
        <p className="text-xs text-muted-foreground">Passes {hud.passes} · Tirs {hud.shots} · Tacles {hud.tackles} · Arrêts {hud.saves}</p>
        <p className="text-xs text-muted-foreground">Match amical : aucun gain et aucun effet sur les tournois.</p>
        {!isOnline && <Button variant="hero" className="w-full" onClick={onReplay}>Rejouer</Button>}
        <Button variant="ghost" className="w-full" onClick={onQuit}>Menu du jeu</Button>
      </div></div>}
    </div>
  </div>;
}
