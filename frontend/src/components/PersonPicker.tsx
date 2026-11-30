import { useEffect, useState } from "react";
import type { Person, PersonAgeGroup, PersonGroup } from "../api/types";
import { SelectField, TextField } from "./ui";

const GROUPS: { value: PersonGroup; label: string }[] = [
  { value: "danseurs", label: "Danseurs" },
  { value: "sonneurs", label: "Sonneurs" },
  { value: "autres", label: "Autres" },
];

const AGE_GROUPS: { value: PersonAgeGroup; label: string }[] = [
  { value: "enfants", label: "Enfants" },
  { value: "ados", label: "Ados" },
  { value: "adultes", label: "Adultes" },
];

/** Sélection en cascade groupe → tranche d'âge → personne : sur une longue liste, on ne
 * déroule jamais plus d'une dizaine de noms. « Autres » n'a pas de tranche d'âge, l'étape
 * intermédiaire est alors sautée. */
export function PersonPicker({
  people,
  selectedPersonId,
  onSelect,
}: {
  people: Person[];
  selectedPersonId: string;
  onSelect: (personId: string) => void;
}) {
  const [group, setGroup] = useState<PersonGroup | "">("");
  const [ageGroup, setAgeGroup] = useState<PersonAgeGroup | "">("");
  const [nameSearch, setNameSearch] = useState("");

  // Personne déjà choisie de l'extérieur (lien « Prêter une pièce à… », retour arrière) :
  // on positionne le groupe et la tranche d'âge pour qu'elle apparaisse dans la liste.
  const preselected = people.find((person) => person.id === selectedPersonId);
  useEffect(() => {
    if (preselected && (preselected.group !== group || (preselected.ageGroup ?? "") !== ageGroup)) {
      setGroup(preselected.group);
      setAgeGroup(preselected.ageGroup ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seulement quand la sélection change
  }, [preselected?.id]);

  const needsAgeGroup = group !== "" && group !== "autres";
  const canListPeople = group === "autres" || (needsAgeGroup && ageGroup !== "");

  const matching = canListPeople
    ? people.filter((person) => person.group === group && (group === "autres" || person.ageGroup === ageGroup))
    : [];

  function changeGroup(next: PersonGroup | "") {
    setGroup(next);
    setAgeGroup("");
    onSelect("");
  }

  function changeAgeGroup(next: PersonAgeGroup | "") {
    setAgeGroup(next);
    onSelect("");
  }

  // Raccourci quand on connaît le nom : pas besoin de savoir le groupe ni la tranche d'âge.
  const term = nameSearch.trim().toLocaleLowerCase("fr");
  const nameMatches = term
    ? people.filter((person) => person.name.toLocaleLowerCase("fr").includes(term)).slice(0, 8)
    : [];

  return (
    <div className="flex flex-col gap-2">
      <TextField
        label="Rechercher par nom"
        placeholder="Tapez un nom…"
        value={nameSearch}
        onChange={(e) => setNameSearch(e.target.value)}
      />
      {term && (
        <div className="flex flex-wrap gap-2">
          {nameMatches.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">Aucune personne à ce nom.</p>
          ) : (
            nameMatches.map((person) => (
              <button
                key={person.id}
                type="button"
                onClick={() => {
                  onSelect(person.id);
                  setNameSearch("");
                }}
                className="rounded-full bg-gray-100 px-3 py-1 text-sm font-medium text-gray-800 hover:bg-brand-600 hover:text-white dark:bg-gray-800 dark:text-gray-100"
              >
                {person.name}
              </button>
            ))
          )}
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-3">
        <SelectField label="Groupe" value={group} onChange={(e) => changeGroup(e.target.value as PersonGroup | "")}>
          <option value="">Choisir…</option>
          {GROUPS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>

        <SelectField
          label="Tranche d'âge"
          value={ageGroup}
          disabled={!needsAgeGroup}
          onChange={(e) => changeAgeGroup(e.target.value as PersonAgeGroup | "")}
        >
          {needsAgeGroup ? (
            <>
              <option value="">Choisir…</option>
              {AGE_GROUPS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </>
          ) : (
            <option value="">—</option>
          )}
        </SelectField>

        <SelectField
          label="Personne"
          value={selectedPersonId}
          disabled={!canListPeople || matching.length === 0}
          onChange={(e) => onSelect(e.target.value)}
        >
          <option value="">{canListPeople ? "Choisir…" : "…"}</option>
          {matching.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </SelectField>
      </div>

      {preselected && !preselected.depositCheck && (
        <p role="note" className="text-sm text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/40 rounded-lg px-3 py-2">
          ⚠️ {preselected.name} n'a pas encore donné de chèque de caution (à cocher dans l'onglet Personnes).
        </p>
      )}

      {canListPeople && matching.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">Personne dans cette catégorie pour l'instant.</p>
      )}
    </div>
  );
}
