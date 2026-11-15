import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ClipboardList,
  ShoppingBag,
  PlaySquare,
  Trophy,
  Wallet,
  ShieldCheck,
  ArrowRight,
  BadgeCheck,
} from "lucide-react";
import heroImg from "@/assets/hero-barry.jpg";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { BrandMark, BrandName } from "@/components/brand";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BARRY GAINS — Gagnez en toute transparence en Guinée" },
      {
        name: "description",
        content:
          "Sondages rémunérés, vidéos récompensées, boutique digitale et tournois de football. Gains en GNF, validés avant crédit.",
      },
      { property: "og:title", content: "BARRY GAINS — Gagnez en toute transparence" },
      {
        property: "og:description",
        content: "Sondages, vidéos, boutique digitale et tournois de football, avec un portefeuille en GNF.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  { icon: ClipboardList, title: "Sondages rémunérés", text: "Donnez votre avis et recevez une récompense après validation." },
  { icon: PlaySquare, title: "Vidéos récompensées", text: "Publiez vos vidéos. Vues et interactions récompensées selon des règles publiques." },
  { icon: ShoppingBag, title: "Boutique digitale", text: "Vendez et achetez des produits numériques : guides, formations, modèles." },
  { icon: Trophy, title: "Tournois de football", text: "Inscrivez votre équipe, suivez les matchs et le classement, gagnez des prix." },
  { icon: Wallet, title: "Portefeuille en GNF", text: "Suivez vos gains et demandez vos retraits vers Mobile Money." },
  { icon: ShieldCheck, title: "Sécurité & transparence", text: "Chaque gain est vérifié avant d'être crédité. Aucun faux chiffre." },
];

function Index() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <BrandName />
          </div>
          {signedIn ? (
            <Button asChild variant="glass" size="sm">
              <Link to="/tableau-de-bord">Mon espace</Link>
            </Button>
          ) : (
            <Button asChild variant="glass" size="sm">
              <Link to="/auth">Connexion</Link>
            </Button>
          )}
        </div>
      </header>

      <section className="relative isolate min-h-[88vh] overflow-hidden">
        <img
          src={heroImg}
          alt="Jeune homme à Conakry consultant BARRY GAINS sur son téléphone"
          width={1024}
          height={1280}
          className="absolute inset-0 -z-10 h-full w-full object-cover object-[center_30%] opacity-70"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-fade" />
        <div className="mx-auto flex min-h-[88vh] max-w-5xl flex-col justify-end px-4 pb-12 pt-24">
          <span className="animate-rise inline-flex w-fit items-center gap-1.5 rounded-full border border-border bg-background/60 px-3 py-1 text-xs font-semibold backdrop-blur">
            <span className="size-1.5 rounded-full bg-primary-glow" /> Lancement en Guinée-Conakry
          </span>
          <h1 className="animate-rise mt-4 text-4xl font-extrabold leading-[1.05] sm:text-6xl">
            Vos efforts,
            <br />
            <span className="text-gradient">vos gains.</span>
          </h1>
          <p className="animate-rise mt-4 max-w-md text-base text-muted-foreground">
            Sondages, vidéos, boutique digitale et tournois de football. Des récompenses en GNF, vérifiées avant d'être
            créditées.
          </p>
          <div className="animate-rise mt-7 flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="hero" size="xl">
              <Link to={signedIn ? "/tableau-de-bord" : "/auth"}>
                {signedIn ? "Ouvrir mon espace" : "Créer mon compte"} <ArrowRight />
              </Link>
            </Button>
            {!signedIn && (
              <Button asChild variant="glass" size="xl">
                <Link to="/auth">J'ai déjà un compte</Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-14">
        <h2 className="text-2xl font-bold sm:text-3xl">Tout au même endroit</h2>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <article key={f.title} className="rounded-2xl border border-border bg-card p-5">
              <span className="grid size-11 place-items-center rounded-xl bg-accent text-primary-glow">
                <f.icon className="size-5" />
              </span>
              <h3 className="mt-4 text-base font-semibold">{f.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-14">
        <div className="relative overflow-hidden rounded-3xl border border-border bg-gradient-card p-6 sm:p-10">
          <div className="grid-glow pointer-events-none absolute inset-0" />
          <div className="relative">
            <h2 className="text-2xl font-bold">Nos engagements</h2>
            <ul className="mt-5 space-y-3 text-sm">
              {[
                "Aucun faux gain : votre solde ne montre que l'argent réellement validé.",
                "Chaque récompense est vérifiée par notre équipe avant d'être créditée.",
                "Pas de parrainage : vous gagnez uniquement grâce à vos propres actions.",
                "Retraits vers Orange Money, MTN Mobile Money et autres services.",
              ].map((t) => (
                <li key={t} className="flex gap-2.5">
                  <BadgeCheck className="mt-0.5 size-4 shrink-0 text-primary-glow" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-8 text-xs text-muted-foreground sm:flex-row sm:justify-between">
          <BrandName className="text-sm text-foreground" />
          <p>© {new Date().getFullYear()} BARRY GAINS · Conakry, Guinée</p>
        </div>
      </footer>
    </div>
  );
}
