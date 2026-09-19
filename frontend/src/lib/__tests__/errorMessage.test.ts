import { describe, expect, it } from "vitest";
import { ApiError } from "../../api/client";
import { toUserMessage } from "../errorMessage";

describe("toUserMessage", () => {
  it("renvoie le message du serveur pour une ApiError", () => {
    const error = new ApiError(409, "CONFLICT", "Un compte existe déjà avec cet email.");
    expect(toUserMessage(error, "fallback")).toBe("Un compte existe déjà avec cet email.");
  });

  it("renvoie un message réseau générique pour une TypeError (échec fetch)", () => {
    const error = new TypeError("Failed to fetch");
    expect(toUserMessage(error, "fallback")).toBe(
      "La connexion au serveur a échoué. Vérifiez votre connexion et réessayez.",
    );
  });

  it("renvoie le message de repli pour toute autre erreur", () => {
    expect(toUserMessage(new Error("boom"), "Message de repli")).toBe("Message de repli");
    expect(toUserMessage("chaine quelconque", "Message de repli")).toBe("Message de repli");
    expect(toUserMessage(undefined, "Message de repli")).toBe("Message de repli");
  });
});
