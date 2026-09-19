import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/client";
import type { ClothingItem } from "../../api/types";
import { OfflineProvider, useOffline } from "../OfflineContext";
import { ToastProvider } from "../ToastContext";

vi.mock("../../api/clothes", () => ({
  adjustQuantity: vi.fn(),
  createLoan: vi.fn(),
  returnLoan: vi.fn(),
}));

const clothesApi = await import("../../api/clothes");

const item = {
  id: "item-1",
  name: "Chapeau paille",
  quantity: 10,
  availableQuantity: 10,
  activeLoans: [],
} as unknown as ClothingItem;

function Harness() {
  const { queue, queueAdjustQuantity } = useOffline();
  return (
    <div>
      <button type="button" onClick={() => queueAdjustQuantity(item, -1)}>
        retirer
      </button>
      <span data-testid="taille">{queue.length}</span>
    </div>
  );
}

function renderHarness() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <OfflineProvider>
          <Harness />
        </OfflineProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

/** La synchronisation se déclenche au retour en ligne : il faut donc partir hors ligne. */
function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", { value, configurable: true });
  window.dispatchEvent(new Event(value ? "online" : "offline"));
}

describe("File d'actions hors ligne", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    setOnline(false);
  });

  it("garde l'action en file quand la synchronisation échoue pour une raison passagère", async () => {
    const user = userEvent.setup();
    vi.mocked(clothesApi.adjustQuantity).mockRejectedValue(new ApiError(500, "internal", "Boum"));
    renderHarness();

    await user.click(screen.getByText("retirer"));
    expect(screen.getByTestId("taille")).toHaveTextContent("1");

    setOnline(true);
    await waitFor(() => expect(clothesApi.adjustQuantity).toHaveBeenCalled());
    expect(screen.getByTestId("taille")).toHaveTextContent("1");
  });

  it("abandonne la file et prévient quand le compte n'a plus accès (401)", async () => {
    const user = userEvent.setup();
    vi.mocked(clothesApi.adjustQuantity).mockRejectedValue(new ApiError(401, "unauthorized", "Session expirée"));
    renderHarness();

    await user.click(screen.getByText("retirer"));
    expect(screen.getByTestId("taille")).toHaveTextContent("1");

    setOnline(true);

    await waitFor(() => expect(screen.getByTestId("taille")).toHaveTextContent("0"));
    expect(await screen.findByText(/n'a plus accès à l'inventaire/)).toBeInTheDocument();
    // La file est bien vidée, y compris dans le stockage local.
    expect(localStorage.getItem("offline-action-queue-v1")).toBe("[]");
  });
});
