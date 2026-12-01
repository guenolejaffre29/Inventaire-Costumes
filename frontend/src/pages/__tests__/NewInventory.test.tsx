import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import NewInventory from "../NewInventory";

vi.mock("../../api/setup", () => ({
  fetchSetupStatus: vi.fn(),
}));

const setupApi = await import("../../api/setup");

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/nouvel-inventaire"]}>
        <Routes>
          <Route path="/nouvel-inventaire" element={<NewInventory />} />
          <Route path="/setup" element={<div>ÉCRAN DE CONFIGURATION</div>} />
          <Route path="/login" element={<div>ÉCRAN DE CONNEXION</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("NewInventory", () => {
  it("redirige vers /setup quand CETTE installation est elle-même vierge", async () => {
    vi.mocked(setupApi.fetchSetupStatus).mockResolvedValue({
      needsSetup: true,
      requiresToken: false,
      seed: null,
    });
    renderPage();
    expect(await screen.findByText("ÉCRAN DE CONFIGURATION")).toBeInTheDocument();
  });

  it("explique comment déployer une nouvelle installation quand celle-ci a déjà des données", async () => {
    vi.mocked(setupApi.fetchSetupStatus).mockResolvedValue({
      needsSetup: false,
      requiresToken: false,
      seed: null,
    });
    renderPage();
    expect(await screen.findByText(/Démarrer un nouvel inventaire/)).toBeInTheDocument();
    expect(screen.getByText("Sur un VPS OVH")).toBeInTheDocument();
    expect(screen.getByText("Retour à la connexion")).toBeInTheDocument();
  });
});
