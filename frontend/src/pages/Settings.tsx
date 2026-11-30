import { useState, type FormEvent } from "react";
import * as authApi from "../api/auth";
import { conditionsApi } from "../api/taxonomies";
import { canManageTaxonomy, isAdminRole } from "../api/types";
import type { Condition } from "../api/types";
import { Button, Card, TextField } from "../components/ui";
import { FlatListManager } from "../components/FlatListManager";
import { UserAdmin } from "../components/UserAdmin";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useTutorial } from "../context/TutorialContext";
import { toUserMessage } from "../lib/errorMessage";

const TABS = ["Compte", "États", "Utilisateurs"] as const;
type Tab = (typeof TABS)[number];

function AccountTab() {
  const { notifySuccess, notifyError } = useToast();
  const { start } = useTutorial();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSubmitting(true);
    try {
      await authApi.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      notifySuccess("Mot de passe mis à jour.");
    } catch (err) {
      notifyError(toUserMessage(err, "Impossible de changer le mot de passe."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
    <Card className="p-4 md:p-6 max-w-md">
      <h2 className="font-semibold mb-4">Changer mon mot de passe</h2>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          label="Mot de passe actuel"
          type="password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
        <TextField
          label="Nouveau mot de passe"
          type="password"
          required
          minLength={10}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Enregistrement…" : "Mettre à jour"}
        </Button>
      </form>
    </Card>

    <Card className="p-4 md:p-6 max-w-md">
      <h2 className="font-semibold mb-2">Guide de démarrage</h2>
      <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
        Le tour d'horizon de l'application, affiché à la première connexion.
      </p>
      <Button variant="secondary" onClick={start}>
        Revoir le guide
      </Button>
    </Card>
    </>
  );
}

export default function Settings() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("Compte");
  const visibleTabs = TABS.filter((t) => {
    if (t === "Utilisateurs") return isAdminRole(user?.role);
    if (t === "États") return canManageTaxonomy(user?.role);
    return true;
  });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Paramètres</h1>

      <div className="flex gap-1 border-b border-gray-200 dark:border-gray-800 overflow-x-auto">
        {visibleTabs.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${
              tab === t
                ? "border-brand-600 text-brand-600"
                : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Compte" && <AccountTab />}
      {tab === "États" && canManageTaxonomy(user?.role) && (
        <FlatListManager<Condition>
          title="États"
          queryKey="conditions"
          api={conditionsApi}
          reorderable
          deleteWarning="Les costumes dans cet état n'auront plus d'état renseigné."
        />
      )}
      {tab === "Utilisateurs" && isAdminRole(user?.role) && <UserAdmin />}
    </div>
  );
}
