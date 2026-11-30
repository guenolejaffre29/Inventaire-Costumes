import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

/** Bouton facultatif dans le message, typiquement « Annuler » juste après une action. */
export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface Toast {
  id: number;
  message: string;
  variant: "success" | "error";
  action?: ToastAction;
}

interface ToastContextValue {
  notifySuccess: (message: string, action?: ToastAction) => void;
  notifyError: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);

  const push = useCallback(
    (message: string, variant: Toast["variant"], action?: ToastAction) => {
      const id = nextId++;
      setToasts((prev) => [...prev, { id, message, variant, action }]);
      // Un message avec « Annuler » reste plus longtemps : le temps de se rendre compte de l'erreur.
      setTimeout(() => dismiss(id), action ? 10000 : 5000);
    },
    [dismiss],
  );

  const value: ToastContextValue = {
    notifySuccess: (message, action) => push(message, "success", action),
    notifyError: (message) => push(message, "error"),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`rounded-lg px-4 py-3 shadow-lg text-sm font-medium text-white ${
              toast.variant === "error" ? "bg-red-600" : "bg-emerald-600"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <span>{toast.message}</span>
              {toast.action && (
                <button
                  type="button"
                  className="shrink-0 rounded-md bg-white/20 px-2 py-1 text-xs font-semibold hover:bg-white/30"
                  onClick={() => {
                    toast.action!.onClick();
                    dismiss(toast.id);
                  }}
                >
                  {toast.action.label}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast doit être utilisé dans un ToastProvider.");
  return ctx;
}
