import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BrandMark, BrandName } from "@/components/brand";
import { GoogleButton } from "@/components/google-button";

type AuthSearch = { redirect?: string | undefined };

function safeRedirect(value: string | undefined): string {
  if (value && value.startsWith("/") && !value.startsWith("//")) return value;
  return "/tableau-de-bord";
}

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): AuthSearch => ({
    redirect: typeof search["redirect"] === "string" ? search["redirect"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Connexion · BARRY GAINS" },
      { name: "description", content: "Connectez-vous ou créez votre compte BARRY GAINS." },
      { property: "og:title", content: "Connexion · BARRY GAINS" },
      { property: "og:description", content: "Connectez-vous ou créez votre compte BARRY GAINS." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function friendlyError(message: string): string {
  if (/invalid login credentials/i.test(message)) return "E-mail ou mot de passe incorrect.";
  if (/email not confirmed/i.test(message)) return "Confirmez d'abord votre adresse e-mail.";
  if (/already registered|already been registered/i.test(message)) return "Un compte existe déjà avec cet e-mail.";
  if (/password/i.test(message) && /(weak|short|at least)/i.test(message))
    return "Mot de passe trop faible : 8 caractères minimum.";
  if (/email.*invalid|invalid.*email/i.test(message)) return "Adresse e-mail invalide.";
  if (/rate limit/i.test(message)) return "Trop de tentatives. Réessayez dans quelques minutes.";
  return "Une erreur est survenue. Réessayez.";
}

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const target = safeRedirect(search.redirect);
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: target, replace: true });
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) navigate({ to: target, replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate, target]);

  async function onLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: String(fd.get("email")).trim(),
      password: String(fd.get("password")),
    });
    setLoading(false);
    if (error) {
      toast.error(friendlyError(error.message));
      return;
    }
    navigate({ to: target, replace: true });
  }

  async function onSignup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const fullName = String(fd.get("full_name")).trim();
    const phone = String(fd.get("phone")).trim();
    const email = String(fd.get("email")).trim();
    const password = String(fd.get("password"));
    if (fullName.length < 2) {
      toast.error("Indiquez votre nom complet.");
      return;
    }
    if (password.length < 8) {
      toast.error("Mot de passe trop court : 8 caractères minimum.");
      return;
    }
    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin + "/tableau-de-bord",
        data: { full_name: fullName, phone },
      },
    });
    setLoading(false);
    if (error) {
      toast.error(friendlyError(error.message));
      return;
    }
    if (!data.session) setSentTo(email);
  }

  async function onForgot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(String(fd.get("email")).trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (error) {
      toast.error(friendlyError(error.message));
      return;
    }
    toast.success("Si ce compte existe, un lien de réinitialisation vient d'être envoyé.");
    setMode("login");
  }

  async function onGoogle() {
    setLoading(true);
    const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/auth" });
    if (result.error) {
      setLoading(false);
      toast.error("Connexion Google impossible. Réessayez.");
      return;
    }
    if (result.redirected) return;
    navigate({ to: target, replace: true });
  }

  return (
    <div className="grid-glow flex min-h-screen flex-col bg-background px-4 py-8">
      <Link to="/" className="mx-auto flex items-center gap-2.5">
        <BrandMark />
        <BrandName className="text-lg" />
      </Link>

      <div className="mx-auto mt-8 w-full max-w-sm animate-rise">
        {sentTo ? (
          <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-soft">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-accent text-primary-glow">
              <MailCheck className="size-7" />
            </span>
            <h1 className="mt-4 text-xl font-bold">Vérifiez votre e-mail</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Nous avons envoyé un lien de confirmation à <strong className="text-foreground">{sentTo}</strong>. Ouvrez-le
              pour activer votre compte.
            </p>
            <Button variant="glass" className="mt-6 w-full" onClick={() => { setSentTo(null); setMode("login"); }}>
              Retour à la connexion
            </Button>
          </div>
        ) : mode === "forgot" ? (
          <div className="rounded-3xl border border-border bg-card p-6 shadow-soft">
            <h1 className="text-xl font-bold">Mot de passe oublié</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">Recevez un lien pour choisir un nouveau mot de passe.</p>
            <form onSubmit={onForgot} className="mt-5 space-y-4">
              <Field id="forgot-email" name="email" label="Adresse e-mail" type="email" autoComplete="email" />
              <Button type="submit" variant="hero" size="lg" className="w-full" disabled={loading}>
                Envoyer le lien
              </Button>
              <Button type="button" variant="ghost" className="w-full" onClick={() => setMode("login")}>
                Retour
              </Button>
            </form>
          </div>
        ) : (
          <div className="rounded-3xl border border-border bg-card p-6 shadow-soft">
            <Tabs value={mode} onValueChange={(v) => setMode(v as "login" | "signup")}>
              <TabsList className="grid h-12 w-full grid-cols-2 rounded-xl bg-muted p-1">
                <TabsTrigger value="login" className="h-full rounded-lg font-semibold">
                  Connexion
                </TabsTrigger>
                <TabsTrigger value="signup" className="h-full rounded-lg font-semibold">
                  Inscription
                </TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="mt-5">
                <form onSubmit={onLogin} className="space-y-4">
                  <Field id="login-email" name="email" label="Adresse e-mail" type="email" autoComplete="email" />
                  <Field id="login-password" name="password" label="Mot de passe" type="password" autoComplete="current-password" />
                  <button
                    type="button"
                    onClick={() => setMode("forgot")}
                    className="text-xs font-semibold text-primary-glow"
                  >
                    Mot de passe oublié ?
                  </button>
                  <Button type="submit" variant="hero" size="lg" className="w-full" disabled={loading}>
                    Se connecter
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup" className="mt-5">
                <form onSubmit={onSignup} className="space-y-4">
                  <Field id="su-name" name="full_name" label="Nom complet" autoComplete="name" placeholder="Mamadou Barry" />
                  <Field
                    id="su-phone"
                    name="phone"
                    label="Téléphone (Mobile Money)"
                    type="tel"
                    autoComplete="tel"
                    placeholder="+224 6XX XX XX XX"
                    inputMode="tel"
                  />
                  <Field id="su-email" name="email" label="Adresse e-mail" type="email" autoComplete="email" />
                  <Field
                    id="su-password"
                    name="password"
                    label="Mot de passe (8 caractères min.)"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                  />
                  <Button type="submit" variant="hero" size="lg" className="w-full" disabled={loading}>
                    Créer mon compte
                  </Button>
                </form>
              </TabsContent>
            </Tabs>

            <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
            </div>
            <GoogleButton onClick={onGoogle} disabled={loading} />
          </div>
        )}
        <p className="mt-6 text-center text-xs text-muted-foreground">
          En continuant, vous acceptez que vos gains soient vérifiés avant d'être crédités.
        </p>
      </div>
    </div>
  );
}

function Field({
  id,
  label,
  ...props
}: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-semibold text-muted-foreground">
        {label}
      </Label>
      <Input id={id} required className="h-12 rounded-xl bg-surface text-base" {...props} />
    </div>
  );
}
