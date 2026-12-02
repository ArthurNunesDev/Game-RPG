import { Navigate, Outlet, useLocation } from "react-router-dom";
import { InlineLoader } from "../app/LoadingScreen";
import { useAuth } from "../contexts/AuthContext";
import type { AccountRole } from "../lib/database.types";

export function CenteredLoader({ message }: { message?: string }) {
  return (
    <main className="center-screen">
      <InlineLoader {...(message ? { label: message } : {})} />
    </main>
  );
}

export function RequireAuth() {
  const { configured, loading, user } = useAuth();
  const location = useLocation();
  if (loading) return <CenteredLoader />;
  if (!configured || !user) return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

/** Exige papel escolhido; com `roles`, restringe a tela a esses papéis. */
export function RequireRole({ roles }: { roles?: readonly AccountRole[] }) {
  const { loading, role } = useAuth();
  if (loading) return <CenteredLoader />;
  if (!role) return <Navigate to="/role" replace />;
  if (roles && !roles.includes(role)) return <Navigate to="/home" replace />;
  return <Outlet />;
}

export function PublicOnly() {
  const { loading, user } = useAuth();
  const location = useLocation();
  const isPasswordRecovery = location.hash.includes("type=recovery");
  if (loading) return <CenteredLoader />;
  if (user && !isPasswordRecovery) return <Navigate to="/home" replace />;
  return <Outlet />;
}
