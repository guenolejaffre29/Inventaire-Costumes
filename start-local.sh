#!/usr/bin/env bash
# Démarre l'application en local sans Docker : base PostgreSQL locale persistante,
# backend et frontend. Fonctionne sur Linux/macOS (utilise des jobs en arrière-plan).
# Arrêt : Ctrl+C (arrête les trois processus lancés par ce script).
set -e

cd "$(dirname "$0")"

# Charge Node 20 via nvm si disponible (requis par le service worker du frontend).
# Sans nvm installé, on continue avec le Node déjà actif dans ce terminal.
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  \. "$HOME/.nvm/nvm.sh"
  nvm use 20 > /dev/null 2>&1 || nvm install 20
fi
if command -v node > /dev/null && [ "$(node -e 'console.log(process.versions.node.split(".")[0])')" -lt 20 ]; then
  echo "⚠ Node $(node --version) détecté — ce projet nécessite Node 20+ (voir README §1)." >&2
fi

echo "Démarrage de la base de données locale..."
(cd backend && npm run db:start) &
DB_PID=$!
sleep 6

echo "Démarrage du backend (http://localhost:3001)..."
(cd backend && npm run dev) &
BACKEND_PID=$!

echo "Démarrage du frontend (http://localhost:5173)..."
(cd frontend && npm run dev) &
FRONTEND_PID=$!

trap 'echo; echo "Arrêt..."; kill $DB_PID $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0' INT TERM

echo
echo "Application disponible sur http://localhost:5173"
echo "Ctrl+C pour tout arrêter."
wait
