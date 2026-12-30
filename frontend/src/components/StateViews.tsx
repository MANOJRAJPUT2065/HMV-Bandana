import { AlertTriangle, Inbox, RefreshCw } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="space-y-3" role="status" aria-label={label}>
      <div className="h-24 animate-pulse rounded-2xl bg-warm-subtle" />
      <div className="h-24 animate-pulse rounded-2xl bg-warm-subtle" />
      <div className="h-20 animate-pulse rounded-2xl bg-warm-subtle" />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center p-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-plum-soft text-plum">
        <Inbox className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-bold text-warm-text">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-warm-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}

export function ErrorState({
  message = "Could not load this data. Please try again.",
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <Card className="flex flex-col items-center justify-center border-red-200 bg-red-50/50 p-8 text-center">
      <AlertTriangle className="mb-2 h-8 w-8 text-red-700" aria-hidden="true" />
      <p className="text-sm font-medium text-red-900">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" />
          Retry
        </Button>
      )}
    </Card>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-warm-text">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-warm-muted">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}
