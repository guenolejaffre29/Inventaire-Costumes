import { z } from "zod";

export const PERSON_GROUPS = ["danseurs", "sonneurs", "autres"] as const;
export const PERSON_AGE_GROUPS = ["enfants", "ados", "adultes"] as const;

/** Danseurs et sonneurs sont répartis par tranche d'âge ; « autres » n'en a pas. */
const personShape = z.object({
  name: z.string().trim().min(1, "Le nom est requis.").max(120),
  group: z.enum(PERSON_GROUPS),
  ageGroup: z.enum(PERSON_AGE_GROUPS).nullable().optional(),
});

function checkAgeGroup(value: { group: string; ageGroup?: string | null }, ctx: z.RefinementCtx) {
  if (value.group === "autres" && value.ageGroup) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["ageGroup"], message: "« Autres » n'a pas de tranche d'âge." });
  }
  if (value.group !== "autres" && !value.ageGroup) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["ageGroup"], message: "Choisissez une tranche d'âge." });
  }
}

export const createPersonSchema = personShape.superRefine(checkAgeGroup);
export const updatePersonSchema = personShape.superRefine(checkAgeGroup);

export const depositCheckSchema = z.object({ depositCheck: z.boolean() });
