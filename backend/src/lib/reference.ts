/** Génère les initiales majuscules d'un nom, ex. "Gilet ville noir" -> "GVN". */
export function initialsFromName(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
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
