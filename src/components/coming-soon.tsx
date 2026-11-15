import type { LucideIcon } from "lucide-react";
import { CheckCircle2, Clock } from "lucide-react";

export function FeaturePreview({
  icon: Icon,
  title,
  intro,
  points,
  rulesTitle = "Règles transparentes",
  rules,
}: {
  icon: LucideIcon;
  title: string;
  intro: string;
  points: string[];
  rulesTitle?: string;
  rules: string[];
}) {
  return (
    <div className="animate-rise space-y-5">
      <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-card p-6 shadow-soft">
        <div className="grid-glow pointer-events-none absolute inset-0 opacity-70" />
        <div className="relative">
          <span className="grid size-12 place-items-center rounded-2xl bg-background/40 text-primary-glow backdrop-blur">
            <Icon className="size-6" />
          </span>
          <h1 className="mt-4 text-2xl font-bold">{title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{intro}</p>
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-background/50 px-3 py-1 text-xs font-semibold text-warning">
            <Clock className="size-3.5" /> Bientôt disponible
          </span>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">Ce qui arrive</h2>
        <ul className="mt-3 space-y-2.5">
          {points.map((p) => (
            <li key={p} className="flex gap-2.5 text-sm text-muted-foreground">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary-glow" />
              {p}
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold">{rulesTitle}</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          {rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
      </section>
    </div>
  );
}
