import { queryOptions, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isAnswerEmpty, parseQuestions, type SurveyAnswer } from "@/lib/surveys";

const responseQuery = (responseId: string) =>
  queryOptions({
    queryKey: ["admin", "survey-response", responseId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("survey_responses")
        .select("id, answers, created_at, surveys(title, questions, validation_criteria, estimated_minutes)")
        .eq("id", responseId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

function formatAnswer(a: SurveyAnswer): string {
  if (isAnswerEmpty(a)) return "— (sans réponse)";
  if (Array.isArray(a)) return a.join(", ");
  if (typeof a === "number") return `${a} / 5`;
  return String(a);
}

/** Affiche les réponses d'un membre et les critères du sondage, pour valider ou rejeter le gain. */
export function SurveyResponseReview({ responseId }: { responseId: string }) {
  const { data, isPending, error } = useQuery(responseQuery(responseId));
  if (isPending) {
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" /> Chargement des réponses…
      </p>
    );
  }
  if (error || !data || !data.surveys) {
    return <p className="text-xs text-destructive">Réponses introuvables.</p>;
  }
  const questions = parseQuestions(data.surveys.questions);
  const answers = (Array.isArray(data.answers) ? data.answers : []) as SurveyAnswer[];
  const criteria = Array.isArray(data.surveys.validation_criteria)
    ? data.surveys.validation_criteria.filter((c): c is string => typeof c === "string")
    : [];
  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface p-3 text-xs">
      <p className="text-muted-foreground">
        Envoyé le {format(new Date(data.created_at), "d MMM yyyy, HH:mm", { locale: fr })} · durée prévue{" "}
        {data.surveys.estimated_minutes} min
      </p>
      <ol className="space-y-2">
        {questions.map((q, i) => (
          <li key={i}>
            <p className="font-semibold">
              {i + 1}. {q.text}
            </p>
            <p className="text-muted-foreground">{formatAnswer(answers[i] ?? null)}</p>
          </li>
        ))}
      </ol>
      {criteria.length > 0 && (
        <div>
          <p className="font-semibold text-primary-glow">Critères de validation</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
            {criteria.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
