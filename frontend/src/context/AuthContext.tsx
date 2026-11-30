import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useIsRestoring, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as authApi from "../api/auth";
import { ApiError } from "../api/client";
import type { User } from "../api/types";

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  // Pendant que le cache persisté est relu (rechargement, lien direct), la requête n'a encore
  // ni donnée ni appel en cours : sans ce garde-fou, l'app se croyait déconnectée un instant,
  // passait par /login, puis renvoyait au tableau de bord au lieu de la page demandée.
  const isRestoring = useIsRestoring();
  const { data, isPending } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      try {
        const res = await authApi.fetchCurrentUser();
        return res.user;
      } catch (err) {
        // 401 = vraiment déconnecté. Toute autre erreur (coupure réseau...) doit laisser la
        // dernière session connue intacte : on relance l'erreur pour que React Query conserve
        // les données précédentes (persistées) plutôt que de considérer l'utilisateur déconnecté.
        if (err instanceof ApiError) return null;
        throw err;
      }
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const loginMutation = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) => authApi.login(email, password),
    onSuccess: (res) => {
      queryClient.setQueryData(["auth", "me"], res.user);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: authApi.logout,
    onSuccess: () => {
      queryClient.setQueryData(["auth", "me"], null);
      queryClient.clear();
    },
  });

  const value = useMemo<AuthContextValue>(
    () => ({
      user: data ?? null,
      isLoading: isRestoring || isPending,
      login: async (email, password) => {
        await loginMutation.mutateAsync({ email, password });
      },
      logout: async () => {
        await logoutMutation.mutateAsync();
      },
      refresh: async () => {
        await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      },
    }),
    [data, isRestoring, isPending, loginMutation, logoutMutation, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans un AuthProvider.");
  return ctx;
}
