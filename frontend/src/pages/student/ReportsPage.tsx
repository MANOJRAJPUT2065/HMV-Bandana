import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/StateViews";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, Label, Select, Textarea } from "@/components/ui/form-controls";

const schema = z.object({
  category: z.enum(["HARASSMENT", "RAGGING", "SAFETY", "OTHER"]),
  description: z
    .string()
    .trim()
    .min(10, "Please share enough detail (at least 10 characters)")
    .max(5000, "Please keep it under 5000 characters"),
  anonymous: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

export function ReportsPage() {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { category: "HARASSMENT", description: "", anonymous: true },
  });

  const submit = useMutation({
    mutationFn: (v: FormValues) =>
      api.post("/reports", {
        category: v.category,
        description: v.description,
        anonymous: v.anonymous,
      }),
    onSuccess: () => {
      toast.success("Confidential report sent directly to the Chief Warden.");
      reset({ category: "HARASSMENT", description: "", anonymous: true });
    },
  });

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader
        title="Confidential Safety Report"
        subtitle="For harassment, ragging, or any serious safety concern."
      />

      <Card className="border-plum-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-plum">
            <Lock className="h-5 w-5" />
            Chief Warden Eyes Only
          </CardTitle>
          <CardDescription>
            This report is never visible to hostel wardens, guards, or facility staff.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit((v) => submit.mutate(v))} className="space-y-4">
            <div>
              <Label htmlFor="r-cat">Category</Label>
              <Select id="r-cat" {...register("category")}>
                <option value="HARASSMENT">Harassment</option>
                <option value="RAGGING">Ragging</option>
                <option value="SAFETY">Safety Concern</option>
                <option value="OTHER">Other</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="r-desc">What happened?</Label>
              <Textarea
                id="r-desc"
                className="min-h-[140px]"
                placeholder="Share dates, place, and details you feel safe sharing..."
                {...register("description")}
              />
              <FieldError message={errors.description?.message} />
            </div>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl bg-warm-subtle px-3 text-sm font-medium">
              <input type="checkbox" className="h-4 w-4 accent-plum" {...register("anonymous")} />
              Keep my identity anonymous
            </label>
            <Button type="submit" size="lg" loading={submit.isPending}>
              Send Confidential Report
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
