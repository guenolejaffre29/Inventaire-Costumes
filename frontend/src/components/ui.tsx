import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm ${className}`}>
      {children}
    </div>
  );
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost" }) {
  const variants: Record<string, string> = {
    primary: "bg-brand-600 text-white hover:bg-brand-700 disabled:bg-brand-300",
    secondary:
      "bg-gray-100 text-gray-800 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700",
    danger: "bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300",
    ghost: "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800",
  };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors disabled:cursor-not-allowed ${variants[variant]} ${className}`}
      {...props}
    />
  );
}

export function TextField({
  label,
  error,
  className = "",
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  // htmlFor/id explicites plutôt qu'un <select>/<input> imbriqué dans son <label> : certains
  // navigateurs (Chromium récents notamment) renvoient un clic sur le contrôle imbriqué comme
  // « activation forwardée » par le label en plus du clic natif, ce qui rouvre puis referme
  // aussitôt un menu déroulant — d'où l'impression qu'il faut maintenir le clic ou viser la
  // petite flèche pour que ça marche. Voir SelectField, touché par le même souci.
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  return (
    <div className={`flex flex-col gap-1 text-sm ${className}`}>
      <label htmlFor={fieldId} className="font-medium text-gray-700 dark:text-gray-300">
        {label}
      </label>
      <input
        id={fieldId}
        className="rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-brand-500"
        {...props}
      />
      {error && <span className="text-red-600 text-xs">{error}</span>}
    </div>
  );
}

export function SelectField({
  label,
  children,
  className = "",
  id,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  // Voir le commentaire de TextField : association explicite plutôt qu'un <select> imbriqué
  // dans son <label>, pour éviter le double déclenchement qui referme le menu à l'ouverture.
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  return (
    <div className={`flex flex-col gap-1 text-sm ${className}`}>
      <label htmlFor={fieldId} className="font-medium text-gray-700 dark:text-gray-300">
        {label}
      </label>
      <select
        id={fieldId}
        className="rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-brand-500"
        {...props}
      >
        {children}
      </select>
    </div>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <div
      className={`h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
      role="status"
      aria-label="Chargement"
    />
  );
}

export function EmptyState({ icon, title, description, action }: {
  icon: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-2 py-16 px-4">
      <div className="text-4xl">{icon}</div>
      <div className="font-semibold text-lg">{title}</div>
      {description && <p className="text-gray-500 dark:text-gray-400 max-w-sm">{description}</p>}
      {action}
    </div>
  );
}

export function Badge({ children, tone = "gray" }: { children: ReactNode; tone?: "gray" | "green" | "red" | "amber" }) {
  const tones: Record<string, string> = {
    gray: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
    green: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
    red: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
    amber: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

/**
 * Confirmation d'une action destructrice, affichée dans la page (jamais une fenêtre du
 * navigateur) : même présentation partout — costumes, personnes, catégories, états, comptes.
 */
export function ConfirmBar({
  message,
  confirmLabel = "Supprimer",
  onConfirm,
  onCancel,
  isPending = false,
}: {
  message: ReactNode;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isPending?: boolean;
}) {
  // Le bouton « Supprimer » peut être loin dans la liste : on amène la confirmation à l'écran.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }, []);

  return (
    <Card className="p-4 border-red-300 dark:border-red-800 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div ref={ref} role="alert" className="text-sm">
        {message}
      </div>
      <div className="flex gap-2 shrink-0">
        <Button variant="secondary" onClick={onCancel}>
          Annuler
        </Button>
        <Button variant="danger" onClick={onConfirm} disabled={isPending}>
          {confirmLabel}
        </Button>
      </div>
    </Card>
  );
}
