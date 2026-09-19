import { apiFetch } from "./client";
import type { DashboardStatistics } from "./types";

export function fetchDashboardStatistics() {
  return apiFetch<DashboardStatistics>("/dashboard/statistics");
}

