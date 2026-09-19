interface TreeNode {
  id: string;
  name: string;
  parentId: string | null;
}

/** Trie une liste plate parent/enfant en respectant la hiérarchie, avec la profondeur de chaque nœud. */
export function flattenTree<T extends TreeNode>(nodes: T[]): { node: T; depth: number }[] {
  const byParent = new Map<string | null, T[]>();
  for (const node of nodes) {
    const siblings = byParent.get(node.parentId) ?? [];
    siblings.push(node);
    byParent.set(node.parentId, siblings);
  }

  const result: { node: T; depth: number }[] = [];
  function visit(parentId: string | null, depth: number) {
    for (const node of byParent.get(parentId) ?? []) {
      result.push({ node, depth });
      visit(node.id, depth + 1);
    }
  }
  visit(null, 0);
  return result;
}
