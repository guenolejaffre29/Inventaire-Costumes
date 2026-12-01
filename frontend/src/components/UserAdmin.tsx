import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import * as usersApi from "../api/users";
import type { UserRole } from "../api/types";
import { Badge, Button, Card, SelectField, TextField } from "./ui";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { toUserMessage } from "../lib/errorMessage";

const ROLE_LABELS: Record<UserRole, string> = {
  superadmin: "Superadministrateur",
  admin: "Administrateur",
  member: "Modificateur",
  // Ancien rôle restreint, plus attribuable : seuls d'éventuels comptes existants l'ont encore.
  editor: "Modificateur restreint (ancien)",
  viewer: "Lecteur",
};

// superadmin n'est jamais dans cette liste : compte fondateur unique, non attribuable
// (voir backend/src/modules/users/schemas.ts). "admin" y figure mais n'est proposé, à la
// création comme au changement de rôle, qu'au superadministrateur (voir isSuperAdmin plus bas).
// "editor" (ancien modificateur restreint) n'est plus proposé.
const ASSIGNABLE_ROLE_OPTIONS: UserRole[] = ["viewer", "member", "admin"];

export function UserAdmin() {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isSuperAdmin = currentUser?.role === "superadmin";

  /** Même hiérarchie que côté serveur : un admin ordinaire ne gère que les membres. */
  function canManage(target: { id: string; role: UserRole }): boolean {
    if (target.role === "superadmin") return target.id === currentUser?.id;
    if (target.role === "admin") return isSuperAdmin;
    return true;
  }

  const { notifySuccess, notifyError } = useToast();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<UserRole>("member");
  const [lastActivationCode, setLastActivationCode] = useState<{ email: string; code: string } | null>(null);
  // Suppression définitive : on demande une confirmation explicite dans la ligne concernée.
  const [pendingDeletion, setPendingDeletion] = useState<string | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ["users"], queryFn: usersApi.listUsers });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["users"] });

  const createMutation = useMutation({
    mutationFn: () => usersApi.createUser({ email, displayName, role }),
    onSuccess: (res) => {
      invalidate();
      setLastActivationCode({ email: res.user.email, code: res.activationCode });
      setEmail("");
      setDisplayName("");
      setRole("member");
      notifySuccess(`Compte créé pour ${res.user.displayName}.`);
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible de créer ce compte.")),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (input: { id: string; isActive: boolean }) => usersApi.updateUser(input.id, { isActive: input.isActive }),
    onSuccess: invalidate,
    onError: (err) => notifyError(toUserMessage(err, "Impossible de modifier ce compte.")),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: (id: string) => usersApi.resetUserPassword(id),
    onSuccess: (res) => {
      setLastActivationCode({ email: res.user.email, code: res.activationCode });
      notifySuccess("Nouveau code de connexion généré.");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible de réinitialiser le mot de passe.")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => usersApi.deleteUser(id),
    onSuccess: () => {
      invalidate();
      setPendingDeletion(null);
      notifySuccess("Compte supprimé. Les saisies de cette personne restent dans l'inventaire.");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible de supprimer ce compte.")),
  });

  const changeRoleMutation = useMutation({
    mutationFn: (input: { id: string; role: UserRole }) => usersApi.updateUser(input.id, { role: input.role }),
    onSuccess: () => {
      invalidate();
      notifySuccess("Rôle mis à jour.");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible de changer ce rôle.")),
  });

  function handleCreate(event: FormEvent) {
    event.preventDefault();
    createMutation.mutate();
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-4 flex flex-col gap-3">
        <h2 className="font-semibold">Créer un compte</h2>
        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <TextField label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <TextField label="Nom affiché" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          <SelectField label="Rôle" value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            {ASSIGNABLE_ROLE_OPTIONS.map(
              (r) => (r !== "admin" || isSuperAdmin) && <option key={r} value={r}>{ROLE_LABELS[r]}</option>,
            )}
          </SelectField>
          <Button type="submit" disabled={createMutation.isPending}>
            Créer
          </Button>
        </form>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          <strong>Lecteur</strong> : consultation seule. <strong>Modificateur</strong> : accès complet à
          l'inventaire, y compris catégories/emplacements/états, sans gérer les comptes.
        </p>
        {lastActivationCode && (
          <p className="text-sm bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 rounded-lg px-3 py-2">
            Code de connexion pour <strong>{lastActivationCode.email}</strong> :{" "}
            <code className="font-mono">{lastActivationCode.code}</code>
            <br />
            Communiquez-le à la personne concernée — elle l'utilisera sur la page « Activer mon compte » pour
            définir son mot de passe. Il ne sera plus jamais affiché et expire au bout de 48h.
          </p>
        )}
      </Card>

      <Card className="p-2">
        {isLoading && <p className="p-4 text-sm text-gray-500">Chargement…</p>}
        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {data?.users.map((user) => (
            <li key={user.id} className="flex flex-col gap-2 px-3 py-2.5">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex-1 min-w-[180px]">
                  <div className="font-medium text-sm">{user.displayName}</div>
                  <div className="text-xs text-gray-500 dark:text-gray-400">{user.email}</div>
                </div>
                {canManage(user) && user.role !== "superadmin" ? (
                  <select
                    aria-label={`Rôle de ${user.displayName}`}
                    className="rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2 py-1 text-xs"
                    value={user.role}
                    disabled={changeRoleMutation.isPending}
                    onChange={(e) => changeRoleMutation.mutate({ id: user.id, role: e.target.value as UserRole })}
                  >
                    {user.role === "editor" && (
                      <option value="editor" disabled>
                        {ROLE_LABELS.editor}
                      </option>
                    )}
                    {ASSIGNABLE_ROLE_OPTIONS.map(
                      (r) =>
                        (r !== "admin" || isSuperAdmin) && (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ),
                    )}
                  </select>
                ) : (
                  <Badge tone={user.role === "superadmin" ? "amber" : undefined}>{ROLE_LABELS[user.role]}</Badge>
                )}
                {!user.isActive && <Badge tone="red">Désactivé</Badge>}
                {!user.isActivated && <Badge tone="amber">Compte non activé</Badge>}
                <div className="flex gap-2">
                  {canManage(user) && (
                  <Button variant="ghost" className="text-xs px-2 py-1" onClick={() => resetPasswordMutation.mutate(user.id)}>
                    {user.isActivated ? "Réinitialiser le mot de passe" : "Régénérer le code d'activation"}
                  </Button>
                  )}
                  {canManage(user) && user.role !== "superadmin" && (
                  <Button
                    variant="ghost"
                    className="text-xs px-2 py-1"
                    onClick={() => toggleActiveMutation.mutate({ id: user.id, isActive: !user.isActive })}
                  >
                    {user.isActive ? "Désactiver" : "Réactiver"}
                  </Button>
                  )}
                  {canManage(user) && user.role !== "superadmin" && user.id !== currentUser?.id && (
                    <Button
                      variant="ghost"
                      className="text-xs px-2 py-1 text-red-600 dark:text-red-400"
                      onClick={() => setPendingDeletion(pendingDeletion === user.id ? null : user.id)}
                    >
                      Supprimer
                    </Button>
                  )}
                </div>
              </div>

              {pendingDeletion === user.id && (
                <div className="rounded-lg bg-red-50 dark:bg-red-950/40 px-3 py-2.5 flex flex-col gap-2">
                  <p className="text-sm text-red-800 dark:text-red-300">
                    Supprimer définitivement le compte de <strong>{user.displayName}</strong> ? Cette action est
                    irréversible.
                  </p>
                  <p className="text-xs text-red-700 dark:text-red-400">
                    Les costumes, personnes et prêts que cette personne a saisis restent dans l'inventaire ; seul
                    le nom de l'auteur disparaît. Si elle utilise l'application hors ligne, les actions qu'elle n'a pas
                    encore synchronisées seront refusées et donc perdues.
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="danger"
                      className="text-xs px-2 py-1"
                      disabled={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate(user.id)}
                    >
                      {deleteMutation.isPending ? "Suppression…" : "Confirmer la suppression"}
                    </Button>
                    <Button variant="ghost" className="text-xs px-2 py-1" onClick={() => setPendingDeletion(null)}>
                      Annuler
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
