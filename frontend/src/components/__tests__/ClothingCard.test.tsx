import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import type { ClothingItem } from "../../api/types";
import { ClothingCard } from "../ClothingCard";

function makeItem(overrides: Partial<ClothingItem> = {}): ClothingItem {
  return {
    id: "item-1",
    reference: "GVN-001",
    name: "Gilet ville noir",
    categoryId: null,
    category: null,
    conditionId: null,
    condition: null,
    locationId: null,
    location: null,
    quantity: 3,
    availableQuantity: 3,
    activeLoans: [],
    estimatedValue: null,
    description: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function renderCard(item: ClothingItem) {
  return render(
    <MemoryRouter>
      <ClothingCard item={item} />
    </MemoryRouter>,
  );
}

describe("ClothingCard", () => {
  it("affiche le nom, la référence et le stock", () => {
    renderCard(makeItem());

    expect(screen.getByText("Gilet ville noir")).toBeInTheDocument();
    expect(screen.getByText("GVN-001")).toBeInTheDocument();
    expect(screen.getByText("Disponible : 3/3")).toBeInTheDocument();
  });

  it("affiche un badge « emprunté(s) » seulement si au moins une pièce est empruntée", () => {
    const { rerender } = renderCard(makeItem({ activeLoans: [] }));
    expect(screen.queryByText(/emprunté/)).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <ClothingCard
          item={makeItem({
            availableQuantity: 2,
            activeLoans: [{ id: "loan-1", personId: "p-1", borrowerName: "Camille", lentAt: "2026-01-02T00:00:00.000Z" }],
          })}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText("1 emprunté")).toBeInTheDocument();
  });

  it("affiche la catégorie quand elle est renseignée", () => {
    renderCard(
      makeItem({
        category: { id: "c1", name: "Vestes", parentId: null, position: 0 },
      }),
    );

    expect(screen.getByText(/GVN-001 · Vestes/)).toBeInTheDocument();
  });

  it("n'affiche que la référence quand la catégorie est vide", () => {
    renderCard(makeItem());
    expect(screen.getByText("GVN-001")).toBeInTheDocument();
  });

  it("mène vers la fiche détail de l'article", () => {
    renderCard(makeItem());
    expect(screen.getByRole("link")).toHaveAttribute("href", "/clothes/item-1");
  });
});
