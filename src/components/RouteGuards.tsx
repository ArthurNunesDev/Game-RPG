import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export function LoadingScreen({ message = "Preparando a aventura..." }: { message?: string }) {
  return (
    <main className="center-screen">
      <div className="loading">
        <span className="loading-mark" aria-hidden="true">✦</span>
        <p>{message}</p>
      </div>
    </main>
  );
}

export function RequireAuth() {
  const { configured, loading, user } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingScreen />;
  if (!configured || !user) return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

export function PublicOnly() {
  const { loading, user } = useAuth();
  const location = useLocation();
  const isPasswordRecovery = location.hash.includes("type=recovery");
  if (loading) return <LoadingScreen />;
  if (user && !isPasswordRecovery) return <Navigate to="/" replace />;
  return <Outlet />;
}
