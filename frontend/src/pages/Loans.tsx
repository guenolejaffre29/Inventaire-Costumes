import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { listCurrentBorrowers, listLoans } from "../api/loans";
import { listPeople } from "../api/people";
import { canWriteInventory, type Loan } from "../api/types";
import { Badge, Button, Card, EmptyState, Spinner, TextField } from "../components/ui";
import { useAuth } from "../context/AuthContext";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}

function LoanRow({ loan }: { loan: Loan }) {
  return (
    <li className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
      <div>
        <Link
          to={`/clothes/${loan.clothingItem.id}`}
          state={{ backTo: "/prets?mode=personnes", backLabel: "Prêts" }}
          className="font-medium hover:text-brand-600"
        >
          {loan.clothingItem.name}
        </Link>
        <div className="text-gray-500 dark:text-gray-400">
          {loan.clothingItem.reference}
          {loan.clothingItem.category ? ` · ${loan.clothingItem.category.name}` : ""}
        </div>
      </div>
      <div className="text-right shrink-0">
        {loan.returnedAt ? (
          <Badge tone="gray">Rendu le {formatDate(loan.returnedAt)}</Badge>
        ) : (
          <Badge tone="amber">Emprunté le {formatDate(loan.lentAt)}</Badge>
        )}
      </div>
    </li>
  );
}

/** Vue par défaut : une ligne par personne ayant des costumes en ce moment. */
function CurrentBorrowersList({ onSelect }: { onSelect: (personId: string) => void }) {
  const { data, isLoading } = useQuery({
    queryKey: ["loans", "current-borrowers"],
    queryFn: listCurrentBorrowers,
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  const borrowers = data?.borrowers ?? [];

  if (borrowers.length === 0) {
    return (
      <EmptyState
        icon="✅"
        title="Aucun emprunt en cours"
        description="Tous les costumes sont rentrés. Utilisez la recherche ci-dessus pour retrouver un emprunt passé."
      />
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400">
        Prêts en cours ({borrowers.length} personne{borrowers.length > 1 ? "s" : ""})
      </h2>
      <Card className="p-2">
        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {borrowers.map((borrower) => (
            <li key={borrower.name}>
              <button
                type="button"
                onClick={() => onSelect(borrower.id)}
                className="w-full flex items-center justify-between gap-3 px-3 py-3 text-left text-sm rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800/60"
              >
                <span className="min-w-0">
                  <span className="font-medium block truncate">{borrower.name}</span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    depuis le {formatDate(borrower.since)}
                  </span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <Badge tone="amber">
                    {borrower.itemCount} pièce{borrower.itemCount > 1 ? "s" : ""}
                  </Badge>
                  <span aria-hidden className="text-gray-400">
                    ›
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/** Détail d'une personne : ce qu'elle a en ce moment, puis ce qu'elle a déjà rendu. */
function BorrowerDetail({
  personId,
  onBack,
  onLend,
}: {
  personId: string;
  onBack: () => void;
  onLend: () => void;
}) {
  const { user } = useAuth();
  const canLend = canWriteInventory(user?.role);
  const { data, isLoading } = useQuery({
    queryKey: ["loans", "person", personId],
    queryFn: () => listLoans({ personId }),
  });
  const { data: peopleData } = useQuery({ queryKey: ["people"], queryFn: listPeople });

  // Le nom vient du référentiel : une personne sans aucun emprunt doit quand même s'afficher.
  const name = peopleData?.people.find((person) => person.id === personId)?.name ?? "Personne";

  const activeLoans = data?.loans.filter((l) => !l.returnedAt) ?? [];
  const pastLoans = data?.loans.filter((l) => l.returnedAt) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        onClick={onBack}
        className="self-start text-sm text-gray-600 hover:text-brand-600 dark:text-gray-400"
      >
        ← Retour aux prêts en cours
      </button>

      <h2 className="text-xl font-semibold">{name}</h2>

      {/* Un seul endroit pour prêter : on bascule sur « Sortie » avec cette personne choisie. */}
      {canLend && (
        <Button variant="secondary" className="self-start" onClick={onLend}>
          Prêter une pièce à {name}
        </Button>
      )}

      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      )}

      {data && data.total === 0 && (
        <EmptyState icon="📭" title="Aucun emprunt" description="Cette personne n'a jamais emprunté de costume." />
      )}

      {activeLoans.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400">En cours ({activeLoans.length})</h3>
          <Card className="p-2">
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {activeLoans.map((loan) => (
                <LoanRow key={loan.id} loan={loan} />
              ))}
            </ul>
          </Card>
        </div>
      )}

      {pastLoans.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400">Historique ({pastLoans.length})</h3>
          <Card className="p-2">
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {pastLoans.map((loan) => (
                <LoanRow key={loan.id} loan={loan} />
              ))}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}

/**
 * Vue « Par personne » de l'onglet Prêts (ancien onglet Emprunts) : qui a quoi en ce moment,
 * et l'historique d'une personne. La personne consultée vit dans l'URL : le retour arrière du
 * navigateur fonctionne, et un lien vers la fiche d'une personne reste partageable.
 */
export function LoansByPerson() {
  const [params, setParams] = useSearchParams();
  const selectedPersonId = params.get("personne") ?? "";
  const search = params.get("recherche") ?? "";

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: key === "recherche" });
  };

  const { data: searchData, isLoading: isSearching } = useQuery({
    queryKey: ["loans", "search", search],
    queryFn: () => listLoans({ search }),
    enabled: !selectedPersonId && search.trim().length > 0,
  });

  return (
    <div className="flex flex-col gap-4">
      {selectedPersonId ? (
        <BorrowerDetail
          personId={selectedPersonId}
          onBack={() => setParam("personne", "")}
          onLend={() => setParams({ personne: selectedPersonId })}
        />
      ) : (
        <>
          <Card className="p-4">
            <TextField
              label="Rechercher une personne"
              placeholder="Nom de l'emprunteur…"
              value={search}
              onChange={(e) => setParam("recherche", e.target.value)}
            />
          </Card>

          {search.trim().length === 0 && <CurrentBorrowersList onSelect={(id) => setParam("personne", id)} />}

          {search.trim().length > 0 && isSearching && (
            <div className="flex justify-center py-16">
              <Spinner />
            </div>
          )}

          {search.trim().length > 0 && searchData && (
            <SearchResults loans={searchData.loans} onSelect={(id) => setParam("personne", id)} />
          )}
        </>
      )}
    </div>
  );
}

/** Résultats de recherche regroupés par personne, pour ouvrir directement sa fiche. */
function SearchResults({ loans, onSelect }: { loans: Loan[]; onSelect: (personId: string) => void }) {
  const byPerson = new Map(loans.map((loan) => [loan.person.id, loan.person.name]));
  const people = [...byPerson].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "fr"));

  if (people.length === 0) {
    return (
      <EmptyState icon="📭" title="Aucun prêt trouvé" description="Personne portant ce nom n'a jamais emprunté de costume." />
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400">
        {people.length} personne{people.length > 1 ? "s" : ""} trouvée{people.length > 1 ? "s" : ""}
      </h2>
      <Card className="p-2">
        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {people.map(({ id, name }) => {
            const active = loans.filter((l) => l.person.id === id && !l.returnedAt).length;
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => onSelect(id)}
                  className="w-full flex items-center justify-between gap-3 px-3 py-3 text-left text-sm rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800/60"
                >
                  <span className="font-medium truncate">{name}</span>
                  <span className="flex items-center gap-2 shrink-0">
                    {active > 0 ? (
                      <Badge tone="amber">
                        {active} en cours
                      </Badge>
                    ) : (
                      <Badge tone="gray">Tout rendu</Badge>
                    )}
                    <span aria-hidden className="text-gray-400">
                      ›
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
