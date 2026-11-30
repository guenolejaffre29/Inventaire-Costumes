import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { Person, UserRole } from "../../api/types";
import { ToastProvider } from "../../context/ToastContext";
import { setDepositCheck } from "../../api/people";
import People from "../People";

const PEOPLE: Person[] = [
  { id: "p1", name: "Erwan", group: "danseurs", ageGroup: "adultes", depositCheck: false, activeLoanCount: 0, pastLoanCount: 0 },
];

vi.mock("../../api/people", () => ({
  listPeople: vi.fn(async () => ({ people: PEOPLE })),
  createPerson: vi.fn(),
  updatePerson: vi.fn(),
  deletePerson: vi.fn(),
  // Comme le serveur : la liste rechargée après l'enregistrement reflète la case cochée.
  setDepositCheck: vi.fn(async (id: string, depositCheck: boolean) => {
    const person = PEOPLE.find((p) => p.id === id)!;
    person.depositCheck = depositCheck;
    return { person };
  }),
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
  it("member peut ajouter, modifier et supprimer une personne", async () => {
    await renderPeople("member");
    expect(screen.getByText("Ajouter une personne")).toBeInTheDocument();
    expect(screen.getByText("Modifier")).toBeInTheDocument();
    expect(screen.getByText("Supprimer")).toBeInTheDocument();
  });

  it("viewer (lecteur) consulte la liste sans aucune action", async () => {
    await renderPeople("viewer");
    expect(screen.getByText("Erwan")).toBeInTheDocument();
    expect(screen.queryByText("Ajouter une personne")).not.toBeInTheDocument();
    expect(screen.queryByText("Modifier")).not.toBeInTheDocument();
    expect(screen.queryByText("Supprimer")).not.toBeInTheDocument();
  });

  it("member coche le chèque de caution d'une personne", async () => {
    await renderPeople("member");
    const box = screen.getByRole("checkbox", { name: "Chèque de caution fourni par Erwan" });
    expect(box).not.toBeChecked();

    fireEvent.click(box);

    await waitFor(() => expect(setDepositCheck).toHaveBeenCalledWith("p1", true));
    expect(box).toBeChecked();
  });

  it("viewer voit le chèque de caution sans pouvoir le modifier", async () => {
    await renderPeople("viewer");
    expect(screen.getByRole("checkbox", { name: "Chèque de caution fourni par Erwan" })).toBeDisabled();
  });

  it("filtre la liste par nom", async () => {
    await renderPeople("viewer");
    fireEvent.change(screen.getByLabelText("Rechercher une personne"), { target: { value: "zzz" } });
    expect(screen.queryByText("Erwan")).not.toBeInTheDocument();
    expect(screen.getByText("Personne à ce nom")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Rechercher une personne"), { target: { value: "erw" } });
    expect(screen.getByText("Erwan")).toBeInTheDocument();
  });
});
