import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { UserRole } from "../../api/types";
import { ToastProvider } from "../../context/ToastContext";
import { TreeManager } from "../TreeManager";

interface Node {
  id: string;
  name: string;
  parentId: string | null;
  position: number;
}

const NODES: Node[] = [{ id: "c1", name: "Costumes", parentId: null, position: 0 }];

const api = {
  list: vi.fn(async () => ({ items: NODES })),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  reorder: vi.fn(),
  listKey: "items",
};

let currentRole: UserRole = "member";
vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({ user: { role: currentRole } }),
}));

async function renderTree(role: UserRole) {
  currentRole = role;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <TreeManager<Node> title="Catégories" emptyLabel="Aucune" queryKey="tree-test" api={api} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  await screen.findAllByText("Costumes");
}

describe("TreeManager — droits selon le rôle", () => {
  it("member peut ajouter, réordonner, modifier et supprimer", async () => {
    await renderTree("member");
    expect(screen.getAllByText("Costumes").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Ajouter" })).toBeInTheDocument();
    expect(screen.getByLabelText("Monter")).toBeInTheDocument();
    expect(screen.getByText("Modifier")).toBeInTheDocument();
    expect(screen.getByText("Supprimer")).toBeInTheDocument();
  });

  it("editor (modificateur) voit l'arborescence mais sans aucun contrôle de gestion", async () => {
    await renderTree("editor");
    expect(screen.getAllByText("Costumes").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Ajouter" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Monter")).not.toBeInTheDocument();
    expect(screen.queryByText("Modifier")).not.toBeInTheDocument();
    expect(screen.queryByText("Supprimer")).not.toBeInTheDocument();
  });

  it("viewer (lecteur) voit l'arborescence en lecture seule", async () => {
    await renderTree("viewer");
    expect(screen.getAllByText("Costumes").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Ajouter" })).not.toBeInTheDocument();
    expect(screen.queryByText("Supprimer")).not.toBeInTheDocument();
  });
});
