/**
 * Génère les initiales majuscules d'un nom, ex. "Gilet ville noir" -> "GVN".
 * Seules les lettres et chiffres comptent, sans accent : "beguins (Famille Le Port)" donne
 * "BFLP" et non "B(LP", "Sac à main" donne "SAM". Ne sert qu'aux nouvelles références : les
 * références existantes ne sont jamais recalculées.
 */
export function initialsFromName(name: string): string {
  const words = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  const initials = words
    .slice(0, 4)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
  return initials || "ART";
}

/** Construit une référence interne unique "INITIALES-001" en évitant les collisions existantes. */
export function buildReference(name: string, existingReferences: Set<string>): string {
  const prefix = initialsFromName(name);
  let counter = 1;
  let candidate = `${prefix}-${String(counter).padStart(3, "0")}`;
  while (existingReferences.has(candidate)) {
    counter += 1;
    candidate = `${prefix}-${String(counter).padStart(3, "0")}`;
  }
  return candidate;
}
