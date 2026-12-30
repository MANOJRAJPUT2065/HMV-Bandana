import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { CareRequest, ListResponse, MedicalAppointment } from "@/lib/types";
import { formatDateTime, formatEnum } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

interface GenericMedicalItem {
  id: string;
  student_name?: string;
  room_number?: string | null;
  label?: string;
  reason?: string | null;
  slot?: string;
  status: string;
  created_at: string;
}

interface MedicalResponse {
  appointments?: MedicalAppointment[];
  care_requests?: CareRequest[];
  items?: GenericMedicalItem[];
}

export function MedicalCareBoard({ mode }: { mode: "MEDICAL" | "COUNSELLING" }) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["medical-requests", mode],
    queryFn: () => api.get<MedicalResponse | ListResponse<MedicalAppointment>>("/medical/requests"),
  });

  const data = query.data as MedicalResponse | undefined;
  const appointments = data?.appointments || [];
  const careKits = data?.care_requests || [];
  const genericItems = data?.items || [];

  return (
    <div className="space-y-5">
      <PageHeader
        title={mode === "COUNSELLING" ? "Counselling Appointments" : "Medical & Discreet Care Kits"}
        subtitle={
          mode === "COUNSELLING"
            ? "Session reasons are strictly confidential to you and the student."
            : "Discreet care kit requests appear only as 'Care kit' with room number."
        }
      />

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}

      {query.data &&
        appointments.length === 0 &&
        careKits.length === 0 &&
        genericItems.length === 0 && (
          <EmptyState
            title={
              mode === "COUNSELLING"
                ? "No counselling appointments scheduled"
                : "No medical or care kit requests"
            }
          />
        )}

      {appointments.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-base font-bold text-plum">Appointments</h2>
          {appointments.map((a) => (
            <Card key={a.id} className="p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={statusVariant(a.status)}>{formatEnum(a.status)}</Badge>
                <span className="font-bold">{a.student_name}</span>
                {a.room_number && <Badge variant="muted">Room {a.room_number}</Badge>}
              </div>
              <p className="mt-1 text-xs text-warm-muted">{formatDateTime(a.slot)}</p>
              {a.reason && <p className="mt-1 text-sm">{a.reason}</p>}
            </Card>
          ))}
        </div>
      )}

      {mode === "MEDICAL" && careKits.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-base font-bold text-teal-hover">Discreet Care Kit Deliveries</h2>
          {careKits.map((c) => (
            <Card key={c.id} className="flex items-center justify-between p-4 text-sm">
              <div>
                <p className="font-bold text-plum">{c.label || "Care kit"}</p>
                <p className="text-xs text-warm-muted">
                  {c.hostel_name ? `${c.hostel_name} · ` : ""}
                  {c.room_number ? `Room ${c.room_number}` : c.student_name}
                </p>
              </div>
              <Badge variant={statusVariant(c.status)}>{formatEnum(c.status)}</Badge>
            </Card>
          ))}
        </div>
      )}

      {genericItems.length > 0 && appointments.length === 0 && careKits.length === 0 && (
        <div className="space-y-2">
          {genericItems.map((item) => (
            <Card key={item.id} className="p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={statusVariant(item.status)}>{formatEnum(item.status)}</Badge>
                <span className="font-bold">
                  {item.label || item.student_name || user?.facility}
                </span>
                {item.room_number && <Badge variant="muted">Room {item.room_number}</Badge>}
              </div>
              {item.reason && <p className="mt-1">{item.reason}</p>}
              <p className="mt-1 text-xs text-warm-muted">
                {formatDateTime(item.slot || item.created_at)}
              </p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
