import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { DietRequest, DietType, ListResponse, Meal, MessMenu } from "@/lib/types";
import { formatEnum, todayIst, weekStartIst } from "@/lib/utils";
import { formatIstDate } from "@/lib/time";
import { Badge, statusVariant } from "@/components/ui/badge";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-controls";

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function MessPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [mealType, setMealType] = useState<Meal>("LUNCH");
  const [rating, setRating] = useState(4);
  const [comment, setComment] = useState("");
  const [dietType, setDietType] = useState<DietType>("JAIN");
  const [dietDetails, setDietDetails] = useState("");

  const menuQuery = useQuery({
    queryKey: ["mess-menu", user?.hostel_id, weekStartIst()],
    queryFn: () =>
      api.get<MessMenu>("/mess/menu", {
        hostel_id: user?.hostel_id || undefined,
        week_start: weekStartIst(),
      }),
  });

  const dietListQuery = useQuery({
    queryKey: ["diet-requests", "mine"],
    queryFn: () =>
      api.get<ListResponse<DietRequest>>("/mess/diet-requests", { page: 1, page_size: 5 }),
  });

  const feedbackMutation = useMutation({
    mutationFn: () =>
      api.post("/mess/feedback", {
        date: todayIst(),
        meal: mealType,
        rating,
        comment: comment.trim(),
      }),
    onSuccess: () => {
      toast.success("Thanks for rating today's meal.");
      setComment("");
    },
  });

  const dietMutation = useMutation({
    mutationFn: () =>
      api.post("/mess/diet-requests", {
        diet_type: dietType,
        details: dietDetails.trim(),
      }),
    onSuccess: () => {
      toast.success("Special diet request sent to mess staff.");
      setDietDetails("");
      void qc.invalidateQueries({ queryKey: ["diet-requests"] });
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hostel Mess"
        subtitle="Weekly menu, daily meal rating, and special diet requests. Students on outpass are auto-marked off."
      />

      {menuQuery.isLoading && <LoadingState />}
      {menuQuery.isError && <ErrorState onRetry={() => menuQuery.refetch()} />}
      {menuQuery.data && (!menuQuery.data.days || menuQuery.data.days.length === 0) && (
        <EmptyState title="No menu published for this week" />
      )}
      {menuQuery.data?.days && menuQuery.data.days.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Weekly Menu (week of {formatIstDate(menuQuery.data.week_start)})</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-warm-border text-xs uppercase text-warm-muted">
                  <th className="py-2 pr-3">Day</th>
                  <th className="py-2 pr-3">Breakfast</th>
                  <th className="py-2 pr-3">Lunch</th>
                  <th className="py-2 pr-3">Snacks</th>
                  <th className="py-2">Dinner</th>
                </tr>
              </thead>
              <tbody>
                {menuQuery.data.days.map((d) => (
                  <tr key={d.day_of_week} className="border-b border-warm-border/60 last:border-0">
                    <td className="py-2.5 pr-3 font-bold text-plum">
                      {DAY_NAMES[d.day_of_week] ?? d.day_of_week}
                    </td>
                    <td className="py-2.5 pr-3">{d.breakfast}</td>
                    <td className="py-2.5 pr-3">{d.lunch}</td>
                    <td className="py-2.5 pr-3">{d.snacks}</td>
                    <td className="py-2.5">{d.dinner}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Rate Today&apos;s Meal</CardTitle>
            <CardDescription>One rating per meal per day (1 to 5 stars).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="m-meal">Meal</Label>
              <Select id="m-meal" value={mealType} onChange={(e) => setMealType(e.target.value as Meal)}>
                <option value="BREAKFAST">Breakfast</option>
                <option value="LUNCH">Lunch</option>
                <option value="SNACKS">Snacks</option>
                <option value="DINNER">Dinner</option>
              </Select>
            </div>
            <div>
              <Label>Rating</Label>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Rate ${n} stars`}
                    onClick={() => setRating(n)}
                    className="tap-target flex items-center justify-center rounded-xl border border-warm-border hover:bg-amber-50"
                  >
                    <Star
                      className={`h-5 w-5 ${
                        n <= rating ? "fill-amber-400 text-amber-500" : "text-warm-muted"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label htmlFor="m-comment">Comment (optional)</Label>
              <Textarea
                id="m-comment"
                placeholder="Share what you liked or what could improve..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </div>
            <Button onClick={() => feedbackMutation.mutate()} loading={feedbackMutation.isPending}>
              Submit Rating
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Special Diet Request</CardTitle>
            <CardDescription>Jain, no onion/garlic, or medical diet — approved by mess staff.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="d-type">Diet type</Label>
              <Select
                id="d-type"
                value={dietType}
                onChange={(e) => setDietType(e.target.value as DietType)}
              >
                <option value="JAIN">Jain</option>
                <option value="NO_ONION_GARLIC">No onion or garlic</option>
                <option value="MEDICAL">Medical diet</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="d-details">Details / duration</Label>
              <Input
                id="d-details"
                placeholder="e.g. Low-salt diet this semester"
                value={dietDetails}
                onChange={(e) => setDietDetails(e.target.value)}
              />
            </div>
            <Button
              variant="teal"
              onClick={() => dietMutation.mutate()}
              loading={dietMutation.isPending}
            >
              Request Special Diet
            </Button>
            {dietListQuery.data && dietListQuery.data.items.length > 0 && (
              <ul className="space-y-2 border-t border-warm-border pt-3 text-sm">
                {dietListQuery.data.items.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {formatEnum(r.diet_type)}
                      <span className="text-xs text-warm-muted">
                        {" "}
                        · {formatIstDate(r.created_at)}
                        {r.decision_note ? ` · ${r.decision_note}` : ""}
                      </span>
                    </span>
                    <Badge variant={statusVariant(r.status)}>{formatEnum(r.status)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
