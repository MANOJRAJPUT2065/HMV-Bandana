import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type {
  Complaint,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  ListResponse,
  UserBrief,
} from "@/lib/types";
import { formatDateTime, formatEnum } from "@/lib/utils";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form-controls";

const CATEGORIES: ComplaintCategory[] = [
  "ELECTRICAL",
  "PLUMBING",
  "CLEANING",
  "INTERNET",
  "FURNITURE",
  "PEST",
  "WATER",
  "SAFETY",
];

/** Server-side transition rules (INVALID_TRANSITION otherwise). */
const NEXT_STATUS: Record<ComplaintStatus, ComplaintStatus[]> = {
  OPEN: ["IN_PROGRESS", "RESOLVED", "CLOSED"],
  IN_PROGRESS: ["RESOLVED"],
  REOPENED: ["IN_PROGRESS", "RESOLVED"],
  RESOLVED: ["CLOSED"],
  CLOSED: [],
};

interface ComplaintPatch {
  id: number;
  status?: ComplaintStatus;
  assigned_to?: number;
  priority?: ComplaintPriority;
  note?: string;
}

/** photo_url needs the Bearer token, so fetch it and open it as a blob URL. */
async function openComplaintPhoto(photoUrl: string) {
  try {
    const blobUrl = URL.createObjectURL(await api.blob(photoUrl));
    window.open(blobUrl, "_blank", "noopener");
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  } catch {
    toast.error("Could not load the photo. Please retry.");
  }
}

export function ComplaintsBoardPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"" | ComplaintStatus>("");
  const [category, setCategory] = useState<"" | ComplaintCategory>("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const qc = useQueryClient();
  const { user } = useAuth();
  // Wardens/chief manage everything; MAINTENANCE staff only move their own jobs and add notes.
  const isManager = user?.role === "WARDEN" || user?.role === "CHIEF_WARDEN";

  const query = useQuery({
    queryKey: ["complaints", "board", status, category, overdueOnly, page],
    queryFn: () =>
      api.get<ListResponse<Complaint>>("/complaints", {
        status: status || undefined,
        category: category || undefined,
        overdue: overdueOnly ? true : undefined,
        page,
        page_size: 20,
      }),
  });

  const staff = useQuery({
    queryKey: ["staff", "MAINTENANCE"],
    queryFn: () => api.get<UserBrief[]>("/staff", { facility: "MAINTENANCE" }, true),
    staleTime: 5 * 60_000,
    enabled: isManager,
  });

  const update = useMutation({
    mutationFn: ({ id, ...body }: ComplaintPatch) => api.patch<Complaint>(`/complaints/${id}`, body),
    onSuccess: (_data, vars) => {
      toast.success("Complaint updated.");
      if (vars.note !== undefined) {
        setNotes((p) => {
          const next = { ...p };
          delete next[vars.id];
          return next;
        });
      }
      void qc.invalidateQueries({ queryKey: ["complaints"] });
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Complaints Board"
        subtitle="Track, assign maintenance, and resolve issues within 48 hours."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              className="w-40"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as "" | ComplaintStatus);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="OPEN">Open</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="REOPENED">Reopened</option>
              <option value="RESOLVED">Resolved</option>
              <option value="CLOSED">Closed</option>
            </Select>
            <Select
              className="w-40"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as "" | ComplaintCategory);
                setPage(1);
              }}
            >
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {formatEnum(c)}
                </option>
              ))}
            </Select>
            <label className="flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => {
                  setOverdueOnly(e.target.checked);
                  setPage(1);
                }}
              />
              Overdue only
            </label>
          </div>
        }
      />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && <EmptyState title="No complaints" />}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-3">
          {query.data.items.map((c) => {
            const nextStatuses = NEXT_STATUS[c.status].filter((s) => isManager || s !== "CLOSED");
            return (
              <Card key={c.id} className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={statusVariant(c.status)}>{formatEnum(c.status)}</Badge>
                      <Badge variant={statusVariant(c.priority)}>{c.priority}</Badge>
                      <Badge variant="plum">{formatEnum(c.category)}</Badge>
                      {c.is_overdue && <Badge variant="danger">Overdue</Badge>}
                      {c.assignee && <Badge variant="muted">Assigned: {c.assignee.full_name}</Badge>}
                    </div>
                    <p className="mt-1.5 font-medium">{c.description}</p>
                    <p className="text-xs text-warm-muted">
                      {c.student.full_name}
                      {c.student.roll_no ? ` (${c.student.roll_no})` : ""} ·{" "}
                      {formatDateTime(c.created_at)}
                    </p>
                    {c.note && <p className="mt-1 text-xs text-warm-muted">Note: {c.note}</p>}
                    {c.has_photo && c.photo_url && (
                      <Button
                        size="sm"
                        variant="soft"
                        className="mt-2"
                        onClick={() => void openComplaintPhoto(c.photo_url as string)}
                      >
                        View photo
                      </Button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isManager && (
                    <>
                    <Select
                      className="w-32"
                      aria-label="Priority"
                      value={c.priority}
                      disabled={c.status === "CLOSED"}
                      onChange={(e) =>
                        update.mutate({ id: c.id, priority: e.target.value as ComplaintPriority })
                      }
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                    </Select>
                    <Select
                      className="w-44"
                      aria-label="Assign to"
                      value={c.assigned_to ?? ""}
                      disabled={c.status === "CLOSED" || !staff.data}
                      onChange={(e) => {
                        if (!e.target.value) return;
                        update.mutate({ id: c.id, assigned_to: Number(e.target.value) });
                      }}
                    >
                      <option value="">
                        {staff.isError ? "Staff list unavailable" : "Assign maintenance…"}
                      </option>
                      {staff.data?.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.full_name}
                        </option>
                      ))}
                    </Select>
                    </>
                    )}
                    <Select
                      className="w-40"
                      aria-label="Status"
                      value={c.status}
                      disabled={nextStatuses.length === 0}
                      onChange={(e) =>
                        update.mutate({
                          id: c.id,
                          status: e.target.value as ComplaintStatus,
                          ...(notes[c.id]?.trim() ? { note: notes[c.id].trim() } : {}),
                        })
                      }
                    >
                      <option value={c.status}>{formatEnum(c.status)}</option>
                      {nextStatuses.map((s) => (
                        <option key={s} value={s}>
                          {formatEnum(s)}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Input
                    placeholder="Add resolution / maintenance note..."
                    className="max-w-md"
                    maxLength={1000}
                    value={notes[c.id] ?? c.note ?? ""}
                    onChange={(e) => setNotes((p) => ({ ...p, [c.id]: e.target.value }))}
                  />
                  <Button
                    size="sm"
                    variant="teal"
                    loading={update.isPending}
                    disabled={notes[c.id] === undefined}
                    onClick={() => update.mutate({ id: c.id, note: notes[c.id] ?? "" })}
                  >
                    Save note
                  </Button>
                </div>
              </Card>
            );
          })}
          <Pagination
            page={query.data.page}
            pageSize={query.data.page_size}
            total={query.data.total}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
