import { Navigate, useLocation } from "react-router-dom";
import { en } from "@/i18n/en";
import { defaultRouteFor, useAuth } from "@/lib/auth";
import type { Role } from "@/lib/types";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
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
    return (
      <div className="mx-auto max-w-md p-6">
        <Card className="p-6 text-center">
          <h1 className="text-xl font-bold text-plum">{en.app.forbiddenTitle}</h1>
          <p className="mt-2 text-sm text-warm-muted">{en.app.forbiddenBody}</p>
          <a href={defaultRouteFor(user)} className="mt-4 inline-block">
            <Button>Go to my dashboard</Button>
          </a>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
