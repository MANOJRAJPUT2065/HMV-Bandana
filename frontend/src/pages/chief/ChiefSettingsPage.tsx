import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type {
  ConfidentialReport,
  EmergencyContact,
  Hostel,
  Id,
  ListResponse,
  ReportStatus,
  Settings,
  SlotHours,
} from "@/lib/types";
import { formatIstDateTime } from "@/lib/time";
import { formatEnum } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-controls";

type SettingsForm = Omit<Settings, "hostels"> & { curfews: Record<Id, string> };

function toForm(s: Settings): SettingsForm {
  return {
    visiting_hours: { ...s.visiting_hours },
    gym: { ...s.gym },
    doctor_hours: { ...s.doctor_hours },
    counselling_hours: { ...s.counselling_hours },
    curfews: Object.fromEntries(s.hostels.map((h) => [h.hostel_id, h.curfew_time])),
  };
}

export function ChiefSettingsPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState<SettingsForm | null>(null);

  const query = useQuery({
    queryKey: ["settings"],
    queryFn: () => api.get<Settings>("/settings"),
  });

  useEffect(() => {
    if (query.data) setForm(toForm(query.data));
  }, [query.data]);

  const save = useMutation({
    mutationFn: (f: SettingsForm) =>
      api.patch<Settings>("/settings", {
        visiting_hours: f.visiting_hours,
        gym: { capacity: Number(f.gym.capacity), trainer_name: f.gym.trainer_name.trim() },
        doctor_hours: { ...f.doctor_hours, slot_minutes: Number(f.doctor_hours.slot_minutes) },
        counselling_hours: {
          ...f.counselling_hours,
          slot_minutes: Number(f.counselling_hours.slot_minutes),
        },
        hostels: Object.entries(f.curfews).map(([hostel_id, curfew_time]) => ({
          hostel_id: Number(hostel_id),
          curfew_time,
        })),
      }),
    onSuccess: (s) => {
      toast.success("Hostel settings updated.");
      qc.setQueryData(["settings"], s);
      void qc.invalidateQueries({ queryKey: ["hostels"] });
    },
  });

  const setHours = (
    key: "doctor_hours" | "counselling_hours",
    patch: Partial<SlotHours>,
  ) => setForm((f) => (f ? { ...f, [key]: { ...f[key], ...patch } } : f));

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader
        title="Hostel Settings"
        subtitle="Curfew, visitor lounge hours, gym, doctor and counselling hours."
      />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && form && (
        <Card>
          <CardHeader>
            <CardTitle>Global &amp; Curfew Defaults</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {query.data.hostels.map((h) => (
              <div key={h.hostel_id}>
                <Label htmlFor={`s-curfew-${h.hostel_id}`}>{h.name} curfew</Label>
                <Input
                  id={`s-curfew-${h.hostel_id}`}
                  type="time"
                  value={form.curfews[h.hostel_id] ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, curfews: { ...form.curfews, [h.hostel_id]: e.target.value } })
                  }
                />
              </div>
            ))}
            <div>
              <Label htmlFor="s-gym">Gym capacity per slot</Label>
              <Input
                id="s-gym"
                type="number"
                min={1}
                max={100}
                value={form.gym.capacity}
                onChange={(e) =>
                  setForm({ ...form, gym: { ...form.gym, capacity: Number(e.target.value) } })
                }
              />
            </div>
            <div>
              <Label htmlFor="s-trainer">Gym trainer</Label>
              <Input
                id="s-trainer"
                value={form.gym.trainer_name}
                onChange={(e) =>
                  setForm({ ...form, gym: { ...form.gym, trainer_name: e.target.value } })
                }
              />
            </div>
            <div>
              <Label htmlFor="s-vs">Visitor hours start</Label>
              <Input
                id="s-vs"
                type="time"
                value={form.visiting_hours.start}
                onChange={(e) =>
                  setForm({ ...form, visiting_hours: { ...form.visiting_hours, start: e.target.value } })
                }
              />
            </div>
            <div>
              <Label htmlFor="s-ve">Visitor hours end</Label>
              <Input
                id="s-ve"
                type="time"
                value={form.visiting_hours.end}
                onChange={(e) =>
                  setForm({ ...form, visiting_hours: { ...form.visiting_hours, end: e.target.value } })
                }
              />
            </div>
            {(
              [
                ["doctor_hours", "Doctor"],
                ["counselling_hours", "Counselling"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="grid grid-cols-3 gap-2 sm:col-span-2">
                <div>
                  <Label htmlFor={`s-${key}-start`}>{label} from</Label>
                  <Input
                    id={`s-${key}-start`}
                    type="time"
                    value={form[key].start}
                    onChange={(e) => setHours(key, { start: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor={`s-${key}-end`}>{label} until</Label>
                  <Input
                    id={`s-${key}-end`}
                    type="time"
                    value={form[key].end}
                    onChange={(e) => setHours(key, { end: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor={`s-${key}-slot`}>Slot (min)</Label>
                  <Input
                    id={`s-${key}-slot`}
                    type="number"
                    min={10}
                    max={120}
                    value={form[key].slot_minutes}
                    onChange={(e) => setHours(key, { slot_minutes: Number(e.target.value) })}
                  />
                </div>
              </div>
            ))}
            <div className="sm:col-span-2">
              <Button
                loading={save.isPending}
                disabled={form.gym.trainer_name.trim().length < 2}
                onClick={() => save.mutate(form)}
              >
                Save Settings
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <EmergencyContactsEditor />
    </div>
  );
}

const EMPTY_CONTACT = { name: "", label: "", phone: "", hostel_id: "", sort_order: "0" };

function EmergencyContactsEditor() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState(EMPTY_CONTACT);

  const contactsQuery = useQuery({
    queryKey: ["emergency-contacts"],
    queryFn: () => api.get<EmergencyContact[]>("/emergency-contacts"),
  });
  const hostelsQuery = useQuery({
    queryKey: ["hostels"],
    queryFn: () => api.get<Hostel[]>("/hostels"),
  });
  const hostelName = (id: Id | null) =>
    id === null ? "All hostels" : hostelsQuery.data?.find((h) => h.id === id)?.name ?? `Hostel ${id}`;

  const invalidate = () => void qc.invalidateQueries({ queryKey: ["emergency-contacts"] });

  const create = useMutation({
    mutationFn: () =>
      api.post<EmergencyContact>("/emergency-contacts", {
        name: draft.name.trim(),
        label: draft.label.trim(),
        phone: draft.phone.trim(),
        hostel_id: draft.hostel_id ? Number(draft.hostel_id) : null,
        sort_order: Number(draft.sort_order) || 0,
      }),
    onSuccess: () => {
      toast.success("Contact added.");
      setDraft(EMPTY_CONTACT);
      invalidate();
    },
  });

  const reorder = useMutation({
    mutationFn: (p: { id: Id; sort_order: number }) =>
      api.patch<EmergencyContact>(`/emergency-contacts/${p.id}`, { sort_order: p.sort_order }),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: Id) => api.delete<void>(`/emergency-contacts/${id}`),
    onSuccess: () => {
      toast.success("Contact removed.");
      invalidate();
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Emergency Contacts</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {contactsQuery.isError && <ErrorState onRetry={() => contactsQuery.refetch()} />}
        <div className="space-y-2">
          {(contactsQuery.data || []).map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warm-border p-2.5 text-sm"
            >
              <div>
                <p className="font-bold">
                  {c.name} <span className="text-xs font-normal text-warm-muted">· {c.label}</span>
                </p>
                <p className="text-xs text-warm-muted">
                  {c.phone} · {hostelName(c.hostel_id)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Input
                  aria-label="Sort order"
                  type="number"
                  className="w-20"
                  defaultValue={c.sort_order}
                  onBlur={(e) => {
                    const v = Number(e.target.value);
                    if (v !== c.sort_order) reorder.mutate({ id: c.id, sort_order: v });
                  }}
                />
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete ${c.name}`}
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm(`Remove ${c.name}? This cannot be undone.`)) remove.mutate(c.id);
                  }}
                >
                  <Trash2 className="h-4 w-4 text-red-700" />
                </Button>
              </div>
            </div>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="ec-name">Name</Label>
            <Input id="ec-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="ec-label">Label</Label>
            <Input
              id="ec-label"
              placeholder="e.g. Ambulance"
              value={draft.label}
              onChange={(e) => setDraft({ ...draft, label: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="ec-phone">Phone</Label>
            <Input
              id="ec-phone"
              type="tel"
              value={draft.phone}
              onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="ec-hostel">Hostel</Label>
            <Select
              id="ec-hostel"
              value={draft.hostel_id}
              onChange={(e) => setDraft({ ...draft, hostel_id: e.target.value })}
            >
              <option value="">All hostels</option>
              {(hostelsQuery.data || []).map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="ec-sort">Sort order</Label>
            <Input
              id="ec-sort"
              type="number"
              value={draft.sort_order}
              onChange={(e) => setDraft({ ...draft, sort_order: e.target.value })}
            />
          </div>
          <div className="flex items-end">
            <Button
              className="w-full"
              disabled={!draft.name.trim() || !draft.label.trim() || !draft.phone.trim()}
              loading={create.isPending}
              onClick={() => create.mutate()}
            >
              Add Contact
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

const REPORT_STATUSES: ReportStatus[] = ["OPEN", "IN_REVIEW", "CLOSED"];

export function ChiefReportsPage() {
  const [statusFilter, setStatusFilter] = useState<ReportStatus | "">("");
  const query = useQuery({
    queryKey: ["confidential-reports", statusFilter],
    queryFn: () =>
      api.get<ListResponse<ConfidentialReport>>("/reports", {
        status: statusFilter || undefined,
        page: 1,
        page_size: 30,
      }),
  });

  return (
    <div>
      <PageHeader
        title="Confidential Reports"
        subtitle="Visible exclusively to the Chief Warden. Never shared with wardens or staff."
        action={
          <Select
            className="w-40"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ReportStatus | "")}
          >
            <option value="">All statuses</option>
            {REPORT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {formatEnum(s)}
              </option>
            ))}
          </Select>
        }
      />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && (
        <EmptyState title="No confidential reports" />
      )}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-3">
          {query.data.items.map((r) => (
            <ReportCard key={r.id} report={r} />
          ))}
        </div>
      )}
    </div>
  );
}

function ReportCard({ report: r }: { report: ConfidentialReport }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<ReportStatus>(r.status);
  const [note, setNote] = useState(r.chief_note ?? "");

  const update = useMutation({
    mutationFn: () =>
      api.patch<ConfidentialReport>(`/reports/${r.id}`, { status, note: note.trim() || null }),
    onSuccess: () => {
      toast.success("Report updated.");
      void qc.invalidateQueries({ queryKey: ["confidential-reports"] });
    },
  });

  const dirty = status !== r.status || note.trim() !== (r.chief_note ?? "");

  return (
    <Card className="border-plum-border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Lock className="h-4 w-4 text-plum" />
        <Badge variant="danger">{formatEnum(r.category)}</Badge>
        <Badge variant={statusVariant(r.status)}>{formatEnum(r.status)}</Badge>
        {r.anonymous || !r.student ? (
          <Badge variant="muted">Anonymous</Badge>
        ) : (
          <Badge variant="plum">
            {r.student.full_name}
            {r.student.roll_no ? ` (${r.student.roll_no})` : ""}
          </Badge>
        )}
        {r.student?.hostel_name && <Badge variant="teal">{r.student.hostel_name}</Badge>}
        <span className="text-xs text-warm-muted">{formatIstDateTime(r.created_at)}</span>
      </div>
      <p className="mt-2 whitespace-pre-line text-sm">{r.description}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
        <div>
          <Label htmlFor={`r-status-${r.id}`}>Status</Label>
          <Select
            id={`r-status-${r.id}`}
            value={status}
            onChange={(e) => setStatus(e.target.value as ReportStatus)}
          >
            {REPORT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {formatEnum(s)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor={`r-note-${r.id}`}>Private note</Label>
          <Textarea
            id={`r-note-${r.id}`}
            rows={1}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <Button size="sm" disabled={!dirty} loading={update.isPending} onClick={() => update.mutate()}>
          Save
        </Button>
      </div>
    </Card>
  );
}
