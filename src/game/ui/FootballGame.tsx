import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Copy, Maximize, Pause, Play, Smartphone, Video, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input as TextInput } from "@/components/ui/input";
import FootballScene from "../scene/FootballScene";
import TouchControls from "./TouchControls";
import { FootballAudio } from "../audio/mixer";
import { readPalette, type Kit, type Palette } from "../scene/palette";
import { FootballSimulation, neutralInput, type MatchState, type Mode } from "../sim/football";
import { useFriendlyRoom, type Room } from "../network/useFriendlyRoom";
import { validRoomCode } from "../network/protocol";
import { enterLandscape, needsLandscape } from "./display";
import MatchRadar from "./MatchRadar";
import OfficialMatches from "./OfficialMatches";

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
  const shell = useRef<HTMLDivElement>(null);
  const launch = () => { void enterLandscape(shell.current); void audio.start(); setScreen("match"); setSession(n => n + 1); };

  const start = (k: Kind, m: Mode = "amical") => { setKind(k); setMode(m); void audio.start(); setScreen(k === "entrainement" ? "match" : "equipes"); setSession(n => n + 1); };

  if (!palette) return null;
  if (screen === "match" || (screen === "salon" && room)) {
    return <Match key={session} kind={kind} mode={mode} kits={kits} palette={palette} audio={audio} room={kind === "ligne" ? room : null}
      onQuit={() => { setRoom(null); setScreen("menu"); }} onReplay={() => setSession(n => n + 1)} />;
  }
  return <div ref={shell} className="football-shell grid-glow overflow-y-auto">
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
          <div className="grid gap-2">{MODES.map(m => <Button key={m.mode} variant="glass" onClick={() => { void enterLandscape(shell.current); start("entrainement", m.mode); }}
            className="h-auto flex-col items-start p-3 text-left">
            <span className="font-semibold">{m.label}</span><span className="block text-xs text-muted-foreground">{m.text}</span></Button>)}</div>
        </section>
        <OfficialMatches onPlay={(m, uid) => { void enterLandscape(shell.current); void audio.start();
          setRoom({ code: m.id, host: m.homeCaptain === uid, playerId: m.homeCaptain === uid ? m.id : uid, official: { label: `${m.myTeam} contre ${m.opponent}` } });
          setKind("ligne"); setSession(n => n + 1); setScreen("salon"); }} />
        <Button asChild variant="ghost"><Link to="/tournois">Mes tournois</Link></Button>
      </>}

      {screen === "equipes" && <>
        <h2 className="text-lg font-semibold">Choisissez les équipes et maillots</h2>
        {([0, 1] as const).map(side => <div key={side} className="space-y-2">
          <p className="text-sm text-muted-foreground">{side === 0 ? "Votre équipe" : kind === "ligne" ? "Équipe de votre ami" : "Adversaire"}</p>
          <div className="grid grid-cols-2 gap-2">{KITS.map(k => <Button variant="glass" key={k.kit} type="button" aria-pressed={kits[side] === k.kit}
            disabled={kits[side === 0 ? 1 : 0] === k.kit}
            onClick={() => setKits(prev => side === 0 ? [k.kit, prev[1]] : [prev[0], k.kit])}
            className="h-auto justify-start whitespace-normal p-3 text-sm disabled:opacity-40 aria-pressed:border-primary aria-pressed:bg-primary/15">
            <span className="football-team-dot shrink-0" data-kit={k.kit} />{k.name}</Button>)}</div>
        </div>)}
        {kind === "ia"
          ? <Button variant="hero" className="h-12" onClick={launch}>Coup d’envoi</Button>
          : <div className="space-y-3 rounded-lg border border-border bg-card p-4">
            <Button variant="hero" className="h-12 w-full" onClick={() => { const code = crypto.randomUUID(); void enterLandscape(shell.current); void audio.start(); setRoom({ code, host: true, playerId: code }); setKind("ligne"); setSession(n => n + 1); setScreen("salon"); }}>Créer un salon</Button>
            <p className="text-center text-xs text-muted-foreground">ou rejoindre avec le code reçu</p>
            <form className="flex gap-2" onSubmit={e => { e.preventDefault(); const code = joinCode.trim(); if (!validRoomCode(code)) return;
              void enterLandscape(shell.current); void audio.start(); setRoom({ code, host: false, playerId: crypto.randomUUID() }); setKind("ligne"); setSession(n => n + 1); setScreen("salon"); }}>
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
  const [muted, setMuted] = useState(false); const [view, setView] = useState<"large" | "proche">("proche");
  const [portrait, setPortrait] = useState(false);
  const matchShell = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const update = () => setPortrait(needsLandscape(window.innerWidth, window.innerHeight, matchMedia("(pointer: coarse)").matches));
    update(); window.addEventListener("resize", update);
    return () => { window.removeEventListener("resize", update); screen.orientation?.unlock?.(); };
  }, []);
  const online = useFriendlyRoom(room, sim, input, paused);
  const side = room && !room.host ? 1 : 0;
  const isOnline = room !== null;
  const waiting = isOnline && online.connection !== "playing";
  const togglePause = (v: boolean) => setPaused(v);
  useEffect(() => { paused.current = isPaused || portrait || !ready; }, [isPaused, portrait, ready]);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const debug = { get state() { return sim.snapshot(); }, get input() { return { ...input.current }; }, get connection() { return online.connection; },
      sim: (seconds: number) => { for (let t = 0; t < Math.min(seconds, 180); t += .05) sim.step(.05, input.current); } };
    const win = window as Window & { __game?: typeof debug };
    win.__game = debug;
    return () => { if (win.__game === debug) delete win.__game; };
  }, [sim, online.connection]);
  const finished = hud.phase === "finished";
  const mine = hud.score[side]; const theirs = hud.score[side === 0 ? 1 : 0];
  return <div ref={matchShell} className="football-shell" data-scene-ready={ready ? "true" : undefined}>
    <div className="football-scene"><FootballScene sim={sim} input={input} paused={paused} online={isOnline} side={side} palette={palette} kits={kits} audio={audio}
      view={view} onHud={s => setHud({ ...s, score: [...s.score] as [number, number] })} onReady={() => setReady(true)} /></div>
    <div className="football-hud">
      <div className="flex items-start justify-between gap-2">
        <div className="flex gap-2"><Button variant="glass" size="icon" aria-label="Pause" onClick={() => togglePause(true)}><Pause /></Button>
          <Button variant="glass" size="icon" aria-label="Plein écran" onClick={() => void enterLandscape(matchShell.current)}><Maximize /></Button></div>
        <div className="football-score" aria-label="Tableau de score">
          <div className="flex items-center gap-2 font-bold"><span className="football-team-dot" data-kit={kits[0]} />
            <span data-testid="score">{hud.score[0]} - {hud.score[1]}</span><span className="football-team-dot" data-kit={kits[1]} /></div>
          <div className="text-xs text-muted-foreground" data-testid="chrono">{hud.mode === "amical" ? clock(hud) : `Entraînement · ${MODES.find(m => m.mode === hud.mode)?.label ?? ""}`}</div>
        </div>
        <Button variant="glass" size="icon" aria-label={view === "large" ? "Caméra proche" : "Caméra large"} onClick={() => setView(v => v === "large" ? "proche" : "large")}><Video /></Button>
      </div>
      {hud.phase === "goal" && <p className="mt-16 text-center text-5xl font-black text-primary-glow drop-shadow-lg">BUT !</p>}
      <MatchRadar state={hud} kits={kits} />
      <TouchControls input={input} disabled={portrait || isPaused || finished || waiting || !ready} />
      {!ready && <div className="football-overlay"><p>Chargement du stade…</p></div>}
      {waiting && ready && !finished && room && <div className="football-overlay"><div className="football-dialog space-y-3" role="dialog" aria-label="Salon en ligne">
        <h2 className="text-lg font-bold">{online.connection === "full" ? "Salon complet" : online.connection === "closed" ? "Match interrompu" : online.connection === "interrupted" ? "Connexion perdue, reconnexion…" : room.host ? "En attente de votre ami" : "Connexion au salon…"}</h2>
        {room.official && online.connection !== "closed" && <p className="text-sm text-muted-foreground">Match de tournoi · {room.official.label}. En attente de votre adversaire : il doit cliquer sur « Participer au match » depuis son téléphone.</p>}
        {room.host && !room.official && online.connection !== "closed" && <><p className="text-sm text-muted-foreground">Envoyez ce code à votre ami. Il ouvre « Jouer au football » → « Contre un ami en ligne » → Rejoindre.</p>
          <code className="block break-all rounded bg-muted p-2 text-xs" data-testid="room-code">{room.code}</code>
          <Button variant="glass" className="w-full" onClick={() => void navigator.clipboard?.writeText(room.code)}><Copy /> Copier le code</Button></>}
        <Button variant="ghost" className="w-full" onClick={onQuit}>Quitter</Button>
      </div></div>}
      {isPaused && !finished && <div className="football-overlay"><div className="football-dialog space-y-3" role="dialog" aria-label="Pause">
        <h2 className="text-xl font-bold">Pause</h2>
        {isOnline && <p className="text-xs text-muted-foreground">Vos commandes sont suspendues. Si vous hébergez le salon, le match est aussi suspendu.</p>}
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
        <p className="text-xs text-muted-foreground">{room?.official ? "Match de tournoi : l’administrateur vérifie puis enregistre ce score dans le calendrier et le classement." : "Match amical : aucun gain et aucun effet sur les tournois."}</p>
        {!isOnline && <Button variant="hero" className="w-full" onClick={onReplay}>Rejouer</Button>}
        <Button variant="ghost" className="w-full" onClick={onQuit}>Menu du jeu</Button>
      </div></div>}
      {portrait && <div className="football-overlay football-orientation" role="dialog" aria-label="Tourner le téléphone">
        <div className="flex max-w-xs flex-col items-center gap-4 text-center">
          <Smartphone className="size-16 rotate-90 text-primary-glow" />
          <h2 className="text-lg font-bold">Tournez votre téléphone</h2>
          <p className="text-sm text-muted-foreground">Le match se joue à l’horizontale.</p>
          <Button variant="hero" onClick={() => void enterLandscape(matchShell.current)}><Maximize /> Plein écran</Button>
          <Button variant="ghost" onClick={onQuit}><ArrowLeft /> Retour</Button>
        </div>
      </div>}
    </div>
  </div>;
}
