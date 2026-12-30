import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type {
  AppointmentStatus,
  CareRequest,
  CareRequestStatus,
  Id,
  MedicalAppointment,
  MedicalRequests,
} from "@/lib/types";
import { formatIstDateTime } from "@/lib/time";
import { formatEnum } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const NEXT_CARE_STATUS: Partial<Record<CareRequestStatus, { status: CareRequestStatus; label: string }>> = {
  PENDING: { status: "IN_PROGRESS", label: "Start" },
  IN_PROGRESS: { status: "DELIVERED", label: "Mark Delivered" },
};

export function MedicalCareBoard({ mode }: { mode: "MEDICAL" | "COUNSELLING" }) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["medical-requests", mode],
    queryFn: () => api.get<MedicalRequests>("/medical/requests", { page: 1, page_size: 50 }),
    refetchInterval: 30000,
  });

  const updateAppointment = useMutation({
    mutationFn: (p: { id: Id; status: Extract<AppointmentStatus, "COMPLETED" | "CANCELLED"> }) =>
      api.patch<MedicalAppointment>(`/medical/appointments/${p.id}`, {
        status: p.status,
        note: null,
      }),
    onSuccess: (_r, p) => {
      toast.success(p.status === "COMPLETED" ? "Appointment completed." : "Appointment cancelled.");
      void qc.invalidateQueries({ queryKey: ["medical-requests"] });
    },
  });

  const updateCare = useMutation({
    mutationFn: (p: { id: Id; status: CareRequestStatus }) =>
      api.patch<CareRequest>(`/medical/care-requests/${p.id}`, { status: p.status }),
    onSuccess: () => {
      toast.success("Request updated.");
      void qc.invalidateQueries({ queryKey: ["medical-requests"] });
    },
  });

  const appointments = query.data?.appointments || [];
  const careRequests = mode === "MEDICAL" ? query.data?.care_requests || [] : [];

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

      {query.data && appointments.length === 0 && careRequests.length === 0 && (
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
                <span className="font-bold">{a.student.full_name}</span>
                {a.student.roll_no && <Badge variant="muted">{a.student.roll_no}</Badge>}
                {a.student.hostel_name && <Badge variant="muted">{a.student.hostel_name}</Badge>}
              </div>
              <p className="mt-1 text-xs text-warm-muted">{formatIstDateTime(a.slot)}</p>
              {a.reason && <p className="mt-1 text-sm">{a.reason}</p>}
              {a.staff_note && <p className="mt-1 text-xs text-warm-muted">Note: {a.staff_note}</p>}
              {a.status === "BOOKED" && (
                <div className="mt-2.5 flex gap-1.5">
                  <Button
                    size="sm"
                    variant="teal"
                    disabled={updateAppointment.isPending}
                    onClick={() => updateAppointment.mutate({ id: a.id, status: "COMPLETED" })}
                  >
                    Mark Completed
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={updateAppointment.isPending}
                    onClick={() => updateAppointment.mutate({ id: a.id, status: "CANCELLED" })}
                  >
                    Cancel
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {careRequests.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-base font-bold text-teal-hover">Care Kit &amp; First Aid Requests</h2>
          {careRequests.map((c) => {
            const next = NEXT_CARE_STATUS[c.status];
            return (
              <Card key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                <div>
                  <p className="font-bold text-plum">{c.label}</p>
                  <p className="text-xs text-warm-muted">
                    {c.room_label || (c.kind === "FIRST_AID" ? c.student.full_name : "Room not set")}
                    {" · "}
                    {formatIstDateTime(c.created_at)}
                  </p>
                  {c.kind === "FIRST_AID" && c.note && <p className="mt-1 text-xs">{c.note}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={statusVariant(c.status)}>{formatEnum(c.status)}</Badge>
                  {next && (
                    <Button
                      size="sm"
                      variant="teal"
                      disabled={updateCare.isPending}
                      onClick={() => updateCare.mutate({ id: c.id, status: next.status })}
                    >
                      {next.label}
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
