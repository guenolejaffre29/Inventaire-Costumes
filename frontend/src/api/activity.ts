import { apiFetch } from "./client";
import type { ActivityLogEntry, InventoryMovement } from "./types";

export function listActivityLog(page = 1) {
  return apiFetch<{ entries: ActivityLogEntry[]; total: number; page: number; pageSize: number }>(
    "/activity-log",
    { query: { page } },
  );
}

export function listInventoryMovements(page = 1) {
  return apiFetch<{ movements: InventoryMovement[]; total: number; page: number; pageSize: number }>(
    "/inventory-movements",
    { query: { page } },
  );
}
