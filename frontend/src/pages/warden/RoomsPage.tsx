import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BedDouble } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Hostel, ListResponse, Room, Student } from "@/lib/types";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/form-controls";
import { ConfirmDialog } from "@/components/ConfirmDialog";

export function RoomsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selectedHostelId, setSelectedHostelId] = useState<string>(user?.hostel_id || "");
  const [floor, setFloor] = useState<string>("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [allotBedId, setAllotBedId] = useState<string | null>(null);
  const [studentId, setStudentId] = useState("");
  const [vacateAllocId, setVacateAllocId] = useState<string | null>(null);

  const hostelsQuery = useQuery({
    queryKey: ["hostels"],
    queryFn: async () => {
      const res = await api.get<Hostel[] | ListResponse<Hostel>>("/hostels");
      return Array.isArray(res) ? res : res.items || [];
    },
  });

  const activeHostelId = selectedHostelId || user?.hostel_id || hostelsQuery.data?.[0]?.id || "";

  const roomsQuery = useQuery({
    queryKey: ["rooms", activeHostelId, floor, availableOnly],
    queryFn: async () => {
      const res = await api.get<Room[] | ListResponse<Room>>(
        `/hostels/${activeHostelId}/rooms`,
        {
          floor: floor || undefined,
          available: availableOnly ? true : undefined,
        },
      );
      return Array.isArray(res) ? res : res.items || [];
    },
    enabled: Boolean(activeHostelId),
  });

  const studentsQuery = useQuery({
    queryKey: ["students-for-allot", activeHostelId],
    queryFn: () =>
      api.get<ListResponse<Student>>("/students", {
        hostel_id: activeHostelId,
        page: 1,
        page_size: 100,
      }),
    enabled: Boolean(activeHostelId && allotBedId),
  });

  const allot = useMutation({
    mutationFn: () => api.post("/allocations", { student_id: studentId, bed_id: allotBedId }),
    onSuccess: () => {
      toast.success("Bed allotted successfully.");
      setAllotBedId(null);
      setStudentId("");
      void qc.invalidateQueries({ queryKey: ["rooms"] });
    },
  });

  const vacate = useMutation({
    mutationFn: (allocId: string) => api.delete(`/allocations/${allocId}`),
    onSuccess: () => {
      toast.success("Bed vacated and freed.");
      setVacateAllocId(null);
      void qc.invalidateQueries({ queryKey: ["rooms"] });
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Rooms & Bed Allotment"
        subtitle="Hostel → floor → room → bed. Each student can hold at most one active bed."
      />

      <div className="flex flex-wrap items-end gap-3">
        {user?.role === "CHIEF_WARDEN" && hostelsQuery.data && (
          <div className="w-44">
            <Label htmlFor="r-hostel">Hostel</Label>
            <Select
              id="r-hostel"
              value={activeHostelId}
              onChange={(e) => setSelectedHostelId(e.target.value)}
            >
              {hostelsQuery.data.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="w-36">
          <Label htmlFor="r-floor">Floor</Label>
          <Select id="r-floor" value={floor} onChange={(e) => setFloor(e.target.value)}>
            <option value="">All floors</option>
            <option value="1">Floor 1</option>
            <option value="2">Floor 2</option>
            <option value="3">Floor 3</option>
          </Select>
        </div>
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-warm-border bg-white px-3 text-sm font-medium">
          <input
            type="checkbox"
            checked={availableOnly}
            onChange={(e) => setAvailableOnly(e.target.checked)}
            className="h-4 w-4 accent-plum"
          />
          Available only
        </label>
      </div>

      {roomsQuery.isLoading && <LoadingState />}
      {roomsQuery.isError && <ErrorState onRetry={() => roomsQuery.refetch()} />}
      {roomsQuery.data && roomsQuery.data.length === 0 && (
        <EmptyState title="No rooms match this filter" />
      )}
      {roomsQuery.data && roomsQuery.data.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {roomsQuery.data.map((room) => (
            <Card key={room.id} className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-plum">Room {room.room_number}</h3>
                  <p className="text-xs text-warm-muted">
                    Floor {room.floor} · {room.capacity}-seater
                  </p>
                </div>
                <BedDouble className="h-5 w-5 text-teal" />
              </div>
              <div className="space-y-2">
                {room.beds.map((bed) => (
                  <div
                    key={bed.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                      bed.occupied
                        ? "border-plum-border bg-plum-soft/60"
                        : "border-teal-border bg-teal-soft/50"
                    }`}
                  >
                    <div>
                      <p className="font-bold">Bed {bed.label}</p>
                      <p className="text-warm-muted">
                        {bed.occupied ? bed.student_name || "Occupied" : "Empty"}
                      </p>
                    </div>
                    {bed.occupied ? (
                      bed.allocation_id ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setVacateAllocId(bed.allocation_id!)}
                        >
                          Vacate
                        </Button>
                      ) : (
                        <Badge variant="plum">Occupied</Badge>
                      )
                    ) : (
                      <Button size="sm" variant="teal" onClick={() => setAllotBedId(bed.id)}>
                        Allot
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      {allotBedId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <Card className="w-full max-w-md p-6">
            <h3 className="text-lg font-bold text-plum">Allot Bed</h3>
            <div className="mt-4">
              <Label htmlFor="allot-student">Select student</Label>
              <Select
                id="allot-student"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
              >
                <option value="">Choose a student...</option>
                {(studentsQuery.data?.items || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.roll_no})
                  </option>
                ))}
              </Select>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAllotBedId(null)}>
                Cancel
              </Button>
              <Button
                disabled={!studentId}
                loading={allot.isPending}
                onClick={() => allot.mutate()}
              >
                Confirm Allotment
              </Button>
            </div>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(vacateAllocId)}
        title="Vacate this bed?"
        description="The student will be unassigned and the bed becomes available."
        confirmLabel="Vacate bed"
        loading={vacate.isPending}
        onCancel={() => setVacateAllocId(null)}
        onConfirm={() => vacateAllocId && vacate.mutate(vacateAllocId)}
      />
    </div>
  );
}
