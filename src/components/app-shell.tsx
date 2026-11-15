import { Link, Outlet, useNavigate, useRouteContext } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Home,
  Wallet,
  ClipboardList,
  PlaySquare,
  Menu,
  ShoppingBag,
  Trophy,
  UserRound,
  ShieldCheck,
  LogOut,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isAdminQuery, profileQuery } from "@/lib/queries";
import { BrandMark, BrandName } from "@/components/brand";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type NavItem = { to: string; label: string; icon: LucideIcon };

const MAIN_NAV = [
  { to: "/tableau-de-bord", label: "Accueil", icon: Home },
  { to: "/portefeuille", label: "Portefeuille", icon: Wallet },
  { to: "/sondages", label: "Sondages", icon: ClipboardList },
  { to: "/videos", label: "Vidéos", icon: PlaySquare },
] as const satisfies readonly NavItem[];

export function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };
}

export function AppShell() {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const { data: profile } = useQuery(profileQuery(user.id));
  const { data: isAdmin } = useQuery(isAdminQuery(user.id));
  const [open, setOpen] = useState(false);
  const signOut = useSignOut();

  const initials =
    (profile?.full_name || user.email || "?")
      .split(" ")
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?";

  const moreLinks = [
    { to: "/boutique", label: "Boutique digitale", icon: ShoppingBag },
    { to: "/tournois", label: "Tournois de football", icon: Trophy },
    { to: "/profil", label: "Mon profil", icon: UserRound },
    ...(isAdmin ? [{ to: "/admin", label: "Espace administrateur", icon: ShieldCheck }] : []),
  ] as const;

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <Link to="/tableau-de-bord" className="flex items-center gap-2.5">
            <BrandMark />
            <BrandName />
          </Link>
          <Link
            to="/profil"
            aria-label="Mon profil"
            className="grid size-10 place-items-center rounded-full border border-border bg-card text-xs font-bold"
          >
            {initials}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-28 pt-5">
        <Outlet />
      </main>

      <nav
        aria-label="Navigation principale"
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-background/90 backdrop-blur-xl"
      >
        <ul className="mx-auto grid max-w-3xl grid-cols-5 px-2 pt-2">
          {MAIN_NAV.map((item) => (
            <li key={item.to}>
              <Link
                to={item.to}
                className="group flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-medium text-muted-foreground"
                activeProps={{ className: "text-foreground" }}
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        "grid h-8 w-12 place-items-center rounded-full transition-colors",
                        isActive && "bg-accent text-primary-glow",
                      )}
                    >
                      <item.icon className="size-5" />
                    </span>
                    {item.label}
                  </>
                )}
              </Link>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex w-full flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-medium text-muted-foreground"
            >
              <span className="grid h-8 w-12 place-items-center rounded-full">
                <Menu className="size-5" />
              </span>
              Plus
            </button>
          </li>
        </ul>
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="rounded-t-3xl border-border bg-card pb-8">
          <SheetHeader>
            <SheetTitle className="font-display">Plus d'options</SheetTitle>
          </SheetHeader>
          <div className="mt-2 grid gap-2 px-4">
            {moreLinks.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3.5 font-medium"
              >
                <l.icon className="size-5 text-primary-glow" />
                {l.label}
              </Link>
            ))}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                void signOut();
              }}
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 font-medium text-destructive"
            >
              <LogOut className="size-5" />
              Se déconnecter
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
