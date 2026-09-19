export type UserRole = "superadmin" | "admin" | "member";

/** Le superadmin a tous les droits d'un administrateur, plus la gestion des comptes admin. */
export function isAdminRole(role: UserRole | undefined): boolean {
  return role === "admin" || role === "superadmin";
}

export interface User {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  /** false tant que le guide de démarrage n'a pas été terminé ou passé. */
  hasSeenTutorial?: boolean;
  isActive?: boolean;
  isActivated?: boolean;
  createdAt?: string;
}

export interface Category {
  id: string;
  name: string;
  parentId: string | null;
  position: number;
}

export interface Location {
  id: string;
  name: string;
  parentId: string | null;
  position: number;
}

export interface Condition {
  id: string;
  name: string;
  position: number;
  isDefault: boolean;
}

export type PersonGroup = "danseurs" | "sonneurs" | "autres";
export type PersonAgeGroup = "enfants" | "ados" | "adultes";

export interface Person {
  id: string;
  name: string;
  group: PersonGroup;
  ageGroup: PersonAgeGroup | null;
  activeLoanCount: number;
  pastLoanCount: number;
}

export interface ActiveLoan {
  id: string;
  personId: string;
  borrowerName: string;
  lentAt: string;
}

export interface ClothingItem {
  id: string;
  reference: string;
  name: string;
  categoryId: string | null;
  category: Category | null;
  size: string | null;
  color: string | null;
  conditionId: string | null;
  condition: Condition | null;
  locationId: string | null;
  location: Location | null;
  quantity: number;
  availableQuantity: number;
  activeLoans: ActiveLoan[];
  estimatedValue: string | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Loan {
  id: string;
  person: { id: string; name: string; group: PersonGroup; ageGroup: PersonAgeGroup | null };
  /** Copie du nom de la personne, pour l'affichage direct d'une ligne de prêt. */
  borrowerName: string;
  lentAt: string;
  returnedAt: string | null;
  clothingItem: { id: string; name: string; reference: string; category: { id: string; name: string } | null };
}

export interface InventoryMovement {
  id: string;
  clothingItemId: string;
  delta: number;
  reason: string | null;
  createdAt: string;
  clothingItem?: { id: string; name: string; reference: string };
}

export interface ActivityLogEntry {
  id: string;
  entityType: string;
  entityId: string;
  action: "create" | "update" | "delete";
  summary: string;
  createdAt: string;
}

export interface DashboardStatistics {
  totalItems: number;
  totalQuantity: number;
  totalCategories: number;
  itemsToRepair: number;
  distributionByCategory: { label: string; count: number }[];
  distributionByCondition: { label: string; count: number }[];
}
