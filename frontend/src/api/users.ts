import { apiFetch } from "./client";
import type { User, UserRole } from "./types";

export function listUsers() {
  return apiFetch<{ users: User[] }>("/users");
}

export function createUser(input: { email: string; displayName: string; role: UserRole }) {
  return apiFetch<{ user: User; activationCode: string }>("/users", { method: "POST", body: input });
}

export function updateUser(id: string, input: { displayName?: string; role?: UserRole; isActive?: boolean }) {
  return apiFetch<{ user: User }>(`/users/${id}`, { method: "PATCH", body: input });
}

/** Suppression définitive. Ce que la personne a saisi reste dans l'inventaire, sans auteur. */
export function deleteUser(id: string) {
  return apiFetch<{ ok: true }>(`/users/${id}`, { method: "DELETE" });
}

export function resetUserPassword(id: string) {
  return apiFetch<{ user: User; activationCode: string }>(`/users/${id}/reset-password`, { method: "POST" });
}
