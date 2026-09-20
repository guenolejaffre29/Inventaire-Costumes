import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import Login from "../Login";

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({ user: null, login: vi.fn() }),
}));

describe("Login", () => {
  it("propose de démarrer un nouvel inventaire, en plus de se connecter", () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );
    const link = screen.getByRole("link", { name: "Commencer un nouvel inventaire" });
    expect(link).toHaveAttribute("href", "/nouvel-inventaire");
  });
});
