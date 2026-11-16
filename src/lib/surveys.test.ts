import { describe, expect, it } from "vitest";
import { normalizeDraft, validateSurveyForSave } from "./surveys";

const q = (text: string, type = "texte_court", options: string[] = []) => ({ text, type, options, required: true });

describe("normalizeDraft", () => {
  it("garde au maximum 15 questions", () => {
    const d = normalizeDraft({ title: "T", questions: Array.from({ length: 20 }, (_, i) => q(`Q${i}`)) });
    expect(d.questions).toHaveLength(15);
  });

  it("transforme une question à choix avec moins de 2 choix en réponse courte", () => {
    const d = normalizeDraft({ questions: [q("Couleur ?", "choix_unique", ["Rouge"])] });
    expect(d.questions[0]).toMatchObject({ type: "texte_court", options: [] });
  });

  it("retire les choix des questions de note et dédoublonne les choix", () => {
    const d = normalizeDraft({
      questions: [q("Note ?", "echelle", ["1", "2"]), q("Réseau ?", "choix_unique", ["Orange", "orange", "MTN", " "])],
    });
    expect(d.questions[0]?.options).toEqual([]);
    expect(d.questions[1]?.options).toEqual(["Orange", "MTN"]);
  });

  it("limite la durée entre 1 et 120 minutes", () => {
    expect(normalizeDraft({ estimated_minutes: 500 }).estimated_minutes).toBe(120);
    expect(normalizeDraft({ estimated_minutes: 0 }).estimated_minutes).toBe(1);
  });
});

describe("validateSurveyForSave", () => {
  const draft = normalizeDraft({ title: "Mobile Money", questions: [q("Q1")], validation_criteria: ["Cohérent"] });

  it("exige une récompense supérieure à 0 GNF", () => {
    expect(validateSurveyForSave(draft, 0)).not.toBeNull();
    expect(validateSurveyForSave(draft, 2000)).toBeNull();
  });

  it("exige au moins un critère de validation", () => {
    expect(validateSurveyForSave({ ...draft, validation_criteria: [] }, 2000)).not.toBeNull();
  });
});
