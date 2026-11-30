import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Person } from "../../api/types";
import { PersonPicker } from "../PersonPicker";

const people: Person[] = [
  { id: "1", name: "Erwan Enfant", group: "danseurs", ageGroup: "enfants", depositCheck: false, activeLoanCount: 0, pastLoanCount: 0 },
  { id: "2", name: "Maiwenn Ado", group: "danseurs", ageGroup: "ados", depositCheck: false, activeLoanCount: 0, pastLoanCount: 0 },
  { id: "3", name: "Nolwenn Adulte", group: "danseurs", ageGroup: "adultes", depositCheck: false, activeLoanCount: 0, pastLoanCount: 0 },
  { id: "4", name: "Yann Sonneur", group: "sonneurs", ageGroup: "adultes", depositCheck: false, activeLoanCount: 0, pastLoanCount: 0 },
  { id: "5", name: "Marion Autre", group: "autres", ageGroup: null, depositCheck: false, activeLoanCount: 0, pastLoanCount: 0 },
];

function renderPicker() {
  const onSelect = vi.fn();
  render(<PersonPicker people={people} selectedPersonId="" onSelect={onSelect} />);
  return {
    onSelect,
    groupe: screen.getByLabelText("Groupe"),
    age: screen.getByLabelText("Tranche d'âge"),
    personne: screen.getByLabelText("Personne"),
  };
}

describe("PersonPicker", () => {
  it("ne propose aucune personne tant que le groupe n'est pas choisi", () => {
    const { personne } = renderPicker();
    expect(personne).toBeDisabled();
    expect(screen.queryByRole("option", { name: "Erwan Enfant" })).not.toBeInTheDocument();
  });

  it("ne propose que les personnes du groupe et de la tranche d'âge choisis", async () => {
    const user = userEvent.setup();
    const { groupe, age } = renderPicker();

    await user.selectOptions(groupe, "danseurs");
    await user.selectOptions(age, "ados");

    expect(screen.getByRole("option", { name: "Maiwenn Ado" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Erwan Enfant" })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Yann Sonneur" })).not.toBeInTheDocument();
  });

  it("saute la tranche d'âge pour le groupe « Autres »", async () => {
    const user = userEvent.setup();
    const { groupe, age } = renderPicker();

    await user.selectOptions(groupe, "autres");

    expect(age).toBeDisabled();
    expect(screen.getByRole("option", { name: "Marion Autre" })).toBeInTheDocument();
  });

  it("signale une catégorie sans personne", async () => {
    const user = userEvent.setup();
    const { groupe, age } = renderPicker();

    await user.selectOptions(groupe, "sonneurs");
    await user.selectOptions(age, "enfants");

    expect(screen.getByText("Personne dans cette catégorie pour l'instant.")).toBeInTheDocument();
  });

  it("réinitialise la personne choisie quand on change de groupe", async () => {
    const user = userEvent.setup();
    const { groupe, onSelect } = renderPicker();

    await user.selectOptions(groupe, "danseurs");

    expect(onSelect).toHaveBeenCalledWith("");
  });

  it("affiche directement une personne déjà choisie, avec son groupe et sa tranche d'âge", () => {
    render(<PersonPicker people={people} selectedPersonId="2" onSelect={vi.fn()} />);
    expect(screen.getByLabelText("Groupe")).toHaveValue("danseurs");
    expect(screen.getByLabelText("Tranche d'âge")).toHaveValue("ados");
    expect(screen.getByLabelText("Personne")).toHaveValue("2");
  });

  it("permet de choisir une personne en tapant son nom", async () => {
    const user = userEvent.setup();
    const { onSelect } = renderPicker();
    await user.type(screen.getByLabelText("Rechercher par nom"), "maiw");
    await user.click(screen.getByRole("button", { name: "Maiwenn Ado" }));
    expect(onSelect).toHaveBeenCalledWith("2");
  });

  it("prévient quand la personne choisie n'a pas de chèque de caution", () => {
    render(<PersonPicker people={people} selectedPersonId="4" onSelect={vi.fn()} />);
    expect(screen.getByRole("note")).toHaveTextContent("Yann Sonneur n'a pas encore donné de chèque de caution");
  });
});
