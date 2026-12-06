import { createFileRoute } from "@tanstack/react-router";
import FootballGame from "@/game/ui/FootballGame";

export const Route = createFileRoute("/_authenticated/football")({
  ssr: false,
  head: () => ({ meta: [
    { title: "Jouer au football · BARRY GAINS" },
    { name: "description", content: "Match amical 3D contre l’ordinateur ou un ami en ligne, et entraînement." },
    { property: "og:title", content: "Jouer au football · BARRY GAINS" },
    { property: "og:description", content: "Football 3D en paysage, matchs amicaux et entraînement dans BARRY GAINS." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: FootballGame,
});
