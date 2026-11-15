import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { toast } from "sonner";
import { LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { profileQuery } from "@/lib/queries";
import { useSignOut } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/profil")({
  head: () => ({
    meta: [
      { title: "Mon profil · BARRY GAINS" },
      { name: "description", content: "Gérez vos informations personnelles BARRY GAINS." },
      { property: "og:title", content: "Mon profil · BARRY GAINS" },
      { property: "og:description", content: "Vos informations personnelles." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  component: ProfilePage,
});

function ProfilePage() {
  const { user } = Route.useRouteContext();
  const { data: profile } = useSuspenseQuery(profileQuery(user.id));
  const queryClient = useQueryClient();
  const signOut = useSignOut();

  const save = useMutation({
    mutationFn: async (v: { full_name: string; phone: string; city: string }) => {
      const { error } = await supabase.from("profiles").update(v).eq("id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Profil mis à jour.");
      queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
    },
    onError: () => toast.error("Enregistrement impossible."),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const full_name = String(fd.get("full_name")).trim();
    if (full_name.length < 2) {
      toast.error("Indiquez votre nom complet.");
      return;
    }
    save.mutate({ full_name, phone: String(fd.get("phone")).trim(), city: String(fd.get("city")).trim() });
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Mon profil</h1>
      <form onSubmit={onSubmit} className="space-y-4 rounded-3xl border border-border bg-card p-5">
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-muted-foreground">Adresse e-mail</Label>
          <p className="rounded-xl bg-surface px-4 py-3 text-sm">{user.email}</p>
        </div>
        <ProfileField id="full_name" label="Nom complet" defaultValue={profile?.full_name ?? ""} />
        <ProfileField id="phone" label="Téléphone (Mobile Money)" type="tel" defaultValue={profile?.phone ?? ""} placeholder="+224 6XX XX XX XX" />
        <ProfileField id="city" label="Ville" defaultValue={profile?.city ?? ""} placeholder="Conakry" />
        <Button type="submit" variant="hero" size="lg" className="w-full" disabled={save.isPending}>
          Enregistrer
        </Button>
      </form>
      <Button variant="glass" size="lg" className="w-full text-destructive" onClick={() => void signOut()}>
        <LogOut /> Se déconnecter
      </Button>
    </div>
  );
}

function ProfileField({ id, label, ...props }: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-semibold text-muted-foreground">
        {label}
      </Label>
      <Input id={id} name={id} className="h-12 rounded-xl bg-surface text-base" {...props} />
    </div>
  );
}
