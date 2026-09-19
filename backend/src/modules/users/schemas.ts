import { z } from "zod";

export const createUserSchema = z.object({
  email: z.string().email(),
  displayName: z.string().min(1).max(120),
  role: z.enum(["admin", "member"]).default("member"),
});

export const updateUserSchema = z.object({
  displayName: z.string().min(1).max(120).optional(),
  role: z.enum(["admin", "member"]).optional(),
  isActive: z.boolean().optional(),
});
