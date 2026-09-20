import { z } from "zod";

export const createClothingSchema = z.object({
  name: z.string().min(1).max(200),
  // Facultative : laissée vide, une référence est générée automatiquement à partir du nom
  // (voir lib/reference.ts). Fournie, elle doit être unique dans tout l'inventaire.
  reference: z.string().trim().min(1).max(50).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  size: z.string().max(50).nullable().optional(),
  color: z.string().max(50).nullable().optional(),
  conditionId: z.string().uuid().nullable().optional(),
  locationId: z.string().uuid().nullable().optional(),
  quantity: z.number().int().min(0).default(1),
  estimatedValue: z.number().nonnegative().nullable().optional(),
  description: z.string().max(2000).nullable().optional(),
});

export const updateClothingSchema = createClothingSchema.partial();

export const adjustQuantitySchema = z.object({
  delta: z.number().int().refine((v) => v !== 0, "Le delta ne peut pas être nul."),
  reason: z.string().max(300).optional(),
});

export const createLoanSchema = z.object({
  personId: z.string().uuid(),
});

export const listClothingQuerySchema = z.object({
  search: z.string().max(200).optional(),
  categoryId: z.string().uuid().optional(),
  locationId: z.string().uuid().optional(),
  conditionId: z.string().uuid().optional(),
  status: z.enum(["available", "lent"]).optional(),
  color: z.string().max(50).optional(),
  size: z.string().max(50).optional(),
  lowStock: z.coerce.boolean().optional(),
  sortBy: z.enum(["name", "createdAt", "quantity", "estimatedValue"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(24),
});

export const importClothingSchema = z.object({
  csv: z.string().min(1).max(5_000_000),
});

export type CreateClothingInput = z.infer<typeof createClothingSchema>;
export type UpdateClothingInput = z.infer<typeof updateClothingSchema>;
export type ListClothingQuery = z.infer<typeof listClothingQuerySchema>;
