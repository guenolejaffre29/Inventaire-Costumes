import { hash, verify } from "@node-rs/argon2";
import { randomInt } from "node:crypto";

// Paramètres Argon2id recommandés par OWASP pour une charge serveur modeste.
const ARGON2_OPTIONS = {
  memoryCost: 19456, // 19 MiB
  timeCost: 2,
  parallelism: 1,
};

export function hashSecret(plain: string): Promise<string> {
  return hash(plain, ARGON2_OPTIONS);
}

export function verifySecret(hashValue: string, plain: string): Promise<boolean> {
  return verify(hashValue, plain);
}

let dummyHashPromise: Promise<string> | null = null;

/** Hash fixe utilisé pour comparer un mot de passe même si l'email n'existe pas, afin que le
 * temps de réponse de /auth/login ne révèle pas l'existence d'un compte. */
export function getDummyHash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = hashSecret("dummy-password-for-timing-safety");
  }
  return dummyHashPromise;
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

/** Génère un code lisible à saisir manuellement (sans caractères ambigus 0/O/1/l/I) : code de
 * connexion (activation/réinitialisation) ou secret non utilisable de placeholder. */
export function generateSecretCode(length = 14): string {
  let result = "";
  for (let i = 0; i < length; i++) {
    result += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return result;
}

/** Hash d'un secret aléatoire jamais communiqué à personne : tant qu'un compte n'est pas activé
 * via un code de connexion, aucun mot de passe ne permet de s'y connecter. */
export function generateUnusablePasswordHash(): Promise<string> {
  return hashSecret(generateSecretCode(32));
}
