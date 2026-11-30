import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { listActiveLoans } from "../api/loans";
import { listPeople } from "../api/people";
import { canWriteInventory, type Loan } from "../api/types";
import { LendPicker } from "../components/LendPicker";
import { PersonPicker } from "../components/PersonPicker";
import { LoansByPerson } from "./Loans";
import { Badge, Button, Card, ConfirmBar, EmptyState, Spinner, TextField } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useReturnLoan, type ReturnTarget } from "../hooks/useReturnLoan";

type Mode = "sortie" | "entree" | "personnes";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}

/** Un prêt de l'onglet, sous la forme attendue par useReturnLoan. */
function toTarget(loan: Loan): ReturnTarget {
  return { itemId: loan.clothingItem.id, itemName: loan.clothingItem.name, loanId: loan.id, borrowerName: loan.borrowerName };
}

function ActiveLoanRow({
  loan,
  showPerson,
  canWrite,
  onReturn,
  disabled,
}: {
  loan: Loan;
  showPerson: boolean;
  canWrite: boolean;
  onReturn: (loan: Loan) => void;
  disabled: boolean;
}) {
  return (
    <li className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
      <div className="min-w-0">
        <Link
          to={`/clothes/${loan.clothingItem.id}`}
          state={{ backTo: "/prets", backLabel: "Prêts" }}
          className="font-medium hover:text-brand-600 block truncate"
        >
          {loan.clothingItem.name}
        </Link>
        <div className="text-gray-500 dark:text-gray-400 truncate">
          {loan.clothingItem.reference}
          {loan.clothingItem.category ? ` · ${loan.clothingItem.category.name}` : ""}
          {showPerson && (
            <>
              {" · "}
              <Link to={`/prets?mode=personnes&personne=${loan.person.id}`} className="hover:text-brand-600">
                {loan.borrowerName}
              </Link>
            </>
          )}
        </div>
        <div className="text-xs text-gray-400">Sorti le {formatDate(loan.lentAt)}</div>
      </div>
      {canWrite ? (
        <Button className="text-xs px-2 py-1 shrink-0" variant="secondary" onClick={() => onReturn(loan)} disabled={disabled}>
          Rendre
        </Button>
      ) : (
        <Badge tone="amber">En prêt</Badge>
      )}
    </li>
  );
}

/** Sortie d'inventaire : on choisit une personne, puis on lui assigne des pièces. */
function CheckOut({ canWrite }: { canWrite: boolean }) {
  // La personne choisie vit dans l'URL : « Prêter une pièce à… » depuis la vue Par personne
  // arrive ici avec elle déjà sélectionnée, et le retour arrière la conserve.
  const [params, setParams] = useSearchParams();
  const personId = params.get("personne") ?? "";
  const setPersonId = (id: string) => setParams(id ? { personne: id } : {}, { replace: true });
  const { data: peopleData } = useQuery({ queryKey: ["people"], queryFn: listPeople });
  const people = peopleData?.people ?? [];
  const person = people.find((p) => p.id === personId);
  const { giveBack, isPending } = useReturnLoan();

  const { data: loansData } = useQuery({
    queryKey: ["loans", "active", "person", personId],
    queryFn: () => listActiveLoans(person!.name),
    enabled: Boolean(person),
  });
  // La recherche est textuelle : on ne garde que les prêts de cette personne précise.
  const personLoans = (loansData?.loans ?? []).filter((loan) => loan.person.id === personId);

  if (!canWrite) {
    return (
      <EmptyState
        icon="🔒"
        title="Lecture seule"
        description="Votre compte ne permet pas d'enregistrer des prêts. Consultez les prêts en cours dans « Entrée »."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-4 flex flex-col gap-2">
        <h2 className="font-semibold">À qui prêter ?</h2>
        <PersonPicker people={people} selectedPersonId={personId} onSelect={setPersonId} />
        {people.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Aucune personne enregistrée : ajoutez-en depuis l'onglet{" "}
            <Link to="/personnes" className="text-brand-600 hover:underline">
              Personnes
            </Link>
            .
          </p>
        )}
      </Card>

      {person && (
        <>
          {personLoans.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400">
                Déjà prêté à {person.name} ({personLoans.length})
              </h3>
              <Card className="p-2">
                <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                  {personLoans.map((loan) => (
                    <ActiveLoanRow
                      key={loan.id}
                      loan={loan}
                      showPerson={false}
                      canWrite
                      onReturn={(loan) => giveBack([toTarget(loan)])}
                      disabled={isPending}
                    />
                  ))}
                </ul>
              </Card>
            </div>
          )}
          <LendPicker personId={person.id} personName={person.name} />
        </>
      )}
    </div>
  );
}

/**
 * Entrée en inventaire : les prêts en cours regroupés par personne. Quand quelqu'un rapporte
 * un costume complet, « Tout rendre » enregistre toutes ses pièces d'un coup ; sinon chaque
 * pièce se rend séparément. Chaque retour peut être annulé depuis le message qui suit.
 */
function CheckIn({ canWrite }: { canWrite: boolean }) {
  const [search, setSearch] = useState("");
  const [confirmAll, setConfirmAll] = useState<{ name: string; loans: Loan[] } | null>(null);
  const { giveBack, isPending } = useReturnLoan();
  const { data, isLoading } = useQuery({
    queryKey: ["loans", "active", "search", search.trim()],
    queryFn: () => listActiveLoans(search.trim()),
  });
  const loans = data?.loans ?? [];

  const groups = [...loans.reduce((map, loan) => {
    const group = map.get(loan.person.id) ?? { id: loan.person.id, name: loan.borrowerName, loans: [] as Loan[] };
    group.loans.push(loan);
    return map.set(loan.person.id, group);
  }, new Map<string, { id: string; name: string; loans: Loan[] }>()).values()].sort((a, b) =>
    a.name.localeCompare(b.name, "fr"),
  );

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-4">
        <TextField
          label="Rechercher un prêt en cours"
          placeholder="Personne, costume ou référence…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </Card>

      {confirmAll && (
        <ConfirmBar
          message={
            <>
              Enregistrer le retour des {confirmAll.loans.length} pièces de {confirmAll.name} ?
            </>
          }
          confirmLabel="Tout rendre"
          onConfirm={() => {
            giveBack(confirmAll.loans.map(toTarget));
            setConfirmAll(null);
          }}
          onCancel={() => setConfirmAll(null)}
          isPending={isPending}
        />
      )}

      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      )}

      {data && loans.length === 0 && (
        <EmptyState
          icon="✅"
          title={search.trim() ? "Aucun prêt en cours trouvé" : "Aucun prêt en cours"}
          description={search.trim() ? "Essayez un autre nom ou une autre référence." : "Toutes les pièces sont rentrées."}
        />
      )}

      {groups.length > 0 && (
        <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400">
          {loans.length} pièce{loans.length > 1 ? "s" : ""} en prêt chez {groups.length} personne
          {groups.length > 1 ? "s" : ""}
        </h2>
      )}

      {groups.map((group) => (
        <Card key={group.id} className="p-2">
          <div className="flex items-center justify-between gap-3 px-3 py-2">
            <Link
              to={`/prets?mode=personnes&personne=${group.id}`}
              className="font-semibold hover:text-brand-600 truncate"
            >
              {group.name}
            </Link>
            <span className="flex items-center gap-2 shrink-0">
              <Badge tone="amber">
                {group.loans.length} pièce{group.loans.length > 1 ? "s" : ""}
              </Badge>
              {canWrite && group.loans.length > 1 && (
                <Button
                  variant="secondary"
                  className="text-xs px-2 py-1"
                  disabled={isPending}
                  onClick={() => setConfirmAll({ name: group.name, loans: group.loans })}
                >
                  Tout rendre
                </Button>
              )}
            </span>
          </div>
          <ul className="divide-y divide-gray-100 dark:divide-gray-800 border-t border-gray-100 dark:border-gray-800">
            {group.loans.map((loan) => (
              <ActiveLoanRow
                key={loan.id}
                loan={loan}
                showPerson={false}
                canWrite={canWrite}
                onReturn={(l) => giveBack([toTarget(l)])}
                disabled={isPending}
              />
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}

/**
 * Onglet « Prêts » : sorties et entrées d'inventaire, et la vue « Par personne » (qui a quoi,
 * historique). Les prêts créés ou rendus ici sont les mêmes que sur la fiche d'un costume.
 */
export default function LoanDesk() {
  const { user } = useAuth();
  const canWrite = canWriteInventory(user?.role);
  const [params, setParams] = useSearchParams();
  const requested = params.get("mode");
  const mode: Mode =
    requested === "entree" || requested === "personnes" ? requested : canWrite ? "sortie" : "entree";

  const tabClass = (active: boolean) =>
    `flex-1 rounded-lg px-2 py-2 text-xs sm:text-sm font-medium ${
      active
        ? "bg-brand-600 text-white"
        : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
    }`;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Prêts</h1>

      <div className="flex gap-2" role="tablist">
        {canWrite && (
          <button
            type="button"
            role="tab"
            aria-selected={mode === "sortie"}
            className={tabClass(mode === "sortie")}
            onClick={() => setParams({}, { replace: true })}
          >
            📤 Sortie (prêter)
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={mode === "entree"}
          className={tabClass(mode === "entree")}
          onClick={() => setParams({ mode: "entree" }, { replace: true })}
        >
          📥 Entrée (retours)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "personnes"}
          className={tabClass(mode === "personnes")}
          onClick={() => setParams({ mode: "personnes" }, { replace: true })}
        >
          👥 Par personne
        </button>
      </div>

      {mode === "sortie" && <CheckOut canWrite={canWrite} />}
      {mode === "entree" && <CheckIn canWrite={canWrite} />}
      {mode === "personnes" && <LoansByPerson />}
    </div>
  );
}
