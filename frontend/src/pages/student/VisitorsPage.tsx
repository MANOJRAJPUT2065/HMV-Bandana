import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ListResponse, Settings, Student, Visit } from "@/lib/types";
import { useAuth } from "@/lib/auth";
import { formatEnum } from "@/lib/utils";
import { formatIstDateTime, todayIstDate, toIstIso } from "@/lib/time";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, Input, Label, Select } from "@/components/ui/form-controls";

const schema = z.object({
  guardian_id: z.coerce.number().int().positive("Choose an approved guardian"),
  visit_date: z.string().min(1, "Choose visit date"),
  expected_time: z.string().min(1, "Choose expected time"),
  purpose: z.string().trim().max(200, "Keep it under 200 characters").optional(),
});

type FormValues = z.infer<typeof schema>;

export function VisitorsPage() {
  const [page, setPage] = useState(1);
  const qc = useQueryClient();
  const { user } = useAuth();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { visit_date: todayIstDate(), expected_time: "14:00" },
  });

  const profileQuery = useQuery({
    queryKey: ["student", user?.id],
    queryFn: () => api.get<Student>(`/students/${user!.id}`),
    enabled: Boolean(user?.id),
  });
  const approvedGuardians = (profileQuery.data?.guardians ?? []).filter((g) => g.approved);

  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: () => api.get<Settings>("/settings", undefined, true),
  });
  const hours = settingsQuery.data?.visiting_hours ?? { start: "10:00", end: "18:00" };

  const query = useQuery({
    queryKey: ["visits", page],
    queryFn: () => api.get<ListResponse<Visit>>("/visits", { page, page_size: 20 }),
  });

  const create = useMutation({
    mutationFn: (v: FormValues) =>
      api.post<Visit>("/visits", {
        guardian_id: v.guardian_id,
        scheduled_at: toIstIso(`${v.visit_date}T${v.expected_time}`),
        purpose: v.purpose ?? "",
      }),
    onSuccess: () => {
      toast.success("Visit request sent to your warden.");
      reset({ visit_date: todayIstDate(), expected_time: "14:00", purpose: "" });
      void qc.invalidateQueries({ queryKey: ["visits"] });
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Visitor Passes"
        subtitle={`Only your approved guardians may visit in the visitor lounge (${hours.start}–${hours.end}).`}
      />

      <Card>
        <CardHeader>
          <CardTitle>Request a Guardian Visit</CardTitle>
          <CardDescription>
            Once approved, share the 6-digit visit code with your guardian for gate verification.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit((v) => create.mutate(v))} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="v-guardian">Approved guardian</Label>
              <Select id="v-guardian" defaultValue="" {...register("guardian_id")}>
                <option value="" disabled>
                  {profileQuery.isLoading
                    ? "Loading guardians…"
                    : approvedGuardians.length === 0
                      ? "No approved guardians on file"
                      : "Select guardian"}
                </option>
                {approvedGuardians.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.relation})
                  </option>
                ))}
              </Select>
              <FieldError message={errors.guardian_id?.message} />
            </div>
            <div>
              <Label htmlFor="v-date">Visit date</Label>
              <Input id="v-date" type="date" {...register("visit_date")} />
              <FieldError message={errors.visit_date?.message} />
            </div>
            <div>
              <Label htmlFor="v-time">Expected time</Label>
              <Input
                id="v-time"
                type="time"
                min={hours.start}
                max={hours.end}
                {...register("expected_time")}
              />
              <FieldError message={errors.expected_time?.message} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="v-purpose">Purpose (optional)</Label>
              <Input id="v-purpose" placeholder="Dropping luggage / family visit" {...register("purpose")} />
            </div>
            <div className="sm:col-span-2">
              <Button
                type="submit"
                loading={create.isPending}
                disabled={approvedGuardians.length === 0}
              >
                Request Visit
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div>
        <h2 className="mb-3 text-lg font-bold">My Visit Requests</h2>
        {query.isLoading && <LoadingState />}
        {query.isError && <ErrorState onRetry={() => query.refetch()} />}
        {query.data && query.data.items.length === 0 && (
          <EmptyState title="No visit requests yet" />
        )}
        {query.data && query.data.items.length > 0 && (
          <div className="space-y-3">
            {query.data.items.map((v) => (
              <Card key={v.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusVariant(v.status)}>{formatEnum(v.status)}</Badge>
                    <span className="font-bold">{v.guardian.name}</span>
                    <span className="text-warm-muted">({v.guardian.relation})</span>
                  </div>
                  <p className="mt-1 text-xs text-warm-muted">
                    {formatIstDateTime(v.scheduled_at)}
                  </p>
                  {v.note && (
                    <p className="mt-1 text-xs text-red-700">Note: {v.note}</p>
                  )}
                </div>
                {v.visit_code && (v.status === "APPROVED" || v.status === "CHECKED_IN") && (
                  <div className="rounded-xl border border-teal-border bg-teal-soft px-4 py-2 text-center">
                    <p className="text-[10px] font-bold uppercase text-teal-hover">Visit Code</p>
                    <p className="text-xl font-extrabold tracking-widest text-plum">
                      {v.visit_code}
                    </p>
                  </div>
                )}
              </Card>
            ))}
            <Pagination
              page={query.data.page}
              pageSize={query.data.page_size}
              total={query.data.total}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>
    </div>
  );
}
