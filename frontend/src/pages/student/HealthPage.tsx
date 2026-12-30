import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatInTimeZone } from "date-fns-tz";
import { HeartHandshake, PackageCheck, Stethoscope } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type {
  AppointmentType,
  CareRequestKind,
  MedicalRequests,
  MedicalSlot,
} from "@/lib/types";
import { formatEnum, todayIst } from "@/lib/utils";
import { formatIstDateTime, IST_TZ } from "@/lib/time";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-controls";

function istTime(iso: string): string {
  return formatInTimeZone(new Date(iso), IST_TZ, "h:mm a");
}

export function HealthPage() {
  const qc = useQueryClient();
  const [type, setType] = useState<AppointmentType>("DOCTOR");
  const [date, setDate] = useState(todayIst());
  const [slot, setSlot] = useState("");
  const [reason, setReason] = useState("");
  const [firstAidNote, setFirstAidNote] = useState("");

  const slotsQuery = useQuery({
    queryKey: ["medical-slots", type, date],
    queryFn: () => api.get<MedicalSlot[]>("/medical/slots", { type, date }),
  });

  const requestsQuery = useQuery({
    queryKey: ["medical-requests", "mine"],
    queryFn: () => api.get<MedicalRequests>("/medical/requests", { page: 1, page_size: 10 }),
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["medical-slots"] });
    void qc.invalidateQueries({ queryKey: ["medical-requests"] });
  };

  const bookAppointment = useMutation({
    mutationFn: () =>
      api.post("/medical/appointments", {
        type,
        slot,
        reason: reason.trim(),
      }),
    onSuccess: () => {
      toast.success(
        type === "COUNSELLOR"
          ? "Counselling session booked. Your reason is strictly private."
          : "Medical appointment booked.",
      );
      setSlot("");
      setReason("");
      refresh();
    },
  });

  const careRequest = useMutation({
    mutationFn: (p: { kind: CareRequestKind; note: string }) =>
      api.post("/medical/care-requests", p),
    onSuccess: (_data, p) => {
      toast.success(
        p.kind === "CARE_KIT"
          ? "Discreet care kit requested. Medical staff will see only 'Care kit' and deliver to your room."
          : "First aid requested. Medical staff have been notified.",
      );
      if (p.kind === "FIRST_AID") setFirstAidNote("");
      refresh();
    },
  });

  const requests = requestsQuery.data;
  const hasRequests =
    requests && (requests.appointments.length > 0 || requests.care_requests.length > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Health & Care"
        subtitle="Medical room slots, private counselling, and discreet care-kit delivery."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {type === "DOCTOR" ? (
                <Stethoscope className="h-5 w-5 text-teal" />
              ) : (
                <HeartHandshake className="h-5 w-5 text-plum" />
              )}
              Book Appointment
            </CardTitle>
            <CardDescription>
              {type === "COUNSELLOR"
                ? "Reason is visible only to you and Counselling staff — never wardens."
                : "Doctor visiting hours or nurse first aid."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="h-type">Service</Label>
                <Select
                  id="h-type"
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value as AppointmentType);
                    setSlot("");
                  }}
                >
                  <option value="DOCTOR">Medical Room / Doctor</option>
                  <option value="COUNSELLOR">Counselling (Confidential)</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="h-date">Date</Label>
                <Input
                  id="h-date"
                  type="date"
                  value={date}
                  min={todayIst()}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setSlot("");
                  }}
                />
              </div>
            </div>
            <div>
              <Label>Available slots</Label>
              {slotsQuery.isLoading && <LoadingState />}
              {slotsQuery.isError && <ErrorState onRetry={() => slotsQuery.refetch()} />}
              {slotsQuery.data && slotsQuery.data.length === 0 && (
                <p className="text-sm text-warm-muted">No slots on this date.</p>
              )}
              {slotsQuery.data && slotsQuery.data.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {slotsQuery.data.map((s) => (
                    <Button
                      key={s.slot}
                      size="sm"
                      type="button"
                      variant={slot === s.slot ? "default" : "outline"}
                      disabled={!s.available}
                      onClick={() => setSlot(s.slot)}
                    >
                      {istTime(s.slot)}
                    </Button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <Label htmlFor="h-reason">Reason (optional)</Label>
              <Textarea
                id="h-reason"
                placeholder={
                  type === "COUNSELLOR"
                    ? "Strictly confidential — visible only to your counsellor..."
                    : "Fever, first aid, check-up..."
                }
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <Button
              onClick={() => bookAppointment.mutate()}
              loading={bookAppointment.isPending}
              disabled={!slot}
            >
              Confirm Appointment
            </Button>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card className="border-plum-border bg-plum-soft/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-plum">
                <PackageCheck className="h-5 w-5" />
                Discreet Care Kit
              </CardTitle>
              <CardDescription>
                Sanitary pads &amp; basic pain relief delivered to your room with complete privacy.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-warm-muted">
              <p>
                To protect your privacy, medical staff only see{" "}
                <strong className="text-warm-text">&ldquo;Care kit&rdquo;</strong> and your room
                number. No item details are shared with anyone else.
              </p>
              <Button
                variant="teal"
                size="lg"
                className="w-full"
                loading={careRequest.isPending && careRequest.variables?.kind === "CARE_KIT"}
                onClick={() => careRequest.mutate({ kind: "CARE_KIT", note: "" })}
              >
                Request Care Kit to My Room
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>First Aid</CardTitle>
              <CardDescription>Need help in your room? The nurse will come to you.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input
                aria-label="What do you need?"
                placeholder="e.g. Minor cut, headache"
                maxLength={500}
                value={firstAidNote}
                onChange={(e) => setFirstAidNote(e.target.value)}
              />
              <Button
                variant="outline"
                className="w-full"
                loading={careRequest.isPending && careRequest.variables?.kind === "FIRST_AID"}
                onClick={() =>
                  careRequest.mutate({ kind: "FIRST_AID", note: firstAidNote.trim() })
                }
              >
                Request First Aid
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-lg font-bold">My Requests</h2>
        {requestsQuery.isLoading && <LoadingState />}
        {requestsQuery.isError && <ErrorState onRetry={() => requestsQuery.refetch()} />}
        {requests && !hasRequests && <EmptyState title="No appointments or requests yet" />}
        {hasRequests && (
          <div className="space-y-2">
            {requests.appointments.map((a) => (
              <Card key={`a-${a.id}`} className="flex items-center justify-between gap-3 p-3">
                <div className="text-sm">
                  <p className="font-bold">
                    {a.type === "COUNSELLOR" ? "Counselling" : "Doctor"} ·{" "}
                    {formatIstDateTime(a.slot)}
                  </p>
                  {a.staff_note && (
                    <p className="text-xs text-warm-muted">Note: {a.staff_note}</p>
                  )}
                </div>
                <Badge variant={statusVariant(a.status)}>{formatEnum(a.status)}</Badge>
              </Card>
            ))}
            {requests.care_requests.map((c) => (
              <Card key={`c-${c.id}`} className="flex items-center justify-between gap-3 p-3">
                <div className="text-sm">
                  <p className="font-bold">{c.label}</p>
                  <p className="text-xs text-warm-muted">{formatIstDateTime(c.created_at)}</p>
                </div>
                <Badge variant={statusVariant(c.status)}>{formatEnum(c.status)}</Badge>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
