import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Card, ConfirmBar, TextField } from "./ui";
import { useToast } from "../context/ToastContext";
import { toUserMessage } from "../lib/errorMessage";

interface FlatItem {
  id: string;
  name: string;
  position?: number;
}

interface FlatApi<T extends FlatItem> {
  list: () => Promise<Record<string, T[]>>;
  create: (input: { name: string }) => Promise<unknown>;
  update: (id: string, input: { name: string }) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
  reorder?: (orderedIds: string[]) => Promise<unknown>;
  listKey: string;
}

export function FlatListManager<T extends FlatItem>({
  title,
  queryKey,
  api,
  reorderable = false,
  deleteWarning,
}: {
  title: string;
  queryKey: string;
  api: FlatApi<T>;
  reorderable?: boolean;
  /** Conséquence de la suppression, rappelée dans la confirmation. */
  deleteWarning?: string;
}) {
  const queryClient = useQueryClient();
  const { notifySuccess, notifyError } = useToast();
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [confirmTarget, setConfirmTarget] = useState<T | null>(null);

  const { data, isLoading } = useQuery({ queryKey: [queryKey], queryFn: api.list });
  const items: T[] = ((data?.[api.listKey] as T[]) ?? []).slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

  const invalidate = () => queryClient.invalidateQueries({ queryKey: [queryKey] });

  const createMutation = useMutation({
    mutationFn: () => api.create({ name: newName.trim() }),
    onSuccess: () => {
      invalidate();
      setNewName("");
      notifySuccess("Ajouté avec succès.");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible d'ajouter cet élément.")),
  });

  const updateMutation = useMutation({
    mutationFn: (input: { id: string; name: string }) => api.update(input.id, { name: input.name }),
    onSuccess: () => {
      invalidate();
      setEditingId(null);
      notifySuccess("Modifié avec succès.");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible de modifier cet élément.")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.remove(id),
    onSuccess: () => {
      invalidate();
      setConfirmTarget(null);
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible de supprimer cet élément.")),
  });

  const moveMutation = useMutation({
    mutationFn: (orderedIds: string[]) => api.reorder!(orderedIds),
    onSuccess: invalidate,
  });

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const reordered = [...items];
    [reordered[index], reordered[target]] = [reordered[target]!, reordered[index]!];
    moveMutation.mutate(reordered.map((i) => i.id));
  }

  return (
    <Card className="p-4 flex flex-col gap-3">
      <h2 className="font-semibold">{title}</h2>
      <div className="flex gap-2">
        <TextField label="" placeholder="Nouveau…" value={newName} onChange={(e) => setNewName(e.target.value)} className="flex-1" />
        <Button disabled={!newName.trim() || createMutation.isPending} onClick={() => createMutation.mutate()}>
          Ajouter
        </Button>
      </div>
      {confirmTarget && (
        <ConfirmBar
          message={
            <>
              Supprimer « {confirmTarget.name} » ?{deleteWarning ? ` ${deleteWarning}` : ""}
            </>
          }
          onConfirm={() => deleteMutation.mutate(confirmTarget.id)}
          onCancel={() => setConfirmTarget(null)}
          isPending={deleteMutation.isPending}
        />
      )}
      {isLoading && <p className="text-sm text-gray-500">Chargement…</p>}
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {items.map((item, index) => (
          <li key={item.id} className="flex items-center gap-2 py-2">
            {editingId === item.id ? (
              <input
                autoFocus
                className="flex-1 rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2 py-1 text-sm"
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && editingName.trim()) updateMutation.mutate({ id: item.id, name: editingName.trim() });
                  if (e.key === "Escape") setEditingId(null);
                }}
              />
            ) : (
              <span className="flex-1 text-sm">{item.name}</span>
            )}
            {reorderable && (
              <>
                <button type="button" className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 px-1" onClick={() => move(index, -1)}>
                  ↑
                </button>
                <button type="button" className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 px-1" onClick={() => move(index, 1)}>
                  ↓
                </button>
              </>
            )}
            {editingId === item.id ? (
              <Button variant="secondary" className="px-2 py-1 text-xs" onClick={() => updateMutation.mutate({ id: item.id, name: editingName.trim() })}>
                OK
              </Button>
            ) : (
              <Button
                variant="ghost"
                className="px-2 py-1 text-xs"
                onClick={() => {
                  setEditingId(item.id);
                  setEditingName(item.name);
                }}
              >
                Modifier
              </Button>
            )}
            <Button
              variant="ghost"
              className="px-2 py-1 text-xs text-red-600"
              onClick={() => {
                setConfirmTarget(item);
              }}
            >
              Supprimer
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
