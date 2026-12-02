import { Navigate, Outlet, useLocation } from "react-router-dom";
import { InlineLoader } from "../app/LoadingScreen";
import { useAuth } from "../contexts/AuthContext";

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

export function PublicOnly() {
  const { loading, user } = useAuth();
  const location = useLocation();
  const isPasswordRecovery = location.hash.includes("type=recovery");
  if (loading) return <CenteredLoader />;
  if (user && !isPasswordRecovery) return <Navigate to="/characters" replace />;
  return <Outlet />;
}
