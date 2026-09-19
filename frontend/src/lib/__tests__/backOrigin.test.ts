import { describe, expect, it } from "vitest";
import { readBackOrigin } from "../backOrigin";

describe("readBackOrigin", () => {
  it("lit une origine complète", () => {
    expect(readBackOrigin({ backTo: "/par-categorie?categoryId=abc", backLabel: "Costumes" })).toEqual({
      backTo: "/par-categorie?categoryId=abc",
      backLabel: "Costumes",
    });
  });

  it("ignore un état absent ou vide", () => {
    expect(readBackOrigin(null)).toBeNull();
    expect(readBackOrigin(undefined)).toBeNull();
    expect(readBackOrigin({})).toBeNull();
  });

  it("ignore un état incomplet ou mal typé", () => {
    expect(readBackOrigin({ backTo: "/par-categorie" })).toBeNull();
    expect(readBackOrigin({ backLabel: "Costumes" })).toBeNull();
    expect(readBackOrigin({ backTo: 42, backLabel: "Costumes" })).toBeNull();
    expect(readBackOrigin("chaîne")).toBeNull();
  });
});
