import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { toUserMessage } from "../lib/errorMessage";
import { Button, Card, TextField } from "../components/ui";

export default function Login() {
  const { user, login } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (user) {
    return <Navigate to={from && from.startsWith("/") && !from.startsWith("//") ? from : "/"} replace />;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(toUserMessage(err, "Impossible de se connecter. Veuillez réessayer."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gray-50 dark:bg-gray-950">
      <Card className="w-full max-w-sm p-6">
        <div className="flex flex-col items-center gap-2 mb-6">
          <span className="text-3xl">👕</span>
          <h1 className="text-xl font-semibold">Inventaire Costumes</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">Connectez-vous à votre compte</p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <TextField
            label="Email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <TextField
            label="Mot de passe"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && (
            <p role="alert" className="text-sm text-red-600 bg-red-50 dark:bg-red-950/40 rounded-lg px-3 py-2">
              ❌ {error}
            </p>
          )}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Connexion…" : "Se connecter"}
          </Button>
        </form>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-6 text-center">
          Les comptes sont créés par un administrateur.
          <br />
          <Link to="/activate" className="text-brand-600 hover:underline">
            Vous avez un code de connexion ?
          </Link>
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 text-center">
          <Link to="/nouvel-inventaire" className="text-brand-600 hover:underline">
            Commencer un nouvel inventaire
          </Link>
        </p>
      </Card>
    </div>
  );
}
