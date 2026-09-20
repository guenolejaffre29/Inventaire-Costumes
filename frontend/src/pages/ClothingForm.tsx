import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { createClothingItem, getClothingItem, updateClothingItem, type ClothingInput } from "../api/clothes";
import { Button, Card, SelectField, Spinner, TextField } from "../components/ui";
import { useToast } from "../context/ToastContext";
import { useCategories, useConditions, useLocations } from "../hooks/useTaxonomies";
import { toUserMessage } from "../lib/errorMessage";
import { flattenTree } from "../lib/tree";

const EMPTY_FORM: ClothingInput = {
  name: "",
  reference: "",
  categoryId: "",
  size: "",
  color: "",
  conditionId: "",
  locationId: "",
  quantity: 1,
  estimatedValue: null,
  description: "",
};

export default function ClothingForm() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notifySuccess, notifyError } = useToast();

  const { data: categoriesData } = useCategories();
  const { data: locationsData } = useLocations();
  const { data: conditionsData } = useConditions();

  const { data: existing, isLoading: isLoadingExisting } = useQuery({
    queryKey: ["clothes", id],
    queryFn: () => getClothingItem(id!),
    enabled: isEditing,
  });

  const [form, setForm] = useState<ClothingInput>(EMPTY_FORM);
  const [initialized, setInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isEditing && existing && !initialized) {
    const item = existing.item;
    setForm({
      name: item.name,
      reference: item.reference,
      categoryId: item.categoryId ?? "",
      size: item.size ?? "",
      color: item.color ?? "",
      conditionId: item.conditionId ?? "",
      locationId: item.locationId ?? "",
      quantity: item.quantity,
      estimatedValue: item.estimatedValue ? Number(item.estimatedValue) : null,
      description: item.description ?? "",
    });
    setInitialized(true);
  }

  const mutation = useMutation({
    mutationFn: (input: ClothingInput) => {
      const payload: ClothingInput = {
        ...input,
        // Vide = laisser le serveur générer (création) ou ne pas toucher à l'existante (édition) :
        // jamais envoyer de chaîne vide, le champ est soit absent, soit une vraie référence.
        reference: input.reference?.trim() || undefined,
        categoryId: input.categoryId || null,
        conditionId: input.conditionId || null,
        locationId: input.locationId || null,
        size: input.size || null,
        color: input.color || null,
        description: input.description || null,
      };
      return isEditing ? updateClothingItem(id!, payload) : createClothingItem(payload);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["clothes"] });
      notifySuccess(isEditing ? `« ${res.item.name} » a été modifié.` : `« ${res.item.name} » a été ajouté.`);
      navigate(`/clothes/${res.item.id}`);
    },
    onError: (err) => {
      const message = toUserMessage(err, "Impossible d'enregistrer ce costume.");
      setError(message);
      notifyError(message);
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    mutation.mutate(form);
  }

  if (isEditing && isLoadingExisting) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  const categoryOptions = flattenTree(categoriesData?.categories ?? []);
  const locationOptions = flattenTree(locationsData?.locations ?? []);

  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{isEditing ? "Modifier le costume" : "Ajouter un costume"}</h1>

      <Card className="p-4 md:p-6">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <TextField
            label="Nom *"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />

          <TextField
            label="Référence"
            placeholder={isEditing ? undefined : "Laissée vide, générée automatiquement"}
            value={form.reference ?? ""}
            onChange={(e) => setForm({ ...form, reference: e.target.value })}
          />

          <div className="grid grid-cols-2 gap-4">
            <SelectField
              label="Catégorie"
              value={form.categoryId ?? ""}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            >
              <option value="">—</option>
              {categoryOptions.map(({ node, depth }) => (
                <option key={node.id} value={node.id}>
                  {"— ".repeat(depth)}
                  {node.name}
                </option>
              ))}
            </SelectField>
            <TextField label="Taille" value={form.size ?? ""} onChange={(e) => setForm({ ...form, size: e.target.value })} />
            <TextField label="Couleur" value={form.color ?? ""} onChange={(e) => setForm({ ...form, color: e.target.value })} />
            <SelectField
              label="État"
              value={form.conditionId ?? ""}
              onChange={(e) => setForm({ ...form, conditionId: e.target.value })}
            >
              <option value="">—</option>
              {conditionsData?.conditions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Emplacement"
              value={form.locationId ?? ""}
              onChange={(e) => setForm({ ...form, locationId: e.target.value })}
            >
              <option value="">—</option>
              {locationOptions.map(({ node, depth }) => (
                <option key={node.id} value={node.id}>
                  {"— ".repeat(depth)}
                  {node.name}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Quantité *"
              type="number"
              min={0}
              required
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
            />
            <TextField
              label="Valeur estimée par pièce (€)"
              type="number"
              min={0}
              step="0.01"
              value={form.estimatedValue ?? ""}
              onChange={(e) => setForm({ ...form, estimatedValue: e.target.value ? Number(e.target.value) : null })}
            />
          </div>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700 dark:text-gray-300">Description</span>
            <textarea
              className="rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-brand-500"
              rows={3}
              value={form.description ?? ""}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </label>

          {error && (
            <p role="alert" className="text-sm text-red-600 bg-red-50 dark:bg-red-950/40 rounded-lg px-3 py-2">
              ❌ {error}
            </p>
          )}

          <div className="flex gap-3 justify-end">
            <Button type="button" variant="secondary" onClick={() => navigate(-1)}>
              Annuler
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
