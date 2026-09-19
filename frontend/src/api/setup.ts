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
  seed: { label: string; exportedAt: string; summary: SeedSummary } | null;
}

export function fetchSetupStatus() {
  return apiFetch<SetupStatus>("/setup/status");
}

export function runSetup(input: { email: string; displayName: string; mode: "seed" | "empty" }) {
  return apiFetch<{
    user: { id: string; email: string; displayName: string; role: UserRole };
    activationCode: string;
  }>("/setup", { method: "POST", body: input });
}
