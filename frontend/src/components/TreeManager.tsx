import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Card, ConfirmBar, SelectField, TextField } from "./ui";
import { canManageTaxonomy } from "../api/types";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { toUserMessage } from "../lib/errorMessage";
import { flattenTree } from "../lib/tree";

interface TreeItem {
  id: string;
  name: string;
  parentId: string | null;
  position: number;
}

interface TreeApi<T extends TreeItem> {
  list: () => Promise<Record<string, T[]>>;
  create: (input: { name: string; parentId?: string | null }) => Promise<unknown>;
  update: (id: string, input: { name?: string; parentId?: string | null }) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
  reorder: (orderedIds: string[]) => Promise<unknown>;
  listKey: string;
}

export function TreeManager<T extends TreeItem>({
  title,
  emptyLabel,
  queryKey,
  api,
  deleteWarning,
}: {
  title: string;
  emptyLabel: string;
  queryKey: string;
  api: TreeApi<T>;
  /** Conséquence de la suppression, rappelée dans la confirmation. */
  deleteWarning?: string;
}) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canEdit = canManageTaxonomy(user?.role);
  const { notifySuccess, notifyError } = useToast();
  const [newName, setNewName] = useState("");
  const [newParentId, setNewParentId] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [confirmTarget, setConfirmTarget] = useState<T | null>(null);

  const { data, isLoading } = useQuery({ queryKey: [queryKey], queryFn: api.list });
  const items: T[] = (data?.[api.listKey] as T[]) ?? [];
  const tree = flattenTree(items);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: [queryKey] });

  const createMutation = useMutation({
    mutationFn: () => api.create({ name: newName.trim(), parentId: newParentId || null }),
    onSuccess: () => {
      invalidate();
      setNewName("");
      setNewParentId("");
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
      notifySuccess("Supprimé avec succès.");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible de supprimer cet élément.")),
  });

  const moveMutation = useMutation({
    mutationFn: (orderedIds: string[]) => api.reorder(orderedIds),
    onSuccess: invalidate,
    onError: (err) => notifyError(toUserMessage(err, "Impossible de réordonner.")),
  });

  function moveSibling(item: T, direction: -1 | 1) {
    const siblings = items.filter((i) => i.parentId === item.parentId).sort((a, b) => a.position - b.position);
    const index = siblings.findIndex((s) => s.id === item.id);
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= siblings.length) return;
    const reordered = [...siblings];
    [reordered[index], reordered[targetIndex]] = [reordered[targetIndex]!, reordered[index]!];
    moveMutation.mutate(reordered.map((s) => s.id));
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{title}</h1>

      {canEdit && (
        <Card className="p-4 flex flex-col gap-3">
          <h2 className="font-semibold text-sm text-gray-500 dark:text-gray-400">Ajouter</h2>
          <div className="flex flex-col md:flex-row gap-3">
            <TextField label="Nom" value={newName} onChange={(e) => setNewName(e.target.value)} className="flex-1" />
            <SelectField label="Parent" value={newParentId} onChange={(e) => setNewParentId(e.target.value)} className="flex-1">
              <option value="">Aucun (niveau racine)</option>
              {tree.map(({ node, depth }) => (
                <option key={node.id} value={node.id}>
                  {"— ".repeat(depth)}
                  {node.name}
                </option>
              ))}
            </SelectField>
            <div className="flex items-end">
              <Button
                type="button"
                disabled={!newName.trim() || createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                Ajouter
              </Button>
            </div>
          </div>
        </Card>
      )}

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

      <Card className="p-2">
        {isLoading && <p className="p-4 text-sm text-gray-500">Chargement…</p>}
        {!isLoading && tree.length === 0 && <p className="p-4 text-sm text-gray-500 dark:text-gray-400">{emptyLabel}</p>}
        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {tree.map(({ node, depth }) => (
            <li key={node.id} className="flex items-center gap-2 px-3 py-2">
              <span style={{ paddingLeft: depth * 16 }} className="flex-1">
                {editingId === node.id ? (
                  <input
                    autoFocus
                    className="rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2 py-1 text-sm w-full max-w-xs"
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && editingName.trim()) {
                        updateMutation.mutate({ id: node.id, name: editingName.trim() });
                      }
                      if (e.key === "Escape") setEditingId(null);
                    }}
                  />
                ) : (
                  <span className="text-sm">{node.name}</span>
                )}
              </span>
              {canEdit && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Monter"
                    className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 px-1"
                    onClick={() => moveSibling(node, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label="Descendre"
                    className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 px-1"
                    onClick={() => moveSibling(node, 1)}
                  >
                    ↓
                  </button>
                  {editingId === node.id ? (
                    <Button
                      variant="secondary"
                      className="px-2 py-1 text-xs"
                      onClick={() => updateMutation.mutate({ id: node.id, name: editingName.trim() })}
                    >
                      OK
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      className="px-2 py-1 text-xs"
                      onClick={() => {
                        setEditingId(node.id);
                        setEditingName(node.name);
                      }}
                    >
                      Modifier
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    className="px-2 py-1 text-xs text-red-600"
                    onClick={() => {
                      setConfirmTarget(node);
                    }}
                  >
                    Supprimer
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
