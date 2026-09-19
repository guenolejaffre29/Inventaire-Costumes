import { Component, type ErrorInfo, type ReactNode } from "react";

/** Sans garde-fou, une seule erreur de rendu démonte tout l'arbre React et laisse une page
 * blanche sans recours. On affiche à la place un écran lisible, avec une porte de sortie :
 * vider les données mises en cache localement, qui sont la cause la plus probable (cache d'une
 * version précédente de l'application). Le serveur n'est jamais touché. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Erreur de rendu non rattrapée :", error, info.componentStack);
  }

  private resetLocalData = () => {
    try {
      localStorage.removeItem("inventory-query-cache-v1");
    } catch {
      // Stockage indisponible : le rechargement seul peut suffire.
    }
    window.location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 flex flex-col gap-3">
          <h1 className="text-lg font-semibold">Une erreur est survenue</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            L'affichage de cette page a échoué. Vos données ne sont pas touchées : elles sont sur le serveur.
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 font-mono break-words">{this.state.error.message}</p>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center rounded-lg bg-gray-100 px-4 py-2.5 text-sm font-medium text-gray-800 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700"
            >
              Recharger
            </button>
            <button
              type="button"
              onClick={this.resetLocalData}
              className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700"
            >
              Vider le cache local et recharger
            </button>
          </div>
        </div>
      </div>
    );
  }
}
