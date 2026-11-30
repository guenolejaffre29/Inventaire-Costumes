import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import * as setupApi from "../api/setup";
import { Button, Card, Spinner, TextField } from "../components/ui";
import { toUserMessage } from "../lib/errorMessage";
import { formatDay } from "../lib/format";

type Mode = "seed" | "empty";

function ModeCard({
  selected,
  onSelect,
  title,
  description,
  detail,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  description: string;
  detail?: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`text-left rounded-xl border p-4 transition-colors ${
        selected
          ? "border-brand-600 bg-brand-50 dark:bg-brand-950/30"
          : "border-gray-200 hover:border-gray-300 dark:border-gray-700 dark:hover:border-gray-600"
      }`}
    >
      <div className="font-medium text-sm">{title}</div>
      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{description}</p>
      {detail && <p className="text-xs text-gray-500 dark:text-gray-500 mt-2">{detail}</p>}
    </button>
  );
}

export default function Setup() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["setup", "status"], queryFn: setupApi.fetchSetupStatus });

  const [mode, setMode] = useState<Mode>("seed");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => setupApi.runSetup({ email, displayName, mode, token: token || undefined }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["setup", "status"] }),
    onError: (err) => setError(toUserMessage(err, "L'installation a échoué.")),
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner />
      </div>
    );
  }

  // Installation déjà configurée : plus rien à faire ici.
  if (data && !data.needsSetup && !mutation.isSuccess) {
    return <Navigate to="/login" replace />;
  }

  if (mutation.isSuccess) {
    const { activationCode, user } = mutation.data;
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gray-50 dark:bg-gray-950">
        <Card className="w-full max-w-lg p-6 flex flex-col gap-4">
          <div className="flex flex-col items-center gap-2">
            <span className="text-3xl">✅</span>
            <h1 className="text-xl font-semibold">Installation terminée</h1>
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Le compte <strong>{user.email}</strong> a été créé comme superadministrateur de cette
            installation.
          </p>
          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 px-4 py-3">
            <p className="text-sm text-amber-800 dark:text-amber-300">
              Votre code de connexion, affiché une seule fois :
            </p>
            <code className="font-mono text-lg block mt-1 text-amber-900 dark:text-amber-200">{activationCode}</code>
            <p className="text-xs text-amber-700 dark:text-amber-400 mt-2">
              Notez-le maintenant. Il vous servira à définir votre mot de passe et expire dans 48 h.
            </p>
          </div>
          <Link to="/activate">
            <Button className="w-full">Définir mon mot de passe</Button>
          </Link>
        </Card>
      </div>
    );
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    mutation.mutate();
  }

  const seed = data?.seed ?? null;

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gray-50 dark:bg-gray-950">
      <Card className="w-full max-w-lg p-6 flex flex-col gap-5">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="text-3xl">👕</span>
          <h1 className="text-xl font-semibold">Première configuration</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Cette installation est vierge. Choisissez son point de départ, puis créez le compte qui
            l'administrera.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <fieldset className="flex flex-col gap-3">
            <legend className="text-sm font-medium mb-2">Inventaire de départ</legend>
            {seed && (
              <ModeCard
                selected={mode === "seed"}
                onSelect={() => setMode("seed")}
                title={`Reprendre l'inventaire livré — ${seed.label}`}
                description={`${seed.summary.clothingItems} costumes (${seed.summary.totalQuantity} pièces), ${seed.summary.categories} catégories, ${seed.summary.people} personne(s), ${seed.summary.openLoans} prêt(s) en cours.`}
                detail={`Données arrêtées au ${formatDay(seed.exportedAt)}.`}
              />
            )}
            <ModeCard
              selected={mode === "empty"}
              onSelect={() => setMode("empty")}
              title="Partir de zéro"
              description="Inventaire vide, pour une nouvelle association. Seules les catégories et les états par défaut sont créés, modifiables ensuite."
            />
          </fieldset>

          <fieldset className="flex flex-col gap-4">
            <legend className="text-sm font-medium mb-2">Compte administrateur</legend>
            <TextField
              label="Nom affiché"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
            <TextField
              label="Email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Aucun mot de passe ici : vous recevrez un code de connexion à usage unique pour
              définir le vôtre à l'étape suivante.
            </p>
          </fieldset>

          {data?.requiresToken && (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium mb-2">Code d'installation</legend>
              <TextField
                label="Code"
                type="password"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
              />
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Cette installation est verrouillée : seule la personne qui connaît ce code peut la
                configurer. Demandez-le à qui a déployé l'application.
              </p>
            </fieldset>
          )}

          {error && (
            <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Installation…" : "Installer"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
