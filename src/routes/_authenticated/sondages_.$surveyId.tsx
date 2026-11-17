import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Clock, Hourglass, Loader2, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { memberSurveysQuery } from "@/lib/queries";
import {
  MAX_TEXT_ANSWER,
  cleanAnswers,
  emptyAnswer,
  findAnswerProblem,
  isAnswerEmpty,
  type SurveyAnswer,
  type SurveyQuestion,
} from "@/lib/surveys";
import { formatGNF } from "@/lib/wallet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/sondages_/$surveyId")({
  head: () => ({
    meta: [
      { title: "Répondre au sondage · BARRY GAINS" },
      { name: "description", content: "Répondez aux questions et recevez votre récompense après validation." },
      { property: "og:title", content: "Répondre au sondage · BARRY GAINS" },
      { property: "og:description", content: "Un sondage rémunéré en GNF, vérifié avant crédit." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: async ({ context, params }) => {
    const surveys = await context.queryClient.ensureQueryData(memberSurveysQuery(context.user.id));
    if (!surveys.some((s) => s.id === params.surveyId)) throw notFound();
  },
  errorComponent: ({ error }) => (
    <div role="alert" className="rounded-2xl border border-destructive/40 p-6 text-sm text-destructive">
      Impossible de charger ce sondage. {error instanceof Error ? error.message : ""}
    </div>
  ),
  notFoundComponent: () => (
    <div className="space-y-4 rounded-2xl border border-dashed border-border p-8 text-center">
      <p className="text-sm text-muted-foreground">Ce sondage n'est plus disponible.</p>
      <Button variant="glass" asChild>
        <Link to="/sondages">Voir les sondages</Link>
      </Button>
    </div>
  ),
  component: AnswerPage,
});

function AnswerPage() {
  const { user } = Route.useRouteContext();
  const { surveyId } = Route.useParams();
  const { data: surveys } = useSuspenseQuery(memberSurveysQuery(user.id));
  const survey = surveys.find((s) => s.id === surveyId)!;
  const queryClient = useQueryClient();
  const [answers, setAnswers] = useState<SurveyAnswer[]>(() => survey.questions.map(emptyAnswer));
  const [sent, setSent] = useState(false);

  const submit = useMutation({
    mutationFn: async () => {
      const cleaned = cleanAnswers(answers);
      const problem = findAnswerProblem(survey.questions, cleaned);
      if (problem) throw new Error(problem);
      const { error } = await supabase.rpc("submit_survey_response", {
        _survey_id: survey.id,
        _answers: cleaned as unknown as Json,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setSent(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
      queryClient.invalidateQueries({ queryKey: ["member-surveys"] });
      queryClient.invalidateQueries({ queryKey: ["wallet-summary"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
    onError: (e: Error) => toast.error(e.message || "Envoi impossible."),
  });

  if (sent || survey.my_response_at) {
    return <Done reward={survey.reward_gnf} justSent={sent} />;
  }

  if (survey.status !== "publie") {
    return (
      <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        Ce sondage est fermé.
      </p>
    );
  }

  const answered = answers.filter((a) => !isAnswerEmpty(a)).length;
  const setAnswer = (i: number, a: SurveyAnswer) => setAnswers((prev) => prev.map((x, j) => (j === i ? a : x)));

  return (
    <div className="space-y-5 pb-4">
      <div>
        <Link to="/sondages" className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <ArrowLeft className="size-3.5" /> Sondages
        </Link>
        <h1 className="mt-2 text-xl font-bold leading-snug">{survey.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="rounded-full bg-accent px-3 py-1 text-sm font-bold text-primary-glow">
            {formatGNF(survey.reward_gnf)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" /> environ {survey.estimated_minutes} min
          </span>
        </div>
      </div>

      <div className="sticky top-16 z-20 -mx-4 border-b border-border/60 bg-background/90 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Progression</span>
          <span className="tabular-nums">
            {answered}/{survey.questions.length}
          </span>
        </div>
        <Progress value={(answered / Math.max(1, survey.questions.length)) * 100} className="mt-1.5 h-1.5" />
      </div>

      <ol className="space-y-3">
        {survey.questions.map((q, i) => (
          <QuestionCard key={i} index={i} question={q} value={answers[i] ?? null} onChange={(a) => setAnswer(i, a)} />
        ))}
      </ol>

      <Button
        variant="hero"
        size="lg"
        className="w-full"
        disabled={submit.isPending}
        onClick={() => submit.mutate()}
      >
        {submit.isPending ? <Loader2 className="animate-spin" /> : <Send />}
        {submit.isPending ? "Envoi…" : "Envoyer mes réponses"}
      </Button>
      <p className="text-center text-[11px] text-muted-foreground">
        Vos réponses ne pourront plus être modifiées après l'envoi.
      </p>
    </div>
  );
}

function QuestionCard({
  index,
  question: q,
  value,
  onChange,
}: {
  index: number;
  question: SurveyQuestion;
  value: SurveyAnswer;
  onChange: (a: SurveyAnswer) => void;
}) {
  const labelId = `q-${index}`;
  return (
    <li className="rounded-2xl border border-border bg-card p-4">
      <p id={labelId} className="text-sm font-semibold leading-snug">
        <span className="text-primary-glow">{index + 1}.</span> {q.text}
        {!q.required && <span className="ml-1 text-[11px] font-normal text-muted-foreground">(facultatif)</span>}
      </p>

      {q.type === "choix_unique" && (
        <div role="radiogroup" aria-labelledby={labelId} className="mt-3 grid gap-2">
          {q.options.map((o) => (
            <OptionButton key={o} role="radio" checked={value === o} onClick={() => onChange(value === o ? null : o)}>
              {o}
            </OptionButton>
          ))}
        </div>
      )}

      {q.type === "choix_multiple" && (
        <div role="group" aria-labelledby={labelId} className="mt-3 grid gap-2">
          <p className="text-[11px] text-muted-foreground">Plusieurs réponses possibles</p>
          {q.options.map((o) => {
            const list = Array.isArray(value) ? value : [];
            const checked = list.includes(o);
            return (
              <OptionButton
                key={o}
                role="checkbox"
                square
                checked={checked}
                onClick={() => onChange(checked ? list.filter((x) => x !== o) : [...list, o])}
              >
                {o}
              </OptionButton>
            );
          })}
        </div>
      )}

      {q.type === "echelle" && (
        <div role="radiogroup" aria-labelledby={labelId} className="mt-3">
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={value === n}
                onClick={() => onChange(n)}
                className={cn(
                  "h-12 rounded-xl border border-border bg-surface text-base font-bold transition-colors",
                  value === n && "border-primary bg-accent text-primary-glow",
                )}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex justify-between text-[10px] text-muted-foreground">
            <span>Pas du tout</span>
            <span>Tout à fait</span>
          </div>
        </div>
      )}

      {q.type === "texte_court" && (
        <Textarea
          aria-labelledby={labelId}
          rows={3}
          maxLength={MAX_TEXT_ANSWER}
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Votre réponse"
          className="mt-3 bg-surface text-base"
        />
      )}
    </li>
  );
}

function OptionButton({
  role,
  checked,
  square,
  onClick,
  children,
}: {
  role: "radio" | "checkbox";
  checked: boolean;
  square?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={checked}
      onClick={onClick}
      className={cn(
        "flex min-h-12 items-center gap-3 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-left text-sm transition-colors",
        checked && "border-primary bg-accent",
      )}
    >
      <span
        className={cn(
          "grid size-5 shrink-0 place-items-center border-2 border-muted-foreground/50",
          square ? "rounded-md" : "rounded-full",
          checked && "border-primary bg-primary",
        )}
      >
        {checked && <span className={cn("size-2 bg-primary-foreground", square ? "rounded-sm" : "rounded-full")} />}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

function Done({ reward, justSent }: { reward: number; justSent: boolean }) {
  return (
    <div className="animate-rise space-y-5">
      <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-card p-6 text-center shadow-glow">
        <div className="grid-glow pointer-events-none absolute inset-0" />
        <div className="relative flex flex-col items-center">
          <CheckCircle2 className="size-12 text-success" />
          <h1 className="mt-3 text-xl font-bold">{justSent ? "Merci pour vos réponses !" : "Déjà répondu"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {justSent ? "Votre participation est enregistrée." : "Vous avez déjà participé à ce sondage."}
          </p>
          {reward > 0 && (
            <div className="mt-5 w-full rounded-2xl border border-warning/30 bg-background/40 p-4">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-warning">
                <Hourglass className="size-3.5" /> Gain en attente de validation
              </p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums">{formatGNF(reward)}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Il sera ajouté à votre solde disponible dès que notre équipe aura vérifié vos réponses.
              </p>
            </div>
          )}
        </div>
      </section>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="glass" asChild>
          <Link to="/sondages">Autres sondages</Link>
        </Button>
        <Button variant="hero" asChild>
          <Link to="/portefeuille">Mon portefeuille</Link>
        </Button>
      </div>
    </div>
  );
}
