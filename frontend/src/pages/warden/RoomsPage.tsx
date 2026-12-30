import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BedDouble } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Hostel, ListResponse, Room, RoomChangeRequest, Student, UserBrief } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-controls";
import { ConfirmDialog } from "@/components/ConfirmDialog";

interface FreeBed {
  id: number;
  label: string;
}

export function RoomsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selectedHostelId, setSelectedHostelId] = useState<number | null>(user?.hostel_id ?? null);
  const [floor, setFloor] = useState<string>("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [allotBedId, setAllotBedId] = useState<number | null>(null);
  const [studentId, setStudentId] = useState("");
  const [vacateAllocId, setVacateAllocId] = useState<number | null>(null);
  const [transfer, setTransfer] = useState<{ allocationId: number; student: UserBrief } | null>(
    null,
  );
  const [transferBedId, setTransferBedId] = useState("");
  const [decideReq, setDecideReq] = useState<RoomChangeRequest | null>(null);
  const [decideBedId, setDecideBedId] = useState("");
  const [decideNote, setDecideNote] = useState("");

  const hostelsQuery = useQuery({
    queryKey: ["hostels"],
    queryFn: () => api.get<Hostel[]>("/hostels"),
  });

  const activeHostelId = selectedHostelId ?? user?.hostel_id ?? hostelsQuery.data?.[0]?.id ?? null;
  const activeHostel = hostelsQuery.data?.find((h) => h.id === activeHostelId);
  const floorCount = activeHostel?.floors ?? 3;

  const roomsQuery = useQuery({
    queryKey: ["rooms", activeHostelId, floor, availableOnly],
    queryFn: () =>
      api.get<Room[]>(`/hostels/${activeHostelId}/rooms`, {
        floor: floor ? Number(floor) : undefined,
        available: availableOnly ? true : undefined,
      }),
    enabled: activeHostelId !== null,
  });

  /** All free beds of the hostel — targets for transfer and room-change approval. */
  const freeRoomsQuery = useQuery({
    queryKey: ["rooms", activeHostelId, "free"],
    queryFn: () => api.get<Room[]>(`/hostels/${activeHostelId}/rooms`, { available: true }),
    enabled: activeHostelId !== null && (transfer !== null || decideReq !== null),
  });

  const freeBeds = useMemo<FreeBed[]>(
    () =>
      (freeRoomsQuery.data || []).flatMap((r) =>
        r.beds
          .filter((b) => !b.occupied)
          .map((b) => ({ id: b.id, label: `Room ${r.number} · Bed ${b.label} (Floor ${r.floor})` })),
      ),
    [freeRoomsQuery.data],
  );

  // Students without a bed: GET /students and keep those with room === null.
  const studentsQuery = useQuery({
    queryKey: ["students-for-allot", activeHostelId],
    queryFn: () =>
      api.get<ListResponse<Student>>("/students", {
        hostel_id: user?.role === "CHIEF_WARDEN" ? activeHostelId : undefined,
        page: 1,
        page_size: 100,
      }),
    enabled: activeHostelId !== null && allotBedId !== null,
  });
  const unallotted = (studentsQuery.data?.items || []).filter((s) => s.room === null && s.is_active);

  const requestsQuery = useQuery({
    queryKey: ["room-change-requests", "PENDING"],
    queryFn: () =>
      api.get<ListResponse<RoomChangeRequest>>("/room-change-requests", {
        status: "PENDING",
        page: 1,
        page_size: 50,
      }),
  });

  const invalidateRooms = () => {
    void qc.invalidateQueries({ queryKey: ["rooms"] });
    void qc.invalidateQueries({ queryKey: ["students-for-allot"] });
    void qc.invalidateQueries({ queryKey: ["hostels"] });
  };

  const allot = useMutation({
    mutationFn: () =>
      api.post("/allocations", { student_id: Number(studentId), bed_id: allotBedId }),
    onSuccess: () => {
      toast.success("Bed allotted successfully.");
      setAllotBedId(null);
      setStudentId("");
      invalidateRooms();
    },
  });

  const vacate = useMutation({
    mutationFn: (allocId: number) => api.delete(`/allocations/${allocId}`),
    onSuccess: () => {
      toast.success("Bed vacated and freed.");
      setVacateAllocId(null);
      invalidateRooms();
    },
  });

  const doTransfer = useMutation({
    mutationFn: (p: { allocationId: number; bedId: number }) =>
      api.post(`/allocations/${p.allocationId}/transfer`, { bed_id: p.bedId }),
    onSuccess: () => {
      toast.success("Student moved to the new bed.");
      setTransfer(null);
      setTransferBedId("");
      invalidateRooms();
    },
  });

  const decide = useMutation({
    mutationFn: (p: { id: number; decision: "APPROVE" | "REJECT"; bedId?: number; note: string }) =>
      api.patch(`/room-change-requests/${p.id}`, {
        decision: p.decision,
        note: p.note.trim() || null,
        bed_id: p.decision === "APPROVE" ? p.bedId : null,
      }),
    onSuccess: (_d, vars) => {
      toast.success(vars.decision === "APPROVE" ? "Room change approved." : "Room change rejected.");
      setDecideReq(null);
      setDecideBedId("");
      setDecideNote("");
      void qc.invalidateQueries({ queryKey: ["room-change-requests"] });
      invalidateRooms();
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
              value={activeHostelId ?? ""}
              onChange={(e) => setSelectedHostelId(Number(e.target.value))}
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
            {Array.from({ length: floorCount }, (_, i) => i + 1).map((f) => (
              <option key={f} value={f}>
                Floor {f}
              </option>
            ))}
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

      {requestsQuery.data && requestsQuery.data.items.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Room Change Requests ({requestsQuery.data.total})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {requestsQuery.data.items.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warm-border p-3 text-sm"
              >
                <div>
                  <p className="font-bold">
                    {r.student.full_name}
                    {r.student.roll_no ? ` (${r.student.roll_no})` : ""}
                  </p>
                  <p className="text-xs text-warm-muted">
                    {r.reason}
                    {r.preferred_room ? ` · Prefers ${r.preferred_room}` : ""} ·{" "}
                    {formatDateTime(r.created_at)}
                  </p>
                </div>
                <Button size="sm" variant="soft" onClick={() => setDecideReq(r)}>
                  Review
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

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
                  <h3 className="font-bold text-plum">Room {room.number}</h3>
                  <p className="text-xs text-warm-muted">
                    Floor {room.floor} · {room.capacity}-seater · {room.available} free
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
                        {bed.occupied ? bed.student?.full_name || "Occupied" : "Empty"}
                      </p>
                    </div>
                    {bed.occupied ? (
                      bed.allocation_id !== null ? (
                        <div className="flex gap-1.5">
                          {bed.student && (
                            <Button
                              size="sm"
                              variant="soft"
                              onClick={() =>
                                setTransfer({
                                  allocationId: bed.allocation_id as number,
                                  student: bed.student as UserBrief,
                                })
                              }
                            >
                              Transfer
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setVacateAllocId(bed.allocation_id)}
                          >
                            Vacate
                          </Button>
                        </div>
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

      {allotBedId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <Card className="w-full max-w-md p-6">
            <h3 className="text-lg font-bold text-plum">Allot Bed</h3>
            <div className="mt-4">
              <Label htmlFor="allot-student">Select student (without a bed)</Label>
              <Select
                id="allot-student"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
              >
                <option value="">
                  {studentsQuery.isLoading
                    ? "Loading students..."
                    : unallotted.length === 0
                      ? "No students without a bed"
                      : "Choose a student..."}
                </option>
                {unallotted.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name}
                    {s.roll_no ? ` (${s.roll_no})` : ""}
                  </option>
                ))}
              </Select>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setAllotBedId(null);
                  setStudentId("");
                }}
              >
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

      {transfer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <Card className="w-full max-w-md p-6">
            <h3 className="text-lg font-bold text-plum">Transfer {transfer.student.full_name}</h3>
            <div className="mt-4">
              <Label htmlFor="transfer-bed">Move to free bed</Label>
              <Select
                id="transfer-bed"
                value={transferBedId}
                onChange={(e) => setTransferBedId(e.target.value)}
              >
                <option value="">
                  {freeRoomsQuery.isLoading ? "Loading free beds..." : "Choose a bed..."}
                </option>
                {freeBeds.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setTransfer(null);
                  setTransferBedId("");
                }}
              >
                Cancel
              </Button>
              <Button
                disabled={!transferBedId}
                loading={doTransfer.isPending}
                onClick={() =>
                  doTransfer.mutate({
                    allocationId: transfer.allocationId,
                    bedId: Number(transferBedId),
                  })
                }
              >
                Confirm Transfer
              </Button>
            </div>
          </Card>
        </div>
      )}

      {decideReq && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <Card className="w-full max-w-md p-6">
            <h3 className="text-lg font-bold text-plum">
              Room change: {decideReq.student.full_name}
            </h3>
            <p className="mt-1 text-sm text-warm-muted">{decideReq.reason}</p>
            <div className="mt-4 space-y-3">
              <div>
                <Label htmlFor="decide-bed">New bed (required to approve)</Label>
                <Select
                  id="decide-bed"
                  value={decideBedId}
                  onChange={(e) => setDecideBedId(e.target.value)}
                >
                  <option value="">
                    {freeRoomsQuery.isLoading ? "Loading free beds..." : "Choose a bed..."}
                  </option>
                  {freeBeds.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="decide-note">Note (optional)</Label>
                <Input
                  id="decide-note"
                  value={decideNote}
                  onChange={(e) => setDecideNote(e.target.value)}
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setDecideReq(null);
                  setDecideBedId("");
                  setDecideNote("");
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={decide.isPending}
                onClick={() =>
                  decide.mutate({ id: decideReq.id, decision: "REJECT", note: decideNote })
                }
              >
                Reject
              </Button>
              <Button
                variant="teal"
                disabled={!decideBedId}
                loading={decide.isPending}
                onClick={() =>
                  decide.mutate({
                    id: decideReq.id,
                    decision: "APPROVE",
                    bedId: Number(decideBedId),
                    note: decideNote,
                  })
                }
              >
                Approve
              </Button>
            </div>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={vacateAllocId !== null}
        title="Vacate this bed?"
        description="The student will be unassigned and the bed becomes available."
        confirmLabel="Vacate bed"
        loading={vacate.isPending}
        onCancel={() => setVacateAllocId(null)}
        onConfirm={() => vacateAllocId !== null && vacate.mutate(vacateAllocId)}
      />
    </div>
  );
}
