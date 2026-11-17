import type { Database } from "@/integrations/supabase/types";

export type SurveyRow = Database["public"]["Tables"]["surveys"]["Row"];
export type SurveyStatus = Database["public"]["Enums"]["survey_status"];

export const QUESTION_TYPES = ["choix_unique", "choix_multiple", "texte_court", "echelle"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  choix_unique: "Choix unique",
  choix_multiple: "Choix multiple",
  texte_court: "Réponse courte",
  echelle: "Note de 1 à 5",
};

export const SURVEY_STATUS_LABELS: Record<SurveyStatus, string> = {
  brouillon: "Brouillon",
  publie: "Publié",
  ferme: "Fermé",
};

export type SurveyQuestion = {
  text: string;
  type: QuestionType;
  options: string[];
  required: boolean;
};

export type SurveyDraft = {
  title: string;
  estimated_minutes: number;
  questions: SurveyQuestion[];
  validation_criteria: string[];
};

export const MIN_QUESTIONS = 3;
export const MAX_QUESTIONS = 15;
export const MIN_BRIEF_LENGTH = 20;
export const MAX_BRIEF_LENGTH = 2000;
const MAX_OPTIONS = 8;
const MAX_CRITERIA = 10;

export function isChoiceType(type: QuestionType): boolean {
  return type === "choix_unique" || type === "choix_multiple";
}

function cleanText(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function uniqueNonEmpty(list: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const t = cleanText(item, maxLen);
    const key = t.toLowerCase();
    if (!t || seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= maxItems) break;
  }
  return out;
}

/**
 * Nettoie un brouillon (venant du modèle ou de l'éditeur) pour qu'il respecte toujours
 * les mêmes règles : 15 questions maximum, 2 à 8 choix pour les questions à choix,
 * aucun choix pour les autres types, durée entre 1 et 120 minutes.
 */
export function normalizeDraft(raw: unknown): SurveyDraft {
  const r = (raw ?? {}) as Record<string, unknown>;
  const questions: SurveyQuestion[] = [];
  for (const q of Array.isArray(r["questions"]) ? r["questions"] : []) {
    const item = (q ?? {}) as Record<string, unknown>;
    const text = cleanText(item["text"], 300);
    if (!text) continue;
    let type: QuestionType = QUESTION_TYPES.includes(item["type"] as QuestionType)
      ? (item["type"] as QuestionType)
      : "texte_court";
    let options = isChoiceType(type) ? uniqueNonEmpty(item["options"], MAX_OPTIONS, 120) : [];
    if (isChoiceType(type) && options.length < 2) {
      type = "texte_court";
      options = [];
    }
    questions.push({ text, type, options, required: item["required"] !== false });
    if (questions.length >= MAX_QUESTIONS) break;
  }
  const minutes = Math.round(Number(r["estimated_minutes"]));
  return {
    title: cleanText(r["title"], 150),
    estimated_minutes: Number.isFinite(minutes) ? Math.min(120, Math.max(1, minutes)) : 5,
    questions,
    validation_criteria: uniqueNonEmpty(r["validation_criteria"], MAX_CRITERIA, 300),
  };
}

/** Message d'erreur en français si le sondage ne peut pas être enregistré, sinon null. */
export function validateSurveyForSave(draft: SurveyDraft, rewardGnf: number): string | null {
  if (draft.title.length < 3) return "Donnez un titre d'au moins 3 caractères.";
  if (draft.questions.length < 1) return "Ajoutez au moins une question.";
  if (draft.questions.length > MAX_QUESTIONS) return `${MAX_QUESTIONS} questions maximum.`;
  if (draft.validation_criteria.length < 1) return "Ajoutez au moins un critère de validation.";
  if (!Number.isInteger(rewardGnf) || rewardGnf <= 0) return "Indiquez une récompense en GNF supérieure à 0.";
  return null;
}

/* ---------- Réponses des membres ---------- */

/** Réponse à une question : texte ou choix unique (string), choix multiple (string[]), note (1 à 5). */
export type SurveyAnswer = string | string[] | number | null;

export type MemberSurvey = {
  id: string;
  title: string;
  reward_gnf: number;
  estimated_minutes: number;
  max_participants: number | null;
  status: SurveyStatus;
  questions: SurveyQuestion[];
  created_at: string;
  responses_count: number;
  my_response_at: string | null;
  my_status: Database["public"]["Enums"]["transaction_status"] | null;
};

export const MAX_TEXT_ANSWER = 1000;

/**
 * Lit les questions enregistrées sans en retirer aucune, pour que l'ordre reste
 * exactement celui vérifié par la base au moment de l'envoi.
 */
export function parseQuestions(raw: unknown): SurveyQuestion[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((q) => {
    const item = (q ?? {}) as Record<string, unknown>;
    const type = QUESTION_TYPES.includes(item["type"] as QuestionType) ? (item["type"] as QuestionType) : "texte_court";
    const options = Array.isArray(item["options"]) ? item["options"].filter((o): o is string => typeof o === "string") : [];
    return {
      text: typeof item["text"] === "string" ? item["text"] : "",
      type,
      options: isChoiceType(type) ? options : [],
      required: item["required"] !== false,
    };
  });
}

export function emptyAnswer(q: SurveyQuestion): SurveyAnswer {
  return q.type === "choix_multiple" ? [] : null;
}

export function isAnswerEmpty(a: SurveyAnswer): boolean {
  if (a === null) return true;
  if (typeof a === "string") return a.trim() === "";
  if (Array.isArray(a)) return a.length === 0;
  return false;
}

/** Même contrôle que la base : renvoie le premier problème en français, sinon null. */
export function findAnswerProblem(questions: SurveyQuestion[], answers: SurveyAnswer[]): string | null {
  if (answers.length !== questions.length) return "Réponses incomplètes.";
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i]!;
    const a = answers[i] ?? null;
    const n = i + 1;
    if (isAnswerEmpty(a)) {
      if (q.required) return `Répondez à la question ${n}.`;
      continue;
    }
    if (q.type === "choix_unique" && (typeof a !== "string" || !q.options.includes(a))) {
      return `Choix invalide à la question ${n}.`;
    }
    if (q.type === "choix_multiple" && (!Array.isArray(a) || a.some((x) => !q.options.includes(x)))) {
      return `Choix invalide à la question ${n}.`;
    }
    if (q.type === "echelle" && (typeof a !== "number" || ![1, 2, 3, 4, 5].includes(a))) {
      return `Note invalide à la question ${n}.`;
    }
    if (q.type === "texte_court" && (typeof a !== "string" || a.length > MAX_TEXT_ANSWER)) {
      return `Réponse invalide à la question ${n}.`;
    }
  }
  return null;
}

/** Nettoie les réponses avant l'envoi (espaces en trop, réponses vides → null). */
export function cleanAnswers(answers: SurveyAnswer[]): SurveyAnswer[] {
  return answers.map((a) => {
    if (typeof a === "string") return a.trim() === "" ? null : a.trim();
    if (Array.isArray(a)) return a.length ? a : null;
    return a;
  });
}

/** Places restantes, ou null si le sondage n'a pas de limite. */
export function placesLeft(maxParticipants: number | null, responsesCount: number): number | null {
  if (maxParticipants === null) return null;
  return Math.max(0, maxParticipants - responsesCount);
}
