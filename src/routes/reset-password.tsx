import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandMark, BrandName } from "@/components/brand";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nouveau mot de passe · BARRY GAINS" },
      { name: "description", content: "Choisissez un nouveau mot de passe pour votre compte BARRY GAINS." },
      { property: "og:title", content: "Nouveau mot de passe · BARRY GAINS" },
      { property: "og:description", content: "Réinitialisez votre mot de passe BARRY GAINS." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setReady(true);
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const password = String(fd.get("password"));
    if (password.length < 8) {
      toast.error("8 caractères minimum.");
      return;
    }
    if (password !== String(fd.get("confirm"))) {
      toast.error("Les mots de passe ne correspondent pas.");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      toast.error("Impossible de modifier le mot de passe. Demandez un nouveau lien.");
      return;
    }
    toast.success("Mot de passe modifié.");
    navigate({ to: "/tableau-de-bord", replace: true });
  }

  return (
    <div className="grid-glow flex min-h-screen flex-col bg-background px-4 py-8">
      <div className="mx-auto flex items-center gap-2.5">
        <BrandMark />
        <BrandName className="text-lg" />
      </div>
      <div className="mx-auto mt-8 w-full max-w-sm rounded-3xl border border-border bg-card p-6 shadow-soft">
        <h1 className="text-xl font-bold">Nouveau mot de passe</h1>
        {ready ? (
          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pw">Nouveau mot de passe</Label>
              <Input id="pw" name="password" type="password" required minLength={8} className="h-12 rounded-xl bg-surface" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw2">Confirmer</Label>
              <Input id="pw2" name="confirm" type="password" required minLength={8} className="h-12 rounded-xl bg-surface" />
            </div>
            <Button type="submit" variant="hero" size="lg" className="w-full" disabled={loading}>
              Enregistrer
            </Button>
          </form>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            Ouvrez cette page depuis le lien reçu par e-mail pour choisir un nouveau mot de passe.
          </p>
        )}
      </div>
    </div>
  );
}
