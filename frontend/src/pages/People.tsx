import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { createPerson, deletePerson, listPeople, setDepositCheck, updatePerson, type PersonInput } from "../api/people";
import { canWriteInventory, type Person, type PersonAgeGroup, type PersonGroup } from "../api/types";
import { Badge, Button, Card, ConfirmBar, EmptyState, SelectField, Spinner, TextField } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { toUserMessage } from "../lib/errorMessage";

const GROUPS: { value: PersonGroup; label: string; icon: string }[] = [
  { value: "danseurs", label: "Danseurs", icon: "💃" },
  { value: "sonneurs", label: "Sonneurs", icon: "🎶" },
  { value: "autres", label: "Autres", icon: "👥" },
];

const AGE_GROUPS: { value: PersonAgeGroup; label: string }[] = [
  { value: "enfants", label: "Enfants" },
  { value: "ados", label: "Ados" },
  { value: "adultes", label: "Adultes" },
];

const EMPTY_FORM: PersonInput = { name: "", group: "danseurs", ageGroup: "adultes" };

function PersonForm({
  title,
  value,
  onChange,
  onSubmit,
  onCancel,
  submitLabel,
  isPending,
}: {
  title: string;
  value: PersonInput;
  onChange: (next: PersonInput) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  submitLabel: string;
  isPending: boolean;
}) {
  // « Autres » n'a pas de tranche d'âge : on la retire dès que ce groupe est choisi.
  const setGroup = (group: PersonGroup) =>
    onChange({ ...value, group, ageGroup: group === "autres" ? null : (value.ageGroup ?? "adultes") });

  return (
    <Card className="p-4 flex flex-col gap-3">
      <h2 className="font-semibold">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField
          label="Nom"
          placeholder="Prénom et nom"
          value={value.name}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
        />
        <SelectField label="Groupe" value={value.group} onChange={(e) => setGroup(e.target.value as PersonGroup)}>
          {GROUPS.map((group) => (
            <option key={group.value} value={group.value}>
              {group.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Tranche d'âge"
          value={value.ageGroup ?? ""}
          disabled={value.group === "autres"}
          onChange={(e) => onChange({ ...value, ageGroup: e.target.value as PersonAgeGroup })}
        >
          {value.group === "autres" ? (
            <option value="">—</option>
          ) : (
            AGE_GROUPS.map((age) => (
              <option key={age.value} value={age.value}>
                {age.label}
              </option>
            ))
          )}
        </SelectField>
      </div>
      <div className="flex gap-2">
        <Button onClick={onSubmit} disabled={!value.name.trim() || isPending}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Annuler
          </Button>
        )}
      </div>
    </Card>
  );
}

function PersonRow({
  person,
  onEdit,
  onDelete,
  onToggleDeposit,
  isDeleting,
  canEdit,
}: {
  person: Person;
  onEdit: () => void;
  onDelete: () => void;
  onToggleDeposit: (depositCheck: boolean) => void;
  isDeleting: boolean;
  canEdit: boolean;
}) {
  return (
    // flex-wrap : sur téléphone, la case et les boutons passent sous le nom au lieu de l'écraser.
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
      <Link to={`/prets?mode=personnes&personne=${person.id}`} className="min-w-[10rem] flex-1 hover:text-brand-600">
        <span className="font-medium block truncate">{person.name}</span>
        <span className="text-xs text-gray-500 dark:text-gray-400">
          {person.activeLoanCount > 0 ? (
            <span className="text-amber-600 dark:text-amber-400">
              {person.activeLoanCount} pièce{person.activeLoanCount > 1 ? "s" : ""} en cours
            </span>
          ) : person.pastLoanCount > 0 ? (
            `${person.pastLoanCount} prêt${person.pastLoanCount > 1 ? "s" : ""} rendu${person.pastLoanCount > 1 ? "s" : ""}`
          ) : (
            "aucun prêt"
          )}
        </span>
      </Link>
      <span className="flex items-center gap-2 shrink-0">
        {/* Visible par tous ; seuls ceux qui peuvent modifier l'inventaire la cochent. */}
        <label
          className={`flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-400 ${canEdit ? "cursor-pointer" : ""}`}
        >
          <input
            type="checkbox"
            className="h-4 w-4 accent-brand-600"
            checked={person.depositCheck}
            disabled={!canEdit}
            onChange={(e) => onToggleDeposit(e.target.checked)}
            aria-label={`Chèque de caution fourni par ${person.name}`}
          />
          <span aria-hidden>
            <span className="hidden sm:inline">Chèque de </span>caution
          </span>
        </label>
        {canEdit && (
          <>
            <Button variant="ghost" className="text-xs px-2 py-1" onClick={onEdit}>
              Modifier
            </Button>
            <Button variant="ghost" className="text-xs px-2 py-1 text-red-600" onClick={onDelete} disabled={isDeleting}>
              Supprimer
            </Button>
          </>
        )}
      </span>
    </li>
  );
}

export default function People() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canEdit = canWriteInventory(user?.role);
  const { notifySuccess, notifyError } = useToast();
  const [form, setForm] = useState<PersonInput>(EMPTY_FORM);
  const [editing, setEditing] = useState<{ id: string; input: PersonInput } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Person | null>(null);
  const [search, setSearch] = useState("");

  const { data, isLoading } = useQuery({ queryKey: ["people"], queryFn: listPeople });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["people"] });
    queryClient.invalidateQueries({ queryKey: ["loans"] });
  };

  const createMutation = useMutation({
    mutationFn: () => createPerson({ ...form, name: form.name.trim() }),
    onSuccess: () => {
      invalidate();
      setForm(EMPTY_FORM);
      notifySuccess("Personne ajoutée.");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible d'ajouter cette personne.")),
  });

  const updateMutation = useMutation({
    mutationFn: () => updatePerson(editing!.id, { ...editing!.input, name: editing!.input.name.trim() }),
    onSuccess: () => {
      invalidate();
      setEditing(null);
      notifySuccess("Personne mise à jour.");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible de mettre à jour cette personne.")),
  });

  const deleteMutation = useMutation({
    mutationFn: deletePerson,
    onSuccess: () => {
      invalidate();
      setConfirmDelete(null);
      notifySuccess("Personne supprimée.");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible de supprimer cette personne.")),
  });

  // Mise à jour immédiate de la case, annulée si le serveur refuse.
  const depositMutation = useMutation({
    mutationFn: ({ id, depositCheck }: { id: string; depositCheck: boolean }) => setDepositCheck(id, depositCheck),
    onMutate: async ({ id, depositCheck }) => {
      await queryClient.cancelQueries({ queryKey: ["people"] });
      const previous = queryClient.getQueryData<{ people: Person[] }>(["people"]);
      queryClient.setQueryData<{ people: Person[] }>(["people"], (old) =>
        old && { people: old.people.map((person) => (person.id === id ? { ...person, depositCheck } : person)) },
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(["people"], context.previous);
      notifyError(toUserMessage(err, "Impossible d'enregistrer le chèque de caution."));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["people"] }),
  });

  // Toujours une confirmation, comme partout ailleurs ; si la fiche emporte un historique de
  // prêts, on le dit avant, pas après.
  function askDelete(person: Person) {
    setConfirmDelete(person);
  }

  const allPeople = data?.people ?? [];
  const term = search.trim().toLocaleLowerCase("fr");
  const people = term ? allPeople.filter((person) => person.name.toLocaleLowerCase("fr").includes(term)) : allPeople;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Personnes</h1>
      <p className="text-sm text-gray-600 dark:text-gray-400">
        Le répertoire des personnes à qui l'on prête : une seule fiche par personne évite les doublons dus à
        l'orthographe. Cliquez sur un nom pour voir ses prêts ; les prêts eux-mêmes se font dans l'onglet{" "}
        <Link to="/prets" className="text-brand-600 hover:underline">
          Prêts
        </Link>
        .
      </p>

      {canEdit && (
        <PersonForm
          title="Ajouter une personne"
          value={form}
          onChange={setForm}
          onSubmit={() => createMutation.mutate()}
          submitLabel="Ajouter"
          isPending={createMutation.isPending}
        />
      )}

      {confirmDelete && (
        <ConfirmBar
          message={
            confirmDelete.pastLoanCount > 0 ? (
              <>
                Supprimer « {confirmDelete.name} » effacera aussi ses {confirmDelete.pastLoanCount} prêt
                {confirmDelete.pastLoanCount > 1 ? "s" : ""} déjà rendu{confirmDelete.pastLoanCount > 1 ? "s" : ""}.
                Les costumes concernés ne sont pas touchés.
              </>
            ) : (
              <>Supprimer la fiche de « {confirmDelete.name} » ?</>
            )
          }
          onConfirm={() => deleteMutation.mutate(confirmDelete.id)}
          onCancel={() => setConfirmDelete(null)}
          isPending={deleteMutation.isPending}
        />
      )}

      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      )}

      {allPeople.length > 0 && (
        <Card className="p-4">
          <TextField
            label="Rechercher une personne"
            placeholder="Nom…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </Card>
      )}

      {data && allPeople.length > 0 && people.length === 0 && (
        <EmptyState icon="🔎" title="Personne à ce nom" description="Vérifiez l'orthographe, ou ajoutez cette personne ci-dessus." />
      )}

      {data && allPeople.length === 0 && (
        <EmptyState
          icon="👥"
          title="Aucune personne enregistrée"
          description="Ajoutez les danseurs, sonneurs et autres personnes à qui vous prêtez des costumes."
        />
      )}

      {GROUPS.map((group) => {
        const members = people.filter((person) => person.group === group.value);
        if (members.length === 0) return null;

        const sections =
          group.value === "autres"
            ? [{ label: null as string | null, members }]
            : AGE_GROUPS.map((age) => ({
                label: age.label,
                members: members.filter((person) => person.ageGroup === age.value),
              })).filter((section) => section.members.length > 0);

        return (
          <div key={group.value} className="flex flex-col gap-2">
            <h2 className="font-semibold">
              <span aria-hidden>{group.icon}</span> {group.label}{" "}
              <Badge tone="gray">{members.length}</Badge>
            </h2>
            {sections.map((section) => (
              <div key={section.label ?? "tous"} className="flex flex-col gap-1">
                {section.label && (
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 px-1">
                    {section.label} ({section.members.length})
                  </h3>
                )}
                <Card className="p-2">
                  <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                    {section.members.map((person) =>
                      // Le formulaire s'ouvre à la place de la ligne, pas tout en haut de la page.
                      editing?.id === person.id ? (
                        <li key={person.id} className="p-1">
                          <PersonForm
                            title={`Modifier « ${person.name} »`}
                            value={editing.input}
                            onChange={(input) => setEditing({ ...editing, input })}
                            onSubmit={() => updateMutation.mutate()}
                            onCancel={() => setEditing(null)}
                            submitLabel="Enregistrer"
                            isPending={updateMutation.isPending}
                          />
                        </li>
                      ) : (
                      <PersonRow
                        key={person.id}
                        person={person}
                        canEdit={canEdit}
                        isDeleting={deleteMutation.isPending}
                        onEdit={() =>
                          setEditing({
                            id: person.id,
                            input: { name: person.name, group: person.group, ageGroup: person.ageGroup },
                          })
                        }
                        onDelete={() => askDelete(person)}
                        onToggleDeposit={(depositCheck) => depositMutation.mutate({ id: person.id, depositCheck })}
                      />
                      ),
                    )}
                  </ul>
                </Card>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
