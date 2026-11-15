import { createFileRoute } from "@tanstack/react-router";
import { PlaySquare } from "lucide-react";
import { FeaturePreview } from "@/components/coming-soon";

export const Route = createFileRoute("/_authenticated/videos")({
  head: () => ({
    meta: [
      { title: "Vidéos récompensées · BARRY GAINS" },
      { name: "description", content: "Publiez vos vidéos et gagnez selon des règles transparentes." },
      { property: "og:title", content: "Vidéos récompensées · BARRY GAINS" },
      { property: "og:description", content: "Vos vidéos, vos vues, vos récompenses." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <FeaturePreview
      icon={PlaySquare}
      title="Vidéos récompensées"
      intro="Publiez vos vidéos sur BARRY GAINS. Les vues et interactions authentiques sont récompensées selon un barème public."
      points={[
        "Publication de vidéos depuis votre téléphone.",
        "Statistiques claires : vues, mentions j'aime, commentaires.",
        "Barème des récompenses publié ici avant l'ouverture.",
      ]}
      rules={[
        "Seules les vues et interactions réelles sont comptées (pas de robots, pas de vues répétées).",
        "Chaque vidéo est vérifiée avant publication (contenu respectueux et original).",
        "Les récompenses sont calculées selon le barème public, puis validées par l'équipe.",
        "Le montant validé apparaît dans votre portefeuille avec le détail.",
      ]}
    />
  ),
});
