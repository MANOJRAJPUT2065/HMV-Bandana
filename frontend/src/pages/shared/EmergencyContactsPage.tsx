import { useQuery } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { api } from "@/lib/api";
import { readOfflineCache, writeOfflineCache } from "@/lib/offlineCache";
import type { EmergencyContact, Settings } from "@/lib/types";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export function EmergencyContactsPage() {
  const query = useQuery({
    queryKey: ["emergency-contacts"],
    queryFn: async () => {
      try {
        const res = await api.get<EmergencyContact[]>("/emergency-contacts", undefined, true);
        const list = [...res].sort((a, b) => a.sort_order - b.sort_order);
        writeOfflineCache("emergency_contacts", list);
        return list;
      } catch (err) {
        const cached = readOfflineCache<EmergencyContact[]>("emergency_contacts");
        if (cached && cached.length > 0) return cached;
        throw err;
      }
    },
  });

  // Contacts carry only hostel_id; /settings lists hostel names.
  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: () => api.get<Settings>("/settings", undefined, true),
    staleTime: 5 * 60 * 1000,
  });
  const hostelName = (id: number | null) =>
    id === null ? null : settingsQuery.data?.hostels.find((h) => h.hostel_id === id)?.name ?? null;

  return (
    <div>
      <PageHeader
        title="Emergency Contacts"
        subtitle="Direct helplines — tap a number to call immediately."
      />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.length === 0 && (
        <EmptyState title="No contacts configured yet" />
      )}
      {query.data && query.data.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {query.data.map((c) => {
            const isHelpline = c.phone === "112" || c.phone === "181";
            return (
              <Card
                key={c.id}
                className={`flex items-center justify-between gap-3 p-4 ${
                  isHelpline ? "border-red-300 bg-red-50/60" : ""
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-warm-text">{c.label}</h3>
                    {hostelName(c.hostel_id) && (
                      <Badge variant="plum">{hostelName(c.hostel_id)}</Badge>
                    )}
                    {isHelpline && <Badge variant="danger">24×7 Helpline</Badge>}
                  </div>
                  {c.name && <p className="text-sm text-warm-muted">{c.name}</p>}
                  <p className="mt-1 text-lg font-extrabold text-plum">{c.phone}</p>
                </div>
                <a
                  href={`tel:${c.phone}`}
                  className="tap-target flex items-center gap-1.5 rounded-xl bg-teal px-4 text-sm font-semibold text-white hover:bg-teal-hover"
                  aria-label={`Call ${c.label}`}
                >
                  <Phone className="h-4 w-4" />
                  Call
                </a>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
