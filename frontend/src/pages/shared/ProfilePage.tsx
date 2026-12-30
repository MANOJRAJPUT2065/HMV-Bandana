import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { KeyRound, Shield } from "lucide-react";
import { api } from "@/lib/api";
import { roleLabel, useAuth } from "@/lib/auth";
import type { Student } from "@/lib/types";
import { formatEnum } from "@/lib/utils";
import { LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function ProfilePage() {
  const { user } = useAuth();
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
          <Link to="/change-password">
            <Button variant="outline">
              <KeyRound className="h-4 w-4" />
              Change password
            </Button>
          </Link>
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
          {(student?.room_number || user.room_number) && (
            <div>
              <p className="text-xs text-warm-muted">Room</p>
              <p className="font-semibold">
                {student?.room_number || user.room_number}
                {student?.bed_label ? ` · Bed ${student.bed_label}` : ""}
              </p>
            </div>
          )}
          {(student?.phone || user.phone) && (
            <div>
              <p className="text-xs text-warm-muted">Phone</p>
              <p className="font-semibold">{student?.phone || user.phone}</p>
            </div>
          )}
          {student?.course && (
            <div>
              <p className="text-xs text-warm-muted">Course / Year</p>
              <p className="font-semibold">
                {student.course} · Year {student.year}
              </p>
            </div>
          )}
          {student?.blood_group && (
            <div>
              <p className="text-xs text-warm-muted">Blood Group</p>
              <p className="font-semibold">{student.blood_group}</p>
            </div>
          )}
          {student?.home_address && (
            <div className="sm:col-span-2">
              <p className="text-xs text-warm-muted">Home Address</p>
              <p className="font-semibold">{student.home_address}</p>
            </div>
          )}
          {student?.medical_notes && (
            <div className="rounded-xl border border-teal-border bg-teal-soft p-3 sm:col-span-2">
              <p className="text-xs font-semibold text-teal-hover">
                Medical Notes (private — visible to medical staff &amp; wardens)
              </p>
              <p className="mt-1 text-sm">{student.medical_notes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {studentQuery.isLoading && <LoadingState />}

      {student?.guardians && student.guardians.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="h-4 w-4 text-plum" />
              Approved Guardians ({student.guardians.length}/2)
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {student.guardians.map((g, idx) => (
              <div key={idx} className="rounded-xl border border-warm-border p-3 text-sm">
                <p className="font-bold">{g.name}</p>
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
