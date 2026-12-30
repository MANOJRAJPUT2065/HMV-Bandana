import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Pencil, Plus, Shield, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { roleLabel, useAuth } from "@/lib/auth";
import type { Student } from "@/lib/types";
import { formatEnum } from "@/lib/utils";
import { LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, Input, Label, Textarea } from "@/components/ui/form-controls";

// Mirrors StudentUpdate / GuardianIn in openapi.json. Students may not send full_name/course/year (403).
const guardianSchema = z.object({
  name: z.string().trim().min(2, "At least 2 characters").max(120),
  relation: z.string().trim().min(2, "At least 2 characters").max(40),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 -]{10,15}$/, "Enter a valid phone number (10–15 digits)"),
});

const profileSchema = z.object({
  phone: z.string().trim().max(20),
  home_address: z.string().trim().max(500),
  blood_group: z.string().trim().max(5),
  medical_notes: z.string().trim().max(1000),
  guardians: z.array(guardianSchema).max(2, "At most 2 guardians"),
});

type ProfileValues = z.infer<typeof profileSchema>;

function toFormValues(s: Student): ProfileValues {
  return {
    phone: s.phone ?? "",
    home_address: s.home_address ?? "",
    blood_group: s.blood_group ?? "",
    medical_notes: s.medical_notes ?? "",
    guardians: s.guardians.map((g) => ({ name: g.name, relation: g.relation, phone: g.phone })),
  };
}

function guardiansChanged(s: Student, next: ProfileValues["guardians"]): boolean {
  if (s.guardians.length !== next.length) return true;
  return s.guardians.some(
    (g, i) => g.name !== next[i].name || g.relation !== next[i].relation || g.phone !== next[i].phone,
  );
}

function StudentEditForm({ student, onDone }: { student: Student; onDone: () => void }) {
  const qc = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: toFormValues(student),
  });
  const { fields, append, remove } = useFieldArray({ control, name: "guardians" });

  const save = useMutation({
    mutationFn: (values: ProfileValues) => {
      // Send "" (not null) to clear a field: these columns are NOT NULL server-side.
      const body: Record<string, unknown> = {
        phone: values.phone,
        home_address: values.home_address,
        blood_group: values.blood_group,
        medical_notes: values.medical_notes,
      };
      // The server replaces the whole guardian list (and resets approval), so only send it when changed.
      if (guardiansChanged(student, values.guardians)) body.guardians = values.guardians;
      return api.patch<Student>(`/students/${student.id}`, body);
    },
    onSuccess: (updated) => {
      qc.setQueryData(["student-profile", student.id], updated);
      const pending = updated.guardians.some((g) => !g.approved);
      toast.success(
        pending
          ? "Profile saved. New guardians need your warden's approval."
          : "Profile saved.",
      );
      onDone();
    },
  });

  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-4" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="phone">Phone</Label>
          <Input id="phone" inputMode="tel" {...register("phone")} />
          <FieldError message={errors.phone?.message} />
        </div>
        <div>
          <Label htmlFor="blood_group">Blood Group</Label>
          <Input id="blood_group" placeholder="B+" {...register("blood_group")} />
          <FieldError message={errors.blood_group?.message} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="home_address">Home Address</Label>
          <Textarea id="home_address" className="min-h-[68px]" {...register("home_address")} />
          <FieldError message={errors.home_address?.message} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="medical_notes">Medical Notes (private)</Label>
          <Textarea id="medical_notes" className="min-h-[68px]" {...register("medical_notes")} />
          <FieldError message={errors.medical_notes?.message} />
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Guardians ({fields.length}/2)</p>
          <Button
            size="sm"
            variant="outline"
            disabled={fields.length >= 2}
            onClick={() => append({ name: "", relation: "", phone: "" })}
          >
            <Plus className="h-4 w-4" />
            Add guardian
          </Button>
        </div>
        <p className="text-xs text-warm-muted">
          Guardians you add or change must be approved by your warden before they can visit or
          confirm outpasses.
        </p>
        {fields.map((f, idx) => (
          <div key={f.id} className="grid gap-2 rounded-xl border border-warm-border p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <div>
              <Label htmlFor={`g-name-${idx}`}>Name</Label>
              <Input id={`g-name-${idx}`} {...register(`guardians.${idx}.name`)} />
              <FieldError message={errors.guardians?.[idx]?.name?.message} />
            </div>
            <div>
              <Label htmlFor={`g-rel-${idx}`}>Relation</Label>
              <Input id={`g-rel-${idx}`} placeholder="Mother" {...register(`guardians.${idx}.relation`)} />
              <FieldError message={errors.guardians?.[idx]?.relation?.message} />
            </div>
            <div>
              <Label htmlFor={`g-phone-${idx}`}>Phone</Label>
              <Input id={`g-phone-${idx}`} inputMode="tel" {...register(`guardians.${idx}.phone`)} />
              <FieldError message={errors.guardians?.[idx]?.phone?.message} />
            </div>
            <div className="flex items-end">
              <Button size="sm" variant="outline" aria-label="Remove guardian" onClick={() => remove(idx)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
        <FieldError message={errors.guardians?.message} />
      </div>

      <div className="flex gap-2">
        <Button type="submit" loading={save.isPending}>
          Save changes
        </Button>
        <Button variant="outline" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function ProfilePage() {
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const studentQuery = useQuery({
    queryKey: ["student-profile", user?.id],
    queryFn: () => api.get<Student>(`/students/${user!.id}`, undefined, true),
    enabled: user?.role === "STUDENT",
  });

  if (!user) return null;
  const student = studentQuery.data;

  return (
    <div>
      <PageHeader
        title="My Profile"
        subtitle="Your private details are visible only to you, your hostel warden and the chief warden."
        action={
          <div className="flex flex-wrap gap-2">
            {student && !editing && (
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil className="h-4 w-4" />
                Edit details
              </Button>
            )}
            <Link to="/change-password">
              <Button variant="outline">
                <KeyRound className="h-4 w-4" />
                Change password
              </Button>
            </Link>
          </div>
        }
      />

      <Card className="mb-4">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            {user.full_name}
            <Badge variant="plum">{roleLabel(user.role)}</Badge>
            {user.hostel_name && <Badge variant="teal">{user.hostel_name}</Badge>}
            {user.facility && <Badge variant="muted">{formatEnum(user.facility)}</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-warm-muted">Email</p>
            <p className="font-semibold">{user.email}</p>
          </div>
          {user.roll_no && (
            <div>
              <p className="text-xs text-warm-muted">Roll Number</p>
              <p className="font-semibold">{user.roll_no}</p>
            </div>
          )}
          {student?.room && (
            <div>
              <p className="text-xs text-warm-muted">Room</p>
              <p className="font-semibold">
                {student.room.room_number} · Bed {student.room.bed_label} · Floor{" "}
                {student.room.floor}
              </p>
            </div>
          )}
          {student && !student.room && (
            <div>
              <p className="text-xs text-warm-muted">Room</p>
              <p className="font-semibold text-warm-muted">Not allotted yet</p>
            </div>
          )}
          {!editing && student?.phone && (
            <div>
              <p className="text-xs text-warm-muted">Phone</p>
              <p className="font-semibold">{student.phone}</p>
            </div>
          )}
          {student?.course && (
            <div>
              <p className="text-xs text-warm-muted">Course / Year</p>
              <p className="font-semibold">
                {student.course}
                {student.year ? ` · Year ${student.year}` : ""}
              </p>
            </div>
          )}
          {!editing && student?.blood_group && (
            <div>
              <p className="text-xs text-warm-muted">Blood Group</p>
              <p className="font-semibold">{student.blood_group}</p>
            </div>
          )}
          {!editing && student?.home_address && (
            <div className="sm:col-span-2">
              <p className="text-xs text-warm-muted">Home Address</p>
              <p className="font-semibold">{student.home_address}</p>
            </div>
          )}
          {!editing && student?.medical_notes && (
            <div className="rounded-xl border border-teal-border bg-teal-soft p-3 sm:col-span-2">
              <p className="text-xs font-semibold text-teal-hover">
                Medical Notes (private — visible to medical staff &amp; wardens)
              </p>
              <p className="mt-1 text-sm">{student.medical_notes}</p>
            </div>
          )}
          {student && (
            <p className="text-xs text-warm-muted sm:col-span-2">
              Name, course and year can only be changed by your warden.
            </p>
          )}
        </CardContent>
      </Card>

      {studentQuery.isLoading && <LoadingState />}

      {student && editing && (
        <Card className="mb-4">
          <CardHeader>
            <CardTitle className="text-base">Edit my details</CardTitle>
          </CardHeader>
          <CardContent>
            <StudentEditForm student={student} onDone={() => setEditing(false)} />
          </CardContent>
        </Card>
      )}

      {!editing && student?.guardians && student.guardians.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="h-4 w-4 text-plum" />
              Guardians ({student.guardians.length}/2)
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {student.guardians.map((g) => (
              <div key={g.id} className="rounded-xl border border-warm-border p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold">{g.name}</p>
                  {g.approved ? (
                    <Badge variant="success">Approved</Badge>
                  ) : (
                    <Badge variant="warning">Awaiting warden approval</Badge>
                  )}
                </div>
                <p className="text-warm-muted">{g.relation}</p>
                <p className="mt-1 font-semibold text-plum">{g.phone}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
