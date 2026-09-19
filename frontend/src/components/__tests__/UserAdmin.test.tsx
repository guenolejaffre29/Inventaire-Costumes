import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { User, UserRole } from "../../api/types";
import { ToastProvider } from "../../context/ToastContext";
import { UserAdmin } from "../UserAdmin";

const USERS: User[] = [
  { id: "u-super", email: "fondateur@kevrenn.bzh", displayName: "Fondateur", role: "superadmin", isActive: true, isActivated: true },
  { id: "u-admin", email: "admin@kevrenn.bzh", displayName: "Autre Admin", role: "admin", isActive: true, isActivated: true },
  { id: "u-member", email: "membre@kevrenn.bzh", displayName: "Un Membre", role: "member", isActive: true, isActivated: true },
] as User[];

vi.mock("../../api/users", () => ({
  listUsers: vi.fn(async () => ({ users: USERS })),
  createUser: vi.fn(),
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
  resetUserPassword: vi.fn(),
}));

let currentRole: UserRole = "admin";
let currentId = "u-admin";
vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({ user: { id: currentId, role: currentRole } }),
}));

async function renderAs(role: UserRole, id: string) {
  currentRole = role;
  currentId = id;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <UserAdmin />
      </ToastProvider>
    </QueryClientProvider>,
  );
  // La liste est rendue vide pendant le chargement : on attend une vraie ligne.
  await screen.findByText("Fondateur");
  return within(screen.getByRole("list"));
}

function row(list: ReturnType<typeof within>, name: string) {
  return within(list.getByText(name).closest("li")!);
}

describe("Gestion des comptes", () => {
  it("un administrateur ordinaire ne gère que les membres", async () => {
    const list = await renderAs("admin", "u-admin");

    // Le compte du superadmin est visible, mais sans aucune action.
    const superRow = row(list, "Fondateur");
    expect(superRow.getByText("Superadministrateur")).toBeInTheDocument();
    expect(superRow.queryByText("Supprimer")).not.toBeInTheDocument();
    expect(superRow.queryByText("Désactiver")).not.toBeInTheDocument();

    // Un autre administrateur non plus.
    expect(row(list, "Autre Admin").queryByText("Supprimer")).not.toBeInTheDocument();

    // Les membres, si.
    const memberRow = row(list, "Un Membre");
    expect(memberRow.getByText("Supprimer")).toBeInTheDocument();
    expect(memberRow.getByText("Désactiver")).toBeInTheDocument();

    // …et il ne peut pas créer d'administrateur.
    expect(screen.queryByRole("option", { name: "Administrateur" })).not.toBeInTheDocument();
  });

  it("le superadmin gère les administrateurs et peut en créer", async () => {
    const list = await renderAs("superadmin", "u-super");

    const adminRow = row(list, "Autre Admin");
    expect(adminRow.getByText("Supprimer")).toBeInTheDocument();
    expect(adminRow.getByText("Désactiver")).toBeInTheDocument();

    expect(screen.getByRole("option", { name: "Administrateur" })).toBeInTheDocument();

    // Son propre compte reste insupprimable et indésactivable.
    const ownRow = row(list, "Fondateur");
    expect(ownRow.queryByText("Supprimer")).not.toBeInTheDocument();
    expect(ownRow.queryByText("Désactiver")).not.toBeInTheDocument();
    // Il peut en revanche se régénérer un accès.
    expect(ownRow.getByText(/Réinitialiser le mot de passe|Régénérer le code/)).toBeInTheDocument();
  });
});
