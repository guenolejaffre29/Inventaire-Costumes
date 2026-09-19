import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { markTutorialSeen } from "../api/auth";
import { Tutorial } from "../components/Tutorial";
import { useAuth } from "./AuthContext";

interface TutorialContextValue {
  /** Relance le guide à la demande (bouton des Paramètres). */
  start: () => void;
}

const TutorialContext = createContext<TutorialContextValue>({ start: () => {} });

/** Secours local : si l'enregistrement serveur échoue (hors ligne), le guide ne
 * doit pas se relancer en boucle sur cet appareil. */
function localSeenKey(userId: string): string {
  return `tutorial-seen:${userId}`;
}

function readLocalSeen(userId: string): boolean {
  try {
    return window.localStorage.getItem(localSeenKey(userId)) === "1";
  } catch {
    return false;
  }
}

export function TutorialProvider({ children }: { children: ReactNode }) {
  const { user, refresh } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  // Une fois refermé dans cette session, on ne rouvre pas sur un simple refetch du profil.
  const dismissedRef = useRef(false);

  useEffect(() => {
    if (!user || dismissedRef.current) return;
    if (user.hasSeenTutorial === false && !readLocalSeen(user.id)) setIsOpen(true);
  }, [user]);

  const close = useCallback(() => {
    setIsOpen(false);
    dismissedRef.current = true;
    if (!user || user.hasSeenTutorial !== false) return;
    try {
      window.localStorage.setItem(localSeenKey(user.id), "1");
    } catch {
      /* stockage indisponible : le drapeau serveur suffit dans la majorité des cas */
    }
    markTutorialSeen()
      .then(() => refresh())
      .catch(() => {
        /* hors ligne : le secours local prend le relais, le serveur sera mis à jour au prochain passage */
      });
  }, [user, refresh]);

  const start = useCallback(() => {
    dismissedRef.current = true;
    setIsOpen(true);
  }, []);

  return (
    <TutorialContext.Provider value={{ start }}>
      {children}
      {isOpen && user && <Tutorial role={user.role} onClose={close} />}
    </TutorialContext.Provider>
  );
}

export function useTutorial(): TutorialContextValue {
  return useContext(TutorialContext);
}
