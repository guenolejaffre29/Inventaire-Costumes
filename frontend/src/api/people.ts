import { apiFetch } from "./client";
import type { Person, PersonAgeGroup, PersonGroup } from "./types";

export interface PersonInput {
  name: string;
  group: PersonGroup;
  ageGroup: PersonAgeGroup | null;
}

export function listPeople() {
  return apiFetch<{ people: Person[] }>("/people");
}

export function createPerson(input: PersonInput) {
  return apiFetch<{ person: Person }>("/people", { method: "POST", body: input });
}

export function updatePerson(id: string, input: PersonInput) {
  return apiFetch<{ person: Person }>(`/people/${id}`, { method: "PATCH", body: input });
}

export function setDepositCheck(id: string, depositCheck: boolean) {
  return apiFetch<{ person: Person }>(`/people/${id}/caution`, { method: "PATCH", body: { depositCheck } });
}

export function deletePerson(id: string) {
  return apiFetch<void>(`/people/${id}`, { method: "DELETE" });
}
