import { describe, expect, it } from "vitest";
import { buildReference, initialsFromName } from "../src/lib/reference.js";

describe("Références générées", () => {
  it("ignore la ponctuation et les accents", () => {
    expect(initialsFromName("beguins (Famille Le Port)")).toBe("BFLP");
    expect(initialsFromName("Sac à main")).toBe("SAM");
    expect(initialsFromName("coiffe 1940 (Famille Griffin)")).toBe("C1FG");
    expect(initialsFromName("Gilet ville noir")).toBe("GVN");
  });

  it("retombe sur ART quand le nom n'a ni lettre ni chiffre", () => {
    expect(initialsFromName("—")).toBe("ART");
  });

  it("évite les références déjà prises", () => {
    expect(buildReference("Gilet ville noir", new Set(["GVN-001"]))).toBe("GVN-002");
  });
});
