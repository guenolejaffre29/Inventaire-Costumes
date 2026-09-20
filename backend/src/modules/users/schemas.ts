import { z } from "zod";

// superadmin n'est jamais attribuable via l'API (voir routes.ts : posé uniquement par la
// migration, sur le compte fondateur).
const ASSIGNABLE_ROLES = ["admin", "member", "editor", "viewer"] as const;

export const createUserSchema = z.object({
  email: z.string().email(),
  displayName: z.string().min(1).max(120),
  role: z.enum(ASSIGNABLE_ROLES).default("member"),
});

export const updateUserSchema = z.object({
  displayName: z.string().min(1).max(120).optional(),
  role: z.enum(ASSIGNABLE_ROLES).optional(),
  isActive: z.boolean().optional(),
});
