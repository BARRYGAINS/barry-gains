import { createFileRoute } from "@tanstack/react-router";
import { ClipboardList } from "lucide-react";
import { FeaturePreview } from "@/components/coming-soon";

export const Route = createFileRoute("/_authenticated/sondages")({
  head: () => ({
    meta: [
      { title: "Sondages rémunérés · BARRY GAINS" },
      { name: "description", content: "Répondez à des sondages et recevez des récompenses validées en GNF." },
      { property: "og:title", content: "Sondages rémunérés · BARRY GAINS" },
      { property: "og:description", content: "Donnez votre avis, gagnez des récompenses vérifiées." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <FeaturePreview
      icon={ClipboardList}
      title="Sondages rémunérés"
      intro="Répondez à des sondages d'entreprises et d'organisations, et recevez une récompense en GNF pour chaque participation valide."
      points={[
        "Liste des sondages disponibles avec leur récompense affichée à l'avance.",
        "Durée estimée et nombre de places pour chaque sondage.",
        "Suivi de vos participations et de leur statut.",
      ]}
      rules={[
        "La récompense est affichée avant de commencer le sondage.",
        "Chaque réponse est vérifiée (réponses cohérentes, pas de doublon).",
        "Après validation, le montant est crédité dans votre portefeuille.",
        "Une réponse rejetée est indiquée avec son motif.",
      ]}
    />
  ),
});
