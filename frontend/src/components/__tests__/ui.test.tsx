import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Badge, Button, TextField } from "../ui";

describe("Button", () => {
  it("affiche son contenu et déclenche onClick", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Enregistrer</Button>);

    const button = screen.getByRole("button", { name: "Enregistrer" });
    await userEvent.click(button);

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("n'est pas cliquable quand disabled", async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Indisponible
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Indisponible" });
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("TextField", () => {
  it("affiche le label et le message d'erreur", () => {
    render(<TextField label="Email" error="Email invalide" value="" onChange={() => {}} />);

    expect(screen.getByText("Email")).toBeInTheDocument();
    expect(screen.getByText("Email invalide")).toBeInTheDocument();
  });
});

describe("Badge", () => {
  it("affiche son contenu", () => {
    render(<Badge tone="green">Disponible</Badge>);
    expect(screen.getByText("Disponible")).toBeInTheDocument();
  });
});
