export function formatRateLimitMessage(retryAfterHeader?: string | null): string {
  const seconds = retryAfterHeader ? Number(retryAfterHeader) : NaN;
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return "Too many attempts. Please try again in a few minutes.";
  }
  const mins = Math.max(1, Math.ceil(seconds / 60));
  return `Too many attempts, try again in ${mins} min.`;
}

export function httpStatusMessage(status: number, fallback?: string): string {
  if (status === 403) return "You don't have access to perform this action.";
  if (status === 404) return "The requested item was not found.";
  if (status === 409) return fallback || "That slot or item was just updated. Refreshing now.";
  if (status === 422) return fallback || "Please check the highlighted fields.";
  if (status === 429) return fallback || "Too many attempts. Please wait before trying again.";
  if (status >= 500) return "Server error. Please try again in a moment.";
  return fallback || "Request could not be completed.";
}
