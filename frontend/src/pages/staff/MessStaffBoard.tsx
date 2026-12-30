import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { Hostel, ListResponse } from "@/lib/types";
import { weekStartIst } from "@/lib/utils";
import { PageHeader } from "@/components/StateViews";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-controls";

export function MessStaffBoard() {
  const [hostelId, setHostelId] = useState("");
  const [weekStart, setWeekStart] = useState(weekStartIst());
  const [day, setDay] = useState("Monday");
  const [breakfast, setBreakfast] = useState("Aloo Paratha & Curd");
  const [lunch, setLunch] = useState("Dal Tadka, Rice, Roti, Salad");
  const [snacks, setSnacks] = useState("Samosa & Tea");
  const [dinner, setDinner] = useState("Paneer Butter Masala, Roti, Kheer");

  const hostelsQuery = useQuery({
    queryKey: ["hostels"],
    queryFn: async () => {
      const res = await api.get<Hostel[] | ListResponse<Hostel>>("/hostels");
      return Array.isArray(res) ? res : res.items || [];
    },
  });

  const saveMenu = useMutation({
    mutationFn: () =>
      api.put("/mess/menu", {
        hostel_id: hostelId || hostelsQuery.data?.[0]?.id,
        week_start: weekStart,
        days: [{ day, breakfast, lunch, snacks, dinner }],
      }),
    onSuccess: () => toast.success("Mess menu saved."),
  });

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader
        title="Mess Menu Editor"
        subtitle="Update weekly menu per hostel (students on outpass are auto-marked off meals)."
      />
      <Card>
        <CardHeader>
          <CardTitle>Edit Day Menu</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="ms-h">Hostel</Label>
              <Select id="ms-h" value={hostelId} onChange={(e) => setHostelId(e.target.value)}>
                {(hostelsQuery.data || []).map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="ms-w">Week start</Label>
              <Input id="ms-w" type="date" value={weekStart} onChange={(e) => setWeekStart(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="ms-d">Day</Label>
              <Select id="ms-d" value={day} onChange={(e) => setDay(e.target.value)}>
                {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(
                  (d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ),
                )}
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="ms-b">Breakfast</Label>
            <Input id="ms-b" value={breakfast} onChange={(e) => setBreakfast(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="ms-l">Lunch</Label>
            <Input id="ms-l" value={lunch} onChange={(e) => setLunch(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="ms-s">Snacks</Label>
            <Input id="ms-s" value={snacks} onChange={(e) => setSnacks(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="ms-dn">Dinner</Label>
            <Input id="ms-dn" value={dinner} onChange={(e) => setDinner(e.target.value)} />
          </div>
          <Button loading={saveMenu.isPending} onClick={() => saveMenu.mutate()}>
            Save Menu
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
