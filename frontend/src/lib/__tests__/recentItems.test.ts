import { beforeEach, describe, expect, it } from "vitest";
import { forgetRecentItem, getRecentItems, recordRecentItem } from "../recentItems";

const item = (n: number) => ({ id: `item-${n}`, name: `Vêtement ${n}`, reference: `REF-${n}` });

describe("recentItems", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("commence vide", () => {
    expect(getRecentItems()).toEqual([]);
  });

  it("place la fiche la plus récente en tête", () => {
    recordRecentItem(item(1));
    recordRecentItem(item(2));

    expect(getRecentItems().map((i) => i.id)).toEqual(["item-2", "item-1"]);
  });

  it("ne garde qu'une entrée par fiche, en la remontant en tête", () => {
    recordRecentItem(item(1));
    recordRecentItem(item(2));
    recordRecentItem(item(1));

    expect(getRecentItems().map((i) => i.id)).toEqual(["item-1", "item-2"]);
  });

  it("limite la liste à 6 fiches", () => {
    for (let n = 1; n <= 9; n++) recordRecentItem(item(n));

    const ids = getRecentItems().map((i) => i.id);
    expect(ids).toHaveLength(6);
    expect(ids[0]).toBe("item-9");
    expect(ids).not.toContain("item-3");
  });

  it("oublie une fiche supprimée", () => {
    recordRecentItem(item(1));
    recordRecentItem(item(2));

    forgetRecentItem("item-1");

    expect(getRecentItems().map((i) => i.id)).toEqual(["item-2"]);
  });
});
