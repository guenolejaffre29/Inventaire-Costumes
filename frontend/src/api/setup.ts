import { apiFetch } from "./client";
import type { UserRole } from "./types";

export interface SeedSummary {
  clothingItems: number;
  totalQuantity: number;
  categories: number;
  locations: number;
  people: number;
  openLoans: number;
}

export interface SetupStatus {
  needsSetup: boolean;
  /** Un code d'installation (SETUP_TOKEN côté serveur) est requis pour configurer cette instance. */
  requiresToken: boolean;
  seed: { label: string; exportedAt: string; summary: SeedSummary } | null;
}

export function fetchSetupStatus() {
  return apiFetch<SetupStatus>("/setup/status");
}

export function runSetup(input: { email: string; displayName: string; mode: "seed" | "empty"; token?: string }) {
  return apiFetch<{
    user: { id: string; email: string; displayName: string; role: UserRole };
    activationCode: string;
  }>("/setup", { method: "POST", body: input });
}
