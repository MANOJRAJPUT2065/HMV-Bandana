const PREFIX = "hmv_cache_";

export function writeOfflineCache<T>(key: string, value: T): void {
  try {
    localStorage.setItem(
      `${PREFIX}${key}`,
      JSON.stringify({ value, savedAt: Date.now() }),
    );
  } catch {
    // Storage quota or private browsing
  }
}

export function readOfflineCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`${PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { value: T };
    return parsed.value ?? null;
  } catch {
    return null;
  }
}
