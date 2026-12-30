import { Navigate, useLocation } from "react-router-dom";
import { defaultRouteFor, useAuth } from "@/lib/auth";
import type { Role } from "@/lib/types";
import { LoadingState } from "../StateViews";

export function ProtectedRoute({
  children,
  roles,
  allowMustChange = false,
}: {
  children: React.ReactNode;
  roles?: Role[];
  allowMustChange?: boolean;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <LoadingState label="Checking your session..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (user.must_change_password && !allowMustChange) {
    return <Navigate to="/change-password" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to={defaultRouteFor(user)} replace />;
  }

  return <>{children}</>;
}
