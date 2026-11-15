import { createFileRoute } from "@tanstack/react-router";
import { ShoppingBag } from "lucide-react";
import { FeaturePreview } from "@/components/coming-soon";

export const Route = createFileRoute("/_authenticated/boutique")({
  head: () => ({
    meta: [
      { title: "Boutique digitale · BARRY GAINS" },
      { name: "description", content: "Achetez et vendez des produits numériques en GNF." },
      { property: "og:title", content: "Boutique digitale · BARRY GAINS" },
      { property: "og:description", content: "Produits numériques : guides, formations, modèles." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <FeaturePreview
      icon={ShoppingBag}
      title="Boutique digitale"
      intro="Vendez vos créations numériques (guides, formations, modèles, musique…) et achetez celles des autres membres."
      points={[
        "Mise en vente de vos produits avec prix en GNF.",
        "Paiement par Orange Money, MTN Mobile Money ou carte bancaire.",
        "Téléchargement sécurisé après achat.",
      ]}
      rulesTitle="Règles de la boutique"
      rules={[
        "Chaque produit est vérifié avant d'être mis en vente.",
        "Le revenu d'une vente est crédité après confirmation du paiement.",
        "Les frais éventuels sont affichés avant la mise en vente.",
      ]}
    />
  ),
});
