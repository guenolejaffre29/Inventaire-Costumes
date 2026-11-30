import { useMutation, useQueryClient } from "@tanstack/react-query";
import { returnLoan, undoReturnLoan } from "../api/clothes";
import { useOffline } from "../context/OfflineContext";
import { useToast } from "../context/ToastContext";
import { toUserMessage } from "../lib/errorMessage";

/** Ce qu'il faut savoir d'un prêt pour enregistrer son retour, d'où qu'on le fasse. */
export interface ReturnTarget {
  itemId: string;
  itemName: string;
  loanId: string;
  borrowerName: string;
}

/**
 * Enregistrer un retour en inventaire — une pièce, ou toutes celles d'une personne — avec un
 * bouton « Annuler » dans le message de confirmation : un clic de travers sur téléphone se
 * rattrape sans fausser le suivi. Utilisé par l'onglet Prêts et la fiche d'un costume, pour que
 * le geste et les mots soient les mêmes partout.
 */
export function useReturnLoan() {
  const queryClient = useQueryClient();
  const { notifySuccess, notifyError } = useToast();
  const { isOnline, queueReturn } = useOffline();

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["clothes"] });
    queryClient.invalidateQueries({ queryKey: ["loans"] });
    queryClient.invalidateQueries({ queryKey: ["people"] });
    queryClient.invalidateQueries({ queryKey: ["activity-log"] });
  };

  const undoMutation = useMutation({
    mutationFn: (targets: ReturnTarget[]) =>
      Promise.all(targets.map((t) => undoReturnLoan(t.itemId, t.loanId))),
    onSuccess: (_data, targets) => {
      refresh();
      notifySuccess(targets.length > 1 ? `Retour de ${targets.length} pièces annulé.` : "Retour annulé.");
    },
    onError: (err) => {
      refresh();
      notifyError(toUserMessage(err, "Impossible d'annuler ce retour."));
    },
  });

  const mutation = useMutation({
    // Une à une plutôt qu'en parallèle : chaque retour est un appel simple et déjà testé.
    mutationFn: async (targets: ReturnTarget[]) => {
      for (const t of targets) await returnLoan(t.itemId, t.loanId);
    },
    onSuccess: (_data, targets) => {
      refresh();
      const message =
        targets.length === 1
          ? `« ${targets[0]!.itemName} » rendu par ${targets[0]!.borrowerName}.`
          : `${targets.length} pièces rendues par ${targets[0]!.borrowerName}.`;
      notifySuccess(message, { label: "Annuler", onClick: () => undoMutation.mutate(targets) });
    },
    onError: (err) => {
      refresh();
      notifyError(toUserMessage(err, "Impossible d'enregistrer ce retour."));
    },
  });

  function giveBack(targets: ReturnTarget[]) {
    if (targets.length === 0) return;
    if (!isOnline) {
      for (const t of targets) queueReturn({ id: t.itemId, name: t.itemName }, t.loanId, t.borrowerName);
      notifySuccess("Hors-ligne : retour enregistré, sera synchronisé au retour du réseau.");
      return;
    }
    mutation.mutate(targets);
  }

  return { giveBack, isPending: mutation.isPending || undoMutation.isPending };
}
