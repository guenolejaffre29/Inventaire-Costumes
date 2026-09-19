import { z } from "zod";

export const createLocationSchema = z.object({
  name: z.string().min(1).max(120),
  parentId: z.string().uuid().nullable().optional(),
});

export const updateLocationSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  parentId: z.string().uuid().nullable().optional(),
});

export const reorderLocationsSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1),
});
