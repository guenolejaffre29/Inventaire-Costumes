import { apiFetch } from "./client";
import type { User } from "./types";

export function login(email: string, password: string) {
  return apiFetch<{ user: User }>("/auth/login", { method: "POST", body: { email, password } });
}

export function activate(email: string, code: string, newPassword: string) {
  return apiFetch<{ user: User }>("/auth/activate", { method: "POST", body: { email, code, newPassword } });
}

export function logout() {
  return apiFetch<{ ok: true }>("/auth/logout", { method: "POST" });
}

export function fetchCurrentUser() {
  return apiFetch<{ user: User }>("/auth/me");
}

export function markTutorialSeen() {
  return apiFetch<{ ok: true }>("/auth/tutorial-seen", { method: "POST" });
}

export function changePassword(currentPassword: string, newPassword: string) {
  return apiFetch<{ ok: true }>("/auth/change-password", {
    method: "POST",
    body: { currentPassword, newPassword },
  });
}
