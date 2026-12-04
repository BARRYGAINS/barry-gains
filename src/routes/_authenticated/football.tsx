import { createFileRoute } from "@tanstack/react-router";
import FootballGame from "@/game/ui/FootballGame";

export const Route = createFileRoute("/_authenticated/football")({
  ssr: false,
  head: () => ({ meta: [{ title: "Jouer au football · BARRY GAINS" }, { name: "description", content: "Match amical 3D contre l’ordinateur ou un ami en ligne, et entraînement." }] }),
  component: FootballGame,
});
