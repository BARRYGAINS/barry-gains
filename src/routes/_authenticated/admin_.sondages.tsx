import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Plus, Sparkles, Trash2, Save, Send, Pencil, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { isAdminQuery } from "@/lib/queries";
import { formatGNF } from "@/lib/wallet";
import { generateSurveyDraft } from "@/lib/surveys.functions";
import {
  MAX_BRIEF_LENGTH,
  MAX_QUESTIONS,
  MIN_BRIEF_LENGTH,
  MIN_QUESTIONS,
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  SURVEY_STATUS_LABELS,
  isChoiceType,
  normalizeDraft,
  validateSurveyForSave,
  type QuestionType,
  type SurveyDraft,
  type SurveyRow,
  type SurveyStatus,
} from "@/lib/surveys";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const surveysQuery = () =>
  queryOptions({
    queryKey: ["admin", "surveys"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("surveys")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
  });

export const Route = createFileRoute("/_authenticated/admin_/sondages")({
  head: () => ({
    meta: [
      { title: "Créer un sondage · Administration BARRY GAINS" },
      { name: "description", content: "Décrivez un sondage et obtenez des questions claires et des critères de validation." },
      { property: "og:title", content: "Créer un sondage · BARRY GAINS" },
      { property: "og:description", content: "Assistant de création de sondages pour les administrateurs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  beforeLoad: async ({ context }) => {
    const isAdmin = await context.queryClient.fetchQuery(isAdminQuery(context.user.id));
    if (!isAdmin) throw redirect({ to: "/tableau-de-bord" });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(surveysQuery()),
  component: SurveyBuilderPage,
});

type Editor = { id: string | null; draft: SurveyDraft; reward: string; places: string };

function toDraft(row: SurveyRow): SurveyDraft {
  return normalizeDraft({
    title: row.title,
    estimated_minutes: row.estimated_minutes,
    questions: row.questions,
    validation_criteria: row.validation_criteria,
  });
}

function SurveyBuilderPage() {
  const { data: surveys } = useSuspenseQuery(surveysQuery());
  const queryClient = useQueryClient();
  const generate = useServerFn(generateSurveyDraft);

  const [brief, setBrief] = useState("");
  const [audience, setAudience] = useState("");
  const [count, setCount] = useState("8");
  const [editor, setEditor] = useState<Editor | null>(null);

  const gen = useMutation({
    mutationFn: async () => {
      const res = await generate({ data: { brief, audience, questionCount: Number(count) } });
      if (res.error !== null) throw new Error(res.error);
      return res.draft;
    },
    onSuccess: (draft) => {
      setEditor((prev) => ({
        id: prev?.id ?? null,
        draft,
        reward: prev?.reward ?? "",
        places: prev?.places ?? "",
      }));
      toast.success("Proposition prête. Relisez-la avant d'enregistrer.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const save = useMutation({
    mutationFn: async (status: SurveyStatus) => {
      if (!editor) return;
      const draft = normalizeDraft(editor.draft);
      const reward = Number(editor.reward);
      const problem = validateSurveyForSave(draft, reward);
      if (problem) throw new Error(problem);
      const places = editor.places.trim() ? Number(editor.places) : null;
      if (places !== null && (!Number.isInteger(places) || places <= 0)) {
        throw new Error("Le nombre de places doit être un nombre entier positif.");
      }
      const row = {
        title: draft.title,
        brief: brief.trim(),
        audience: audience.trim(),
        reward_gnf: reward,
        estimated_minutes: draft.estimated_minutes,
        max_participants: places,
        questions: draft.questions as unknown as Json,
        validation_criteria: draft.validation_criteria as unknown as Json,
        status,
      };
      const { error } = editor.id
        ? await supabase.from("surveys").update(row).eq("id", editor.id)
        : await supabase.from("surveys").insert(row);
      if (error) throw new Error(error.message);
    },
    onSuccess: (_d, status) => {
      toast.success(status === "publie" ? "Sondage publié." : "Brouillon enregistré.");
      setEditor(null);
      setBrief("");
      setAudience("");
      queryClient.invalidateQueries({ queryKey: ["admin", "surveys"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const setStatus = useMutation({
    mutationFn: async (v: { id: string; status: SurveyStatus }) => {
      const { error } = await supabase.from("surveys").update({ status: v.status }).eq("id", v.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "surveys"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const onGenerate = (e: FormEvent) => {
    e.preventDefault();
    if (brief.trim().length < MIN_BRIEF_LENGTH) {
      toast.error(`Décrivez le sondage en au moins ${MIN_BRIEF_LENGTH} caractères.`);
      return;
    }
    gen.mutate();
  };

  const updateDraft = (patch: Partial<SurveyDraft>) =>
    setEditor((ed) => (ed ? { ...ed, draft: { ...ed.draft, ...patch } } : ed));

  return (
    <div className="space-y-6">
      <div>
        <Link to="/admin" className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <ArrowLeft className="size-3.5" /> Administration
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Créer un sondage</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Décrivez ce que vous voulez savoir. L'assistant propose les questions et les critères pour valider les
          réponses. Vous relisez et modifiez tout avant d'enregistrer.
        </p>
      </div>

      <form onSubmit={onGenerate} className="space-y-4 rounded-3xl border border-border bg-gradient-card p-5 shadow-soft">
        <div className="space-y-1.5">
          <Label htmlFor="brief">Description du sondage</Label>
          <Textarea
            id="brief"
            rows={5}
            maxLength={MAX_BRIEF_LENGTH}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="Ex. : Comprendre comment les jeunes de Conakry utilisent le Mobile Money au quotidien et ce qui les freine."
          />
          <p className="text-right text-[11px] text-muted-foreground">
            {brief.length}/{MAX_BRIEF_LENGTH}
          </p>
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="audience">Public visé (facultatif)</Label>
            <Input
              id="audience"
              maxLength={300}
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder="Ex. : 18-35 ans, Conakry"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="count">Questions</Label>
            <Select value={count} onValueChange={setCount}>
              <SelectTrigger id="count" className="w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: MAX_QUESTIONS - MIN_QUESTIONS + 1 }, (_, i) => String(i + MIN_QUESTIONS)).map(
                  (n) => (
                    <SelectItem key={n} value={n}>
                      {n}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button type="submit" variant="hero" size="lg" className="w-full" disabled={gen.isPending}>
          {gen.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
          {gen.isPending ? "Génération en cours…" : editor ? "Proposer à nouveau" : "Générer les questions"}
        </Button>
      </form>

      {editor && (
        <section className="space-y-4 rounded-3xl border border-primary/40 bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">{editor.id ? "Modifier le sondage" : "Proposition à relire"}</h2>
            <Button size="sm" variant="ghost" onClick={() => setEditor(null)}>
              Annuler
            </Button>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="title">Titre</Label>
            <Input id="title" value={editor.draft.title} maxLength={150} onChange={(e) => updateDraft({ title: e.target.value })} />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="space-y-1.5">
              <Label htmlFor="reward">Récompense (GNF)</Label>
              <Input
                id="reward"
                inputMode="numeric"
                value={editor.reward}
                onChange={(e) => setEditor({ ...editor, reward: e.target.value.replace(/\D/g, "") })}
                placeholder="2000"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="minutes">Durée (min)</Label>
              <Input
                id="minutes"
                inputMode="numeric"
                value={String(editor.draft.estimated_minutes)}
                onChange={(e) => updateDraft({ estimated_minutes: Number(e.target.value.replace(/\D/g, "")) || 1 })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="places">Places</Label>
              <Input
                id="places"
                inputMode="numeric"
                value={editor.places}
                onChange={(e) => setEditor({ ...editor, places: e.target.value.replace(/\D/g, "") })}
                placeholder="Illimité"
              />
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold">Questions ({editor.draft.questions.length})</h3>
            <ol className="space-y-3">
              {editor.draft.questions.map((q, i) => {
                const setQ = (patch: Partial<typeof q>) =>
                  updateDraft({ questions: editor.draft.questions.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                return (
                  <li key={i} className="space-y-2 rounded-2xl border border-border bg-surface p-3">
                    <div className="flex items-start gap-2">
                      <span className="mt-2 text-xs font-bold text-primary-glow">{i + 1}.</span>
                      <Textarea
                        rows={2}
                        value={q.text}
                        aria-label={`Question ${i + 1}`}
                        onChange={(e) => setQ({ text: e.target.value })}
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Supprimer la question ${i + 1}`}
                        onClick={() => updateDraft({ questions: editor.draft.questions.filter((_, j) => j !== i) })}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <Select value={q.type} onValueChange={(v) => setQ({ type: v as QuestionType, options: isChoiceType(v as QuestionType) ? q.options : [] })}>
                        <SelectTrigger className="h-8 w-40 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {QUESTION_TYPES.map((t) => (
                            <SelectItem key={t} value={t}>
                              {QUESTION_TYPE_LABELS[t]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <label className="flex items-center gap-2 text-xs text-muted-foreground">
                        Obligatoire
                        <Switch checked={q.required} onCheckedChange={(v) => setQ({ required: v })} />
                      </label>
                    </div>
                    {isChoiceType(q.type) && (
                      <Textarea
                        rows={Math.max(2, q.options.length)}
                        className="text-xs"
                        aria-label={`Choix de la question ${i + 1}`}
                        value={q.options.join("\n")}
                        onChange={(e) => setQ({ options: e.target.value.split("\n") })}
                        placeholder="Un choix par ligne"
                      />
                    )}
                  </li>
                );
              })}
            </ol>
            {editor.draft.questions.length < MAX_QUESTIONS && (
              <Button
                size="sm"
                variant="glass"
                className="mt-3"
                onClick={() =>
                  updateDraft({
                    questions: [...editor.draft.questions, { text: "", type: "texte_court", options: [], required: true }],
                  })
                }
              >
                <Plus /> Ajouter une question
              </Button>
            )}
          </div>

          <div>
            <h3 className="mb-1 text-sm font-semibold">Critères de validation</h3>
            <p className="mb-2 text-[11px] text-muted-foreground">
              Vous les utiliserez pour accepter ou rejeter chaque participation avant de créditer la récompense.
            </p>
            <ul className="space-y-2">
              {editor.draft.validation_criteria.map((c, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Textarea
                    rows={2}
                    className="text-xs"
                    value={c}
                    aria-label={`Critère ${i + 1}`}
                    onChange={(e) =>
                      updateDraft({
                        validation_criteria: editor.draft.validation_criteria.map((x, j) => (j === i ? e.target.value : x)),
                      })
                    }
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Supprimer le critère ${i + 1}`}
                    onClick={() =>
                      updateDraft({ validation_criteria: editor.draft.validation_criteria.filter((_, j) => j !== i) })
                    }
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
            <Button
              size="sm"
              variant="glass"
              className="mt-3"
              onClick={() => updateDraft({ validation_criteria: [...editor.draft.validation_criteria, ""] })}
            >
              <Plus /> Ajouter un critère
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <Button variant="glass" disabled={save.isPending} onClick={() => save.mutate("brouillon")}>
              <Save /> Brouillon
            </Button>
            <Button variant="hero" disabled={save.isPending} onClick={() => save.mutate("publie")}>
              <Send /> Publier
            </Button>
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-base font-semibold">Sondages enregistrés</h2>
        {surveys.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Aucun sondage pour l'instant.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {surveys.map((s) => {
              const qCount = Array.isArray(s.questions) ? s.questions.length : 0;
              return (
                <li key={s.id} className="rounded-2xl border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{s.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {qCount} questions · {s.estimated_minutes} min · {formatGNF(s.reward_gnf)}
                        {s.max_participants ? ` · ${s.max_participants} places` : ""}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        s.status === "publie" && "bg-success/15 text-success",
                        s.status === "brouillon" && "bg-muted text-muted-foreground",
                        s.status === "ferme" && "bg-destructive/15 text-destructive",
                      )}
                    >
                      {SURVEY_STATUS_LABELS[s.status]}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="glass"
                      onClick={() => {
                        setBrief(s.brief);
                        setAudience(s.audience);
                        setEditor({
                          id: s.id,
                          draft: toDraft(s),
                          reward: String(s.reward_gnf),
                          places: s.max_participants ? String(s.max_participants) : "",
                        });
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      <Pencil /> Modifier
                    </Button>
                    {s.status !== "publie" && (
                      <Button
                        size="sm"
                        variant="hero"
                        disabled={setStatus.isPending}
                        onClick={() => setStatus.mutate({ id: s.id, status: "publie" })}
                      >
                        <Send /> Publier
                      </Button>
                    )}
                    {s.status === "publie" && (
                      <Button
                        size="sm"
                        variant="glass"
                        disabled={setStatus.isPending}
                        onClick={() => setStatus.mutate({ id: s.id, status: "ferme" })}
                      >
                        <Lock /> Fermer
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
