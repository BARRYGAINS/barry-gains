import { createFileRoute } from "@tanstack/react-router";
import { Trophy } from "lucide-react";
import { FeaturePreview } from "@/components/coming-soon";

export const Route = createFileRoute("/_authenticated/tournois")({
  head: () => ({
    meta: [
      { title: "Tournois de football · BARRY GAINS" },
      { name: "description", content: "Compétitions, inscriptions, matchs et classements de football." },
      { property: "og:title", content: "Tournois de football · BARRY GAINS" },
      { property: "og:description", content: "Inscrivez-vous, jouez, gagnez des prix." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <FeaturePreview
      icon={Trophy}
      title="Tournois de football"
      intro="Participez à des compétitions de football : inscrivez-vous, suivez le calendrier des matchs et le classement en direct."
      points={[
        "Création de compétitions par les organisateurs.",
        "Inscription des joueurs et des équipes.",
        "Calendrier des matchs, scores et classement.",
        "Prix annoncés à l'avance pour les gagnants.",
      ]}
      rulesTitle="Règles des tournois"
      rules={[
        "Le règlement et les prix sont publiés avant l'ouverture des inscriptions.",
        "Les résultats sont confirmés par l'organisateur.",
        "Les prix sont crédités après validation du classement final.",
      ]}
    />
  ),
});
