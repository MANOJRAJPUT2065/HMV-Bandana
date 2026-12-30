import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ListResponse, Visit } from "@/lib/types";
import { formatDate, formatEnum, todayIst } from "@/lib/utils";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/form-controls";

const schema = z.object({
  guardian_name: z.string().trim().min(2, "Enter guardian name"),
  relation: z.string().trim().min(2, "Enter relation"),
  visit_date: z.string().min(1, "Choose visit date"),
  expected_time: z.string().optional(),
  purpose: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

export function VisitorsPage() {
  const [page, setPage] = useState(1);
  const qc = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { visit_date: todayIst(), expected_time: "14:00" },
  });

  const query = useQuery({
    queryKey: ["visits", page],
    queryFn: () => api.get<ListResponse<Visit>>("/visits", { page, page_size: 20 }),
  });

  const create = useMutation({
    mutationFn: (v: FormValues) => api.post<Visit>("/visits", v),
    onSuccess: () => {
      toast.success("Visit request sent to your warden.");
      reset({ guardian_name: "", relation: "", visit_date: todayIst(), expected_time: "14:00", purpose: "" });
      void qc.invalidateQueries({ queryKey: ["visits"] });
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Visitor Passes"
        subtitle="Only your 2 approved guardians may visit in the visitor lounge (10:00–18:00)."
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
            <div>
              <Label htmlFor="v-name">Approved guardian name</Label>
              <Input id="v-name" placeholder="Guardian full name" {...register("guardian_name")} />
              <FieldError message={errors.guardian_name?.message} />
            </div>
            <div>
              <Label htmlFor="v-rel">Relation</Label>
              <Input id="v-rel" placeholder="Mother / Father" {...register("relation")} />
              <FieldError message={errors.relation?.message} />
            </div>
            <div>
              <Label htmlFor="v-date">Visit date</Label>
              <Input id="v-date" type="date" {...register("visit_date")} />
              <FieldError message={errors.visit_date?.message} />
            </div>
            <div>
              <Label htmlFor="v-time">Expected time</Label>
              <Input id="v-time" type="time" {...register("expected_time")} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="v-purpose">Purpose (optional)</Label>
              <Input id="v-purpose" placeholder="Dropping luggage / family visit" {...register("purpose")} />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" loading={create.isPending}>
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
                    <span className="font-bold">{v.guardian_name}</span>
                    <span className="text-warm-muted">({v.relation})</span>
                  </div>
                  <p className="mt-1 text-xs text-warm-muted">
                    {formatDate(v.visit_date)}
                    {v.expected_time ? ` · ${v.expected_time}` : ""}
                  </p>
                  {v.refusal_reason && (
                    <p className="mt-1 text-xs text-red-700">Note: {v.refusal_reason}</p>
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
