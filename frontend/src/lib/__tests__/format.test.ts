import { describe, expect, it } from "vitest";
import { formatEuros } from "../format";

describe("formatEuros", () => {
  it("écrit les montants à la française", () => {
    // Intl utilise des espaces insécables : on les normalise pour comparer.
    expect(formatEuros(9929.35).replace(/\s/g, " ")).toBe("9 929,35 €");
    expect(formatEuros(0).replace(/\s/g, " ")).toBe("0,00 €");
  });
});
