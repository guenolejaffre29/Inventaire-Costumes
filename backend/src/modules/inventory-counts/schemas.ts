import { z } from "zod";

export const saveCountSchema = z.object({
  countedQuantity: z.number().int().min(0).max(100_000),
});
