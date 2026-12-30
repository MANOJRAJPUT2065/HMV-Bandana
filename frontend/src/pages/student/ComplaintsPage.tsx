import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { Complaint, ComplaintCategory, ListResponse } from "@/lib/types";
import { formatDateTime, formatEnum } from "@/lib/utils";
import { compressPhotoIfNeeded, validatePhoto } from "@/lib/image";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/form-controls";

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

const schema = z.object({
  category: z.enum([
    "ELECTRICAL",
    "PLUMBING",
    "CLEANING",
    "INTERNET",
    "FURNITURE",
    "PEST",
    "WATER",
    "SAFETY",
  ]),
  description: z.string().trim().min(5, "Describe the issue briefly"),
});

type FormValues = z.infer<typeof schema>;

export function ComplaintsPage() {
  const [page, setPage] = useState(1);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const qc = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { category: "ELECTRICAL" },
  });
  const cat = watch("category");

  const query = useQuery({
    queryKey: ["complaints", page],
    queryFn: () => api.get<ListResponse<Complaint>>("/complaints", { page, page_size: 20 }),
  });

  const submitMutation = useMutation({
    mutationFn: async (v: FormValues) => {
      const fd = new FormData();
      fd.append("category", v.category);
      fd.append("description", v.description);
      if (photo) fd.append("photo", photo);
      return api.upload<Complaint>("/complaints", fd);
    },
    onSuccess: () => {
      toast.success("Complaint submitted.");
      reset({ category: "ELECTRICAL", description: "" });
      setPhoto(null);
      setPhotoError(null);
      void qc.invalidateQueries({ queryKey: ["complaints"] });
    },
  });

  const reopenMutation = useMutation({
    mutationFn: (id: number) => api.post<Complaint>(`/complaints/${id}/reopen`),
    onSuccess: () => {
      toast.success("Complaint reopened.");
      void qc.invalidateQueries({ queryKey: ["complaints"] });
    },
  });

  const handleFile = async (file?: File | null) => {
    if (!file) {
      setPhoto(null);
      setPhotoError(null);
      return;
    }
    const processed = await compressPhotoIfNeeded(file);
    const err = validatePhoto(processed);
    if (err) {
      setPhotoError(err);
      setPhoto(null);
      return;
    }
    setPhotoError(null);
    setPhoto(processed);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Complaints & Maintenance"
        subtitle="WATER and SAFETY issues are automatically flagged HIGH priority."
      />

      <Card>
        <CardHeader>
          <CardTitle>Raise a Complaint</CardTitle>
          <CardDescription>
            {cat === "WATER" || cat === "SAFETY"
              ? "This category is treated as HIGH priority."
              : "Attach an optional JPG/PNG photo (max 2 MB) to help maintenance."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit((v) => submitMutation.mutate(v))} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="c-cat">Category</Label>
                <Select id="c-cat" {...register("category")}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {formatEnum(c)}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="c-photo">Photo (optional, JPG/PNG ≤ 2 MB)</Label>
                <Input
                  id="c-photo"
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={(e) => handleFile(e.target.files?.[0])}
                />
                <FieldError message={photoError || undefined} />
              </div>
            </div>
            <div>
              <Label htmlFor="c-desc">Description</Label>
              <Textarea
                id="c-desc"
                placeholder="Tell us the room area and exact problem..."
                {...register("description")}
              />
              <FieldError message={errors.description?.message} />
            </div>
            <Button type="submit" loading={submitMutation.isPending}>
              Submit Complaint
            </Button>
          </form>
        </CardContent>
      </Card>

      <div>
        <h2 className="mb-3 text-lg font-bold">My Complaints</h2>
        {query.isLoading && <LoadingState />}
        {query.isError && <ErrorState onRetry={() => query.refetch()} />}
        {query.data && query.data.items.length === 0 && (
          <EmptyState title="No complaints raised" />
        )}
        {query.data && query.data.items.length > 0 && (
          <div className="space-y-3">
            {query.data.items.map((c) => {
              const canReopen =
                c.status === "RESOLVED" &&
                (!c.resolved_at ||
                  Date.now() - new Date(c.resolved_at).getTime() <= 48 * 3600 * 1000);
              return (
                <Card key={c.id} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={statusVariant(c.status)}>{formatEnum(c.status)}</Badge>
                        <Badge variant={statusVariant(c.priority)}>{c.priority}</Badge>
                        <Badge variant="plum">{formatEnum(c.category)}</Badge>
                        {c.is_overdue && <Badge variant="danger">Overdue (&gt;48h)</Badge>}
                        {c.has_photo && <Badge variant="muted">Photo attached</Badge>}
                      </div>
                      <p className="font-medium">{c.description}</p>
                      <p className="text-xs text-warm-muted">{formatDateTime(c.created_at)}</p>
                      {c.note && (
                        <p className="text-xs text-teal-hover">Update: {c.note}</p>
                      )}
                    </div>
                    {canReopen && (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={reopenMutation.isPending}
                        onClick={() => reopenMutation.mutate(c.id)}
                      >
                        <RotateCcw className="h-4 w-4" />
                        Reopen
                      </Button>
                    )}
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
    </div>
  );
}
