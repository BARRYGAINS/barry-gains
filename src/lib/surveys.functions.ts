import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  MAX_BRIEF_LENGTH,
  MAX_QUESTIONS,
  MIN_BRIEF_LENGTH,
  MIN_QUESTIONS,
  QUESTION_TYPES,
  normalizeDraft,
  type SurveyDraft,
} from "@/lib/surveys";

type GenerateInput = { brief: string; audience: string; questionCount: number };
type GenerateResult = { draft: SurveyDraft; error: null } | { draft: null; error: string };

const SYSTEM_PROMPT = `Tu es un expert en conception de sondages pour BARRY GAINS, une application de récompenses utilisée surtout en Guinée-Conakry et en Afrique francophone, principalement sur téléphone Android.
À partir de la description de l'administrateur, rédige un sondage en français :
- Questions courtes, claires, sans jargon, compréhensibles par tous, une seule idée par question, sans question orientée.
- Varie les types : "choix_unique", "choix_multiple" (2 à 6 choix, ajoute "Autre" si utile), "echelle" (note de 1 à 5, options vides), "texte_court" (options vides).
- Ne demande jamais de données sensibles (mot de passe, code Mobile Money, numéro de carte, pièce d'identité, religion, ethnie, opinions politiques).
- Les montants éventuels sont en francs guinéens (GNF).
- Ajoute une question de contrôle d'attention simple (ex. « Pour cette question, choisissez "Souvent" »).
Rédige aussi 3 à 6 critères de validation concrets que l'administrateur utilisera pour accepter ou rejeter une participation avant de créditer la récompense : cohérence des réponses, question de contrôle réussie, temps de réponse minimum réaliste, pas de réponses identiques partout, réponses courtes pertinentes, une seule participation par compte.
Estime la durée en minutes.`;

const RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "estimated_minutes", "questions", "validation_criteria"],
  properties: {
    title: { type: "string" },
    estimated_minutes: { type: "integer" },
    questions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["text", "type", "options", "required"],
        properties: {
          text: { type: "string" },
          type: { type: "string", enum: [...QUESTION_TYPES] },
          options: { type: "array", items: { type: "string" } },
          required: { type: "boolean" },
        },
      },
    },
    validation_criteria: { type: "array", items: { type: "string" } },
  },
} as const;

export const generateSurveyDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: GenerateInput) => {
    const brief = String(input?.brief ?? "").trim();
    const audience = String(input?.audience ?? "").trim().slice(0, 300);
    const questionCount = Math.round(Number(input?.questionCount));
    if (brief.length < MIN_BRIEF_LENGTH || brief.length > MAX_BRIEF_LENGTH) {
      throw new Error(`La description doit faire entre ${MIN_BRIEF_LENGTH} et ${MAX_BRIEF_LENGTH} caractères.`);
    }
    if (!Number.isFinite(questionCount) || questionCount < MIN_QUESTIONS || questionCount > MAX_QUESTIONS) {
      throw new Error(`Choisissez entre ${MIN_QUESTIONS} et ${MAX_QUESTIONS} questions.`);
    }
    return { brief, audience, questionCount };
  })
  .handler(async ({ data, context }): Promise<GenerateResult> => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError || !isAdmin) throw new Error("Accès réservé aux administrateurs.");

    const { generateResponse, GatewayError, PaymentRequiredError, RateLimitError } = await import(
      "@lovable.dev/ai-gateway"
    );

    const userPrompt = [
      `Description du sondage : ${data.brief}`,
      `Public visé : ${data.audience || "membres de BARRY GAINS (grand public)"}`,
      `Nombre de questions souhaité : ${data.questionCount} (question de contrôle comprise).`,
    ].join("\n");

    try {
      const res = await generateResponse({
        model: "openai/gpt-6-astra",
        instructions: SYSTEM_PROMPT,
        input: userPrompt,
        text: {
          format: { type: "json_schema", name: "sondage", strict: true, schema: RESPONSE_SCHEMA },
        },
      });

      let text = "";
      let refusal = "";
      for (const item of res.output ?? []) {
        if (item.type !== "message") continue;
        for (const part of item.content) {
          if (part.type === "output_text") text += part.text;
          else if (part.type === "refusal") refusal += part.refusal;
        }
      }
      if (refusal) return { draft: null, error: "Le modèle a refusé cette demande. Reformulez la description." };
      if (!text) return { draft: null, error: "Aucune proposition reçue. Réessayez." };

      const draft = normalizeDraft(JSON.parse(text));
      if (draft.questions.length === 0) {
        return { draft: null, error: "La proposition était vide. Réessayez avec plus de détails." };
      }
      return { draft, error: null };
    } catch (e) {
      if (e instanceof PaymentRequiredError) {
        return { draft: null, error: "Les crédits IA de l'espace sont épuisés. Rechargez-les puis réessayez." };
      }
      if (e instanceof RateLimitError) {
        return { draft: null, error: "Trop de demandes en même temps. Patientez un instant puis réessayez." };
      }
      if (e instanceof GatewayError) {
        console.error("[surveys] AI gateway error", e.code, e.httpStatus, e.ids);
        return { draft: null, error: "La génération a échoué. Réessayez dans un moment." };
      }
      console.error("[surveys] generation failed", e);
      return { draft: null, error: "La proposition reçue est illisible. Réessayez." };
    }
  });
