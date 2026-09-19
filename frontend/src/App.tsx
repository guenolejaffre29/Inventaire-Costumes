import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell";
import { Spinner } from "./components/ui";
import { useAuth } from "./context/AuthContext";
import { TutorialProvider } from "./context/TutorialContext";
import Login from "./pages/Login";
import Activate from "./pages/Activate";
import Dashboard from "./pages/Dashboard";
import Clothes from "./pages/Clothes";
import ClothingForm from "./pages/ClothingForm";
import ClothingDetail from "./pages/ClothingDetail";
import Categories from "./pages/Categories";
import Locations from "./pages/Locations";
import CategoryBrowser from "./pages/CategoryBrowser";
import Loans from "./pages/Loans";
import People from "./pages/People";
import History from "./pages/History";
import Settings from "./pages/Settings";

function FullPageSpinner() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Spinner />
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/activate" element={<Activate />} />
      <Route
        element={
          <RequireAuth>
            <TutorialProvider>
              <AppShell />
            </TutorialProvider>
          </RequireAuth>
        }
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/clothes" element={<Clothes />} />
        <Route path="/clothes/new" element={<ClothingForm />} />
        <Route path="/clothes/:id" element={<ClothingDetail />} />
        <Route path="/clothes/:id/edit" element={<ClothingForm />} />
        <Route path="/categories" element={<Categories />} />
        <Route path="/locations" element={<Locations />} />
        <Route path="/par-categorie" element={<CategoryBrowser />} />
        <Route path="/emprunts" element={<Loans />} />
        <Route path="/personnes" element={<People />} />
        <Route path="/history" element={<History />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
