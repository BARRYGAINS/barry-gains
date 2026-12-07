import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { CalendarClock, Swords } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { myOfficialMatchesQuery, type MyOfficialMatch } from "@/lib/queries";
import { matchWindow } from "./official";

const when = (iso: string) => new Date(iso).toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** Liste les matchs de tournoi du joueur et ouvre la rencontre dans le jeu à l'heure prévue. */
export default function OfficialMatches({ onPlay }: { onPlay: (m: MyOfficialMatch, userId: string) => void }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null)); const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const { data, isLoading, error } = useQuery({ ...myOfficialMatchesQuery(userId ?? ""), enabled: !!userId });
  const join = async (m: MyOfficialMatch) => {
    if (!userId) return;
    const { error: e } = await supabase.rpc("join_football_game", { _match_id: m.id });
    if (e) { toast.error(e.message); return; }
    onPlay(m, userId);
  };
  return <section className="space-y-2" aria-label="Mes matchs de tournoi">
    <h2 className="text-sm font-semibold text-muted-foreground">MES MATCHS DE TOURNOI</h2>
    {isLoading || !userId ? <p className="text-xs text-muted-foreground">Chargement…</p>
      : error ? <p className="text-xs text-destructive">Impossible de charger vos matchs.</p>
      : !data?.length ? <p className="rounded-lg border border-border bg-card p-3 text-xs text-muted-foreground">Aucun match programmé. Inscrivez votre équipe à un tournoi ; après validation et tirage par l’administrateur, vos rencontres apparaîtront ici.</p>
      : <ul className="space-y-2">{data.map(m => {
        const w = matchWindow(m.scheduledAt, now);
        return <li key={m.id} className="space-y-2 rounded-lg border border-border bg-card p-3">
          <p className="text-[11px] uppercase tracking-wider text-primary-glow">{m.tournamentTitle}{m.round ? ` · ${m.round}` : ""}</p>
          <p className="flex items-center gap-2 font-semibold"><Swords className="size-4 shrink-0" /><span className="min-w-0">{m.myTeam} <span className="text-muted-foreground">contre</span> {m.opponent}</span></p>
          <p className="flex items-center gap-2 text-xs text-muted-foreground"><CalendarClock className="size-3.5 shrink-0" />{m.scheduledAt ? when(m.scheduledAt) : "Date et heure pas encore fixées"}{m.venue ? ` · ${m.venue}` : ""}</p>
          {m.status === "joue" ? <p className="text-sm font-semibold">Résultat : {m.homeScore} – {m.awayScore}</p>
            : m.status === "annule" ? <p className="text-xs text-muted-foreground">Match annulé</p>
            : w === "ouvert" ? <Button variant="hero" className="w-full" onClick={() => void join(m)}>Participer au match</Button>
            : <Button variant="glass" className="w-full" disabled>{w === "bientot" ? "Ouvre 15 min avant l’heure du match" : w === "passe" ? "Délai dépassé : voir l’organisateur" : "En attente de programmation"}</Button>}
        </li>;
      })}</ul>}
  </section>;
}
