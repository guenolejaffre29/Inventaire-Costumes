import { ApiError } from "../api/client";

/** Traduit une erreur technique en message compréhensible, sans jamais exposer de détails internes. */
export function toUserMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof TypeError) {
    return "La connexion au serveur a échoué. Vérifiez votre connexion et réessayez.";
  }
  return fallback;
}
