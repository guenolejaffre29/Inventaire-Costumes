import { z } from "zod";

// superadmin n'est jamais attribuable via l'API (voir routes.ts : posé uniquement par la
// migration, sur le compte fondateur).
// "member" est affiché « Modificateur » dans l'interface. "editor" (ancien modificateur
// restreint) n'est plus attribuable ; la valeur reste en base pour les comptes existants.
const ASSIGNABLE_ROLES = ["admin", "member", "viewer"] as const;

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
