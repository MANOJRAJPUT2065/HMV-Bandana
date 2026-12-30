import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { HeartHandshake, PackageCheck, Stethoscope } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { AppointmentType } from "@/lib/types";
import { PageHeader } from "@/components/StateViews";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-controls";

export function HealthPage() {
  const [type, setType] = useState<AppointmentType>("DOCTOR");
  const [slot, setSlot] = useState("");
  const [reason, setReason] = useState("");

  const bookAppointment = useMutation({
    mutationFn: () =>
      api.post("/medical/appointments", {
        type,
        slot: slot ? new Date(slot).toISOString() : new Date().toISOString(),
        reason: reason.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success(
        type === "COUNSELLOR"
          ? "Counselling session booked. Your reason is strictly private."
          : "Medical appointment booked.",
      );
      setSlot("");
      setReason("");
    },
  });

  const careKit = useMutation({
    mutationFn: () => api.post("/medical/care-requests", {}),
    onSuccess: () => {
      toast.success(
        "Discreet care kit requested. Medical staff will see only 'Care kit' and deliver to your room.",
      );
    },
  });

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
            <div>
              <Label htmlFor="h-type">Service</Label>
              <Select
                id="h-type"
                value={type}
                onChange={(e) => setType(e.target.value as AppointmentType)}
              >
                <option value="DOCTOR">Medical Room / Doctor</option>
                <option value="COUNSELLOR">Counselling (Confidential)</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="h-slot">Preferred date &amp; time</Label>
              <Input
                id="h-slot"
                type="datetime-local"
                value={slot}
                onChange={(e) => setSlot(e.target.value)}
              />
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
              loading={careKit.isPending}
              onClick={() => careKit.mutate()}
            >
              Request Care Kit to My Room
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
