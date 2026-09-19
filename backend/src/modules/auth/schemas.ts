import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(10, "Le nouveau mot de passe doit contenir au moins 10 caractères."),
});

export const activateSchema = z.object({
  email: z.string().email(),
  code: z.string().min(1),
  newPassword: z.string().min(10, "Le mot de passe doit contenir au moins 10 caractères."),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ActivateInput = z.infer<typeof activateSchema>;
