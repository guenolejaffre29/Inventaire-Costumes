import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as authApi from "../api/auth";
import { useAuth } from "../context/AuthContext";
import { toUserMessage } from "../lib/errorMessage";
import { Button, Card, TextField } from "../components/ui";

export default function Activate() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (newPassword !== confirmPassword) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    if (newPassword.length < 10) {
      setError("Le mot de passe doit contenir au moins 10 caractères.");
      return;
    }

    setIsSubmitting(true);
    try {
      await authApi.activate(email, code.trim(), newPassword);
      await refresh();
      navigate("/", { replace: true });
    } catch (err) {
      setError(toUserMessage(err, "Impossible d'activer ce compte. Vérifiez le code saisi."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gray-50 dark:bg-gray-950">
      <Card className="w-full max-w-sm p-6">
        <div className="mb-6">
          <h1 className="text-xl font-semibold">Activer mon compte</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Saisissez le code de connexion communiqué par votre administrateur pour définir votre mot de passe.
          </p>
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
            label="Code de connexion"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Reçu de votre administrateur"
          />
          <TextField
            label="Nouveau mot de passe"
            type="password"
            required
            minLength={10}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <TextField
            label="Confirmer le mot de passe"
            type="password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          {error && (
            <p role="alert" className="text-sm text-red-600 bg-red-50 dark:bg-red-950/40 rounded-lg px-3 py-2">
              ❌ {error}
            </p>
          )}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Activation…" : "Activer mon compte"}
          </Button>
        </form>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-6 text-center">
          <Link to="/login" className="text-brand-600 hover:underline">
            Retour à la connexion
          </Link>
        </p>
      </Card>
    </div>
  );
}
