import { describe, expect, it } from "vitest";
import { flattenTree } from "../tree";

interface Node {
  id: string;
  name: string;
  parentId: string | null;
}

describe("flattenTree", () => {
  it("place les nœuds racine avant leurs enfants, avec la bonne profondeur", () => {
    const nodes: Node[] = [
      { id: "child", name: "Enfant", parentId: "root" },
      { id: "root", name: "Racine", parentId: null },
      { id: "grandchild", name: "Petit-enfant", parentId: "child" },
    ];

    const result = flattenTree(nodes);

    expect(result.map((r) => r.node.id)).toEqual(["root", "child", "grandchild"]);
    expect(result.map((r) => r.depth)).toEqual([0, 1, 2]);
  });

  it("gère plusieurs racines et plusieurs enfants au même niveau", () => {
    const nodes: Node[] = [
      { id: "a", name: "A", parentId: null },
      { id: "b", name: "B", parentId: null },
      { id: "a1", name: "A1", parentId: "a" },
      { id: "a2", name: "A2", parentId: "a" },
    ];

    const result = flattenTree(nodes);

    expect(result.map((r) => r.node.id)).toEqual(["a", "a1", "a2", "b"]);
  });

  it("retourne un tableau vide pour une liste vide", () => {
    expect(flattenTree([])).toEqual([]);
  });

  it("ignore silencieusement un parentId qui ne correspond à aucun nœud (orphelin)", () => {
    const nodes: Node[] = [{ id: "orphan", name: "Orphelin", parentId: "missing-parent" }];
    expect(flattenTree(nodes)).toEqual([]);
  });
});
