import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { Person, UserRole } from "../../api/types";
import { ToastProvider } from "../../context/ToastContext";
import People from "../People";

const PEOPLE: Person[] = [
  { id: "p1", name: "Erwan", group: "danseurs", ageGroup: "adultes", activeLoanCount: 0, pastLoanCount: 0 },
];

vi.mock("../../api/people", () => ({
  listPeople: vi.fn(async () => ({ people: PEOPLE })),
  createPerson: vi.fn(),
  updatePerson: vi.fn(),
  deletePerson: vi.fn(),
}));

let currentRole: UserRole = "member";
vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({ user: { role: currentRole } }),
}));

async function renderPeople(role: UserRole) {
  currentRole = role;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <People />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
  await screen.findByText("Erwan");
}

describe("People — droits selon le rôle", () => {
  it("member peut ajouter, renommer et supprimer une personne", async () => {
    await renderPeople("member");
    expect(screen.getByText("Ajouter une personne")).toBeInTheDocument();
    expect(screen.getByText("Renommer")).toBeInTheDocument();
    expect(screen.getByText("Supprimer")).toBeInTheDocument();
  });

  it("viewer (lecteur) consulte la liste sans aucune action", async () => {
    await renderPeople("viewer");
    expect(screen.getByText("Erwan")).toBeInTheDocument();
    expect(screen.queryByText("Ajouter une personne")).not.toBeInTheDocument();
    expect(screen.queryByText("Renommer")).not.toBeInTheDocument();
    expect(screen.queryByText("Supprimer")).not.toBeInTheDocument();
  });
});
